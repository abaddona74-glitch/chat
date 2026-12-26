package remotecontrol

import (
	"image"
	"image/color"
	"image/png"
	"os"
	"strings"
	"testing"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

// Only reads: no input is sent by any test.
func TestReadsRealMonitors(t *testing.T) {
	w := &win32{}
	desk := w.virtualScreen()
	screens := w.monitors()
	if len(screens) == 0 {
		t.Skip("no monitor")
	}
	for _, m := range screens {
		b := m.Bounds
		if b.width() <= 0 || b.height() <= 0 || b.Left < desk.Left || b.Top < desk.Top || b.Right > desk.Right || b.Bottom > desk.Bottom {
			t.Errorf("monitor %+v outside of %+v", m, desk)
		}
	}
	t.Logf("desk %+v, monitors %+v, blocked %v", desk, screens, w.blocked())
	if runsHigher(uint32(os.Getpid())) {
		t.Error("this process counts as having more rights than itself")
	}
}

const hiddenDesktop = "RC_BANNER_TEST"

// The banner is tested on a desktop of its own, which nobody sees.
func TestBanner(t *testing.T) {
	if os.Getenv(hiddenDesktop) == "" {
		runOnHiddenDesktop(t)
		return
	}
	b := &banner{}
	reasons := make(chan string, 4)
	stop := func(reason string) { reasons <- reason }
	expect := func(want string) {
		t.Helper()
		select {
		case got := <-reasons:
			if got != want {
				t.Fatalf("got %q, want %q", got, want)
			}
		case <-time.After(3 * time.Second):
			t.Fatalf("no %q", want)
		}
	}
	screen := Rect{0, 0, metric(0), metric(1)}
	for range 3 { // shown again right after it was hidden
		hotkey, err := b.show("Dilshod Karimov", screen, stop)
		if err != nil || !strings.HasPrefix(hotkey, "Ctrl+") {
			t.Fatalf("%q %v", hotkey, err)
		}
		procPostMessageW.Call(b.open.hwnd, wmHotkey, hotkeyID, 0)
		expect(EndHotkey)
		procPostMessageW.Call(b.open.hwnd, wmLButtonDown, 0, 0)
		expect(EndBanner)
		if path := os.Getenv("RC_BANNER_PNG"); path != "" {
			savePNG(t, b.open, path)
		}
		b.hide()
	}
	select {
	case <-b.open.closed:
	case <-time.After(3 * time.Second):
		t.Fatal("the banner did not close")
	}
}

func runOnHiddenDesktop(t *testing.T) {
	desktop, _, err := user32.NewProc("CreateDesktopW").Call(uintptr(unsafe.Pointer(utf16("ChatBannerTest"))), 0, 0, 0, 0x10000000, 0)
	if desktop == 0 {
		t.Skip("cannot make a desktop:", err)
	}
	defer procCloseDesktop.Call(desktop)
	exe, _ := os.Executable()
	t.Setenv(hiddenDesktop, "1")
	startup := windows.StartupInfo{Desktop: utf16(`WinSta0\ChatBannerTest`)}
	startup.Cb = uint32(unsafe.Sizeof(startup))
	var process windows.ProcessInformation
	command := utf16(`"` + exe + `" -test.run ^TestBanner$`)
	if err := windows.CreateProcess(nil, command, nil, nil, false, 0x08000000, nil, nil, &startup, &process); err != nil {
		t.Fatal(err)
	}
	defer windows.CloseHandle(process.Thread)
	defer windows.CloseHandle(process.Process)
	if done, _ := windows.WaitForSingleObject(process.Process, 20000); done != 0 {
		_ = windows.TerminateProcess(process.Process, 1)
		t.Fatal("the banner test hangs")
	}
	var code uint32
	if err := windows.GetExitCodeProcess(process.Process, &code); err != nil || code != 0 {
		t.Fatalf("failed on the hidden desktop: exit code %d, %v", code, err)
	}
}

// savePNG draws the banner into memory, for a look at it.
func savePNG(t *testing.T, w *bannerWindow, path string) {
	size := w.size()
	screen, _, _ := user32.NewProc("GetDC").Call(0)
	hdc, _, _ := gdi32.NewProc("CreateCompatibleDC").Call(screen)
	header := struct {
		size          uint32
		width, height int32
		planes, bits  uint16
		rest          [6]uint32
	}{40, size.Right, -size.Bottom, 1, 32, [6]uint32{}}
	var bits *uint32
	bitmap, _, _ := gdi32.NewProc("CreateDIBSection").Call(hdc, uintptr(unsafe.Pointer(&header)), 0, uintptr(unsafe.Pointer(&bits)), 0, 0)
	procSelectObject.Call(hdc, bitmap)
	w.paint(hdc)
	img := image.NewRGBA(image.Rect(0, 0, int(size.Right), int(size.Bottom)))
	for i, p := range unsafe.Slice(bits, int(size.Right*size.Bottom)) {
		img.Set(i%int(size.Right), i/int(size.Right), color.RGBA{uint8(p >> 16), uint8(p >> 8), uint8(p), 255})
	}
	f, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	if err := png.Encode(f, img); err != nil {
		t.Fatal(err)
	}
}
