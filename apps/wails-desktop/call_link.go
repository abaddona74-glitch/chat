package main

import (
	"encoding/json"
	"os"
	"regexp"
)

var callLinkPattern = regexp.MustCompile(`^chatdesktop://call/([A-Za-z0-9_-]{22})/?$`)

// callLinkToken finds the link Windows starts the app with when "Ilovada ochish" is pressed on a call page.
func callLinkToken(args []string) string {
	for _, arg := range args {
		if match := callLinkPattern.FindStringSubmatch(arg); match != nil {
			return match[1]
		}
	}
	return ""
}

// rememberCallLink leaves the link where the frontend looks for what to open. It runs before the check for a
// second instance, so a link also reaches the app that is already open.
func rememberCallLink(args []string) {
	token := callLinkToken(args)
	if token == "" {
		return
	}
	if target, err := json.Marshal(map[string]string{"kind": "call-link", "token": token}); err == nil {
		_ = os.WriteFile(pendingNotificationTargetPath(), target, 0644)
	}
}
