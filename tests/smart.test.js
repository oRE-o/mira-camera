import { test } from "node:test";
import assert from "node:assert/strict";
import { autoPart, matteAt, meter } from "../docs/smart.js";
import { locate, parts } from "../docs/regions.js";
test("foreground pixel centers follow crop, flip and non-square output", () => {
  const mask = { width: 4, height: 2, data: new Uint8Array([0, 255, 0, 0, 0, 0, 255, 0]) };
  const original = matteAt(mask, 4, 2, false);
  assert.equal(original(1, 0), 1);
  assert.equal(original(3, 1), 0);
  assert.equal(matteAt(mask, 2, 2, false)(0, 0), 1);
  assert.equal(matteAt(mask, 2, 2, true)(0, 0), 0);
  assert.equal(matteAt(mask, 2, 2, true)(0, 1), 1);
  assert.ok(original(0.5, 0) > 0 && original(0.5, 0) < 1);
});
test("mask assist gets angle and center from eyes even without visible ears or nose", () => {
  const pose = { 2: [0.45, 0.25, 0.99], 5: [0.55, 0.25, 0.99] };
  const map = locate({ pose }, 0.75, true);
  assert.ok(map.face);
  assert.equal(map.eyes.length, 2);
  assert.equal(map.face[0].x, 0.5);
  assert.equal(map.lips, undefined);
  assert.equal(map.nose, undefined);
  pose[2][2] = 0;
  assert.deepEqual(locate({ pose }, 0.75, true), {});
});
test("all one-tap corrections preserve an existing pin and radius", () => {
  for (const key of Object.keys(parts)) {
    const s = autoPart(key, { radius: 83, pin: [0.2, 0.9] });
    assert.deepEqual(s.pin, [0.2, 0.9]);
    assert.equal(s.radius, 83);
    assert.ok(Number.isInteger(s.width) && Number.isInteger(s.height));
  }
});
test("auto color adapts to brightness with bounded corrections", () => {
  assert.ok(meter([30, 30, 30, 255])[0] > 0);
  assert.ok(meter([235, 240, 245, 255])[0] < 0);
  assert.ok(meter([180, 175, 162, 255])[3] < 0);
});
