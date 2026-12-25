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
  // The camera sees an upright phone picture with a meter in the middle
  const camera = join(out, "camera.mjpeg");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-loop", "1", "-i", join(__dirname, "photos/water_two_ways.jpg"), "-t", "1", "-r", "10",
    "-vf", "crop=560:560:125:0,scale=1080:1080,pad=1080:1920:0:560", "-pix_fmt", "yuvj420p", "-q:v", "2", camera]);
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
  page.on("dialog", (dialog) => dialog.accept());
  let shots = 0;
  const shot = async (name) => {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name} is too wide`);
    await page.screenshot({ path: join(out, `${++shots}-${name}.png`), fullPage: true });
  };
  const press = (name) => page.getByRole("button", { name, exact: true }).click();
  const number = () => page.locator(".wheels input").evaluateAll((list) => list.map((input) => input.value).join(""));

  await page.goto(address);
  await page.getByText("mit der Kamera ablesen").waitFor();
  await shot("welcome");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await press("Zähler hinzufügen");
  await page.getByLabel("Name").fill("Küche kalt");
  await page.getByLabel("Zählernummer").fill("6.331.23");
  await shot("edit");
  await press("Speichern");

  // An older reading, typed in
  await press("Eintippen");
  await page.locator(".wheels input").first().waitFor();
  await page.keyboard.type("00935200");
  const before = new Date();
  before.setDate(before.getDate() - 30);
  await page.getByLabel("Datum").fill(before.toLocaleDateString("sv"));
  await press("Speichern");
  await page.getByText("935,200 m³").waitFor();

  // Everything else without a connection
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await page.reload();
  await press("Zähler ablesen");
  await page.waitForFunction(() => document.querySelector("video")?.videoWidth > 0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, `${++shots}-camera.png`) });
  let begin = Date.now();
  await press("Foto machen");
  await page.locator(".wheels input").first().waitFor({ timeout: 60000 });
  console.log(`Camera: ${await number()} in ${Date.now() - begin} ms`);
  assert.equal(await number(), "00941690");
  await page.getByText("Verbrauch seitdem: 6,490 m³").waitFor();
  await shot("check");

  // Lower than before
  await page.locator(".wheels input").nth(2).fill("8");
  await page.getByText("weniger als beim letzten").waitFor();
  assert.equal(await page.getByRole("button", { name: "Speichern" }).isDisabled(), true);
  await page.locator(".wheels input").nth(2).fill("9");
  await press("Speichern");
  await page.getByText("941,690 m³").waitFor();
  await shot("meter");

  // A chosen photo that must be turned
  await press("Zähler ablesen");
  await page.locator("input[type=file]").setInputFiles(join(__dirname, "photos/gas_dark.jpg"));
  for (let i = 0; i < 3; i++) await press("Drehen");
  await page.getByLabel("Zoom").fill("0.1");
  await page.screenshot({ path: join(out, `${++shots}-photo.png`) });
  const box = await page.locator(".stage").boundingBox();
  // Move the row of numbers into the frame, it is above the middle or below
  await page.mouse.move(200, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(200, box.y + 200 + 42, { steps: 5 });
  await page.mouse.up();
  await page.screenshot({ path: join(out, `${++shots}-photo-moved.png`) });
  await press("Ablesen");
  await page.locator(".wheels input").first().waitFor({ timeout: 60000 });
  console.log(`Photo: ${await number()}`);
  await shot("check-photo");

  await page.goto(`${address}#/message`);
  await page.getByLabel("Nachricht", { exact: true }).waitFor();
  console.log(await page.getByLabel("Nachricht", { exact: true }).inputValue());
  await page.getByLabel("WhatsApp-Nummer").fill("+49 170 1234567");
  await page.getByLabel("Sprache der Nachricht").selectOption("ro");
  assert.match(await page.getByLabel("Nachricht", { exact: true }).inputValue(), /^\*Index contor apă: Küche kalt\*[^]*Consum: \*6,490/);
  await shot("message-romanian");
  await page.reload();
  assert.match(await page.getByLabel("Nachricht", { exact: true }).inputValue(), /^\*Index/, "the choice is kept");
  await page.getByLabel("Sprache der Nachricht").selectOption("");
  await shot("message");
  await page.evaluate(() => (window.open = (url) => (window.opened = url)));
  await press("In WhatsApp öffnen");
  const opened = await page.evaluate(() => window.opened);
  assert.match(opened, /^https:\/\/wa\.me\/491701234567\?text=\*Wasserz/);
  await press("Mit Fotos teilen");
  const shared = await page.evaluate(() => window.shared);
  assert.match(shared.files[0][0], /^Küche-kalt-.*jpg$/);
  assert.ok(shared.files[0][1] > 10000 && shared.text.includes("6,490"));
  await press("Text kopieren");
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /6,490/);

  // Backup, delete, restore
  await page.goto(`${address}#/settings`);
  const [download] = await Promise.all([page.waitForEvent("download"), press("Sicherung speichern")]);
  await download.saveAs(join(out, "backup.json"));
  await page.goto(`${address}#/`);
  await page.getByText("Küche kalt").click();
  await press("Zähler bearbeiten");
  await press("Zähler löschen");
  await page.getByText("mit der Kamera ablesen").waitFor();
  await page.goto(`${address}#/settings`);
  await page.locator("input[type=file]").setInputFiles(join(out, "backup.json"));
  await page.getByText("2 Zählerstände geladen").waitFor();
  await shot("settings");
  await page.goto(`${address}#/`);
  await page.getByText("941,690 m³").waitFor();
  await shot("home");
  // Romanian, for the app and so also for the message
  await page.goto(`${address}#/settings`);
  await page.getByRole("combobox").selectOption("ro");
  await page.getByText("Datele tale").waitFor();
  for (const [path, text] of [["settings", "Datele tale"], ["", "Citește contorul"], ["edit/new", "Seria contorului"], ["message", "Limba mesajului"]]) {
    await page.goto(`${address}#/${path}`);
    await page.getByText(text).first().waitFor();
    await shot(`romanian-${path.replace("/", "-") || "home"}`);
  }
  assert.match(await page.getByLabel("Mesaj", { exact: true }).inputValue(), /^\*Index contor/);
  await page.goto(`${address}#/`);
  await page.getByText("Küche kalt").click();
  await page.getByText("Consum pe luni").waitFor();
  await shot("romanian-meter");
  await press("Citește contorul");
  await page.getByText("Încadrează tot rândul").waitFor();
  await shot("romanian-camera");
  await press("Scrie numărul");
  await page.locator(".wheels input").first().waitFor();
  await page.keyboard.type("00900000");
  await page.getByText("mai mică decât").waitFor();
  await shot("romanian-check");
  await page.goto(`${address}#/`);
  await page.emulateMedia({ colorScheme: "dark" });
  await shot("home-dark");

  assert.deepEqual(outside, [], "asked another server");
  assert.deepEqual(errors, []);
  await browser.close();
  console.log(`All fine, screenshots in ${out}`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
