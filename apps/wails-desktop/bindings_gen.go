//go:build bindings

package main

// bindingGenerationMode is true when this binary is compiled only to emit
// Wails binding metadata. In that mode the app must not acquire the
// single-instance mutex: doing so makes it print "Chat Desktop is already
// running." and exit before wails.Run can dump the bindings, which silently
// leaves frontend/wailsjs stale.
const bindingGenerationMode = true
