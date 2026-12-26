import assert from "node:assert/strict";
import { test } from "node:test";
import { READABLE, redWheels } from "../app/ocr/reader.js";
import { load, reader } from "./pictures.js";

// White digits on black. The last wheel is between two digits, so it must be read as
// the lower one or be doubted.
for (const [name, first, last] of [["gas_dark", "0024827", 3], ["gas_turning_1", "0025213", 7], ["gas_turning_2", "0025498", 8]])
  test(`reads ${name} with its turning wheel`, () => {
    const result = reader.readMeter(
      load(new URL(`photos/${name}.jpg`, import.meta.url).pathname, 520, 200, "transpose=2,crop=520:200:40:230"), 8);
    const { digits, confidence } = result;
    assert.equal(redWheels(result), 3); // a red frame here
    assert.equal(digits.slice(0, 7).join(""), first);
    assert.ok(digits[7] === last || confidence[7] < READABLE);
  });
