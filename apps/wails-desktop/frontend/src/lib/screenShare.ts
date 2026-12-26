export const SCREEN_RATES = [30, 60, 100, 120, 144] as const;
export type ScreenRate = (typeof SCREEN_RATES)[number];

const STORAGE_KEY = "screen_share_fps";
const DEFAULT_RATE: ScreenRate = 60;

// Ceilings, not targets: congestion control stays below them on a slow link.
const MAX_BITRATE: Record<ScreenRate, number> = {
  30: 5_000_000,
  60: 8_000_000,
  100: 12_000_000,
  120: 14_000_000,
  144: 16_000_000,
};

export function loadScreenRate(): ScreenRate {
  const saved = Number(localStorage.getItem(STORAGE_KEY));
  return SCREEN_RATES.find((r) => r === saved) ?? DEFAULT_RATE;
}

export function saveScreenRate(rate: ScreenRate) {
  localStorage.setItem(STORAGE_KEY, String(rate));
}

export function screenRateConstraint(rate: ScreenRate): MediaTrackConstraints {
  return { frameRate: { ideal: rate, max: rate } };
}

/**
 * What the picker offers. The computer's sound comes without the sound of this app, otherwise the other
 * side would hear themselves; where the browser cannot leave it out, there is no sound at all.
 */
export function screenShareOptions(rate: ScreenRate): DisplayMediaStreamOptions {
  const supported = navigator.mediaDevices.getSupportedConstraints() as { restrictOwnAudio?: boolean };
  // Newer than the types of TypeScript: restrictOwnAudio, systemAudio, windowAudio, surfaceSwitching.
  const options = {
    video: screenRateConstraint(rate),
    audio: supported.restrictOwnAudio
      ? { restrictOwnAudio: true, echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      : false,
    systemAudio: "include",
    windowAudio: "window",
    surfaceSwitching: "exclude",
  };
  return options as DisplayMediaStreamOptions;
}

export async function applySenderRate(sender: RTCRtpSender, rate: ScreenRate) {
  const params = sender.getParameters();
  if (!params.encodings?.length) return;
  for (const encoding of params.encodings) {
    encoding.maxFramerate = rate;
    encoding.maxBitrate = MAX_BITRATE[rate];
  }
  await sender.setParameters(params);
}

/** Frames per second really leaving this computer, or null when not known yet. */
export async function readSentFps(sender: RTCRtpSender): Promise<number | null> {
  let fps: number | null = null;
  (await sender.getStats()).forEach((s) => {
    if (s.type === "outbound-rtp" && typeof s.framesPerSecond === "number") fps = s.framesPerSecond;
  });
  return fps;
}
