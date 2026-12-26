import assert from "node:assert/strict";
import { test } from "node:test";
import { check, compareWith, days, monthBefore, monthly, together, used } from "../app/js/consumption.js";
import { steps } from "../app/js/chart.js";
import { setLanguage } from "../app/js/i18n.js";
import { compose, link, phone } from "../app/js/message.js";
import { byArea, likelyKind, placed } from "../app/js/meters.js";

const at = (text) => new Date(`${text}T12:00`).getTime();
const reading = (day, value, start = false) => ({ id: day, at: at(day), value, start });
const year = [reading("2026-10-25", 930.1), reading("2026-11-25", 935.2), reading("2026-12-10", 938), reading("2026-12-25", 941.69)];

test("compares with the reading closest to one month before", () => {
  assert.equal(compareWith(year, year[3]).id, "2026-11-25");
  assert.equal(compareWith(year, year[0]), null);
  assert.equal(new Date(monthBefore(at("2026-03-31"))).getDate(), 28);
  assert.equal(new Date(monthBefore(at("2026-01-15"))).getFullYear(), 2025);
});

test("adds up what was used, without rounding errors, also over a new meter", () => {
  assert.equal(used(year, year[1], year[3]), 6.49);
  const swapped = [reading("2026-11-01", 500), reading("2026-11-15", 503), reading("2026-11-16", 0, true), reading("2026-12-01", 2.5)];
  assert.equal(used(swapped, swapped[0], swapped[3]), 5.5);
});

test("counts calendar days over the change of daylight saving", () => {
  assert.equal(days(at("2026-10-24"), at("2026-10-26")), 2);
});

test("spreads the consumption over calendar months", () => {
  const months = monthly([reading("2026-01-16", 100), reading("2026-02-16", 131), reading("2026-04-01", 175)]);
  assert.deepEqual(months.map((m) => [m.month, Math.round(m.used), m.complete]),
    [[0, 16, false], [1, 28, true], [2, 31, true], [3, 1, false]]);
  assert.ok(Math.abs(months.reduce((a, m) => a + m.used, 0) - 75) < 1e-5);
  assert.deepEqual(monthly([year[0]]), []);
});

test("notices readings that cannot be right", () => {
  assert.equal(check([], { at: at("2026-12-26"), value: 5 }).previous, null);
  assert.equal(check(year, { at: at("2026-12-26"), value: 941 }).lower, true);
  assert.equal(check(year, { at: at("2026-12-01"), value: 939 }).higher, true);
  const fine = check(year, { at: at("2026-12-26"), value: 941.9 });
  assert.deepEqual([fine.lower, fine.higher, fine.unusual, fine.used], [false, false, false, 0.21]);
  assert.equal(check(year, { at: at("2027-01-25"), value: 1041.69 }).unusual, true);
});

test("writes the message in both languages", () => {
  const entry = { meter: { area: "Küche", kind: "cold", number: "123", decimals: 3 }, readings: year, latest: year[3], from: year[1] };
  setLanguage("de");
  assert.equal(compose([entry]).replaceAll("\u00a0", " "), "*Wasserzählerstand: Küche*\n_Kaltwasser_ (Nr. 123)\nAktuell (25.12.2026): 941,690 m³\n"
    + "Vorher (25.11.2026): 935,200 m³\nVerbrauch: *6,490 m³* in 30 Tagen");
  setLanguage("", ["fr-FR", "en-US"]);
  assert.equal(compose([{ ...entry, from: null }]), "*Water meter reading: Küche*\n_Cold water_ (No. 123)\nCurrent (25/12/2026): 941.690 m³");
});

test("writes the message in Romanian while the app is in German", () => {
  const entry = { meter: { area: "Bucătărie", kind: "", number: "", decimals: 3 }, readings: year, latest: year[3], from: year[1] };
  setLanguage("de");
  assert.equal(compose([entry], "ro").replaceAll("\u00a0", " "), "*Index contor apă: Bucătărie*\nActual (25.12.2026): 941,690 m³\n"
    + "Anterior (25.11.2026): 935,200 m³\nConsum: *6,490 m³* în 30 de zile");
  assert.match(compose([{ ...entry, from: year[2] }], "ro"), /în 15 zile$/);
});

test("accepts only international numbers", () => {
  assert.equal(phone("+49 (0)170 123-4567"), "491701234567");
  assert.equal(phone("0049 170 1234567"), "491701234567");
  assert.equal(phone("0170 1234567"), null);
  assert.equal(phone(" "), "");
  assert.equal(link("", "a & b\nc"), "https://wa.me/?text=a%20%26%20b%0Ac");
});

test("groups the meters of an area, cold before warm", () => {
  const meters = [["Bad", "warm"], ["Küche", "cold"], ["bad ", "cold"], ["Bad", ""]].map(([area, kind], id) => ({ id, area, kind }));
  assert.deepEqual(byArea(meters).map(({ area, list }) => [area, list.map(({ id }) => id)]), [["Bad", [2, 0, 3]], ["Küche", [1]]]);
  assert.equal(likelyKind(meters, "küche"), "warm");
  assert.equal(likelyKind(meters, "WC"), "cold");
  setLanguage("de");
  const entry = (area, kind) => ({ meter: { area, kind, number: "", decimals: 3 }, readings: year, latest: year[3], from: null });
  assert.equal(compose([entry("Bad", "warm"), entry("Küche", "cold"), entry("Bad", "cold")]).replaceAll("\u00a0", " "),
    "*Wasserzählerstand: Bad*\n_Kaltwasser_\nAktuell (25.12.2026): 941,690 m³\n\n_Warmwasser_\nAktuell (25.12.2026): 941,690 m³\n\n"
    + "*Wasserzählerstand: Küche*\n_Kaltwasser_\nAktuell (25.12.2026): 941,690 m³");
});

test("takes the area and the water from the name of an older meter", () => {
  for (const [name, area, kind] of [["Küche kalt", "Küche", "cold"], ["Kitchen, cold water", "Kitchen", "cold"], ["Bad (Warmwasser)", "Bad", "warm"],
    ["Baie apă caldă", "Baie", "warm"], ["Bucătărie, apa rece", "Bucătărie", "cold"], ["Wasserzähler 2", "Wasserzähler 2", ""],
    ["Kaltwasser", "Kaltwasser", "cold"], ["Bad Warmbronn", "Bad Warmbronn", ""], ["Shot", "Shot", ""]]) {
    const meter = placed({ name });
    assert.deepEqual([meter.area, meter.kind], [area, kind], name);
  }
});

test("adds up the months of cold and warm meters", () => {
  const cold = monthly([reading("2025-11-01", 10), reading("2025-12-01", 13)]), warm = monthly([reading("2026-01-01", 5), reading("2026-02-01", 7)]);
  const months = together([{ kind: "cold", months: cold }, { kind: "warm", months: warm }, { kind: "cold", months: warm }]);
  assert.deepEqual(months.map((m) => [m.year, m.month]), [[2025, 10], [2025, 11], [2026, 0], [2026, 1]]);
  assert.ok(Math.abs(months.reduce((sum, m) => sum + m.used, 0) - 7) < 1e-5);
  assert.equal(months[2].kinds.cold, months[2].kinds.warm);
  assert.deepEqual(together([]), []);
});

test("has round steps on the axis", () => {
  assert.deepEqual(steps(7.3), [0, 2, 4, 6, 8]);
  assert.deepEqual(steps(0.3), [0, 0.1, 0.2, 0.3]);
  assert.deepEqual(steps(40), [0, 10, 20, 30, 40]);
});
