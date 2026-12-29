import { test } from "node:test";
import assert from "node:assert/strict";
import {
  blank,
  parseCube,
  parseLook,
  recipe,
  toCube,
  grade,
  sample,
  matrix,
  builtins,
  recolor,
} from "../docs/color.js";

test("look v1 round trip never carries a photo or body shape", () => {
  const item = recipe("예제", builtins[4].values);
  assert.deepEqual(parseLook(JSON.stringify(item)), item);
  for (const extra of [
    { version: 2 },
    { values: [1, 2, 3] },
    { values: [0, 0, 0, 0, 0, -1] },
    { values: [0, 0, 101, 0, 0, 0] },
    { name: "<img>" },
    { photo: "oops" },
  ])
    assert.throws(() => parseLook(JSON.stringify({ ...item, ...extra })));
});
test("trilinear interpolation preserves RGB order on edges and between cells", () => {
  const table = parseCube(toCube(recipe("identity", blank), 2));
  for (const color of [
    [0, 0, 0],
    [255, 155, 33],
    [1, 2, 3],
    [255, 0, 0],
    [255, 255, 255],
  ]) {
    const actual = [];
    sample(table, ...color, actual);
    actual.forEach((v, i) => {
      assert.ok(Math.abs(v - color[i]) < 0.001);
    });
  }
});
test("reject files with incomplete, invalid or excessive data", () => {
  const cube = toCube(recipe("test", blank), 2);
  for (const data of [
    "abc",
    cube.replace("SIZE 2", "SIZE 1000"),
    cube.replace("MIN 0", "MIN -1"),
    cube + "0 0 0",
    cube.slice(0, -30),
    cube.replace("1.000000", "NaN"),
  ]) {
    assert.throws(() => parseCube(data));
  }
});
test("17 point CUBE matches the source at lattice points", () => {
  for (const look of builtins) {
    const cube = parseCube(toCube(look));
    for (const rgb of [
      [0, 0, 0],
      [127.5, 63.75, 255],
      [255, 0, 0],
      [255, 255, 255],
    ]) {
      const actual = [],
        expected = [];
      sample(cube, ...rgb, actual);
      grade(...rgb, matrix(look.values), expected);
      actual.forEach((v, i) => {
        assert.ok(Math.abs(v - expected[i]) < 0.001);
      });
    }
  }
});
test("zero strength and default adjustments preserve pixels", () => {
  const d = new Uint8ClampedArray([0, 10, 200, 255, 243, 32, 65, 128]);
  const copy = d.slice();
  recolor(d, builtins[5], 0);
  assert.deepEqual(d, copy);
});

// The scalar reference intentionally runs both operations, even at zero
// strength. Store RGB only once to preserve the clamping and rounding order.
function reference(input, look, strength, adjust, glow) {
  const out = input.slice();
  const m = matrix(look.values || blank);
  const q = matrix(adjust);
  const t = strength / 100;
  const p = [];
  for (let i = 0; i < input.length; i += 4) {
    const r = input[i],
      g = input[i + 1],
      b = input[i + 2];
    if (look.table) sample(look, r, g, b, p);
    else grade(r, g, b, m, p);
    grade(r + (p[0] - r) * t, g + (p[1] - g) * t, b + (p[2] - b) * t, q, p);
    for (let c = 0; c < 3; c++) out[i + c] = p[c] + glow * 0.000008 * p[c] * (255 - p[c]);
  }
  return out;
}

const ramp = Uint8ClampedArray.from({ length: 256 * 4 }, (_, i) => {
  const v = i >> 2;
  return [v, 255 - v, (v * 179) % 256, (v * 47) % 256][i % 4];
});
const custom = [-24, 62, 75, -42, 95, 16];

function verify(input, look, strength, adjust = blank, glow = 0) {
  const actual = input.slice();
  recolor(actual, look, strength, adjust, glow);
  assert.deepEqual(actual, reference(input, look, strength, adjust, glow));
}

test("the camera path matches two scalar grades including clipping, intensity, glow and alpha", () => {
  for (const look of [...builtins, { values: blank }, { values: [100, -100, 100, 100, -100, 100] }]) {
    for (const t of [0, 1, 75, 99, 100]) {
      verify(ramp, look, t);
      verify(ramp, look, t, blank, 100);
      verify(ramp, look, t, custom, 36);
    }
  }
});

test("byte grid matches fractional CUBE sampling after size changes and replacement of the same size", () => {
  let seed = 42;
  for (const size of [2, 17, 65, 3, 3, 33, 17, 2]) {
    const table = Float32Array.from({ length: 3 * size ** 3 }, () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return (seed / 2 ** 32) * 255;
    });
    const look = { size, table };
    verify(ramp, look, 0, custom);
    verify(ramp, look, 100);
    verify(ramp, look, 72, custom, 51);
    verify([0.5, 127.5, 254.1, 88], look, 70, custom, 15);
    table.fill(17);
    verify(ramp, look, 100);
  }
});

test("a disabled CUBE skips interpolation and still allows adjustments", () => {
  const look = { size: 17, table: new Proxy([], { get: () => assert.fail("read disabled CUBE") }) };
  const actual = ramp.slice();
  recolor(actual, look, 0, custom, 81);
  assert.deepEqual(actual, reference(ramp, builtins[2], 0, custom, 81));
});
