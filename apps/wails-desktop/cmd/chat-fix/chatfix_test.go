//go:build windows

package main

import (
	"os"
	"path/filepath"
	"slices"
	"testing"
)

func write(t *testing.T, path, text string) string {
	t.Helper()
	if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
	return path
}

func read(path string) string {
	data, _ := os.ReadFile(path)
	return string(data)
}

func TestAppNames(t *testing.T) {
	for name, want := range map[string]bool{
		"ChatDesktop.exe": true, "chatdesktop.EXE": true, "ChatDesktop-2.3.70.exe": true, "ChatDesktop (1).exe": true,
		"ChatDesktop-2.3.70 (2).exe": true, "ChatDesktop_old.exe": false, "ChatDesktop_update.exe": false,
		"ChatFix.exe": false, "MyChatDesktop.exe": false, "ChatDesktop.exe.txt": false,
	} {
		if isAppName(name) != want {
			t.Errorf("%s: want %v", name, want)
		}
	}
}

func TestProgramOf(t *testing.T) {
	for command, want := range map[string]string{
		`"E:\My Chat\ChatDesktop.exe" "%1"`: `E:\My Chat\ChatDesktop.exe`,
		`E:\ChatDesktop.exe`:                `E:\ChatDesktop.exe`,
		``:                                  ``,
	} {
		if got := programOf(command); got != want {
			t.Errorf("%s: %s", command, got)
		}
	}
}

func TestKeepAppsOnceAndInOrder(t *testing.T) {
	dir := t.TempDir()
	a := write(t, filepath.Join(dir, "ChatDesktop.exe"), "a")
	b := write(t, filepath.Join(dir, "ChatDesktop-2.3.1.exe"), "b")
	other := write(t, filepath.Join(dir, "other.exe"), "c")
	got := keepApps([]string{"", b, other, a, filepath.Join(dir, "CHATDESKTOP.EXE"), filepath.Join(dir, "gone", "ChatDesktop.exe")})
	if !slices.Equal(got, []string{b, a}) {
		t.Fatal(got)
	}
}

func TestReplaceKeepsThePlaceAndLeavesNothingBehind(t *testing.T) {
	dir := t.TempDir()
	app := write(t, filepath.Join(dir, "ChatDesktop (1).exe"), "old")
	fresh := write(t, filepath.Join(dir, "ChatDesktop_update.exe"), "new")
	write(t, filepath.Join(dir, "ChatDesktop_old.exe"), "older")
	if err := replace(app, fresh); err != nil {
		t.Fatal(err)
	}
	entries, _ := os.ReadDir(dir)
	if read(app) != "new" || len(entries) != 1 {
		t.Fatal(read(app), entries)
	}
}

func TestReplacePutsTheOldOneBack(t *testing.T) {
	dir := t.TempDir()
	app := write(t, filepath.Join(dir, "ChatDesktop.exe"), "old")
	if err := replace(app, filepath.Join(dir, "missing.exe")); err == nil {
		t.Fatal("no error")
	}
	if read(app) != "old" {
		t.Fatal("the old app is gone")
	}
}
