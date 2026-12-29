import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoster, projectPeople } from "../docs/people.js";
import { locate, regionsFor } from "../docs/regions.js";
import { reshape } from "../docs/renderer.js";

const aspect = 0.75;
const assist = () => true;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + " differs from " + b);

// Both detectors see a tilted eye line. Give them different estimates for
// the center, roll, eye spacing and head width, in opposite eye orders.
function sample({ x = 0.5, angle = 0, zoom = 1, face = true, tone = 90 } = {}) {
  function point(u, v, confidence = 1) {
    const c = zoom * Math.cos(angle);
    const s = zoom * Math.sin(angle);
    return [x + c * u - s * v, 0.5 + aspect * (s * u + c * v), confidence];
  }
  return {
    x,
    y: 0.5 / aspect,
    size: 0.3 * zoom,
    colors: [tone, tone, tone],
    pose: {
      0: point(0, 0.04),
      2: point(0.075, 0),
      5: point(-0.075, 0),
      7: point(0.14, 0.02),
      8: point(-0.14, 0.02),
    },
    face: face
      ? {
          1: point(0, 0.04, 0),
          33: point(-0.12, -0.05, 0),
          133: point(-0.07, -0.04, 0),
          263: point(0.06, 0, 0),
          362: point(0.01, -0.01, 0),
          234: point(-0.18, 0, 0),
          454: point(0.12, 0, 0),
        }
      : undefined,
  };
}
const project = (people, t, ratio = aspect, mirror = false) =>
  projectPeople(people, aspect, ratio, mirror, assist, t)[0].map;
const poseOnly = (args) => sample({ ...args, face: false });
const step = (roster, row, t) => roster.step([row], true, t, aspect, assist);

function sameGeometry(actual, expected) {
  for (const key of ["face", "eyes"]) {
    assert.equal(actual[key].length, expected[key].length);
    expected[key].forEach((region, i) => {
      for (const prop of ["x", "y", "rx", "ry", "angle"]) close(actual[key][i][prop], region[prop]);
    });
  }
  for (const key of ["jaw", "nose", "lips"]) assert.equal(actual[key], undefined);
}

test("a masked face retains its mesh when only pose eyes remain, through crop and mirror", () => {
  const roster = createRoster();
  const full = step(roster, sample(), 0);
  const fallback = step(roster, poseOnly(), 85);
  for (const ratio of [0.55, aspect, 1, 16 / 9]) {
    for (const mirror of [false, true]) {
      sameGeometry(project(fallback, 85, ratio, mirror), project(full, 0, ratio, mirror));
    }
  }
  function pixels(map) {
    const frame = { width: 240, height: 320, data: new Uint8ClampedArray(240 * 320 * 4) };
    for (let i = 0; i < frame.data.length; i++) frame.data[i] = (i * 17 + (i >> 8)) & 255;
    const [region] = regionsFor("face", { width: -32, height: -32 }, map);
    reshape(frame, region, null, null);
    return Buffer.from(frame.data);
  }
  const reference = pixels(project(full, 0));
  assert.ok(reference.equals(pixels(project(fallback, 85))));
  assert.ok(!reference.equals(pixels(project([poseOnly()], 85))));
});

test("the correction moves and rotates with the current pose instead of pinning the old face", () => {
  const roster = createRoster();
  step(roster, sample(), 0);
  const moved = { x: 0.6, angle: 0.28 };
  const predicted = step(roster, poseOnly(moved), 85);
  for (const mirror of [true, false]) {
    sameGeometry(project(predicted, 85, 1, mirror), project([sample(moved)], 85, 1, mirror));
  }
});

test("small size noise is damped, then the fit fades without new face detections", () => {
  const roster = createRoster();
  const full = project(step(roster, sample(), 0), 0);
  const wobble = project(step(roster, poseOnly({ zoom: 1.05 }), 85), 85);
  assert.ok(wobble.face[0].rx > full.face[0].rx);
  assert.ok(wobble.face[0].rx < full.face[0].rx * 1.02);

  const stable = createRoster();
  step(stable, sample(), 0);
  const fallback = project([poseOnly()], 0);
  const rows = step(stable, poseOnly(), 170);
  sameGeometry(project(rows, 220), full);
  const halfway = project(rows, 350);
  close(halfway.eyes[0].x, (full.eyes[0].x + fallback.eyes[1].x) / 2);
  sameGeometry(project(rows, 480), fallback);
  sameGeometry(project(step(stable, poseOnly(), 510), 510), fallback);
});

test("a missing eye or invalid face point never creates a phantom face or a hidden feature", () => {
  const roster = createRoster();
  step(roster, sample(), 0);
  const partial = poseOnly();
  partial.pose[5][2] = 0.2;
  assert.deepEqual(project(step(roster, partial, 85), 85), {});
  sameGeometry(project(step(roster, poseOnly(), 170), 170), project([poseOnly()], 170));
  const invalid = sample();
  invalid.face[33][0] = Number.NaN;
  sameGeometry(locate(invalid, aspect, true), locate(poseOnly(), aspect, true));
  delete invalid.face[33];
  delete invalid.pose;
  assert.deepEqual(locate(invalid, aspect, true), {});
});

test("a conflicting face and pose cannot train a correction for the next frame", () => {
  for (const wrong of [{ x: 0.68 }, { angle: 1.1 }, { zoom: 1.9 }]) {
    const roster = createRoster();
    step(roster, { ...sample(), face: sample(wrong).face }, 0);
    sameGeometry(project(step(roster, poseOnly(), 85), 85), project([poseOnly()], 85));
  }
});

test("a calibration is local to its owner and cleared on rescan, stills, gaps and implausible changes", () => {
  const roster = createRoster();
  const a = { x: 0.27, tone: 180 };
  const b = { x: 0.73, tone: 30 };
  const onlyFirst = (id) => id === 1;
  roster.step([sample(a), sample(b)], true, 0, aspect, onlyFirst);
  const next = roster.step([poseOnly(b), poseOnly(a)], true, 85, aspect, onlyFirst);
  const both = projectPeople(next, aspect, aspect, false, assist, 85);
  sameGeometry(both[0].map, project([sample(a)], 85));
  sameGeometry(both[1].map, project([poseOnly(b)], 85));
  for (const situation of ["reset", "absent", "disabled", "still", "jump", "turn", "scale", "weak"]) {
    const r = createRoster();
    step(r, sample(), 0);
    if (situation === "reset") r.clearHistory();
    if (situation === "absent") r.step([], true, 85, aspect, assist);
    const row = poseOnly({
      x: situation === "jump" ? 0.68 : 0.5,
      angle: situation === "turn" ? 1.3 : 0,
      zoom: situation === "scale" ? 1.7 : 1,
    });
    if (situation === "weak") row.pose[2][2] = 0.45;
    const lost = r.step([row], situation !== "still", 170, aspect, () => situation !== "disabled");
    sameGeometry(project(lost, 170), project([row], 170));
  }
});
