import { test } from "node:test";
import assert from "node:assert/strict";
import { pair, compareOverlap } from "../docs/lab/overlap.js";
import { createRoster, projectPeople } from "../docs/people.js";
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
function count(group, width, height, mirror, amount, length = 10) {
  const target = group.find((p) => p.id === 1);
  const [region] = regionsFor("waist", { width: amount, height: length }, target.map);
  const before = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < before.length; i++) before[i] = (i * 17 + (i >> 8)) & 255;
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

function actors(confidence) {
  const people = structuredClone(pair).map(({ pose }, i) => ({
    x: i ? 0.71 : 0.31,
    y: 0.16,
    size: 0.13,
    colors: [i ? 160 : 80],
    pose,
  }));
  people[1].pose[13][2] = people[1].pose[15][2] = confidence;
  return people;
}
const project = (tracks, now, mirror = false, ratio = 0.75) =>
  projectPeople(tracks, 0.75, ratio, mirror, undefined, now);
const segments = (tracks, now) => project(tracks, now)[0].map.waist[0].rig.arms.map((arm) => arm.end);

test("live confidence jitter leaves the sleeve still and the selected waist editable", () => {
  const roster = createRoster();
  for (let i = 0; i < 24; i++) {
    const time = i * 85;
    const confidence = i % 2 ? 0.54 : 0.56;
    const frame = actors(confidence);
    if (i % 2) frame.reverse();
    const tracks = roster.step(frame, true, time, 0.75);
    assert.equal(tracks[1].pose[13][2], confidence);
    const projected = project(tracks, time);
    assert.equal(count(projected, 480, 640, false, -45, 0), 0);
    assert.ok(!projected[1].map.arms[0].rig.arms?.length);
    if (i === 23) assert.equal(count(project(tracks, time, true, 1), 360, 360, true, 65), 0);
  }
  const cold = createRoster().step(actors(0.54), true, 0, 0.75);
  assert.equal(count(project(cold, 0), 480, 640, false, -45, 0), 3683);
});

test("weak observations do not refresh the deadline, even between detector results", () => {
  const roster = createRoster();
  const step = (time, confidence) => roster.step(actors(confidence), true, time, 0.75);
  step(0, 0.55);
  assert.deepEqual(segments(step(85, 0.5), 85), [13, 15]);
  assert.deepEqual(segments(step(170, 0.54), 170), [13, 15]);
  const pending = step(255, 0.54);
  assert.deepEqual(segments(pending, 299), [13, 15]);
  assert.deepEqual(segments(pending, 300), []);
  assert.deepEqual(segments(step(340, 0.54), 340), []);
  assert.deepEqual(segments(step(425, 0.56), 425), [13, 15]);
  assert.deepEqual(segments(step(510, 0.49), 510), []);
  assert.deepEqual(segments(step(595, 0.54), 595), []);
});

test("borderline sleeves follow current joints, reject jumps and reacquire fast motion immediately", () => {
  const roster = createRoster();
  const move = (time, offset, confidence) => {
    const frame = actors(confidence);
    frame[1].pose[15][0] += offset;
    return roster.step(frame, true, time, 0.75);
  };
  move(0, 0, 0.56);
  const nearby = move(85, 0.024, 0.54);
  const wrist = project(nearby, 85)[0].map.waist[0].rig.arms[1].axis[1][0];
  assert.ok(wrist > pair[1].pose[15][0]);
  assert.equal(wrist, nearby[1].pose[15][0]);
  // A cumulative drift beyond the limit cannot creep along with the arm.
  assert.deepEqual(segments(move(170, 0.05, 0.54), 170), [13]);
  assert.deepEqual(segments(move(255, 0, 0.54), 255), [13]);
  const clear = move(340, 0.42, 0.95);
  const end = project(clear, 340)[0].map.waist[0].rig.arms[1].axis[1][0];
  assert.ok(Math.abs(end - pair[1].pose[15][0] - 0.42) < 1e-8);
});

test("one invalid wrist sample cannot keep the forearm hidden after it is found again", () => {
  const roster = createRoster();
  const trace = [0.87, 0.95, 0.54, 0.89].map((confidence, i) => {
    const frame = actors(confidence);
    if (i === 1) frame[1].pose[15][0] = Number.NaN;
    return segments(roster.step(frame, true, i * 85, 0.75), i * 85);
  });
  assert.deepEqual(trace, [[13, 15], [13], [13], [13, 15]]);
});

test("sleeve history belongs to one bone of one live person and never to a photo", () => {
  for (const missing of ["arm", "shoulder", "pose", "person", "reset", "still"]) {
    const roster = createRoster();
    roster.step(actors(0.95), true, 0, 0.75);
    const frame = actors(0.54);
    if (missing === "arm") {
      const pose = frame[1].pose;
      pose[14] = pose[13];
      pose[16] = pose[15];
      delete pose[13];
      delete pose[15];
    }
    if (missing === "shoulder") frame[1].pose[12][2] = 0.2;
    if (missing === "pose") delete frame[1].pose;
    if (missing === "person") frame.pop();
    if (missing === "reset") roster.clearSleeves();
    const lost = roster.step(frame, missing !== "still", 85, 0.75);
    assert.deepEqual(segments(lost, 85), [], missing);
    assert.deepEqual(segments(roster.step(actors(0.54), true, 170, 0.75), 170), [], missing);
  }
});
