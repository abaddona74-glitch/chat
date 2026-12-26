package remotecontrol

import (
	"errors"
	"math"
	"strconv"
	"strings"
)

// Rect is a rectangle in physical pixels of the virtual desktop. Right and Bottom are exclusive.
type Rect struct{ Left, Top, Right, Bottom int32 }

func (r Rect) width() int32  { return r.Right - r.Left }
func (r Rect) height() int32 { return r.Bottom - r.Top }

// Monitor is one screen of this computer.
type Monitor struct {
	Index  int     // position in EnumDisplayDevices
	Handle uintptr // HMONITOR
	Bounds Rect
}

var (
	// ErrNotScreen means a window or a tab is shared, not a whole screen.
	ErrNotScreen = errors.New("not-screen")
	// ErrUnknownScreen means the shared screen could not be told apart from the others.
	ErrUnknownScreen = errors.New("unknown-screen")
)

// pickMonitor finds the shared monitor. WebView2 names it "screen:<id>:0", where the id is the
// EnumDisplayDevices index or, with the newer capture API, the HMONITOR. When the size of the picture
// does not fit the monitor found, it is refused: clicks on the wrong screen are worse than none.
func pickMonitor(monitors []Monitor, sourceID string, width, height int) (Monitor, error) {
	parts := strings.Split(sourceID, ":")
	if len(parts) < 2 || parts[0] != "screen" {
		return Monitor{}, ErrNotScreen
	}
	if len(monitors) == 1 {
		return monitors[0], nil
	}
	id, err := strconv.ParseInt(parts[1], 10, 64)
	if err != nil {
		return Monitor{}, ErrUnknownScreen
	}
	for _, m := range monitors {
		// An HMONITOR may be printed as a signed 32-bit number.
		if int64(m.Index) != id && uint32(m.Handle) != uint32(id) {
			continue
		}
		if !sameShape(m.Bounds, width, height) {
			return Monitor{}, ErrUnknownScreen
		}
		return m, nil
	}
	return Monitor{}, ErrUnknownScreen
}

func sameShape(r Rect, width, height int) bool {
	if width <= 0 || height <= 0 || r.width() <= 0 || r.height() <= 0 {
		return false
	}
	shown := float64(width) / float64(height)
	real := float64(r.width()) / float64(r.height())
	return math.Abs(shown-real)/real < 0.02
}

// pixelAt turns a point of the picture (0..1 on both axes) into a pixel of the monitor.
func pixelAt(r Rect, x, y float64) (int32, int32) {
	return alongAxis(r.Left, r.width(), x), alongAxis(r.Top, r.height(), y)
}

func alongAxis(start, size int32, part float64) int32 {
	if !(part > 0) { // also NaN
		return start
	}
	offset := size - 1
	if part < 1 {
		offset = min(int32(part*float64(size)), size-1)
	}
	return start + offset
}

// absolute turns a pixel into the 0..65535 scale of SendInput. It aims at the middle of the pixel, so
// rounding on the Windows side cannot move it to the neighbour.
func absolute(pixel, start, size int32) int32 {
	if size <= 0 {
		return 0
	}
	return int32((2*int64(pixel-start) + 1) * 65536 / (2 * int64(size)))
}
