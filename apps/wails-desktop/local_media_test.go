package main

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func testMedia(t *testing.T) *localMedia {
	dir := t.TempDir()
	return newLocalMedia(filepath.Join(dir, "index.json"), filepath.Join(dir, "downloads"))
}

func fileServer(t *testing.T, files map[string]string) (*httptest.Server, *int) {
	gets := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, ok := files[r.URL.Path]
		if !ok {
			http.NotFound(w, r)
			return
		}
		if r.Method == http.MethodGet {
			gets++
		}
		http.ServeContent(w, r, "", time.Time{}, strings.NewReader(body))
	}))
	t.Cleanup(server.Close)
	return server, &gets
}

func TestDownloadedVideoIsFoundUntilItIsDeletedOrChanged(t *testing.T) {
	server, gets := fileServer(t, map[string]string{"/uploads/1.mp4": "film one"})
	m := testMedia(t)
	link := server.URL + "/uploads/1.mp4"

	if _, ok := m.locate(link, "film.mp4"); ok {
		t.Fatal("found before it was saved")
	}
	path, err := m.download(link, "film.mp4")
	if err != nil {
		t.Fatal(err)
	}
	if again, _ := m.download(link, "film.mp4"); again != path || *gets != 1 {
		t.Fatalf("saved twice: %q, %d downloads", again, *gets)
	}
	// Also after the app was started again.
	m = newLocalMedia(m.indexPath, m.downloads)
	if got, ok := m.locate(link+"?x=1", "film.mp4"); !ok || got != path {
		t.Fatalf("got %q, %v", got, ok)
	}
	os.WriteFile(path, []byte("something else"), 0644)
	if _, ok := m.locate(link, "film.mp4"); ok {
		t.Fatal("a changed file was taken for the film")
	}
	os.Remove(path)
	if _, ok := m.locate(link, "film.mp4"); ok {
		t.Fatal("found after it was deleted")
	}
}

func TestSameNameIsNotTheSameVideo(t *testing.T) {
	server, _ := fileServer(t, map[string]string{"/uploads/1.mp4": "film one", "/uploads/2.mp4": "the second film"})
	m := testMedia(t)
	first, _ := m.download(server.URL+"/uploads/1.mp4", "video.mp4")
	if _, ok := m.locate(server.URL+"/uploads/2.mp4", "video.mp4"); ok {
		t.Fatal("the first video was taken for the second")
	}
	second, err := m.download(server.URL+"/uploads/2.mp4", "video.mp4")
	if err != nil || second == first || filepath.Base(second) != "video (1).mp4" {
		t.Fatalf("got %q, %v", second, err)
	}
	if data, _ := os.ReadFile(first); string(data) != "film one" {
		t.Fatal("the first video was overwritten")
	}
}

func TestVideoSavedByAnOlderVersionIsRecognised(t *testing.T) {
	server, _ := fileServer(t, map[string]string{"/uploads/1.mp4": "film one"})
	m := testMedia(t)
	os.MkdirAll(m.downloads, 0755)
	os.WriteFile(m.downloadPath("film.mp4"), []byte("film one"), 0644)
	if _, ok := m.locate(server.URL+"/uploads/1.mp4", "film.mp4"); !ok {
		t.Fatal("not found")
	}
	os.WriteFile(m.downloadPath("half.mp4"), []byte("film"), 0644)
	if _, ok := m.locate(server.URL+"/uploads/1.mp4?", "half.mp4"); !ok {
		t.Fatal("the remembered file should win over the name")
	}
}

func TestFailedDownloadLeavesNothing(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/uploads/cut.mp4" {
			w.Header().Set("Content-Length", "100")
			w.Write([]byte("half"))
			return
		}
		http.Error(w, "no", http.StatusNotFound)
	}))
	defer server.Close()
	m := testMedia(t)
	for _, name := range []string{"cut.mp4", "missing.mp4"} {
		if path, err := m.download(server.URL+"/uploads/"+name, name); err == nil {
			t.Fatalf("%s was saved as %q", name, path)
		}
	}
	if left, _ := os.ReadDir(m.downloads); len(left) != 0 {
		t.Fatalf("left behind: %v", left)
	}
}

func TestSentFilePlaysFromWhereItIs(t *testing.T) {
	m := testMedia(t)
	path := filepath.Join(t.TempDir(), "kino.mp4")
	os.WriteFile(path, []byte("film one"), 0644)
	link := "https://chat.test/uploads/9.mp4"
	m.expected[1] = expectedFile{url: link, size: 8}
	m.resolved(1, []string{path})
	if got, ok := m.locate(link, "kino.mp4"); !ok || got != path {
		t.Fatalf("got %q, %v", got, ok)
	}
	// An ordinary drop, a file without a path, and one of another size are not remembered.
	m.resolved(400, []string{path})
	m.expected[2] = expectedFile{url: "https://chat.test/uploads/a.mp4", size: 8}
	m.resolved(2, []string{""})
	m.expected[3] = expectedFile{url: "https://chat.test/uploads/b.mp4", size: 9}
	m.resolved(3, []string{path})
	if len(m.files) != 1 || len(m.expected) != 0 {
		t.Fatalf("remembered %v, waiting %v", m.files, m.expected)
	}
}

func TestNameCannotLeaveTheFolder(t *testing.T) {
	m := testMedia(t)
	for _, name := range []string{`..\..\evil.exe`, "../../evil.exe", `C:\evil.exe`, "..", "", "a:b"} {
		if got := m.downloadPath(name); filepath.Dir(got) != m.downloads {
			t.Errorf("%q goes to %q", name, got)
		}
	}
}

func TestVideoIsServedInParts(t *testing.T) {
	m := testMedia(t)
	film := bytes.Repeat([]byte("0123456789"), localMediaChunk/10+100_000)
	path := filepath.Join(t.TempDir(), "kino.mp4")
	os.WriteFile(path, film, 0644)
	m.link("https://chat.test/uploads/9.mp4", path, int64(len(film)))
	handler := m.middleware(http.NotFoundHandler())
	get := func(target, rng string) (*http.Response, []byte) {
		req := httptest.NewRequest(http.MethodGet, target, nil)
		if rng != "" {
			req.Header.Set("Range", rng)
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		body, _ := io.ReadAll(rec.Result().Body)
		return rec.Result(), body
	}
	target := localMediaPrefix + "?key=chat.test/uploads/9.mp4"

	res, body := get(target, "bytes=0-")
	if res.StatusCode != 206 || len(body) != localMediaChunk || res.Header.Get("Content-Type") != "video/mp4" {
		t.Fatalf("%d, %d bytes, %s", res.StatusCode, len(body), res.Header.Get("Content-Type"))
	}
	_, rest := get(target, "bytes=4194304-")
	if !bytes.Equal(append(body, rest...), film) {
		t.Fatal("the parts do not make the film")
	}
	if _, body = get(target, "bytes=5-9"); string(body) != "56789" {
		t.Fatalf("got %q", body)
	}
	if res, _ = get(target, "bytes=99999999-"); res.StatusCode != 416 {
		t.Fatalf("past the end: %d", res.StatusCode)
	}
	if res, _ = get(localMediaPrefix+"?key="+path, ""); res.StatusCode != 404 {
		t.Fatalf("a path was served: %d", res.StatusCode)
	}
}
