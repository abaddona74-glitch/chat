package serveraddr

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"regexp"
	"testing"
)

func TestFind(t *testing.T) {
	serve := func(code int, body string) string {
		s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(code)
			fmt.Fprint(w, body)
		}))
		t.Cleanup(s.Close)
		return s.URL
	}
	alive := serve(200, `{"status":"ok"}`)
	moved := serve(200, `{"status":"ok"}`)
	dead := serve(502, "")
	pointsTo := func(address string) string { return serve(200, fmt.Sprintf(`{"server":%q}`, address)) }
	local := regexp.MustCompile(`^http://127\.0\.0\.1:\d+$`)

	for _, c := range []struct {
		name, builtIn, pointer, want string
		allowed                      *regexp.Regexp
	}{
		{"the built-in one answers", alive, pointsTo(moved), alive, local},
		{"the server has moved", dead, pointsTo(moved), moved, local},
		{"the new one is dead too", dead, pointsTo(dead), "", local},
		{"no pointer", dead, serve(404, ""), "", local},
		{"only https is followed", dead, pointsTo(moved), "", address},
	} {
		if got := find(c.builtIn, c.pointer, c.allowed); got != c.want {
			t.Errorf("%s: got %q, want %q", c.name, got, c.want)
		}
	}
}
