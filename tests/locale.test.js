import { test } from "node:test";
import assert from "node:assert/strict";
import { catalog, languages, t } from "../docs/locale.js";
import { parts } from "../docs/regions.js";
import { effectLabels, beautyFields, starterPresets } from "../docs/presets.js";
import { readFile } from "node:fs/promises";

test("all three locales cover controls, camera status and preset names", async () => {
  assert.deepEqual(Object.keys(languages), ["ko", "en", "ja"]);
  assert.ok(catalog.size >= 175);
  for (const [key, entry] of catalog)
    for (const code of Object.keys(languages)) {
      assert.ok(entry[code]?.trim(), key + " missing " + code);
      assert.equal(entry[code].includes("{n}"), key.includes("{n}"));
    }
  const labels = [
    ...Object.values(parts),
    ...Object.values(effectLabels),
    ...Object.values(beautyFields),
    ...starterPresets.map((e) => e.name),
  ];
  for (const file of ["app", "library", "clip", "color", "presets", "preset-share"]) {
    const source = await readFile("docs/" + file + ".js", "utf8");
    for (const match of source.matchAll(/\bbutton\("[^"]+", "[^"]+", "([^"]+)"/g)) labels.push(match[1]);
    for (const match of source.matchAll(/(?:\bt|Error|toast|notify|error|report)\("([^"\n]*[가-힣][^"\n]*)"/g))
      labels.push(match[1]);
  }
  for (const label of labels) assert.ok(catalog.has(label), label);
  assert.equal(t("인물 {n} 선택", 3), "인물 3 선택");
});
