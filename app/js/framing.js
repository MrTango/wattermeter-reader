// The live camera or a chosen photo behind a frame for the row of numbers.

import { h } from "./dom.js";
import { t } from "./i18n.js";

const MARGIN_X = 0.03, MARGIN_Y = 0.35; // around the frame, in shares of its size
const WIDTH = 960; // of the picture that is read

export class Framing {
  constructor() {
    this.video = h("video", { autoplay: true, muted: true, playsInline: true, hidden: true });
    this.canvas = h("canvas", { hidden: true });
    this.guide = h("div", { class: "guide" });
    this.element = h("div", { class: "stage" }, this.video, this.canvas, this.guide);
    this.stream = this.track = this.photo = null;
    this.closed = false;
    this.place = { x: 0, y: 0, scale: 1, turn: 0 };
    this._drag();
    this.resized = new ResizeObserver(() => this.photo && this._draw());
    this.resized.observe(this.element);
  }

  async startCamera() {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
    if (this.closed || this.photo) {
      for (const track of stream.getTracks()) track.stop();
      return null;
    }
    this.stream = stream;
    [this.track] = stream.getVideoTracks();
    this.video.srcObject = stream;
    this.video.hidden = false;
    await this.video.play();
    return this.track.getCapabilities?.() ?? {};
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
    return this.track?.applyConstraints({ advanced: [values] }).catch(() => {});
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
      if (!this.photo) return;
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
      const { videoWidth: vw, videoHeight: vh } = this.video, scale = Math.max(w / vw, hi / vh);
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
  capture() {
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
