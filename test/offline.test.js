import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { texts } from "../app/js/i18n.js";
import { stamped } from "../tools/stamp.js";

test("the offline copy is up to date (run: node tools/stamp.js)", () => {
  assert.equal(readFileSync(new URL("../app/sw.js", import.meta.url), "utf8"), stamped());
});

test("all languages have the same texts and values", () => {
  const values = (all) => Object.entries(all).map(([key, text]) => [key, text.match(/\{\w+\}/g)?.sort()]);
  for (const language of ["de", "ro"]) assert.deepEqual(values(texts[language]), values(texts.en));
});
