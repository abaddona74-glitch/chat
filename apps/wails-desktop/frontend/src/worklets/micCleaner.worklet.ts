import { GtcrnProcessor, loadGtcrnModule } from "@sapphi-red/gtcrn-wasm";
import { DeepFilter } from "../lib/deepFilter";
import { DEEP_FILTER, GTCRN, MicCleaner, type CleanerFilters, type NoiseModel } from "../lib/micCleaner";

// The types of an AudioWorkletGlobalScope aren't part of the DOM library.
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: unknown): void;

type Settings = CleanerFilters & { strong: boolean };
type Message = "stop" | { filters: Settings };

/** The strong model may take this share of real time, measured over about two seconds. */
const MAX_LOAD = 0.5;
const LOAD_FRAMES = 200;

/** Set by the running cleaner; there is one in each audio context. */
let onStrongModel: ((module: WebAssembly.Module) => void) | null = null;

/** Cuts the sound into the frames a model wants; they come back one frame later. */
class Line {
  private cleaner: MicCleaner;
  private input: Float32Array;
  private output: Float32Array;
  private at = 0;

  constructor(
    private model: NoiseModel,
    private onFrame?: (ms: number) => void,
  ) {
    this.cleaner = new MicCleaner(model);
    this.input = new Float32Array(model.frame);
    this.output = new Float32Array(model.frame);
  }

  set filters(filters: CleanerFilters) {
    this.cleaner.filters = filters;
  }

  process(input: Float32Array | undefined, output: Float32Array) {
    for (let i = 0; i < output.length; i++) {
      output[i] = this.output[this.at];
      this.input[this.at] = input ? input[i] : 0;
      if (++this.at === this.model.frame) {
        this.at = 0;
        const start = Date.now();
        this.cleaner.process(this.input, this.output);
        this.onFrame?.(Date.now() - start);
      }
    }
  }
}

class MicCleanerProcessor extends AudioWorkletProcessor {
  private normal: Line | null = null;
  private strong: Line | null = null;
  private filters: Settings | null = null;
  private gtcrn: GtcrnProcessor | null = null;
  private stopped = false;
  private spent = 0;
  private frames = 0;

  constructor(options: { processorOptions: { model: ArrayBuffer; strongModel: WebAssembly.Module | null } }) {
    super();
    const { model, strongModel } = options.processorOptions;
    this.port.onmessage = ({ data }: MessageEvent<Message>) => {
      if (data === "stop") {
        this.stopped = true;
        this.gtcrn?.destroy();
        this.gtcrn = this.normal = this.strong = null;
      } else {
        this.filters = data.filters;
        this.applyFilters();
      }
    };
    onStrongModel = (module) => this.addStrong(module);
    loadGtcrnModule({
      wasmBinary: model,
      // Without it the loader looks for the file with URL, which doesn't exist here.
      locateFile: (path) => path,
    }).then(
      (module) => {
        if (this.stopped) return;
        const gtcrn = new GtcrnProcessor(module, { sampleRate: 48000 });
        this.gtcrn = gtcrn;
        this.normal = new Line({ ...GTCRN, process: (frame) => gtcrn.process(frame) });
        if (strongModel) this.addStrong(strongModel);
        this.applyFilters();
        this.port.postMessage("ready");
      },
      (error) => this.port.postMessage(String(error)),
    );
  }

  private addStrong(module: WebAssembly.Module) {
    if (this.strong || this.stopped) return;
    try {
      const model = new DeepFilter(module);
      this.strong = new Line({ ...DEEP_FILTER, process: (frame) => model.process(frame) }, (ms) => this.watch(ms));
      this.applyFilters();
    } catch {
      this.port.postMessage("strong-failed");
    }
  }

  /** A computer that can't keep up would break the voice, so the normal model takes over. */
  private watch(ms: number) {
    this.spent += ms;
    if (++this.frames < LOAD_FRAMES) return;
    const load = this.spent / ((this.frames * DEEP_FILTER.frame) / 48);
    this.spent = this.frames = 0;
    if (load > MAX_LOAD) {
      this.strong = null;
      this.port.postMessage("strong-slow");
    }
  }

  private applyFilters() {
    if (!this.filters) return;
    if (this.normal) this.normal.filters = this.filters;
    if (this.strong) this.strong.filters = this.filters;
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]) {
    if (this.stopped) return false;
    const output = outputs[0]?.[0];
    const line = this.filters?.noise && this.filters.strong && this.strong ? this.strong : this.normal;
    if (output && line) line.process(inputs[0]?.[0], output);
    return true;
  }
}

/**
 * Brings the strong model to a cleaner that already runs: a compiled module can't be sent
 * through a port to a worklet, only given to a new node.
 */
class StrongModelCarrier extends AudioWorkletProcessor {
  constructor(options: { processorOptions: { strongModel: WebAssembly.Module } }) {
    super();
    onStrongModel?.(options.processorOptions.strongModel);
  }

  process() {
    return false;
  }
}

registerProcessor("mic-cleaner", MicCleanerProcessor);
registerProcessor("strong-model-carrier", StrongModelCarrier);
