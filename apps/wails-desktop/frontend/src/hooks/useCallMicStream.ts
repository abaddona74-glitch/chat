import { MutableRefObject, Dispatch, SetStateAction, useCallback } from "react";
import { MicFilters, micConstraints } from "../lib/micFilters";

type CallMicStreamOptions = {
  noiseReductionRef: MutableRefObject<boolean>;
  micFiltersRef: MutableRefObject<MicFilters>;
  selectedAudioInput: string;
  setSelectedAudioInput: Dispatch<SetStateAction<string>>;
};

/** Opens the microphone for a call with the chosen device and filters. */
export function useCallMicStream({
  noiseReductionRef,
  micFiltersRef,
  selectedAudioInput,
  setSelectedAudioInput,
}: CallMicStreamOptions) {
  const getCallMicStream = useCallback(async () => {
    const audioConstraints = micConstraints(
        noiseReductionRef.current,
        micFiltersRef.current,
        selectedAudioInput,
      );

    const logTrack = async (stream: MediaStream, source: string) => {
      const track = stream.getAudioTracks()[0];
      if (!track) {
        console.error(`[Mic] ${source}: NO audio track in stream!`);
        return;
      }
      const settings = track.getSettings();
      console.info(
        `[Mic] ${source} OK — label="${track.label}" deviceId=${settings.deviceId} state=${track.readyState} muted=${track.muted} enabled=${track.enabled} sampleRate=${settings.sampleRate} channels=${settings.channelCount}`,
      );
      try {
        const devs = await navigator.mediaDevices.enumerateDevices();
        const dev = devs.find(
          (d) => d.deviceId === settings.deviceId && d.kind === "audioinput",
        );
        if (dev)
          console.info(
            `[Mic] device-info: "${dev.label}" groupId=${dev.groupId}`,
          );
      } catch { }
    };

    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
      });
      await logTrack(
        s,
        selectedAudioInput
          ? `selected(${selectedAudioInput.slice(0, 8)})`
          : "default",
      );
      return s;
    } catch (err) {
      if (!selectedAudioInput) {
        console.error("[Mic] getUserMedia failed (no saved deviceId)", err);
        throw err;
      }
      console.warn(
        "[Mic] Selected mic unavailable, retrying with default input",
        err,
      );
      setSelectedAudioInput("");
      localStorage.removeItem("audio_input");
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      await logTrack(s, "fallback-default");
      return s;
    }
  }, [selectedAudioInput]);

  return {
    getCallMicStream,
  };
}
