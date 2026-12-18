export interface MicFilters {
  noise: boolean;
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

export interface MicChain {
  input: AudioNode;
  output: AudioNode;
  /** Switches filters on the running chain, so it also works in the middle of a call. */
  update: (enabled: boolean, filters: MicFilters) => void;
}

export function createMicChain(ctx: BaseAudioContext, rnnoise: AudioWorkletNode): MicChain {
  // Desk vibration and boominess of a mechanical keyboard
  const highpass = ctx.createBiquadFilter();
  highpass.type = "highpass";
  highpass.Q.value = 0.707;

  // Resonant ping of clicky switches
  const clickNotch = ctx.createBiquadFilter();
  clickNotch.type = "peaking";
  clickNotch.frequency.value = 3500;
  clickNotch.Q.value = 1.5;

  // Plastic and metal clatter
  const highShelf = ctx.createBiquadFilter();
  highShelf.type = "highshelf";
  highShelf.frequency.value = 7500;

  // Evens out speech level
  const compressor = ctx.createDynamicsCompressor();
  compressor.knee.value = 15;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.15;

  highpass.connect(clickNotch);
  clickNotch.connect(highShelf);
  highShelf.connect(rnnoise);
  rnnoise.connect(compressor);

  return {
    input: highpass,
    output: compressor,
    update: (enabled, filters) => {
      const keys = enabled && filters.keys;
      const level = enabled && filters.level;
      highpass.frequency.value = keys ? 110 : 10;
      clickNotch.gain.value = keys ? -8 : 0;
      highShelf.gain.value = keys ? -6 : 0;
      compressor.threshold.value = level ? -24 : 0;
      compressor.knee.value = level ? 15 : 0;
      compressor.ratio.value = level ? 3 : 1;
      rnnoise.port.postMessage({
        type: "filters",
        noise: enabled && filters.noise,
        keys,
        gate: enabled && filters.gate,
      });
    },
  };
}

export const RNNOISE_WORKLET_PUBLIC_URL = "/rnnoise.worklet.js";
