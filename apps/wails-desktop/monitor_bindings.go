package main

import (
	"bytes"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"golang.org/x/sys/windows"
)

// The monitor service executable is embedded into ChatDesktop.exe so the
// updater only has to download one file. It is extracted into ChatData/ on
// demand (install / status).
//
//go:embed all:embedded
var monitorAssets embed.FS

const (
	monitorExeName   = "chat-monitor.exe"
	defaultServerURL = "https://chat-app.84-247-170-241.sslip.io"
)

// MonitorAuth is what the per-session agent reads to authenticate uploads.
type MonitorAuth struct {
	Token     string `json:"token"`
	ServerURL string `json:"serverUrl"`
}

// MonitorStatus is the UI-facing state of the background monitor.
type MonitorStatus struct {
	Installed bool   `json:"installed"`
	Running   bool   `json:"running"`
	State     string `json:"state"`
	ExePath   string `json:"exePath"`
	DataDir   string `json:"dataDir"`
	HasAuth   bool   `json:"hasAuth"`
	Queued    int    `json:"queued"`
	LastLog   string `json:"lastLog"`
	Error     string `json:"error,omitempty"`
}

func monitorExePath() string {
	return filepath.Join(getDataDir(), monitorExeName)
}

func monitorAuthPath() string {
	return filepath.Join(getDataDir(), "auth.json")
}

func monitorQueuePath() string {
	return filepath.Join(getDataDir(), "activity-queue.jsonl")
}

func monitorLogPath() string {
	return filepath.Join(getDataDir(), "chat-monitor.log")
}

// extractMonitor writes the embedded monitor binary into ChatData.
//
// A running service keeps its image file locked, but Windows still allows the
// file to be renamed. So an upgrade renames the old binary out of the way and
// moves the new one into place; the service is restarted afterwards by the
// elevated `install` call.
func extractMonitor() (string, error) {
	target := monitorExePath()

	embedded, err := fs.ReadFile(monitorAssets, "embedded/"+monitorExeName)
	if err != nil {
		return "", fmt.Errorf("monitor binary topilmadi: %w", err)
	}

	// Compare content, not size: rebuilds frequently keep the same byte length,
	// so a size-only check silently keeps an outdated binary installed.
	if cur, err := os.ReadFile(target); err == nil && bytes.Equal(cur, embedded) {
		return target, nil
	}

	tmp := target + ".tmp"
	if err := os.WriteFile(tmp, embedded, 0o755); err != nil {
		return "", fmt.Errorf("monitor nusxalashda xato: %w", err)
	}

	// Move a locked binary aside first (rename works even while running).
	if _, err := os.Stat(target); err == nil {
		old := target + ".old"
		_ = os.Remove(old)
		_ = os.Rename(target, old)
	}

	if err := os.Rename(tmp, target); err != nil {
		_ = os.Remove(tmp)
		if _, statErr := os.Stat(target); statErr == nil {
			// Old binary still in place — usable, just not the newest build.
			return target, nil
		}
		return "", fmt.Errorf("monitor o'rnatishda xato: %w", err)
	}
	return target, nil
}

// SaveMonitorAuth stores the bearer token + server URL the agent uploads with.
// Called by the frontend on login and on startup.
func (a *App) SaveMonitorAuth(token string, serverURL string) bool {
	token = strings.TrimSpace(token)
	if token == "" {
		return false
	}
	serverURL = strings.TrimSpace(serverURL)
	if serverURL == "" {
		serverURL = defaultServerURL
	}
	cfg := MonitorAuth{Token: token, ServerURL: serverURL}
	data, err := json.Marshal(cfg)
	if err != nil {
		return false
	}
	if err := os.WriteFile(monitorAuthPath(), data, 0o644); err != nil {
		return false
	}
	return true
}

// GetMonitorAuth returns the stored credentials (token empty if not set).
func (a *App) GetMonitorAuth() MonitorAuth {
	var cfg MonitorAuth
	if data, err := os.ReadFile(monitorAuthPath()); err == nil {
		_ = json.Unmarshal(data, &cfg)
	}
	if cfg.ServerURL == "" {
		cfg.ServerURL = defaultServerURL
	}
	return cfg
}

// ClearMonitorAuth removes stored credentials (used on logout).
func (a *App) ClearMonitorAuth() bool {
	if err := os.Remove(monitorAuthPath()); err != nil && !os.IsNotExist(err) {
		return false
	}
	return true
}

// GetActivityMonitorStatus reports whether the Windows service is installed and
// running. It runs the monitor binary's `status` subcommand, which inspects the
// service registry key and a global mutex — no elevation needed.
func (a *App) GetActivityMonitorStatus() MonitorStatus {
	st := MonitorStatus{
		State:   "not_installed",
		ExePath: monitorExePath(),
		DataDir: getDataDir(),
	}
	if _, err := os.Stat(monitorAuthPath()); err == nil {
		st.HasAuth = true
	}
	st.Queued = countQueueLines(monitorQueuePath())
	st.LastLog = readLastLogLine(monitorLogPath())

	exe := monitorExePath()
	if _, err := os.Stat(exe); err != nil {
		return st
	}

	out, err := runMonitorCmd(exe, "status")
	if err != nil {
		st.Error = err.Error()
		return st
	}

	var parsed struct {
		Installed bool   `json:"installed"`
		Running   bool   `json:"running"`
		State     string `json:"state"`
	}
	if err := json.Unmarshal(bytes.TrimSpace(out), &parsed); err != nil {
		st.Error = "status javobi tushunarsiz"
		return st
	}

	st.Installed = parsed.Installed
	st.Running = parsed.Running
	st.State = parsed.State
	return st
}

// InstallActivityMonitor extracts the embedded binary and registers the service
// with administrator rights (one UAC prompt).
func (a *App) InstallActivityMonitor() (MonitorStatus, error) {
	exe, err := extractMonitor()
	if err != nil {
		return a.GetActivityMonitorStatus(), err
	}

	if err := runElevated(exe, "install"); err != nil {
		return a.GetActivityMonitorStatus(), err
	}

	st := a.waitForMonitor(func(s MonitorStatus) bool { return s.Installed }, 45*time.Second)
	if !st.Installed {
		return st, errors.New("xizmat o'rnatilmadi. UAC ruxsati berilganini tekshiring.")
	}
	return st, nil
}

// UninstallActivityMonitor stops and removes the service (one UAC prompt).
func (a *App) UninstallActivityMonitor() (MonitorStatus, error) {
	exe := monitorExePath()
	if _, err := os.Stat(exe); err != nil {
		return a.GetActivityMonitorStatus(), errors.New("monitor fayli topilmadi")
	}

	if err := runElevated(exe, "uninstall"); err != nil {
		return a.GetActivityMonitorStatus(), err
	}

	st := a.waitForMonitor(func(s MonitorStatus) bool { return !s.Installed }, 45*time.Second)
	if st.Installed {
		return st, errors.New("xizmat o'chirilmadi. UAC ruxsati berilganini tekshiring.")
	}
	return st, nil
}

// RestartActivityMonitor restarts the service (requires the same UAC prompt as
// install, because SCM control is an admin operation).
func (a *App) RestartActivityMonitor() (MonitorStatus, error) {
	return a.InstallActivityMonitor()
}

func (a *App) waitForMonitor(pred func(MonitorStatus) bool, timeout time.Duration) MonitorStatus {
	deadline := time.Now().Add(timeout)
	st := MonitorStatus{State: "unknown"}
	for {
		st = a.GetActivityMonitorStatus()
		if pred(st) || time.Now().After(deadline) {
			return st
		}
		time.Sleep(700 * time.Millisecond)
	}
}

func runMonitorCmd(exe string, args ...string) ([]byte, error) {
	cmd := exec.Command(exe, args...)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		msg := strings.TrimSpace(stderr.String())
		if msg == "" {
			msg = err.Error()
		}
		return nil, errors.New(msg)
	}
	return stdout.Bytes(), nil
}

// runElevated starts the monitor binary with the `runas` verb, which triggers
// the UAC consent dialog.
func runElevated(exe string, arg string) error {
	verb, _ := windows.UTF16PtrFromString("runas")
	file, _ := windows.UTF16PtrFromString(exe)
	args, _ := windows.UTF16PtrFromString(arg)
	cwd, _ := windows.UTF16PtrFromString(filepath.Dir(exe))

	if err := windows.ShellExecute(0, verb, file, args, cwd, windows.SW_HIDE); err != nil {
		if err == windows.ERROR_CANCELLED {
			return errors.New("UAC ruxsati rad etildi")
		}
		return fmt.Errorf("xizmatni ishga tushirib bo'lmadi: %w", err)
	}
	return nil
}

func countQueueLines(path string) int {
	data, err := os.ReadFile(path)
	if err != nil || len(data) == 0 {
		return 0
	}
	return bytes.Count(data, []byte{'\n'})
}

func readLastLogLine(path string) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()

	info, err := f.Stat()
	if err != nil {
		return ""
	}
	const tail = 4096
	offset := info.Size() - tail
	if offset < 0 {
		offset = 0
	}
	buf := make([]byte, info.Size()-offset)
	if _, err := f.ReadAt(buf, offset); err != nil && err.Error() != "EOF" {
		return ""
	}
	lines := strings.Split(strings.TrimRight(string(buf), "\r\n"), "\n")
	if len(lines) == 0 {
		return ""
	}
	return strings.TrimSpace(lines[len(lines)-1])
}
