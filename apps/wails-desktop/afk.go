package main

import (
	goruntime "runtime"
	"time"
	"unsafe"

	"github.com/wailsapp/wails/v2/pkg/runtime"
	"golang.org/x/sys/windows"
)

// ── AFK DETECTION ──
// GetLastInputInfo only knows the keyboard and mouse, so somebody playing with a gamepad would
// look away. Gamepads are read here as well: XInput for Xbox pads, winmm for the others
// (DualShock, DualSense, wheels).

const (
	afkAfter       = 5 * time.Minute
	afkPollEvery   = 500 * time.Millisecond
	padRescanEvery = 30 * time.Second // looking for unplugged pads is slow
	padAxisMove    = 65536 / 8        // smaller changes are stick drift

	xinputPads = 4
	winmmPads  = 16
	joyAll     = 0xFF // JOY_RETURNALL
)

var (
	xinput               = windows.NewLazySystemDLL("xinput1_4.dll")
	procXInputGetState   = xinput.NewProc("XInputGetState")
	procJoyGetPosEx      = winmm.NewProc("joyGetPosEx")
	procJoyConfigChanged = winmm.NewProc("joyConfigChanged")
)

// xinputState is XINPUT_STATE.
type xinputState struct {
	packet                       uint32
	buttons                      uint16
	leftTrigger, rightTrigger    uint8
	leftX, leftY, rightX, rightY int16
}

// joyInfoEx is JOYINFOEX.
type joyInfoEx struct {
	size, flags          uint32
	axes                 [6]uint32
	buttons, buttonCount uint32
	pov                  uint32
	reserved1, reserved2 uint32
}

// padState is one gamepad at one moment. Axes go from 0 to 65535.
type padState struct {
	buttons, pov uint32
	axes         [6]int32
}

func (p padState) movedFrom(old padState) bool {
	if p.buttons != old.buttons || p.pov != old.pov {
		return true
	}
	for i, axis := range p.axes {
		if d := axis - old.axes[i]; d > padAxisMove || d < -padAxisMove {
			return true
		}
	}
	return false
}

// readPad reads pad id: XInput pads come first, then the winmm ones.
func readPad(id int) (padState, bool) {
	if id < xinputPads {
		if procXInputGetState.Find() != nil {
			return padState{}, false
		}
		var s xinputState
		if r, _, _ := procXInputGetState.Call(uintptr(id), uintptr(unsafe.Pointer(&s))); r != 0 {
			return padState{}, false
		}
		return padState{
			buttons: uint32(s.buttons),
			axes: [6]int32{
				int32(s.leftX) + 32768, int32(s.leftY) + 32768,
				int32(s.rightX) + 32768, int32(s.rightY) + 32768,
				int32(s.leftTrigger) * 257, int32(s.rightTrigger) * 257,
			},
		}, true
	}

	info := joyInfoEx{flags: joyAll}
	info.size = uint32(unsafe.Sizeof(info))
	if r, _, _ := procJoyGetPosEx.Call(uintptr(id-xinputPads), uintptr(unsafe.Pointer(&info))); r != 0 {
		return padState{}, false
	}
	state := padState{buttons: info.buttons, pov: info.pov}
	for i, axis := range info.axes {
		state.axes[i] = int32(axis)
	}
	return state, true
}

// padWatcher tells when any gamepad is touched.
type padWatcher struct {
	read     func(id int) (padState, bool)
	rescan   func()
	pads     map[int]padState
	nextScan time.Time
}

func newPadWatcher() *padWatcher {
	return &padWatcher{
		read: readPad,
		// Without this winmm never sees a pad plugged in after the app started.
		rescan: func() { procJoyConfigChanged.Call(0) },
		pads:   map[int]padState{},
	}
}

// touched reports whether a pad has moved since the state last counted as a move.
func (w *padWatcher) touched(now time.Time) bool {
	scan := !now.Before(w.nextScan)
	if scan {
		w.nextScan = now.Add(padRescanEvery)
		w.rescan()
	}

	touched := false
	for id := 0; id < xinputPads+winmmPads; id++ {
		old, known := w.pads[id]
		if !known && !scan {
			continue
		}
		state, ok := w.read(id)
		if !ok {
			delete(w.pads, id)
			continue
		}
		if !known {
			w.pads[id] = state
		} else if state.movedFrom(old) {
			w.pads[id] = state
			touched = true
		}
	}
	return touched
}

// afkMinutes is 0 while the user is here. From an hour on it only changes hourly, as every
// change is sent to everybody.
func afkMinutes(idle time.Duration) int {
	if idle < afkAfter {
		return 0
	}
	if idle >= time.Hour {
		return int(idle/time.Hour) * 60
	}
	return int(idle / time.Minute)
}

// startAfkMonitor emits "presence:afk" with the minutes away, 0 when the user is back.
func (a *App) startAfkMonitor() {
	goruntime.LockOSThread() // winmm reads pads through COM
	defer goruntime.UnlockOSThread()

	ticker := time.NewTicker(afkPollEvery)
	defer ticker.Stop()

	pads := newPadWatcher()
	// Ticks rather than time.Time: they go on while the PC sleeps, like GetLastInputInfo.
	var padTick uintptr
	last := 0

	for {
		select {
		case <-a.ctx.Done():
			return
		case now := <-ticker.C:
			tick, _, _ := procGetTickCount64.Call()
			if pads.touched(now) {
				padTick = tick
			}
			idleMs := min(a.GetSystemIdleTimeMs(), int64(tick-padTick))
			if minutes := afkMinutes(time.Duration(idleMs) * time.Millisecond); minutes != last {
				last = minutes
				runtime.EventsEmit(a.ctx, "presence:afk", minutes)
			}
		}
	}
}
