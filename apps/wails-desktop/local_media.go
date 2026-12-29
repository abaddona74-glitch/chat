package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Videos that are already on this computer play from the disk instead of the server:
// those saved to ChatData/downloads and those sent from here.

const (
	localMediaPrefix = "/local-media"
	// WebView2 gets each answer as one piece of memory, so a film goes out in parts.
	localMediaChunk = 4 << 20
)

type localFile struct {
	Path string `json:"path"`
	Size int64  `json:"size"`
	// A file changed since then is no longer the one on the server.
	ModTime int64 `json:"modTime"`
}

// localMedia remembers which file on the disk is which file on the server.
type localMedia struct {
	mu        sync.Mutex
	indexPath string
	downloads string
	files     map[string]localFile
	// Uploads whose path on the disk WebView2 is about to tell, by number.
	expected map[int]expectedFile
}

type expectedFile struct {
	url  string
	size int64
}

func newLocalMedia(indexPath, downloads string) *localMedia {
	m := &localMedia{
		indexPath: indexPath,
		downloads: downloads,
		files:     map[string]localFile{},
		expected:  map[int]expectedFile{},
	}
	if data, err := os.ReadFile(indexPath); err == nil {
		_ = json.Unmarshal(data, &m.files)
	}
	if m.files == nil {
		m.files = map[string]localFile{}
	}
	return m
}

var media = sync.OnceValue(func() *localMedia {
	downloads := filepath.Join("ChatData", "downloads")
	if exe, err := os.Executable(); err == nil {
		downloads = filepath.Join(filepath.Dir(exe), downloads)
	}
	return newLocalMedia(filepath.Join(getDataDir(), "local-media.json"), downloads)
})

// mediaKey is the address without what may change between two requests for one file.
func mediaKey(fileURL string) string {
	u, err := url.Parse(fileURL)
	if err != nil || u.Host == "" {
		return ""
	}
	return strings.ToLower(u.Host) + u.Path
}

var unsafeNameChars = regexp.MustCompile(`[\\/:*?"<>|\x00-\x1f]`)

// safeFileName keeps a name chosen by the sender inside the downloads folder.
func safeFileName(name string) string {
	name = strings.TrimRight(unsafeNameChars.ReplaceAllString(name, "_"), ". ")
	if name == "" {
		return "file"
	}
	return name
}

func (m *localMedia) downloadPath(fileName string) string {
	return filepath.Join(m.downloads, safeFileName(fileName))
}

// link remembers that path holds the file at fileURL.
func (m *localMedia) link(fileURL, path string, size int64) bool {
	key := mediaKey(fileURL)
	info, err := os.Stat(path)
	if key == "" || err != nil || !info.Mode().IsRegular() || info.Size() != size {
		return false
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	m.files[key] = localFile{Path: path, Size: size, ModTime: info.ModTime().UnixNano()}
	m.save()
	return true
}

// find returns the file at fileURL if it is still on the disk, unchanged.
func (m *localMedia) find(key string) (string, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	file, ok := m.files[key]
	if !ok {
		return "", false
	}
	info, err := os.Stat(file.Path)
	if err == nil && info.Size() == file.Size && info.ModTime().UnixNano() == file.ModTime {
		return file.Path, true
	}
	// A drive that is not plugged in may come back; a file gone from its folder will not.
	if _, dirErr := os.Stat(filepath.Dir(file.Path)); err == nil || dirErr == nil {
		delete(m.files, key)
		m.save()
	}
	return "", false
}

// save is called with the lock held.
func (m *localMedia) save() {
	data, err := json.Marshal(m.files)
	if err != nil {
		return
	}
	temp := m.indexPath + ".tmp"
	if os.WriteFile(temp, data, 0644) == nil {
		_ = os.Rename(temp, m.indexPath)
	}
}

// locate also recognises files saved before they were being remembered: a name alone
// can belong to another video, so the size has to match the server's too.
func (m *localMedia) locate(fileURL, fileName string) (string, bool) {
	key := mediaKey(fileURL)
	if path, ok := m.find(key); ok {
		return path, true
	}
	if key == "" || fileName == "" {
		return "", false
	}
	path := m.downloadPath(fileName)
	info, err := os.Stat(path)
	if err != nil || info.Size() == 0 {
		return "", false
	}
	client := &http.Client{Timeout: 2 * time.Second}
	resp, err := client.Head(fileURL)
	if err != nil {
		return "", false
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK || resp.ContentLength != info.Size() {
		return "", false
	}
	return path, m.link(fileURL, path, info.Size())
}

// download saves the file at fileURL, or finds it already saved, and returns its path.
func (m *localMedia) download(fileURL, fileName string) (string, error) {
	if path, ok := m.find(mediaKey(fileURL)); ok && filepath.Dir(path) == m.downloads {
		return path, nil
	}
	if err := os.MkdirAll(m.downloads, 0755); err != nil {
		return "", err
	}
	target := m.downloadPath(fileName)
	saved, statErr := os.Stat(target)

	resp, err := http.Get(fileURL)
	if err != nil {
		if statErr == nil {
			return target, nil
		}
		return "", err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return "", fmt.Errorf("server answered %s", resp.Status)
	}
	if statErr == nil && saved.Size() == resp.ContentLength {
		m.link(fileURL, target, saved.Size())
		return target, nil
	}

	// Under another name until it is whole, so half a film is never taken for a film.
	temp, err := os.CreateTemp(m.downloads, "*.part")
	if err != nil {
		return "", err
	}
	size, err := io.Copy(temp, resp.Body)
	if closeErr := temp.Close(); err == nil {
		err = closeErr
	}
	if err == nil {
		target, err = moveToFreeName(temp.Name(), target)
	}
	if err != nil {
		_ = os.Remove(temp.Name())
		return "", err
	}
	m.link(fileURL, target, size)
	return target, nil
}

// moveToFreeName adds " (1)", " (2)"... when another file already has the name.
func moveToFreeName(from, target string) (string, error) {
	ext := filepath.Ext(target)
	base := strings.TrimSuffix(target, ext)
	for i := 1; ; i++ {
		if _, err := os.Stat(target); os.IsNotExist(err) {
			return target, os.Rename(from, target)
		} else if err != nil {
			return "", err
		}
		target = fmt.Sprintf("%s (%d)%s", base, i, ext)
	}
}

// resolved gets the path of an upload announced with ExpectSentFile.
func (m *localMedia) resolved(id int, paths []string) {
	m.mu.Lock()
	file, ok := m.expected[id]
	delete(m.expected, id)
	m.mu.Unlock()
	if ok && len(paths) == 1 && filepath.IsAbs(paths[0]) {
		m.link(file.url, paths[0], file.size)
	}
}

// middleware answers for remembered files only, so no other path can be asked for.
func (m *localMedia) middleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != localMediaPrefix {
			next.ServeHTTP(w, r)
			return
		}
		path, ok := m.find(r.URL.Query().Get("key"))
		if !ok {
			http.NotFound(w, r)
			return
		}
		file, err := os.Open(path)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer file.Close()

		r.Header.Set("Range", limitRange(r.Header.Get("Range"), localMediaChunk))
		w.Header().Set("Cache-Control", "no-store")
		// No time given: a "304 Not Modified" would hang WebView2.
		http.ServeContent(w, r, filepath.Base(path), time.Time{}, file)
	})
}

var rangeHeader = regexp.MustCompile(`^bytes=(\d+)-(\d*)$`)

// limitRange shortens what is asked for; the player then asks for the rest by itself.
func limitRange(header string, limit int64) string {
	var start int64
	end := int64(-1)
	if match := rangeHeader.FindStringSubmatch(header); match != nil {
		start, _ = strconv.ParseInt(match[1], 10, 64)
		if match[2] != "" {
			end, _ = strconv.ParseInt(match[2], 10, 64)
		}
	}
	if end < 0 || end-start >= limit {
		end = start + limit - 1
	}
	return fmt.Sprintf("bytes=%d-%d", start, end)
}

// LocalMediaURL returns where the page can play the file from the disk, or "" if it is not there.
func (a *App) LocalMediaURL(fileURL string, fileName string) string {
	if _, ok := media().locate(fileURL, fileName); !ok {
		return ""
	}
	return localMediaPrefix + "?key=" + url.QueryEscape(mediaKey(fileURL))
}

// ExpectSentFile announces that the path of an uploaded file follows as drop number id.
// The path itself stays on this side.
func (a *App) ExpectSentFile(id int, fileURL string, size int64) {
	m := media()
	m.mu.Lock()
	defer m.mu.Unlock()
	m.expected[id] = expectedFile{url: fileURL, size: size}
}

// FileExistsInDownloads checks if a file already exists in ChatData/downloads
func (a *App) FileExistsInDownloads(fileName string) bool {
	return fileExists(media().downloadPath(fileName))
}

// GetDownloadPath returns full path of a file in ChatData/downloads
func (a *App) GetDownloadPath(fileName string) string {
	return media().downloadPath(fileName)
}

// SaveFileFromURL downloads a file to ChatData/downloads and returns its path, or "" if it failed.
func (a *App) SaveFileFromURL(fileURL string, fileName string) string {
	path, err := media().download(fileURL, fileName)
	if err != nil {
		return ""
	}
	return path
}
