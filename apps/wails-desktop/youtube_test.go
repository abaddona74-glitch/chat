package main

import (
	"crypto/sha256"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func serveTools(t *testing.T, tool []byte, sum string, quickJS []byte) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "SHA2-256SUMS") {
			fmt.Fprintf(w, "00  yt-dlp\n%s  yt-dlp.exe\n", sum)
			return
		}
		if strings.HasSuffix(r.URL.Path, "qjs.exe") {
			_, _ = w.Write(quickJS)
			return
		}
		_, _ = w.Write(tool)
	}))
	oldTool, oldQuickJS := ytDlpReleaseURL, quickJSURL
	ytDlpReleaseURL, quickJSURL = server.URL+"/", server.URL+"/qjs.exe"
	t.Cleanup(func() { server.Close(); ytDlpReleaseURL, quickJSURL = oldTool, oldQuickJS })
}

func TestToolsAreCheckedBeforeUse(t *testing.T) {
	tool := filepath.Join(t.TempDir(), "tools", "yt-dlp.exe")
	serveTools(t, []byte("program"), strings.Repeat("0", 64), []byte("other"))
	if err := ensureYtDlp(tool, http.DefaultClient, false); err == nil || fileExists(tool) || fileExists(tool+".part") {
		t.Fatal("a file with a wrong checksum was accepted")
	}
	if engine := quickJSPath(tool); ensureQuickJS(engine, http.DefaultClient) == nil || fileExists(engine) {
		t.Fatal("a wrong QuickJS was accepted")
	}
	serveTools(t, []byte("program"), fmt.Sprintf("%x", sha256.Sum256([]byte("program"))), nil)
	if err := ensureYtDlp(tool, http.DefaultClient, false); err != nil || !fileExists(tool) {
		t.Fatal(err)
	}
}

func TestYouTubeIDAndProgress(t *testing.T) {
	for _, id := range []string{"", "--exec=calc", "jNQXAC9IVR", "jNQXAC9IVRw&x"} {
		if _, err := saveYouTube(t.TempDir(), id, "", http.DefaultClient, nil); err == nil {
			t.Errorf("%q was accepted", id)
		}
	}
	for text, want := range map[string]float64{"50 200 NA": .25, "50 NA 100": .5, "NA 200 NA": 0, "": 0} {
		if got := progressShare(strings.Fields(text)); got != want {
			t.Errorf("%q: %v", text, got)
		}
	}
}

// Needs the network: YT_DLP=<path to yt-dlp.exe> QJS=<path to qjs.exe> YT_ID=<video id> NODE_DIR=<folder of node.exe> go test -run Real
func TestRealDownload(t *testing.T) {
	source := os.Getenv("YT_DLP")
	if source == "" {
		t.Skip("YT_DLP is not set")
	}
	tool, err := os.ReadFile(source)
	if err != nil {
		t.Fatal(err)
	}
	quickJS, err := os.ReadFile(os.Getenv("QJS"))
	if err != nil {
		t.Fatal(err)
	}
	serveTools(t, tool, fmt.Sprintf("%x", sha256.Sum256(tool)), quickJS)
	path := os.Getenv("PATH")
	bare := filepath.Join(os.Getenv("SystemRoot"), "System32")
	for name, dirs := range map[string]string{"everything": path, "only node": bare + ";" + os.Getenv("NODE_DIR"), "nothing": bare} {
		t.Run(name, func(t *testing.T) {
			t.Setenv("PATH", dirs)
			var seen []float64
			start := time.Now()
			path, err := saveYouTube(t.TempDir(), os.Getenv("YT_ID"), "", http.DefaultClient, func(p float64) { seen = append(seen, p) })
			if err != nil {
				t.Fatal(err)
			}
			info, _ := os.Stat(path)
			for i := 1; i < len(seen); i++ {
				if seen[i] <= seen[i-1] {
					t.Errorf("progress went back: %v", seen)
				}
			}
			t.Log(filepath.Base(path), info.Size(), len(seen), seen, time.Since(start))
			if len(seen) < 3 {
				t.Error("no progress")
			}
		})
	}
}
