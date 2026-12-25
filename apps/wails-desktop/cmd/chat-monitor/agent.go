//go:build windows

package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"golang.org/x/sys/windows"

	"wails-desktop/internal/serveraddr"
)

const (
	sampleInterval = 15 * time.Second
	flushEvery     = 30 * time.Second
	flushBatch     = 20
	httpTimeout    = 15 * time.Second
	titleLimit     = 300
)

func parseSessionArg(args []string) uint32 {
	for i, a := range args {
		if a == "--session" && i+1 < len(args) {
			var sid uint32
			_, _ = fmt.Sscanf(args[i+1], "%d", &sid)
			return sid
		}
	}
	return 0
}

// runAgent samples the interactive desktop of the session it was launched
// into. It is started by the service with the user's token, so it runs in the
// same session as the user and can read foreground window state.
func runAgent(args []string) error {
	sid := parseSessionArg(args)
	if sid == 0 {
		return errors.New("agent: --session is required")
	}

	// One agent per session. Local\ namespace works without
	// SeCreateGlobalPrivilege, which the user token does not carry.
	name := fmt.Sprintf(`Local\chat-monitor-agent-%d`, sid)
	h, err := windows.CreateMutex(nil, false, mustUTF16(name))
	if err == windows.ERROR_ALREADY_EXISTS {
		if h != 0 {
			_ = windows.CloseHandle(h)
		}
		return nil
	}
	if err != nil && err != windows.ERROR_ALREADY_EXISTS {
		return err
	}
	defer windows.CloseHandle(h)

	appendLog("agent started in session %d", sid)

	pending := len(readQueue())
	lastFlush := time.Now()
	lastTick := time.Now()

	// Try to push anything left over from a previous run right away.
	if pending > 0 {
		if flushActivity() {
			pending = 0
			lastFlush = time.Now()
		}
	}

	ticker := time.NewTicker(sampleInterval)
	defer ticker.Stop()

	for range ticker.C {
		now := time.Now()
		elapsed := now.Sub(lastTick).Milliseconds()
		lastTick = now

		app, title := foregroundProcess()
		idle := getSystemIdleMs()

		if app != "" || title != "" {
			s := sample{
				App:        app,
				Title:      truncate(title, titleLimit),
				IdleMs:     idle,
				DurationMs: elapsed,
				TS:         now.UnixMilli(),
			}
			appendQueue(s)
			pending++
		}

		if pending >= flushBatch || (pending > 0 && time.Since(lastFlush) >= flushEvery) {
			if flushActivity() {
				pending = 0
				lastFlush = time.Now()
			}
		}

		// The service also kills agents whose session disappears; this is a
		// second guard for the case where the service itself is not running.
		if !isSessionActive(sid) {
			appendLog("agent leaving: session %d no longer active", sid)
			if pending > 0 {
				_ = flushActivity()
			}
			return nil
		}
	}

	return nil
}

// flushActivity uploads the whole queue in one request. The queue file is
// cleared only after the server confirms receipt, so a failed upload keeps the
// data for the next attempt.
func flushActivity() bool {
	cfg := readAuth()
	if cfg.Token == "" {
		return false
	}

	queue := readQueue()
	if len(queue) == 0 {
		clearQueue()
		return true
	}

	body, err := json.Marshal(map[string]any{"samples": queue})
	if err != nil {
		return false
	}

	url := strings.TrimRight(cfg.ServerURL, "/") + "/monitor/api/activity"
	req, err := http.NewRequest(http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return false
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+cfg.Token)

	client := &http.Client{Timeout: httpTimeout}
	resp, err := client.Do(req)
	if err != nil {
		appendLog("flush failed: %v", err)
		return false
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, resp.Body)

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		appendLog("flush rejected: HTTP %d", resp.StatusCode)
		return false
	}

	clearQueue()
	return true
}

func truncate(s string, n int) string {
	r := []rune(s)
	if len(r) <= n {
		return s
	}
	return string(r[:n])
}

// writeAuthFile is used by the desktop app's install helper only when the
// monitor binary runs with a token argument; the normal path is the Wails
// binding writing the file directly.
func writeAuthFile(token, serverURL string) error {
	cfg := authConfig{Token: token, ServerURL: serverURL}
	if cfg.ServerURL == "" {
		cfg.ServerURL = serveraddr.BuiltIn
	}
	data, err := json.MarshalIndent(cfg, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(authFilePath(), data, 0o644)
}
