import { GtcrnProcessor, loadGtcrnModule } from "@sapphi-red/gtcrn-wasm";
import { FRAME, MicCleaner, type CleanerFilters } from "../lib/micCleaner";

// The types of an AudioWorkletGlobalScope aren't part of the DOM library.
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, processor: unknown): void;

class MicCleanerProcessor extends AudioWorkletProcessor {
  private cleaner: MicCleaner | null = null;
  private filters: CleanerFilters | null = null;
  private model: GtcrnProcessor | null = null;
  private input = new Float32Array(FRAME);
  private output = new Float32Array(FRAME);
  private at = 0;
  private stopped = false;

  constructor(options: { processorOptions: { model: ArrayBuffer } }) {
    super();
    this.port.onmessage = ({ data }: MessageEvent<CleanerFilters | "stop">) => {
      if (data === "stop") {
        this.stopped = true;
        this.model?.destroy();
        this.model = null;
        this.cleaner = null;
        return;
      }
      this.filters = data;
      if (this.cleaner) this.cleaner.filters = data;
    };
    loadGtcrnModule({
      wasmBinary: options.processorOptions.model,
      // Without it the loader looks for the file with URL, which doesn't exist here.
      locateFile: (path) => path,
    }).then(
      (module) => {
        if (this.stopped) return;
        const model = new GtcrnProcessor(module, { sampleRate: 48000 });
        this.model = model;
        this.cleaner = new MicCleaner((frame) => model.process(frame));
        if (this.filters) this.cleaner.filters = this.filters;
        this.port.postMessage("ready");
      },
      (error) => this.port.postMessage(String(error)),
    );
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]) {
    if (this.stopped) return false;
    const output = outputs[0]?.[0];
    if (!output || !this.cleaner) return true;
    const input = inputs[0]?.[0];
    // FRAME is a whole number of blocks.
    output.set(this.output.subarray(this.at, this.at + output.length));
    if (input) this.input.set(input, this.at);
    else this.input.fill(0, this.at, this.at + output.length);
    this.at += output.length;
    if (this.at === FRAME) {
      this.at = 0;
      this.cleaner.process(this.input, this.output);
    }
    return true;
  }
}

registerProcessor("mic-cleaner", MicCleanerProcessor);
