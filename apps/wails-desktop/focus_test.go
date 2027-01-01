package main

import (
	"testing"
	"unsafe"

	"golang.org/x/sys/windows"
)

func TestCovers(t *testing.T) {
	screen := windows.Rect{Left: 1920, Top: 0, Right: 3840, Bottom: 1080}
	for _, c := range []struct {
		window windows.Rect
		want   bool
	}{
		{screen, true},
		{windows.Rect{Left: 1912, Top: -8, Right: 3848, Bottom: 1088}, true},
		{windows.Rect{Left: 1920, Top: 0, Right: 3840, Bottom: 1040}, false}, // above the taskbar
		{windows.Rect{Left: 0, Top: 0, Right: 1920, Bottom: 1080}, false},    // another screen
	} {
		if got := covers(c.window, screen); got != c.want {
			t.Errorf("covers(%v) = %v", c.window, got)
		}
	}
}

// The window is outside the screen, so nothing is seen while the test runs.
func TestShowWithoutFocus(t *testing.T) {
	title := "Chat focus test"
	class, _ := windows.UTF16PtrFromString("Static")
	name, _ := windows.UTF16PtrFromString(title)
	const popup, toolWindow = 0x80000000, 0x80
	hwnd, _, err := user32.NewProc("CreateWindowExW").Call(toolWindow, uintptr(unsafe.Pointer(class)), uintptr(unsafe.Pointer(name)),
		popup, ^uintptr(31999), ^uintptr(31999), 10, 10, 0, 0, 0, 0)
	if hwnd == 0 {
		t.Fatal(err)
	}
	defer user32.NewProc("DestroyWindow").Call(hwnd)

	found := ownWindow(title)
	if uintptr(found) != hwnd {
		t.Fatalf("ownWindow = %x, want %x", found, hwnd)
	}
	showWithoutFocus(found)
	if !windows.IsWindowVisible(found) {
		t.Error("the window is not shown")
	}
	if windows.GetForegroundWindow() == found {
		t.Error("the window took the focus")
	}
}
