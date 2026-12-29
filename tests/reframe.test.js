import assert from "node:assert/strict";
import { test } from "node:test";
import { projectLocks, reframe, sourcePoint } from "../docs/anchors.js";
import { neededModels, outsideCrop, regionsFor, regionsForState, visibleWarp } from "../docs/regions.js";
import { linkFor, makePreset, parsePreset, readLink, settingsFor, starterPresets } from "../docs/presets.js";

const shape = (x, y) => ({ pin: [x, y], width: -34, height: 5, radius: 130 });
const ratios = [0, 0.75, 1, 9 / 16, 4 / 3];

test("a manual center follows its source pixel through crops, mirrors and both portrait layers", () => {
  for (const aspect of [9 / 19, 0.75, 1, 4 / 3, 16 / 9]) {
    for (const ratio of ratios) {
      const face = shape(0.07, 0.88);
      const waist = shape(0.94, 0.11);
      const locks = [face, waist].map(({ pin }) => sourcePoint(...pin, aspect, ratio || aspect, true));
      const state = { ratio, mirror: true, shapes: { face }, others: { 2: { shapes: { waist } } }, locks };
      for (let i = 0; i < 10; i++) {
        for (const next of ratios) {
          reframe(state, aspect, next, !state.mirror);
          const points = projectLocks(state, aspect);
          for (const [id, s] of [face, waist].entries()) {
            const [x, y] = points[id];
            assert.ok(Math.hypot(x - s.pin[0], y - s.pin[1]) < 1e-12);
            assert.equal(outsideCrop(s), x < 0 || x > 1 || y < 0 || y > 1);
          }
        }
      }
      reframe(state, aspect, ratio, true);
      assert.ok(Math.abs(face.pin[0] - 0.07) < 1e-12 && Math.abs(waist.pin[1] - 0.11) < 1e-12);
      assert.equal(waist.radius, 130);
    }
  }
});

test("only centers beyond the crop are suspended, with no automatic or free-mode fallback", () => {
  const shapes = { free: shape(0.1249, 0.4), eyes: shape(0.8751, 0.5), arms: shape(0.8, 0.9) };
  const state = { ratio: 0, mirror: false, shapes, others: {} };
  const map = { eyes: [{ x: 0.3, y: 0.2, rx: 0.1, ry: 0.06 }] };
  reframe(state, 0.75, 9 / 16, false);
  assert.deepEqual(regionsFor("eyes", shapes.eyes, map), []);
  assert.deepEqual(regionsFor("free", shapes.free, map), []);
  assert.deepEqual(neededModels(shapes, "eyes"), []);
  assert.equal(regionsForState(shapes, map).length, 1);
  assert.equal(visibleWarp(shapes.arms), true);
  assert.equal(visibleWarp(shapes.free), false);
  reframe(state, 0.75, 0, false);
  assert.equal(regionsForState(shapes, map).length, 3);
  reframe(state, 0.75, 4 / 3, false);
  assert.equal(visibleWarp(shapes.arms), false);
  assert.equal(regionsForState(shapes, map).length, 2);
});

test("the four exact edges survive repeated ratio changes without clipping or drifting inward", () => {
  const shapes = { face: shape(0, 1), free: shape(1, 0) };
  const state = { ratio: 0, mirror: false, shapes, others: {} };
  for (let i = 0; i < 100; i++) {
    for (const next of ratios.slice(1)) reframe(state, 1024 / 683, next, !state.mirror);
    reframe(state, 1024 / 683, 0, false);
    assert.deepEqual(shapes.face.pin, [0, 1]);
    assert.deepEqual(shapes.free.pin, [1, 0]);
    assert.equal(regionsForState(shapes, {}).length, 2);
  }
});

test("v2 transfers only visible edits and rejects invalid incoming coordinates", () => {
  const base = starterPresets[0];
  const shapes = { face: shape(0.07, 0.5), jaw: shape(0.125, 0.6), hips: shape(0.875, 0.82) };
  const state = { ...settingsFor(base), ratio: 0, mirror: false, shapes, others: {} };
  reframe(state, 0.75, 9 / 16, true);
  const item = makePreset("Frame", state, base);
  assert.deepEqual(item.shapes, { jaw: shape(1, 0.6), hips: shape(0, 0.82) });
  assert.deepEqual(readLink(new URL(linkFor(item, "https://example.org/")).hash), item);
  assert.deepEqual(makePreset("Frame", state, base, false).shapes, {});
  assert.throws(() => parsePreset({ ...item, shapes }));
  reframe(state, 0.75, 0, false);
  assert.ok(makePreset("Frame", state, base).shapes.face);
  for (const pin of [[NaN, 0], [0, Infinity], [-1, 0, 0], ["1", 1]]) {
    shapes.face.pin = pin;
    assert.throws(() => makePreset("Frame", state, base));
  }
});
