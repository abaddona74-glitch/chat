package remotecontrol

import (
	"errors"
	"runtime"
	"unsafe"

	"golang.org/x/sys/windows"
)

// The banner is a small window above all others that names who has control. It is drawn here and not in
// the page, because the sharer is usually working in another program with the chat window covered.

var (
	kernel32 = windows.NewLazySystemDLL("kernel32.dll")
	gdi32    = windows.NewLazySystemDLL("gdi32.dll")

	procGetModuleHandleW = kernel32.NewProc("GetModuleHandleW")

	procRegisterClassExW  = user32.NewProc("RegisterClassExW")
	procCreateWindowExW   = user32.NewProc("CreateWindowExW")
	procDestroyWindow     = user32.NewProc("DestroyWindow")
	procDefWindowProcW    = user32.NewProc("DefWindowProcW")
	procShowWindow        = user32.NewProc("ShowWindow")
	procSetWindowPos      = user32.NewProc("SetWindowPos")
	procGetMessageW       = user32.NewProc("GetMessageW")
	procDispatchMessageW  = user32.NewProc("DispatchMessageW")
	procPostMessageW      = user32.NewProc("PostMessageW")
	procPostQuitMessage   = user32.NewProc("PostQuitMessage")
	procRegisterHotKey    = user32.NewProc("RegisterHotKey")
	procUnregisterHotKey  = user32.NewProc("UnregisterHotKey")
	procBeginPaint        = user32.NewProc("BeginPaint")
	procEndPaint          = user32.NewProc("EndPaint")
	procFillRect          = user32.NewProc("FillRect")
	procDrawTextW         = user32.NewProc("DrawTextW")
	procScreenToClient    = user32.NewProc("ScreenToClient")
	procLoadCursorW       = user32.NewProc("LoadCursorW")
	procGetDpiForWindow   = user32.NewProc("GetDpiForWindow")
	procSetWindowRgn      = user32.NewProc("SetWindowRgn")
	procSetLayeredAttribs = user32.NewProc("SetLayeredWindowAttributes")

	procCreateSolidBrush   = gdi32.NewProc("CreateSolidBrush")
	procCreateFontW        = gdi32.NewProc("CreateFontW")
	procCreateRoundRectRgn = gdi32.NewProc("CreateRoundRectRgn")
	procFillRgn            = gdi32.NewProc("FillRgn")
	procSelectObject       = gdi32.NewProc("SelectObject")
	procDeleteObject       = gdi32.NewProc("DeleteObject")
	procSetTextColor       = gdi32.NewProc("SetTextColor")
	procSetBkMode          = gdi32.NewProc("SetBkMode")
)

const (
	wmDestroy     = 0x0002
	wmPaint       = 0x000F
	wmClose       = 0x0010
	wmNCHitTest   = 0x0084
	wmLButtonDown = 0x0201
	wmHotkey      = 0x0312

	wsPopup       = 0x80000000
	wsExTopmost   = 0x00000008
	wsExTool      = 0x00000080
	wsExLayered   = 0x00080000
	wsExNoActiv   = 0x08000000
	swShowNoActiv = 4

	hitClient  = 1
	hitCaption = 2 // lets the sharer drag the banner away from what it covers

	dtCenter      = 0x0001
	dtVCenter     = 0x0004
	dtSingleLine  = 0x0020
	dtEndEllipsis = 0x8000
	dtNoPrefix    = 0x0800

	hotkeyID = 1
	stopText = "To'xtatish"
)

// ErrNoHotkey means every shortcut is taken by other programs. Control is not given then.
var ErrNoHotkey = errors.New("no-hotkey")

var hotkeys = []struct {
	mods, key uintptr
	name      string
}{
	{0x1 | 0x2 | 0x4000, 'Q', "Ctrl+Alt+Q"}, // MOD_ALT | MOD_CONTROL | MOD_NOREPEAT
	{0x1 | 0x2 | 0x4000, 0x7A, "Ctrl+Alt+F11"},
	{0x2 | 0x4 | 0x4000, 0x7A, "Ctrl+Shift+F11"},
}

type banner struct {
	open *bannerWindow
}

type bannerWindow struct {
	hwnd   uintptr
	text   string
	hint   string
	dpi    int32
	onStop func(string)
	closed chan struct{}
}

// Only one banner exists at a time; its window procedure runs on the thread that made it.
var painted *bannerWindow

func (b *banner) show(viewer string, screen Rect, onStop func(string)) (string, error) {
	if b.open != nil {
		<-b.open.closed // the previous one is on its way out and still owns the shortcut
		b.open = nil
	}
	w := &bannerWindow{text: "Kompyuterni boshqarmoqda: " + viewer, onStop: onStop, closed: make(chan struct{})}
	ready := make(chan error, 1)
	go w.run(screen, ready)
	if err := <-ready; err != nil {
		return "", err
	}
	b.open = w
	return w.hint, nil
}

func (b *banner) hide() {
	if b.open != nil {
		procPostMessageW.Call(b.open.hwnd, wmClose, 0, 0)
	}
}

var bannerClass uintptr

func (w *bannerWindow) run(screen Rect, ready chan<- error) {
	defer close(w.closed)
	runtime.LockOSThread() // never unlocked: the thread goes away with its window
	procSetThreadDpiAwarenessContext.Call(^uintptr(3))
	painted = w

	instance, _, _ := procGetModuleHandleW.Call(0)
	if bannerClass == 0 {
		arrow, _, _ := procLoadCursorW.Call(0, 32512)
		class := struct {
			size, style                              uint32
			proc                                     uintptr
			clsExtra, wndExtra                       int32
			instance, icon, cursor, background, menu uintptr
			name                                     *uint16
			iconSm                                   uintptr
		}{proc: windows.NewCallback(bannerProc), instance: instance, cursor: arrow, name: utf16("ChatRemoteControlBanner")}
		class.size = uint32(unsafe.Sizeof(class))
		atom, _, err := procRegisterClassExW.Call(uintptr(unsafe.Pointer(&class)))
		if atom == 0 {
			ready <- err
			return
		}
		bannerClass = atom
	}
	hwnd, _, err := procCreateWindowExW.Call(
		wsExTopmost|wsExTool|wsExLayered|wsExNoActiv, bannerClass, uintptr(unsafe.Pointer(utf16(w.text))), wsPopup,
		uintptr(screen.Left), uintptr(screen.Top), 1, 1, 0, 0, instance, 0)
	if hwnd == 0 {
		ready <- err
		return
	}
	w.hwnd = hwnd
	for _, hotkey := range hotkeys {
		if ok, _, _ := procRegisterHotKey.Call(hwnd, hotkeyID, hotkey.mods, hotkey.key); ok != 0 {
			w.hint = hotkey.name
			break
		}
	}
	if w.hint == "" {
		procDestroyWindow.Call(hwnd)
		ready <- ErrNoHotkey
		return
	}

	dpi, _, _ := procGetDpiForWindow.Call(hwnd)
	w.dpi = max(int32(dpi), 96)
	size := w.size()
	x := screen.Left + (screen.width()-size.Right)/2
	procSetWindowPos.Call(hwnd, ^uintptr(0), uintptr(x), uintptr(screen.Top+w.px(8)), uintptr(size.Right), uintptr(size.Bottom), 0x0010)
	region, _, _ := procCreateRoundRectRgn.Call(0, 0, uintptr(size.Right+1), uintptr(size.Bottom+1), uintptr(w.px(20)), uintptr(w.px(20)))
	procSetWindowRgn.Call(hwnd, region, 0) // Windows owns the region from here on
	procSetLayeredAttribs.Call(hwnd, 0, 242, 2)
	procShowWindow.Call(hwnd, swShowNoActiv)
	ready <- nil

	var msg struct {
		hwnd    uintptr
		message uint32
		wParam  uintptr
		lParam  uintptr
		time    uint32
		x, y    int32
		private uint32
	}
	for {
		got, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&msg)), 0, 0, 0)
		if int32(got) <= 0 {
			return
		}
		procDispatchMessageW.Call(uintptr(unsafe.Pointer(&msg)))
	}
}

func bannerProc(hwnd, message, wParam, lParam uintptr) uintptr {
	w := painted
	switch message {
	case wmPaint:
		var ps struct {
			hdc   uintptr
			erase int32
			paint Rect
			_     [40]byte
		}
		hdc, _, _ := procBeginPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
		w.paint(hdc)
		procEndPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
		return 0
	case wmNCHitTest:
		point := struct{ x, y int32 }{int32(int16(lParam)), int32(int16(lParam >> 16))}
		procScreenToClient.Call(hwnd, uintptr(unsafe.Pointer(&point)))
		if button := w.button(); point.x >= button.Left && point.x < button.Right {
			return hitClient
		}
		return hitCaption
	case wmLButtonDown:
		go w.onStop(EndBanner)
		return 0
	case wmHotkey:
		go w.onStop(EndHotkey)
		return 0
	case wmClose:
		procDestroyWindow.Call(hwnd)
		return 0
	case wmDestroy:
		procUnregisterHotKey.Call(hwnd, hotkeyID)
		procPostQuitMessage.Call(0)
		return 0
	}
	r, _, _ := procDefWindowProcW.Call(hwnd, message, wParam, lParam)
	return r
}

func (w *bannerWindow) px(v int32) int32 { return v * w.dpi / 96 }

func (w *bannerWindow) size() Rect { return Rect{0, 0, w.px(640), w.px(44)} }

func (w *bannerWindow) button() Rect {
	size := w.size()
	return Rect{size.Right - w.px(212), w.px(7), size.Right - w.px(8), size.Bottom - w.px(7)}
}

func (w *bannerWindow) paint(hdc uintptr) {
	size, button := w.size(), w.button()
	brush, _, _ := procCreateSolidBrush.Call(rgb(15, 23, 42))
	procFillRect.Call(hdc, uintptr(unsafe.Pointer(&size)), brush)
	procDeleteObject.Call(brush)
	w.pill(hdc, button, w.px(12), rgb(220, 38, 38))
	dot := Rect{w.px(16), size.Bottom/2 - w.px(4), w.px(24), size.Bottom/2 + w.px(4)}
	w.pill(hdc, dot, w.px(8), rgb(239, 68, 68))

	font, _, _ := procCreateFontW.Call(uintptr(-w.px(14)), 0, 0, 0, 600, 0, 0, 0, 1, 0, 0, 5, 0,
		uintptr(unsafe.Pointer(utf16("Segoe UI"))))
	old, _, _ := procSelectObject.Call(hdc, font)
	procSetBkMode.Call(hdc, 1)
	procSetTextColor.Call(hdc, rgb(255, 255, 255))
	text := Rect{w.px(34), 0, button.Left - w.px(10), size.Bottom}
	w.draw(hdc, w.text, text, dtVCenter)
	w.draw(hdc, stopText+" ("+w.hint+")", button, dtVCenter|dtCenter)
	procSelectObject.Call(hdc, old)
	procDeleteObject.Call(font)
}

func (w *bannerWindow) pill(hdc uintptr, r Rect, round int32, color uintptr) {
	region, _, _ := procCreateRoundRectRgn.Call(uintptr(r.Left), uintptr(r.Top), uintptr(r.Right+1), uintptr(r.Bottom+1), uintptr(round), uintptr(round))
	brush, _, _ := procCreateSolidBrush.Call(color)
	procFillRgn.Call(hdc, region, brush)
	procDeleteObject.Call(brush)
	procDeleteObject.Call(region)
}

func (w *bannerWindow) draw(hdc uintptr, text string, r Rect, flags uintptr) {
	procDrawTextW.Call(hdc, uintptr(unsafe.Pointer(utf16(text))), ^uintptr(0), uintptr(unsafe.Pointer(&r)),
		flags|dtSingleLine|dtEndEllipsis|dtNoPrefix)
}

func rgb(r, g, b uintptr) uintptr { return r | g<<8 | b<<16 }

func utf16(s string) *uint16 {
	p, err := windows.UTF16PtrFromString(s)
	if err != nil { // a zero byte inside the name
		p, _ = windows.UTF16PtrFromString("?")
	}
	return p
}
