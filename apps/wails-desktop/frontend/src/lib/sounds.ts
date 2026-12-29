/** All sounds of the app: what is chosen in Settings → Ovozlar, and playing it. */
import { API_URL } from "./api";
import {
  CALM_MUSIC,
  CLASSIC_RING,
  DEFAULT_DIAL,
  DEFAULT_EFFECTS,
  EFFECTS,
  LOOPS,
  type Loop,
} from "./soundPresets";

export type EffectId = keyof typeof DEFAULT_EFFECTS;
/** These repeat until the call is answered or ends. */
export type LoopId = "incoming" | "outgoing";
export type SoundId = EffectId | LoopId;

export const CUSTOM = "custom";
export const OFF = "off";
export const DEFAULT = "default";

/** `kind` is DEFAULT, OFF, CUSTOM or the id of a preset. `file` is a data URL or an address. */
export type SoundChoice = { kind: string; volume: number; file?: string; fileName?: string };

const DEFAULT_RINGTONE_URL = `${API_URL}/uploads/ringtones/ringtone.mp3`;
const MAX_EFFECT_BYTES = 500 * 1024;
const MAX_EFFECT_MS = 3000;
export const IDS: SoundId[] = ["incoming", "outgoing", "connect", "end", "send", "receive", "invite", "click"];
const keyOf = (id: SoundId) => `sound_${id}`;

export const isLoop = (id: SoundId): id is LoopId => id === "incoming" || id === "outgoing";
export const presetsFor = (id: SoundId): { id: string; label: string }[] =>
  isLoop(id) ? LOOPS : EFFECTS;

// ── Choices ──
const choices = {} as Record<SoundId, SoundChoice>;

function store(id: SoundId, choice: SoundChoice) {
  localStorage.setItem(keyOf(id), JSON.stringify(choice));
  choices[id] = choice;
}

/** What was chosen before each sound had its own setting (up to 2.3.62). */
function readOldChoice(id: SoundId): SoundChoice {
  const get = (key: string) => localStorage.getItem(key) ?? "";
  if (id === "send") {
    const file = get("send_sound_file");
    const kind = get("send_sound") === "false" ? OFF : get("send_sound_kind") || DEFAULT;
    return { kind, volume: 1, ...(file && { file, fileName: get("send_sound_file_name") }) };
  }
  if (!isLoop(id)) return { kind: DEFAULT, volume: 1 };
  const old = id === "incoming" ? "ringtone" : "dialtone";
  const file = get(`${old}_source_url`);
  const volume = id === "incoming" ? Number(get("ringtone_volume") || 1) : 1;
  if (!file || file === DEFAULT_RINGTONE_URL) return { kind: DEFAULT, volume };
  return { kind: CUSTOM, volume, file, fileName: get(`${old}_source_label`) || "O'z ovozingiz" };
}

function load(id: SoundId): SoundChoice {
  try {
    const saved = localStorage.getItem(keyOf(id));
    const choice: SoundChoice = saved ? JSON.parse(saved) : readOldChoice(id);
    const known =
      choice.kind === OFF ||
      (choice.kind === CUSTOM && choice.file) ||
      presetsFor(id).some((preset) => preset.id === choice.kind);
    const volume = Number.isFinite(choice.volume) ? Math.min(1, Math.max(0, choice.volume)) : 1;
    return { ...choice, kind: known ? choice.kind : DEFAULT, volume };
  } catch {
    return { kind: DEFAULT, volume: 1 };
  }
}

IDS.forEach((id) => (choices[id] = load(id)));
try {
  // The file is moved, not copied: there isn't room in the storage for two.
  if (!localStorage.getItem(keyOf("send")) && localStorage.getItem("send_sound_file")) {
    localStorage.removeItem("send_sound_file");
    store("send", choices.send);
  }
} catch {
  // It stays chosen until the app is closed.
}

export const getSound = (id: SoundId) => choices[id];

export function setSound(id: SoundId, change: Partial<SoundChoice>) {
  const next = { ...choices[id], ...change };
  try {
    store(id, next);
  } catch {
    throw new Error("Ovozni saqlashga joy yetmadi");
  }
  if (looping?.id === id) {
    if (looping.audio) looping.audio.volume = next.volume;
    if (looping.out) looping.out.gain.value = next.volume;
  }
}

export function setAllVolumes(volume: number) {
  IDS.forEach((id) => setSound(id, { volume }));
}

export function resetSounds() {
  IDS.forEach((id) => setSound(id, { kind: DEFAULT, volume: 1, file: undefined, fileName: undefined }));
}

/** Reads the user's own short sound to keep on this device. Throws a message fit for the user. */
export async function readEffectFile(file: File): Promise<string> {
  if (file.size > MAX_EFFECT_BYTES) throw new Error("Fayl 500 KB dan kichik bo'lsin");
  try {
    await context().decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("Bu faylni ovoz sifatida ochib bo'lmadi");
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Faylni o'qib bo'lmadi"));
    reader.readAsDataURL(file);
  });
}

// ── Playing ──
let audioCtx: AudioContext | null = null;
function context(): AudioContext {
  audioCtx ??= new AudioContext();
  if (audioCtx.state === "suspended") void audioCtx.resume();
  return audioCtx;
}

function output(volume: number): GainNode {
  const out = context().createGain();
  out.gain.value = volume;
  out.connect(context().destination);
  return out;
}

/** The last playing of each short sound: a new one takes its place. */
const playing: Partial<Record<EffectId, () => void>> = {};

export function playSound(id: EffectId) {
  const { kind, volume, file } = choices[id];
  playing[id]?.();
  if (kind === OFF || volume === 0) return;

  if (kind === CUSTOM && file) {
    const audio = new Audio(file);
    audio.volume = volume;
    const timer = window.setTimeout(() => audio.pause(), MAX_EFFECT_MS);
    playing[id] = () => {
      window.clearTimeout(timer);
      audio.pause();
    };
    audio.play().catch(() => {});
    return;
  }
  const draw = EFFECTS.find((effect) => effect.id === kind)?.draw ?? DEFAULT_EFFECTS[id];
  const out = output(volume);
  playing[id] = () => out.disconnect();
  draw(context(), out);
}

type Looping = { id: LoopId; audio?: HTMLAudioElement; out?: GainNode; timer?: number; preview?: number };
let looping: Looping | null = null;

export function stopLoop() {
  if (!looping) return;
  looping.audio?.pause();
  looping.out?.disconnect();
  window.clearInterval(looping.timer);
  window.clearTimeout(looping.preview);
  looping = null;
}

function repeat(run: Looping, { draw, everyMs }: Loop) {
  const out = output(choices[run.id].volume);
  run.out = out;
  draw(context(), out);
  run.timer = window.setInterval(() => draw(context(), out), everyMs);
}

export function startLoop(id: LoopId) {
  stopLoop();
  const { kind, volume, file } = choices[id];
  if (kind === OFF) return;
  const run: Looping = { id };
  looping = run;

  const preset = LOOPS.find((loop) => loop.id === kind);
  if (preset) return repeat(run, preset);
  const standby = id === "incoming" ? CLASSIC_RING : DEFAULT_DIAL;
  const source = kind === CUSTOM ? file : id === "incoming" ? DEFAULT_RINGTONE_URL : undefined;
  if (!source) return repeat(run, standby);

  const audio = new Audio(new URL(source, API_URL).toString());
  audio.loop = true;
  audio.volume = volume;
  run.audio = audio;
  void audio.play().catch(() => {
    // Stopping the sound while it is still loading also rejects play(). Starting the fallback
    // then would leave it ringing after the call was answered.
    if (looping !== run) return;
    run.audio = undefined;
    repeat(run, standby);
  });
}

/** Plays a choice for the settings; a call that is really ringing is left alone. */
export function previewSound(id: SoundId) {
  if (!isLoop(id)) return playSound(id);
  if (looping && !looping.preview) return;
  startLoop(id);
  if (looping) looping.preview = window.setTimeout(stopLoop, 5000);
}

export function stopPreview() {
  if (looping?.preview) stopLoop();
}

/** Music behind a spoken reminder: quiet while the voice speaks. */
export function startMusic(volume: number) {
  const out = output(volume);
  const setVolume = (value: number) => out.gain.setTargetAtTime(value, context().currentTime, 0.15);
  CALM_MUSIC.draw(context(), out);
  const timer = window.setInterval(() => CALM_MUSIC.draw(context(), out), CALM_MUSIC.everyMs);
  return {
    setQuiet: (quiet: boolean) => setVolume(quiet ? volume * 0.35 : volume),
    stop() {
      window.clearInterval(timer);
      setVolume(0);
      window.setTimeout(() => out.disconnect(), 800);
    },
  };
}

// ── Clicks ──
const CLICKABLE =
  ".st-nav button, .menu-row, .menu-profile, .sidebar-tab, .mobile-bottom-nav-btn, .toggle-switch input";

/** Sounds the press of menus, tabs and switches. Returns how to stop it. */
export function listenToClicks() {
  const onClick = (e: MouseEvent) => {
    if (e.target instanceof Element && e.target.closest(CLICKABLE)) playSound("click");
  };
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}
