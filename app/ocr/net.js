// The digit network. It tells for a 20x32 picture which digit it shows, or, for a
// larger picture, for a window every 8 pixels.

export const WIDTH = 20, HEIGHT = 32; // of the pictures the network was trained with
export const STEP = 8; // pixels between two windows of a scan
export const CLASSES = 11; // 0 to 9, and "not a digit"
export const NOT_A_DIGIT = 10;

const LAYERS = [[3, 32], [32, 32], [32, 64], [64, 64], [64, 128], [128, 128]];
const OUT = 16; // CLASSES, filled up to a full group of 16 channels
const PAGE = 65536;

export class Net {
  /** @param {BufferSource} wasm @param {ArrayBuffer} model */
  static async create(wasm, model) {
    const pages = Math.ceil(model.byteLength / PAGE) + 1;
    const memory = new WebAssembly.Memory({ initial: pages + 64 });
    const { instance } = await WebAssembly.instantiate(wasm, { env: { memory } });
    return new Net(memory, instance.exports, model);
  }

  constructor(memory, code, model) {
    this.memory = memory;
    this.code = code;
    // The code has no data of its own, so only its small stack must stay free
    let at = PAGE * 2;
    this._grow(at + model.byteLength);
    new Uint8Array(memory.buffer, at, model.byteLength).set(new Uint8Array(model));
    const place = (inputs, outputs) => {
      const weights = at, bias = at + inputs * outputs * 4;
      at = bias + outputs * 4;
      return { weights, bias };
    };
    this.layers = LAYERS.map(([ic, oc]) => ({ ic, oc, ...place(9 * ic, oc) }));
    this.last = place(8 * 128, OUT);
    this.free = Math.ceil(at / 16) * 16;
  }

  _grow(bytes) {
    const missing = bytes - this.memory.buffer.byteLength;
    if (missing > 0) this.memory.grow(Math.ceil(missing / PAGE));
  }

  /**
   * Return the probabilities [rows][columns][CLASSES] of all windows.
   * @param {Float32Array} picture height x width x RGB, from 0 to 1
   */
  windows(picture, width, height) {
    // Two halves that take turns as input and output
    const half = (height + 2) * (width + 2) * 32 * 4 + 64;
    const a = this.free, b = a + half, c = b + half;
    this._grow(c + half);
    new Float32Array(this.memory.buffer, a, picture.length).set(picture);
    const { conv, pad, pool } = this.code;
    let from = a, h = height, w = width;
    this.layers.forEach(({ ic, oc, weights, bias }, i) => {
      pad(from, h, w, ic, b);
      conv(b, w + 2, ic, h, w, 3, 3, weights, bias, oc, c, 1);
      from = c;
      if (i % 2) {
        pool(c, h, w, oc, a);
        from = a;
        h >>= 1;
        w >>= 1;
      }
    });
    const rows = h - 3, columns = w - 1;
    conv(from, w, 128, rows, columns, 4, 2, this.last.weights, this.last.bias, OUT, b, 0);
    const scores = new Float32Array(this.memory.buffer, b, rows * columns * OUT);
    const shares = new Float32Array(rows * columns * CLASSES);
    for (let i = 0; i < rows * columns; i++) {
      let top = -Infinity, sum = 0;
      for (let k = 0; k < CLASSES; k++) top = Math.max(top, scores[i * OUT + k]);
      for (let k = 0; k < CLASSES; k++)
        sum += shares[i * CLASSES + k] = Math.exp(scores[i * OUT + k] - top);
      for (let k = 0; k < CLASSES; k++) shares[i * CLASSES + k] /= sum;
    }
    return { rows, columns, shares };
  }
}
