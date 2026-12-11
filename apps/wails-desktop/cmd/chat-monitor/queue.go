//go:build windows

package main

import (
	"bufio"
	"encoding/json"
	"os"
	"strings"
)

const maxQueueLines = 5000

// sample is one activity observation. durationMs is the wall time elapsed
// since the previous sample, attributed to the application that was in the
// foreground when this sample was taken.
type sample struct {
	App        string `json:"app"`
	Title      string `json:"title"`
	IdleMs     int64  `json:"idleMs"`
	DurationMs int64  `json:"durationMs"`
	TS         int64  `json:"ts"`
}

// readQueue loads all buffered samples, newest last. Malformed lines are
// skipped rather than aborting the read, so a half-written tail never blocks
// an upload.
func readQueue() []sample {
	f, err := os.Open(queueFilePath())
	if err != nil {
		return nil
	}
	defer f.Close()

	var out []sample
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 0, 64*1024), 1024*1024)
	for sc.Scan() {
		line := strings.TrimSpace(sc.Text())
		if line == "" {
			continue
		}
		var s sample
		if err := json.Unmarshal([]byte(line), &s); err != nil {
			continue
		}
		if s.App == "" && s.Title == "" {
			continue
		}
		out = append(out, s)
	}
	return out
}

// appendQueue writes one sample, then trims the file if it has grown past the
// cap. The cap keeps offline growth bounded on machines that stay disconnected
// for days.
func appendQueue(s sample) {
	f, err := os.OpenFile(queueFilePath(), os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0o644)
	if err != nil {
		return
	}
	line, err := json.Marshal(s)
	if err == nil {
		_, _ = f.Write(append(line, '\n'))
	}
	_ = f.Close()

	trimQueue()
}

func trimQueue() {
	f, err := os.Open(queueFilePath())
	if err != nil {
		return
	}
	var lines []string
	sc := bufio.NewScanner(f)
	sc.Buffer(make([]byte, 0, 64*1024), 1024*1024)
	for sc.Scan() {
		if l := strings.TrimSpace(sc.Text()); l != "" {
			lines = append(lines, l)
		}
	}
	_ = f.Close()

	if len(lines) <= maxQueueLines {
		return
	}
	keep := lines[len(lines)-maxQueueLines:]
	writeLines(keep)
}

func clearQueue() {
	_ = os.Remove(queueFilePath())
}

func writeLines(lines []string) {
	var b strings.Builder
	for _, l := range lines {
		b.WriteString(l)
		b.WriteByte('\n')
	}
	_ = os.WriteFile(queueFilePath(), []byte(b.String()), 0o644)
}
