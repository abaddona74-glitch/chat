package main

import (
	"wails-desktop/internal/remotecontrol"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// RemoteControlStart answers StartRemoteControl. Error is "" or a code the page explains to the sharer.
type RemoteControlStart struct {
	Token  string `json:"token"`
	Hotkey string `json:"hotkey"`
	Error  string `json:"error"`
}

func (a *App) newRemoteControl() *remotecontrol.Controller {
	c := remotecontrol.New()
	c.OnEnd = func(reason string) { runtime.EventsEmit(a.ctx, "remote-control:ended", reason) }
	c.OnBlocked = func(blocked bool) { runtime.EventsEmit(a.ctx, "remote-control:blocked", blocked) }
	return c
}

// StartRemoteControl lets the viewer use this computer. The page calls it only after the sharer agreed.
// sourceID, width and height describe the shared picture.
func (a *App) StartRemoteControl(viewer string, sourceID string, width int, height int) RemoteControlStart {
	token, hotkey, err := a.remote.Start(viewer, sourceID, width, height)
	if err != nil {
		return RemoteControlStart{Error: err.Error()}
	}
	return RemoteControlStart{Token: token, Hotkey: hotkey}
}

// SendRemoteControlInput plays the viewer's actions; an empty list tells the viewer is still there.
// False means control is over.
func (a *App) SendRemoteControlInput(token string, events []remotecontrol.Event) bool {
	return a.remote.Apply(token, events)
}

// StopRemoteControl takes control back.
func (a *App) StopRemoteControl(token string) {
	if token != "" {
		a.remote.Stop(token)
	}
}
