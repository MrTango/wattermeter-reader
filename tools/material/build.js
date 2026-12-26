// Rebuild app/vendor: npm install in tools/material, then "bun build.js" there.
import { readFileSync, writeFileSync } from "node:fs";
import { argbFromHex, Hct, hexFromArgb, MaterialDynamicColors, SchemeTonalSpot } from "@material/material-color-utilities";

const SEED = "#0b5c8a";
const ICONS = ["add", "arrow_back", "bar_chart", "cameraswitch", "chat", "check", "content_copy", "delete", "download", "edit", "event", "flashlight_on", "image",
  "keyboard", "notifications", "photo_camera", "replay", "rotate_right", "settings", "share", "upload", "warning", "water_drop"];
const COLORS = ["primary", "onPrimary", "primaryContainer", "onPrimaryContainer", "secondary", "onSecondary", "secondaryContainer",
  "onSecondaryContainer", "tertiary", "onTertiary", "tertiaryContainer", "onTertiaryContainer", "error", "onError", "errorContainer",
  "onErrorContainer", "surface", "onSurface", "surfaceVariant", "onSurfaceVariant", "surfaceContainerLowest", "surfaceContainerLow",
  "surfaceContainer", "surfaceContainerHigh", "surfaceContainerHighest", "outline", "outlineVariant", "inverseSurface",
  "inverseOnSurface", "inversePrimary", "shadow", "scrim"];

const vendor = new URL("../../app/vendor/", import.meta.url).pathname, here = new URL(".", import.meta.url).pathname;
const built = await Bun.build({ entrypoints: [`${here}entry.js`], minify: true, target: "browser", format: "esm" });
if (!built.success) throw new AggregateError(built.logs);
const { version } = JSON.parse(readFileSync(Bun.resolveSync("@material/web/package.json", here), "utf8"));
writeFileSync(`${vendor}material.js`, `// @material/web ${version} and Lit, see licences.txt\n${await built.outputs[0].text()}`);

const theme = (dark) => {
  const scheme = new SchemeTonalSpot(Hct.fromInt(argbFromHex(SEED)), dark, 0);
  return COLORS.map((name) =>
    `  --md-sys-color-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}: ${hexFromArgb(MaterialDynamicColors[name].getArgb(scheme))};`).join("\n");
};
writeFileSync(`${vendor}theme.css`, `/* Material 3 colors made from ${SEED} by tools/material/build.js */
:root {\n${theme(false)}\n}\n@media (prefers-color-scheme: dark) {\n:root {\n${theme(true)}\n}\n}\n`);

const icons = ICONS.map((name) => {
  const svg = readFileSync(Bun.resolveSync(`@material-symbols/svg-400/outlined/${name}.svg`, here), "utf8");
  return `  ${name}: "${/ d="([^"]+)"/.exec(svg)[1]}",`;
});
writeFileSync(`${vendor}icons.js`, `// Material Symbols, see licences.txt. Paths for a viewBox of 0 -960 960 960.\nexport const icons = {\n${icons.join("\n")}\n};\n`);
