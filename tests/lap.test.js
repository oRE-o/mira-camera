import { test } from "node:test";
import assert from "node:assert/strict";
import { compareLap, seated } from "../docs/lab/lap.js";
import { createRoster, projectPeople, projectPerson } from "../docs/people.js";
import { regionsFor } from "../docs/regions.js";
import { reshape } from "../docs/renderer.js";

test("the lap demo keeps the cuff and glove still without freezing the fabric", () => {
  const [before, after] = compareLap(-45);
  assert.deepEqual(before.stats, { sleeve: 1282, glove: 532, leg: 4059 });
  assert.deepEqual(after.stats, { sleeve: 0, glove: 0, leg: 3286 });
  for (const width of [-100, 45, 100]) {
    const [old, next] = compareLap(width);
    assert.ok(old.stats.glove > 400 && old.stats.sleeve > 1000);
    assert.equal(next.stats.glove + next.stats.sleeve, 0);
    assert.ok(next.stats.leg > 2500);
  }
  for (const { stats } of compareLap(0)) assert.deepEqual(stats, { sleeve: 0, glove: 0, leg: 0 });
});

test("both leg tools protect the palm past the wrist across crop, mirror and either slider direction", () => {
  const width = 360, height = 480;
  const raw = Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => (i * 17 + (i >> 8)) & 255);
  for (const part of ["thighs", "calves"]) {
    const actor = structuredClone(seated);
    if (part === "calves") {
      for (const k of [13, 15, 17, 19]) {
        actor.pose[k][0] -= 20 / 480;
        actor.pose[k][1] += 144 / 640;
      }
    }
    for (const w of [width, 270]) {
      for (const mirror of [false, true]) {
        const { map } = projectPerson(actor, 0.75, w / height, mirror);
        for (const amount of [-65, 65]) {
          const frame = { width: w, height, data: raw.slice(0, w * height * 4) };
          const regions = regionsFor(part, { width: amount, height: 22 }, map);
          assert.equal(regions.length, 2);
          for (const region of regions) reshape(frame, region, null, null);
          // Sample a disk separately around the finger midpoint in the
          // source. It is beyond the radius of the forearm capsule.
          const [a, b] = [actor.pose[17], actor.pose[19]];
          const cx = w / 2 + ((a[0] + b[0]) / 2 - 0.5) * width * (mirror ? -1 : 1);
          const cy = ((a[1] + b[1]) / 2) * height;
          let changed = 0, locked = 0;
          for (let y = 0; y < height; y++) {
            for (let x = 0; x < w; x++) {
              const i = 4 * (y * w + x);
              const moved = [0, 1, 2].some((j) => frame.data[i + j] !== raw[i + j]);
              if (moved) changed++;
              if ((x - cx) ** 2 + (y - cy) ** 2 <= 64) {
                locked++;
                assert.equal(moved, false);
              }
            }
          }
          assert.ok(locked >= 190 && changed > 2000);
        }
      }
    }
  }
});

test("other hands protect the leg too, but the person's own arm stays editable", () => {
  const friend = structuredClone(seated);
  friend.id = 2;
  for (const [a, b] of [[13, 14], [15, 16], [17, 18], [19, 20]]) {
    friend.pose[b] = friend.pose[a];
    delete friend.pose[a];
  }
  const [a, b] = projectPeople([seated, friend], 0.75, 0.75, true);
  const ends = (person, part) => person.map[part][0].rig.arms.map((s) => s.end).sort();
  assert.deepEqual(ends(a, "thighs"), [13, 14, 15, 16, 19, 20]);
  assert.deepEqual(ends(b, "calves"), [13, 14, 15, 16, 19, 20]);
  assert.deepEqual(ends(a, "arms"), [14, 16]);
  assert.deepEqual(ends(b, "arms"), [13, 15]);
  assert.deepEqual(ends(a, "waist"), [13, 14, 15, 16, 19, 20]);
  assert.equal(regionsFor("thighs", { width: -30, pin: [0.4, 0.5] }, a.map)[0].rig, undefined);
});

test("unreliable or misplaced fingers never anchor a leg on their own", () => {
  for (const value of [undefined, [0.4, 0.65, 0.54], [NaN, 0.65, 1], [0.98, 0.98, 1]]) {
    const actor = structuredClone(seated);
    if (value) actor.pose[19] = value;
    else delete actor.pose[19];
    const { map } = projectPerson(actor, 0.75, 0.75, false);
    assert.deepEqual(map.thighs[0].rig.arms.map((s) => s.end), [13, 15]);
  }
});

test("a lone live hand tolerates a short confidence dip but expires, moves or disappears", () => {
  const roster = createRoster();
  function step(time, confidence, shift = 0) {
    const { pose } = structuredClone(seated);
    for (const k of [17, 19]) {
      pose[k][2] = confidence;
      pose[k][0] += shift;
    }
    return roster.step([{ x: 0.5, y: 0.2, size: 0.1, colors: [80], pose }], true, time, 0.75);
  }
  function palm(rows, now) {
    const [person] = projectPeople(rows, 0.75, 0.75, false, undefined, now);
    return person.map.thighs[0].rig.arms.find((s) => s.end === 19);
  }
  assert.equal(palm(step(0, 0.54), 0), undefined);
  const start = palm(step(85, 0.61), 85);
  const next = step(170, 0.51, 0.015);
  assert.ok(palm(next, 384).axis[1][0] > start.axis[1][0]);
  assert.equal(palm(next, 385), undefined);
  assert.ok(palm(step(400, 0.93), 400));
  assert.equal(palm(step(485, 0.51, -0.09), 485), undefined);
  assert.ok(palm(step(570, 0.93), 570));
  assert.equal(palm(step(655, 0.49), 655), undefined);
});
