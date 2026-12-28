import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCube, toCube, recipe, blank } from "../docs/color.js";
import {
  starterPresets,
  makePreset,
  parsePreset,
  readLink,
  linkFor,
  openLook,
  settingsFor,
} from "../docs/presets.js";
import { locate, regionsFor, neededModels } from "../docs/regions.js";
const base = starterPresets[0];
const state = {
  ...settingsFor(base),
  effects: { stars: 25, light: 60 },
  shapes: {
    ...base.settings.shapes,
    chest: { width: 18, height: 2, radius: 78 },
    thighs: { width: -8, height: 0, radius: 100 },
    waist: { width: -17, height: 0, radius: 120, pin: [0.5, 0.4] },
  },
  photo: "private",
  faceLandmarks: [0.75],
  mirror: true,
};
const item = makePreset("미라 ✦", state, base);
test("share link preserves stacked effects, parts, custom name and pins, no input photo or landmarks", () => {
  const link = linkFor(item, "https://example.org/app/?from=studio#no");
  const text = JSON.stringify(item);
  assert.ok(!/private|photo|faceLandmarks|mirror|from=studio/.test(text + link));
  assert.deepEqual(readLink(new URL(link).hash), item);
  const { photo, faceLandmarks, mirror, ...expected } = state;
  assert.deepEqual(parsePreset(openLook(text)).settings, expected);
  assert.deepEqual(makePreset("뷰티", state, base, false).shapes, {});
  assert.equal(openLook(JSON.stringify(recipe("first", blank))).version, 1);
});
test("CUBE is embedded without loss and shared as a file", () => {
  const cube = parseCube(toCube(recipe("ice", blank), 17));
  const data = makePreset("큐브", state, cube);
  assert.equal(linkFor(data, "https://example.org/"), null);
  assert.deepEqual(parsePreset(data).table, cube.table);
  assert.throws(() => parsePreset({ ...data, color: { ...data.color, rgb: "!" } }));
});
test("invalid inputs including unknown layer or part, oversized value, nested script and nonfinite rejected", () => {
  for (const extra of [
    { version: 3 },
    { url: "https://example.org" },
    { name: "<script>" },
    { effects: { stars: 101 } },
    { effects: { blur: 10 } },
    { shapes: { unknown: { width: 10 } } },
    { shapes: { chest: { ...item.shapes.chest, pin: [1.1, 0] } } },
    { color: { values: [0, 0, 0, 0, 0, Infinity] } },
    { beauty: { ...item.beauty, js: "bad" } },
  ])
    assert.throws(() => parsePreset({ ...item, ...extra }));
  assert.throws(() => readLink("#look=broken"));
});
test("auto-placement follows a shift without stretching the radii, honors missing and manual regions", () => {
  const pose = {
    11: [0.3, 0.2, 1],
    12: [0.7, 0.2, 1],
    13: [0.25, 0.4, 1],
    14: [0.75, 0.4, 1],
    23: [0.39, 0.5, 1],
    24: [0.61, 0.5, 1],
    25: [0.38, 0.72, 1],
    26: [0.62, 0.72, 1],
    27: [0.4, 0.94, 1],
    28: [0.6, 0.94, 1],
  };
  const a = locate({ pose }, 0.75);
  for (const p of Object.values(pose)) p[0] += 0.14;
  const b = locate({ pose }, 0.75);
  assert.equal(b.thighs.length, 2);
  assert.ok(Math.abs(b.chest[0].x - a.chest[0].x - 0.14) < 1e-6);
  assert.ok(Math.abs(b.thighs[1].rx - a.thighs[1].rx) < 1e-6);
  assert.equal(regionsFor("chest", item.shapes.chest, {}).length, 0);
  assert.equal(regionsFor("waist", item.shapes.waist, b)[0].x, 0.5);
  assert.deepEqual(neededModels(item.shapes, null), ["face", "pose"]);
});
