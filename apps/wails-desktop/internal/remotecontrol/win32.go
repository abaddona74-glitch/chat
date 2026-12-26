package remotecontrol

import (
	"errors"
	"runtime"
	"sync"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	user32 = windows.NewLazySystemDLL("user32.dll")

	procSendInput                    = user32.NewProc("SendInput")
	procGetSystemMetrics             = user32.NewProc("GetSystemMetrics")
	procEnumDisplayDevicesW          = user32.NewProc("EnumDisplayDevicesW")
	procEnumDisplayMonitors          = user32.NewProc("EnumDisplayMonitors")
	procGetMonitorInfoW              = user32.NewProc("GetMonitorInfoW")
	procSetThreadDpiAwarenessContext = user32.NewProc("SetThreadDpiAwarenessContext")
	procOpenInputDesktop             = user32.NewProc("OpenInputDesktop")
	procCloseDesktop                 = user32.NewProc("CloseDesktop")
)

const (
	smSwapButton     = 23
	smXVirtualScreen = 76
	smYVirtualScreen = 77
	smCXVirtual      = 78
	smCYVirtual      = 79

	inputMouse    = 0
	inputKeyboard = 1

	displayDeviceAttached = 1
	desktopSwitchDesktop  = 0x0100
)

// New makes a controller for this computer.
func New() *Controller {
	return &Controller{sys: &win32{}, guard: &banner{}, now: time.Now}
}

type win32 struct {
	mu         sync.Mutex
	checkedPID uint32
	higher     bool
}

// physicalPixels runs f on a thread that sees real pixels, whatever the scaling of each monitor.
func physicalPixels(f func()) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	const perMonitorV2 = ^uintptr(3) // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2, -4
	if procSetThreadDpiAwarenessContext.Find() == nil {
		if old, _, _ := procSetThreadDpiAwarenessContext.Call(perMonitorV2); old != 0 {
			defer procSetThreadDpiAwarenessContext.Call(old)
		}
	}
	f()
}

func metric(index uintptr) int32 {
	v, _, _ := procGetSystemMetrics.Call(index)
	return int32(v)
}

func (w *win32) buttonsSwapped() bool { return metric(smSwapButton) != 0 }

func (w *win32) virtualScreen() (r Rect) {
	physicalPixels(func() {
		r.Left, r.Top = metric(smXVirtualScreen), metric(smYVirtualScreen)
		r.Right, r.Bottom = r.Left+metric(smCXVirtual), r.Top+metric(smCYVirtual)
	})
	return r
}

type displayDevice struct {
	cb           uint32
	deviceName   [32]uint16
	deviceString [128]uint16
	stateFlags   uint32
	deviceID     [128]uint16
	deviceKey    [128]uint16
}

type monitorInfoEx struct {
	cbSize  uint32
	monitor Rect
	work    Rect
	flags   uint32
	device  [32]uint16
}

// enumMonitor is made once: Go never frees such callbacks.
var enumMonitor = windows.NewCallback(func(handle, _, _ uintptr, out *[]uintptr) uintptr {
	*out = append(*out, handle)
	return 1
})

func (w *win32) monitors() []Monitor {
	var found []Monitor
	physicalPixels(func() {
		// The index Chromium uses for a screen is the position in this list.
		indexes := map[string]int{}
		for i := 0; ; i++ {
			device := displayDevice{}
			device.cb = uint32(unsafe.Sizeof(device))
			ok, _, _ := procEnumDisplayDevicesW.Call(0, uintptr(i), uintptr(unsafe.Pointer(&device)), 0)
			if ok == 0 {
				break
			}
			if device.stateFlags&displayDeviceAttached != 0 {
				indexes[windows.UTF16ToString(device.deviceName[:])] = i
			}
		}
		handles := new([]uintptr)
		procEnumDisplayMonitors.Call(0, 0, enumMonitor, uintptr(unsafe.Pointer(handles)))
		for _, handle := range *handles {
			info := monitorInfoEx{}
			info.cbSize = uint32(unsafe.Sizeof(info))
			if ok, _, _ := procGetMonitorInfoW.Call(handle, uintptr(unsafe.Pointer(&info))); ok == 0 {
				continue
			}
			if index, ok := indexes[windows.UTF16ToString(info.device[:])]; ok {
				found = append(found, Monitor{Index: index, Handle: handle, Bounds: info.monitor})
			}
		}
	})
	return found
}

// mouseRecord and keyRecord are the two forms of the Win32 INPUT structure on 64-bit Windows.
type mouseRecord struct {
	kind      uint32
	_         uint32
	dx, dy    int32
	data      uint32
	flags     uint32
	time      uint32
	_         uint32
	extraInfo uintptr
}

type keyRecord struct {
	kind      uint32
	_         uint32
	vk, scan  uint16
	flags     uint32
	time      uint32
	_         uint32
	extraInfo uintptr
	_         [8]byte
}

func pack(inputs []Input) []mouseRecord {
	records := make([]mouseRecord, len(inputs))
	for i, in := range inputs {
		if in.Keyboard {
			*(*keyRecord)(unsafe.Pointer(&records[i])) = keyRecord{kind: inputKeyboard, scan: in.Scan, flags: in.Flags}
		} else {
			records[i] = mouseRecord{kind: inputMouse, dx: in.DX, dy: in.DY, data: in.Data, flags: in.Flags}
		}
	}
	return records
}

func (w *win32) send(inputs []Input) (err error) {
	records := pack(inputs)
	physicalPixels(func() {
		n, _, callErr := procSendInput.Call(uintptr(len(records)), uintptr(unsafe.Pointer(&records[0])), unsafe.Sizeof(records[0]))
		if int(n) != len(records) {
			err = errors.Join(errors.New("SendInput refused"), callErr)
		}
	})
	return err
}

func (w *win32) blocked() bool {
	// The UAC prompt and the lock screen live on a desktop this program may not open.
	desktop, _, _ := procOpenInputDesktop.Call(0, 0, desktopSwitchDesktop)
	if desktop == 0 {
		return true
	}
	procCloseDesktop.Call(desktop)

	var pid uint32
	if _, err := windows.GetWindowThreadProcessId(windows.GetForegroundWindow(), &pid); err != nil || pid == 0 {
		return false
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if pid != w.checkedPID {
		w.checkedPID, w.higher = pid, runsHigher(pid)
	}
	return w.higher
}

// runsHigher tells whether the process has more rights than this one, so Windows shields it from us.
func runsHigher(pid uint32) bool {
	process, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
	if err != nil {
		return errors.Is(err, windows.ERROR_ACCESS_DENIED)
	}
	defer windows.CloseHandle(process)
	var token windows.Token
	if err := windows.OpenProcessToken(process, windows.TOKEN_QUERY, &token); err != nil {
		return errors.Is(err, windows.ERROR_ACCESS_DENIED)
	}
	defer token.Close()
	theirs, ok := integrity(token)
	ours, okOurs := integrity(windows.GetCurrentProcessToken())
	return ok && okOurs && theirs > ours
}

func integrity(token windows.Token) (uint32, bool) {
	var size uint32
	_ = windows.GetTokenInformation(token, windows.TokenIntegrityLevel, nil, 0, &size)
	if size == 0 {
		return 0, false
	}
	buf := make([]byte, size)
	if err := windows.GetTokenInformation(token, windows.TokenIntegrityLevel, &buf[0], size, &size); err != nil {
		return 0, false
	}
	sid := (*windows.Tokenmandatorylabel)(unsafe.Pointer(&buf[0])).Label.Sid
	return sid.SubAuthority(uint32(sid.SubAuthorityCount()) - 1), true
}
