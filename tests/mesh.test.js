import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMesh, warpMesh } from "../docs/mesh.js";
import { locate, regionsFor } from "../docs/regions.js";

const pose = {
  11: [0.3, 0.24, 1],
  12: [0.7, 0.24, 1],
  13: [0.26, 0.43, 1],
  14: [0.77, 0.42, 1],
  15: [0.25, 0.56, 1],
  16: [0.73, 0.58, 1],
  23: [0.38, 0.58, 1],
  24: [0.62, 0.58, 1],
  25: [0.28, 0.79, 1],
  26: [0.64, 0.78, 1],
  27: [0.33, 0.975, 1],
  28: [0.79, 0.97, 1],
};
const map = locate({ pose }, 0.75);
const W = 480,
  H = 640;
const make = (key, shape = {}, mask = null, subject = map) =>
  regionsFor(key, { width: -45, ...shape }, subject).map((r) => buildMesh(r, W, H, mask));
const pixelGrid = () => ({
  width: W,
  height: H,
  data: Uint8ClampedArray.from({ length: W * H * 4 }, (_, i) =>
    i % 4 === 3 ? 255 : (i * 17 + (i >> 8)) & 255,
  ),
});
const vertex = (m, r, c) => m.vertices[r * m.cols + c];
const signed = (a, b, c, source = false) => {
  const x = source ? "x" : "u",
    y = source ? "y" : "v";
  return (b[x] - a[x]) * (c[y] - a[y]) - (c[x] - a[x]) * (b[y] - a[y]);
};
test("extreme widths, lengths and radii preserve every triangle and weld the outer rim", () => {
  let total = 0;
  for (const k of ["shoulders", "chest", "waist", "hips", "arms", "thighs", "calves"]) {
    for (const width of [-100, 100])
      for (const height of [-100, 100])
        for (const radius of [35, 100, 200]) {
          for (const m of make(k, { width, height, radius })) {
            assert.ok(m.gain > 0 && m.gain <= 1);
            const { indices, vertices, cols, rows } = m;
            assert.equal(indices.length / 3, 448);
            for (let i = 0; i < indices.length; i += 3) {
              const [a, b, c] = indices.slice(i, i + 3).map((j) => vertices[j]);
              assert.ok(signed(a, b, c) >= signed(a, b, c, true) * 0.19999);
              total++;
            }
            for (let r = 0; r < rows; r++)
              for (let c = 0; c < cols; c++) {
                if (r > 0 && c > 0 && r < rows - 1 && c < cols - 1) continue;
                const p = vertex(m, r, c);
                assert.deepEqual([p.x, p.y], [p.u, p.v]);
              }
          }
        }
  }
  assert.equal(total, 53760);
});
test("each bent leg follows its own joint axis, keeping the hip and knee stationary", () => {
  const legs = make("thighs", { width: 88, height: -67 });
  assert.equal(legs.length, 2);
  for (const [i, m] of legs.entries()) {
    for (const [row, k] of [
      [0, 23],
      [16, 25],
    ]) {
      const p = vertex(m, row, 7);
      assert.ok(Math.hypot(p.u - pose[k + i][0] * W, p.v - pose[k + i][1] * H) < 1e-6);
    }
    assert.ok(vertex(m, 8, 3).x !== vertex(m, 8, 3).u);
  }
});
test("the silhouette drives independent left and right control rails", () => {
  const uncovered = locate({ pose: { ...pose, 13: [0, 0, 0], 14: [0, 0, 0] } }, 0.75);
  const [m] = make("waist", {}, (x) => Number(x > 170 && x < 341), uncovered);
  const l = vertex(m, 8, 3),
    r = vertex(m, 8, 11);
  assert.ok(Math.abs(l.x - 170) < 4 && Math.abs(r.x - 341) < 4);
  assert.ok(l.u > l.x && r.u < r.x);
  assert.ok(r.x - r.u > l.u - l.x);
});
test("a crossing forearm anchors the waist cage without locking the opposite flank", () => {
  const crossed = locate({ pose: { ...pose, 13: [0.335, 0.365, 1], 15: [0.335, 0.54, 1] } }, 0.75);
  const [m] = make("waist", {}, null, crossed);
  const near = vertex(m, 8, 3),
    far = vertex(m, 8, 11);
  assert.equal(near.u, near.x);
  assert.ok(Math.abs(far.u - far.x) > 8);
});
test("a zero edit, a zero matte and explicitly pinned locations have stable fallbacks", () => {
  const image = pixelGrid();
  const original = image.data.slice();
  warpMesh(image, make("waist", { width: 0 })[0]);
  assert.deepEqual(image.data, original);
  warpMesh(image, make("waist")[0], () => 0);
  assert.deepEqual(image.data, original);
  assert.equal(make("waist", { pin: [0.5, 0.5] })[0], null);
});
test("a guard protects its half-plane including pixels crossing a triangle edge", () => {
  const image = pixelGrid(),
    before = image.data.slice();
  const region = regionsFor("waist", { width: 75 }, map)[0];
  const mesh = buildMesh(region, W, H, null, (dx) => Number(dx < 0));
  warpMesh(image, mesh);
  let changes = 0;
  for (let i = 0; i < before.length; i += 4) {
    if (before[i] === image.data[i]) continue;
    assert.ok((i / 4) % W < W / 2);
    changes++;
  }
  assert.ok(changes > 1000);
});
import { sourcePoint, projectLocks, protectLocks } from "../docs/anchors.js";
test("photo pins survive crop and mirror, independent of output resolution", () => {
  const original = sourcePoint(0.3, 0.7, 0.75, 1.5, false);
  const state = { ratio: 1.5, mirror: true, locks: [original] };
  const [[x, y, r]] = projectLocks(state, 0.75);
  assert.ok(Math.abs(0.7 - x) < 1e-6 && Math.abs(0.7 - y) < 1e-6);
  assert.equal(r, 0.041);
  assert.deepEqual(
    sourcePoint(x, y, 0.75, 1.5, true).map((k) => k.toFixed(6)),
    original.map((k) => k.toFixed(6)),
  );
  const [full] = projectLocks({ ...state, mirror: false, ratio: 0 }, 0.75);
  assert.equal(full[0], 0.3);
  assert.ok(Math.abs(full[1] - 0.6) < 1e-6);
});
test("a local lock leaves the entire disk byte-identical at full strength", () => {
  const image = pixelGrid(),
    before = image.data.slice();
  const region = regionsFor("waist", { width: 100, height: -85 }, map)[0];
  const pins = [[0.4, region.y, 0.041]];
  const protect = protectLocks(pins, region, W, H);
  const mesh = buildMesh(region, W, H, null, protect);
  warpMesh(image, mesh);
  let changed = 0;
  for (let i = 0; i < before.length; i += 4) {
    const x = (i / 4) % W,
      y = Math.floor(i / 4 / W);
    if (Math.hypot(x - W * 0.4, y - H * region.y) < 0.041 * W) {
      for (let k = 0; k < 4; k++) assert.equal(image.data[i + k], before[i + k]);
    }
    if (image.data[i] !== before[i]) changed++;
  }
  assert.ok(changed > 2000);
});

import { compare } from "../docs/lab/mesh-lab.js";
test("the research fixture measures a held sleeve, optional pin, and moving fabric", () => {
  const [old, modern] = compare(-45);
  assert.equal(old.stats.sleeve, 1085);
  assert.equal(modern.stats.sleeve, 0);
  assert.equal(modern.stats.button, 0);
  assert.ok(modern.stats.subject > 2000);
  assert.equal(compare(-45, false)[1].stats.button, 223);
  assert.deepEqual(compare(0)[1].stats, { sleeve: 0, button: 0, grid: 0, subject: 0 });
});

test("an upper-body crop ignores missing, invisible and invalid hip positions", () => {
  const cropped = { 11: pose[11], 12: pose[12], 13: pose[13], 15: pose[15] };
  const expected = locate({ pose: cropped }, 0.75);
  assert.equal(expected.waist, undefined);
  assert.equal(expected.hips, undefined);
  assert.equal(expected.chest[0].rig.arms.length, 2);
  for (const bad of [
    [0.4, 7, 0.05],
    [NaN, NaN, 1],
    [0.5, Infinity, 1],
  ]) {
    const actual = locate({ pose: { ...cropped, 23: bad, 24: bad } }, 0.75);
    assert.deepEqual(actual, expected);
    for (const k of ["shoulders", "chest", "arms"]) {
      const [m] = make(k, {}, null, actual);
      assert.ok(m.gain > 0 && m.vertices.every((p) => Number.isFinite(p.u + p.v)));
    }
  }
});

test("culling distant sleeves has pixel parity with evaluating every arm segment", () => {
  const crossed = locate(
    { pose: { ...pose, 13: [0.63, 0.39, 1], 15: [0.34, 0.56, 1], 16: [0.31, 0.4, 1] } },
    0.75,
  );
  const [m] = make("waist", { width: 87, height: -57 }, null, crossed);
  const ref = pixelGrid();
  const actual = { ...ref, data: ref.data.slice() };
  const mask = (x, y) => Math.min(1, Math.max(0, (y + 0.25 * x - 309) / 29));
  warpMesh(ref, { ...m, armMask: () => m.armMask(0, 0, W, H) }, mask);
  warpMesh(actual, m, mask);
  assert.ok(actual.data.every((value, i) => ref.data[i] === value));
});
