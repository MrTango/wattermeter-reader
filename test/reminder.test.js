import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { calendarFile, calendarLink, isRead, latestReminder, nextReminders, plan, setDay } from "../app/js/reminder.js";

const at = (text) => new Date(text).getTime();
const day = (time) => time && new Date(time).toLocaleDateString("sv");

test("reminds on the chosen day of every month, or on its last one", () => {
  assert.deepEqual(nextReminders({ day: 28 }, at("2026-12-28T07:00"), 3).map(day), ["2026-12-28", "2027-01-28", "2027-02-28"]);
  assert.deepEqual(nextReminders({ day: 28 }, at("2026-12-28T09:00"), 2).map(day), ["2027-01-28", "2027-02-28"]);
  assert.deepEqual(nextReminders({ day: -1 }, at("2027-01-31T12:00"), 3).map(day), ["2027-02-28", "2027-03-31", "2027-04-30"]);
});

test("knows the latest reminder, but none from before it was turned on", () => {
  const plan = { day: 5, since: at("2026-12-26T12:00") };
  assert.equal(latestReminder(plan, at("2026-12-27T12:00")), null);
  assert.equal(day(latestReminder(plan, at("2027-01-05T08:00"))), "2027-01-05");
  assert.equal(day(latestReminder(plan, at("2027-02-04T12:00"))), "2027-01-05");
  assert.equal(day(latestReminder({ ...plan, day: 26 }, at("2026-12-26T12:01"))), "2026-12-26");
});

test("is done when every meter is read, up to a week before", () => {
  const reminder = at("2027-01-05T08:00");
  assert.ok(isRead(reminder, [at("2027-01-05T09:00"), at("2026-12-30T12:00")]));
  assert.ok(!isRead(reminder, [at("2027-01-05T09:00"), at("2026-12-20T12:00")]));
  assert.ok(!isRead(reminder, [0]));
});

test("makes a monthly event for calendars", () => {
  const texts = { title: "Read, now", body: "All; meters" }, now = at("2026-12-26T12:00");
  const file = calendarFile(-1, texts, now);
  for (const line of ["DTSTART:20261231T090000", "RRULE:FREQ=MONTHLY;BYMONTHDAY=-1", "SUMMARY:Read\\, now"]) assert.ok(file.includes(`${line}\r\n`), line);
  const link = new URL(calendarLink(3, texts, now));
  assert.equal(link.searchParams.get("dates"), "20270103T090000/20270103T091500");
  assert.equal(link.searchParams.get("recur"), "RRULE:FREQ=MONTHLY;BYMONTHDAY=3");
});

test("notifies once from the background when a meter is not read", async () => {
  // As much of a browser as the app and the service worker need for it
  const stored = new Map(), shown = [];
  globalThis.caches = {
    open: async (name) => ({
      match: async (file) => stored.has(name + file) ? new Response(stored.get(name + file)) : undefined,
      put: async (file, response) => stored.set(name + file, await response.text()),
    }),
    delete: async () => stored.clear(),
  };
  const self = { addEventListener() {}, registration: { showNotification: async (title, { body }) => shown.push([title, body]) } };
  const worker = { self, caches, navigator: {}, Response, JSON, Date };
  runInNewContext(readFileSync(new URL("../app/sw.js", import.meta.url), "utf8"), worker);

  const month = (n, date = 3) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + n, date, 10).getTime(); };
  const texts = { title: "Read", body: "All" };
  await setDay(3);
  assert.equal(await plan([month(1, 1)], texts, month(0, 28)), false);
  await worker.remind(month(1));
  assert.deepEqual(shown, [], "it was read two days before");
  await worker.remind(month(2, 2));
  assert.deepEqual(shown, []);
  await worker.remind(month(2));
  await worker.remind(month(2, 4));
  assert.deepEqual(shown, [["Read", "All"]]);
  assert.equal(await plan([month(1, 1)], texts, month(2, 4)), true, "the app shows it too");
  assert.equal(await plan([month(2, 4)], texts, month(2, 5)), false, "until the meter is read");
  await worker.remind(month(3));
  assert.equal(shown.length, 2);
  await setDay(0);
  await worker.remind(month(5));
  assert.equal(shown.length, 2);
});
