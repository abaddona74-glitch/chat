// Package serveraddr knows where the chat server is, also after it has moved.
package serveraddr

import (
	"encoding/json"
	"fmt"
	"net/http"
	"regexp"
	"sync"
	"time"
)

// BuiltIn is the address this build was made with.
const BuiltIn = "https://chatdesktop.duckdns.org"

// Where to look when that address stops answering. Its copy is server.json in the repository.
const pointer = "https://raw.githubusercontent.com/abaddona74-glitch/chat/main/server.json"

var (
	address = regexp.MustCompile(`^https://[A-Za-z0-9.-]+(:\d+)?$`)
	mu      sync.Mutex
	found   string
)

// Current returns the address that answers. When none does, it returns BuiltIn and looks again next time.
func Current() string {
	mu.Lock()
	defer mu.Unlock()
	if found == "" {
		found = find(BuiltIn, pointer, address)
	}
	if found == "" {
		return BuiltIn
	}
	return found
}

func find(builtIn, pointer string, allowed *regexp.Regexp) string {
	if answers(builtIn) {
		return builtIn
	}
	var published struct {
		Server string `json:"server"`
	}
	if getJSON(pointer, &published) == nil && allowed.MatchString(published.Server) && answers(published.Server) {
		return published.Server
	}
	return ""
}

func answers(server string) bool {
	var health struct {
		Status string `json:"status"`
	}
	return getJSON(server+"/health", &health) == nil && health.Status == "ok"
}

func getJSON(url string, into any) error {
	client := &http.Client{Timeout: 6 * time.Second}
	resp, err := client.Get(url)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	return json.NewDecoder(resp.Body).Decode(into)
}
