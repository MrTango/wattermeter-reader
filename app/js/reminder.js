// The monthly reminder to read the meters. The plan is kept in a cache of its own, where
// the service worker finds it when the browser wakes it up: { day, since, dates, title,
// body, shown }, with the times in milliseconds.

const CACHE = "reminder-of-water-meter", PLACE = "reminder.json", TAG = "read-meters";
const HOUR = 8, EARLY = 7 * 86400000; // a reading up to a week before the day counts for it

/** The time of the reminder in a month. day is 1 to 28, or -1 for the last one. */
const inMonth = (day, year, month) => new Date(year, day === -1 ? month + 1 : month, day === -1 ? 0 : day, HOUR).getTime();

/** The latest reminder until now, or null when there was none since it was turned on. */
export function latestReminder({ day, since }, now) {
  const d = new Date(now), start = new Date(since).setHours(0, 0, 0, 0);
  const times = [0, -1].map((ago) => inMonth(day, d.getFullYear(), d.getMonth() + ago));
  return times.find((at) => at <= now && at >= start) ?? null;
}

export function nextReminders({ day }, now, count = 24) {
  const d = new Date(now);
  return Array.from({ length: count + 1 }, (_, i) => inMonth(day, d.getFullYear(), d.getMonth() + i))
    .filter((at) => at > now).slice(0, count);
}

/** latest has the time of the latest reading of every meter, or 0 for none. */
export const isRead = (reminder, latest) => latest.every((at) => at >= reminder - EARLY);

const open = () => caches.open(CACHE);
export const loadPlan = async () => (await (await open()).match(PLACE))?.json() ?? null;
const savePlan = async (plan) => (await open()).put(PLACE, new Response(JSON.stringify(plan)));

/** Turn it on for a day, or off with 0. Returns true when the phone can notify while the app is closed. */
export async function setDay(day) {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!day) {
    await caches.delete(CACHE);
    await registration?.periodicSync?.unregister(TAG).catch(() => {});
    await navigator.clearAppBadge?.().catch(() => {});
    return false;
  }
  await savePlan({ day, since: Date.now(), dates: [], shown: 0 });
  if (globalThis.Notification?.permission === "default") await Notification.requestPermission();
  return canNotify();
}

/** Ask to be woken up now and then. That needs the permission and an installed app. */
export async function canNotify() {
  if (globalThis.Notification?.permission !== "granted") return false;
  try {
    const registration = await navigator.serviceWorker.ready;
    await registration.periodicSync.register(TAG, { minInterval: 12 * 3600000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Write the next reminders for the service worker. Returns true when the meters should be
 * read now. texts: { title, body }.
 */
export async function plan(latest, texts, now = Date.now()) {
  const old = await loadPlan();
  if (!old) return false;
  const last = latestReminder(old, now), due = last !== null && latest.length > 0 && !isRead(last, latest);
  const dates = latest.length ? nextReminders(old, now).filter((at) => !isRead(at, latest)) : [];
  // Who has the app open sees it there
  await savePlan({ ...old, ...texts, dates, shown: Math.max(old.shown, last ?? 0) });
  await (due ? navigator.setAppBadge?.() : navigator.clearAppBadge?.())?.catch(() => {});
  return due;
}

const two = (n) => String(n).padStart(2, "0");
const stamp = (at, time) => {
  const d = new Date(at);
  return `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${time}`;
};
const rule = (day) => `RRULE:FREQ=MONTHLY;BYMONTHDAY=${day}`;

/** A monthly event with an alarm, as a file for any calendar. */
export function calendarFile(day, { title, body }, now = Date.now()) {
  const [first] = nextReminders({ day }, now), text = (value) => value.replace(/([\\;,])/g, "\\$1");
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Water meter//EN", "BEGIN:VEVENT", `UID:read-meters-${first}@water-meter`,
    `DTSTAMP:${new Date(now).toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART:${stamp(first, "090000")}`, `DTEND:${stamp(first, "091500")}`,
    rule(day), `SUMMARY:${text(title)}`, `DESCRIPTION:${text(body)}`, "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(title)}`,
    "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}

/** The same event as a link to Google Calendar. */
export function calendarLink(day, { title, body }, now = Date.now()) {
  const [first] = nextReminders({ day }, now);
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: title, details: body,
    dates: `${stamp(first, "090000")}/${stamp(first, "091500")}`, recur: rule(day) })}`;
}
