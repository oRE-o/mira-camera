import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMesh } from "../docs/mesh.js";
import { controls, detailFields } from "../docs/sculpt.js";
import { locate, regionsFor, shapeDefault, neededModels, parts, visibleWarp } from "../docs/regions.js";
import { cleanBeauty, makePreset, parsePreset, readLink, linkFor } from "../docs/presets.js";
import { catalog } from "../docs/locale.js";
import { icon } from "../docs/icons.js";
import { blank } from "../docs/color.js";
import { eyeProfile } from "../docs/eyes.js";
import { reshape } from "../docs/renderer.js";

const W = 600,
  H = 800;
const shape = (fields) => ({ ...shapeDefault(), ...fields });
const meshes = (part, fields, map) =>
  regionsFor(part, shape(fields), map).map((region) => buildMesh(region, W, H));
const at = (mesh, y = 0, x = 0) => mesh.vertices[(8 + y) * mesh.cols + 7 + x];

test("all semantic dials have translations, icons and a working mesh displacement", () => {
  assert.deepEqual(Object.keys(controls), Object.keys(parts));
  for (const [part, dials] of Object.entries(controls)) {
    const box = { x: 0.5, y: 0.4, angle: 0, rx: 0.17, ry: 0.15, rig: { key: part, outward: 1 } };
    const map = { [part]: [box] };
    const signatures = new Set();
    for (const [key, label] of Object.entries(dials)) {
      assert.ok(catalog.has(label), label);
      assert.doesNotMatch(icon(key === "scale" ? "size" : key), /undefined/);
      if (part === "free") continue;
      const fields = { [key]: 56 };
      assert.ok(visibleWarp(shape(fields)), label);
      const [mesh] = meshes(part, fields, map);
      const displacement = mesh.vertices.map(({ dx, dy }) => [dx, dy]);
      assert.ok(
        displacement.some(([x, y]) => Math.hypot(x, y) > 0.1),
        label,
      );
      const signature = JSON.stringify(displacement);
      assert.ok(!signatures.has(signature), label);
      signatures.add(signature);
    }
  }
});

test("spacing and tilt follow a rotated face, even for reversed detector order and a mask", () => {
  for (const direction of [-1, 1]) {
    const pose = {
      2: [0.5 + direction * 0.1, 0.4 + direction * 0.045, 1],
      5: [0.5 - direction * 0.1, 0.4 - direction * 0.045, 1],
    };
    const map = locate({ pose }, W / H, true);
    const spacing = meshes("eyes", { spacing: 70 }, map);
    assert.equal(spacing.length, 2);
    for (const i of [0, 1]) {
      const sign = i === 0 ? direction : -direction;
      const center = at(spacing[i]);
      assert.ok(center.dx * sign > 2);
      assert.ok(Math.abs(center.dy / center.dx - 0.6) < 1e-9);
      const tilt = meshes("eyes", { tilt: 60 }, map)[i];
      assert.ok(at(tilt, 0, sign * 4).dy < -2);
      assert.equal(at(tilt, 0, -sign * 4).dy, 0);
      assert.equal(at(tilt).dy, 0);
      const lift = at(meshes("eyes", { lift: 50 }, map)[i]);
      assert.ok(lift.dy < -2);
      assert.ok(Math.abs(lift.dx / lift.dy + 0.6) < 1e-9);
    }
  }
});

test("iris-aware width and opening damp pupil stretch, size still scales both axes", () => {
  const f = {
    33: [0.35, 0.3],
    133: [0.45, 0.3],
    263: [0.65, 0.3],
    362: [0.55, 0.3],
    159: [0.4, 0.285],
    145: [0.4, 0.315],
    469: [0.425, 0.3],
    470: [0.4, 0.275],
    471: [0.375, 0.3],
    472: [0.4, 0.325],
  };
  const iris = eyeProfile(f, 1, [0.4, 0.3], 0, 0.45);
  assert.equal(iris.openness, 1);
  assert.equal(eyeProfile(f, 1, [0.6, 0.3], 0, 0.45), undefined);
  assert.equal(eyeProfile({ ...f, 471: [NaN, NaN] }, 1, [0.4, 0.3], 0, 0.45), undefined);
  const map = locate({ face: f }, 1, true);
  const [left, right] = meshes("eyes", { width: 40, height: 40 }, map);
  assert.ok(at(left, 0, 1).dx < at(right, 0, 1).dx * 0.2);
  assert.ok(at(left, 1, 0).dy < at(right, 1, 0).dy * 0.4);
  assert.ok(at(left, 0, 4).dx > at(right, 0, 4).dx * 0.95);
  const [scaled] = meshes("eyes", { scale: 40 }, map);
  const p = at(scaled, 1, 1);
  assert.ok(Math.abs(p.dx / (p.x - scaled.cx) - p.dy / (p.y - scaled.cy)) < 1e-9);
});

test("combined extremes keep the boundary welded and the area of each triangle positive", () => {
  for (const [part, dials] of Object.entries(controls)) {
    if (part === "free") continue;
    const map = {
      [part]: [{ x: 0.45, y: 0.4, angle: 0.31, rx: 0.12, ry: 0.16, rig: { key: part, outward: -1 } }],
    };
    for (const radius of [35, 100, 200]) {
      for (const sign of [-1, 1]) {
        const amount = Object.fromEntries(Object.keys(dials).map((key) => [key, sign * 100]));
        const [m] = meshes(part, { ...amount, radius }, map);
        assert.ok(m.gain > 0 && m.gain <= 1);
        for (let k = 0; k < m.indices.length; k += 3) {
          const [a, b, c] = m.indices.slice(k, k + 3).map((i) => m.vertices[i]);
          const rest = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
          const area = (b.u - a.u) * (c.v - a.v) - (b.v - a.v) * (c.u - a.u);
          assert.ok(area >= rest * 0.1999 && rest > 0, part);
        }
        for (const [i, v] of m.vertices.entries())
          if (i < m.cols || i >= m.cols * (m.rows - 1) || i % m.cols === 0 || i % m.cols === m.cols - 1)
            assert.ok(v.x === v.u && v.y === v.v, part);
      }
    }
  }
});

test("detail-only edits trigger the right models and survive strict v2 link and file validation", () => {
  const shapes = {
    face: shape({ size: -8, width: -14, height: 5 }),
    eyes: shape({ tilt: -22, spacing: 9, scale: 7 }),
    lips: shape({ smile: 16 }),
    waist: shape({ curve: 8 }),
  };
  assert.deepEqual(neededModels(shapes), ["face", "pose"]);
  const state = { ...cleanBeauty(), shapes, effects: {}, strength: 70, adjust: blank };
  const data = makePreset("Mira", state, { values: blank });
  const received = readLink(new URL(linkFor(data, "https://example.org/")).hash);
  assert.deepEqual(parsePreset(received).settings.shapes, shapes);
  assert.deepEqual(makePreset("Mira", state, { values: blank }, false).shapes, {});
  for (const invalid of [
    { smile: 12 },
    { tilt: null },
    { iris: [1, 2] },
    { scale: 101 },
    { spacing: 0.5 },
    { lift: "10" },
  ])
    assert.throws(() => parsePreset({ ...data, shapes: { eyes: shape(invalid) } }));
  assert.deepEqual(detailFields("eyes", shape({ width: 12 })), []);
  const old = { eyes: shape({ width: 12, height: -2 }) };
  assert.deepEqual(parsePreset({ ...data, shapes: old }).settings.shapes, old);
});

test("single-eye manual placement works without a tracker and respects a locked region", () => {
  const [r] = regionsFor("eyes", shape({ pin: [0.42, 0.41], scale: 55, lift: -18 }), {});
  const data = Uint8ClampedArray.from({ length: 160 * 200 * 4 }, (_, i) => i % 251);
  const frame = { width: 160, height: 200, data: data.slice() };
  reshape(frame, r, () => 0);
  assert.deepEqual(frame.data, data);
  reshape(frame, r);
  assert.notDeepEqual(frame.data, data);
});
