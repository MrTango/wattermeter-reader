// The screens. The address after # tells which one, so the back button works.

import { check, compareWith, monthly, sorted, used } from "./consumption.js";
import * as db from "./db.js";
import { h } from "./dom.js";
import { Framing } from "./framing.js";
import { formatDate, formatMonth, formatVolume, messageLanguages, setLanguage, t } from "./i18n.js";
import { compose, link, phone } from "./message.js";
import { prepare, readPhoto } from "./ocr.js";

const main = document.querySelector("main");
const bar = document.querySelector("header");
const SURE = 0.85; // below it, a digit is highlighted
let leave = () => {}; // called when the screen changes
let pending = null; // the photo that is being checked

const setting = (key) => localStorage.getItem(key) ?? "";
const go = (path) => (location.hash = `#/${path}`);
const swap = (path) => location.replace(`#/${path}`); // without a step back to here
const urls = new Set();
const pictureUrl = (blob) => {
  const url = URL.createObjectURL(blob);
  urls.add(url);
  return url;
};

const button = (text, onclick, kind = "") => h("button", { type: "button", class: kind, onclick }, text);
const note = (text, kind = "") => h("p", { class: `note ${kind}`, role: kind ? "status" : undefined }, text);
const field = (label, input, hint) =>
  h("label", { class: "field" }, h("span", {}, label), input, hint && h("small", {}, hint));

function show(title, back, ...content) {
  document.title = title;
  bar.replaceChildren(
    back === null ? "" : h("a", { href: `#/${back}`, class: "back", "aria-label": t("back") }, "‹"),
    h("h1", {}, title),
    back === null ? h("a", { href: "#/settings", class: "gear", "aria-label": t("settings") }, "⚙") : "",
  );
  main.replaceChildren(...content.flat().filter(Boolean));
  scrollTo(0, 0);
}

// ---------------------------------------------------------------- Home

async function home() {
  const meters = await db.meters();
  if (!meters.length) {
    show(t("title"), null, h("section", { class: "welcome" },
      h("img", { src: "icons/icon.svg", alt: "", width: 96, height: 96 }),
      h("h2", {}, t("welcome")), h("p", {}, t("welcomeText")), button(t("addMeter"), () => go("edit/new"), "main")));
    return;
  }
  const cards = await Promise.all(meters.map(async (meter) => {
    const readings = sorted(await db.readings(meter.id)), latest = readings.at(-1);
    const from = latest && compareWith(readings, latest);
    return h("section", { class: "card" },
      h("a", { href: `#/meter/${meter.id}`, class: "about" },
        h("h2", {}, meter.name),
        latest ? h("p", { class: "value" }, formatVolume(latest.value, meter.decimals), h("small", {}, formatDate(latest.at)))
          : h("p", { class: "muted" }, t("noReadings")),
        from && h("p", { class: "muted" },
          `+ ${formatVolume(used(readings, from, latest), meter.decimals)} ${t("since", { date: formatDate(from.at) })}`)),
      button(t("read"), () => go(`scan/${meter.id}`), "main"));
  }));
  show(t("title"), null, cards,
    h("div", { class: "actions" },
      button(t("message"), () => go("message")), button(t("addMeter"), () => go("edit/new"))));
}

// ---------------------------------------------------------------- Meter

async function editMeter(id) {
  const old = id === "new" ? null : await db.meter(id);
  if (!old && id !== "new") return swap("");
  const count = (min, max, value) => h("select", {},
    Array.from({ length: max - min + 1 }, (_, i) => h("option", { value: i + min, selected: i + min === value }, String(i + min))));
  const name = h("input", { required: true, maxLength: 60, value: old?.name ?? "", placeholder: t("nameHint") });
  const number = h("input", { maxLength: 40, value: old?.number ?? "" });
  const digits = count(3, 8, old?.digits ?? 5), decimals = count(0, 4, old?.decimals ?? 3);
  const example = h("p", { class: "example", "aria-hidden": "true" });
  const draw = () => example.replaceChildren(
    ...Array.from({ length: +digits.value }, () => h("b", {}, "0")), +decimals.value ? t("comma") : "",
    ...Array.from({ length: +decimals.value }, () => h("b", { class: "red" }, "0")), " m³");
  digits.onchange = decimals.onchange = draw;
  draw();
  const save = async (event) => {
    event.preventDefault();
    const meter = {
      id: old?.id ?? crypto.randomUUID(), created: old?.created ?? Date.now(),
      name: name.value.trim(), number: number.value.trim(), digits: +digits.value, decimals: +decimals.value,
    };
    if (!meter.name) return;
    await db.saveMeter(meter);
    navigator.storage?.persist?.(); // so that the browser does not clear it
    swap(old ? `meter/${meter.id}` : `scan/${meter.id}`);
  };
  show(old ? t("editMeter") : t("addMeter"), old ? `meter/${id}` : "",
    h("form", { onsubmit: save }, field(t("name"), name), field(t("number"), number),
      h("div", { class: "pair" }, field(t("digits"), digits), field(t("decimals"), decimals)),
      example, h("small", {}, t("digitsHint")), h("button", { class: "main" }, t("save"))),
    old && button(t("removeMeter"), async () => {
      if (!confirm(t("removeMeterAsk"))) return;
      await db.deleteMeter(id);
      swap("");
    }, "danger"));
}

function chart(months, decimals) {
  const shown = months.slice(-12), top = Math.max(...shown.map((m) => m.used), 1e-9);
  const label = h("p", { class: "picked", role: "status" });
  const bars = shown.map((m) => {
    const fill = h("i", { class: m.complete ? "" : "partial" });
    fill.style.height = `${Math.max((m.used / top) * 100, 1)}%`;
    const text = `${formatMonth(m.year, m.month, "long")}: ${formatVolume(m.used, decimals)}${m.complete ? "" : ` (${t("incomplete")})`}`;
    const pick = () => {
      for (const other of bars) other.ariaPressed = String(other === bar);
      label.textContent = text;
    };
    const bar = h("button", { type: "button", title: text, "aria-label": text, onclick: pick, onpointerenter: pick },
      h("span", { class: "plot" }, fill), h("small", {}, formatMonth(m.year, m.month)));
    return bar;
  });
  bars.at(-1).click();
  return h("section", { class: "card" }, h("h2", {}, t("months")), label, h("div", { class: "chart" }, bars),
    h("small", {}, t("estimate")));
}

async function showMeter(id) {
  const meter = await db.meter(id);
  if (!meter) return swap("");
  const readings = sorted(await db.readings(id)), months = monthly(readings);
  const rows = readings.map((r, i) => h("li", {},
    r.photo ? h("img", { src: pictureUrl(r.photo), alt: "", loading: "lazy" }) : h("span", { class: "none" }),
    h("div", {}, h("strong", {}, formatVolume(r.value, meter.decimals)),
      h("small", {}, `${formatDate(r.at)}${r.start ? ` · ${t("newMeter")}`
        : i ? ` · + ${formatVolume(used(readings, readings[i - 1], r), meter.decimals)}` : ""}`)),
    h("button", { type: "button", class: "plain", "aria-label": `${t("remove")} ${formatDate(r.at)}`, onclick: async () => {
      if (!confirm(t("removeReadingAsk"))) return;
      await db.deleteReading(r.id);
      render();
    } }, "✕"))).reverse();
  show(meter.name, "",
    button(t("read"), () => go(`scan/${id}`), "main"),
    months.length > 0 && chart(months, meter.decimals),
    h("section", { class: "card" }, h("h2", {}, t("history")),
      rows.length ? h("ul", { class: "history" }, rows) : h("p", { class: "muted" }, t("noReadings"))),
    button(t("editMeter"), () => go(`edit/${id}`)));
}

// ---------------------------------------------------------------- Scan

async function scan(id) {
  const meter = await db.meter(id);
  if (!meter) return swap("");
  prepare();
  const framing = new Framing(), label = h("p", { class: "label" }, framing.label);
  const tools = h("div", { class: "tools" }), problem = h("div");
  leave = () => framing.close();
  const take = button(t("photo"), () => {
    if (!framing.ready) return;
    const canvas = framing.capture();
    pending = { id, canvas, result: readPhoto(canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height),
      meter.digits + meter.decimals).then((result) => ({ result }), (error) => ({ error })) };
    swap(`check/${id}`);
  }, "main");
  take.disabled = true;
  const slider = (min, max, step, value, oninput) =>
    h("input", { type: "range", min, max, step, value, "aria-label": t("zoom"), oninput });
  const file = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async () => {
    if (!file.files[0]) return;
    try {
      await framing.showPhoto(file.files[0]);
    } catch (error) {
      problem.replaceChildren(note(String(error.message ?? error), "bad"));
      return;
    }
    problem.replaceChildren();
    label.textContent = framing.label;
    take.textContent = t("use");
    take.disabled = false;
    let zoom = 0;
    tools.replaceChildren(slider(0, 3, 0.02, 0, (event) => {
      framing.zoom(Math.exp(event.target.value - zoom));
      zoom = +event.target.value;
    }), button(t("rotate"), () => {
      framing.rotate();
      tools.firstChild.value = zoom = 0;
    }));
  } });
  show(meter.name, `meter/${id}`, h("div", { class: "scan" }, framing.element, label, tools, problem, take,
    h("div", { class: "actions" }, button(t("gallery"), () => file.click()), button(t("manual"), () => {
      pending = { id, canvas: null, result: Promise.resolve({ result: null }) };
      swap(`check/${id}`);
    })), file));
  try {
    const can = await framing.startCamera();
    if (!can) return;
    take.disabled = false;
    if (can.zoom?.max > can.zoom?.min) {
      const { min, max, step } = can.zoom;
      tools.append(slider(min, Math.min(max, min * 8), step || 0.1, framing.track.getSettings().zoom ?? min,
        (event) => framing.setCamera({ zoom: +event.target.value })));
    }
    if (can.torch) {
      const light = button(t("light"), () => {
        light.ariaPressed = String(light.ariaPressed !== "true");
        framing.setCamera({ torch: light.ariaPressed === "true" });
      });
      light.ariaPressed = "false";
      tools.append(light);
    }
  } catch {
    if (!framing.closed && !framing.photo) problem.replaceChildren(note(t("noCamera"), "bad"));
  }
}

// ---------------------------------------------------------------- Check

const isoDay = (date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

async function checkReading(id) {
  const meter = await db.meter(id), job = pending;
  if (!meter || job?.id !== id) return swap(meter ? `scan/${id}` : "");
  const count = meter.digits + meter.decimals, readings = await db.readings(id);
  let left = false;
  leave = () => (left = true);
  let result = null, error = null;
  if (job.canvas) {
    const preview = h("img", { class: "photo", alt: "", src: job.canvas.toDataURL("image/jpeg", 0.8) });
    show(t("checkTitle"), `scan/${id}`, preview, h("p", { class: "busy", role: "status" }, t("reading")));
    ({ result, error } = await job.result);
    if (left) return;
  }

  const now = new Date();
  const inputs = Array.from({ length: count }, (_, i) => {
    const unsure = result && (!result.found || result.confidence[i] < SURE);
    return h("input", {
      inputMode: "numeric", autocomplete: "off", value: result ? String(result.digits[i]) : "",
      class: `${i >= meter.digits ? "red" : ""} ${unsure ? "unsure" : ""}`, "aria-label": t("digit", { n: i + 1 }),
    });
  });
  inputs.forEach((input, i) => {
    input.onfocus = () => input.select();
    input.oninput = () => {
      // More than one digit when a number is pasted, or typed without the selection
      const typed = input.value.replace(/\D/g, "");
      input.value = "";
      [...typed].slice(0, count - i).forEach((digit, k) => {
        inputs[i + k].value = digit;
        inputs[i + k].classList.remove("unsure");
      });
      if (typed) inputs[Math.min(i + typed.length, count - 1)].focus();
      update();
    };
    input.onkeydown = (event) => {
      if (event.key === "Backspace" && !input.value && i) inputs[i - 1].focus();
    };
  });
  const tile = (picture) => {
    if (!picture) return null;
    const canvas = h("canvas", { width: picture.width, height: picture.height });
    canvas.getContext("2d").putImageData(picture, 0, 0);
    return canvas;
  };
  const wheels = h("div", { class: "wheels" }, inputs.map((input, i) =>
    [i === meter.digits && h("span", { class: "comma" }, t("comma")),
      h("div", {}, tile(result?.tiles[i]), input)]).flat());

  const date = h("input", { type: "date", max: isoDay(now), value: isoDay(now), required: true, onchange: () => update() });
  const replaced = h("input", { type: "checkbox", onchange: () => update() });
  const info = h("div", { class: "info" }), save = button(t("save"), store, "main");

  function current() {
    const text = inputs.map((input) => input.value).join("");
    if (text.length !== count || !date.value || date.value > date.max) return null;
    const [year, month, day] = date.value.split("-").map(Number);
    const at = date.value === isoDay(now) ? now.getTime() : new Date(year, month - 1, day, 12).getTime();
    return { at, value: Number(text) / 10 ** meter.decimals };
  }
  function update() {
    const reading = current();
    info.replaceChildren();
    save.disabled = true;
    if (!reading) return;
    const { previous, next, lower, higher, unusual, used: since } = check(readings, reading);
    if (previous) info.append(h("p", {}, t("previous", { value: formatVolume(previous.value, meter.decimals), date: formatDate(previous.at) })));
    if (previous && !lower && !replaced.checked)
      info.append(h("p", { class: "strong" }, t("usedSince", { value: formatVolume(since, meter.decimals) })));
    if (lower) info.append(note(t("lower"), "bad"), h("label", { class: "tick" }, replaced, t("replaced")));
    if (higher) info.append(note(t("higher", { date: formatDate(next.at) }), "bad"));
    if (unusual) info.append(note(t("unusual"), "warn"));
    if (!lower) replaced.checked = false;
    save.disabled = higher || (lower && !replaced.checked);
  }
  async function store() {
    const reading = current();
    if (!reading) return;
    save.disabled = true;
    try {
      const photo = job.canvas && await new Promise((resolve) => job.canvas.toBlob(resolve, "image/jpeg", 0.8));
      await db.saveReading({ id: crypto.randomUUID(), meterId: id, ...reading, start: replaced.checked, photo });
    } catch (problem) {
      info.append(note(t("saveFailed", { error: problem.message }), "bad"));
      save.disabled = false;
      return;
    }
    pending = null;
    swap(`meter/${id}`);
  }

  const sure = result?.found && result.confidence.every((c) => c >= SURE);
  const advice = !job.canvas ? note(t("type"))
    : error ? note(t("failed"), "bad")
      : !result?.found ? note(t("notFound", { count }), "warn")
        : sure ? note(t("good")) : note(t("unsure"), "warn");
  show(t("checkTitle"), `scan/${id}`,
    job.canvas && !result && h("img", { class: "photo", alt: "", src: job.canvas.toDataURL("image/jpeg", 0.8) }),
    wheels, advice, field(t("date"), date), info, save, button(t("again"), () => swap(`scan/${id}`)));
  update();
  if (!result) inputs[0].focus();
}

// ---------------------------------------------------------------- Message

async function message() {
  const entries = [];
  for (const meter of await db.meters()) {
    const readings = sorted(await db.readings(meter.id)), latest = readings.at(-1);
    if (latest) entries.push({ meter, readings, latest, from: compareWith(readings, latest), use: true });
  }
  if (!entries.length) return show(t("message"), "", note(t("nothing")));
  const text = h("textarea", { rows: 9 });
  const number = h("input", { type: "tel", value: setting("phone"), autocomplete: "off", placeholder: "+49 …", oninput: () => {
    if (phone(number.value) === null) return;
    localStorage.setItem("phone", number.value.trim());
    wrong.hidden = true;
  }, onchange: () => (wrong.hidden = phone(number.value) !== null) });
  const wrong = note(t("badNumber"), "bad"), chosen = () => entries.filter((entry) => entry.use);
  wrong.hidden = true;
  const language = h("select", { onchange: () => {
    localStorage.setItem("messageLanguage", language.value);
    write();
  } }, [["", t("likeApp")], ...messageLanguages].map(([value, name]) =>
    h("option", { value, selected: value === setting("messageLanguage") }, name)));
  const write = () => {
    text.value = compose(chosen(), language.value);
    text.rows = Math.max(text.value.split("\n").length + 1, 5);
  };
  const choices = entries.map((entry) => {
    const { meter, readings, latest } = entry, earlier = readings.filter((r) => r.at < latest.at).reverse();
    const from = earlier.length > 0 && h("select", { "aria-label": `${t("from")} (${meter.name})`, onchange: () => {
      entry.from = earlier[from.selectedIndex];
      write();
    } }, earlier.map((r) => h("option", { selected: r.id === entry.from.id },
      `${t("from")} ${formatDate(r.at)}: ${formatVolume(r.value, meter.decimals)}`)));
    return h("div", { class: "choice" }, h("label", { class: "tick" },
      h("input", { type: "checkbox", checked: true, onchange: (event) => {
        entry.use = event.target.checked;
        write();
      } }), `${meter.name}, ${formatDate(latest.at)}`), from);
  });
  const open = () => {
    const to = phone(number.value);
    wrong.hidden = to !== null;
    if (to !== null && text.value.trim()) window.open(link(to, text.value), "_blank", "noopener");
  };
  const photos = () => chosen().filter(({ latest }) => latest.photo).map(({ meter, latest }) =>
    new File([latest.photo], `${meter.name.replace(/[^\p{L}\p{N}]+/gu, "-")}-${isoDay(new Date(latest.at))}.jpg`, { type: "image/jpeg" }));
  const share = navigator.canShare?.({ files: [new File([""], "a.jpg", { type: "image/jpeg" })] })
    && entries.some(({ latest }) => latest.photo) && button(t("share"), async () => {
    try {
      const files = photos();
      await navigator.share(files.length ? { files, text: text.value } : { text: text.value });
    } catch (error) {
      if (error.name !== "AbortError") main.append(note(String(error.message), "bad"));
    }
  });
  const copy = button(t("copy"), async () => {
    await navigator.clipboard.writeText(text.value);
    copy.textContent = t("copied");
    setTimeout(() => (copy.textContent = t("copy")), 2000);
  });
  write();
  show(t("message"), "", choices, entries.some(({ from }) => !from) && note(t("needTwo")),
    field(t("messageLanguage"), language), field(t("text"), text), field(t("forWhom"), number, t("forWhomHint")), wrong,
    button(t("open"), open, "main"), h("div", { class: "actions" }, share, copy));
}

// ---------------------------------------------------------------- Settings

function settings() {
  const language = h("select", { onchange: () => {
    localStorage.setItem("language", language.value);
    start();
  } }, [["", t("auto")], ["de", "Deutsch"], ["en", "English"]].map(([value, name]) =>
    h("option", { value, selected: value === setting("language") }, name)));
  const status = h("div");
  const file = h("input", { type: "file", accept: "application/json,.json", hidden: true, onchange: async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    try {
      status.replaceChildren(note(t("imported", { n: await db.restore(await chosen.text()) }), "fine"));
    } catch {
      status.replaceChildren(note(t("badBackup"), "bad"));
    }
    file.value = "";
  } });
  const save = async () => {
    const url = URL.createObjectURL(new Blob([await db.backup()], { type: "application/json" }));
    h("a", { href: url, download: `water-meter-${isoDay(new Date())}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  };
  show(t("settings"), "", field(t("language"), language),
    h("section", { class: "card" }, h("h2", {}, t("data")), h("p", {}, t("dataText")),
      h("div", { class: "actions" }, button(t("export"), save), button(t("import"), () => file.click())), status, file),
    h("a", { href: "licences.txt", class: "muted" }, t("licences")));
}

// ---------------------------------------------------------------- Start

const screens = { "": home, meter: showMeter, edit: editMeter, scan, check: checkReading, message, settings };

async function render() {
  leave();
  leave = () => {};
  const old = [...urls];
  urls.clear();
  const [name, id] = location.hash.slice(2).split("/");
  await (screens[name] ?? home)(id);
  for (const url of old) URL.revokeObjectURL(url);
}

function start() {
  document.documentElement.lang = setLanguage(setting("language"));
  return render();
}

addEventListener("hashchange", render);
start();
navigator.serviceWorker?.register("sw.js");
