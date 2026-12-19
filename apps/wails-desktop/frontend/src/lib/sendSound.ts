import { getAudioContext, playDefaultSentSound } from "./callSounds";

const KIND_KEY = "send_sound_kind";
const FILE_KEY = "send_sound_file";
const FILE_NAME_KEY = "send_sound_file_name";
const MAX_FILE_BYTES = 500 * 1024;
const MAX_PLAY_MS = 3000;

/** Note: start (s), frequency from → to (Hz), length (s), volume. */
type Note = [number, number, number, number, number];

const NOTES: Record<string, Note[]> = {
  pop: [[0, 420, 880, 0.09, 0.2]],
  drop: [[0, 1150, 480, 0.14, 0.16]],
  bell: [
    [0, 1046, 1046, 0.45, 0.1],
    [0.09, 1568, 1568, 0.5, 0.08],
  ],
  tick: [[0, 1900, 1500, 0.035, 0.16]],
};

export const SEND_SOUNDS = [
  { id: "default", label: "Standart" },
  { id: "pop", label: "Pufakcha" },
  { id: "drop", label: "Tomchi" },
  { id: "bell", label: "Qo'ng'iroqcha" },
  { id: "tick", label: "Chertish" },
];
export const CUSTOM_SEND_SOUND = "custom";

let playing: HTMLAudioElement | null = null;

export const getSendSoundFileName = () => localStorage.getItem(FILE_NAME_KEY) ?? "";

export function getSendSoundKind(): string {
  const kind = localStorage.getItem(KIND_KEY) ?? "default";
  if (kind === CUSTOM_SEND_SOUND) return localStorage.getItem(FILE_KEY) ? kind : "default";
  return kind in NOTES ? kind : "default";
}

export const setSendSoundKind = (kind: string) => localStorage.setItem(KIND_KEY, kind);

/** Keeps the user's own short sound on this device. Throws a message fit for the user. */
export async function saveSendSoundFile(file: File): Promise<void> {
  if (file.size > MAX_FILE_BYTES) throw new Error("Fayl 500 KB dan kichik bo'lsin");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Faylni o'qib bo'lmadi"));
    reader.readAsDataURL(file);
  });
  try {
    await getAudioContext().decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error("Bu faylni ovoz sifatida ochib bo'lmadi");
  }
  try {
    localStorage.setItem(FILE_KEY, dataUrl);
  } catch {
    throw new Error("Ovozni saqlashga joy yetmadi");
  }
  localStorage.setItem(FILE_NAME_KEY, file.name);
  setSendSoundKind(CUSTOM_SEND_SOUND);
}

function playNotes(notes: Note[]) {
  const ctx = getAudioContext();
  for (const [start, from, to, length, volume] of notes) {
    const at = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(at);
    osc.stop(at + length);
  }
}

/** Plays the sound chosen in the settings. */
export function playMessageSentSound() {
  playing?.pause();
  playing = null;
  const kind = getSendSoundKind();
  if (kind === CUSTOM_SEND_SOUND) {
    const audio = new Audio(localStorage.getItem(FILE_KEY)!);
    playing = audio;
    audio.play().catch(() => {});
    window.setTimeout(() => audio.pause(), MAX_PLAY_MS);
  } else if (kind in NOTES) {
    playNotes(NOTES[kind]);
  } else {
    playDefaultSentSound();
  }
}
