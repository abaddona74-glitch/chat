// Package remotecontrol lets the person a screen is shared with use the mouse and keyboard of this
// computer. It is the last gate on the sharer's side: without a session started by the sharer nothing
// reaches Windows, whatever the network or the page asks for.
package remotecontrol

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"sync"
	"time"
)

const (
	mouseeventfMove        = 0x0001
	mouseeventfLeftDown    = 0x0002
	mouseeventfLeftUp      = 0x0004
	mouseeventfRightDown   = 0x0008
	mouseeventfRightUp     = 0x0010
	mouseeventfMiddleDown  = 0x0020
	mouseeventfMiddleUp    = 0x0040
	mouseeventfXDown       = 0x0080
	mouseeventfXUp         = 0x0100
	mouseeventfWheel       = 0x0800
	mouseeventfHWheel      = 0x1000
	mouseeventfVirtualDesk = 0x4000
	mouseeventfAbsolute    = 0x8000

	keyeventfExtendedKey = 0x0001
	keyeventfKeyUp       = 0x0002
	keyeventfScancode    = 0x0008
)

const (
	// silenceLimit ends control when the viewer sends nothing, not even the once-a-second heartbeat.
	silenceLimit = 5 * time.Second
	tickEvery    = 500 * time.Millisecond
	maxEvents    = 512
	maxWheel     = 120 * 20
	// releaseTries keeps retrying for a minute: Windows refuses input while a UAC prompt is open.
	releaseTries = 120
)

// Why a session ended.
const (
	EndHotkey  = "hotkey"
	EndBanner  = "banner"
	EndSilence = "silence"
	EndScreen  = "screen"
	EndStopped = "stopped"
)

// ErrBusy means somebody already has control.
var ErrBusy = errors.New("busy")

// Event is one action of the viewer. X and Y are parts of the shared picture, 0..1.
type Event struct {
	Type   string  `json:"t"` // "move", "button", "wheel", "key", "release"
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
	Button int     `json:"b"` // MouseEvent.button: 0 left, 1 middle, 2 right, 3 back, 4 forward
	Down   bool    `json:"d"`
	WheelX int     `json:"wx"` // 120 per notch, positive to the right
	WheelY int     `json:"wy"` // 120 per notch, positive up
	Code   string  `json:"c"`  // KeyboardEvent.code
}

// Input is one INPUT record for SendInput.
type Input struct {
	Keyboard bool
	DX, DY   int32
	Data     uint32
	Scan     uint16
	Flags    uint32
}

type system interface {
	monitors() []Monitor
	virtualScreen() Rect
	buttonsSwapped() bool
	send([]Input) error
	// blocked reports that Windows refuses input now: an administrator's window or the UAC screen.
	blocked() bool
}

// guard shows the sharer who has control and listens for the keyboard shortcut that takes it back.
type guard interface {
	// show must call onStop on a goroutine of its own.
	show(viewer string, screen Rect, onStop func(reason string)) (hotkey string, err error)
	// hide must not wait: it is called with the controller locked.
	hide()
}

type session struct {
	token    string
	monitor  Monitor
	lastSeen time.Time
	blocked  bool
	keys     []string // held down, in the order they were pressed
	buttons  []int
	done     chan struct{}
}

// Controller owns the one control session this computer can have.
type Controller struct {
	// OnEnd is called once when a session ends by itself or by the sharer's shortcut, not by Stop.
	OnEnd func(reason string)
	// OnBlocked tells when Windows starts or stops refusing the input.
	OnBlocked func(blocked bool)

	sys   system
	guard guard
	now   func() time.Time

	mu      sync.Mutex
	current *session
	stuck   []Input // key and button releases Windows has not accepted yet
}

// Start gives control over the shared screen. The token must come with every Apply.
func (c *Controller) Start(viewer, sourceID string, width, height int) (token, hotkey string, err error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.current != nil {
		return "", "", ErrBusy
	}
	monitor, err := pickMonitor(c.sys.monitors(), sourceID, width, height)
	if err != nil {
		return "", "", err
	}
	raw := make([]byte, 16)
	if _, err := rand.Read(raw); err != nil {
		return "", "", err
	}
	s := &session{token: hex.EncodeToString(raw), monitor: monitor, lastSeen: c.now(), done: make(chan struct{})}
	hotkey, err = c.guard.show(viewer, monitor.Bounds, func(reason string) { c.end(s, reason) })
	if err != nil {
		return "", "", err
	}
	c.current = s
	go c.watch(s)
	return s.token, hotkey, nil
}

// Apply plays the viewer's actions. An empty list is a heartbeat. False means there is no control.
func (c *Controller) Apply(token string, events []Event) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	s := c.current
	if s == nil || s.token != token || len(events) > maxEvents {
		return false
	}
	s.lastSeen = c.now()
	for _, event := range events {
		c.play(s, event)
	}
	return true
}

// Stop ends the session with this token; an empty token ends any session.
func (c *Controller) Stop(token string) {
	c.mu.Lock()
	s := c.current
	c.mu.Unlock()
	if s != nil && (token == "" || token == s.token) {
		c.finish(s)
	}
}

func (c *Controller) play(s *session, event Event) {
	switch event.Type {
	case "move":
		_ = c.sys.send([]Input{c.moveTo(s, event)})
	case "button":
		index := indexOf(s.buttons, event.Button)
		if event.Down == (index >= 0) { // already so, or a release of a button the viewer never pressed
			return
		}
		in, ok := buttonInput(event.Button, event.Down, c.sys.buttonsSwapped())
		if !ok {
			return
		}
		move := c.moveTo(s, event)
		if !event.Down {
			s.buttons = append(s.buttons[:index], s.buttons[index+1:]...)
			_ = c.sys.send([]Input{move})
			c.lift(in)
		} else if c.sys.send([]Input{move, in}) == nil {
			s.buttons = append(s.buttons, event.Button)
		}
	case "wheel":
		inputs := []Input{c.moveTo(s, event)}
		if y := clampWheel(event.WheelY); y != 0 {
			inputs = append(inputs, Input{Flags: mouseeventfWheel, Data: uint32(int32(y))})
		}
		if x := clampWheel(event.WheelX); x != 0 {
			inputs = append(inputs, Input{Flags: mouseeventfHWheel, Data: uint32(int32(x))})
		}
		_ = c.sys.send(inputs)
	case "key":
		index := indexOf(s.keys, event.Code)
		if !event.Down && index < 0 { // the sharer may be holding this key themselves
			return
		}
		in, ok := keyInput(event.Code, event.Down)
		if !ok {
			return
		}
		if !event.Down {
			s.keys = append(s.keys[:index], s.keys[index+1:]...)
			c.lift(in)
		} else if c.sys.send([]Input{in}) == nil && index < 0 {
			s.keys = append(s.keys, event.Code)
		}
	case "release":
		c.release(s)
	}
}

func (c *Controller) moveTo(s *session, event Event) Input {
	desk := c.sys.virtualScreen()
	x, y := pixelAt(s.monitor.Bounds, event.X, event.Y)
	return Input{
		DX:    absolute(x, desk.Left, desk.width()),
		DY:    absolute(y, desk.Top, desk.height()),
		Flags: mouseeventfMove | mouseeventfAbsolute | mouseeventfVirtualDesk,
	}
}

// release lifts everything the viewer still holds: buttons, then keys, modifiers last.
func (c *Controller) release(s *session) {
	var inputs []Input
	for _, button := range s.buttons {
		if in, ok := buttonInput(button, false, c.sys.buttonsSwapped()); ok {
			inputs = append(inputs, in)
		}
	}
	for _, modifiers := range []bool{false, true} {
		for _, code := range s.keys {
			if in, ok := keyInput(code, false); ok && isModifier(code) == modifiers {
				inputs = append(inputs, in)
			}
		}
	}
	s.buttons, s.keys = nil, nil
	c.lift(inputs...)
}

// lift sends key and button releases. Windows may refuse them, silently over an administrator's window,
// and the key would stay down for good, so those are sent again once input is accepted.
func (c *Controller) lift(releases ...Input) {
	if len(releases) == 0 || c.sendAccepted(releases) {
		return
	}
	c.stuck = append(c.stuck, releases...)
	if len(c.stuck) == len(releases) {
		go c.releaseStuck()
	}
}

func (c *Controller) sendAccepted(inputs []Input) bool {
	return !c.sys.blocked() && c.sys.send(inputs) == nil
}

func (c *Controller) releaseStuck() {
	for range releaseTries {
		time.Sleep(tickEvery)
		c.mu.Lock()
		if c.sendAccepted(c.stuck) {
			c.stuck = nil
			c.mu.Unlock()
			return
		}
		c.mu.Unlock()
	}
	c.mu.Lock()
	c.stuck = nil
	c.mu.Unlock()
}

func (c *Controller) watch(s *session) {
	ticker := time.NewTicker(tickEvery)
	defer ticker.Stop()
	for {
		select {
		case <-s.done:
			return
		case <-ticker.C:
			if reason := c.check(s); reason != "" {
				c.end(s, reason)
				return
			}
		}
	}
}

// check returns why the session must end now, or "" when it goes on.
func (c *Controller) check(s *session) string {
	c.mu.Lock()
	if c.current != s {
		c.mu.Unlock()
		return ""
	}
	if c.now().Sub(s.lastSeen) > silenceLimit {
		c.mu.Unlock()
		return EndSilence
	}
	// The resolution or the place of the monitor may have changed, or it was unplugged.
	found := false
	for _, m := range c.sys.monitors() {
		if m.Index == s.monitor.Index {
			s.monitor, found = m, true
		}
	}
	if !found {
		c.mu.Unlock()
		return EndScreen
	}
	blocked := c.sys.blocked()
	changed := blocked != s.blocked
	s.blocked = blocked
	c.mu.Unlock()
	if changed && c.OnBlocked != nil {
		c.OnBlocked(blocked)
	}
	return ""
}

// end is for endings the page does not know about yet.
func (c *Controller) end(s *session, reason string) {
	if c.finish(s) && c.OnEnd != nil {
		c.OnEnd(reason)
	}
}

func (c *Controller) finish(s *session) bool {
	c.mu.Lock()
	if c.current != s {
		c.mu.Unlock()
		return false
	}
	c.current = nil
	close(s.done)
	c.release(s)
	c.guard.hide()
	c.mu.Unlock()
	return true
}

func buttonInput(button int, down, swapped bool) (Input, bool) {
	// SendInput presses the physical button, Windows then swaps it for left-handed people.
	if swapped && (button == 0 || button == 2) {
		button = 2 - button
	}
	pick := func(downFlag, upFlag, data uint32) (Input, bool) {
		if down {
			return Input{Flags: downFlag, Data: data}, true
		}
		return Input{Flags: upFlag, Data: data}, true
	}
	switch button {
	case 0:
		return pick(mouseeventfLeftDown, mouseeventfLeftUp, 0)
	case 1:
		return pick(mouseeventfMiddleDown, mouseeventfMiddleUp, 0)
	case 2:
		return pick(mouseeventfRightDown, mouseeventfRightUp, 0)
	case 3, 4:
		return pick(mouseeventfXDown, mouseeventfXUp, uint32(button-2))
	}
	return Input{}, false
}

func clampWheel(v int) int { return max(-maxWheel, min(maxWheel, v)) }

func indexOf[T comparable](list []T, item T) int {
	for i, v := range list {
		if v == item {
			return i
		}
	}
	return -1
}
