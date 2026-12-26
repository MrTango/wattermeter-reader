import test from "node:test";
import assert from "node:assert/strict";
import { reader } from "./pictures.js";

const W = 40, H = 64, PAD = 40;

/** Draw a white 1 with a flag low on a black wheel, this far right of the middle. */
function drawOne(aside) {
  const w = W + 2 * PAD, h = H + 2 * PAD, d = new Float32Array(w * h * 3).fill(25);
  const right = w / 2 + aside * W + 7, top = h / 2 - 10, bottom = h / 2 + 26;
  for (let y = Math.floor(top); y < bottom; y++)
    for (let x = 0; x < w; x++) {
      const stem = x >= right - 6 && x < right;
      const flag = x >= right - 18 && x < right && Math.abs(y - top - 2 - (right - 3 - x) * 0.6) < 3.5;
      if (stem || flag) d.fill(150, (y * w + x) * 3, (y * w + x) * 3 + 3);
    }
  return { w, h, d };
}

test("reads a 1 that is printed at the right of its wheel", () => {
  const row = { boxes: [[PAD, PAD, W, H]], pitch: W * 1.1 };
  for (const aside of [0, 0.1, 0.15, 0.2]) {
    const { shares, doubt } = reader._wheel(drawOne(aside), row, 0);
    assert.equal(shares.indexOf(Math.max(...shares)), 1, `${aside} of a wheel aside`);
    assert.ok(shares[1] >= 0.85 && !doubt);
  }
});
