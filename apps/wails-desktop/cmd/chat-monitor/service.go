//go:build windows

package main

import (
	"strconv"
	"sync"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
	"golang.org/x/sys/windows/svc"
)

const (
	scanInterval = 20 * time.Second
)

// runningAgent tracks one agent process launched into an interactive session.
type runningAgent struct {
	session uint32
	pid     uint32
	handle  windows.Handle
}

// supervisor owns the per-session agent processes.
type supervisor struct {
	mu     sync.Mutex
	agents map[uint32]*runningAgent
	rescan chan struct{}
	stop   chan struct{}
	wg     sync.WaitGroup
}

func newSupervisor() *supervisor {
	return &supervisor{
		agents: make(map[uint32]*runningAgent),
		rescan: make(chan struct{}, 1),
		stop:   make(chan struct{}),
	}
}

func (s *supervisor) start() {
	s.wg.Add(1)
	go s.loop()
}

func (s *supervisor) loop() {
	defer s.wg.Done()

	s.reconcile()
	ticker := time.NewTicker(scanInterval)
	defer ticker.Stop()

	for {
		select {
		case <-s.stop:
			s.terminateAll()
			return
		case <-ticker.C:
			s.reconcile()
		case <-s.rescan:
			s.reconcile()
		}
	}
}

func (s *supervisor) triggerRescan() {
	select {
	case s.rescan <- struct{}{}:
	default:
	}
}

func (s *supervisor) shutdown() {
	close(s.stop)
	s.wg.Wait()
}

// reconcile makes the set of running agents match the set of active sessions.
func (s *supervisor) reconcile() {
	s.mu.Lock()
	defer s.mu.Unlock()

	// Drop agents whose process already exited.
	for sid, a := range s.agents {
		if !processAlive(a.handle) {
			appendLog("agent for session %d exited (code %d)", sid, processExitCode(a.handle))
			_ = windows.CloseHandle(a.handle)
			delete(s.agents, sid)
		}
	}

	active := activeSessions()
	wanted := make(map[uint32]bool, len(active))
	for _, sid := range active {
		wanted[sid] = true
		if _, ok := s.agents[sid]; ok {
			continue
		}
		agent, err := launchAgent(sid)
		if err != nil {
			appendLog("launch agent for session %d: %v", sid, err)
			continue
		}
		s.agents[sid] = agent
		appendLog("agent started for session %d (pid %d)", sid, agent.pid)
	}

	// Kill agents whose session is no longer active.
	for sid, a := range s.agents {
		if wanted[sid] {
			continue
		}
		appendLog("session %d gone, stopping agent pid %d", sid, a.pid)
		_ = windows.TerminateProcess(a.handle, 0)
		_ = windows.CloseHandle(a.handle)
		delete(s.agents, sid)
	}
}

func (s *supervisor) terminateAll() {
	s.mu.Lock()
	defer s.mu.Unlock()
	for sid, a := range s.agents {
		_ = windows.TerminateProcess(a.handle, 0)
		_ = windows.CloseHandle(a.handle)
		delete(s.agents, sid)
	}
}

// launchAgent starts `chat-monitor.exe agent --session <sid>` inside the given
// interactive session, using that user's own token so the process sees the
// user's desktop.
func launchAgent(session uint32) (*runningAgent, error) {
	var userToken windows.Token
	if err := windows.WTSQueryUserToken(session, &userToken); err != nil {
		return nil, err
	}
	defer userToken.Close()

	var primaryToken windows.Token
	if err := windows.DuplicateTokenEx(
		userToken,
		windows.TOKEN_ALL_ACCESS,
		nil,
		windows.SecurityImpersonation,
		windows.TokenPrimary,
		&primaryToken,
	); err != nil {
		return nil, err
	}
	defer primaryToken.Close()

	var env *uint16
	if err := windows.CreateEnvironmentBlock(&env, primaryToken, false); err != nil {
		return nil, err
	}
	defer windows.DestroyEnvironmentBlock(env)

	exe := exePath()
	cmdline := `"` + exe + `" agent --session ` + strconv.FormatUint(uint64(session), 10)

	si := new(windows.StartupInfo)
	si.Cb = uint32(unsafe.Sizeof(*si))
	si.Desktop = mustUTF16("winsta0\\default")

	var pi windows.ProcessInformation
	err := windows.CreateProcessAsUser(
		primaryToken,
		nil,
		mustUTF16(cmdline),
		nil,
		nil,
		false,
		windows.CREATE_UNICODE_ENVIRONMENT|windows.CREATE_NO_WINDOW|windows.CREATE_NEW_PROCESS_GROUP,
		env,
		mustUTF16(dataDir()),
		si,
		&pi,
	)
	if err != nil {
		return nil, err
	}
	_ = windows.CloseHandle(pi.Thread)

	return &runningAgent{session: session, pid: pi.ProcessId, handle: pi.Process}, nil
}

// serviceHandler is the svc.Handler implementation.
type serviceHandler struct {
	sup *supervisor
}

func (h *serviceHandler) Execute(args []string, r <-chan svc.ChangeRequest, s chan<- svc.Status) (bool, uint32) {
	const accepted = svc.AcceptStop | svc.AcceptShutdown | svc.AcceptSessionChange
	s <- svc.Status{State: svc.StartPending}

	ensureCreateProcessPrivileges()

	h.sup = newSupervisor()
	h.sup.start()

	// Advertise the running state to the non-elevated desktop UI.
	if m, err := createServiceMutex(); err == nil {
		defer windows.CloseHandle(m)
	} else {
		appendLog("create service mutex: %v", err)
	}

	s <- svc.Status{State: svc.Running, Accepts: accepted}
	appendLog("service running")

loop:
	for req := range r {
		switch req.Cmd {
		case svc.Interrogate:
			s <- req.CurrentStatus
		case svc.Stop, svc.Shutdown:
			appendLog("service stopping (%d)", req.Cmd)
			s <- svc.Status{State: svc.StopPending}
			h.sup.shutdown()
			break loop
		case svc.SessionChange:
			switch req.EventType {
			case windows.WTS_SESSION_LOGON,
				windows.WTS_SESSION_LOGOFF,
				windows.WTS_SESSION_LOCK,
				windows.WTS_SESSION_UNLOCK,
				windows.WTS_CONSOLE_CONNECT,
				windows.WTS_CONSOLE_DISCONNECT:
				h.sup.triggerRescan()
			}
		}
	}

	return false, 0
}

func runService() error {
	return svc.Run(serviceName, &serviceHandler{})
}

// serviceStatus is the JSON shape returned by the `status` subcommand and
// surfaced to the desktop UI.
type statusInfo struct {
	Installed bool   `json:"installed"`
	Running   bool   `json:"running"`
	State     string `json:"state"`
	Error     string `json:"error,omitempty"`
}

// serviceMutexName is created by the service while it is running. The desktop
// app (which is not elevated) can therefore detect the running state without
// talking to the Service Control Manager.
const serviceMutexName = `Global\chat-monitor-service`

// createServiceMutex creates the global mutex the desktop UI probes.
//
// An explicit DACL is required: objects created by LocalSystem default to
// SYSTEM + Administrators only, and the desktop app runs with a filtered
// (non-elevated) token. With a default DACL OpenMutex fails with access denied
// and the UI would report "stopped" while the service is running. Everyone only
// needs SYNCHRONIZE, which GR grants.
func createServiceMutex() (windows.Handle, error) {
	sd, err := windows.SecurityDescriptorFromString("D:(A;;GA;;;SY)(A;;GA;;;BA)(A;;GR;;;WD)")
	if err != nil {
		return 0, err
	}
	sa := &windows.SecurityAttributes{
		Length:             uint32(unsafe.Sizeof(windows.SecurityAttributes{})),
		SecurityDescriptor: sd,
	}
	h, err := windows.CreateMutex(sa, false, mustUTF16(serviceMutexName))
	if err == windows.ERROR_ALREADY_EXISTS {
		return h, nil
	}
	return h, err
}

func serviceStatus() statusInfo {
	var out statusInfo

	key, err := registry.OpenKey(
		registry.LOCAL_MACHINE,
		`SYSTEM\CurrentControlSet\Services\`+serviceName,
		registry.QUERY_VALUE,
	)
	if err == nil {
		out.Installed = true
		_ = key.Close()
	}

	h, err := windows.OpenMutex(windows.SYNCHRONIZE, false, mustUTF16(serviceMutexName))
	if err == nil {
		out.Running = true
		_ = windows.CloseHandle(h)
	} else if running, qerr := queryServiceRunning(); qerr == nil {
		// Older service builds created the mutex with the default LocalSystem
		// DACL, so a non-elevated OpenMutex fails with access denied even while
		// the service runs. Fall back to the Service Control Manager, which
		// grants interactive users SERVICE_QUERY_STATUS on the service.
		out.Running = running
	}

	switch {
	case out.Running:
		out.State = "running"
	case out.Installed:
		out.State = "stopped"
	default:
		out.State = "not_installed"
	}
	return out
}

// queryServiceRunning asks the Service Control Manager for the service state.
// It works without elevation because the default service DACL grants
// interactive users SERVICE_QUERY_STATUS.
func queryServiceRunning() (bool, error) {
	mgr, err := windows.OpenSCManager(nil, nil, windows.SC_MANAGER_CONNECT)
	if err != nil {
		return false, err
	}
	defer windows.CloseHandle(mgr)

	name := mustUTF16(serviceName)
	s, err := windows.OpenService(mgr, name, windows.SERVICE_QUERY_STATUS)
	if err != nil {
		return false, err
	}
	defer windows.CloseHandle(s)

	var st windows.SERVICE_STATUS
	if err := windows.QueryServiceStatus(s, &st); err != nil {
		return false, err
	}

	switch st.CurrentState {
	case windows.SERVICE_RUNNING,
		windows.SERVICE_START_PENDING,
		windows.SERVICE_CONTINUE_PENDING,
		windows.SERVICE_PAUSED,
		windows.SERVICE_PAUSE_PENDING:
		return true, nil
	default:
		return false, nil
	}
}
