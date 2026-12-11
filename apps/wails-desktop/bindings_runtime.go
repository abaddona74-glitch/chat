//go:build !bindings

package main

// bindingGenerationMode is false for normal builds; the single-instance
// guard is active as usual.
const bindingGenerationMode = false
