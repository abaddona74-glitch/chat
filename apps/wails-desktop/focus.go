package main

import (
	"os"
	"unsafe"

	"golang.org/x/sys/windows"
)

// ── NOT TAKING THE KEYBOARD AWAY ──
// A game on the whole screen is minimised as soon as another window becomes the active one, and
// Wails activates every window it shows. So popups are shown here, without becoming active.

var (
	procGetWindowRect         = user32.NewProc("GetWindowRect")
	procGetWindowLongW        = user32.NewProc("GetWindowLongW")
	procMonitorFromWindow     = user32.NewProc("MonitorFromWindow")
	procGetMonitorInfoW       = user32.NewProc("GetMonitorInfoW")
	procUserNotificationState = windows.NewLazySystemDLL("shell32.dll").NewProc("SHQueryUserNotificationState")
)

// ownWindow finds a window of this process by its title: other copies of the app have the same titles.
func ownWindow(title string) windows.HWND {
	var found windows.HWND
	self := uint32(os.Getpid())
	callback := windows.NewCallback(func(hwnd windows.HWND, _ uintptr) uintptr {
		var pid uint32
		_, _ = windows.GetWindowThreadProcessId(hwnd, &pid)
		if pid != self {
			return 1
		}
		var text [128]uint16
		procGetWindowTextW.Call(uintptr(hwnd), uintptr(unsafe.Pointer(&text[0])), uintptr(len(text)))
		if windows.UTF16ToString(text[:]) != title {
			return 1
		}
		found = hwnd
		return 0
	})
	_ = windows.EnumWindows(callback, nil)
	return found
}

// showWithoutFocus puts a window above the others and leaves the keyboard where it is. A click
// on the window still activates it.
func showWithoutFocus(hwnd windows.HWND) {
	const (
		hwndTopmost = ^uintptr(0)                       // -1
		swpFlags    = 0x0001 | 0x0002 | 0x0010 | 0x0040 // NOSIZE, NOMOVE, NOACTIVATE, SHOWWINDOW
	)
	procSetWindowPos.Call(uintptr(hwnd), hwndTopmost, 0, 0, 0, 0, swpFlags)
}

type monitorInfo struct {
	size          uint32
	monitor, work windows.Rect
	flags         uint32
}

// fullScreenInFront tells whether a game, or a video, has the whole screen now.
func fullScreenInFront() bool {
	const d3dFullScreen = 3 // QUNS_RUNNING_D3D_FULL_SCREEN
	var state int32
	if failed, _, _ := procUserNotificationState.Call(uintptr(unsafe.Pointer(&state))); failed == 0 && state == d3dFullScreen {
		return true
	}

	hwnd := windows.GetForegroundWindow()
	var pid uint32
	if hwnd == 0 {
		return false
	}
	if _, err := windows.GetWindowThreadProcessId(hwnd, &pid); err != nil || pid == uint32(os.Getpid()) {
		return false
	}
	var class [64]uint16
	if n, err := windows.GetClassName(hwnd, &class[0], int32(len(class))); err == nil {
		// The desktop itself is as large as the screen.
		if name := windows.UTF16ToString(class[:n]); name == "Progman" || name == "WorkerW" {
			return false
		}
	}
	const (
		gwlStyle  = ^uintptr(15) // -16
		wsCaption = 0x00C00000
	)
	// An ordinary maximised window covers the screen too when the taskbar hides itself.
	if style, _, _ := procGetWindowLongW.Call(uintptr(hwnd), gwlStyle); style&wsCaption == wsCaption {
		return false
	}
	var window windows.Rect
	if ok, _, _ := procGetWindowRect.Call(uintptr(hwnd), uintptr(unsafe.Pointer(&window))); ok == 0 {
		return false
	}
	monitor, _, _ := procMonitorFromWindow.Call(uintptr(hwnd), 2) // the nearest one
	info := monitorInfo{size: uint32(unsafe.Sizeof(monitorInfo{}))}
	if ok, _, _ := procGetMonitorInfoW.Call(monitor, uintptr(unsafe.Pointer(&info))); ok == 0 {
		return false
	}
	return covers(window, info.monitor)
}

func covers(window, screen windows.Rect) bool {
	return window.Left <= screen.Left && window.Top <= screen.Top && window.Right >= screen.Right && window.Bottom >= screen.Bottom
}
