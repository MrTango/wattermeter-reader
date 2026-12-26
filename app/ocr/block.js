// Find the block of number wheels: dark and red wheels side by side in a light frame.
// What is printed around it, like the m³ behind it, must not be read.

const ACROSS = 240; // pixels are enough to find it

/** How light a pixel is, where red counts as dark, and the blue print on a meter as light. */
export const light = (d, at) => Math.max(d[at + 1], d[at + 2]);

/** The value that best parts the dark from the light ones (Otsu). */
function between(values) {
  const count = new Float64Array(256);
  for (const v of values) count[Math.min(Math.max(Math.round(v), 0), 255)]++;
  const total = values.length, sum = count.reduce((a, n, v) => a + n * v, 0);
  let below = 0, part = 0, top = 0, first = 0, last = 0;
  for (let v = 0; v < 255; v++) {
    below += count[v];
    part += count[v] * v;
    if (!below || below === total) continue;
    const apart = part / below - (sum - part) / (total - below), spread = below * (total - below) * apart ** 2;
    if (spread > top) [top, first] = [spread, v];
    if (spread === top) last = v;
  }
  return (first + last + 1) / 2;
}

const middle = (values) => Float32Array.from(values).sort()[values.length >> 1];

/** The connected dark parts, each with its first and last row in every column. */
function darkParts(dark, w, h) {
  const left = Uint8Array.from(dark), parts = [];
  for (let start = 0; start < left.length; start++) {
    if (!left[start]) continue;
    const top = new Map(), bottom = new Map(), open = [start];
    let size = 0;
    left[start] = 0;
    while (open.length) {
      const at = open.pop(), x = at % w, y = (at - x) / w;
      size++;
      top.set(x, Math.min(top.get(x) ?? h, y));
      bottom.set(x, Math.max(bottom.get(x) ?? -1, y + 1));
      for (const [next, inside] of [[at - 1, x > 0], [at + 1, x < w - 1], [at - w, y > 0], [at + w, y < h - 1]])
        if (inside && left[next]) {
          left[next] = 0;
          open.push(next);
        }
    }
    let columns = [...top.keys()].sort((a, b) => a - b);
    const tall = (x) => bottom.get(x) - top.get(x), usual = middle(columns.map(tall));
    // Something thin at an end is a shadow or a letter that touches the block
    while (columns.length && tall(columns[0]) < usual * 0.6) columns.shift();
    while (columns.length && tall(columns.at(-1)) < usual * 0.6) columns.pop();
    if (columns.length && usual >= 5) parts.push({ columns, top, bottom, usual, size });
  }
  return parts.sort((a, b) => a.columns[0] - b.columns[0]);
}

/** Close gaps up to twice the reach wide, like where a digit touches the frame. */
function close(dark, w, h, reach) {
  const spread = (from, wanted) => {
    let now = from;
    for (const [step, count, limit] of [[1, w, (i) => i % w], [w, h, (i) => Math.floor(i / w)]]) {
      const before = now;
      now = before.map((v, i) => {
        if (v === wanted) return v;
        const at = limit(i);
        for (let k = Math.max(-reach, -at); k <= Math.min(reach, count - 1 - at); k++)
          if (before[i + k * step] === wanted) return wanted;
        return v;
      });
    }
    return now;
  };
  return spread(spread(dark, 1), 0);
}

/** A line y = a + b x that most points are close to. Returns its slope and how far they are from it. */
function line(points) {
  let kept = points, a = 0, b = 0;
  for (let i = 0; i < 4; i++) {
    const n = kept.length, mx = kept.reduce((s, [x]) => s + x, 0) / n, my = kept.reduce((s, [, y]) => s + y, 0) / n;
    const xx = kept.reduce((s, [x]) => s + (x - mx) ** 2, 0);
    b = xx ? kept.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0) / xx : 0;
    a = my - b * mx;
    const off = points.map(([x, y]) => Math.abs(y - a - b * x)), limit = Math.max(middle(off) * 2.5, 1);
    kept = points.filter((_, k) => off[k] <= limit);
  }
  return { slope: b, off: middle(points.map(([x, y]) => Math.abs(y - a - b * x))) };
}

/** The upper and lower edge of a block, as functions of x. They are outside of most points. */
function edges(above, below) {
  const upper = line(above), lower = line(below);
  // A digit or a shadow at an edge can bend it, so take the straighter one when they differ
  if (Math.abs(upper.slope - lower.slope) > 0.04) {
    const slope = (upper.off < lower.off ? upper : lower).slope;
    upper.slope = lower.slope = slope;
  }
  const edge = (points, slope, share) => {
    const level = points.map(([x, y]) => y - slope * x).sort((a, b) => a - b)[Math.floor((points.length - 1) * share)];
    return (x) => level + slope * x;
  };
  return [edge(above, upper.slope, 0.15), edge(below, lower.slope, 0.85)];
}

/**
 * Return { corners, limit } of the block, with everything lighter than limit not a wheel,
 * or null when there is none, as on meters with light wheels.
 */
export function findBlock({ w: pw, h: ph, d }) {
  const scale = Math.max(pw / ACROSS, 1), w = Math.floor(pw / scale), h = Math.floor(ph / scale);
  const values = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0, n = 0;
      for (let v = Math.floor(y * scale); v < Math.floor((y + 1) * scale); v++)
        for (let u = Math.floor(x * scale); u < Math.floor((x + 1) * scale); u++, n++) sum += light(d, (v * pw + u) * 3);
      values[y * w + x] = sum / n;
    }
  const limit = between(values);
  const blocks = [];
  for (const part of darkParts(close(Uint8Array.from(values, (v) => (v < limit ? 1 : 0)), w, h, 2), w, h)) {
    // Every wheel can have its own window
    const last = blocks.at(-1), at = part.columns[0], end = last?.columns.at(-1);
    const near = last && at - end < last.usual * 0.7 && part.usual / last.usual > 0.7 && part.usual / last.usual < 1.4
      && Math.abs(part.top.get(at) - last.top.get(end)) < last.usual * 0.3;
    if (!near) blocks.push(part);
    else {
      const columns = part.columns.filter((x) => x > end);
      for (const x of columns) {
        last.top.set(x, part.top.get(x));
        last.bottom.set(x, part.bottom.get(x));
      }
      last.columns.push(...columns);
      last.size += part.size;
    }
  }
  let found = null;
  for (const { columns, top, bottom, usual, size } of blocks) {
    const x0 = columns[0], x1 = columns.at(-1) + 1, wide = x1 - x0;
    if (x0 === 0 || x1 === w || wide < w * 0.3 || wide < usual * 2.5 || wide > usual * 14) continue;
    const [upper, lower] = edges(columns.map((x) => [x + 0.5, top.get(x)]), columns.map((x) => [x + 0.5, bottom.get(x)]));
    const area = ((lower(x0) - upper(x0) + lower(x1) - upper(x1)) / 2) * wide;
    if (Math.min(upper(x0), upper(x1)) < 0.5 || Math.max(lower(x0), lower(x1)) > h - 0.5) continue;
    if (size < area * 0.55 || (found && size < found.size)) continue;
    found = { size, corners: [[x0, upper(x0)], [x1, upper(x1)], [x1, lower(x1)], [x0, lower(x0)]].map((p) => p.map((v) => v * scale)) };
  }
  return found && { corners: found.corners, limit };
}

/** Cut the block out, with its frame in one plain color. Returns the new picture and its place in the old one. */
export function isolate({ w, h, d }, { corners, limit }) {
  const [a, b, c, e] = corners, tall = (e[1] - a[1] + c[1] - b[1]) / 2, room = tall * 1.3, edge = tall * 0.06;
  const x0 = Math.max(Math.floor(a[0] - room), 0), x1 = Math.min(Math.ceil(b[0] + room), w);
  const y0 = Math.max(Math.floor(Math.min(a[1], b[1]) - room), 0), y1 = Math.min(Math.ceil(Math.max(c[1], e[1]) + room), h);
  const inside = (x, y) => {
    const along = (x - a[0]) / (b[0] - a[0]);
    return x > a[0] - edge && x < b[0] + edge && y > a[1] + along * (b[1] - a[1]) - edge && y < e[1] + along * (c[1] - e[1]) + edge;
  };
  const wide = x1 - x0, out = new Float32Array(wide * (y1 - y0) * 3), frame = [[], [], []];
  for (let y = y0; y < y1; y += 3)
    for (let x = x0; x < x1; x += 3) {
      const at = (y * w + x) * 3;
      if (!inside(x, y) && light(d, at) >= limit) frame.forEach((list, k) => list.push(d[at + k]));
    }
  const plain = frame.map((list) => (list.length ? middle(list) : 128));
  for (let y = y0, to = 0; y < y1; y++)
    for (let x = x0; x < x1; x++, to += 3) {
      const at = (y * w + x) * 3, keep = inside(x, y);
      for (let k = 0; k < 3; k++) out[to + k] = keep ? d[at + k] : plain[k];
    }
  return { picture: { w: wide, h: y1 - y0, d: out }, x: x0, y: y0 };
}
