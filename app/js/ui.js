// The Material Design parts that the screens are made of.

import "../vendor/material.js";
import { icons } from "../vendor/icons.js";
import { h } from "./dom.js";

export function icon(name, slot = "") {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", icons[name]);
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "icon");
  if (slot) svg.setAttribute("slot", slot);
  svg.append(path);
  return svg;
}

/** kind: filled, filled-tonal, outlined or text */
export const button = (kind, text, onclick, symbol) =>
  h(`md-${kind}-button`, { type: "button", onclick }, symbol && icon(symbol, "icon"), h("span", {}, text));

export const iconButton = (symbol, label, onclick, properties = {}) =>
  h("md-icon-button", { type: "button", "aria-label": label, title: label, onclick, ...properties }, icon(symbol));

export const card = (...children) => h("md-filled-card", {}, h("div", { class: "card" }, ...children));

export const field = (label, properties = {}) => h("md-outlined-text-field", { label, ...properties });

/** options: [[value, text], ...] with values as strings */
export function select(label, value, options, onchange) {
  const element = h("md-outlined-select", { label, onchange: () => onchange(element.value) },
    options.map(([key, text]) => h("md-select-option", { value: key, selected: key === value },
      h("div", { slot: "headline" }, text))));
  return element;
}

export const tick = (text, checked, onchange) =>
  h("label", { class: "tick" }, h("md-checkbox", { checked, "touch-target": "wrapper", "aria-label": text,
    onchange: (event) => onchange(event.target.checked) }), h("span", {}, text));

/** kind: "" for a hint, or good, warn, bad */
export const note = (text, kind = "") =>
  h("div", { class: `note ${kind}`, role: kind ? "status" : undefined },
    kind && icon(kind === "good" ? "check" : "warning"), h("p", {}, text));

export const busy = (text) =>
  h("div", { class: "busy", role: "status" }, h("md-linear-progress", { indeterminate: true, "aria-label": text }), h("p", {}, text));

let last, shown = 0;
export function toast(text) {
  last?.remove();
  shown = Date.now();
  const element = last = h("div", { class: "toast", role: "status" }, text);
  document.body.append(element);
  setTimeout(() => element.remove(), 4000);
}

/** For a new screen: remove a message, unless it came with the change to that screen. */
export function clearToast() {
  if (Date.now() - shown > 500) last?.remove();
}

/** Ask before something is deleted. Returns true for yes. */
export function ask(question, yes, no) {
  return new Promise((resolve) => {
    const dialog = h("md-dialog", { type: "alert" }, h("div", { slot: "content" }, question), h("div", { slot: "actions" },
      button("text", no, () => dialog.close("no")), button("text", yes, () => dialog.close("yes"))));
    dialog.addEventListener("closed", () => {
      dialog.remove();
      resolve(dialog.returnValue === "yes");
    });
    document.body.append(dialog);
    dialog.show();
  });
}
