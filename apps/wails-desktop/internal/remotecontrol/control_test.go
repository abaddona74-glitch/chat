package remotecontrol

import (
	"errors"
	"math"
	"reflect"
	"sync"
	"testing"
	"time"
	"unsafe"
)

type fakeSystem struct {
	mu      sync.Mutex
	screens []Monitor
	desk    Rect
	swapped bool
	refuse  bool // SendInput fails, as over the UAC screen
	shield  bool // an administrator's window is in front
	sent    []Input
}

func (f *fakeSystem) monitors() []Monitor  { f.mu.Lock(); defer f.mu.Unlock(); return f.screens }
func (f *fakeSystem) virtualScreen() Rect  { return f.desk }
func (f *fakeSystem) buttonsSwapped() bool { return f.swapped }
func (f *fakeSystem) blocked() bool        { f.mu.Lock(); defer f.mu.Unlock(); return f.shield }
func (f *fakeSystem) send(in []Input) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.refuse {
		return errors.New("refused")
	}
	f.sent = append(f.sent, in...)
	return nil
}

func (f *fakeSystem) take() []Input {
	f.mu.Lock()
	defer f.mu.Unlock()
	sent := f.sent
	f.sent = nil
	return sent
}

type fakeGuard struct {
	viewer string
	onStop func(string)
	err    error
	hidden int
}

func (g *fakeGuard) show(viewer string, _ Rect, onStop func(string)) (string, error) {
	g.viewer, g.onStop = viewer, onStop
	return "Ctrl+Alt+Q", g.err
}
func (g *fakeGuard) hide() { g.hidden++ }

var fullHD = Rect{0, 0, 1920, 1080}

func newTest() (*Controller, *fakeSystem, *fakeGuard, *time.Time) {
	clock := time.Unix(1000, 0)
	sys := &fakeSystem{screens: []Monitor{{Index: 0, Handle: 65537, Bounds: fullHD}}, desk: fullHD}
	g := &fakeGuard{}
	return &Controller{sys: sys, guard: g, now: func() time.Time { return clock }}, sys, g, &clock
}

func start(t *testing.T, c *Controller) string {
	t.Helper()
	token, _, err := c.Start("Ali", "screen:0:0", 1920, 1080)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { c.Stop("") })
	return token
}

func key(code string, down bool) Event { return Event{Type: "key", Code: code, Down: down} }
func button(b int, down bool) Event {
	return Event{Type: "button", Button: b, Down: down, X: .5, Y: .5}
}

func TestNothingIsPlayedWithoutConsent(t *testing.T) {
	c, sys, _, _ := newTest()
	if c.Apply("", []Event{key("KeyA", true)}) || c.Apply("guess", []Event{key("KeyA", true)}) {
		t.Fatal("accepted input before control was given")
	}
	token := start(t, c)
	if c.Apply("", []Event{key("KeyA", true)}) || c.Apply("guess", []Event{key("KeyA", true)}) {
		t.Fatal("accepted input with a wrong token")
	}
	if got := sys.take(); len(got) != 0 {
		t.Fatalf("played %v", got)
	}
	if !c.Apply(token, []Event{key("KeyA", true)}) || len(sys.take()) != 1 {
		t.Fatal("refused the person who was given control")
	}
	c.Stop(token)
	sys.take()
	if c.Apply(token, []Event{key("KeyB", true)}) || len(sys.take()) != 0 {
		t.Fatal("an old token still works after control was taken back")
	}
}

func TestOnlyOnePersonHasControl(t *testing.T) {
	c, _, _, _ := newTest()
	first := start(t, c)
	if _, _, err := c.Start("Vali", "screen:0:0", 1920, 1080); err != ErrBusy {
		t.Fatalf("second start: %v", err)
	}
	c.Stop("someone-else")
	if !c.Apply(first, nil) {
		t.Fatal("a wrong token ended the session")
	}
}

func TestNoControlWithoutShortcutOrScreen(t *testing.T) {
	c, _, g, _ := newTest()
	g.err = ErrNoHotkey
	if _, _, err := c.Start("Ali", "screen:0:0", 1920, 1080); err != ErrNoHotkey {
		t.Fatalf("no shortcut: %v", err)
	}
	g.err = nil
	for _, source := range []string{"window:1234:0", "web-contents-media-stream://1:2", ""} {
		if _, _, err := c.Start("Ali", source, 1920, 1080); err != ErrNotScreen {
			t.Fatalf("%q: %v", source, err)
		}
	}
	if c.current != nil {
		t.Fatal("a refused start left a session")
	}
}

func TestHeldKeysAreReleasedWhenControlEnds(t *testing.T) {
	endings := map[string]func(*Controller, *fakeGuard, *time.Time, string){
		"stop":    func(c *Controller, _ *fakeGuard, _ *time.Time, token string) { c.Stop(token) },
		EndHotkey: func(_ *Controller, g *fakeGuard, _ *time.Time, _ string) { g.onStop(EndHotkey) },
		EndSilence: func(c *Controller, _ *fakeGuard, clock *time.Time, _ string) {
			*clock = clock.Add(silenceLimit + time.Second)
			s := c.current
			c.end(s, c.check(s))
		},
	}
	for name, finish := range endings {
		c, sys, g, clock := newTest()
		var told []string
		c.OnEnd = func(reason string) { told = append(told, reason) }
		token := start(t, c)
		c.Apply(token, []Event{key("ShiftLeft", true), key("KeyA", true), key("KeyB", true), key("KeyB", false), button(0, true)})
		sys.take()
		finish(c, g, clock, token)
		want := []Input{
			{Flags: mouseeventfLeftUp},
			{Keyboard: true, Scan: 0x1E, Flags: keyeventfScancode | keyeventfKeyUp},
			{Keyboard: true, Scan: 0x2A, Flags: keyeventfScancode | keyeventfKeyUp},
		}
		if got := sys.take(); !reflect.DeepEqual(got, want) {
			t.Errorf("%s: released %+v", name, got)
		}
		if g.hidden != 1 {
			t.Errorf("%s: banner hidden %d times", name, g.hidden)
		}
		if name == "stop" && told != nil || name != "stop" && !reflect.DeepEqual(told, []string{name}) {
			t.Errorf("%s: page was told %v", name, told)
		}
	}
}

func TestHeartbeatKeepsControl(t *testing.T) {
	c, _, _, clock := newTest()
	token := start(t, c)
	for range 10 {
		*clock = clock.Add(silenceLimit - time.Second)
		c.Apply(token, nil)
		if reason := c.check(c.current); reason != "" {
			t.Fatal(reason)
		}
	}
}

func TestEndsWhenScreenIsUnplugged(t *testing.T) {
	c, sys, _, _ := newTest()
	start(t, c)
	sys.mu.Lock()
	sys.screens = nil
	sys.mu.Unlock()
	if reason := c.check(c.current); reason != EndScreen {
		t.Fatalf("%q", reason)
	}
}

func TestRefusedReleaseIsSentAgain(t *testing.T) {
	for _, silent := range []bool{false, true} {
		c, sys, _, _ := newTest()
		token := start(t, c)
		c.Apply(token, []Event{key("KeyA", true)})
		sys.take()
		sys.mu.Lock()
		sys.refuse, sys.shield = !silent, silent
		sys.mu.Unlock()
		c.Apply(token, []Event{key("KeyA", false)})
		sys.mu.Lock()
		sys.refuse, sys.shield = false, false
		sys.mu.Unlock()
		time.Sleep(tickEvery + 200*time.Millisecond)
		if got := sys.take(); len(got) != 1 || got[0].Flags&keyeventfKeyUp == 0 {
			t.Fatalf("silent=%v: %+v", silent, got)
		}
	}
}

func TestKeysTheViewerNeverPressedAreNotReleased(t *testing.T) {
	c, sys, _, _ := newTest()
	token := start(t, c)
	c.Apply(token, []Event{key("KeyA", false), button(0, false), key("MetaLeft", true), key("Nonsense", true), button(9, true), {Type: "?"}})
	if got := sys.take(); len(got) != 0 {
		t.Fatalf("%+v", got)
	}
}

func TestExtendedKeysWheelAndSwappedButtons(t *testing.T) {
	c, sys, _, _ := newTest()
	sys.swapped = true
	token := start(t, c)
	c.Apply(token, []Event{key("ArrowUp", true), button(0, true), {Type: "wheel", WheelY: -120, WheelX: 120}})
	got := sys.take()
	if len(got) != 6 {
		t.Fatalf("%+v", got)
	}
	if got[0] != (Input{Keyboard: true, Scan: 0x48, Flags: keyeventfScancode | keyeventfExtendedKey}) {
		t.Errorf("arrow: %+v", got[0])
	}
	if got[2].Flags != mouseeventfRightDown {
		t.Errorf("swapped: %+v", got[2])
	}
	if got[4].Flags != mouseeventfWheel || int32(got[4].Data) != -120 || got[5].Flags != mouseeventfHWheel || got[5].Data != 120 {
		t.Errorf("wheel: %+v", got[4:])
	}
}

func TestPixelMapping(t *testing.T) {
	left := Rect{-2560, -200, 0, 1240} // a second monitor to the left of the main one and higher
	for _, test := range []struct {
		r            Rect
		x, y         float64
		wantX, wantY int32
	}{
		{fullHD, 0, 0, 0, 0},
		{fullHD, .5, .5, 960, 540},
		{fullHD, 1, 1, 1919, 1079},
		{fullHD, 7, -3, 1919, 0},
		{fullHD, math.NaN(), math.Inf(1), 0, 1079},
		{left, 0, 0, -2560, -200},
		{left, .5, .5, -1280, 520},
		{left, 1, 1, -1, 1239},
	} {
		if x, y := pixelAt(test.r, test.x, test.y); x != test.wantX || y != test.wantY {
			t.Errorf("%v %v,%v -> %d,%d", test.r, test.x, test.y, x, y)
		}
	}
}

// Windows turns the 0..65535 scale back into pixels. Every pixel must come back as itself, whichever
// of the two documented divisors it uses.
func TestAbsoluteHitsTheSamePixel(t *testing.T) {
	for _, size := range []int32{1366, 1920, 2560, 3840, 1920 + 2560, 7680, 11520} {
		start := int32(-2560)
		for pixel := start; pixel < start+size; pixel++ {
			a := int64(absolute(pixel, start, size))
			if a < 0 || a > 65535 {
				t.Fatalf("%d out of range", a)
			}
			for _, scale := range []int64{65535, 65536} {
				if back := int32(a*int64(size)/scale) + start; back != pixel {
					t.Fatalf("size %d: pixel %d came back as %d (/%d)", size, pixel, back, scale)
				}
			}
		}
	}
}

func TestPickMonitor(t *testing.T) {
	wide := Monitor{Index: 0, Handle: 0x10001, Bounds: Rect{0, 0, 2560, 1440}}
	tall := Monitor{Index: 3, Handle: 0xFFFFFFFF90020003, Bounds: Rect{2560, 0, 3640, 1920}}
	both := []Monitor{wide, tall}
	for _, test := range []struct {
		source string
		w, h   int
		want   Monitor
		err    error
	}{
		{"screen:0:0", 2560, 1440, wide, nil},
		{"screen:3:0", 1080, 1920, tall, nil},
		{"screen:3:0", 540, 960, tall, nil}, // scaled down picture
		{"screen:65537:0", 2560, 1440, wide, nil},
		{"screen:-1878917117:0", 1080, 1920, tall, nil},
		{"screen:0:0", 1080, 1920, Monitor{}, ErrUnknownScreen}, // the picture is not of this monitor
		{"screen:1:0", 2560, 1440, Monitor{}, ErrUnknownScreen},
		{"screen:x:0", 2560, 1440, Monitor{}, ErrUnknownScreen},
		{"window:0:0", 2560, 1440, Monitor{}, ErrNotScreen},
	} {
		if got, err := pickMonitor(both, test.source, test.w, test.h); got != test.want || err != test.err {
			t.Errorf("%s %dx%d -> %+v, %v", test.source, test.w, test.h, got, err)
		}
	}
	if got, err := pickMonitor(both[:1], "screen:77:0", 1280, 720); got != wide || err != nil {
		t.Errorf("the only monitor: %+v, %v", got, err)
	}
}

func TestInputRecordLayout(t *testing.T) {
	if unsafe.Sizeof(mouseRecord{}) != 40 || unsafe.Sizeof(keyRecord{}) != 40 {
		t.Fatal("INPUT is 40 bytes on 64-bit Windows")
	}
	if unsafe.Offsetof(mouseRecord{}.dx) != 8 || unsafe.Offsetof(mouseRecord{}.extraInfo) != 32 ||
		unsafe.Offsetof(keyRecord{}.scan) != 10 || unsafe.Offsetof(keyRecord{}.flags) != 12 || unsafe.Offsetof(keyRecord{}.extraInfo) != 24 {
		t.Fatal("wrong field offsets")
	}
	r := pack([]Input{{Keyboard: true, Scan: 0x1E, Flags: keyeventfScancode}})[0]
	if k := *(*keyRecord)(unsafe.Pointer(&r)); k.kind != inputKeyboard || k.scan != 0x1E || k.flags != keyeventfScancode {
		t.Fatalf("%+v", k)
	}
}
