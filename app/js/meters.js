// Where a meter is, and if it counts cold or warm water: { area, kind }, with kind
// "cold", "warm" or "" when nobody told yet.

// Older meters only have a name, like "Kitchen, cold water" or "Bad warm"
const WATER = /[\s,;:/()–-]*(?:\b(?:apă|apa)\s+)?(?<![\p{L}\p{N}])(?:(cold|kalt|kaltwasser|kaltes|rece)|(warm|hot|warmwasser|warmes|heiß|caldă|calda))(?:[\s-]*(?:water|wasser))?\)?\s*$/iu;

/** Return a meter with its area and kind, taken from its name when it is older. */
export function placed(meter) {
  if (meter.area !== undefined) return meter;
  const name = String(meter.name ?? ""), found = WATER.exec(name);
  const area = found ? name.slice(0, found.index).trim() : name;
  return { ...meter, area: area || name, kind: found ? (found[1] ? "cold" : "warm") : "" };
}

const same = (area) => area.trim().toLocaleLowerCase();
const KINDS = ["cold", "warm", ""];

/** Return [{ area, list }] with cold before warm. Each entry has a meter, found with meterOf. */
export function byArea(entries, meterOf = (entry) => entry) {
  const groups = new Map();
  for (const entry of entries) {
    const { area } = meterOf(entry), key = same(area);
    if (!groups.has(key)) groups.set(key, { area, list: [] });
    groups.get(key).list.push(entry);
  }
  const order = (entry) => KINDS.indexOf(meterOf(entry).kind);
  return [...groups.values()].map(({ area, list }) => ({ area, list: list.sort((a, b) => order(a) - order(b)) }));
}

/** The kind that a new meter in this area most likely has. */
export function likelyKind(meters, area) {
  const kinds = meters.filter((meter) => same(meter.area) === same(area)).map((meter) => meter.kind);
  return kinds.includes("cold") && !kinds.includes("warm") ? "warm" : "cold";
}
