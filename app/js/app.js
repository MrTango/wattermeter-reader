// The screens. The address after # tells which one, so the back button works.

import { columns, numbersTable } from "./chart.js";
import { check, compareWith, monthBefore, monthly, sorted, together, used } from "./consumption.js";
import * as db from "./db.js";
import { h } from "./dom.js";
import { Framing, ZOOM } from "./framing.js";
import { formatDate, formatMonth, formatVolume, languages, setLanguage, t } from "./i18n.js";
import { compose, link, phone } from "./message.js";
import { byArea, likelyKind } from "./meters.js";
import { prepare, readNewMeter, readPhoto } from "./ocr.js";
import { calendarFile, calendarLink, canNotify, loadPlan, plan, setDay } from "./reminder.js";
import { ask, busy, button, card, clearToast, field, icon, iconButton, note, select, tick, toast } from "./ui.js";
import { wheelRow } from "./wheels.js";

const main = document.querySelector("main");
const bar = document.querySelector("header");
const tabs = document.querySelector("nav");
let leave = () => {}; // called when the screen changes
let pending = null; // the photo that is being checked: { id, canvas, result }

const setting = (key) => localStorage.getItem(key) ?? "";
const go = (path) => (location.hash = `#/${path}`);
const swap = (path) => location.replace(`#/${path}`); // without a step back to here
const urls = new Set();
const pictureUrl = (blob) => {
  const url = URL.createObjectURL(blob);
  urls.add(url);
  return url;
};

/** back is the path of the screen before, or null for one of the tabs. */
function show(title, back, ...content) {
  document.title = title;
  const old = bar.querySelector("h1")?.textContent;
  bar.replaceChildren(back === null ? "" : iconButton("arrow_back", t("back"), () => go(back)), h("h1", {}, title));
  bar.classList.toggle("tab", back === null);
  tabs.hidden = back !== null;
  if (back === null) {
    const here = location.hash.slice(2);
    tabs.replaceChildren(...[["", "water_drop", "meters"], ["stats", "bar_chart", "stats"], ["message", "chat", "messageTab"], ["settings", "settings", "settings"]]
      .map(([path, symbol, key]) => h("a", { href: `#/${path}`, "aria-current": here === path ? "page" : undefined },
        h("span", { class: "pill" }, h("md-ripple"), icon(symbol)), h("span", {}, t(key)))));
  }
  main.replaceChildren(...content.flat().filter(Boolean));
  if (old !== title) scrollTo(0, 0);
}

const isoDay = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
const numbers = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => [String(from + i), String(from + i)]);

const PHOTO_MONTHS = 3, READING_MONTHS = 24; // older ones are removed
const photosFrom = () => monthBefore(Date.now(), PHOTO_MONTHS);
const readingsFrom = () => monthBefore(Date.now(), READING_MONTHS);
const forgetOld = () => db.forget(photosFrom(), readingsFrom()).catch(console.warn); // again at the next start

/** A field for the day of a reading, and the time that it stands for. old is the time that it had. */
function dateField(onchange, old = null) {
  const now = new Date(), today = isoDay(now), before = old === null ? today : isoDay(new Date(old));
  const first = isoDay(new Date(monthBefore(now.getTime(), READING_MONTHS) + 86400000)), min = first < before ? first : before;
  const element = field(t("date"), { type: "date", min, max: today, value: before, required: true, onchange });
  const time = () => {
    const value = element.value;
    if (!/^\d{4}-\d\d-\d\d$/.test(value) || value > today || value < min) return null;
    if (old !== null && value === before) return old;
    const [year, month, day] = value.split("-").map(Number);
    return value === today ? now.getTime() : new Date(year, month - 1, day, 12).getTime();
  };
  return { element, time };
}

const photoOf = (canvas) => canvas && new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
const preview = (canvas) => canvas && h("img", { class: "photo", alt: "", src: canvas.toDataURL("image/jpeg", 0.8) });
const pixels = (canvas) => canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
const outcome = (promise) => promise.then((result) => ({ result }), (error) => ({ error }));

const title = ({ area, kind }) => (kind ? `${area}, ${t(kind)}` : area);

/** Fields for the area of a meter and its kind of water. meters are the others. */
function placeFields(meters, meter = null) {
  let kind = meter?.kind ?? "cold", chosen = !!meter;
  const area = field(t("area"), { required: true, value: meter?.area ?? "", autocomplete: "off", oninput: () => likely() });
  const type = h("div", { class: "whole" });
  const draw = () => type.replaceChildren(select(t("kind"), kind,
    [...(kind ? [] : [["", t("kindUnknown")]]), ["cold", t("cold")], ["warm", t("warm")]], (value) => {
      kind = value;
      chosen = true;
    }));
  const likely = () => {
    if (chosen || kind === likelyKind(meters, area.value)) return;
    kind = likelyKind(meters, area.value);
    draw();
  };
  const known = byArea(meters).map((group) => group.area);
  const usual = t("areas").split(", ").filter((name) => !known.some((other) => other.toLowerCase() === name.toLowerCase()));
  const names = h("div", { class: "names" }, [...known, ...usual].slice(0, 6).map((name) => button("outlined", name, () => {
    area.value = name;
    area.reportValidity();
    likely();
  })));
  draw();
  return {
    elements: [area, names, type],
    get value() {
      return { area: area.value.trim(), kind };
    },
    valid() {
      const fine = area.reportValidity() && !!area.value.trim();
      if (!fine) area.focus();
      return fine;
    },
  };
}

const reminderTexts = () => ({ title: t("remindTitle"), body: t("remindBody") });

/** Bring the reminder up to date. Returns true when it is time to read the meters. */
async function remind() {
  const all = await db.allReadings();
  const latest = (await db.meters()).map(({ id }) => Math.max(0, ...all.filter((r) => r.meterId === id).map((r) => r.at)));
  return plan(latest, reminderTexts());
}

// ---------------------------------------------------------------- Home

async function home() {
  const meters = await db.meters();
  if (!meters.length) {
    show(t("title"), null, h("section", { class: "welcome" },
      h("img", { src: "icons/icon.svg", alt: "", width: 96, height: 96 }),
      h("h2", {}, t("welcome")), h("p", {}, t("welcomeText")),
      button("filled", t("addMeter"), () => go("scan/new"), "photo_camera")));
    return;
  }
  const entries = await Promise.all(meters.map(async (meter) => ({ meter, readings: sorted(await db.readings(meter.id)) })));
  const about = ({ meter, readings }) => {
    const latest = readings.at(-1), from = latest && compareWith(readings, latest);
    return card(
      h("a", { href: `#/meter/${meter.id}`, class: "about" },
        (meter.kind || meter.number) && h("h3", { class: meter.kind }, meter.kind && icon("water_drop"),
          h("span", {}, [meter.kind && t(meter.kind), meter.number].filter(Boolean).join(" · "))),
        latest ? h("p", { class: "value" }, formatVolume(latest.value, meter.decimals), h("small", {}, formatDate(latest.at)))
          : h("p", { class: "muted" }, t("noReadings")),
        from && h("p", { class: "muted" },
          `+ ${formatVolume(used(readings, from, latest), meter.decimals)} ${t("since", { date: formatDate(from.at) })}`)),
      button("filled", t("read"), () => go(`scan/${meter.id}`), "photo_camera"));
  };
  const due = await remind().catch(() => false);
  show(t("title"), null, due && note(t("remindNow"), "warn"), byArea(entries, ({ meter }) => meter).map(({ area, list }) => 
    h("section", { class: "area" }, h("h2", {}, area), list.map(about))),
    h("md-fab", { class: "fab", "aria-label": t("addMeter"), title: t("addMeter"), variant: "primary", onclick: () => go("scan/new") }, icon("add", "icon")));
}

// ---------------------------------------------------------------- Meter

async function editMeter(id) {
  const old = await db.meter(id);
  if (!old) return swap("");
  const place = placeFields((await db.meters()).filter((meter) => meter.id !== id), old);
  const number = field(t("number"), { value: old.number });
  let { digits, decimals } = old;
  const example = h("p", { class: "example", "aria-hidden": "true" });
  const draw = () => example.replaceChildren(
    ...Array.from({ length: digits }, () => h("b", {}, "0")), decimals ? t("comma") : "",
    ...Array.from({ length: decimals }, () => h("b", { class: "red" }, "0")), " m³");
  draw();
  const save = async () => {
    if (!place.valid()) return;
    await db.saveMeter({ ...old, name: undefined, ...place.value, number: number.value.trim(), digits, decimals,
      red: decimals === old.decimals ? old.red : undefined });
    swap(`meter/${id}`);
  };
  show(t("editMeter"), `meter/${id}`, place.elements, number,
    h("div", { class: "pair" },
      select(t("digits"), String(digits), numbers(3, 8), (value) => draw(digits = +value)),
      select(t("decimals"), String(decimals), numbers(0, 4), (value) => draw(decimals = +value))),
    example, h("small", {}, t("digitsHint")), button("filled", t("save"), save),
    h("div", { class: "danger" }, button("text", t("removeMeter"), async () => {
      if (!await ask(t("removeMeterAsk"), t("remove"), t("cancel"))) return;
      await db.deleteMeter(id);
      swap("");
    }, "delete")));
}

async function showMeter(id) {
  const meter = await db.meter(id);
  if (!meter) return swap("");
  const readings = sorted(await db.readings(id));
  const months = together([{ kind: meter.kind, months: monthly(readings) }]).slice(-12);
  const rows = readings.map((r, i) => h("li", {}, h("a", { href: `#/reading/${r.id}` },
    r.photo ? h("img", { src: pictureUrl(r.photo), alt: "", loading: "lazy" }) : h("span", { class: "none" }, icon("keyboard")),
    h("div", {}, h("strong", {}, formatVolume(r.value, meter.decimals)),
      h("small", {}, `${formatDate(r.at)}${r.start ? ` · ${t("newMeter")}`
        : i ? ` · + ${formatVolume(used(readings, readings[i - 1], r), meter.decimals)}` : ""}`))),
    iconButton("edit", `${t("edit")} ${formatDate(r.at)}`, () => go(`reading/${r.id}`)))).reverse();
  show(title(meter), "",
    button("filled", t("read"), () => go(`scan/${id}`), "photo_camera"),
    months.length > 0 && card(h("h2", {}, t("months")), columns(months, meter.decimals), h("small", {}, t("estimate"))),
    card(h("h2", {}, t("history")),
      rows.length ? h("ul", { class: "history" }, rows) : h("p", { class: "muted" }, t("noReadings"))),
    button("outlined", t("editMeter"), () => go(`edit/${id}`), "edit"));
}

// ---------------------------------------------------------------- Scan

/** id is that of a meter, or "new" to set one up from the photo. */
async function scan(id) {
  const fresh = id === "new", meter = fresh ? null : await db.meter(id);
  if (!meter && !fresh) return swap("");
  if (!fresh) prepare();
  const framing = new Framing(), label = h("p", { class: "label" }, fresh ? t("scanFirst") : framing.label);
  const tip = h("p", { class: "label muted" }, t("sharp"));
  const tools = h("div", { class: "tools" }), problem = h("div");
  leave = () => framing.close();
  const next = `${fresh ? "setup" : "check"}/${id}`;
  const take = button("filled", t("photo"), async () => {
    if (!framing.ready || take.disabled) return;
    take.disabled = true;
    const canvas = await framing.capture(), picture = pixels(canvas);
    if (framing.closed) return;
    pending = { id, canvas, result: outcome(fresh ? readNewMeter(picture) : readPhoto(picture, meter.digits + meter.decimals, meter.red === false ? null : meter.decimals)) };
    swap(next);
  }, "photo_camera");
  take.disabled = true;
  const slider = (min, max, step, value, oninput) =>
    h("md-slider", { min, max, step, value, "aria-label": t("zoom"), oninput: (event) => oninput(event.target.value) });
  const choose = async ({ target: { files: [photo] } }) => {
    if (!photo) return;
    try {
      await framing.showPhoto(photo);
    } catch (error) {
      problem.replaceChildren(note(String(error.message ?? error), "bad"));
      return;
    }
    problem.replaceChildren();
    label.textContent = framing.label;
    tip.hidden = true;
    take.lastChild.textContent = t("use");
    take.disabled = false;
    let zoom = 0;
    const size = slider(0, 3, 0.02, 0, (value) => {
      framing.zoom(Math.exp(value - zoom));
      zoom = value;
    });
    tools.replaceChildren(size, iconButton("rotate_right", t("rotate"), () => {
      framing.rotate();
      size.value = zoom = 0;
    }));
  };
  const file = h("input", { type: "file", accept: "image/*", hidden: true, onchange: choose });
  // Opens the phone's own camera app, with everything that it can do
  const native = h("input", { type: "file", accept: "image/*", capture: "environment", hidden: true, onchange: choose });
  show(fresh ? t("setupTitle") : title(meter), fresh ? "" : `meter/${id}`, framing.element, label, tip, tools, problem, take,
    h("div", { class: "actions" }, button("outlined", t("nativeCamera"), () => native.click(), "photo_camera"),
      button("outlined", t("gallery"), () => file.click(), "image"),
      button("outlined", t("manual"), () => {
        pending = { id, canvas: null, result: Promise.resolve({ result: null }) };
        swap(next);
      }, "keyboard")), file, native);
  const start = async (wanted) => {
    take.disabled = true;
    const can = await framing.startCamera(wanted);
    if (!can) return;
    take.disabled = false;
    const { lenses, id: lens } = can, at = lenses.findIndex(({ deviceId }) => deviceId === lens);
    tools.replaceChildren(slider(ZOOM.min, ZOOM.max, ZOOM.step, framing.enlarged, (value) => framing.enlarge(value)));
    if (can.torch)
      tools.append(iconButton("flashlight_on", t("light"), null, { toggle: true, onchange: (event) =>
        framing.setCamera({ torch: event.target.selected }) }));
    if (lenses.length > 1) {
      const change = iconButton("cameraswitch", t("lens"), async () => {
        change.disabled = true;
        const next = (at + 1) % lenses.length;
        localStorage.setItem("lens", lenses[next].deviceId);
        framing.stop();
        try {
          await start(lenses[next].deviceId);
          if (!framing.closed) toast(t("lensNumber", { n: next + 1, count: lenses.length }));
        } catch {
          failed();
        }
      });
      tools.append(change);
    }
  };
  const failed = () => {
    if (!framing.closed && !framing.photo) problem.replaceChildren(note(t("noCamera"), "bad"));
  };
  await start(setting("lens")).catch(failed);
}

// ---------------------------------------------------------------- Setup

/** A new meter with its first reading, filled in from the photo. */
async function setup(id) {
  const job = pending;
  if (job?.id !== "new" || id !== "new") return swap("scan/new");
  let left = false;
  leave = () => (left = true);
  let result = null, error = null;
  if (job.canvas) {
    show(t("setupTitle"), "scan/new", preview(job.canvas), busy(t("setupReading")));
    ({ result, error } = await job.result);
    if (left) return;
  }

  const where = placeFields(await db.meters());
  const number = field(t("number"));
  const date = dateField(() => update());
  const advice = h("div"), place = h("div"), choice = h("div", { class: "pair" });
  const save = button("filled", t("save"), store, "check");
  let count = result?.digits.length ?? 8, after = 3, row;

  // Most meters show whole cubic metres with 5 digits
  const usual = () => Math.min(Math.max(count - 5, 0), 4);
  function draw() {
    after = result?.red ?? usual();
    row = wheelRow({ count, after, result, onchange: () => update() });
    place.replaceChildren(row.element);
    const commas = () => numbers(Math.max(0, count - 8), Math.min(4, count - 3));
    choice.replaceChildren(
      select(t("total"), String(count), numbers(4, 9), (value) => change(+value)),
      select(t("after"), String(after), commas(), (value) => {
        after = +value;
        row.place(after);
        advise();
      }));
    advise();
    update();
  }
  function advise() {
    advice.replaceChildren(!job.canvas ? note(t("type"))
      : error ? note(t("failed"), "bad")
        : !result?.found ? note(t("setupNotFound"), "warn")
          : result.red === null ? note(t("setupComma"), "warn")
            : result.red !== after ? note(t("setupRed", { red: result.red, after }), "warn")
              : row.certain ? note(t("setupGood"), "good") : note(t("unsure"), "warn"));
  }
  /** Read the photo again when the number of digits was wrong. */
  async function change(digits) {
    count = digits;
    if (job.canvas) {
      save.disabled = true;
      place.replaceChildren(busy(t("reading")));
      ({ result = null, error = null } = await outcome(readPhoto(pixels(job.canvas), digits)));
      if (left || count !== digits) return;
    }
    draw();
  }
  function update() {
    // A meter can also be saved without a reading, but not with half of one
    const { length } = row.text();
    save.disabled = !(length === count || length === 0) || date.time() === null;
  }
  async function store() {
    if (!where.valid()) return;
    save.disabled = true;
    const text = row.text();
    const meter = { id: crypto.randomUUID(), created: Date.now(), ...where.value, number: number.value.trim(),
      digits: count - after, decimals: after,
      // Later photos must show the same red digits, unless the colors mean something else on this meter
      red: result?.found && result.red !== null ? result.red === after : undefined };
    try {
      const photo = await photoOf(job.canvas);
      await db.saveMeter(meter);
      if (text) await db.saveReading({ id: crypto.randomUUID(), meterId: meter.id, at: date.time(),
        value: Number(text) / 10 ** after, start: false, photo });
    } catch (problem) {
      advice.replaceChildren(note(t("saveFailed", { error: problem.message }), "bad"));
      save.disabled = false;
      return;
    }
    navigator.storage?.persist?.(); // so that the browser does not clear it
    pending = null;
    toast(t("saved"));
    swap(`meter/${meter.id}`);
  }

  show(t("setupTitle"), "scan/new", !result && preview(job.canvas), place, advice, choice, where.elements, number, date.element,
    save, button("outlined", t("again"), () => swap("scan/new"), "replay"));
  draw();
}

// ---------------------------------------------------------------- Check

/**
 * The digits and the date of a reading, checked against the others. old is the reading
 * that is changed, or null for a new one. store gets { at, value, start }.
 */
function readingForm(meter, others, result, old, store) {
  const count = Math.max(meter.digits + meter.decimals, result?.digits.length ?? 0);
  const row = wheelRow({ count, after: meter.decimals, result, onchange: update });
  const date = dateField(update, old?.at), info = h("div", { class: "info" });
  let replaced = !!old?.start;

  function current() {
    const text = row.text(), at = date.time();
    return text.length === count && at !== null ? { at, value: Number(text) / 10 ** meter.decimals } : null;
  }
  function update() {
    const reading = current();
    info.replaceChildren();
    save.disabled = true;
    if (!reading) return;
    const { previous, next, lower, higher, unusual, used: since } = check(others, reading);
    if (!lower) replaced = !!old?.start;
    if (previous) info.append(h("p", {}, t("previous", { value: formatVolume(previous.value, meter.decimals), date: formatDate(previous.at) })));
    if (previous && !lower)
      info.append(h("p", { class: "strong" }, t("usedSince", { value: formatVolume(since, meter.decimals) })));
    if (lower) info.append(note(t("lower"), "bad"), tick(t("replaced"), replaced, (checked) => {
      replaced = checked;
      save.disabled = higher || !replaced;
    }));
    if (higher) info.append(note(t("higher", { date: formatDate(next.at) }), "bad"));
    if (unusual) info.append(note(t("unusual"), "warn"));
    save.disabled = higher || (lower && !replaced);
  }
  const save = button("filled", t("save"), async () => {
    const reading = current();
    if (!reading) return;
    save.disabled = true;
    try {
      await store({ ...reading, start: replaced });
    } catch (problem) {
      info.append(note(t("saveFailed", { error: problem.message }), "bad"));
      save.disabled = false;
      return;
    }
    forgetOld();
    toast(t("saved"));
    swap(`meter/${meter.id}`);
  }, "check");
  return { row, date, info, save, update };
}

/** Change a saved reading, next to its photo. */
async function editReading(id) {
  const old = await db.reading(id), meter = old && await db.meter(old.meterId);
  if (!meter) return swap("");
  const others = (await db.readings(meter.id)).filter((r) => r.id !== id);
  const digits = String(Math.round(old.value * 10 ** meter.decimals)).padStart(meter.digits + meter.decimals, "0");
  const saved = { digits: [...digits], found: true, confidence: [...digits].map(() => 1), tiles: [] };
  const { row, date, info, save, update } = readingForm(meter, others, saved, old, (reading) => db.saveReading({ ...old, ...reading }));
  show(t("editReading"), `meter/${meter.id}`, h("p", { class: "muted" }, title(meter)),
    old.photo ? h("img", { class: "photo", alt: t("picture"), src: pictureUrl(old.photo) })
      : old.at < photosFrom() && note(t("photoGone", { n: PHOTO_MONTHS })),
    row.element, date.element, info, save,
    h("div", { class: "danger" }, button("text", t("removeReading"), async () => {
      if (!await ask(t("removeReadingAsk"), t("remove"), t("cancel"))) return;
      await db.deleteReading(id);
      swap(`meter/${meter.id}`);
    }, "delete")));
  update();
}

async function checkReading(id) {
  const meter = await db.meter(id), job = pending;
  if (!meter || job?.id !== id) return swap(meter ? `scan/${id}` : "");
  const count = meter.digits + meter.decimals, readings = await db.readings(id);
  let left = false;
  leave = () => (left = true);
  let result = null, error = null, wrong = null;
  if (job.canvas) {
    show(t("checkTitle"), `scan/${id}`, preview(job.canvas), busy(t("reading")));
    ({ result, error } = await job.result);
    if (left) return;
  }

  // A row with another length, or with the comma at another place, is not a reading of this meter
  const { decimals } = meter, red = result?.red ?? null;
  if (job.canvas && !error) {
    if (!result?.fits) wrong = t("wrongCount", { count });
    else if (meter.red !== false && red !== null && red !== decimals) wrong = t("wrongRed", { red, after: decimals });
    else if (meter.red && red === null) wrong = t("noRed"); // seen in an earlier photo
  }
  if (wrong) result = null;

  const { row, date, info, save, update } = readingForm(meter, readings, result, null, async (reading) => {
    if (meter.red === undefined && result && red === decimals && decimals) await db.saveMeter({ ...meter, red: true });
    await db.saveReading({ id: crypto.randomUUID(), meterId: id, ...reading, photo: await photoOf(job.canvas) });
    pending = null;
  });

  const advice = !job.canvas ? note(t("type"))
    : error ? note(t("failed"), "bad")
      : wrong ? note(wrong, "bad")
        : row.certain ? note(t("good"), "good") : note(t("unsure"), "warn");
  show(t("checkTitle"), `scan/${id}`, h("p", { class: "muted" }, title(meter)), !result && preview(job.canvas), row.element, advice, date.element, info, save,
    button(wrong ? "filled" : "outlined", t("again"), () => swap(`scan/${id}`), "replay"));
  update();
  if (!result && !wrong) row.focus();
}

// ---------------------------------------------------------------- Statistics

async function stats() {
  const entries = await Promise.all((await db.meters()).map(async (meter) =>
    ({ meter, kind: meter.kind, months: monthly(await db.readings(meter.id)) })));
  const groups = byArea(entries.filter(({ months }) => months.length), ({ meter }) => meter);
  if (!groups.length) return show(t("stats"), null, note(t("noStats")));
  let area = "", length = 12;
  const content = h("div", { class: "area" });
  const draw = () => {
    const list = area === "" ? groups.flatMap((group) => group.list) : groups[area].list;
    const months = together(list).slice(-length), whole = months.filter((m) => m.complete);
    const decimals = Math.max(...list.map(({ meter }) => meter.decimals)), sum = (some) => some.reduce((all, m) => all + m.used, 0);
    const span = `${formatMonth(months[0].year, months[0].month, "long")} – ${formatMonth(months.at(-1).year, months.at(-1).month, "long")}`;
    const tile = (name, value, hint) => card(h("p", { class: "muted" }, name), h("p", { class: "value" }, value), h("small", {}, hint));
    content.replaceChildren(
      h("div", { class: "pair" }, tile(t("sum"), formatVolume(sum(months), Math.min(decimals, 1)), months.length > 1 ? span : span.split(" – ")[0]),
        tile(t("average"), whole.length ? formatVolume(sum(whole) / whole.length, Math.min(decimals, 1)) : "–",
          whole.length ? t("fullMonths", { n: whole.length }) : t("noFullMonth"))),
      card(h("h2", {}, t("months")), columns(months, decimals), h("small", {}, t("estimate")), numbersTable(months, decimals)));
  };
  draw();
  show(t("stats"), null, h("div", { class: "pair" },
    select(t("area"), area, [["", t("allAreas")], ...groups.map((group, i) => [String(i), group.area])], (value) => draw(area = value)),
    select(t("period"), String(length), [12, 24].map((n) => [String(n), t("lastMonths", { n })]), (value) => draw(length = +value))),
  content, h("small", {}, t("kept")));
}

// ---------------------------------------------------------------- Message

async function message() {
  const entries = [];
  for (const meter of await db.meters()) {
    const readings = sorted(await db.readings(meter.id)), latest = readings.at(-1);
    if (latest) entries.push({ meter, readings, latest, from: compareWith(readings, latest), use: true });
  }
  if (!entries.length) return show(t("message"), null, note(t("nothing")));
  let language = setting("messageLanguage");
  const text = field(t("text"), { type: "textarea", rows: 6 });
  const valid = () => phone(number.value) !== null;
  const number = field(t("forWhom"), { type: "tel", value: setting("phone"), autocomplete: "off", supportingText: t("forWhomHint"),
    errorText: t("badNumber"), oninput: () => {
      if (!valid()) return;
      localStorage.setItem("phone", number.value.trim());
      number.error = false;
    }, onchange: () => (number.error = !valid()) });
  const chosen = () => entries.filter((entry) => entry.use);
  const write = () => {
    text.value = compose(chosen(), language);
    text.rows = Math.max(text.value.split("\n").length + 1, 5);
  };
  const choices = byArea(entries, ({ meter }) => meter).flatMap(({ list }) => list).map((entry) => {
    const { meter, readings, latest } = entry, earlier = readings.filter((r) => r.at < latest.at).reverse();
    return h("div", { class: "choice" },
      tick(`${title(meter)}, ${formatDate(latest.at)}`, true, (checked) => write(entry.use = checked)),
      earlier.length > 0 && select(t("from"), entry.from.id,
        earlier.map((r) => [r.id, `${formatDate(r.at)}: ${formatVolume(r.value, meter.decimals)}`]),
        (id) => write(entry.from = earlier.find((r) => r.id === id))));
  });
  const open = () => {
    number.error = !valid();
    if (valid() && text.value.trim()) window.open(link(phone(number.value), text.value), "_blank", "noopener");
  };
  const photos = () => chosen().filter(({ latest }) => latest.photo).map(({ meter, latest }) =>
    new File([latest.photo], `${title(meter).replace(/[^\p{L}\p{N}]+/gu, "-")}-${isoDay(new Date(latest.at))}.jpg`, { type: "image/jpeg" }));
  const share = navigator.canShare?.({ files: [new File([""], "a.jpg", { type: "image/jpeg" })] })
    && entries.some(({ latest }) => latest.photo) && button("outlined", t("share"), async () => {
    try {
      const files = photos();
      await navigator.share(files.length ? { files, text: text.value } : { text: text.value });
    } catch (error) {
      if (error.name !== "AbortError") toast(String(error.message));
    }
  }, "share");
  const copy = button("outlined", t("copy"), async () => {
    await navigator.clipboard.writeText(text.value);
    toast(t("copied"));
  }, "content_copy");
  write();
  show(t("message"), null, choices, entries.some(({ from }) => !from) && note(t("needTwo")),
    select(t("messageLanguage"), language, [["", t("likeApp")], ...languages], (value) => {
      localStorage.setItem("messageLanguage", language = value);
      write();
    }), text, number, button("filled", t("open"), open, "chat"), h("div", { class: "actions" }, share, copy));
}

// ---------------------------------------------------------------- Settings

/** The day of the reminder, and what this phone can do on it. */
function reminderCard(day, notifies) {
  const place = h("div", { class: "area" });
  const days = [["0", t("off")], ...Array.from({ length: 28 }, (_, i) => [String(i + 1), t("dayOfMonth", { n: i + 1 })]), ["-1", t("lastDay")]];
  const draw = () => place.replaceChildren(...(day ? [
    h("p", {}, t(notifies ? "remindOn" : "remindLimited")),
    h("p", {}, t("calendarText")),
    h("div", { class: "actions" },
      button("filled-tonal", t("googleCalendar"), () => window.open(calendarLink(day, reminderTexts()), "_blank", "noopener"), "event"),
      button("filled-tonal", t("calendarFile"), () => download(calendarFile(day, reminderTexts()), "text/calendar", "water-meter.ics"), "download")),
  ] : []));
  draw();
  return card(h("h2", {}, t("reminder")), select(t("reminderDay"), String(day), days, async (value) => {
    day = +value;
    notifies = await setDay(day);
    await remind();
    draw();
  }), place);
}

function download(content, type, name) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  h("a", { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

async function settings() {
  const file = h("input", { type: "file", accept: "application/json,.json", hidden: true, onchange: async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    try {
      toast(t("imported", { n: await db.restore(await chosen.text()) }));
      forgetOld();
    } catch {
      toast(t("badBackup"));
    }
    file.value = "";
  } });
  const save = async () => download(await db.backup(), "application/json", `water-meter-${isoDay(new Date())}.json`);
  const day = (await loadPlan())?.day ?? 0;
  show(t("settings"), null,
    select(t("language"), setting("language"), [["", t("auto")], ...languages], (value) => {
      localStorage.setItem("language", value);
      start();
    }),
    reminderCard(day, day !== 0 && await canNotify()),
    card(h("h2", {}, t("data")), h("p", {}, t("dataText")),
      h("div", { class: "actions" }, button("filled-tonal", t("export"), save, "download"),
        button("filled-tonal", t("import"), () => file.click(), "upload")), file),
    h("a", { href: "licences.txt", class: "muted" }, t("licences")));
}

// ---------------------------------------------------------------- Start

const screens = { "": home, meter: showMeter, edit: editMeter, scan, setup, check: checkReading, reading: editReading, stats, message, settings };

async function render() {
  leave();
  leave = () => {};
  clearToast();
  const old = [...urls];
  urls.clear();
  const [name, id] = location.hash.slice(2).split("/");
  await (screens[name] ?? home)(id);
  for (const url of old) URL.revokeObjectURL(url);
  if (name) remind().catch(console.warn); // the home screen does it itself
}

function start() {
  document.documentElement.lang = setLanguage(setting("language"));
  return render();
}

addEventListener("hashchange", render);
forgetOld();
start();
navigator.serviceWorker?.register("sw.js");
