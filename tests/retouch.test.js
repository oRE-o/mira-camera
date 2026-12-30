import { test } from "node:test";
import assert from "node:assert/strict";
import { retouch, skinPatch } from "../docs/retouch.js";
import { guard } from "../docs/renderer.js";
const face = { x: 0.5, y: 0.5, rx: 0.45, ry: 0.5, angle: 0 };
const map = {
  face: [face],
  eyes: [
    { x: 0.38, y: 0.43 },
    { x: 0.62, y: 0.43 },
  ],
  lips: [{ x: 0.5, y: 0.65 }],
};
const size = 256;
const box = skinPatch(face, size, size);
function trial(settings, protect, shade = (x, y) => 130 + ((x + y) % 2 ? -10 : 10)) {
  const { left, top, width, height } = box;
  const index = (x, y) => 4 * ((y - top) * width + x - left);
  const rgb = new Uint8ClampedArray(width * height * 4);
  for (let y = top; y < top + height; y++)
    for (let x = left; x < left + width; x++) {
      const v = shade(x, y);
      rgb.set([v + 12, v, v - 8, 255], index(x, y));
    }
  const before = rgb.slice();
  retouch(rgb, box, map, settings, protect);
  const pixel = (x, y) => rgb[index(x, y) + 1];
  return { before, rgb, pixel, delta: (x, y) => Math.abs(pixel(x, y) - before[index(x, y) + 1]) };
}
test("smoothing damps low contrast texture but preserves eyes, lips, alpha and background", () => {
  const { delta, rgb } = trial({ soft: 85 });
  assert.ok(delta(100, 139) >= 5);
  for (const [x, y] of [
    [98, 110],
    [158, 110],
    [128, 166],
    [42, 128],
    [118, 39],
  ])
    assert.equal(delta(x, y), 0);
  for (let i = 3; i < rgb.length; i += 4) assert.equal(rgb[i], 255);
  const flat = trial({ soft: 100 }, null, () => 155);
  assert.deepEqual(flat.rgb, flat.before);
  const edge = trial({ soft: 100 }, null, (x) => (x >= 128 ? 224 : 20));
  assert.ok(edge.delta(127, 140) <= 4 && edge.delta(128, 140) <= 4);
});
test("masked lower face, adjacent person and contour boundaries stay outside the active area", () => {
  const masked = trial({ glow: 65, soft: 72, maskAssist: true });
  assert.equal(masked.delta(111, 146), 0);
  assert.ok(masked.delta(128, 85) > 0);
  const owner = { map },
    neighbor = { map: { face: [{ ...face, x: 0.7 }] } };
  const visible = trial({ glow: 80 }, guard([owner, neighbor], owner, "face", face, size, size));
  assert.equal(visible.delta(163, 133), 0);
  assert.ok(visible.delta(98, 133) > 0);
  face.rig = {
    outline: [
      [0.32, 0.35],
      [0.4, 0.3],
      [0.5, 0.3],
      [0.6, 0.3],
      [0.6, 0.5],
      [0.6, 0.75],
      [0.43, 0.72],
      [0.32, 0.64],
    ],
  };
  const clipped = trial({ soft: 90, glow: 30 });
  assert.equal(clipped.delta(164, 134), 0);
  assert.ok(clipped.delta(121, 135) > 0);
  delete face.rig;
});
