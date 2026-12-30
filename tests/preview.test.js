import assert from "node:assert/strict";
import { test } from "node:test";
import { blank, builtins } from "../docs/color.js";
import { draw } from "../docs/renderer.js";
import { locate } from "../docs/regions.js";

const map = locate(
  { pose: { 11: [0.3, 0.24, 1], 12: [0.7, 0.24, 1], 23: [0.38, 0.58, 1], 24: [0.62, 0.58, 1] } },
  0.75,
);
const shape = { width: -24, height: 0 };
function transfers(settings, look = builtins[0], group = null) {
  const calls = [];
  const frame = { width: 96, height: 128, data: new Uint8ClampedArray(96 * 128 * 4) };
  const ctx = {
    save() {},
    fillRect() {},
    drawImage() {},
    restore() {},
    getImageData() {
      calls.push("read");
      return frame;
    },
    putImageData(data) {
      assert.equal(data, frame);
      calls.push("write");
    },
  };
  const canvas = { ...frame, getContext: () => ctx };
  const state = { strength: 0, shapes: {}, effects: {}, ...settings };
  draw(canvas, frame, state, look, false, 720, map, group);
  return calls;
}

test("neutral and pending camera frames avoid both canvas transfers", () => {
  assert.deepEqual(transfers({}), []);
  assert.deepEqual(transfers({ glow: 17, soft: 60 }), []); // Never blur a scene while waiting for a face.
  assert.deepEqual(transfers({ strength: 100 }, { values: blank }), []);
  assert.deepEqual(transfers({ shapes: { face: shape } }), []); // No face detected.
  assert.deepEqual(transfers({ shapes: { waist: shape } }, builtins[0], []), []); // Still awaiting mask.
});

test("active meshes and color share a single full-frame read and write", () => {
  const one = ["read", "write"];
  for (const settings of [
    { strength: 75 },
    { adjust: [0, -2, 0, 0, 0, 0] },
    { shapes: { waist: shape } },
    { shapes: { chest: shape, waist: shape }, strength: 60 },
  ])
    assert.deepEqual(transfers(settings), one);
  const person = { settings: { shapes: { waist: shape } }, map };
  assert.deepEqual(transfers({}, builtins[0], [person, { ...person }]), one);
});
