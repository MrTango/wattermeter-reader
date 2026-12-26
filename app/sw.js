// Keeps the whole app on the phone, so that it works without a connection.
// tools/stamp.js writes the list and the version, run it after every change.
const VERSION = "water-meter-38ee3b73fc85";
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
