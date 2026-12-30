import { test } from "node:test";
import assert from "node:assert/strict";
import { focusView, frameView, moveView } from "../docs/detail-view.js";
import { autoPart } from "../docs/smart.js";
import { regionsFor, shapeDefault } from "../docs/regions.js";

test("focus fits both eyes, including a high, tilted pair on a portrait", () => {
  const boxes = [
    { x: 0.412, y: 0.123, rx: 0.022, ry: 0.015 },
    { x: 0.461, y: 0.112, rx: 0.022, ry: 0.015 },
  ];
  const { x, y, scale } = focusView(boxes, 9 / 16);
  assert.ok(scale > 6 && scale <= 8);
  for (const box of boxes) {
    assert.ok((Math.abs(box.x - x) + box.rx) * scale < 0.5);
    assert.ok((Math.abs(box.y - y) + box.ry * 9 / 16) * scale < 0.5);
  }
  assert.deepEqual(focusView([], 1), { scale: 2, x: 0.5, y: 0.5 });
});

test("pinch and pan anchor the same photo point without showing empty edges", () => {
  const a = { x: 0.32, y: 0.37, span: 64 };
  const b = { x: 0.43, y: 0.55, span: 128 };
  const view = moveView(frameView(1, 0.5, 0.5), a, b);
  assert.equal(view.scale, 2);
  for (const axis of ["x", "y"])
    assert.ok(Math.abs(view[axis] + (b[axis] - 0.5) / view.scale - a[axis]) < 1e-9);
  assert.deepEqual(moveView(view, b, { ...b, x: 2, y: -2 }), { scale: 2, x: 0.25, y: 0.75 });
  assert.deepEqual(moveView(view, b, a), { scale: 1, x: 0.5, y: 0.5 });
});

test("auto preserves existing adjustments and face size composes with legacy width and height", () => {
  const eyes = { ...shapeDefault(), width: -8, tilt: 27, spacing: 7 };
  assert.deepEqual(autoPart("eyes", eyes), { ...eyes, scale: 21 });
  assert.deepEqual(autoPart("eyes", { ...eyes, scale: 9 }), { ...eyes, scale: 9 });
  const face = { ...shapeDefault(), width: -22, height: 7, cheek: -15, pin: [0.4, 0.5] };
  const next = autoPart("face", face);
  assert.deepEqual(next, { ...face, size: -20 });
  for (const [size, w, h] of [[-20, -42, -13], [0, -22, 7], [-98, -100, -91]]) {
    const [result] = regionsFor("face", { ...next, size }, {});
    assert.deepEqual([result.width, result.height], [w, h]);
  }
  const old = { ...face, width: -20, height: -20 };
  assert.deepEqual(autoPart("face", old), old);
});
