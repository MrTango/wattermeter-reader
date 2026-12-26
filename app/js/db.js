// Meters, readings and settings, stored on this device in IndexedDB.

import { placed } from "./meters.js";

const request = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

let opened;
const open = () => (opened ??= new Promise((resolve, reject) => {
  const r = indexedDB.open("water-meter", 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore("meters", { keyPath: "id" });
    r.result.createObjectStore("readings", { keyPath: "id" }).createIndex("meterId", "meterId");
  };
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
}));

async function write(stores, change) {
  const t = (await open()).transaction(stores, "readwrite");
  const done = new Promise((resolve, reject) => {
    t.oncomplete = resolve;
    t.onerror = t.onabort = () => reject(t.error);
  });
  change(t);
  return done;
}

const store = async (name) => (await open()).transaction(name).objectStore(name);

export const meters = async () =>
  (await request((await store("meters")).getAll())).sort((a, b) => a.created - b.created).map(placed);
export async function meter(id) {
  const found = await request((await store("meters")).get(id));
  return found && placed(found);
}
export const readings = async (meterId) => request((await store("readings")).index("meterId").getAll(meterId));
export const reading = async (id) => request((await store("readings")).get(id));
export const allReadings = async () => request((await store("readings")).getAll());
export const saveMeter = (value) => write(["meters"], (t) => t.objectStore("meters").put(value));
export const saveReading = (value) => write(["readings"], (t) => t.objectStore("readings").put(value));
export const deleteReading = (id) => write(["readings"], (t) => t.objectStore("readings").delete(id));

/** Remove old readings, and the photos of others. The latest reading of a meter always stays, to go on from there. */
export const forget = (photosBefore, readingsBefore) => write(["readings"], (t) => {
  const store = t.objectStore("readings");
  store.getAll().onsuccess = ({ target: { result: all } }) => {
    const latest = new Map();
    for (const r of all) if (!(latest.get(r.meterId)?.at > r.at)) latest.set(r.meterId, r);
    for (const r of all) {
      if (r.at < readingsBefore && latest.get(r.meterId) !== r) store.delete(r.id);
      else if (r.photo && r.at < photosBefore) store.put({ ...r, photo: null });
    }
  };
});

export async function deleteMeter(id) {
  const own = await readings(id);
  return write(["meters", "readings"], (t) => {
    t.objectStore("meters").delete(id);
    for (const r of own) t.objectStore("readings").delete(r.id);
  });
}

const toDataUrl = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

function toBlob(url) {
  const [, type, data] = /^data:(image\/[a-z]+);base64,(.*)$/.exec(url);
  return new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type });
}

export async function backup() {
  const list = await Promise.all((await allReadings()).map(async (r) =>
    ({ ...r, photo: r.photo ? await toDataUrl(r.photo) : null })));
  return JSON.stringify({ format: "water-meter-backup", version: 1, meters: await meters(), readings: list });
}

/** Add everything from a backup. Entries that exist are replaced, others stay. */
export async function restore(text) {
  const data = JSON.parse(text);
  if (data?.format !== "water-meter-backup" || data.version !== 1) throw new Error("Not a backup");
  const list = data.meters.map(({ id, name, area, kind, number, digits, decimals, red, created }) => {
    if (typeof id !== "string" || !(digits >= 3 && digits <= 8) || !(decimals >= 0 && decimals <= 4))
      throw new Error("Not a backup");
    const place = placed({ name, area, kind });
    return { id, area: String(place.area), kind: ["cold", "warm"].includes(place.kind) ? place.kind : "", number: String(number ?? ""), digits, decimals,
      red: typeof red === "boolean" ? red : undefined, created: Number(created) };
  });
  const values = data.readings.map(({ id, meterId, at, value, start, photo }) => {
    if (typeof id !== "string" || !Number.isFinite(at) || !Number.isFinite(value)) throw new Error("Not a backup");
    return { id, meterId: String(meterId), at, value, start: !!start, photo: photo ? toBlob(photo) : null };
  });
  await write(["meters", "readings"], (t) => {
    for (const m of list) t.objectStore("meters").put(m);
    for (const r of values) t.objectStore("readings").put(r);
  });
  return values.length;
}
