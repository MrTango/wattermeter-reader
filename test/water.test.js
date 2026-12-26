import assert from "node:assert/strict";
import { test } from "node:test";
import { READABLE } from "../app/ocr/reader.js";
import { load, reader } from "./pictures.js";

const read = (name, w, h, filter, digits = 8, after = null) =>
  reader.readMeter(load(new URL(`photos/${name}.jpg`, import.meta.url).pathname, w, h, filter), digits, after);

test("reads a water meter that is framed well", () => {
  const result = read("water_two_ways", 640, 240, "crop=640:240:110:80"), { digits, found, confidence } = result;
  assert.equal(result.red, 3);
  assert.equal(digits.join(""), "00941690");
  assert.ok(found && confidence.every((c) => c >= READABLE));
});

test("reads a photo that is held at an angle", () => {
  const { digits, found } = read("water_upright", 640, 240, "rotate=6*PI/180,crop=640:240:110:80");
  assert.equal(digits.slice(0, 7).join(""), "0095562");
  assert.ok(found);
});

// The digits are only 13 pixels wide, so small differences between decoders matter.
// A wrong digit can happen there, but never without being highlighted.
for (const [x, y] of [[60, 180], [68, 171]])
  test(`reads or doubts every digit of a small and distorted photo at ${x}, ${y}`, () => {
    const { digits, found, confidence } = read("water_sideways", 460, 240, `transpose=2,crop=460:240:${x}:${y}`);
    [..."00909772"].forEach((digit, i) =>
      assert.ok(digits[i] === +digit || !found || confidence[i] < READABLE, `${digits.join("")} at ${i + 1}`));
  });

test("does not move a row that fits to match a wrong comma", () => {
  const { digits, fits, red } = read("water_sideways", 460, 240, "transpose=2,crop=460:240:60:180", 8, 2);
  assert.ok(fits);
  assert.equal(red, 3);
  assert.equal(digits[7], 2);
});

test("is not certain with the wrong number of digits, or without a meter", () => {
  for (const count of [7, 9]) assert.ok(!read("water_upright", 640, 240, "crop=640:240:110:80", count)?.found);
  assert.ok(!read("water_upright", 640, 240, "crop=640:240:110:350")?.found);
});
