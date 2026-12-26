package main

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

func writeFile(t *testing.T, path, text string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(text), 0o644); err != nil {
		t.Fatal(err)
	}
}

func manifest(name string) string {
	return "\"AppState\"\n{\n\t\"appid\"\t\t\"1\"\n\t\"name\"\t\t\"" + name + "\"\n}\n"
}

func TestInstalledSteamGames(t *testing.T) {
	steam, disk := t.TempDir(), t.TempDir()
	escaped := func(path string) string { return strings.ReplaceAll(path, `\`, `\\`) }
	writeFile(t, filepath.Join(steam, "steamapps", "libraryfolders.vdf"),
		"\"libraryfolders\"\n{\n\t\"0\"\n\t{\n\t\t\"path\"\t\t\""+escaped(steam)+"\"\n\t}\n\t\"1\"\n\t{\n\t\t\"path\"\t\t\""+escaped(disk)+"\"\n\t}\n}\n")
	writeFile(t, filepath.Join(steam, "steamapps", "appmanifest_570.acf"), manifest("Dota 2"))
	writeFile(t, filepath.Join(steam, "steamapps", "appmanifest_228980.acf"), manifest("Steamworks Common Redistributables"))
	writeFile(t, filepath.Join(steam, "steamapps", "appmanifest_x.acf"), manifest("Broken"))
	writeFile(t, filepath.Join(disk, "steamapps", "appmanifest_284160.acf"), manifest("BeamNG.drive"))
	writeFile(t, filepath.Join(disk, "steamapps", "appmanifest_570.acf"), manifest("Dota 2"))

	want := []InviteGame{{Name: "BeamNG.drive", SteamAppID: 284160}, {Name: "Dota 2", SteamAppID: 570}}
	if got := installedSteamGames(steam); !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v, want %+v", got, want)
	}
	if got := getSteamGameNameFromManifests(steam, 284160); got != "BeamNG.drive" {
		t.Fatalf("game on the second disk: got %q", got)
	}
	if got := installedSteamGames(t.TempDir()); len(got) != 0 {
		t.Fatalf("no library: got %+v", got)
	}
}
