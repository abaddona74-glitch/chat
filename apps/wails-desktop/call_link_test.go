package main

import "testing"

func TestCallLinkToken(t *testing.T) {
	const token = "abcDEF123_-abcDEF12345"
	for arg, want := range map[string]string{
		"chatdesktop://call/" + token:            token,
		"chatdesktop://call/" + token + "/":      token,
		"chatdesktop://auth?status=success":      "",
		"chatdesktop://call/short":               "",
		"chatdesktop://call/" + token + `"},{"a`: "",
		"https://example.com/call/" + token:      "",
		"--startup-minimized":                    "",
	} {
		if got := callLinkToken([]string{"ChatDesktop.exe", arg}); got != want {
			t.Errorf("callLinkToken(%q) = %q, want %q", arg, got, want)
		}
	}
}
