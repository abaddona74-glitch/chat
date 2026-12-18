Copy of github.com/wailsapp/go-webview2 v1.0.22 with one change, wired in through `replace` in `apps/wails-desktop/go.mod`.

`Chromium.Focus()` (`pkg/edge/chromium.go`) logs a `MoveFocus` error instead of calling `os.Exit(1)`.
WebView2 refuses focus while a file dialog is open, so picking a photo closed the whole app.

When upgrading Wails: drop this copy if upstream no longer exits there, otherwise copy the new version and redo the change.
