// Write the list of files and a version made of their content into app/sw.js.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const app = new URL("../app/", import.meta.url), sw = new URL("sw.js", app);

export function stamped() {
  const files = readdirSync(app, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => `${f.parentPath}/${f.name}`.replace(/\/+/g, "/").slice(app.pathname.length))
    .filter((f) => f !== "sw.js").sort();
  const hash = createHash("sha256");
  for (const file of files) hash.update(file).update(readFileSync(new URL(file, app)));
  return readFileSync(sw, "utf8")
    .replace(/^const VERSION = .*$/m, `const VERSION = "water-meter-${hash.digest("hex").slice(0, 12)}";`)
    .replace(/^const FILES = [^;]*;$/m, `const FILES = ${JSON.stringify(["./", ...files], null, 2)};`);
}

if (process.argv[1] === new URL(import.meta.url).pathname) writeFileSync(sw, stamped());
