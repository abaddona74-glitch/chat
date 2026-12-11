//go:build windows

package main

import (
	"unsafe"

	"golang.org/x/sys/windows"
)

// activeSessions returns the IDs of all currently active (logged-on, unlocked)
// interactive sessions. Session 0 is the service session and is skipped.
func activeSessions() []uint32 {
	var info *windows.WTS_SESSION_INFO
	var count uint32
	if err := windows.WTSEnumerateSessions(0, 0, 1, &info, &count); err != nil {
		return nil
	}
	defer windows.WTSFreeMemory(uintptr(unsafe.Pointer(info)))

	sessions := make([]uint32, 0, count)
	for i := uint32(0); i < count; i++ {
		// #nosec G103 - array indexing over a C-allocated slice, bounded by count.
		s := (*windows.WTS_SESSION_INFO)(unsafe.Pointer(uintptr(unsafe.Pointer(info)) + uintptr(i)*unsafe.Sizeof(*info)))
		if s.State != windows.WTSActive {
			continue
		}
		if s.SessionID == 0 {
			continue
		}
		sessions = append(sessions, s.SessionID)
	}
	return sessions
}

func isSessionActive(sid uint32) bool {
	for _, s := range activeSessions() {
		if s == sid {
			return true
		}
	}
	return false
}
