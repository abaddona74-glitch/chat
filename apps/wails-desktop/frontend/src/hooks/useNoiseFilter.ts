import { MutableRefObject, useRef, useEffect } from "react";
import toast from "react-hot-toast";
import { RNNoiseNode } from "simple-rnnoise-wasm";
import rnnoiseWasmUrl from "simple-rnnoise-wasm/rnnoise.wasm?url";
import { MicFilters, RNNOISE_WORKLET_PUBLIC_URL, createMicChain } from "../lib/micFilters";
import { normalizeVolumeLevel } from "../utils/formatters";

type NoiseFilterOptions = {
  micVolume: number;
  micGainNodeRef: MutableRefObject<GainNode | null>;
  noiseReductionRef: MutableRefObject<boolean>;
  micFiltersRef: MutableRefObject<MicFilters>;
  micChainUpdatersRef: MutableRefObject<Set<() => void>>;
};

/** Noise suppression chain for the microphone. */
export function useNoiseFilter({
  micVolume,
  micGainNodeRef,
  noiseReductionRef,
  micFiltersRef,
  micChainUpdatersRef,
}: NoiseFilterOptions) {
  const rnnoiseAssetsRef = useRef<any>(null);
  const rnnoiseInitPromiseRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const initPurify = async () => {
      try {
        const response = await fetch(rnnoiseWasmUrl);
        const buffer = await response.arrayBuffer();
        const wasmModule = await WebAssembly.compile(buffer);
        rnnoiseAssetsRef.current = [
          RNNOISE_WORKLET_PUBLIC_URL,
          Promise.resolve(wasmModule),
        ];
        console.log("RNNoise (WASM Wrapper) Initialized!");
      } catch (err: any) {
        console.error("RNNoise init error:", err);
      }
    };
    rnnoiseInitPromiseRef.current = initPurify();
  }, []);

  const applyRNNoiseFilter = async (
    rawStream: MediaStream,
  ): Promise<MediaStream> => {
    // If assets are compiling on startup, wait up to 800ms
    if (!rnnoiseAssetsRef.current && rnnoiseInitPromiseRef.current) {
      try {
        await Promise.race([
          rnnoiseInitPromiseRef.current,
          new Promise((resolve) => setTimeout(resolve, 800)),
        ]);
      } catch { }
    }

    if (!rnnoiseAssetsRef.current) {
      try {
        const audioCtx = new AudioContext();
        if (audioCtx.state === "suspended") {
          await audioCtx.resume();
        }
        const source = audioCtx.createMediaStreamSource(rawStream);
        const outputGain = audioCtx.createGain();
        outputGain.gain.value = normalizeVolumeLevel(micVolume);
        micGainNodeRef.current = outputGain;
        const destination = audioCtx.createMediaStreamDestination();
        source.connect(outputGain);
        outputGain.connect(destination);

        const silentGain = audioCtx.createGain();
        silentGain.gain.value = 0;
        outputGain.connect(silentGain);
        silentGain.connect(audioCtx.destination);

        const processedStream = destination.stream;
        const originalTracks = rawStream.getTracks();
        const cleanup = () => {
          originalTracks.forEach((ot) => ot.stop());
          if (micGainNodeRef.current === outputGain) {
            micGainNodeRef.current = null;
          }
          audioCtx.close().catch(() => { });
        };
        processedStream.getTracks().forEach((t) => {
          const oldStop = t.stop.bind(t);
          t.stop = () => {
            oldStop();
            cleanup();
          };
        });
        return processedStream;
      } catch {
        return rawStream;
      }
    }
    try {
      let audioCtx: AudioContext;
      try {
        audioCtx = new AudioContext({ sampleRate: 48000, latencyHint: "interactive" });
      } catch {
        audioCtx = new AudioContext({ latencyHint: "interactive" });
      }
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }
      await RNNoiseNode.register(audioCtx, rnnoiseAssetsRef.current);
      const source = audioCtx.createMediaStreamSource(rawStream);
      const rnnoise = new RNNoiseNode(audioCtx);

      const chain = createMicChain(audioCtx, rnnoise);
      const updateChain = () => chain.update(noiseReductionRef.current, micFiltersRef.current);
      updateChain();

      const outputGain = audioCtx.createGain();
      outputGain.gain.value = normalizeVolumeLevel(micVolume);
      micGainNodeRef.current = outputGain;

      const destination = audioCtx.createMediaStreamDestination();

      source.connect(chain.input);
      chain.output.connect(outputGain);
      outputGain.connect(destination);

      // Force Web Audio graph to tick by connecting to a silent hardware sink
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;
      outputGain.connect(silentGain);
      silentGain.connect(audioCtx.destination);

      // Fast 25ms polling for VAD updates
      const tickTimer = window.setInterval(() => {
        try {
          rnnoise.update(true);
        } catch { }
      }, 25);

      const processedStream = destination.stream;
      const originalTracks = rawStream.getTracks();

      // Sanity check: processed stream MUST contain a live audio track. Fall back to raw if not.
      const processedAudio = processedStream.getAudioTracks()[0];
      if (!processedAudio || processedAudio.readyState !== "live") {
        console.warn(
          "[RNNoise] Processed stream has no live audio track, falling back to raw mic",
        );
        window.clearInterval(tickTimer);
        try {
          audioCtx.close();
        } catch { }
        return rawStream;
      }

      micChainUpdatersRef.current.add(updateChain);
      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        micChainUpdatersRef.current.delete(updateChain);
        window.clearInterval(tickTimer);
        rnnoise.onstatus = null;
        originalTracks.forEach((ot) => ot.stop());
        if (micGainNodeRef.current === outputGain) {
          micGainNodeRef.current = null;
        }
        audioCtx.close().catch(() => { });
      };

      processedStream.getTracks().forEach((t) => {
        const oldStop = t.stop.bind(t);
        t.stop = () => {
          oldStop();
          cleanup();
        };
      });

      return processedStream;
    } catch (e: any) {
      console.error("RNNoise fallback:", e);
      toast.error("WASM Shovqin filtr yuklanmadi: " + e.message);
      return rawStream;
    }
  };

  return {
    applyRNNoiseFilter,
  };
}
