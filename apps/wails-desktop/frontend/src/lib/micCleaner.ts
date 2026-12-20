/** Cleans the microphone frame by frame. Free of Web Audio, so it can be measured outside the app. */

/** 16 ms at 48 kHz */
export const FRAME = 768;
/** How many samples late the model answers. */
const MODEL_DELAY = 890;

/** A frame is speech when the model left most of it in place... */
const MIN_KEPT_DB = -9;
/** ...and it isn't much quieter than the speaker usually is, as people in the background are. */
const BELOW_SPEAKER_DB = 20;
const MIN_LOUDNESS_DB = -56;
/** The gate stays open for this many frames after the last word. */
const HOLD_FRAMES = 14;
const CLOSED = 0.02;
/** For the first frame of what may be a word: the next one tells. */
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

  private late = new Float32Array(MODEL_DELAY + FRAME);
  private rumble = inTurn(biquad("high", 80), biquad("high", 80));
  private air = inTurn(biquad("high", 7600, 0.541), biquad("high", 7600, 1.307));
  private presenceIn = inTurn(biquad("high", 4000), biquad("low", 7200));
  private presenceOut = inTurn(biquad("high", 4000), biquad("low", 7200));
  private speakerDb = -30;
  private heardFrames = 0;
  private hold = 0;
  private gain = CLOSED;
  private airGain = 0;

  /** `denoise` takes and returns FRAME samples and knows only what is below 8 kHz. */
  constructor(private denoise: (frame: Float32Array) => Float32Array) {}

  process(input: Float32Array, output: Float32Array) {
    const { noise, keys, gate } = this.filters;
    const late = this.late;
    late.copyWithin(0, FRAME);
    for (let i = 0; i < FRAME; i++) late[MODEL_DELAY + i] = this.rumble(input[i]);
    const clean = this.denoise(late.subarray(MODEL_DELAY));

    let before = 0;
    let after = 0;
    let presenceBefore = 0;
    let presenceAfter = 0;
    let peak = 0;
    for (let i = 0; i < FRAME; i++) {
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
    const loudness = db(after / FRAME);
    const kept = loudness - db(before / FRAME);
    const heard =
      kept > MIN_KEPT_DB &&
      loudness > Math.max(MIN_LOUDNESS_DB, this.speakerDb - BELOW_SPEAKER_DB);
    this.heardFrames = heard ? this.heardFrames + 1 : 0;
    if (this.heardFrames >= 2) {
      this.hold = HOLD_FRAMES;
      this.speakerDb += (loudness - this.speakerDb) * (loudness > this.speakerDb ? 0.2 : 0.01);
    } else if (this.hold > 0) {
      this.hold--;
    }

    const open = !gate || this.hold > 0;
    const click =
      keys && kept < MIN_KEPT_DB && peak > CLICK_CREST * Math.sqrt(presenceBefore / FRAME) && peak > 0.003;
    const target = click ? CLICK_GAIN : open ? 1 : heard ? AJAR : CLOSED;
    const gainStep = target > this.gain || click ? 1 / 96 : 1 / 2400;
    // Above 8 kHz the model is deaf, so that part follows what it did just below.
    const airTarget = open && !click ? Math.min(1, presenceAfter / (presenceBefore + 1e-12)) : 0;
    const airStep = airTarget > this.airGain ? 1 / 240 : 1 / 480;
    for (let i = 0; i < FRAME; i++) {
      this.gain += (target - this.gain) * gainStep;
      this.airGain += (airTarget - this.airGain) * airStep;
      const raw = late[i];
      const air = this.air(raw);
      output[i] = (noise ? clean[i] + air * this.airGain : raw) * this.gain;
    }
  }
}
