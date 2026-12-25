// Reads photos away from the page, so that the page stays responsive.
import { fromRGBA } from "./image.js";
import { Net } from "./net.js";
import { Reader } from "./reader.js";

const bytes = async (name) => {
  const response = await fetch(new URL(name, import.meta.url));
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.arrayBuffer();
};
const ready = Promise.all([bytes("net.wasm"), bytes("model.bin")])
  .then(async ([wasm, model]) => new Reader(await Net.create(wasm, model)));
ready.catch(() => {}); // told with the first photo

// Cut every wheel out of the straightened row, to show it next to its digit
function tile({ view, row }, [x, y, w, h]) {
  const wide = Math.round(Math.min(row.pitch, w * 1.4)), tall = Math.round(h * 1.3);
  const left = Math.round(x + w / 2 - wide / 2), top = Math.round(y + h / 2 - tall / 2);
  const data = new Uint8ClampedArray(wide * tall * 4);
  for (let r = 0, at = 0; r < tall; r++)
    for (let c = 0; c < wide; c++) {
      const from = ((top + r) * view.w + left + c) * 3;
      for (let k = 0; k < 3; k++) data[at++] = view.d[from + k];
      data[at++] = 255;
    }
  return new ImageData(data, wide, tall);
}

onmessage = async ({ data: { id, picture, digits } }) => {
  try {
    const result = (await ready).readMeter(fromRGBA(picture), digits);
    postMessage({ id, result: result && {
      digits: result.digits, confidence: result.confidence, found: result.found,
      tiles: result.row.boxes.map((box) => tile(result, box)),
    } });
  } catch (error) {
    postMessage({ id, error: String(error) });
  }
};
