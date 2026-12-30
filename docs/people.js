// Session-local numbering. Nothing here is written to presets, files or storage.
import { armThreshold, bodyFrame, locate, protectsLimb } from "./regions.js?v=900";
import { matchEyes } from "./eyes.js?v=900";
const noAssist = () => false;
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Find the lowest-cost one-to-one assignment, including unmatched rows.
// At most four detections. Do not assume a stable model output order.
function assign(rows, cols, cost, skip) {
  const scores = rows.map((row) => cols.map((col) => cost(row, col)));
  let best = Infinity,
    answer = [];
  const chosen = [],
    used = new Set();
  function walk(i, total) {
    if (total >= best) return;
    if (i === rows.length) {
      best = total;
      answer = [...chosen];
      return;
    }
    for (let j = 0; j < cols.length; j++) {
      if (used.has(j) || scores[i][j] >= skip) continue;
      used.add(j);
      chosen.push(j);
      walk(i + 1, total + scores[i][j]);
      chosen.pop();
      used.delete(j);
    }
    chosen.push(-1);
    walk(i + 1, total + skip);
    chosen.pop();
  }
  walk(0, 0);
  return answer;
}
function head(points, isFace, aspect) {
  const [x, y] = points[isFace ? 1 : 0],
    l = points[isFace ? 234 : 7],
    r = points[isFace ? 454 : 8];
  return { x, y: y / aspect, size: Math.max(0.035, Math.hypot(l[0] - r[0], (l[1] - r[1]) / aspect)) };
}
export function pairPeople({ face = [], pose = [] }, aspect) {
  const faces = (face || []).map((f) => ({ ...head(f, true, aspect), face: f }));
  const bodies = (pose || []).map((p) => ({ ...head(p, false, aspect), pose: p }));
  const match = assign(faces, bodies, (a, b) => gap(a, b) / Math.max(a.size, b.size), 0.68);
  const people = faces.map((f, i) => ({ ...f, pose: bodies[match[i]]?.pose }));
  for (const [i, p] of bodies.entries()) {
    if (match.includes(i) || people.some((f) => gap(p, f) < 0.48 * Math.max(p.size, f.size))) continue;
    people.push(p);
  }
  return people.sort((a, b) => a.x - b.x).slice(0, 4);
}
// Sample only low-resolution wardrobe and hair colours on the unprocessed frame.
// This helps disambiguate crossings without saving images or facial descriptors.
export function palette(ctx, p) {
  const { width: w, height: h } = ctx.canvas;
  const colors = [];
  for (const [u, v] of [
    [-0.58, -0.18],
    [0.58, -0.18],
    [0, -0.79],
    [0, 1.09],
    [-0.44, 1.35],
    [0.44, 1.35],
  ]) {
    const s = Math.min(w, h, Math.max(2, Math.round(w * p.size * 0.24)));
    const x = Math.max(0, Math.min(w - s, Math.round((p.x + u * p.size) * w - s / 2)));
    const y = Math.max(0, Math.min(h - s, Math.round((p.y + v * p.size) * w - s / 2)));
    const { data } = ctx.getImageData(x, y, s, s);
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let i = c; i < data.length; i += 4) sum += data[i];
      colors.push(sum / (s * s));
    }
  }
  return colors;
}
function distance(a, b) {
  return a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
}
function score(a, b) {
  const scale = Math.max(0.09, a.size, b.size);
  const d = gap({ x: a.x + a.vx, y: a.y + a.vy }, b);
  const tone = distance(a.colors, b.colors);
  const size = Math.abs(Math.log(a.size / b.size));
  if (size > 1.12 || (d > Math.max(0.14, scale * 1.5) && tone > 35)) return Infinity;
  if (a.misses > 7 && (tone > 30 || d > scale * 1.3)) return Infinity;
  return (
    Math.min(d / scale, 1.2) * 0.48 +
    Math.min(1, d) * 0.31 +
    tone / 68 +
    size * 0.24 +
    Math.min(a.misses, 3) * 0.03
  );
}
function smooth(now, old) {
  if (!now || !old) return;
  for (const [key, cur] of Object.entries(now)) {
    const prev = old[key];
    // One invalid sample must not poison every subsequent valid position.
    if (!prev || !Number.isFinite(prev[0]) || !Number.isFinite(prev[1])) continue;
    const k = Math.min(1, 0.36 + Math.hypot(prev[0] - cur[0], prev[1] - cur[1]) * 9);
    for (let j = 0; j < 2; j++) cur[j] = prev[j] + k * (cur[j] - prev[j]);
  }
}

// Keep a borderline sleeve eligible only while it stays near the last
// confident observation. Compare raw joints before smoothing, in source
// width units. Weak observations never extend the deadline.
function recentSleeves(pose, previous, sampledAt, aspect) {
  const frame = bodyFrame(pose, aspect);
  if (!frame) return;
  const sleeves = {};
  for (const { end, axis, tips, confidence, span } of [...frame.arms, ...frame.hands]) {
    if (confidence >= armThreshold) {
      sleeves[end] = { axis, tips, span, until: sampledAt + 300 };
      continue;
    }
    const last = previous?.[end];
    if (!last || confidence < 0.5 || sampledAt >= last.until) continue;
    const limit = 0.12 * Math.min(last.span, span);
    // Opposite finger movements can leave the midpoint unchanged.
    const close = (a, b) => a.every(([x, y], i) => Math.hypot(x - b[i][0], y - b[i][1]) <= limit);
    if (close(axis, last.axis) && (!tips || close(tips, last.tips))) sleeves[end] = last;
  }
  return sleeves;
}

export function createRoster() {
  let tracks = [],
    counter = 0;
  return {
    clearHistory() {
      for (const track of tracks) {
        track.sleeves = undefined;
        track.eyeFit = undefined;
      }
    },
    step(detections, live, sampledAt = performance.now(), aspect = 1, assist = noAssist) {
      const assignments = assign(detections, tracks, (d, t) => score(t, d), 1.36);
      const visible = [];
      for (const [index, p] of detections.entries()) {
        const prev = tracks[assignments[index]];
        const continuous = live && prev && !prev.misses && gap(p, prev) < 0.19;
        const sleeves = live
          ? recentSleeves(p.pose, continuous ? prev.sleeves : undefined, sampledAt, aspect)
          : undefined;
        if (continuous) {
          smooth(p.face, prev.face);
          smooth(p.pose, prev.pose);
        }
        const id = prev?.id || ++counter;
        const eyeFit =
          live && assist(id) ? matchEyes(p, continuous ? prev.eyeFit : undefined, aspect, sampledAt) : undefined;
        visible.push({
          ...p,
          sleeves,
          eyeFit,
          id,
          misses: 0,
          colors: continuous ? p.colors.map((c, i) => 0.65 * prev.colors[i] + 0.35 * c) : p.colors,
          vx: continuous ? (p.x - prev.x) * 0.7 : 0,
          vy: continuous ? (p.y - prev.y) * 0.7 : 0,
        });
      }
      // Re-identification only needs the head position, size and palette.
      // Drop landmark and calibration history on the first missed sample.
      const absent = tracks
        .filter((t, j) => !assignments.includes(j) && t.misses < 18)
        .map(({ id, x, y, size, colors, misses }) => ({ id, x, y, size, colors, misses: misses + 1, vx: 0, vy: 0 }));
      tracks = [...visible, ...absent.slice(0, 4)];
      return visible.sort((a, b) => a.id - b.id);
    },
  };
}
// Model coordinates are always relative to the uncropped, unmirrored source.
// Re-projecting makes crop, undo and mirror independent of detection order.
export function projectPeople(people, aspect, ratio, mirror, assist = noAssist, now = performance.now()) {
  const sx = Math.max(1, aspect / ratio),
    sy = Math.max(1, ratio / aspect);
  function project(points) {
    if (!points) return;
    return Object.fromEntries(
      Object.entries(points).map(([k, [x, y, vis]]) => [
        k,
        [0.5 + (x - 0.5) * sx * (mirror ? -1 : 1), 0.5 + (y - 0.5) * sy, vis],
      ]),
    );
  }
  const projected = people.map(({ id, face, pose, sleeves, eyeFit }) => {
    const points = project(pose);
    return { id, face: project(face), pose: points, sleeves, eyeFit, frame: bodyFrame(points, ratio) };
  });
  // A half-plane between waists can't protect a hand reaching across it.
  // Use the current projected axis, never the cached positions. No depth
  // ordering is inferred. A slow detector cannot renew a weak observation.
  return projected.map((person) => {
    const otherArms = [],
      otherHands = [];
    if (person.frame && projected.length > 1) {
      for (const other of projected) {
        if (other.id === person.id || !other.frame) continue;
        for (const arm of other.frame.arms)
          if (protectsLimb(arm, other.sleeves, now)) otherArms.push(arm);
        for (const hand of other.frame.hands)
          if (protectsLimb(hand, other.sleeves, now)) otherHands.push(hand);
      }
    }
    const map = locate({ ...person, otherArms, otherHands, mirror, now }, ratio, assist(person.id));
    return { id: person.id, map, anchor: map.face?.[0] || map.shoulders?.[0] };
  });
}

export function projectPerson(person, aspect, ratio, mirror, maskAssist = false) {
  return projectPeople([person], aspect, ratio, mirror, () => maskAssist)[0];
}

// The screen edits the active person's controls. Park all other controls in
// the same undo snapshot, outside the preset's explicit export allowlist.
export function personal(state) {
  const { shapes, soft, glow, blush, glitter, pack, maskAssist, iris = 0, lens = "frost" } = state;
  const {paint = null, lashes = 0, lipTint = 0} = state;
  return { shapes, soft, glow, blush, glitter, pack, iris, lens, paint, lashes, lipTint, ...(maskAssist === undefined ? {} : { maskAssist }) };
}
export function focus(state, id) {
  if (state.target === id) return;
  state.others[state.target] = personal(state);
  Object.assign(
    state,
    state.others[id] || {
      shapes: {},
      maskAssist: false,
      soft: 0,
      glow: 0,
      blush: 0,
      glitter: 0,
      iris: 0, lens: "frost", paint: null, lashes: 0, lipTint: 0,
      pack: null,
    },
  );
  delete state.others[id];
  state.target = id;
}

// A still can reopen with only manual edits and no need to run a detector.
// Empty maps keep pins and free edits, but supply no automatic coordinates.
// A live frame or its capture must omit anyone who has left the scene.
export function portraitLayers(people, state, active, keepMissingPins) {
  const settings = (id) => (id === state.target ? active : state.others[id]);
  const layers = people.map((p) => ({ ...p, settings: settings(p.id) }));
  if (!keepMissingPins) return layers;
  for (const id of [state.target, ...Object.keys(state.others).map(Number)]) {
    if (!layers.some((p) => p.id === id)) layers.push({ id, map: {}, settings: settings(id) });
  }
  // Overlapping deformations need the same order even after switching people.
  return layers.sort((a, b) => a.id - b.id);
}

// A small face near the foot of a full-length frame may be a spectator.
// Use the uncropped frame so that mirror and ratio changes do not bypass the check.
export function needsSubjectChoice(people, aspect) {
  if (people.length !== 1) return false;
  const p = people[0];
  return p.size < 0.17 && p.y * aspect > 0.57;
}
