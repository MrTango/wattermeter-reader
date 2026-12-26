import assert from "node:assert/strict";
import { test } from "node:test";
import { findBlock, isolate } from "../app/ocr/block.js";
import { load } from "./pictures.js";

const LIGHT = [200, 200, 190], BLACK = [25, 25, 25], RED = [190, 35, 35], WHITE = [230, 230, 230], BLUE = [30, 120, 200];

/** A light meter with 5 black and 3 red wheels, blue print above and an "m" close behind. */
function draw() {
  const w = 900, h = 300, d = new Float32Array(w * h * 3);
  const fill = (x0, y0, x1, y1, color) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d.set(color, (y * w + x) * 3);
  };
  fill(0, 0, w, h, LIGHT);
  fill(200, 60, 500, 95, BLUE);
  for (let i = 0; i < 8; i++) {
    fill(100 + i * 70, 100, 170 + i * 70, 200, i < 5 ? BLACK : RED);
    fill(120 + i * 70, 120, 150 + i * 70, 180, WHITE);
    fill(130 + i * 70, 130, 140 + i * 70, 170, i < 5 ? BLACK : RED);
  }
  for (const x of [668, 690, 712]) fill(x, 150, x + 8, 190, BLACK);
  fill(668, 150, 720, 158, BLACK);
  return { w, h, d };
}

test("finds the dark and red wheels in their light frame, and leaves out the print around them", () => {
  const picture = draw(), block = findBlock(picture);
  [[100, 100], [660, 100], [660, 200], [100, 200]].forEach(([x, y], i) => {
    assert.ok(Math.abs(block.corners[i][0] - x) < 6 && Math.abs(block.corners[i][1] - y) < 6, String(block.corners[i]));
  });
  const { picture: { w, d }, x, y } = isolate(picture, block);
  const color = (px, py) => [...d.subarray(((py - y) * w + px - x) * 3, ((py - y) * w + px - x) * 3 + 3)];
  assert.deepEqual(color(105, 105), BLACK);
  assert.deepEqual(color(600, 105), RED);
  assert.deepEqual(color(694, 170), LIGHT);
  assert.deepEqual(color(300, 80), LIGHT);
});

test("finds no block on a meter with light wheels", () => {
  const path = new URL("photos/water_two_ways.jpg", import.meta.url).pathname;
  assert.equal(findBlock(load(path, 640, 240, "crop=640:240:110:80")), null);
});
