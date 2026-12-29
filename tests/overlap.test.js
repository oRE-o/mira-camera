import { test } from "node:test";
import assert from "node:assert/strict";
import { pair, compareOverlap } from "../docs/lab/overlap.js";
import { projectPeople } from "../docs/people.js";
import { guard, reshape } from "../docs/renderer.js";
import { regionsFor } from "../docs/regions.js";

test("the group demo keeps the crossing sleeve while the selected shirt moves", () => {
  const [baseline, result] = compareOverlap(-45);
  assert.equal(baseline.stats.sleeve, 1460);
  assert.deepEqual(result.stats, { sleeve: 0, subject: 3214 });
  for (const amount of [-100, 45, 100]) {
    const [before, after] = compareOverlap(amount);
    assert.ok(before.stats.sleeve > 1000);
    assert.equal(after.stats.sleeve, 0);
    assert.ok(after.stats.subject > 1000);
  }
  for (const panel of compareOverlap(0)) assert.deepEqual(panel.stats, { sleeve: 0, subject: 0 });
});

// Independently project a capsule around the known elbow and wrist in the
// original photograph. Its radius depends on the arm's owner, not the target.
function count(group, width, height, mirror, amount) {
  const target = group.find((p) => p.id === 1);
  const [region] = regionsFor("waist", { width: amount, height: 10 }, target.map);
  const before = Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => (i * 17 + (i >> 8)) & 255);
  const frame = { width, height, data: before.slice() };
  reshape(frame, region, guard(group, target, "waist", region, width, height), null);
  const scale = Math.max(width / 480, height / 640);
  const [[ax, ay], [bx, by]] = [13, 15].map((i) => {
    const [x, y] = pair[1].pose[i];
    return [width / 2 + (mirror ? -1 : 1) * (x - 0.5) * 480 * scale, height / 2 + (y - 0.5) * 640 * scale];
  });
  const dx = bx - ax,
    dy = by - ay;
  let sleeve = 0,
    changed = 0,
    covered = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      const moved =
        frame.data[i] !== before[i] ||
        frame.data[i + 1] !== before[i + 1] ||
        frame.data[i + 2] !== before[i + 2];
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
      if (d <= 0.08 * 0.36 * 480 * scale) {
        covered++;
        if (moved) sleeve++;
      } else if (moved) changed++;
    }
  assert.ok(covered > 1400 && changed > 1000);
  return sleeve;
}

test("mirror, crop, reversed detections and both slider directions protect the same arm", () => {
  const original = structuredClone(pair);
  for (const [w, h] of [
    [480, 640],
    [360, 360],
    [192, 640],
  ]) {
    for (const mirror of [true, false]) {
      const group = projectPeople([pair[1], pair[0]], 0.75, w / h, mirror);
      if (w === 192) assert.equal(group[0].map.waist, undefined);
      for (const amount of [-65, 65]) assert.equal(count(group, w, h, mirror, amount), 0);
    }
  }
  assert.deepEqual(pair, original);
});

test("low-confidence elbows do not pin another person or carry over to the next frame", () => {
  const uncertain = structuredClone(pair);
  uncertain[1].pose[13][2] = 0.51;
  const known = projectPeople(pair, 0.75, 0.75, false);
  const lost = projectPeople(uncertain, 0.75, 0.75, false);
  const recovered = projectPeople(pair, 0.75, 0.75, false);
  assert.equal(count(known, 480, 640, false, -45), 0);
  assert.ok(count(lost, 480, 640, false, -45) > 2000);
  assert.equal(count(recovered, 480, 640, false, -45), 0);
});

test("switching to the friend allows their own arm to be edited", () => {
  const group = projectPeople(pair, 0.75, 0.75, false);
  const owner = group[1];
  const [arm] = regionsFor("arms", { width: 60 }, owner.map);
  assert.ok(!arm.rig.arms?.length);
  const width = 480,
    height = 640;
  const before = Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => i % 255);
  const frame = { width, height, data: before.slice() };
  reshape(frame, arm, guard(group, owner, "arms", arm, width, height), null);
  let changed = 0;
  for (let i = 0; i < before.length; i += 4) if (before[i] !== frame.data[i]) changed++;
  assert.ok(changed > 400);
});
