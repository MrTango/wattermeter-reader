// Asks the worker to read a photo.

let worker, count = 0;
const waiting = new Map();

function start() {
  worker = new Worker(new URL("../ocr/worker.js", import.meta.url), { type: "module" });
  worker.onmessage = ({ data: { id, result, error } }) => {
    const { resolve, reject } = waiting.get(id);
    waiting.delete(id);
    if (error) {
      reject(new Error(error));
      worker?.terminate(); // a new one can load what was missing
      worker = null;
    } else resolve(result);
  };
  worker.onerror = () => {
    for (const { reject } of waiting.values()) reject(new Error("The worker stopped"));
    waiting.clear();
    worker = null;
  };
}

/** Load the network ahead of time. */
export const prepare = () => worker ?? start();

/** @param {ImageData} picture @param {number} digits */
export function readPhoto(picture, digits) {
  prepare();
  return new Promise((resolve, reject) => {
    waiting.set(++count, { resolve, reject });
    worker.postMessage({ id: count, picture, digits });
  });
}
