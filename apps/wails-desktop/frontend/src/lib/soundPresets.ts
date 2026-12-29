/** Every built-in sound, drawn with Web Audio: nothing to download. */

/** Note: start (s), frequency from → to (Hz), length (s), volume. */
type Note = [number, number, number, number, number];
export type DrawSound = (ctx: AudioContext, out: AudioNode) => void;
/** A pattern that repeats while the call rings. */
export type Loop = { draw: DrawSound; everyMs: number };

function notes(list: Note[], type: OscillatorType = "sine"): DrawSound {
  return (ctx, out) => {
    for (const [start, from, to, length, volume] of list) {
      const at = ctx.currentTime + start;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, at);
      osc.frequency.exponentialRampToValueAtTime(to, at + length);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.008, length / 4));
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      osc.connect(gain);
      gain.connect(out);
      osc.start(at);
      osc.stop(at + length);
    }
  };
}

/** Steady tones that start and stop without a click, like those of a telephone line. */
function tone(frequencies: number[], start: number, length: number, volume: number): DrawSound {
  return (ctx, out) => {
    const at = ctx.currentTime + start;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.02);
    gain.gain.setValueAtTime(volume, at + length - 0.05);
    gain.gain.linearRampToValueAtTime(0, at + length);
    gain.connect(out);
    for (const frequency of frequencies) {
      const osc = ctx.createOscillator();
      osc.frequency.value = frequency;
      osc.connect(gain);
      osc.start(at);
      osc.stop(at + length);
    }
  };
}

const together =
  (...sounds: DrawSound[]): DrawSound =>
  (ctx, out) =>
    sounds.forEach((draw) => draw(ctx, out));

/** A music box, quiet enough to talk over: C, Am, F, G. */
export const CALM_MUSIC: Loop = {
  everyMs: 9600,
  draw: notes(
    [
      [262, 330, 392, 523],
      [220, 262, 330, 440],
      [175, 262, 349, 440],
      [196, 247, 392, 494],
    ].flatMap((chord, bar) =>
      [0, 1, 2, 3, 2, 1].map((tone, step): Note => [bar * 2.4 + step * 0.4, chord[tone], chord[tone], 1.6, step === 0 ? 0.12 : 0.07]),
    ),
  ),
};

/** What "Standart" means for each short sound. */
export const DEFAULT_EFFECTS = {
  connect: notes([
    [0, 523, 523, 0.16, 0.12],
    [0.1, 784, 784, 0.28, 0.12],
  ]),
  end: together(tone([480], 0, 0.15, 0.15), tone([350], 0.18, 0.27, 0.15)),
  send: together(
    notes([[0, 300, 650, 0.4, 0.12]]),
    notes([[0, 450, 900, 0.4, 0.06]], "triangle"),
  ),
  receive: notes([[0, 980, 740, 0.18, 0.07]], "triangle"),
  invite: notes([
    [0, 587, 587, 0.14, 0.14],
    [0.12, 784, 784, 0.14, 0.14],
    [0.24, 988, 988, 0.3, 0.14],
    [0.6, 784, 784, 0.14, 0.14],
    [0.72, 988, 988, 0.4, 0.14],
  ]),
  click: notes([[0, 1500, 1100, 0.03, 0.07]]),
};

export const EFFECTS: { id: string; label: string; draw: DrawSound }[] = [
  { id: "pop", label: "Pufakcha", draw: notes([[0, 420, 880, 0.09, 0.2]]) },
  { id: "drop", label: "Tomchi", draw: notes([[0, 1150, 480, 0.14, 0.16]]) },
  {
    id: "bell",
    label: "Qo'ng'iroqcha",
    draw: notes([
      [0, 1046, 1046, 0.45, 0.1],
      [0.09, 1568, 1568, 0.5, 0.08],
    ]),
  },
  { id: "tick", label: "Chertish", draw: notes([[0, 1900, 1500, 0.035, 0.16]]) },
  {
    id: "rise",
    label: "Ko'tariluvchi",
    draw: notes([
      [0, 523, 523, 0.12, 0.12],
      [0.08, 659, 659, 0.12, 0.12],
      [0.16, 784, 784, 0.25, 0.12],
    ]),
  },
  {
    id: "fall",
    label: "Pasayuvchi",
    draw: notes([
      [0, 784, 784, 0.12, 0.12],
      [0.08, 659, 659, 0.12, 0.12],
      [0.16, 440, 440, 0.3, 0.12],
    ]),
  },
  {
    id: "digital",
    label: "Raqamli",
    draw: notes(
      [
        [0, 880, 880, 0.06, 0.05],
        [0.08, 1175, 1175, 0.09, 0.05],
      ],
      "square",
    ),
  },
];

export const DEFAULT_DIAL: Loop = { draw: tone([425], 0, 1, 0.12), everyMs: 4000 };
export const CLASSIC_RING: Loop = {
  draw: together(tone([440, 480], 0, 0.4, 0.2), tone([440, 480], 0.5, 0.4, 0.2)),
  everyMs: 3000,
};

export const LOOPS: ({ id: string; label: string } & Loop)[] = [
  { id: "classic", label: "Klassik telefon", ...CLASSIC_RING },
  {
    id: "marimba",
    label: "Marimba",
    everyMs: 2400,
    draw: notes([
      [0, 659, 659, 0.3, 0.2],
      [0.15, 784, 784, 0.3, 0.2],
      [0.3, 988, 988, 0.3, 0.2],
      [0.45, 784, 784, 0.3, 0.2],
      [0.75, 659, 659, 0.3, 0.2],
      [0.9, 988, 988, 0.5, 0.2],
    ]),
  },
  {
    id: "soft",
    label: "Yumshoq",
    everyMs: 3200,
    draw: notes([
      [0, 392, 392, 1.1, 0.14],
      [0.25, 523, 523, 1.1, 0.12],
      [0.5, 659, 659, 1.3, 0.1],
    ]),
  },
  {
    id: "digital",
    label: "Raqamli",
    everyMs: 2000,
    draw: notes(
      [0, 0.12, 0.24, 0.5, 0.62, 0.74].map((at, i): Note => [at, i % 2 ? 1175 : 880, i % 2 ? 1175 : 880, 0.1, 0.06]),
      "square",
    ),
  },
];
