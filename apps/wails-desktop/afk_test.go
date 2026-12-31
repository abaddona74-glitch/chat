package main

import (
	"testing"
	"time"
	"unsafe"
)

func TestPadStructSizes(t *testing.T) {
	if got := unsafe.Sizeof(xinputState{}); got != 16 {
		t.Errorf("XINPUT_STATE is 16 bytes, got %d", got)
	}
	if got := unsafe.Sizeof(joyInfoEx{}); got != 52 {
		t.Errorf("JOYINFOEX is 52 bytes, got %d", got)
	}
}

func TestAfkMinutes(t *testing.T) {
	for idle, want := range map[time.Duration]int{
		0:                               0,
		5*time.Minute - 1:               0,
		5 * time.Minute:                 5,
		12*time.Minute + 40*time.Second: 12,
		59 * time.Minute:                59,
		119 * time.Minute:               60,
		2 * time.Hour:                   120,
	} {
		if got := afkMinutes(idle); got != want {
			t.Errorf("afkMinutes(%v) = %d, want %d", idle, got, want)
		}
	}
}

func TestPadWatcher(t *testing.T) {
	const id = xinputPads // the first winmm pad
	pad, plugged := padState{axes: [6]int32{32768, 32768}}, false
	w := &padWatcher{
		read:   func(i int) (padState, bool) { return pad, plugged && i == id },
		rescan: func() {},
		pads:   map[int]padState{},
	}
	now := time.Now()
	check := func(step string, want bool) {
		t.Helper()
		now = now.Add(afkPollEvery)
		if got := w.touched(now); got != want {
			t.Errorf("%s: touched = %v, want %v", step, got, want)
		}
	}

	check("no pad", false)
	plugged = true
	check("plugged in, not looked for yet", false)
	now = now.Add(padRescanEvery)
	check("found", false)
	check("lying still", false)
	pad.axes[0] += 3000
	check("stick drift", false)
	pad.axes[0] = 60000
	check("stick pushed", true)
	check("stick held", false)
	pad.buttons = 1
	check("button down", true)
	pad.buttons = 0
	check("button up", true)
	pad.pov = 9000
	check("d-pad", true)
	plugged = false
	check("unplugged", false)
	if len(w.pads) != 0 {
		t.Error("an unplugged pad is still polled")
	}
}

// Calls the real DLLs: a wrong signature would crash, and slow reads would cost game frames.
func TestReadRealPads(t *testing.T) {
	w := newPadWatcher()
	now := time.Now()
	timed := func(at time.Time) time.Duration {
		start := time.Now()
		w.touched(at)
		return time.Since(start)
	}
	t.Logf("first scan: %v", timed(now))
	t.Logf("poll: %v", timed(now.Add(afkPollEvery)))
	for i := 1; i <= 3; i++ {
		t.Logf("next scan: %v", timed(now.Add(time.Duration(i)*padRescanEvery)))
	}
	t.Logf("pads: %d", len(w.pads))
}
