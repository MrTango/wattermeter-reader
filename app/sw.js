// Keeps the whole app on the phone, so that it works without a connection.
// tools/stamp.js writes the list and the version, run it after every change.
const VERSION = "water-meter-c259ee78974b";
const FILES = [
  "./",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/icon.svg",
  "index.html",
  "js/app.js",
  "js/chart.js",
  "js/consumption.js",
  "js/db.js",
  "js/dom.js",
  "js/framing.js",
  "js/i18n.js",
  "js/message.js",
  "js/meters.js",
  "js/ocr.js",
  "js/reminder.js",
  "js/ui.js",
  "js/wheels.js",
  "licences.txt",
  "manifest.webmanifest",
  "ocr/block.js",
  "ocr/image.js",
  "ocr/model.bin",
  "ocr/net.js",
  "ocr/net.wasm",
  "ocr/reader.js",
  "ocr/worker.js",
  "style.css",
  "vendor/icons.js",
  "vendor/material.js",
  "vendor/theme.css"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION)
    .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  // Other apps on the same address have caches too
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key.startsWith("water-meter-") && key !== VERSION).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(caches.open(VERSION)
    .then((cache) => cache.match(event.request, { ignoreSearch: true }))
    .then((response) => response ?? fetch(event.request)));
});

// The browser wakes this up now and then when the app is installed. js/reminder.js wrote the plan.
async function remind(now = Date.now()) {
  const cache = await caches.open("reminder-of-water-meter"), plan = await (await cache.match("reminder.json"))?.json();
  const due = plan?.dates.filter((at) => at <= now && at > plan.shown).at(-1);
  if (!due) return;
  await self.registration.showNotification(plan.title, { body: plan.body, icon: "icons/icon-192.png", tag: "read-meters" });
  await cache.put("reminder.json", new Response(JSON.stringify({ ...plan, shown: due })));
  await navigator.setAppBadge?.().catch(() => {});
}

self.addEventListener("periodicsync", (event) => {
  if (event.tag === "read-meters") event.waitUntil(remind());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({ type: "window" })
    .then(([client]) => (client ? client.focus() : self.clients.openWindow("./"))));
});
