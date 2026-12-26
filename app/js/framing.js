// The live camera or a chosen photo behind a frame for the row of numbers.

import { h } from "./dom.js";
import { t } from "./i18n.js";

const MARGIN_X = 0.03, MARGIN_Y = 0.35; // around the frame, in shares of its size
const WIDTH = 1280; // of the picture that is read
// Phone cameras cannot focus closer than about 10 cm, but the row of numbers fills the
// frame only when the phone is closer than that. So zoom in, and it can stay further away.
const ZOOM = 2;
const BURST = 6; // pictures, of which the sharpest is taken

// A camera with focus "continuous" can focus. Some phones first offer one that cannot.
const canFocus = (track) => track.getCapabilities?.().focusMode?.includes("continuous");

/** How sharp the middle of a picture is, only to compare pictures of the same thing. */
function sharpness(canvas) {
  const { width: w, height: hi } = canvas, top = Math.round(hi * 0.2), rows = Math.round(hi * 0.6);
  const { data } = canvas.getContext("2d").getImageData(0, top, w, rows);
  let sum = 0;
  for (let y = 0; y + 2 < rows; y += 2)
    for (let x = 0; x + 2 < w; x += 2) {
      const at = (y * w + x) * 4 + 1; // green
      sum += (data[at] - data[at + 8]) ** 2 + (data[at] - data[at + w * 8]) ** 2;
    }
  return sum;
}

export class Framing {
  constructor() {
    this.video = h("video", { autoplay: true, muted: true, playsInline: true, hidden: true });
    this.canvas = h("canvas", { hidden: true });
    this.guide = h("div", { class: "guide" });
    this.element = h("div", { class: "stage" }, this.video, this.canvas, this.guide);
    this.stream = this.track = this.photo = null;
    this.closed = this.ownZoom = false;
    this.enlarged = 1;
    this.place = { x: 0, y: 0, scale: 1, turn: 0 };
    this._drag();
    this.resized = new ResizeObserver(() => this.photo && this._draw());
    this.resized.observe(this.element);
  }

  /** Returns { zoom: { min, max, step, value }, torch }, or null when it is not needed any more. */
  async startCamera() {
    let stream = await this._open({ facingMode: { ideal: "environment" } });
    if (!canFocus(stream.getVideoTracks()[0])) stream = await this._focusing(stream);
    if (this.closed || this.photo) {
      for (const track of stream.getTracks()) track.stop();
      return null;
    }
    this.stream = stream;
    this.values = {};
    [this.track] = stream.getVideoTracks();
    this.video.srcObject = stream;
    this.video.hidden = false;
    await this.video.play();
    const { focusMode, zoom, torch } = this.track.getCapabilities?.() ?? {};
    if (focusMode?.includes("continuous")) await this.setCamera({ focusMode: "continuous" });
    // The camera's own zoom keeps more detail. 1 is the main lens, less is the wide one.
    this.ownZoom = zoom?.min <= 1 && zoom.max >= ZOOM;
    const range = this.ownZoom ? { min: Math.max(zoom.min, 1), max: Math.min(zoom.max, 8), step: zoom.step || 0.1 }
      : { min: 1, max: 5, step: 0.1 };
    await this.zoomCamera(ZOOM);
    return { zoom: { ...range, value: ZOOM }, torch };
  }

  _open(which) {
    return navigator.mediaDevices.getUserMedia({ audio: false,
      video: { ...which, width: { ideal: 3840 }, height: { ideal: 2160 } } });
  }

  /** Look for another camera at the back that can focus. */
  async _focusing(stream) {
    const { deviceId } = stream.getVideoTracks()[0].getSettings();
    const others = (await navigator.mediaDevices.enumerateDevices()).filter((device) =>
      device.kind === "videoinput" && device.deviceId !== deviceId && /back|rear|environment/i.test(device.label));
    if (!others.length) return stream;
    // Most phones can only open one camera at a time
    for (const track of stream.getTracks()) track.stop();
    for (const device of others) {
      const other = await this._open({ deviceId: { exact: device.deviceId } }).catch(() => null);
      if (!other) continue;
      if (canFocus(other.getVideoTracks()[0])) return other;
      for (const track of other.getTracks()) track.stop();
    }
    return this._open({ deviceId: { ideal: deviceId } });
  }

  async zoomCamera(value) {
    if (this.ownZoom) return this.setCamera({ zoom: value });
    this.enlarged = value;
    this.video.style.transform = `scale(${value})`;
  }

  /** Focus on the row of numbers again. */
  async focus() {
    const can = this.track?.getCapabilities?.() ?? {};
    if (!can.focusMode?.includes("single-shot")) return;
    // The row is in the middle of the picture
    await this.setCamera({ focusMode: "single-shot", pointsOfInterest: can.pointsOfInterest && [{ x: 0.5, y: 0.5 }] });
  }

  stop() {
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = this.track = null;
    this.video.srcObject = null;
  }

  close() {
    this.closed = true;
    this.stop();
    this.resized.disconnect();
    this.photo?.close();
  }

  setCamera(values) {
    // Every call replaces the one before, so repeat what was set
    this.values = { ...this.values, ...values };
    const { focusMode, pointsOfInterest, ...others } = this.values;
    const focus = focusMode && { focusMode, ...(pointsOfInterest && { pointsOfInterest }) };
    return this.track?.applyConstraints({ advanced:
      [focus, ...Object.entries(others).map(([key, value]) => ({ [key]: value }))].filter(Boolean) }).catch(() => {});
  }

  async showPhoto(file) {
    const photo = await createImageBitmap(file, { imageOrientation: "from-image" });
    this.stop();
    this.photo = photo;
    this.video.hidden = true;
    this.canvas.hidden = false;
    this.element.classList.add("movable");
    this.fit();
  }

  /** Show the whole width of the photo. */
  fit() {
    const { clientWidth: w, clientHeight: hi } = this.element, { photo, place } = this;
    const wide = place.turn % 2 ? photo.height : photo.width;
    Object.assign(place, { x: w / 2, y: hi / 2, scale: w / wide });
    this.smallest = place.scale / 2;
    this._draw();
  }

  rotate() {
    this.place.turn = (this.place.turn + 1) % 4;
    this.fit();
  }

  /** Zoom around a point, by default the middle of the frame. */
  zoom(factor, x = this.element.clientWidth / 2, y = this.element.clientHeight / 2) {
    const { place } = this, scale = Math.min(Math.max(place.scale * factor, this.smallest), this.smallest * 40);
    place.x = x + ((place.x - x) * scale) / place.scale;
    place.y = y + ((place.y - y) * scale) / place.scale;
    place.scale = scale;
    this._draw();
  }

  _drag() {
    const fingers = new Map();
    const middle = () => {
      const points = [...fingers.values()], box = this.element.getBoundingClientRect();
      const x = points.reduce((a, p) => a + p.x, 0) / points.length - box.left;
      const y = points.reduce((a, p) => a + p.y, 0) / points.length - box.top;
      return { x, y, apart: points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0 };
    };
    this.element.onpointerdown = (event) => {
      if (!this.photo) {
        this.focus();
        return;
      }
      this.element.setPointerCapture(event.pointerId);
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    };
    this.element.onpointermove = (event) => {
      if (!fingers.has(event.pointerId)) return;
      const before = middle();
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const after = middle();
      this.place.x += after.x - before.x;
      this.place.y += after.y - before.y;
      this.zoom(before.apart && after.apart ? after.apart / before.apart : 1, after.x, after.y);
    };
    this.element.onpointerup = this.element.onpointercancel = (event) => fingers.delete(event.pointerId);
    this.element.addEventListener("wheel", (event) => {
      if (!this.photo) return;
      event.preventDefault();
      this.zoom(Math.exp(-event.deltaY / 500), event.offsetX, event.offsetY);
    }, { passive: false });
  }

  // Draw what the stage shows, in its own coordinates
  _paint(context) {
    const { clientWidth: w, clientHeight: hi } = this.element;
    context.imageSmoothingQuality = "high";
    if (this.photo) {
      const { x, y, scale, turn } = this.place;
      context.translate(x, y);
      context.rotate((turn * Math.PI) / 2);
      context.scale(scale, scale);
      context.drawImage(this.photo, -this.photo.width / 2, -this.photo.height / 2);
    } else {
      // As object-fit: cover does
      const { videoWidth: vw, videoHeight: vh } = this.video, scale = Math.max(w / vw, hi / vh) * this.enlarged;
      context.drawImage(this.video, (w - vw * scale) / 2, (hi - vh * scale) / 2, vw * scale, vh * scale);
    }
  }

  _draw() {
    const { clientWidth: w, clientHeight: hi } = this.element, dense = devicePixelRatio;
    this.canvas.width = Math.round(w * dense);
    this.canvas.height = Math.round(hi * dense);
    const context = this.canvas.getContext("2d");
    context.scale(dense, dense);
    this._paint(context);
  }

  get ready() {
    return !!this.photo || this.video.videoWidth > 0;
  }

  /** Return a canvas with the frame and a little around it. */
  async capture() {
    let best = this._cut(), top = 0;
    if (this.photo) return best;
    // The hand shakes and the focus moves, so take a few and keep the sharpest
    top = sharpness(best);
    for (let i = 1; i < BURST; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      if (this.closed || !this.track) break;
      const next = this._cut(), value = sharpness(next);
      if (value > top) [best, top] = [next, value];
    }
    return best;
  }

  _cut() {
    const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: hi } = this.guide;
    const wide = w * (1 + 2 * MARGIN_X), tall = hi * (1 + 2 * MARGIN_Y), scale = WIDTH / wide;
    const canvas = h("canvas", { width: WIDTH, height: Math.round(tall * scale) });
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.scale(scale, scale);
    context.translate(-(x - w * MARGIN_X), -(y - hi * MARGIN_Y));
    this._paint(context);
    return canvas;
  }

  get label() {
    return this.photo ? t("adjust") : t("frame");
  }
}
