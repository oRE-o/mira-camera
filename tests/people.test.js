import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoster, pairPeople, focus, portraitLayers } from "../docs/people.js";
import { regionsForState } from "../docs/regions.js";
import { makePreset, cleanBeauty } from "../docs/presets.js";
import { builtins, blank } from "../docs/color.js";

const face = (x) => ({ 1: [x, 0.25, 1], 234: [x - 0.08, 0.23, 1], 454: [x + 0.08, 0.23, 1] });
const pose = (x) => ({ 0: [x, 0.26, 1], 7: [x - 0.09, 0.25, 1], 8: [x + 0.09, 0.25, 1] });
test("opposite orders of face and pose output and an unmatched head", () => {
  const records = pairPeople(
    { face: [face(0.7), face(0.16), face(0.4)], pose: [pose(0.15), pose(0.71), pose(0.94)] },
    0.75,
  );
  assert.deepEqual(
    records.map((p) => [p.face?.[1][0], p.pose?.[0][0]]),
    [
      [0.16, 0.15],
      [0.4, undefined],
      [0.7, 0.71],
      [undefined, 0.94],
    ],
  );
});

test("a still keeps manual edits in order when no people or just some are detected", () => {
  const shape = { width: 24, height: 0, radius: 100 };
  const first = { shapes: { waist: { ...shape, pin: [0.24, 0.3] }, jaw: shape } };
  const state = { target: 2, others: { 1: first }, shapes: { free: shape } };
  const layers = portraitLayers([], state, state, true);
  assert.deepEqual(layers.map((p) => p.id), [1, 2]);
  const regions = layers.flatMap((p) => regionsForState(p.settings.shapes, p.map));
  assert.deepEqual(regions.map((r) => [r.x, r.y]), [[0.24, 0.3], [0.5, 0.5]]);
  const found = [{ id: 2, map: { waist: [{}] } }, { id: 3, map: {} }];
  const preview = { shapes: { eyes: shape } };
  const partial = portraitLayers(found, state, preview, true);
  assert.deepEqual(partial.map((p) => p.id), [1, 2, 3]);
  assert.equal(partial[0].settings, first);
  assert.equal(partial[1].settings, preview);
  assert.equal(partial[1].map, found[0].map);
  assert.equal(partial[2].settings, undefined); // Also retain unedited neighbors as guards.
  assert.deepEqual(portraitLayers(found, state, preview, false), partial.slice(1));
  assert.deepEqual(portraitLayers([], state, state, false), []);
  assert.equal(found.length, 2);
});

const actor = (x, tone) => ({ x, y: 0.3, size: 0.18, colors: [tone, tone, tone] });
test("crossing, order reversal and brief occlusion do not transfer edits to the remaining subject", () => {
  const roster = createRoster();
  const ids = (people) => roster.step(people, true).map((p) => [p.id, p.x]);
  assert.deepEqual(ids([actor(0.2, 180), actor(0.7, 50)]), [
    [1, 0.2],
    [2, 0.7],
  ]);
  assert.deepEqual(ids([actor(0.55, 50), actor(0.44, 180)]), [
    [1, 0.44],
    [2, 0.55],
  ]);
  assert.deepEqual(ids([actor(0.46, 60)]), [[2, 0.46]]);
  assert.deepEqual(ids([actor(0.22, 56), actor(0.73, 178)]), [
    [1, 0.73],
    [2, 0.22],
  ]);
  assert.deepEqual(ids([actor(0.73, 55), actor(0.22, 181)]), [
    [1, 0.22],
    [2, 0.73],
  ]);
  for (let i = 0; i < 22; i++) ids([]);
  assert.deepEqual(ids([actor(0.22, 181)]), [[3, 0.22]]);
});
test("person switch keeps shape and beauty separate and exports no other controls or tracking IDs", () => {
  const s = {
    ...cleanBeauty(),
    target: 1,
    others: {},
    blush: 22,
    shapes: { face: { width: 14, height: 0, radius: 100 } },
    pack: "one",
    strength: 72,
    adjust: [...blank],
    effects: { stars: 45 },
  };
  focus(s, 2);
  assert.deepEqual(s.shapes, {});
  assert.equal(s.blush, 0);
  s.shapes.waist = { width: 25, height: 0, radius: 100 };
  s.blush = 62;
  const item = makePreset("pair", s, builtins[1]);
  assert.equal(item.beauty.blush, 62);
  assert.deepEqual(Object.keys(item.shapes), ["waist"]);
  for (const key of ["pack", "target", "others", "people"]) assert.equal(Object.hasOwn(item, key), false);
  focus(s, 1);
  assert.equal(s.blush, 22);
  assert.equal(s.pack, "one");
  assert.equal(s.shapes.face.width, 14);
  assert.equal(s.effects.stars, 45);
  focus(s, 2);
  assert.equal(s.shapes.waist.width, 25);
});
