//go:build windows

package main

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

// The app's own name, or the names a browser gives it: ChatDesktop-2.3.70.exe, ChatDesktop (1).exe.
var appName = regexp.MustCompile(`(?i)^ChatDesktop([- .(][-0-9. ()]*)?\.exe$`)

func isAppName(name string) bool { return appName.MatchString(name) }

func isFile(path string) bool {
	info, err := os.Stat(path)
	return err == nil && info.Mode().IsRegular()
}

// findApps lists the copies of ChatDesktop here, the one in use first: the running one, then the one that
// Windows opens for chatdesktop:// links and at startup, then those in the usual folders.
func findApps() []string {
	var candidates []string
	for _, p := range processes() {
		candidates = append(candidates, p.path)
	}
	for _, key := range []struct{ path, value string }{
		{`Software\Classes\chatdesktop\shell\open\command`, ""},
		{`Software\Microsoft\Windows\CurrentVersion\Run`, "ChatDesktop"},
	} {
		candidates = append(candidates, programOf(readRegistry(key.path, key.value)))
	}
	for _, dir := range usualFolders() {
		entries, _ := os.ReadDir(dir)
		for _, entry := range entries {
			candidates = append(candidates, filepath.Join(dir, entry.Name()))
		}
	}
	return keepApps(candidates)
}

func keepApps(candidates []string) []string {
	var apps []string
	seen := map[string]bool{}
	for _, path := range candidates {
		key := strings.ToLower(filepath.Clean(path))
		if path == "" || seen[key] || !isAppName(filepath.Base(path)) || !isFile(path) {
			continue
		}
		seen[key] = true
		apps = append(apps, path)
	}
	return apps
}

func readRegistry(path, value string) string {
	k, err := registry.OpenKey(registry.CURRENT_USER, path, registry.QUERY_VALUE)
	if err != nil {
		return ""
	}
	defer k.Close()
	text, _, _ := k.GetStringValue(value)
	return text
}

// programOf takes the program out of a command such as "E:\Chat\ChatDesktop.exe" "%1".
func programOf(command string) string {
	if rest, quoted := strings.CutPrefix(command, `"`); quoted {
		program, _, _ := strings.Cut(rest, `"`)
		return program
	}
	return command
}

func usualFolders() []string {
	var dirs []string
	for _, id := range []*windows.KNOWNFOLDERID{
		windows.FOLDERID_Desktop, windows.FOLDERID_Downloads, windows.FOLDERID_Documents,
		windows.FOLDERID_LocalAppData, windows.FOLDERID_UserProgramFiles, windows.FOLDERID_ProgramFiles,
	} {
		if dir, err := windows.KnownFolderPath(id, 0); err == nil {
			dirs = append(dirs, dir)
		}
	}
	for letter := 'A'; letter <= 'Z'; letter++ {
		root := string(letter) + `:\`
		if p, _ := windows.UTF16PtrFromString(root); windows.GetDriveType(p) == windows.DRIVE_FIXED {
			dirs = append(dirs, root)
		}
	}
	// The app often has a folder of its own in one of these.
	for _, dir := range dirs[:len(dirs):len(dirs)] {
		for _, name := range []string{"ChatDesktop", "Chat Desktop", "Chat"} {
			dirs = append(dirs, filepath.Join(dir, name))
		}
	}
	return dirs
}

type process struct {
	id   uint32
	path string
}

// processes lists the running copies of ChatDesktop.
func processes() []process {
	snapshot, err := windows.CreateToolhelp32Snapshot(windows.TH32CS_SNAPPROCESS, 0)
	if err != nil {
		return nil
	}
	defer windows.CloseHandle(snapshot)
	var running []process
	entry := windows.ProcessEntry32{Size: uint32(unsafe.Sizeof(windows.ProcessEntry32{}))}
	for err = windows.Process32First(snapshot, &entry); err == nil; err = windows.Process32Next(snapshot, &entry) {
		if isAppName(windows.UTF16ToString(entry.ExeFile[:])) {
			if path := pathOf(entry.ProcessID); path != "" {
				running = append(running, process{entry.ProcessID, path})
			}
		}
	}
	return running
}

func pathOf(id uint32) string {
	h, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, id)
	if err != nil {
		return ""
	}
	defer windows.CloseHandle(h)
	buf := make([]uint16, windows.MAX_LONG_PATH)
	size := uint32(len(buf))
	if windows.QueryFullProcessImageName(h, 0, &buf[0], &size) != nil {
		return ""
	}
	return windows.UTF16ToString(buf[:size])
}

// closeApp ends the copy at this path and no other. Asking its window would only hide it in the tray.
func closeApp(app string) error {
	for _, p := range processes() {
		if !strings.EqualFold(filepath.Clean(p.path), filepath.Clean(app)) {
			continue
		}
		h, err := windows.OpenProcess(windows.PROCESS_TERMINATE|windows.SYNCHRONIZE, false, p.id)
		if err == nil {
			err = windows.TerminateProcess(h, 0)
			_, _ = windows.WaitForSingleObject(h, uint32((10 * time.Second).Milliseconds()))
			windows.CloseHandle(h)
		}
		if err != nil {
			return fmt.Errorf("ChatDesktop'ni yopib bo'lmadi, uni o'zingiz yoping (soat yonidagi belgidan) va qayta urinib ko'ring: %w", err)
		}
	}
	return nil
}
