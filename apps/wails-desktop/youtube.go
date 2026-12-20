package main

import (
	"bufio"
	"bytes"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// YouTube videos are saved with yt-dlp (public domain). It is fetched from its official
// releases on first use, checked against the published checksum, and refreshed when
// a download fails, because YouTube changes often.
var ytDlpReleaseURL = "https://github.com/yt-dlp/yt-dlp/releases/latest/download/"

const ytDlpRefreshAfter = 24 * time.Hour

// yt-dlp needs a JavaScript engine for YouTube's links. QuickJS-ng (MIT) is the smallest
// one it knows; the version and its checksum are fixed here.
var quickJSURL = "https://github.com/quickjs-ng/quickjs/releases/download/v0.18.0/qjs-windows-x86_64.exe"

const quickJSSum = "ff03398d74ea6e6bd3a8e58058f7003225abcac229d7d57775b7aaae812a49c7"

var (
	youTubeID = regexp.MustCompile(`^[A-Za-z0-9_-]{11}$`)
	toolSetup sync.Mutex
)

// DownloadYouTube saves a video to ChatData/downloads and returns its path.
// Progress goes out as "youtube:progress" events.
func (a *App) DownloadYouTube(videoID string) (string, error) {
	exe, err := os.Executable()
	if err != nil {
		return "", err
	}
	client := &http.Client{Timeout: 10 * time.Minute}
	proxy := ""
	if cfg := a.GetProxyConfig(); cfg.Enabled && cfg.Host != "" && cfg.Port != "" {
		if client, err = a.buildPublicIpClient(10 * time.Minute); err != nil {
			return "", err
		}
		scheme := "http"
		if cfg.Type == "socks5" {
			scheme = "socks5"
		}
		proxy = scheme + "://" + cfg.Host + ":" + cfg.Port
	}
	return saveYouTube(filepath.Join(filepath.Dir(exe), "ChatData"), videoID, proxy, client, func(percent float64) {
		runtime.EventsEmit(a.ctx, "youtube:progress", map[string]interface{}{"id": videoID, "percent": percent})
	})
}

func saveYouTube(dataDir, videoID, proxy string, client *http.Client, report func(float64)) (string, error) {
	if !youTubeID.MatchString(videoID) {
		return "", errors.New("wrong video id")
	}
	downloads := filepath.Join(dataDir, "downloads")
	if err := os.MkdirAll(downloads, 0755); err != nil {
		return "", err
	}
	tool := filepath.Join(dataDir, "tools", "yt-dlp.exe")
	if err := ensureYtDlp(tool, client, false); err != nil {
		return "", err
	}
	// Not fatal: an installed deno or node does the same job.
	_ = ensureQuickJS(quickJSPath(tool), client)
	path, err := runYtDlp(tool, downloads, videoID, proxy, report)
	if err != nil && strings.Contains(err.Error(), "403") {
		// Often refused at random; a new try gets new links.
		path, err = runYtDlp(tool, downloads, videoID, proxy, report)
	}
	if err == nil {
		return path, nil
	}
	if info, statErr := os.Stat(tool); statErr != nil || time.Since(info.ModTime()) < ytDlpRefreshAfter {
		return "", err
	}
	if refreshErr := ensureYtDlp(tool, client, true); refreshErr != nil {
		return "", err
	}
	return runYtDlp(tool, downloads, videoID, proxy, report)
}

func ensureYtDlp(tool string, client *http.Client, refresh bool) error {
	toolSetup.Lock()
	defer toolSetup.Unlock()
	if info, err := os.Stat(tool); err == nil && (!refresh || time.Since(info.ModTime()) < ytDlpRefreshAfter) {
		return nil
	}
	var sums bytes.Buffer
	if err := fetchTo(client, ytDlpReleaseURL+"SHA2-256SUMS", &sums); err != nil {
		return err
	}
	want := ""
	for _, line := range strings.Split(sums.String(), "\n") {
		if fields := strings.Fields(line); len(fields) == 2 && fields[1] == "yt-dlp.exe" {
			want = fields[0]
		}
	}
	return fetchTool(client, ytDlpReleaseURL+"yt-dlp.exe", want, tool)
}

func quickJSPath(ytDlp string) string {
	return filepath.Join(filepath.Dir(ytDlp), "qjs.exe")
}

func ensureQuickJS(tool string, client *http.Client) error {
	toolSetup.Lock()
	defer toolSetup.Unlock()
	if got, err := fileSHA256(tool); err == nil && strings.EqualFold(got, quickJSSum) {
		return nil
	}
	return fetchTool(client, quickJSURL, quickJSSum, tool)
}

// fetchTool puts a program in place only when its checksum is the expected one.
func fetchTool(client *http.Client, url, want, tool string) error {
	if err := os.MkdirAll(filepath.Dir(tool), 0755); err != nil {
		return err
	}
	part := tool + ".part"
	defer os.Remove(part)
	file, err := os.Create(part)
	if err != nil {
		return err
	}
	err = fetchTo(client, url, file)
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	got, err := fileSHA256(part)
	if err != nil {
		return err
	}
	if want == "" || !strings.EqualFold(got, want) {
		return fmt.Errorf("%s checksum does not match", filepath.Base(tool))
	}
	return os.Rename(part, tool)
}

func fetchTo(client *http.Client, url string, out io.Writer) error {
	resp, err := client.Get(url)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("%s: %s", url, resp.Status)
	}
	_, err = io.Copy(out, resp.Body)
	return err
}

func runYtDlp(tool, dir, videoID, proxy string, report func(float64)) (string, error) {
	// Anything above 360p comes as separate picture and sound, which only ffmpeg can join.
	format, streams := "b[ext=mp4]/b", 1
	if _, err := exec.LookPath("ffmpeg"); err == nil {
		format, streams = "bv*[height<=1080][vcodec^=avc1]+ba[ext=m4a][audio_channels<=?2]/b[ext=mp4]/b", 2
	}
	args := []string{
		"--ignore-config", "--no-playlist", "--no-warnings", "--quiet", "--progress", "--newline",
		"--encoding", "utf-8", "--windows-filenames", "--merge-output-format", "mp4",
		"--progress-template", "download:@progress %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s",
		"--print", "after_move:@file %(filepath)s",
		// The faster engines are used where they are installed.
		"--js-runtimes", "deno", "--js-runtimes", "node", "--js-runtimes", "quickjs:" + quickJSPath(tool),
		"-f", format, "-o", filepath.Join(dir, "%(title).120B [%(id)s].%(ext)s"),
	}
	if proxy != "" {
		args = append(args, "--proxy", proxy)
	}
	cmd := exec.Command(tool, append(args, "--", "https://www.youtube.com/watch?v="+videoID)...)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	var problems bytes.Buffer
	cmd.Stderr = &problems
	out, err := cmd.StdoutPipe()
	if err != nil {
		return "", err
	}
	if err := cmd.Start(); err != nil {
		return "", err
	}

	path, shown, finished := "", 0.0, false
	lines := bufio.NewScanner(out)
	for lines.Scan() {
		line := strings.TrimSpace(lines.Text())
		if rest, ok := strings.CutPrefix(line, "@file "); ok {
			path = rest
			continue
		}
		rest, ok := strings.CutPrefix(line, "@progress ")
		if !ok {
			continue
		}
		part := progressShare(strings.Fields(rest))
		percent := part * 100
		if streams == 2 {
			// The picture is by far the larger of the two.
			percent = part * 90
			if finished {
				percent = 90 + part*9
			} else if part >= 1 {
				finished = true
			}
		}
		// Some updates carry no total, and the last one is repeated: never go back.
		if percent >= shown+1 {
			shown = percent
			report(percent)
		}
	}
	if err := cmd.Wait(); err != nil {
		return "", fmt.Errorf("yt-dlp: %s", strings.TrimSpace(problems.String()))
	}
	if !fileExists(path) {
		return "", errors.New("yt-dlp saved no file")
	}
	return path, nil
}

// progressShare reads "<done> <total> <estimated total>", where any may be "NA".
func progressShare(fields []string) float64 {
	if len(fields) != 3 {
		return 0
	}
	done, err := strconv.ParseFloat(fields[0], 64)
	if err != nil {
		return 0
	}
	for _, text := range fields[1:] {
		if total, err := strconv.ParseFloat(text, 64); err == nil && total > 0 {
			return min(1, done/total)
		}
	}
	return 0
}
