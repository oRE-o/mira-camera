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
