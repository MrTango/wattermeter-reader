// Find the row of number wheels in a photo and read it.
//
// This follows the detection of ha-automatic-meter-reader by Ardi Loot (MIT, see
// licences.txt): scan the photo for digits at several sizes, look for the evenly
// spaced row that fits best, then move that row until its digits are clearest.

import { findBlock, isolate, light } from "./block.js";
import { homography, resize, transform, warp } from "./image.js";
import { CLASSES, HEIGHT, NOT_A_DIGIT, STEP, WIDTH } from "./net.js";

// A thin vertical bar or gap often looks like a 1, so it counts less in the search
const PROOF = [1, 0.4, 1, 1, 1, 1, 1, 1, 1, 1, 0];
const SIZES = 4;
const SLOPES = Array.from({ length: 9 }, (_, i) => Math.tan(((i * 3 - 12) * Math.PI) / 180));
const TAPERS = [0, -0.11, 0.11, -0.22, 0.22];
const TINY = 1e-30;
export const READABLE = 0.85; // enough for a digit
const STILL = 0.7; // a wheel that turns is far below it

const range = (count) => Array.from({ length: count }, (_, i) => i);
const linspace = (a, b, count) => range(count).map((i) => a + ((b - a) * i) / (count - 1));
const clamp = (v, low, high) => Math.min(Math.max(v, low), high);
const median = (values) => values.sort((a, b) => a - b)[values.length >> 1];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;

/** Return the largest share of a digit, weighed with proof. */
function best(shares, at, proof) {
  let top = 0;
  for (let k = 0; k < NOT_A_DIGIT; k++) top = Math.max(top, shares[at + k] * proof[k]);
  return top;
}

// The register as an upright 64 pixels high row with some space around
function rowLayout(quad, digits) {
  const wide = Math.max(16, (distance(quad[0], quad[1]) + distance(quad[3], quad[2])) / 2);
  const tall = Math.max(10, (distance(quad[0], quad[3]) + distance(quad[1], quad[2])) / 2);
  const rowH = 64, rowW = Math.max(rowH * 1.5, (rowH * wide) / tall);
  const digitW = (rowH * WIDTH) / HEIGHT, pitch = (rowW - digitW) / Math.max(digits - 1, 1);
  const padX = 2 * Math.max(digitW, pitch), padY = 1.8 * rowH;
  const corners = [[padX, padY], [padX + rowW, padY], [padX + rowW, padY + rowH], [padX, padY + rowH]];
  const boxes = range(digits).map((i) => [padX + i * pitch, padY, digitW, rowH]);
  return {
    w: Math.round(rowW + 2 * padX), h: Math.round(rowH + 2 * padY),
    padX, padY, rowW, rowH, digitW, pitch, corners, boxes,
  };
}

function quadFromEnds(first, last, h0, h1) {
  const dx = last[0] - first[0], dy = last[1] - first[1], span = Math.max(Math.hypot(dx, dy), 1);
  const ux = dx / span, uy = dy / span, vx = -uy, vy = ux;
  const w0 = (h0 * WIDTH) / HEIGHT / 2, w1 = (h1 * WIDTH) / HEIGHT / 2;
  return [
    [first[0] - w0 * ux - (h0 / 2) * vx, first[1] - w0 * uy - (h0 / 2) * vy],
    [last[0] + w1 * ux - (h1 / 2) * vx, last[1] + w1 * uy - (h1 / 2) * vy],
    [last[0] + w1 * ux + (h1 / 2) * vx, last[1] + w1 * uy + (h1 / 2) * vy],
    [first[0] - w0 * ux + (h0 / 2) * vx, first[1] - w0 * uy + (h0 / 2) * vy],
  ];
}

export class Reader {
  /** @param {import("./net.js").Net} net */
  constructor(net) {
    this.net = net;
  }

  /** Return the probabilities of the classes for boxes [x, y, w, h], one after another. */
  read(picture, boxes) {
    const out = new Float32Array(boxes.length * CLASSES), gray = new Float32Array(WIDTH * HEIGHT);
    boxes.forEach(([x, y, w, h], i) => {
      const x0 = clamp(Math.round(x), 0, picture.w - 1), y0 = clamp(Math.round(y), 0, picture.h - 1);
      const x1 = clamp(Math.round(x + w), x0 + 1, picture.w), y1 = clamp(Math.round(y + h), y0 + 1, picture.h);
      const digit = resize(picture.d, picture.w, 3, [x0, y0, x1, y1], WIDTH, HEIGHT);
      for (let p = 0; p < gray.length; p++)
        gray[p] = 0.299 * digit[p * 3] + 0.587 * digit[p * 3 + 1] + 0.114 * digit[p * 3 + 2];
      gray.sort();
      // A reflection can leave a bright spot on a digit, so not the very brightest
      const dark = gray[0], bright = gray[Math.round((gray.length - 1) * 0.9)];
      const full = Math.max(bright - dark, 1);
      for (let p = 0; p < digit.length; p++) digit[p] = clamp((digit[p] - dark) / full, 0, 1);
      out.set(this.net.windows(digit, WIDTH, HEIGHT).shares, i * CLASSES);
    });
    return out;
  }

  /** Return how much every place looks like a digit, for a picture shrunk by scale. */
  _scan(picture, scale) {
    const w = Math.max(Math.floor((picture.w * scale) / STEP) * STEP, HEIGHT);
    const h = Math.max(Math.floor((picture.h * scale) / STEP) * STEP, HEIGHT);
    const x = resize(picture.d, picture.w, 3, [0, 0, picture.w, picture.h], w, h);
    const bw = w / STEP, bh = h / STEP;
    const low = new Float32Array(bw * bh).fill(Infinity), high = new Float32Array(bw * bh).fill(-Infinity);
    for (let py = 0, p = 0; py < h; py++)
      for (let px = 0; px < w; px++, p += 3) {
        const v = 0.299 * x[p] + 0.587 * x[p + 1] + 0.114 * x[p + 2];
        const b = Math.floor(py / STEP) * bw + Math.floor(px / STEP);
        if (v < low[b]) low[b] = v;
        if (v > high[b]) high[b] = v;
      }
    const around = (values, pick) => {
      const out = new Float32Array(bw * bh);
      for (let by = 0; by < bh; by++)
        for (let bx = 0; bx < bw; bx++) {
          let v = values[by * bw + bx];
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++)
              v = pick(v, values[clamp(by + dy, 0, bh - 1) * bw + clamp(bx + dx, 0, bw - 1)]);
          out[by * bw + bx] = v;
        }
      return resize(out, bw, 1, [0, 0, bw, bh], w, h);
    };
    const dark = around(low, Math.min), bright = around(high, Math.max);
    for (let p = 0; p < w * h; p++) {
      const full = Math.max(bright[p] - dark[p], 1);
      for (let k = 0; k < 3; k++) x[p * 3 + k] = clamp((x[p * 3 + k] - dark[p]) / full, 0, 1);
    }
    const { rows, columns, shares } = this.net.windows(x, w, h);
    const proof = new Float32Array(rows * columns);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < columns; c++)
        for (let k = 0; k < NOT_A_DIGIT; k++) {
          let sum = 0;
          for (let y = Math.max(r - 1, 0); y <= Math.min(r + 1, rows - 1); y++)
            sum += shares[(y * columns + c) * CLASSES + k];
          proof[r * columns + c] = Math.max(proof[r * columns + c], (sum / 3) * PROOF[k]);
        }
    return { rows, columns, proof };
  }

  /** Return the most likely rows of wheels, one for every perspective. */
  _candidates(picture, digits, finest) {
    // The maps of all sizes, on the grid of the largest one
    const looks = [];
    let rows = 0, columns = 0;
    for (let size = SIZES - 1; size >= 0; size--) {
      const share = 2 ** ((size - SIZES + 1) / 2), map = this._scan(picture, finest * share);
      if (!looks[SIZES - 1]) ({ rows, columns } = map);
      const place = (count, limit, half) =>
        range(count).map((i) => clamp(Math.round(((i * STEP + half) * share - half) / STEP), 0, limit - 1));
      const ys = place(rows, map.rows, HEIGHT / 2), xs = place(columns, map.columns, WIDTH / 2);
      looks[size] = Float32Array.from({ length: rows * columns },
        (_, i) => map.proof[ys[Math.floor(i / columns)] * map.columns + xs[i % columns]]);
    }
    const nearby = looks.map((look) => look.map((_, i) => {
      const y = Math.floor(i / columns), x = i % columns;
      let top = 0;
      for (let r = Math.max(y - 2, 0); r <= Math.min(y + 2, rows - 1); r++)
        for (let c = Math.max(x - 1, 0); c <= Math.min(x + 1, columns - 1); c++)
          top = Math.max(top, look[r * columns + c]);
      return -top;
    }));
    const last = looks.map((look) => look.map((v) => v / 2)); // it can be turning

    const half = (digits - 1) / 2, wheels = range(digits + 2).map((i) => i - 1 - half);
    // Digits in the middle, and nothing like a digit at both ends
    const maps = wheels.map((_, i) =>
      i === 0 || i === digits + 1 ? nearby : i === digits ? last : looks);
    const score = new Float32Array(rows * columns);
    return TAPERS.map((taper) => {
      let top = { good: -Infinity, x: 0, y: 0, size: 0, pitch: 0, slope: 0 };
      const far = wheels.map((wheel) => 1 + (taper / half) * wheel);
      for (let size = 0; size < SIZES; size++) {
        const wide = (WIDTH / STEP) * 2 ** ((SIZES - 1 - size) / 2);
        for (let pitch = wide; pitch < columns / (digits - 1); pitch += wide / 5)
          for (const slope of SLOPES) {
            score.fill(0);
            wheels.forEach((wheel, i) => {
              const along = (wheel * pitch) / far[i];
              const left = Math.round(along), down = Math.round(along * slope);
              const look = maps[i][clamp(Math.round(size + 3 * Math.log2(far[i])), 0, SIZES - 1)];
              const from = Math.max(0, -left), to = Math.min(columns, columns - left);
              for (let y = Math.max(0, -down); y < Math.min(rows, rows - down); y++)
                for (let x = from; x < to; x++)
                  score[y * columns + x] += look[(y + down) * columns + x + left];
            });
            for (let i = 0; i < score.length; i++)
              if (score[i] > top.good)
                top = { good: score[i], x: i % columns, y: Math.floor(i / columns), size, pitch, slope };
          }
      }
      const end = (side) => {
        const along = (side * half * top.pitch) / (1 + taper * side);
        return [((top.x + along) * STEP + WIDTH / 2) / finest,
          ((top.y + along * top.slope) * STEP + HEIGHT / 2) / finest];
      };
      const tall = (HEIGHT / finest) * 2 ** ((SIZES - 1 - top.size) / 2);
      return { good: top.good, quad: quadFromEnds(end(-1), end(1), tall / (1 - taper), tall / (1 + taper)) };
    }).sort((a, b) => b.good - a.good);
  }

  /**
   * Return the shift, stretch, bend and size that make the digits clearest.
   * shown is [count][moves][sizes][CLASSES].
   */
  _center(shown, count, moves, sizes, proof, bends) {
    const M = moves.length, S = sizes.length, B = 2 * bends + 1;
    const smooth = new Float32Array(shown.length), line = S * CLASSES;
    for (let n = 0; n < count; n++)
      for (let m = 0; m < M; m++)
        for (let k = 0; k < line; k++) {
          let sum = 0;
          for (let i = Math.max(m - 1, 0); i <= Math.min(m + 1, M - 1); i++)
            sum += shown[(n * M + i) * line + k];
          smooth[(n * M + m) * line + k] = sum / 3;
        }
    const tops = new Float32Array(count * M * S);
    for (let i = 0; i < tops.length; i++) tops[i] = best(smooth, i * CLASSES, proof);
    const along = count > 1 ? linspace(-1, 1, count) : [0];
    const places = [];
    for (let m = 0; m < M; m++)
      for (let l = 0; l < M; l++)
        for (let b = 0; b < B; b++) {
          const longer = l - (M >> 1), bend = b - bends;
          const index = along.map((a) => Math.round(m + a * longer + (1 - a * a) * bend));
          if (index.every((i) => i >= 0 && i < M)) places.push({ m, l, bend, index });
        }
    let top = -1, digit = [];
    for (const { index } of places)
      for (let s = 0; s < S; s++) {
        const sum = index.reduce((a, i, n) => a + tops[(n * M + i) * S + s], 0);
        if (sum <= top) continue;
        top = sum;
        digit = index.map((i, n) => {
          const at = (n * M + i) * line + s * CLASSES;
          let k = 0;
          for (let j = 1; j < NOT_A_DIGIT; j++)
            if (smooth[at + j] * proof[j] > smooth[at + k] * proof[k]) k = j;
          return k;
        });
      }
    let all = 0, move = 0, longer = 0, bent = 0, size = 0;
    for (const { m, l, bend, index } of places)
      for (let s = 0; s < S; s++) {
        let likely = 1;
        index.forEach((i, n) => (likely *= smooth[(n * M + i) * line + s * CLASSES + digit[n]]));
        likely += TINY;
        all += likely;
        move += likely * moves[m];
        longer += likely * moves[l];
        bent += likely * bend;
        size += likely * Math.log(sizes[s]);
      }
    return {
      move: move / all, longer: longer / all,
      bend: (bent / all) * (moves[1] - moves[0]), size: Math.exp(size / all),
    };
  }

  _view(picture, quad, digits) {
    const row = rowLayout(quad, digits), back = homography(row.corners, quad);
    return { row, back, view: warp(picture, back, row.w, row.h) };
  }

  _snapSideways(picture, quad, digits) {
    const { row, back, view } = this._view(picture, quad, digits);
    const moves = linspace(-0.6, 0.6, 13);
    const shown = this.read(view, row.boxes.flatMap(([x, y, w, h]) => moves.map((m) => [x + m * w, y, w, h])));
    const still = best(this._still(view, row.boxes[digits - 1]), 0, PROOF) > STILL;
    const count = still ? digits : digits - 1, half = (count - 1) / 2, left = digits - count;
    const { move, longer, bend } = this._center(shown, count, moves, [1], PROOF, 6);
    const x = row.padX + row.rowW / 2 + (move + bend) * row.digitW - (left / 2) * row.pitch;
    const y = row.padY + row.rowH / 2;
    const reach = Math.max(half * row.pitch + longer * row.digitW, row.digitW);
    const far = (bend * row.digitW) / reach ** 2;
    const first = -reach, last = reach * (1 + left / Math.max(half, 0.5));
    const f = Math.max(1 + far * first, 0.4), l = Math.max(1 + far * last, 0.4);
    return transform(back, quadFromEnds([x + first / f, y], [x + last / l, y], row.rowH / f, row.rowH / l));
  }

  _snapVertical(picture, quad, digits) {
    const { row, back, view } = this._view(picture, quad, digits);
    const sizes = linspace(-0.4, 0.4, 5).map((v) => 2 ** v), moves = linspace(-0.3, 0.3, 7);
    const boxes = row.boxes.slice(0, -1).flatMap(([x, y, w, h]) => moves.flatMap((m) => sizes.map((s) =>
      [x + (w - w * s) / 2, y + m * h + (h - h * s) / 2, w * s, h * s])));
    const { move, longer: slope, size } =
      this._center(this.read(view, boxes), digits - 1, moves, sizes, PROOF.map(Math.sign), 0);
    const y = row.padY + row.rowH / 2, half = Math.max((digits - 2) / 2, 0.5), tall = row.rowH * size;
    return transform(back, quadFromEnds(
      [row.padX + row.digitW / 2, y + (move - slope) * row.rowH],
      [row.padX + row.rowW - row.digitW / 2, y + (move + (1 + 1 / half) * slope) * row.rowH], tall, tall));
  }

  _snap(picture, quad, digits) {
    for (const way of ["_snapSideways", "_snapVertical", "_snapSideways"])
      quad = this[way](picture, quad, digits);
    return quad;
  }

  /** Return -1, 0 or 1 wheels by which the row is wrong. */
  _missed(picture, quad, digits) {
    const { row, view } = this._view(picture, quad, digits), moves = [-0.2, 0, 0.2];
    const proof = range(digits + 4).map((i) => {
      const x = row.padX + (i - 2) * row.pitch;
      const shown = this.read(view, moves.flatMap((dx) => moves.map((dy) =>
        [x + dx * row.digitW, row.padY + dy * row.rowH, row.digitW, row.rowH])));
      return mean(range(9).map((j) => best(shown, j * CLASSES, PROOF)));
    });
    const scores = range(3).map((left) =>
      proof.slice(left + 1, left + digits).reduce((a, b) => a + b, 0) - proof[left] - proof[left + digits + 1]);
    return scores.indexOf(Math.max(...scores)) - 1;
  }

  _slide(quad, digits, wheels) {
    const row = rowLayout(quad, digits);
    return transform(homography(row.corners, quad), row.corners.map(([x, y]) => [x + wheels * row.pitch, y]));
  }

  /** Two halves of digits can look like another one, but a real digit survives a small move. */
  _still(view, [x, y, w, h]) {
    const shown = this.read(view, [-0.3, -0.15, 0.15, 0.3].map((m) => [x, y + m * h, w, h]));
    return Float32Array.from({ length: CLASSES }, (_, k) => {
      const [a, b, c, d] = range(4).map((i) => shown[i * CLASSES + k]);
      return Math.max(Math.min(a, b), Math.min(c, d));
    });
  }

  /** Return the probabilities on which most small moves agree. */
  _steady(view, [x, y, w, h]) {
    const across = [-0.1, 0, 0.1];
    const shown = this.read(view, [-0.2, -0.1, 0, 0.1, 0.2].flatMap((dy) =>
      across.map((dx) => [x + dx * w, y + dy * h, w, h])));
    const [higher, here, lower] = range(3).map((top) => range(CLASSES).map((k) =>
      median(range(9).map((i) => shown[(top * 3 + i) * CLASSES + k]))));
    const digit = here.indexOf(Math.max(...here));
    here[digit] = Math.max(here[digit], higher[digit], lower[digit]);
    return here;
  }

  /** Tell if another digit also shows up when the box moves and grows more. */
  _ambiguous(view, [x, y, w, h], digit) {
    const shown = this.read(view, [0.85, 1, 1.2].flatMap((s) => linspace(-0.3, 0.3, 7).map((dy) =>
      [x + (w - w * s) / 2, y + dy * h + (h - h * s) / 2, w * s, h * s])));
    return range(NOT_A_DIGIT).some((k) =>
      k !== digit && range(21).reduce((sum, i) => sum + shown[i * CLASSES + k], 0) >= 2.5);
  }

  /**
   * Return the box of a wheel moved so that its digit is in the middle, or null when the
   * digit does not stand out. A 1 is often printed at the right of its wheel, and the
   * network can take it for a 3 then.
   */
  _centered(view, row, i) {
    const [x, y, w, h] = row.boxes[i];
    // The digit can touch the frame above or below, so cut more of that away each time
    for (const [size, down] of [[1.5, 0], [1.2, 0], [1, 0], [0.85, 0], [0.85, 0.15], [0.85, -0.15]]) {
      const wide = Math.round(Math.min(row.pitch, w * 1.6)), tall = Math.round(h * size);
      const left = Math.round(x + (w - wide) / 2), top = Math.round(y + down * h + (h - tall) / 2);
      const digit = glyph(view, left, top, wide, tall, w, h);
      if (digit) return Object.assign([left + digit.x - w / 2, top + digit.y - h / 2, w, h], { whole: digit.whole });
    }
    return null;
  }

  /** Read a wheel in its box and with its digit in the middle, and return the better one. */
  _wheel(view, row, i) {
    const box = row.boxes[i], here = this._steady(view, box), centered = this._centered(view, row, i);
    const plain = { shares: here, places: [box] };
    if (!centered) return plain;
    const aside = [centered[0], ...box.slice(1)];
    const moved = { shares: here, places: [box, centered] };
    if (Math.abs(centered[0] - box[0]) < box[2] * 0.05) return moved;
    const there = this._steady(view, aside), top = (shares) => Math.max(...shares.slice(0, NOT_A_DIGIT));
    const same = there.indexOf(top(there)) === here.indexOf(top(here));
    if (top(there) < READABLE || (same && top(there) < top(here))) return moved;
    // A part of a digit has another middle, and can look like another digit there
    if (!same && centered.whole < 0.9) return { ...moved, doubt: true };
    return { shares: there, places: [aside, centered] };
  }

  /** Check for a wheel at both ends of the row and none next to it. */
  _fits(view, row) {
    const count = row.boxes.length, flat = PROOF.map(Math.sign), across = [-0.2, 0, 0.2];
    // How much a wheel looks like a digit at several places, for every height
    const places = (i, moves, proof) => moves.flatMap((dy) => {
      const x = row.padX + i * row.pitch, y = row.padY + dy * row.rowH;
      const shown = this.read(view, across.map((dx) => [x + dx * row.digitW, y, row.digitW, row.rowH]));
      return across.map((_, j) => best(shown, j * CLASSES, proof));
    });
    const wheel = (i) => mean(places(i, [-0.3, 0, 0.3], flat)) >= 0.5;
    // The row can be a little tilted, so a wheel next to it can be higher or lower
    const beside = (i) => Math.max(...places(i, [-0.3, -0.15, 0, 0.15, 0.3], PROOF)) >= 0.95;
    return wheel(0) && wheel(count - 1) && !beside(-1) && !beside(count);
  }

  /** Read the wheels in a row, or return null when a part of it is outside of the picture. */
  _row(picture, quad, digits) {
    if (quad.some(([x, y]) => !(x >= 0 && y >= 0 && x <= picture.w && y <= picture.h))) return null;
    const { row, view } = this._view(picture, quad, digits);
    const read = row.boxes.map((_, i) => this._wheel(view, row, i));
    const shares = read.map((wheel) => Math.max(...wheel.shares.slice(0, NOT_A_DIGIT)));
    const text = read.map((wheel, i) => wheel.shares.indexOf(shares[i]));
    const score = Math.min(...shares.slice(0, -1)), fits = this._fits(view, row);
    if (this._still(view, row.boxes[digits - 1])[text[digits - 1]] < STILL)
      shares[digits - 1] = Math.min(shares[digits - 1], 0.5); // it is turning
    return { digits: text, confidence: shares, corners: quad, score, fits, found: fits && score >= READABLE,
      red: redWheels({ view, row }), view, row, places: read.map((wheel) => wheel.places), doubts: read.map((wheel) => wheel.doubt) };
  }

  /**
   * Read the row with this many wheels, of which the last ones are red when "after" is
   * given. Returns null when there is none, else the digits with a confidence for each,
   * the corners in the photo, and
   * - fits: the row has exactly this many wheels
   * - red: the number of red wheels at its end, or null when that is not clear
   * - found: it fits, and every digit can be read
   * With strict, a row that is not found in the block is not looked for around it.
   */
  readMeter(picture, digits, after = null, strict = false) {
    const block = findBlock(picture);
    if (!block) return this._readRow(picture, digits, after);
    const { picture: cut, x, y } = isolate(picture, block), inside = this._readRow(cut, digits, after);
    if (inside) inside.corners = inside.corners.map(([u, v]) => [u + x, v + y]);
    if (inside?.found || strict) return inside;
    // Look again with everything around it, as a reflection can hide a part of the block
    const whole = this._readRow(picture, digits, after);
    return whole?.found && this._allDark(whole, block.limit) ? whole : inside ?? (whole && { ...whole, fits: false, found: false });
  }

  /** Tell if every wheel is as dark as the block, so that none is a letter on the frame. */
  _allDark({ view: { w, d }, row }, limit) {
    return row.boxes.every(([x, y, wide, tall]) => {
      const values = [];
      for (let v = Math.round(y); v < y + tall; v += 2)
        for (let u = Math.round(x); u < x + wide; u += 2) values.push(light(d, (v * w + u) * 3));
      return median(values) < limit;
    });
  }

  _readRow(picture, digits, after) {
    const finest = ((digits * WIDTH) / picture.w) * 2 ** ((SIZES - 1) / 2);
    const results = [];
    for (const { good, quad: start } of this._candidates(picture, digits, finest).slice(0, 2)) {
      if (good < (digits - 1) / 2.5) break;
      let quad = this._snap(picture, start, digits);
      const shift = this._missed(picture, quad, digits);
      if (shift) quad = this._snap(picture, this._slide(quad, digits, shift), digits);
      const result = this._row(picture, quad, digits);
      if (!result) continue;
      results.push(result);
      // With too few or too many red wheels, the row can be some wheels aside
      if (!result.fits && after && result.red && result.red !== after) {
        const other = this._row(picture, this._snap(picture, this._slide(quad, digits, after - result.red), digits), digits);
        if (other) results.push(other);
      }
    }
    const matches = ({ red }) => (after === null || red === null ? 0 : red === after ? 1 : -1);
    results.sort((a, b) => b.fits - a.fits || matches(b) - matches(a) || b.found - a.found || b.score - a.score);
    const [result = null, other] = results;
    // The network can be sure and wrong, but rarely in the same way for two placements
    result?.digits.forEach((digit, i) => {
      if (result.doubts[i] || result.places[i].every((box) => this._ambiguous(result.view, box, digit)))
        result.confidence[i] = Math.min(result.confidence[i], 0.5);
    });
    const middle = ({ row, corners }, i) =>
      transform(homography(row.corners, corners), [[row.boxes[i][0] + row.digitW / 2, row.padY + row.rowH / 2]])[0];
    if (other) other.digits.forEach((digit, i) => {
      const near = distance(middle(result, i), middle(other, i)) < distance(...result.corners.slice(0, 2)) / digits / 3;
      if (near && digit !== result.digits[i] && other.confidence[i] >= READABLE)
        result.confidence[i] = Math.min(result.confidence[i], 0.5);
    });
    return result;
  }
}

/**
 * Find the digit in a part of the row, for wheels with digits of about w x h with their
 * border. Returns the middle of it, or null when nothing there looks like one digit.
 */
function glyph(view, left, top, wide, tall, w, h) {
  const gray = new Float32Array(wide * tall), inner = [];
  for (let r = 0; r < tall; r++)
    for (let c = 0; c < wide; c++) {
      const at = ((top + r) * view.w + left + c) * 3;
      const v = 0.299 * view.d[at] + 0.587 * view.d[at + 1] + 0.114 * view.d[at + 2];
      gray[r * wide + c] = v;
      if (Math.abs(r - tall / 2) < h * 0.4) inner.push(v);
    }
  // The wheel covers most of the box, and the digit is brighter or darker than it
  const wheel = median(inner), few = Math.ceil(inner.length / 20);
  const bright = inner.at(-few) - wheel, dark = wheel - inner[few - 1];
  const contrast = Math.max(bright, dark), sign = bright > dark ? 1 : -1;
  if (contrast < 15) return null;
  const ink = gray.map((v) => ((v - wheel) * sign > contrast / 2 ? 1 : 0));
  // The frame above or below goes all the way across
  for (let r = 0; r < tall; r++) {
    const line = ink.subarray(r * wide, (r + 1) * wide);
    if (line.reduce((sum, v) => sum + v, 0) > wide * 0.75) line.fill(0);
  }
  const all = Float32Array.from(ink);
  let digit = null;
  for (let start = 0; start < ink.length; start++) {
    if (!ink[start]) continue;
    let x0 = wide, x1 = 0, y0 = tall, y1 = 0, size = 0;
    const open = [start];
    ink[start] = 0;
    while (open.length) {
      const at = open.pop(), r = Math.floor(at / wide), c = at % wide;
      x0 = Math.min(x0, c), x1 = Math.max(x1, c + 1), y0 = Math.min(y0, r), y1 = Math.max(y1, r + 1);
      size++;
      for (const [next, inside] of [[at - 1, c > 0], [at + 1, c < wide - 1], [at - wide, r > 0], [at + wide, r < tall - 1]])
        if (inside && ink[next]) {
          ink[next] = 0;
          open.push(next);
        }
    }
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2;
    // Not the frame around the wheel, dirt, or a part of the next digit
    const fits = y1 - y0 > h * 0.5 && y1 - y0 < h * 1.15 && x1 - x0 > w * 0.12 && x1 - x0 < w * 1.1 && x0 > 0 && x1 < wide
      && Math.abs(y - tall / 2) < h * 0.35 && Math.abs(x - wide / 2) < w * 0.35 && size > (digit?.size ?? 0);
    if (fits) digit = { x, y, size, y0, y1 };
  }
  if (digit) digit.whole = digit.size / all.subarray(digit.y0 * wide, digit.y1 * wide).reduce((sum, v) => sum + v, 0);
  return digit;
}

/** Return the box around a wheel that shows its digit and a little of its frame. */
export function wheelBox({ row }, i) {
  const [x, y, w, h] = row.boxes[i];
  const wide = Math.round(Math.min(row.pitch, w * 1.4)), tall = Math.round(h * 1.3);
  return { left: Math.round(x + w / 2 - wide / 2), top: Math.round(y + h / 2 - tall / 2), wide, tall };
}

/**
 * Return how many wheels at the end are red or in a red frame, which are the digits
 * after the comma, or null when the photo does not show it clearly.
 */
export function redWheels(result) {
  const { view: { w, d }, row } = result;
  const wheels = row.boxes.map((_, i) => {
    const { left, top, wide, tall } = wheelBox(result, i), red = [];
    for (let y = top; y < top + tall; y++)
      for (let at = (y * w + left) * 3; at < (y * w + left + wide) * 3; at += 3)
        red.push((d[at] - Math.max(d[at + 1], d[at + 2])) / Math.max(d[at], 40));
    return red;
  });
  const usual = median(wheels.flat()); // the light can be yellow or blue
  const share = wheels.map((red) => red.filter((v) => v > usual + 0.12).length / red.length);
  let count = null, contrast = 2.5;
  for (let after = 1; after <= Math.min(4, share.length - 3); after++) {
    const low = Math.min(...share.slice(-after)), high = Math.max(...share.slice(0, -after), 0.02);
    if (low > 0.1 && low / high > contrast) [count, contrast] = [after, low / high];
  }
  return count;
}
