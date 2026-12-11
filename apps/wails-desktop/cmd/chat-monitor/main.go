//go:build windows

// Command chat-monitor is the background PC activity monitor for Chat Desktop.
//
// It ships as a single executable with four subcommands:
//
//	install     register + start the Windows service (requires admin)
//	uninstall   stop + delete the Windows service (requires admin)
//	run         service entry point, invoked by the Service Control Manager
//	agent       per-session sampler, launched by the service into each user session
//	status      print the current service state as JSON
//
// Architecture note: a real Windows service runs in session 0 and therefore
// cannot read the interactive desktop (GetForegroundWindow / GetLastInputInfo
// are per-session). The service therefore acts only as a supervisor: it
// enumerates active sessions and launches one "agent" per session with the
// user's own token, so the agent sees the same desktop the user does.
package main

import (
	"encoding/json"
	"fmt"
	"os"
)

const (
	serviceName        = "ChatActivityMonitor"
	serviceDisplayName = "Chat Desktop Activity Monitor"
	serviceDesc        = "Collects desktop activity (active application, window title, idle time) for Chat Desktop and syncs it to the server."
)

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: chat-monitor <install|uninstall|run|agent|status>")
		os.Exit(2)
	}

	cmd := os.Args[1]
	args := os.Args[2:]

	switch cmd {
	case "install":
		if err := installService(); err != nil {
			fmt.Fprintln(os.Stderr, "install failed:", err)
			os.Exit(1)
		}
		fmt.Println("chat-monitor service installed and started")
	case "uninstall":
		if err := uninstallService(); err != nil {
			fmt.Fprintln(os.Stderr, "uninstall failed:", err)
			os.Exit(1)
		}
		fmt.Println("chat-monitor service removed")
	case "run":
		if err := runService(); err != nil {
			fmt.Fprintln(os.Stderr, "service error:", err)
			os.Exit(1)
		}
	case "agent":
		if err := runAgent(args); err != nil {
			// Agents are best-effort; write the reason for the service log only.
			fmt.Fprintln(os.Stderr, "agent stopped:", err)
			os.Exit(1)
		}
	case "status":
		st := serviceStatus()
		enc := json.NewEncoder(os.Stdout)
		_ = enc.Encode(st)
	default:
		fmt.Fprintf(os.Stderr, "unknown command %q\n", cmd)
		os.Exit(2)
	}
}
