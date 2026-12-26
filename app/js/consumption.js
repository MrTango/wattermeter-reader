// Everything about readings and what was used between them. Readings are
// { id, meterId, at, value, start }, with at in milliseconds and value in m³.
// start marks the first reading of a new meter, so nothing was used before it.

const DAY = 86400000;
const round = (value) => Math.round(value * 1e6) / 1e6; // m³ to a millilitre, without 0.1 + 0.2

export const sorted = (readings) => [...readings].sort((a, b) => a.at - b.at);

/** Calendar days between two times, whatever the hour or daylight saving. */
export function days(from, to) {
  const day = (at) => {
    const d = new Date(at);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  };
  return Math.round((day(to) - day(from)) / DAY);
}

/** What was used from one reading to a later one. */
export function used(readings, from, to) {
  const row = sorted(readings), first = row.findIndex((r) => r.id === from.id);
  const last = row.findIndex((r) => r.id === to.id);
  let sum = 0;
  for (let i = first + 1; i <= last; i++) if (!row[i].start) sum += row[i].value - row[i - 1].value;
  return round(sum);
}

export function monthBefore(at, months = 1) {
  const d = new Date(at), day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() - months);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d.getTime();
}

/** The earlier reading that is closest to one month before. */
export function compareWith(readings, latest) {
  const target = monthBefore(latest.at);
  return sorted(readings).filter((r) => r.at < latest.at)
    .reduce((best, r) => (!best || Math.abs(r.at - target) <= Math.abs(best.at - target) ? r : best), null);
}

/**
 * What was used in every calendar month. Readings are rarely taken at midnight on
 * the 1st, so what was used between two readings is spread evenly over that time.
 * complete tells if the readings cover the whole month.
 */
export function monthly(readings) {
  const row = sorted(readings), months = new Map();
  for (let i = 1; i < row.length; i++) {
    const a = row[i - 1], b = row[i];
    if (b.start || b.at <= a.at) continue;
    for (let at = a.at; at < b.at;) {
      const d = new Date(at), year = d.getFullYear(), month = d.getMonth();
      const begin = new Date(year, month, 1).getTime(), end = new Date(year, month + 1, 1).getTime();
      const until = Math.min(end, b.at), key = year * 12 + month;
      const entry = months.get(key) ?? { year, month, used: 0, time: 0, length: end - begin };
      entry.used += ((b.value - a.value) * (until - at)) / (b.at - a.at);
      entry.time += until - at;
      months.set(key, entry);
      at = until;
    }
  }
  return [...months.entries()].sort((a, b) => a[0] - b[0]).map(([, { year, month, used, time, length }]) =>
    ({ year, month, used: round(used), complete: time >= length - DAY }));
}

/**
 * Add up the months of several meters: [{ kind, months }] with months from monthly().
 * Returns every month from the first to the last, with what was used of each kind.
 */
export function together(parts) {
  const sums = new Map();
  for (const { kind, months } of parts)
    for (const { year, month, used, complete } of months) {
      const key = year * 12 + month, sum = sums.get(key) ?? { used: 0, kinds: {}, complete: true };
      sum.used = round(sum.used + used);
      sum.kinds[kind] = round((sum.kinds[kind] ?? 0) + used);
      sum.complete &&= complete;
      sums.set(key, sum);
    }
  if (!sums.size) return [];
  const first = Math.min(...sums.keys()), last = Math.max(...sums.keys());
  return Array.from({ length: last - first + 1 }, (_, i) => ({ year: Math.floor((first + i) / 12), month: (first + i) % 12,
    ...(sums.get(first + i) ?? { used: 0, kinds: {}, complete: false }) }));
}

/** Compare a new reading with its neighbours in time. */
export function check(readings, { at, value }) {
  const row = sorted(readings);
  const previous = row.filter((r) => r.at <= at).at(-1) ?? null;
  const next = row.find((r) => r.at > at) ?? null;
  const result = { previous, next, lower: false, higher: false, unusual: false, used: null };
  if (next && !next.start && value > next.value) result.higher = true;
  if (!previous) return result;
  result.used = round(value - previous.value);
  result.lower = value < previous.value;
  const first = row.findLast((r) => r.start && r.at <= at) ?? row[0];
  const before = used(row, first, previous), time = previous.at - first.at;
  if (before > 0 && time >= 7 * DAY) {
    const usual = (before / time) * Math.max(at - previous.at, DAY);
    result.unusual = result.used > usual * 5 && result.used > 1;
  }
  return result;
}
