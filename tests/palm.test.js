import assert from "node:assert/strict";
import { test } from "node:test";
import { comparePalm, gesture } from "../docs/lab/palm.js";
import { createRoster, projectPeople, projectPerson } from "../docs/people.js";
import { regionsFor } from "../docs/regions.js";
import { buildMesh } from "../docs/mesh.js";
import { guard, reshape } from "../docs/renderer.js";

test("a cuff alone leaves the glove distorted while the two branches keep the jacket editable", () => {
  const [old, next] = comparePalm(-45);
  assert.deepEqual(old.stats, { glove: 1051, jacket: 8735 });
  assert.deepEqual(next.stats, { glove: 0, jacket: 6409 });
  for (const width of [-100, 65, 100]) {
    const [a, b] = comparePalm(width);
    assert.ok(a.stats.glove > 1000);
    assert.equal(b.stats.glove, 0);
    assert.ok(b.stats.jacket > 6000);
  }
  for (const panel of comparePalm(0)) assert.deepEqual(panel.stats, { glove: 0, jacket: 0 });
});

function actors(part, neighbor, gap = 50) {
  const item = structuredClone(gesture);
  item.pose[17][1] = (289 + gap / 2) / 640;
  item.pose[19][1] = (289 - gap / 2) / 640;
  const dy = { chest: -75, waist: 0, hips: 83 }[part] / 640;
  for (const id of [13, 15, 17, 19]) item.pose[id][1] += dy;
  if (!neighbor) return [item];
  const target = structuredClone(item);
  for (const id of [13, 15, 17, 19]) delete target.pose[id];
  item.id = 2;
  // The second person's torso can leave the crop while their hand is in it.
  for (const id of [11, 12, 23, 24]) item.pose[id][0] -= 0.48;
  return [item, target];
}

test("a mirrored or cropped view protects both tips even when the hand belongs to a neighbor", () => {
  const h = 480;
  const raw = Uint8ClampedArray.from({ length: 360 * h * 4 }, (_, i) => (i * 17 + (i >> 8)) & 255);
  for (const part of ["waist", "chest", "hips"]) {
    for (const neighbor of [false, true]) {
      const people = actors(part, neighbor);
      const hand = people[0].pose;
      for (const mirror of [false, true]) {
        for (const w of [270, 360]) {
          const group = projectPeople(mirror ? people.slice().reverse() : people, 0.75, w / h, mirror);
          const actor = group.find(({ id }) => id === 1);
          for (const width of [-70, 70]) {
            const frame = { width: w, height: h, data: raw.slice(0, w * h * 4) };
            const [r] = regionsFor(part, { width, height: 25 }, actor.map);
            reshape(frame, r, guard(group, actor, part, r, w, h), null);
            let changed = 0;
            for (let i = 0; i < frame.data.length; i += 4) if (frame.data[i] !== raw[i]) changed++;
            assert.ok(changed > 2000);
            // Measure each tip from the input, independently of mesh geometry.
            for (const id of [17, 19]) {
              const x = Math.round(w / 2 + (hand[id][0] - 0.5) * 360 * (mirror ? -1 : 1));
              const y = Math.round(hand[id][1] * h);
              for (let j = -3; j <= 3; j++)
                for (let k = -3; k <= 3; k++) {
                  if (j * j + k * k > 9) continue;
                  const i = 4 * ((y + j) * w + x + k);
                  assert.equal(frame.data[i], raw[i]);
                  assert.equal(frame.data[i + 1], raw[i + 1]);
                  assert.equal(frame.data[i + 2], raw[i + 2]);
                }
            }
          }
        }
      }
    }
  }
});

test("the hand opens continuously, keeps its owner's scale and leaves manual pins alone", () => {
  const vertices = (gap) => {
    const [friend, target] = actors("waist", true);
    friend.pose[17] = [0.38, (289 + gap / 2) / 640, 0.95];
    friend.pose[19] = [0.38, (289 - gap / 2) / 640, 0.95];
    // Change only the subject's shoulder width. The hand is still sized
    // by the neighbor's 192-pixel span, including its branching threshold.
    target.pose[11][0] -= 0.05;
    target.pose[12][0] += 0.05;
    const [, { map }] = projectPeople([friend, target], 0.75, 0.75, false);
    const [region] = regionsFor("waist", { width: -65 }, map);
    const hand = region.rig.arms.find((b) => b.end === 19);
    assert.equal(!!hand.branch, gap > 192 * 0.08);
    assert.equal(regionsFor("waist", { width: -65, pin: [0.4, 0.5] }, map)[0].rig, undefined);
    return buildMesh(region, 480, 640).vertices;
  };
  const a = vertices(15.359), b = vertices(15.361);
  const shift = a.map((v, i) => Math.hypot(v.u - b[i].u, v.v - b[i].v));
  assert.ok(Math.max(...shift) < 0.005);
  const { map } = projectPerson(gesture, 0.75, 0.75, false);
  assert.ok(!map.arms[0].rig.arms?.length);
});

test("the upper-body crop and both hands use only plausible landmarks", () => {
  const { pose } = structuredClone(gesture);
  delete pose[23];
  delete pose[24];
  const hand = () => projectPerson({ pose }, 0.75, 0.75, false).map.chest[0].rig.arms.find((b) => b.end === 20);
  for (const id of [13, 15, 17, 19]) {
    pose[id + 1] = pose[id];
    delete pose[id];
  }
  assert.ok(hand()?.branch);
  for (const value of [[0.37, 0.49, 0.54], [NaN, 0.48, 1], [0.93, 0.4, 1]]) {
    pose[18] = value;
    assert.equal(hand(), undefined);
  }
  delete pose[18];
  assert.equal(hand(), undefined);
});

test("a weak observation cannot renew a palm after 300 ms or hide large opposite finger movements", () => {
  const roster = createRoster();
  function step(time, confidence, rotate = false) {
    const { pose } = structuredClone(gesture);
    for (const k of [17, 19]) pose[k][2] = confidence;
    if (rotate) [pose[17], pose[19]] = [pose[19], pose[17]];
    return roster.step([{ x: 0.5, y: 0.14, size: 0.12, colors: [80], pose }], true, time, 0.75);
  }
  const palm = (tracks, now) =>
    projectPeople(tracks, 0.75, 0.75, false, undefined, now)[0].map.waist[0].rig.arms.find((s) => s.end === 19);
  assert.ok(palm(step(0, 0.92), 0)?.branch);
  const weak = step(85, 0.53);
  assert.ok(palm(weak, 299)?.branch);
  assert.equal(palm(weak, 300), undefined);
  assert.ok(palm(step(340, 0.91), 340)?.branch);
  assert.equal(palm(step(425, 0.52, true), 425), undefined);
});

test("fabric samples beside the glove retain their orientation at strong adjustments", () => {
  // Red and green encode source x and y. Source coordinates fit in bytes,
  // but keep the bilinear output fractional for a local orientation test.
  const w = 192, h = 256;
  const grid = new Float32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    grid[4 * i] = i % w;
    grid[4 * i + 1] = Math.floor(i / w);
  }
  function folded(region) {
    const cy = Math.floor(region.y * h);
    const data = grid.slice();
    reshape({ width: w, height: h, data }, region, null, null);
    for (let y = cy - 30; y <= cy + 30; y++)
      for (let x = 57; x < 95; x++) {
        const i = 4 * (y * w + x), j = i + 4 * w;
        const area =
          (data[i + 4] - data[i]) * (data[j + 1] - data[i + 1]) -
          (data[i + 5] - data[i + 1]) * (data[j] - data[i]);
        if (!(area > 0)) return true;
      }
    return false;
  }
  let fixedFade = 0;
  for (const part of ["chest", "waist", "hips"]) {
    for (const gap of [10, 25, 50]) {
      const [person] = actors(part, false, gap);
      const { map } = projectPerson(person, 0.75, 0.75, false);
      for (const width of [-100, -80, -45, 0, 40, 65, 100]) {
        for (const height of [-100, -50, 0, 50, 100]) {
          const [r] = regionsFor(part, { width, height }, map);
          // Same hand, but with the original fixed falloff of a sleeve.
          const arms = r.rig.arms.map((bone) => ({ ...bone, palm: false }));
          if (folded({ ...r, rig: { ...r.rig, arms } })) fixedFade++;
          assert.equal(folded(r), false, JSON.stringify({ part, gap, width, height }));
        }
      }
    }
  }
  assert.equal(fixedFade, 30);
});
