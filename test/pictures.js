// Decode a photo with ffmpeg, as Node has no canvas.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { Net } from "../app/ocr/net.js";
import { Reader } from "../app/ocr/reader.js";

const app = new URL("../app/ocr/", import.meta.url);
export const net = await Net.create(
  readFileSync(new URL("net.wasm", app)), new Uint8Array(readFileSync(new URL("model.bin", app))).buffer);
export const reader = new Reader(net);

export function load(path, w, h, filter = "null") {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", path, "-vf", filter, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
    { maxBuffer: 1e9 });
  if (raw.length !== w * h * 3) throw new Error(`Unexpected size of ${path}`);
  return { w, h, d: Float32Array.from(raw) };
}
