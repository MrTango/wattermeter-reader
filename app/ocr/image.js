// Pictures are { w, h, d } with d = height x width x RGB, from 0 to 255.

/** @param {ImageData} data */
export function fromRGBA({ width: w, height: h, data }) {
  const d = new Float32Array(w * h * 3);
  for (let i = 0, j = 0; i < data.length; i += 4) {
    d[j++] = data[i];
    d[j++] = data[i + 1];
    d[j++] = data[i + 2];
  }
  return { w, h, d };
}

// For every new pixel, the first old pixel and the shares of it and the next ones.
// When it shrinks, all old pixels count, as in the training (Pillow's BILINEAR).
function shares(from, to) {
  const scale = from / to, reach = Math.max(scale, 1);
  return Array.from({ length: to }, (_, i) => {
    const middle = (i + 0.5) * scale;
    const start = Math.max(Math.trunc(middle - reach + 0.5), 0);
    const end = Math.min(Math.trunc(middle + reach + 0.5), from);
    const part = [];
    for (let x = start; x < end; x++)
      part.push(Math.max(1 - Math.abs((x + 0.5 - middle) / reach), 0));
    const sum = part.reduce((a, b) => a + b, 0);
    return { start, part: part.map((v) => v / sum) };
  });
}

/** Resize the box x0, y0, x1, y1 of values with c channels to width x height. */
export function resize(d, w, c, [x0, y0, x1, y1], width, height) {
  const across = shares(x1 - x0, width), down = shares(y1 - y0, height);
  const rows = y1 - y0, half = new Float32Array(rows * width * c);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < width; x++) {
      const { start, part } = across[x];
      for (let k = 0; k < c; k++) {
        let sum = 0, at = ((y + y0) * w + x0 + start) * c + k;
        for (let i = 0; i < part.length; i++, at += c) sum += d[at] * part[i];
        half[(y * width + x) * c + k] = sum;
      }
    }
  const out = new Float32Array(height * width * c), line = width * c;
  for (let y = 0; y < height; y++) {
    const { start, part } = down[y];
    for (let i = 0; i < part.length; i++) {
      const from = (start + i) * line, share = part[i];
      for (let x = 0; x < line; x++) out[y * line + x] += half[from + x] * share;
    }
  }
  return out;
}

/** Return the 3x3 matrix that maps the 4 points dst to the points src. */
export function homography(dst, src) {
  const m = [];
  dst.forEach(([x, y], i) => {
    const [u, v] = src[i];
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  for (let i = 0; i < 8; i++) {
    let best = i;
    for (let r = i + 1; r < 8; r++) if (Math.abs(m[r][i]) > Math.abs(m[best][i])) best = r;
    [m[i], m[best]] = [m[best], m[i]];
    if (Math.abs(m[i][i]) < 1e-12) throw new Error("Invalid corners");
    for (let r = 0; r < 8; r++) {
      if (r === i) continue;
      const f = m[r][i] / m[i][i];
      for (let k = i; k < 9; k++) m[r][k] -= f * m[i][k];
    }
  }
  return [...m.map((row, i) => row[8] / row[i]), 1];
}

export function transform(m, points) {
  return points.map(([x, y]) => {
    const z = m[6] * x + m[7] * y + m[8];
    return [(m[0] * x + m[1] * y + m[2]) / z, (m[3] * x + m[4] * y + m[5]) / z];
  });
}

/** Return a w x h picture whose pixels come from the places that m maps them to. */
export function warp(picture, m, w, h) {
  const { w: pw, h: ph, d } = picture, out = new Float32Array(w * h * 3);
  for (let y = 0, at = 0; y < h; y++)
    for (let x = 0; x < w; x++, at += 3) {
      const px = x + 0.5, py = y + 0.5, z = m[6] * px + m[7] * py + m[8];
      const u = (m[0] * px + m[1] * py + m[2]) / z, v = (m[3] * px + m[4] * py + m[5]) / z;
      if (!(u >= 0 && v >= 0 && u < pw && v < ph)) continue; // stays black
      const left = Math.floor(u - 0.5), top = Math.floor(v - 0.5);
      const fx = u - 0.5 - left, fy = v - 0.5 - top;
      const x0 = Math.max(left, 0), x1 = Math.min(left + 1, pw - 1);
      const y0 = Math.max(top, 0) * pw, y1 = Math.min(top + 1, ph - 1) * pw;
      for (let k = 0; k < 3; k++) {
        const a = d[(y0 + x0) * 3 + k], b = d[(y0 + x1) * 3 + k];
        const e = d[(y1 + x0) * 3 + k], f = d[(y1 + x1) * 3 + k];
        const upper = a + (b - a) * fx, lower = e + (f - e) * fx;
        out[at + k] = upper + (lower - upper) * fy;
      }
    }
  return { w, h, d: out };
}
