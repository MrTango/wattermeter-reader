// Asks workers to read photos.

function open() {
  const worker = new Worker(new URL("../ocr/worker.js", import.meta.url), { type: "module" });
  const waiting = new Map();
  let count = 0;
  const fail = (error) => {
    for (const { reject } of waiting.values()) reject(error);
    waiting.clear();
  };
  worker.onmessage = ({ data: { id, result, error } }) => {
    const { resolve, reject } = waiting.get(id);
    waiting.delete(id);
    if (error) reject(new Error(error));
    else resolve(result);
  };
  worker.onerror = () => fail(new Error("The worker stopped"));
  return {
    read: (picture, digits, { after = null, strict = false } = {}) => new Promise((resolve, reject) => {
      waiting.set(++count, { resolve, reject });
      worker.postMessage({ id: count, picture, digits, after, strict });
    }),
    close: () => {
      worker.terminate();
      fail(new Error("Stopped"));
    },
  };
}

// A part of a row often looks like a shorter row, but nothing like a longer one, so the
// longest row that is certain is the right one.
const COUNTS = [9, 8, 7, 6, 5, 4];

let ready = null;

/** Load the network ahead of time. */
export const prepare = () => (ready ??= [open(), open()]);

/**
 * Read a meter with a known number of digits, of which the last ones are red if after is
 * given. The result does not fit when the photo shows a longer row.
 */
export async function readPhoto(picture, digits, after) {
  const workers = prepare(), [first, second] = workers;
  const longer = async () => {
    for (const count of COUNTS.filter((n) => n > digits && n <= digits + 2))
      if ((await second.read(picture, count, { strict: true }))?.found) return true;
    return false;
  };
  try {
    const [result, more] = await Promise.all([first.read(picture, digits, { after }), longer()]);
    return result && more ? { ...result, fits: false, found: false } : result;
  } catch (error) {
    for (const worker of workers) worker.close(); // new ones can load what was missing
    if (ready === workers) ready = null;
    throw error;
  }
}

/** Read a meter with an unknown number of digits. */
export async function readNewMeter(picture) {
  const results = new Map(), left = [...COUNTS];
  const answer = () => {
    for (const count of COUNTS) {
      if (!results.has(count)) return null;
      if (results.get(count)?.found) return results.get(count);
    }
    return null;
  };
  // Leave a core for the page
  const size = Math.min(Math.max((navigator.hardwareConcurrency || 2) - 1, 1), 3);
  const workers = Array.from({ length: size }, open);
  try {
    return await new Promise((resolve, reject) => {
      for (const worker of workers) (async () => {
        while (left.length && !answer()) {
          const count = left.shift();
          results.set(count, await worker.read(picture, count, { strict: true }));
        }
        if (answer()) resolve(answer());
        // Nothing is certain. Most meters have 8 digits, so show what that gives
        else if (results.size === COUNTS.length) resolve(await worker.read(picture, 8));
      })().catch(reject);
    });
  } finally {
    for (const worker of workers) worker.close();
  }
}
