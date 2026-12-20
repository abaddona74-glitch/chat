import { isNativeMobileRuntime } from "../platform/bridge";

export interface MicFilters {
  noise: boolean;
  /** The bigger noise model. */
  strong: boolean;
  keys: boolean;
  gate: boolean;
  level: boolean;
  echo: boolean;
  autoGain: boolean;
}
export type MicFilterKey = keyof MicFilters;

const STORAGE_KEY = "mic_filters";
const DEFAULTS: MicFilters = {
  noise: true,
  strong: false,
  keys: true,
  gate: true,
  level: true,
  echo: true,
  autoGain: true,
};

export function loadMicFilters(): MicFilters {
  const result = { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    for (const key of Object.keys(DEFAULTS) as MicFilterKey[]) {
      if (typeof saved?.[key] === "boolean") result[key] = saved[key];
    }
  } catch { }
  return result;
}

export function saveMicFilters(filters: MicFilters) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(filters));
}

/** `enabled` is the main switch. Echo and auto gain belong to the browser and ignore it. */
export function micConstraints(enabled: boolean, filters: MicFilters, deviceId: string): any {
  const noise = enabled && filters.noise;
  return {
    noiseSuppression: noise,
    echoCancellation: filters.echo,
    autoGainControl: filters.autoGain,
    googEchoCancellation: filters.echo,
    googAutoGainControl: filters.autoGain,
    googNoiseSuppression: noise,
    googHighpassFilter: true,
    googTypingNoiseDetection: enabled && filters.keys,
    ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
  };
}

/** Phones can't run the strong model in time. */
export const hasStrongFilter = !isNativeMobileRuntime;

export const wantsStrongModel = (enabled: boolean, filters: MicFilters) =>
  hasStrongFilter && enabled && filters.noise && filters.strong;

export interface MicChain {
  input: AudioNode;
  output: AudioNode;
  /** Switches filters on the running chain, so it also works in the middle of a call. */
  update: (enabled: boolean, filters: MicFilters) => void;
}

export function createMicChain(ctx: BaseAudioContext, cleaner: AudioWorkletNode): MicChain {
  // Evens out speech level
  const compressor = ctx.createDynamicsCompressor();
  compressor.attack.value = 0.003;
  compressor.release.value = 0.15;
  cleaner.connect(compressor);

  return {
    input: cleaner,
    output: compressor,
    update: (enabled, filters) => {
      const level = enabled && filters.level;
      compressor.threshold.value = level ? -24 : 0;
      compressor.knee.value = level ? 15 : 0;
      compressor.ratio.value = level ? 3 : 1;
      cleaner.port.postMessage({
        filters: {
          noise: enabled && filters.noise,
          strong: wantsStrongModel(enabled, filters),
          keys: enabled && filters.keys,
          gate: enabled && filters.gate,
        },
      });
    },
  };
}
