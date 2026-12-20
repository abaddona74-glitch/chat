/** Cleans the microphone frame by frame. Free of Web Audio, so it can be measured outside the app. */

export type NoiseModel = {
  /** Samples it takes at once, at 48 kHz. */
  frame: number;
  /** How many samples late it answers. */
  delay: number;
  /** Knows only what is below 8 kHz. */
  narrow: boolean;
  /** Takes and returns `frame` samples. */
  process: (frame: Float32Array) => Float32Array;
};
export type ModelTraits = Omit<NoiseModel, "process">;
export const GTCRN: ModelTraits = { frame: 768, delay: 890, narrow: true };
export const DEEP_FILTER: ModelTraits = { frame: 480, delay: 1440, narrow: false };

/** A frame is speech when the model left most of it in place... */
const MIN_KEPT_DB = -9;
/** ...and it isn't much quieter than the speaker usually is, as people in the background are. */
const BELOW_SPEAKER_DB = 20;
const MIN_LOUDNESS_DB = -56;
/** Sound lasting this long is speech (32 ms)... */
const CONFIRM_SAMPLES = 1536;
/** ...and the gate stays open for this long after the last word (224 ms). */
const HOLD_SAMPLES = 10752;
const CLOSED = 0.02;
/** For the start of what may be a word. */
const AJAR = 0.6;
const CLICK_CREST = 5;
const CLICK_GAIN = 0.08;

const db = (power: number) => 10 * Math.log10(power + 1e-12);

type Filter = (sample: number) => number;

function biquad(type: "high" | "low", hz: number, q = Math.SQRT1_2): Filter {
  const w = (2 * Math.PI * hz) / 48000;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const sum = 1 + alpha;
  const b1 = (type === "high" ? -(1 + cos) : 1 - cos) / sum;
  const b0 = Math.abs(b1) / 2;
  const a1 = (-2 * cos) / sum;
  const a2 = (1 - alpha) / sum;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x) => {
    const y = b0 * (x + x2) + b1 * x1 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

const inTurn =
  (first: Filter, second: Filter): Filter =>
  (x) =>
    second(first(x));

export type CleanerFilters = { noise: boolean; keys: boolean; gate: boolean };

export class MicCleaner {
  filters: CleanerFilters = { noise: true, keys: true, gate: true };

  private late: Float32Array;
  private rumble = inTurn(biquad("high", 80), biquad("high", 80));
  private air = inTurn(biquad("high", 7600, 0.541), biquad("high", 7600, 1.307));
  private presenceIn = inTurn(biquad("high", 4000), biquad("low", 7200));
  private presenceOut = inTurn(biquad("high", 4000), biquad("low", 7200));
  private speakerDb = -30;
  private heard = 0;
  private hold = 0;
  private gain = CLOSED;
  private airGain = 0;

  constructor(private model: NoiseModel) {
    this.late = new Float32Array(model.delay + model.frame);
  }

  process(input: Float32Array, output: Float32Array) {
    const { noise, keys, gate } = this.filters;
    const { frame, delay, narrow } = this.model;
    const late = this.late;
    late.copyWithin(0, frame);
    for (let i = 0; i < frame; i++) late[delay + i] = this.rumble(input[i]);
    const clean = this.model.process(late.subarray(delay));

    let before = 0;
    let after = 0;
    let presenceBefore = 0;
    let presenceAfter = 0;
    let peak = 0;
    for (let i = 0; i < frame; i++) {
      const a = late[i];
      const b = clean[i];
      const pa = this.presenceIn(a);
      const pb = this.presenceOut(b);
      before += a * a;
      after += b * b;
      presenceBefore += pa * pa;
      presenceAfter += pb * pb;
      peak = Math.max(peak, Math.abs(pa));
    }
    const loudness = db(after / frame);
    const kept = loudness - db(before / frame);
    const heard =
      kept > MIN_KEPT_DB &&
      loudness > Math.max(MIN_LOUDNESS_DB, this.speakerDb - BELOW_SPEAKER_DB);
    this.heard = heard ? this.heard + frame : 0;
    if (this.heard >= CONFIRM_SAMPLES) {
      this.hold = HOLD_SAMPLES;
      this.speakerDb +=
        (loudness - this.speakerDb) * (loudness > this.speakerDb ? 0.2 : 0.01) * (frame / GTCRN.frame);
    } else if (this.hold > 0) {
      this.hold -= frame;
    }

    const open = !gate || this.hold > 0;
    const click =
      keys && kept < MIN_KEPT_DB && peak > CLICK_CREST * Math.sqrt(presenceBefore / frame) && peak > 0.003;
    const target = click ? CLICK_GAIN : open ? 1 : heard ? AJAR : CLOSED;
    const gainStep = target > this.gain || click ? 1 / 96 : 1 / 2400;
    // Above 8 kHz a narrow model is deaf, so that part follows what it did just below.
    const airTarget = narrow && open && !click ? Math.min(1, presenceAfter / (presenceBefore + 1e-12)) : 0;
    const airStep = airTarget > this.airGain ? 1 / 240 : 1 / 480;
    for (let i = 0; i < frame; i++) {
      this.gain += (target - this.gain) * gainStep;
      this.airGain += (airTarget - this.airGain) * airStep;
      const raw = late[i];
      const air = this.air(raw);
      output[i] = (noise ? clean[i] + air * this.airGain : raw) * this.gain;
    }
  }
}
