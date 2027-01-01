package main

import (
	"encoding/json"
	"context"
	"embed"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
	"github.com/wailsapp/wails/v2/pkg/runtime"
)

//go:embed all:frontend/dist
var assets embed.FS

// getDataDir returns a "ChatData" folder next to the running exe.
// Creates the folder if it does not exist.
func getDataDir() string {
	for i, arg := range os.Args {
		if arg == "--data-dir" && i+1 < len(os.Args) {
			customDir := os.Args[i+1]
			_ = os.MkdirAll(customDir, 0755)
			return customDir
		}
	}
	exe, err := os.Executable()
	if err != nil {
		return "ChatData"
	}
	dir := filepath.Join(filepath.Dir(exe), "ChatData")
	_ = os.MkdirAll(dir, 0755)
	return dir
}

func main() {
	if len(os.Args) >= 4 && os.Args[1] == "--toast" {
		title := os.Args[2]
		body := os.Args[3]
		target := ""
		if len(os.Args) >= 5 {
			target = os.Args[4]
		}
		runToastInstance(title, body, target)
		return
	}

	// Prevent duplicate instances - show existing window if already running.
	// Skipped while generating bindings, otherwise the run aborts early and
	// frontend/wailsjs is left stale.
	if !bindingGenerationMode {
		rememberCallLink(os.Args[1:])
		ensureSingleInstance()
	}

	// Apply proxy settings before WebView2 starts
	applyProxyFromConfig()

	app := NewApp()

	err := wails.Run(&options.App{
		Title:            "Chat Desktop",
		Width:            1240,
		Height:           860,
		MinWidth:         980,
		MinHeight:        700,
		DisableResize:    false,
		Frameless:        true, // title bar is drawn by the frontend (TitleBar.tsx)
		StartHidden:      hasStartupMinimizedArg(),
		HideWindowOnClose: true,
		EnableDefaultContextMenu: true,
		BackgroundColour: &options.RGBA{R: 23, G: 33, B: 43, A: 255}, // dark theme --bg; shows as a 1px line under the page
		AssetServer: &assetserver.Options{
			Assets:     assets,
			Middleware: media().middleware,
		},
		// Only for the paths of sent files (local_media.go); dropping is handled by the page.
		DragAndDrop: &options.DragAndDrop{EnableFileDrop: true},
		OnStartup:  app.startup,
		OnBeforeClose: app.beforeClose,
		OnShutdown: func(context.Context) { app.remote.Stop("") },
		Bind: []interface{}{
			app,
		},
		// Windows-specific options
		Windows: &windows.Options{
			WebviewIsTransparent:              false,
			WindowIsTranslucent:               false,
			DisableWindowIcon:                 false,
			DisableFramelessWindowDecorations: false,
			WebviewUserDataPath:               getDataDir(),
			Theme:                             windows.SystemDefault,
		},
	})

	if err != nil {
		println("Error:", err.Error())
	}
}

// toastShape is the height of a popup and how long it stays. An invite to a game has
// buttons to press, and its reader may have to come out of a game first.
func toastShape(target string) (int, time.Duration) {
	var parsed struct {
		Kind string `json:"kind"`
	}
	_ = json.Unmarshal([]byte(target), &parsed)
	if parsed.Kind == "game-invite" {
		return 150, 20 * time.Second
	}
	return 110, 5 * time.Second
}

const toastWindowTitle = "Notification"

func runToastInstance(title, body, target string) {
	height, stay := toastShape(target)
	app := NewApp()
	app.isToastMode = true
	app.toastTitle = title
	app.toastBody = body
	app.toastTarget = target

	err := wails.Run(&options.App{
		Title:            toastWindowTitle,
		Width:            320,
			Height:           height,
		DisableResize:    true,
		Frameless:        true,
		StartHidden:      true,
		AlwaysOnTop:      true,
		BackgroundColour: &options.RGBA{R: 0, G: 0, B: 0, A: 0},
		AssetServer: &assetserver.Options{
			Assets: assets,
		},
		OnStartup: func(ctx context.Context) {
			app.ctx = ctx

			screens, err := runtime.ScreenGetAll(ctx)
			if err == nil && len(screens) > 0 {
				position := getSavedToastPosition()
				x := screens[0].Size.Width - 340
				bottom := screens[0].Size.Height - height - 40
				y := bottom
				switch position {
				case "top-left":
					x = 20
					y = 20
				case "top-right":
					x = screens[0].Size.Width - 340
					y = 20
				case "bottom-left":
					x = 20
					y = bottom
				default: // bottom-right
					x = screens[0].Size.Width - 340
					y = bottom
				}
				runtime.WindowSetPosition(ctx, x, y)
			}
			if hwnd := ownWindow(toastWindowTitle); hwnd != 0 {
				showWithoutFocus(hwnd)
			} else {
				fmt.Println("The notification window was not found")
			}

			go func() {
				time.Sleep(stay)
				runtime.Quit(ctx)
			}()
		},
		Bind: []interface{}{
			app,
		},
		Windows: &windows.Options{
			WebviewIsTransparent:              true,
			WindowIsTranslucent:               true,
			DisableWindowIcon:                 true,
			DisableFramelessWindowDecorations: true,
			Theme:                             windows.Dark,
		},
	})

	if err != nil {
		fmt.Println("Error:", err.Error())
	}
}
