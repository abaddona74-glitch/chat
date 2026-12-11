//go:build windows

package main

import (
	"fmt"
	"path/filepath"
	"strings"
	"syscall"
	"unsafe"

	"golang.org/x/sys/windows"
)

var (
	user32               = syscall.NewLazyDLL("user32.dll")
	kernel32             = syscall.NewLazyDLL("kernel32.dll")
	procGetWindowTextW   = user32.NewProc("GetWindowTextW")
	procGetLastInputInfo = user32.NewProc("GetLastInputInfo")
	procGetTickCount64   = kernel32.NewProc("GetTickCount64")
)

type lastInputInfo struct {
	cbSize uint32
	dwTime uint32
}

func getTickCount64() uint64 {
	r, _, _ := procGetTickCount64.Call()
	return uint64(r)
}

// getWindowTitle reads the caption of a top-level window. Windows allows this
// cross-process for captioned top-level windows, which is exactly what we need.
func getWindowTitle(hwnd uintptr) string {
	if hwnd == 0 {
		return ""
	}
	buf := make([]uint16, 512)
	n, _, _ := procGetWindowTextW.Call(hwnd, uintptr(unsafe.Pointer(&buf[0])), uintptr(len(buf)))
	if n == 0 {
		return ""
	}
	return syscall.UTF16ToString(buf[:n])
}

// getSystemIdleMs returns milliseconds since the last keyboard/mouse input in
// the calling session.
func getSystemIdleMs() int64 {
	var li lastInputInfo
	li.cbSize = uint32(unsafe.Sizeof(li))
	r, _, _ := procGetLastInputInfo.Call(uintptr(unsafe.Pointer(&li)))
	if r == 0 {
		return 0
	}
	return int64(getTickCount64() - uint64(li.dwTime))
}

// foregroundProcess returns the executable base name (without .exe) of the
// process owning the foreground window, plus the window title.
func foregroundProcess() (app string, title string) {
	hwnd := windows.GetForegroundWindow()
	if hwnd == 0 {
		return "", ""
	}
	title = getWindowTitle(uintptr(hwnd))

	var pid uint32
	windows.GetWindowThreadProcessId(hwnd, &pid)
	if pid == 0 {
		return "", title
	}

	h, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, pid)
	if err != nil {
		return "", title
	}
	defer windows.CloseHandle(h)

	buf := make([]uint16, windows.MAX_PATH)
	size := uint32(len(buf))
	if err := windows.QueryFullProcessImageName(h, 0, &buf[0], &size); err != nil {
		return "", title
	}

	full := syscall.UTF16ToString(buf[:size])
	base := filepath.Base(full)
	base = strings.TrimSuffix(strings.ToLower(base), ".exe")
	return base, title
}

func enablePrivilege(name string) error {
	var token windows.Token
	if err := windows.OpenProcessToken(windows.CurrentProcess(), windows.TOKEN_ADJUST_PRIVILEGES|windows.TOKEN_QUERY, &token); err != nil {
		return err
	}
	defer token.Close()

	namePtr, err := syscall.UTF16PtrFromString(name)
	if err != nil {
		return err
	}
	var luid windows.LUID
	if err := windows.LookupPrivilegeValue(nil, namePtr, &luid); err != nil {
		return err
	}

	var tp windows.Tokenprivileges
	tp.PrivilegeCount = 1
	tp.Privileges[0].Luid = luid
	tp.Privileges[0].Attributes = windows.SE_PRIVILEGE_ENABLED
	return windows.AdjustTokenPrivileges(token, false, &tp, 0, nil, nil)
}

// ensureCreateProcessPrivileges enables the two privileges required by
// CreateProcessAsUser when the caller is LocalSystem.
func ensureCreateProcessPrivileges() {
	for _, p := range []string{"SeAssignPrimaryTokenPrivilege", "SeIncreaseQuotaPrivilege"} {
		if err := enablePrivilege(p); err != nil {
			appendLog("enable %s: %v", p, err)
		}
	}
}

func processAlive(h windows.Handle) bool {
	if h == 0 {
		return false
	}
	event, err := windows.WaitForSingleObject(h, 0)
	if err != nil {
		return false
	}
	return event == uint32(windows.WAIT_TIMEOUT)
}

func processExitCode(h windows.Handle) uint32 {
	var code uint32
	if err := windows.GetExitCodeProcess(h, &code); err != nil {
		return 0
	}
	return code
}

func mustUTF16(s string) *uint16 {
	p, err := syscall.UTF16PtrFromString(s)
	if err != nil {
		panic(fmt.Sprintf("utf16: %v", err))
	}
	return p
}
