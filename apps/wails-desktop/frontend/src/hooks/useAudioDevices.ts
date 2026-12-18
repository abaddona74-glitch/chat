import { useState, useCallback, useEffect } from "react";

/** Microphone and speaker lists, and the chosen ones. */
export function useAudioDevices() {
  // ── AUDIO DEVICE SELECTION ──
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>(
    [],
  );
  const [audioOutputDevices, setAudioOutputDevices] = useState<
    MediaDeviceInfo[]
  >([]);
  const [selectedAudioInput, setSelectedAudioInput] = useState<string>(
    () => localStorage.getItem("audio_input") ?? "",
  );
  const [selectedAudioOutput, setSelectedAudioOutput] = useState<string>(
    () => localStorage.getItem("audio_output") ?? "",
  );

  // ── Enumerate audio devices ──
  const enumerateAudioDevices = useCallback(async () => {
    try {
      // Stay passive here: just list devices.
      // Mic permission is requested only when a call or mic test actually needs it.
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((d) => d.kind === "audioinput");
      const outputs = devices.filter((d) => d.kind === "audiooutput");
      setAudioInputDevices(inputs);
      setAudioOutputDevices(outputs);

      // Selected output can become stale (USB/Bluetooth unplugged). Reset to default when missing.
      if (
        selectedAudioOutput &&
        !outputs.some((d) => d.deviceId === selectedAudioOutput)
      ) {
        setSelectedAudioOutput("");
        localStorage.removeItem("audio_output");
      }

      // Set defaults if not yet selected
      if (!selectedAudioInput && inputs.length > 0) {
        setSelectedAudioInput(inputs[0].deviceId);
      }
      if (!selectedAudioOutput && outputs.length > 0) {
        setSelectedAudioOutput(outputs[0].deviceId);
      }
    } catch (err) {
      console.error("Cannot enumerate audio devices:", err);
    }
  }, [selectedAudioInput, selectedAudioOutput]);

  // Listen for device changes
  useEffect(() => {
    navigator.mediaDevices.addEventListener(
      "devicechange",
      enumerateAudioDevices,
    );
    return () => {
      navigator.mediaDevices.removeEventListener(
        "devicechange",
        enumerateAudioDevices,
      );
    };
  }, [enumerateAudioDevices]);

  return {
    audioInputDevices,
    audioOutputDevices,
    selectedAudioInput,
    setSelectedAudioInput,
    selectedAudioOutput,
    setSelectedAudioOutput,
    enumerateAudioDevices,
  };
}
