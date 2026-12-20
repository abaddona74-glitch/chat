import { MutableRefObject, useRef, useEffect } from "react";
import toast from "react-hot-toast";
import modelUrl from "@sapphi-red/gtcrn-wasm/gtcrn.wasm?url";
import workletUrl from "../worklets/micCleaner.worklet.ts?worker&url";
import { MicFilters, createMicChain, wantsStrongModel } from "../lib/micFilters";
import { loadStrongModel, strongModel } from "../lib/strongNoiseModel";
import { normalizeVolumeLevel } from "../utils/formatters";

type NoiseFilterOptions = {
  noiseReduction: boolean;
  micFilters: MicFilters;
  /** The strong mode can't be used here: called after the user was told why. */
  onStrongUnavailable: () => void;
  micVolume: number;
  micGainNodeRef: MutableRefObject<GainNode | null>;
  noiseReductionRef: MutableRefObject<boolean>;
  micFiltersRef: MutableRefObject<MicFilters>;
  micChainUpdatersRef: MutableRefObject<Set<() => void>>;
};

/** Noise suppression chain for the microphone. */
export function useNoiseFilter({
  noiseReduction,
  micFilters,
  onStrongUnavailable,
  micVolume,
  micGainNodeRef,
  noiseReductionRef,
  micFiltersRef,
  micChainUpdatersRef,
}: NoiseFilterOptions) {
  const modelRef = useRef<ArrayBuffer | null>(null);
  const modelLoadRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        modelRef.current = await (await fetch(modelUrl)).arrayBuffer();
      } catch (err) {
        console.error("Noise model was not loaded:", err);
      }
    };
    modelLoadRef.current = load();
  }, []);

  const onStrongUnavailableRef = useRef(onStrongUnavailable);
  onStrongUnavailableRef.current = onStrongUnavailable;
  const strongWanted = wantsStrongModel(noiseReduction, micFilters);
  useEffect(() => {
    if (!strongWanted) return;
    // Ready before the next call, and joins a call that is already going.
    loadStrongModel().then(
      () => micChainUpdatersRef.current.forEach((update) => update()),
      (error) => {
        console.error("Strong noise model was not loaded:", error);
        toast.error("Kuchli filtr yuklanmadi. Internetni tekshirib, qayta yoqing.");
        onStrongUnavailableRef.current();
      },
    );
  }, [strongWanted]);

  const applyRNNoiseFilter = async (
    rawStream: MediaStream,
  ): Promise<MediaStream> => {
    // Right after the start the model may still be loading: wait up to 800ms
    if (!modelRef.current && modelLoadRef.current) {
      try {
        await Promise.race([
          modelLoadRef.current,
          new Promise((resolve) => setTimeout(resolve, 800)),
        ]);
      } catch { }
    }

    const model = modelRef.current;
    if (!model) {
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
      // The model knows only this rate.
      const audioCtx = new AudioContext({ sampleRate: 48000, latencyHint: "interactive" });
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }
      await audioCtx.audioWorklet.addModule(workletUrl);
      const source = audioCtx.createMediaStreamSource(rawStream);
      let sentStrongModel = wantsStrongModel(noiseReductionRef.current, micFiltersRef.current)
        ? strongModel()
        : null;
      const cleaner = new AudioWorkletNode(audioCtx, "mic-cleaner", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 1,
        channelCountMode: "explicit",
        processorOptions: { model, strongModel: sentStrongModel },
      });
      await new Promise<void>((resolve, reject) => {
        cleaner.port.onmessage = ({ data }) =>
          data === "ready" ? resolve() : reject(new Error(data));
        // A call must not wait for the filter forever.
        setTimeout(() => reject(new Error("javob bermadi")), 4000);
      });

      const chain = createMicChain(audioCtx, cleaner);
      const updateChain = () => {
        const strong = strongModel();
        if (strong && !sentStrongModel && wantsStrongModel(noiseReductionRef.current, micFiltersRef.current)) {
          sentStrongModel = strong;
          new AudioWorkletNode(audioCtx, "strong-model-carrier", { processorOptions: { strongModel: strong } });
        }
        chain.update(noiseReductionRef.current, micFiltersRef.current);
      };
      cleaner.port.onmessage = ({ data }) => {
        if (data !== "strong-slow" && data !== "strong-failed") return;
        console.warn("[Mic]", data);
        toast.error(
          data === "strong-slow"
            ? "Kompyuter kuchli filtrga ulgurmayapti, oddiysi yoqildi."
            : "Kuchli filtr ishlamadi, oddiysi yoqildi.",
        );
        onStrongUnavailableRef.current();
      };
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

      const processedStream = destination.stream;
      const originalTracks = rawStream.getTracks();

      // Sanity check: processed stream MUST contain a live audio track. Fall back to raw if not.
      const processedAudio = processedStream.getAudioTracks()[0];
      if (!processedAudio || processedAudio.readyState !== "live") {
        console.warn(
          "[Mic] Processed stream has no live audio track, falling back to raw mic",
        );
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
        cleaner.port.postMessage("stop");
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
      console.error("Noise filter fallback:", e);
      toast.error("Shovqin filtri yuklanmadi: " + e.message);
      return rawStream;
    }
  };

  return {
    applyRNNoiseFilter,
  };
}
