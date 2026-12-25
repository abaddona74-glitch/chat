//go:build windows

package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"wails-desktop/internal/serveraddr"
)

// The monitor executable is extracted into the same ChatData directory the
// desktop app uses, so its own executable directory IS the data directory.
// That keeps the auth file and the offline queue next to the app config.

func exePath() string {
	p, err := os.Executable()
	if err != nil {
		return ""
	}
	return p
}

func dataDir() string {
	p := exePath()
	if p == "" {
		return "."
	}
	return filepath.Dir(p)
}

func authFilePath() string {
	return filepath.Join(dataDir(), "auth.json")
}

func queueFilePath() string {
	return filepath.Join(dataDir(), "activity-queue.jsonl")
}

func logFilePath() string {
	return filepath.Join(dataDir(), "chat-monitor.log")
}

// authConfig is written by the desktop app whenever the user logs in or the
// server URL changes. The agent re-reads it on every flush so a refreshed
// token is picked up without restarting anything.
type authConfig struct {
	Token     string `json:"token"`
	ServerURL string `json:"serverUrl"`
}

func readAuth() authConfig {
	var cfg authConfig
	data, err := os.ReadFile(authFilePath())
	if err != nil {
		return cfg
	}
	_ = json.Unmarshal(data, &cfg)
	if cfg.ServerURL == "" {
		cfg.ServerURL = serveraddr.BuiltIn
	}
	return cfg
}

func appendLog(format string, args ...any) {
	f, err := os.OpenFile(logFilePath(), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return
	}
	defer f.Close()
	_, _ = f.WriteString(time.Now().Format("2006-01-02 15:04:05") + " " + fmt.Sprintf(format, args...) + "\r\n")
}
