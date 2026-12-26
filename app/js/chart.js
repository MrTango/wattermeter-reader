// What was used in every month, as columns. A tap on one tells its numbers.

import { h } from "./dom.js";
import { formatMonth, formatVolume, t } from "./i18n.js";

const KINDS = ["cold", "warm", ""];
export const kindName = (kind) => t(kind || "kindMissing");

/** Round steps for the axis, at most four of them up to the highest column. */
export function steps(top) {
  const rough = Math.max(top, 1e-3) / 4, size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * size).find((n) => n >= rough * (1 - 1e-9));
  return Array.from({ length: Math.max(Math.ceil(top / step - 1e-9), 1) + 1 }, (_, i) => Number((i * step).toPrecision(12)));
}

const swatch = (kind) => h("i", { class: `swatch ${kind || "other"}` });

/** months come from together() in consumption.js. */
export function columns(months, decimals) {
  const kinds = KINDS.filter((kind) => months.some((m) => m.kinds[kind]));
  const ticks = steps(Math.max(...months.map((m) => m.used))), top = ticks.at(-1);
  const places = Math.max(0, -Math.floor(Math.log10(ticks[1]) + 1e-9));
  const label = h("div", { class: "picked", role: "status" });
  const every = Math.ceil(months.length / 6);
  const named = (i) => (months.length - 1 - i) % every === 0;
  let year = null;
  const bars = months.map((m, i) => {
    const parts = kinds.filter((kind) => m.kinds[kind] > 0).map((kind) => {
      const part = h("i", { class: kind || "other" });
      part.style.flexBasis = `${(m.kinds[kind] / top) * 100}%`;
      return part;
    });
    const value = `${formatMonth(m.year, m.month, "long")}: ${formatVolume(m.used, decimals)}${m.complete ? "" : ` (${t("incomplete")})`}`;
    const detail = kinds.length > 1 ? kinds.map((kind) => `${kindName(kind)} ${formatVolume(m.kinds[kind] ?? 0, decimals)}`) : [];
    const pick = () => {
      for (const other of bars) other.ariaPressed = String(other === bar);
      label.replaceChildren(h("p", {}, value), ...(detail.length ? [h("small", {}, detail.join(" · "))] : []));
    };
    const name = named(i) && h("small", {}, formatMonth(m.year, m.month), m.year !== year && h("span", {}, String(m.year)));
    if (named(i)) year = m.year;
    const bar = h("button", { type: "button", "aria-label": [value, ...detail].join(", "), onclick: pick,
      onpointerenter: (event) => event.pointerType === "mouse" && pick(), onfocus: pick },
    h("span", { class: `plot${m.complete ? "" : " partial"}` }, parts), name);
    return bar;
  });
  bars.at(-1).click();
  const scale = h("div", { class: "scale", "aria-hidden": "true" }, ticks.map((tick) => {
    const line = h("span", {}, h("small", {}, formatVolume(tick, places).replace(/\s*m³$/, "")));
    line.style.bottom = `${(tick / top) * 100}%`;
    return line;
  }));
  return [label, h("div", { class: "chart" }, scale, h("div", { class: "bars" }, bars)),
    kinds.length > 1 && h("div", { class: "legend" }, kinds.map((kind) => h("span", {}, swatch(kind), kindName(kind))))];
}

/** The same numbers to read, newest first. */
export function numbersTable(months, decimals) {
  const kinds = KINDS.filter((kind) => months.some((m) => m.kinds[kind]));
  const number = (value) => h("td", {}, formatVolume(value ?? 0, decimals).replace(/\s*m³$/, ""));
  return h("details", {}, h("summary", {}, t("asTable")), h("table", {},
    h("thead", {}, h("tr", {}, h("th", {}, t("month")), kinds.length > 1 && kinds.map((kind) => h("th", {}, kindName(kind))),
      h("th", {}, `${t("sum")} (m³)`))),
    h("tbody", {}, [...months].reverse().map((m) => h("tr", {}, h("th", {}, `${formatMonth(m.year, m.month)} ${m.year}${m.complete ? "" : " *"}`),
      kinds.length > 1 && kinds.map((kind) => number(m.kinds[kind])), number(m.used))))),
  months.some((m) => !m.complete) && h("small", {}, `* ${t("incomplete")}`));
}
