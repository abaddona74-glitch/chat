//go:build windows

package main

import (
	"time"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/svc"
	"golang.org/x/sys/windows/svc/mgr"
)

// serviceBinaryPath is the command line stored in the service configuration.
// The path is quoted so installs under a folder with spaces still work.
func serviceBinaryPath() string {
	return `"` + exePath() + `" run`
}

// installService registers the monitor as an auto-start Windows service. It is
// idempotent: an existing install is re-pointed at the current binary and
// restarted, so upgrading Chat Desktop also upgrades the monitor.
func installService() error {
	m, err := mgr.Connect()
	if err != nil {
		return err
	}
	defer m.Disconnect()

	cfg := mgr.Config{
		DisplayName:    serviceDisplayName,
		Description:    serviceDesc,
		StartType:      mgr.StartAutomatic,
		ErrorControl:   mgr.ErrorNormal,
		ServiceType:    windows.SERVICE_WIN32_OWN_PROCESS,
		BinaryPathName: serviceBinaryPath(),
	}

	s, err := m.OpenService(serviceName)
	if err != nil {
		s, err = m.CreateService(serviceName, `"`+exePath()+`"`, cfg, "run")
		if err != nil {
			return err
		}
	} else {
		// Keep an existing install pointed at the current executable.
		_ = s.UpdateConfig(cfg)
	}
	defer s.Close()

	st, qerr := s.Query()
	if qerr == nil && st.State == svc.Running {
		// Restart so a freshly extracted binary actually runs.
		_, _ = s.Control(svc.Stop)
		for i := 0; i < 50; i++ {
			st, qerr = s.Query()
			if qerr != nil || st.State == svc.Stopped {
				break
			}
			time.Sleep(200 * time.Millisecond)
		}
	}

	if err := s.Start(); err != nil {
		// A concurrent start (for example the SCM racing us after install)
		// is not a failure.
		if st2, qerr := s.Query(); qerr == nil && st2.State != svc.Stopped {
			return nil
		}
		return err
	}
	return nil
}

// uninstallService stops and deletes the service. Missing service is treated as
// success so the UI can call this unconditionally.
func uninstallService() error {
	m, err := mgr.Connect()
	if err != nil {
		return err
	}
	defer m.Disconnect()

	s, err := m.OpenService(serviceName)
	if err != nil {
		return nil
	}
	defer s.Close()

	_, _ = s.Control(svc.Stop)

	// Wait for the supervisor to terminate its agents before deleting.
	for i := 0; i < 50; i++ {
		st, qerr := s.Query()
		if qerr != nil || st.State == svc.Stopped {
			break
		}
		time.Sleep(200 * time.Millisecond)
	}

	return s.Delete()
}
