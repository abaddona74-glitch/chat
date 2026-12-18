let t, s;
class RNNoiseProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super({
      ...options,
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    if (!t) {
      t = new WebAssembly.Instance(options.processorOptions.module).exports;
      s = new Float32Array(t.memory.buffer);
    }
    this.state = t.newState();
    this.alive = true;
    this.statSize = Math.ceil(sampleRate / 128);
    this.stat = new Float32Array(2 * this.statSize);
    this.statPtr = 0;
    this.ts = 0;
    this.vadProb = 0;
    this.currentGain = 0.005;
    this.targetGain = 0.005;
    this.holdBlocksRemaining = 0;
    this.consecutiveSpeech = 0;
    this.recentClickCooldown = 0;
    this.holdBlocksTotal = Math.round(400 / (128000 / sampleRate));

    this.filters = { noise: true, keys: true, gate: true };

    this.port.onmessage = ({ data }) => {
      if (!this.alive) return;
      if (data && data.type === "filters") {
        this.filters = data;
        return;
      }
      if (data) {
        let res = { vadProb: this.vadProb, gain: this.currentGain };
        if (data === "stat") res.stat = this.stat;
        this.port.postMessage(res);
      } else {
        this.alive = false;
        t.deleteState(this.state);
      }
    };
  }

  process(inputs, outputs) {
    if (!this.alive) return false;
    const inCh = inputs[0]?.[0];
    const outCh = outputs[0]?.[0];
    if (!inCh || !outCh) return true;

    let now = Date.now();
    s.set(inCh, t.getInput(this.state) / 4);
    let h = t.pipe(this.state, outCh.length) / 4;
    let vad = t.getVadProb(this.state);
    this.vadProb = vad;
    if (!h) return true;

    let peak = 0, sumSq = 0, zcr = 0;
    const len = inCh.length;
    for (let i = 0; i < len; i++) {
      const v = inCh[i];
      const absV = Math.abs(v);
      if (absV > peak) peak = absV;
      sumSq += v * v;
      if (i > 0 && ((v >= 0 && inCh[i - 1] < 0) || (v < 0 && inCh[i - 1] >= 0))) zcr++;
    }
    const rms = Math.sqrt(sumSq / len);
    const crest = peak / (rms + 1e-5);
    const { noise, keys, gate } = this.filters;
    const isClick = keys && rms >= 0.005 && (crest > 4.2 || (crest > 3.0 && zcr >= 12));

    if (isClick) {
      this.recentClickCooldown = 24; // ~64ms inhibit window
    } else if (this.recentClickCooldown > 0) {
      this.recentClickCooldown--;
    }

    if (this.recentClickCooldown === 0) {
      if (vad >= 0.45) {
        this.consecutiveSpeech++;
      } else {
        this.consecutiveSpeech = 0;
      }
      if ((vad >= 0.75 && this.consecutiveSpeech >= 2) || this.consecutiveSpeech >= 5) {
        this.targetGain = 1.0;
        this.holdBlocksRemaining = this.holdBlocksTotal;
      }
    } else {
      this.consecutiveSpeech = 0;
    }

    if (this.consecutiveSpeech === 0 && vad < 0.45) {
      if (this.holdBlocksRemaining > 0) {
        this.holdBlocksRemaining--;
      } else {
        this.targetGain = 0.005;
      }
    }

    // Without the gate the mic stays open and only a click is ducked.
    const target = gate
      ? this.targetGain
      : this.recentClickCooldown > 0 && vad < 0.45
        ? 0.05
        : 1;
    let gain = this.currentGain;
    const alpha = target > gain ? 0.25 : 0.04;
    for (let i = 0; i < len; i++) {
      gain += (target - gain) * (alpha / len * 4);
      outCh[i] = (noise ? s[h + i] : inCh[i]) * gain;
    }
    this.currentGain = gain;

    if (this.ts !== 0) {
      this.stat[this.statPtr] = now - this.ts;
      this.stat[this.statPtr + this.statSize] = Date.now() - this.ts;
      this.statPtr = (this.statPtr + 1) % this.statSize;
    }
    this.ts = now;

    return true;
  }
}
registerProcessor("rnnoise", RNNoiseProcessor);
