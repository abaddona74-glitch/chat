package main

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strconv"
	"strings"

	"golang.org/x/sys/windows/registry"
)

// InviteGame is a game the user can call a friend to.
type InviteGame struct {
	Name string `json:"name"`
	// SteamAppID is 0 for games that Steam doesn't start.
	SteamAppID uint32 `json:"steamAppId"`
	Running    bool   `json:"running"`
}

// steamTools are in every Steam library but nobody plays them.
var steamTools = []string{"steamworks common", "proton ", "steam linux runtime", "steamvr", "wallpaper engine", "dedicated server", "soundtrack"}

func steamSetting(name string) string {
	k, err := registry.OpenKey(registry.CURRENT_USER, `Software\Valve\Steam`, registry.QUERY_VALUE)
	if err != nil {
		return ""
	}
	defer k.Close()
	value, _, err := k.GetStringValue(name)
	if err != nil {
		return ""
	}
	return value
}

// steamLibraries lists the steamapps folders of all disks games are installed on.
func steamLibraries(steamPath string) []string {
	main := filepath.Join(steamPath, "steamapps")
	libraries := []string{main}
	data, err := os.ReadFile(filepath.Join(main, "libraryfolders.vdf"))
	if err != nil {
		return libraries
	}
	for _, line := range strings.Split(string(data), "\n") {
		parts := strings.SplitN(strings.TrimSpace(line), `"`, 5)
		if len(parts) < 4 || !strings.EqualFold(parts[1], "path") {
			continue
		}
		library := filepath.Join(strings.ReplaceAll(parts[3], `\\`, `\`), "steamapps")
		if !strings.EqualFold(library, main) {
			libraries = append(libraries, library)
		}
	}
	return libraries
}

// installedSteamGames lists the games by name.
func installedSteamGames(steamPath string) []InviteGame {
	games := []InviteGame{}
	seen := map[uint32]bool{}
	for _, library := range steamLibraries(steamPath) {
		manifests, _ := filepath.Glob(filepath.Join(library, "appmanifest_*.acf"))
		for _, manifest := range manifests {
			digits := strings.TrimSuffix(strings.TrimPrefix(filepath.Base(manifest), "appmanifest_"), ".acf")
			id, err := strconv.ParseUint(digits, 10, 31)
			if err != nil || id == 0 || seen[uint32(id)] {
				continue
			}
			name := parseManifestGameName(manifest)
			if name == "" || isSteamTool(name) {
				continue
			}
			seen[uint32(id)] = true
			games = append(games, InviteGame{Name: name, SteamAppID: uint32(id)})
		}
	}
	sort.Slice(games, func(i, j int) bool { return strings.ToLower(games[i].Name) < strings.ToLower(games[j].Name) })
	return games
}

func isSteamTool(name string) bool {
	lower := strings.ToLower(name)
	for _, tool := range steamTools {
		if strings.Contains(lower, tool) {
			return true
		}
	}
	return false
}

// GetInviteGames returns the running game first, then what is installed in Steam.
func (a *App) GetInviteGames() []InviteGame {
	games := []InviteGame{}
	running := a.DetectRunningActivity()
	if running != nil && running.Emoji == "🎮" {
		games = append(games, InviteGame{Name: running.Name, SteamAppID: running.SteamAppID, Running: true})
	}
	steamPath := steamSetting("SteamPath")
	if steamPath == "" {
		return games
	}
	for _, game := range installedSteamGames(steamPath) {
		if len(games) > 0 && games[0].Running && games[0].SteamAppID == game.SteamAppID {
			continue
		}
		games = append(games, game)
	}
	return games
}

// OpenSteamGame starts a game through Steam, which offers to install it when it isn't there yet.
// It returns false when this computer has no Steam.
func (a *App) OpenSteamGame(appID uint32) bool {
	exe := steamSetting("SteamExe")
	if appID == 0 || exe == "" || !fileExists(exe) {
		return false
	}
	return exec.Command(exe, fmt.Sprintf("steam://run/%d", appID)).Start() == nil
}
