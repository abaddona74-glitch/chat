/**
 * DeepFilterNet3, the "strong" noise model: github.com/lofcz/DeepFilterNet (MIT or Apache-2.0).
 * What follows joins its WebAssembly with an AudioWorklet, which has no TextDecoder or crypto.
 */
export class DeepFilter {
  private wasm: any;
  private state: number;
  private size: number;

  /** Takes most of a second. */
  constructor(module: WebAssembly.Module) {
    const floats = () => new Float32Array(this.wasm.memory.buffer);
    const bytes = () => new Uint8Array(this.wasm.memory.buffer);
    const imports = {
      __wbg___wbindgen_throw_6b64449b9b9ed33c: (at: number, length: number) => {
        throw new Error(String.fromCharCode(...bytes().subarray(at, at + length)));
      },
      // Only seeds a hash table.
      __wbg_getRandomValues_cc7f052a444bb2ce: (at: number, length: number) => {
        const target = bytes();
        for (let i = 0; i < length; i++) target[at + i] = Math.random() * 256;
      },
      __wbg_new_from_slice_b6858b485924da4e: (at: number, length: number) =>
        floats().slice(at / 4, at / 4 + length),
      __wbindgen_init_externref_table: () => {
        const table = this.wasm.__wbindgen_externrefs;
        const offset = table.grow(4);
        table.set(0, undefined);
        table.set(offset, undefined);
        table.set(offset + 1, null);
        table.set(offset + 2, true);
        table.set(offset + 3, false);
      },
    };
    this.wasm = new WebAssembly.Instance(module, { "./df_bg.js": imports }).exports;
    this.wasm.__wbindgen_start();
    this.state = this.wasm.df_create_default(100) >>> 0;
    this.size = this.wasm.df_get_frame_length(this.state) >>> 0;
  }

  process(frame: Float32Array): Float32Array {
    // The model frees this memory itself.
    const at = this.wasm.__wbindgen_malloc_command_export(this.size * 4, 4) >>> 0;
    new Float32Array(this.wasm.memory.buffer).set(frame, at / 4);
    return this.wasm.df_process_frame(this.state, at, this.size);
  }
}
