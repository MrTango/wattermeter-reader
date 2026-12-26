// Use the app in Chromium like on a phone: node test/browser.cjs [folder for screenshots]
// Needs Playwright (npm install -g playwright) and ffmpeg.
const { execFileSync, execSync } = require("node:child_process");
const { createServer } = require("node:http");
const { readFileSync, mkdtempSync } = require("node:fs");
const { join, extname } = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require(join(execSync("npm root -g").toString().trim(), "playwright"));

const app = join(__dirname, "../app"), out = process.argv[2] ?? mkdtempSync("/tmp/water-meter-");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json" };
// In a folder, as on GitHub Pages
const server = createServer((request, response) => {
  const path = new URL(request.url, "http://x").pathname.replace(/^\/meter\//, "/").replace(/\/$/, "/index.html");
  try {
    const body = readFileSync(join(app, path));
    response.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});

(async () => {
  await new Promise((resolve) => server.listen(0, resolve));
  const address = `http://localhost:${server.address().port}/meter/`;
  // The camera sees an upright phone picture with a meter in the middle, small because the app zooms in
  const camera = join(out, "camera.mjpeg");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-loop", "1", "-i", join(__dirname, "photos/water_two_ways.jpg"), "-t", "1", "-r", "10",
    "-vf", "crop=560:560:125:0,scale=540:540,pad=1080:1920:270:825", "-pix_fmt", "yuvj420p", "-q:v", "2", camera]);
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
    `--use-file-for-fake-video-capture=${camera}`] });
  const context = await browser.newContext({ viewport: { width: 393, height: 800 }, deviceScaleFactor: 2, isMobile: true,
    hasTouch: true, locale: "de-DE", permissions: ["camera", "clipboard-read", "clipboard-write"], acceptDownloads: true });
  // Chromium on a computer has no share menu
  await context.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async (data) => (window.shared = { text: data.text, files: data.files.map((f) => [f.name, f.size]) });
  });
  const page = await context.newPage(), errors = [], outside = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  context.on("request", (request) => request.url().startsWith("http") && !request.url().startsWith(address) && outside.push(request.url()));
  let shots = 0;
  const shot = async (name) => {
    await page.waitForTimeout(500); // for the animations
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} is too wide`);
    await page.screenshot({ path: join(out, `${++shots}-${name}.png`), fullPage: true });
  };
  const press = (name) => page.getByRole("button", { name, exact: true }).click();
  const number = () => page.locator(".wheels input").evaluateAll((list) => list.map((input) => input.value).join(""));

  const choose = async (label, option) => {
    await page.getByRole("combobox", { name: label, exact: true }).click();
    await page.getByRole("option", { name: option, exact: true }).click();
    await page.waitForTimeout(300); // the menu closes
  };
  const tab = (name) => page.locator("nav").getByText(name, { exact: true }).click();
  const save = () => page.getByRole("button", { name: "Speichern" });
  const cameraReady = async () => {
    await page.waitForFunction(() => document.querySelector("video")?.videoWidth > 0);
    await page.waitForTimeout(300);
  };

  await page.goto(address);
  await page.getByText("mit der Kamera ablesen").waitFor();
  await shot("welcome");
  await page.evaluate(() => navigator.serviceWorker.ready);
  // Everything else without a connection
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await page.reload();

  // Set up a meter from its first photo
  await press("Zähler hinzufügen");
  await cameraReady();
  await page.screenshot({ path: join(out, `${++shots}-camera.png`) });
  let begin = Date.now();
  await press("Foto machen");
  await page.getByText("werden gesucht").waitFor();
  await page.screenshot({ path: join(out, `${++shots}-searching.png`) });
  await page.locator(".wheels input").first().waitFor({ timeout: 60000 });
  console.log(`New meter: ${await number()} in ${Date.now() - begin} ms`);
  assert.equal(await number(), "00941690");
  const comma = () => page.evaluate(() => document.querySelectorAll(".wheels .comma ~ div").length);
  assert.equal(await comma(), 3);
  await page.getByText("Zahlen und Komma mit dem Foto").waitFor();
  await shot("setup");
  await choose("Nach dem Komma", "2");
  assert.equal(await comma(), 2);
  await page.getByText("Das Foto zeigt 3 rote Ziffern").waitFor();
  await choose("Anzahl der Stellen", "7");
  await page.waitForFunction(() => document.querySelectorAll(".wheels input").length === 7, null, { timeout: 60000 });
  await page.getByText("nicht eindeutig gefunden").waitFor();
  await shot("setup-wrong-count");
  await choose("Anzahl der Stellen", "8");
  await page.waitForFunction(() => document.querySelectorAll(".wheels input").length === 8, null, { timeout: 60000 });
  assert.equal(await number(), "00941690");
  assert.equal(await comma(), 3);
  await save().click();
  assert.match(page.url(), /setup/, "the area is needed");
  await press("Küche");
  await page.getByLabel("Zählernummer").fill("6.331.23");
  await save().click();
  await page.getByText("941,690 m³").waitFor();

  // An older reading, typed in
  const typeOlder = async (text, days) => {
    await press("Zähler ablesen");
    await press("Eintippen");
    await page.locator(".wheels input").first().waitFor();
    await page.keyboard.type(text);
    const before = new Date();
    before.setDate(before.getDate() - days);
    await page.getByLabel("Datum").fill(before.toLocaleDateString("sv"));
    await page.keyboard.press("Tab");
  };
  await typeOlder("00950000", 30);
  await page.getByText("mehr als beim späteren").waitFor();
  assert.equal(await save().isDisabled(), true);
  await press("Zurück");
  await press("Zurück");
  await typeOlder("00935200", 30);
  await save().click();
  await page.getByText("935,200 m³").waitFor();
  await shot("meter");
  const today = new Date().toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  await press(`Bearbeiten ${today}`);
  await press("Zählerstand löschen");
  await page.getByText("Diesen Zählerstand löschen?").waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(out, `${++shots}-ask.png`) });
  await press("Löschen");
  await page.waitForFunction(() => document.querySelectorAll(".history li").length === 1);

  // The next reading with the camera
  await press("Zähler ablesen");
  await cameraReady();
  begin = Date.now();
  await press("Foto machen");
  await page.locator(".wheels input").first().waitFor({ timeout: 60000 });
  console.log(`Known meter: ${await number()} in ${Date.now() - begin} ms`);
  assert.equal(await number(), "00941690");
  await page.getByText("Verbrauch seitdem: 6,490 m³").waitFor();
  await shot("check");
  await page.locator(".wheels input").nth(2).fill("8");
  await page.getByText("weniger als beim letzten").waitFor();
  assert.equal(await save().isDisabled(), true);
  await shot("lower");
  await page.getByRole("checkbox").check();
  assert.equal(await save().isDisabled(), false);
  await page.locator(".wheels input").nth(2).fill("9");
  await save().click();
  await page.getByText("941,690 m³").waitFor();

  // Correct a saved reading next to its photo
  await press(`Bearbeiten ${today}`);
  await page.locator("img.photo").waitFor();
  assert.ok(await page.locator("img.photo").evaluate(async (img) => (await img.decode(), img.naturalWidth > 300)));
  assert.equal(await number(), "00941690");
  await page.locator(".wheels input").last().fill("5");
  await page.getByText("Verbrauch seitdem: 6,495 m³").waitFor();
  await shot("edit-reading");
  await save().click();
  await page.getByText("941,695 m³").waitFor();
  assert.equal(await page.locator(".history li").count(), 2);
  await page.locator(".history a").first().click();
  await page.locator(".wheels input").first().waitFor();
  await page.locator(".wheels input").nth(2).fill("8");
  await page.getByText("weniger als beim letzten").waitFor();
  assert.equal(await save().isDisabled(), true);
  await page.locator(".wheels input").nth(2).fill("9");
  await page.locator(".wheels input").last().fill("0");
  await save().click();
  await page.getByText("941,690 m³").waitFor();

  // A chosen photo that must be turned
  await press("Zähler ablesen");
  await page.locator("input[type=file]").first().setInputFiles(join(__dirname, "photos/gas_dark.jpg"));
  for (let i = 0; i < 3; i++) await press("Drehen");
  await page.getByRole("slider", { name: "Zoom" }).fill("0.1");
  const box = await page.locator(".stage").boundingBox();
  await page.mouse.move(200, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(200, box.y + 200 + 42, { steps: 5 });
  await page.mouse.up();
  await page.screenshot({ path: join(out, `${++shots}-photo.png`) });
  await press("Ablesen");
  await page.locator(".wheels input").first().waitFor({ timeout: 60000 });
  console.log(`Photo: ${await number()}`);
  await shot("check-photo");

  // Photos that do not match the settings of the meter are not used
  const setMeter = async (before, after) => {
    await page.goto(`${address}#/`);
    await page.getByText("Kaltwasser").first().click();
    await press("Zähler bearbeiten");
    await choose("Stellen vor dem Komma", before);
    await choose("Stellen nach dem Komma (rot)", after);
    await save().click();
    await page.getByText("Zähler ablesen").waitFor();
  };
  for (const [before, after, problem, name] of [["6", "2", "Das Foto zeigt 3 rote Ziffern", "wrong-comma"],
    ["3", "3", "nicht eindeutig genau 6 Stellen", "wrong-length"]]) {
    await setMeter(before, after);
    await press("Zähler ablesen");
    await cameraReady();
    await press("Foto machen");
    await page.getByText(problem).waitFor({ timeout: 60000 });
    assert.equal(await number(), "");
    assert.equal(await save().isDisabled(), true);
    await shot(name);
  }
  await setMeter("5", "3");

  await page.goto(`${address}#/`);
  await page.getByText("941,690 m³").waitFor();
  await tab("Nachricht");
  const text = page.getByRole("textbox", { name: "Nachricht", exact: true });
  await text.waitFor();
  console.log(await text.inputValue());
  const receiver = page.getByLabel("WhatsApp-Nummer");
  await receiver.fill("0170 1234567");
  await receiver.blur();
  await page.locator("md-outlined-text-field[error]").waitFor();
  await shot("wrong-number");
  await receiver.fill("+49 170 1234567");
  await choose("Sprache der Nachricht", "Română");
  assert.match(await text.inputValue(), /^\*Index contor apă: Küche\*\n_Apă rece_[^]*Consum: \*6,490/);
  await page.reload();
  await text.waitFor();
  assert.match(await text.inputValue(), /^\*Index/, "the choice is kept");
  await choose("Sprache der Nachricht", "Wie die App");
  await shot("message");
  await page.evaluate(() => (window.open = (url) => (window.opened = url)));
  await press("In WhatsApp öffnen");
  const opened = await page.evaluate(() => window.opened);
  assert.match(opened, /^https:\/\/wa\.me\/491701234567\?text=\*Wasserz/);
  await press("Mit Fotos teilen");
  const shared = await page.evaluate(() => window.shared);
  assert.match(shared.files[0][0], /^Küche-Kaltwasser-.*jpg$/);
  assert.ok(shared.files[0][1] > 10000 && shared.text.includes("6,490"));
  await press("Text kopieren");
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /6,490/);

  // Backup, delete, restore
  await tab("Einstellungen");
  const [download] = await Promise.all([page.waitForEvent("download"), press("Sicherung speichern")]);
  await download.saveAs(join(out, "backup.json"));
  await tab("Zähler");
  await page.getByText("Kaltwasser").first().click();
  await press("Zähler bearbeiten");
  await page.getByLabel("Bereich").waitFor();
  await shot("edit");
  await press("Zähler löschen");
  await page.waitForTimeout(600);
  await press("Löschen");
  await page.getByText("mit der Kamera ablesen").waitFor();
  await tab("Einstellungen");
  await page.locator("input[type=file]").setInputFiles(join(out, "backup.json"));
  await page.getByText("2 Zählerstände geladen").waitFor();
  await shot("settings");
  await tab("Zähler");
  await page.getByText("941,690 m³").waitFor();

  // The warm water of the same area, and another area
  for (const [area, kind, value] of [["Bad", null, "00077000"], ["Küche", null, "00012500"]]) {
    await press("Zähler hinzufügen");
    await press("Eintippen");
    await page.locator(".wheels input").first().click();
    await page.keyboard.type(value);
    await press(area);
    await page.waitForTimeout(200);
    if (area === "Küche") await shot("setup-warm");
    await save().click();
    await page.getByText("Verbrauch").or(page.getByText("Zählerstände")).first().waitFor();
    await page.goto(`${address}#/`);
    await page.getByText("941,690 m³").waitFor();
  }
  assert.deepEqual(await page.locator("h2, h3").allInnerTexts(), ["Küche", "Kaltwasser · 6.331.23", "Warmwasser", "Bad", "Kaltwasser"]);
  await tab("Nachricht");
  await text.waitFor();
  console.log(await text.inputValue());
  assert.match(await text.inputValue(), /Küche\*\n_Kaltwasser_ [^]*\n\n_Warmwasser_\n[^]*\n\n\*Wasserzählerstand: Bad\*\n_Kaltwasser_/);
  await shot("message-areas");
  await tab("Zähler");
  await page.getByText("941,690 m³").waitFor();
  await page.waitForTimeout(4000); // without the message about the backup
  await page.screenshot({ path: join(out, `${++shots}-home.png`) });
  await page.emulateMedia({ colorScheme: "dark" });
  await shot("home-dark");
  await page.locator(".area a").first().click();
  await page.getByText("Verbrauch pro Monat").waitFor();
  await shot("meter-dark");

  await page.goto(`${address}#/`);
  await page.getByText("941,690 m³").waitFor();
  await page.emulateMedia({ colorScheme: "light" });

  // A phone that first offers its zoom lens, and changes the lens with the camera's zoom
  await page.evaluate(() => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.asked = [];
    window.applied = [];
    navigator.mediaDevices.enumerateDevices = async () => [["3", "back"], ["1", "front"], ["2", "back"], ["0", "back"]].map(([id, side]) =>
      ({ kind: "videoinput", deviceId: id, label: `camera2 ${id}, facing ${side}` }));
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      const id = wanted.video.deviceId?.exact ?? "3", stream = await real({ video: true }), [track] = stream.getVideoTracks();
      window.asked.push(id);
      track.getSettings = () => ({ deviceId: id });
      track.getCapabilities = () => ({ focusMode: ["continuous", "single-shot"], zoom: { min: 0.6, max: 10, step: 0.1 }, torch: true, pointsOfInterest: [] });
      track.applyConstraints = async ({ advanced }) => window.applied.push(Object.assign({}, ...advanced));
      return stream;
    };
  });
  await page.getByRole("button", { name: "Zähler ablesen", exact: true }).first().click();
  await press("Licht");
  await page.locator(".stage").click();
  assert.deepEqual(await page.evaluate(() => window.asked), ["3", "0"], "the main lens");
  await page.getByRole("slider", { name: "Zoom" }).fill("3");
  assert.deepEqual(await page.evaluate(() => window.applied.at(-1)),
    { focusMode: "single-shot", pointsOfInterest: [{ x: 0.5, y: 0.5 }], zoom: 1, torch: true });
  await shot("camera-with-lenses");
  await press("Linse wechseln");
  await page.getByText("Linse 2 von 3").waitFor();
  assert.equal(await page.evaluate(() => window.asked.at(-1)), "2");
  await page.goto(`${address}#/`);
  await page.getByRole("button", { name: "Zähler ablesen", exact: true }).first().click();
  await page.getByRole("button", { name: "Linse wechseln" }).waitFor();
  assert.equal(await page.evaluate(() => window.asked.at(-1)), "2", "the choice is kept");
  await page.goto(`${address}#/`);

  // Photos are removed after three months, but not their readings
  const photos = () => page.evaluate(() => new Promise((resolve) => {
    indexedDB.open("water-meter").onsuccess = ({ target: { result: db } }) => {
      db.transaction("readings").objectStore("readings").getAll().onsuccess = ({ target: { result } }) => {
        db.close();
        resolve(result.filter((r) => r.id.startsWith("old")).map((r) => [r.id, r.value, !!r.photo]));
      };
    };
  }));
  await page.evaluate(() => new Promise((resolve) => {
    indexedDB.open("water-meter").onsuccess = ({ target: { result: db } }) => {
      const store = db.transaction("readings", "readwrite").objectStore("readings");
      store.getAll().onsuccess = ({ target: { result } }) => {
        const { meterId, photo } = result.find((r) => r.photo);
        for (const [id, days, value] of [["old-80", 80, 930], ["old-100", 100, 925]])
          store.put({ id, meterId, photo, value, start: false, at: Date.now() - days * 86400000 });
        store.transaction.oncomplete = () => resolve(db.close());
      };
    };
  }));
  assert.deepEqual(await photos(), [["old-100", 925, true], ["old-80", 930, true]]);
  await page.reload();
  await page.waitForTimeout(1000);
  assert.deepEqual(await photos(), [["old-100", 925, false], ["old-80", 930, true]]);
  await page.goto(`${address}#/reading/old-100`);
  await page.getByText("nur 3 Monate").waitFor();
  assert.equal(await number(), "00925000");
  await shot("photo-gone");
  await page.goto(`${address}#/`);

  // Readings of more than two years: the old ones are removed, and the others make the statistics
  const kept = await page.evaluate(() => new Promise((resolve) => {
    indexedDB.open("water-meter").onsuccess = ({ target: { result: db } }) => {
      const now = new Date();
      let kept = 0;
      const change = db.transaction(["meters", "readings"], "readwrite"), store = change.objectStore("readings");
      store.getAll().onsuccess = ({ target: { result: all } }) => (change.objectStore("meters").getAll().onsuccess = ({ target: { result: meters } }) => {
        meters.forEach((meter, k) => {
          let value = Math.min(...all.filter((r) => r.meterId === meter.id).map((r) => r.value));
          for (let ago = 5; ago <= 28; ago++) {
            const at = new Date(now.getFullYear(), now.getMonth() - ago, 3, 12).getTime();
            value -= meter.kind === "warm" ? 0.4 + 0.1 * Math.sin(ago) : 2.6 + 0.8 * Math.sin(ago + k);
            if (new Date(now.getFullYear(), now.getMonth() - 24, now.getDate()) <= at) kept++;
            store.put({ id: `long-${k}-${ago}`, meterId: meter.id, at, value: Math.round(value * 1000) / 1000, start: false, photo: null });
          }
        });
      });
      change.oncomplete = () => resolve((db.close(), kept));
    };
  }));
  await page.reload();
  await page.waitForTimeout(1000);
  const left = await page.evaluate(() => new Promise((resolve) => {
    indexedDB.open("water-meter").onsuccess = ({ target: { result: db } }) => {
      db.transaction("readings").objectStore("readings").getAll().onsuccess = ({ target: { result } }) =>
        resolve((db.close(), result.filter((r) => r.id.startsWith("long")).length));
    };
  }));
  assert.equal(left, kept);
  await tab("Statistik");
  await page.getByText("Durchschnitt pro Monat").waitFor();
  assert.equal(await page.locator(".bars button").count(), 12);
  await shot("stats");
  await choose("Zeitraum", "24 Monate");
  assert.equal(await page.locator(".bars button").count(), 24);
  await page.locator(".bars button").nth(12).click();
  await page.getByText("Als Tabelle zeigen").click();
  assert.equal(await page.locator("tbody tr").count(), 24);
  await shot("stats-two-years");
  await choose("Bereich", "Bad");
  assert.equal(await page.locator(".legend").count(), 0);
  await page.emulateMedia({ colorScheme: "dark" });
  await choose("Bereich", "Küche");
  await shot("stats-dark");
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(`${address}#/`);

  // The reminder: a banner and a notification on the day, until every meter is read
  await tab("Einstellungen");
  const day = Math.min(new Date().getDate(), 28);
  await choose("Jeden Monat Zähler ablesen", `Am ${day}. des Monats`);
  await page.getByText("trage sie auch in deinen Kalender ein").waitFor();
  await shot("reminder");
  await page.evaluate(() => (window.open = (url) => (window.opened = url)));
  await press("Google Kalender");
  assert.match(await page.evaluate(() => window.opened), new RegExp(`^https://calendar\\.google\\.com/.*BYMONTHDAY%3D${day}$`));
  const [ics] = await Promise.all([page.waitForEvent("download"), press("Kalenderdatei")]);
  await ics.saveAs(join(out, "reminder.ics"));
  assert.match(readFileSync(join(out, "reminder.ics"), "utf8"), /RRULE:FREQ=MONTHLY/);
  await page.reload();
  await page.getByText("trage sie auch in deinen Kalender ein").waitFor(); // the choice is kept
  await page.clock.install({ time: Date.now() + 32 * 86400000 });
  await tab("Zähler");
  await page.getByText("Es ist Zeit, die Zähler abzulesen").waitFor();
  await shot("reminder-due");
  await page.clock.setSystemTime(Date.now());
  await page.goto(`${address}#/settings`);
  await choose("Jeden Monat Zähler ablesen", "Keine Erinnerung");
  await page.goto(`${address}#/`);

  // Romanian, for the app and so also for the message
  await tab("Einstellungen");
  await choose("Sprache", "Română");
  await page.getByText("Datele tale").waitFor();
  await tab("Mesaj");
  assert.match(await page.getByRole("textbox", { name: "Mesaj", exact: true }).inputValue(), /^\*Index contor/);
  await shot("romanian-message");
  await page.goto(`${address}#/scan/new`);
  await press("Scrie numărul");
  await page.locator(".wheels input").first().waitFor();
  assert.equal(await page.getByLabel("Zonă").inputValue(), "");
  await shot("romanian-setup");

  assert.deepEqual(outside, [], "asked another server");
  assert.deepEqual(errors, []);
  await browser.close();
  console.log(`All fine, screenshots in ${out}`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
