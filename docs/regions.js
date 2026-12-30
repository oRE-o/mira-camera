import { lipMesh } from "./cosmetics.js?v=900";
import { hasDetail } from "./sculpt.js?v=900";
import { eyeProfile, faceEyes, poseEyes } from "./eyes.js?v=900";

// Centers use frame fractions. Both radii use fractions of frame width.
// The axes follow the line of the eyes, shoulders or the individual limb.
export const parts = {
  face: "얼굴",
  eyes: "눈",
  jaw: "턱선",
  nose: "코",
  lips: "입술",
  shoulders: "어깨",
  chest: "가슴",
  waist: "허리",
  hips: "골반",
  arms: "팔",
  thighs: "허벅지",
  calves: "종아리",
  free: "자유",
};
export const faceParts = Object.keys(parts).slice(0, 5);
export const shapeDefault = () => ({ width: 0, height: 0, radius: 100 });
export const nonzero = (s) => s && (s.width !== 0 || s.height !== 0 || hasDetail(s));
// Only well-formed, projected pins may be suspended. Malformed coordinates
// still have to fail validation when building a preset.
export function outsideCrop(shape) {
  const pin = shape?.pin;
  return Array.isArray(pin) && pin.length === 2 && pin.every(Number.isFinite) && pin.some((n) => n < 0 || n > 1);
}
export const visibleWarp = (s) => nonzero(s) && !outsideCrop(s);
const mix = (a, b, t = 0.5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const tilt = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
function level(a, b) {
  return a[0] < b[0] ? tilt(a, b) : tilt(b, a);
}
const visible = (p, ...ids) =>
  ids.every(
    (i) => p[i]?.[2] > (i >= 25 ? 0.25 : 0.35) && Number.isFinite(p[i][0]) && Number.isFinite(p[i][1]),
  );
export const armThreshold = 0.55;
export function protectsLimb(segment, history, now) {
  return segment.confidence >= armThreshold || (segment.confidence >= 0.5 && history?.[segment.end]?.until > now);
}

// Compute sleeve width from its owner's projected torso, even when that
// torso is outside the crop but a forearm still reaches into the picture.
export function bodyFrame(p, aspect) {
  if (!p || !visible(p, 11, 12)) return null;
  const pt = (i) => [p[i][0], p[i][1] / aspect];
  // On a tight upper-body crop the model may put invisible hips several
  // frame heights away. Never let those coordinates set the shoulder span.
  const s = mix(pt(11), pt(12)),
    hip = visible(p, 23, 24) ? mix(pt(23), pt(24)) : null;
  const torso = hip ? distance(s, hip) : 0,
    w = Math.max(distance(pt(11), pt(12)), torso * 0.48);
  if (!(w > 0)) return null;
  const a = level(pt(11), pt(12));
  const arms = [],
    hands = [];
  for (const side of [0, 1]) {
    for (const [u, v] of [
      [11, 13],
      [13, 15],
    ]) {
      const i = u + side,
        j = v + side;
      if (!visible(p, i, j)) continue;
      // The distal joint identifies this segment even if another bone drops out.
      arms.push({ end: j, axis: [pt(i), pt(j)], span: w, confidence: Math.min(p[i][2], p[j][2]) });
    }
    // Pose landmarks give a coarse palm direction. A short capsule from
    // the wrist to the middle of the index and pinky also covers a bent
    // wrist, where extending the forearm axis would miss the hand.
    const wrist = 15 + side,
      pinky = 17 + side,
      index = 19 + side;
    if (!visible(p, wrist, pinky, index)) continue;
    const start = pt(wrist),
      tips = [pt(pinky), pt(index)],
      end = mix(...tips),
      spread = distance(...tips);
    if (distance(start, end) > 0.5 * w || spread > 0.3 * w) continue;
    // The sleeve guard's inner radius is 8.5% of span, so six times the
    // spread gives approximately half the finger gap on each side. Bound
    // this estimate by the shoulder span when the hand turns or opens.
    hands.push({
      end: index,
      axis: [start, end],
      tips,
      bodyWidth: w,
      span: Math.min(w * 1.25, Math.max(w * 0.82, spread * 6)),
      confidence: Math.min(p[wrist][2], p[pinky][2], p[index][2]),
    });
  }
  const axis = hip && torso > 0.01 ? [s, hip] : null;
  return { s, hip, torso, w, a, axis, arms, hands };
}

// With a hand across the shirt, a wide wrist-to-midpoint capsule would
// freeze the fabric beside the cuff. Fan out toward the two observed tips
// instead. The branches coincide for a closed hand, then separate smoothly.
function torsoHand({ end, axis, tips, bodyWidth }) {
  const [a, b] = tips;
  const spread = distance(a, b);
  const margin = 0.03 * bodyWidth;
  const radius = Math.max(0.07 * bodyWidth, spread / 4 + margin);
  // The mesh pins the inner 8.5% of each guard's span. Place the two
  // centers so each tip has at least "margin" of protected pixels around it.
  const span = radius / 0.085;
  if (spread / 2 <= radius - margin) return { end, axis, span, palm: true };
  const inset = (radius - margin) / spread;
  return { end, axis: [axis[0], mix(a, b, inset)], branch: [axis[0], mix(b, a, inset)], span, palm: true };
}

export function locate(
  { face: f, pose: p, frame: supplied, otherArms, otherHands, sleeves, eyeFit, mirror, now },
  aspect,
  maskAssist = false,
) {
  const map = {};
  const at = (points, k) => [points[k][0], points[k][1] / aspect];
  function put(key, [x, y], rx, ry, angle = 0, rig = {}) {
    if (x < 0 || x > 1 || y < 0 || y * aspect > 1 || rx < 0.004 || ry < 0.004 || rx > 1.5 || ry > 1.5) return;
    if (rig.span && otherArms?.length) rig = { ...rig, arms: [...(rig.arms || []), ...otherArms] };
    map[key] ??= [];
    map[key].push({ x, y: y * aspect, rx, ry, angle, rig: { key, ...rig } });
  }
  function eyePair([left, right], w, a) {
    // Face and pose detectors can return opposite orders after a mirror.
    const sign = left[0] < right[0] ? -1 : 1;
    for (const [eye, outward] of [[left, sign], [right, -sign]]) {
      const iris = eyeProfile(f, aspect, eye, a, w);
      put("eyes", eye, w * 0.21, w * 0.155, a, { outward, iris });
    }
  }
  function facePoints(l, r, top, chin, eyes, nose, mouth) {
    const w = distance(l, r),
      h = distance(top, chin),
      a = level(l, r);
    const outline = f
      ? [
          10, 109, 67, 103, 127, 234, 93, 132, 172, 136, 150, 176, 148, 152, 377, 400, 379, 365, 397, 361,
          323, 454, 356, 332, 297, 338,
        ]
          .filter((i) => f[i])
          .map((i) => at(f, i))
      : [];
    put("face", mix(top, chin), w * 0.9, h * 0.78, a, { outline });
    put("jaw", mix(mix(l, r), chin, 0.66), w * 0.68, h * 0.36, a, { outline });
    put("nose", nose, w * 0.205, w * 0.205, a);
    put("lips", mouth, w * 0.3, w * 0.14, a, {contour: lipMesh(f,aspect)});
    eyePair(eyes, w, a);
  }
  // A cloth or medical mask can obscure the lower landmarks. Use only
  // upper-face geometry for the face ellipse; never infer hidden lip/nose edits.
  function upperFace({ left, right, width: w }) {
    const a = level(left, right);
    const c = mix(left, right);
    const offset = (d) => [c[0] - Math.sin(a) * w * d, c[1] + Math.cos(a) * w * d];
    put("face", offset(0.13), w * 0.95, w * 1.1, a);
    eyePair([left, right], w, a);
  }
  if (f && maskAssist) {
    const eyes = faceEyes(f, aspect);
    if (eyes) upperFace(eyes);
  }
  if (f && !maskAssist) {
    const pt = (i) => at(f, i);
    facePoints(
      pt(234),
      pt(454),
      pt(10),
      pt(152),
      [mix(pt(33), pt(133)), mix(pt(263), pt(362))],
      pt(1),
      mix(pt(13), pt(14)),
    );
  }
  if (!p) return map;
  const pt = (i) => at(p, i);
  const good = (...ids) => visible(p, ...ids);
  // A full-length pose can have a face too small for Face Landmarker.
  if (!map.face && (maskAssist || !good(0, 7, 8))) {
    const eyes = poseEyes(p, aspect, maskAssist ? eyeFit : undefined, mirror, now);
    if (eyes) upperFace(eyes);
  }
  if (!map.face && !maskAssist && good(0, 2, 5, 7, 8)) {
    const l = pt(7),
      r = pt(8),
      c = mix(l, r),
      size = distance(l, r);
    const angle = level(l, r);
    const shift = (d) => [c[0] - Math.sin(angle) * size * d, c[1] + Math.cos(angle) * size * d];
    facePoints(l, r, shift(-0.7), shift(0.72), [pt(2), pt(5)], pt(0), shift(0.29));
  }
  const frame = supplied === undefined ? bodyFrame(p, aspect) : supplied;
  if (!frame) return map;
  const { s, hip, torso, w, a, axis, arms } = frame;
  const hands = frame.hands.filter((hand) => protectsLimb(hand, sleeves, now));
  if (otherHands?.length) hands.push(...otherHands);
  const torsoRig = { axis, arms: hands.length ? [...arms, ...hands.map(torsoHand)] : arms, span: w };
  put("shoulders", s, w * 1.13, w * 0.53, a, { axis, span: w });
  if (axis) {
    const hw = Math.max(distance(pt(23), pt(24)), w * 0.62);
    put("chest", mix(s, hip, 0.28), w * 0.94, torso * 0.32, a, torsoRig);
    put("waist", mix(s, hip, 0.62), Math.max(w * 0.84, hw), torso * 0.32, a, torsoRig);
    put("hips", hip, Math.max(hw * 1.52, w * 0.95), torso * 0.39, level(pt(23), pt(24)), torsoRig);
  } else if (w < 0.88) {
    // Derive upper torso only when the projected center is in-frame.
    put(
      "chest",
      [s[0] - Math.sin(a) * w * 0.42, s[1] + Math.cos(a) * w * 0.42],
      w * 0.87,
      w * 0.46,
      a,
      torsoRig,
    );
  }
  // Legs keep the original wrist-to-palm guard. Never pin the arm being
  // edited. put() handles other people's sleeves for every body mesh.
  const legGuards = arms.filter((part) => protectsLimb(part, sleeves, now));
  legGuards.push(...hands);
  for (const side of [0, 1]) {
    for (const [key, from, to, rx, mid] of [
      ["arms", 11, 13, 0.32, 0.53],
      ["thighs", 23, 25, 0.39, 0.46],
      ["calves", 25, 27, 0.31, 0.46],
    ]) {
      if (!good(from + side, to + side)) continue;
      const start = pt(from + side),
        end = pt(to + side);
      const other = 1 - side;
      const neighbor = good(from + other, to + other) ? [pt(from + other), pt(to + other)] : null;
      put(key, mix(start, end, mid), w * rx, distance(start, end) * 0.69, tilt(start, end) - Math.PI / 2, {
        axis: [start, end],
        limb: true,
        mid,
        neighbor,
        arms: key === "arms" ? undefined : legGuards,
        span: w,
      });
    }
  }
  return map;
}
export function regionsFor(key, shape, map) {
  if (outsideCrop(shape)) return [];
  const { radius = 100, width = 0, height = 0, pin } = shape || {};
  const size = key === "face" ? shape?.size || 0 : 0;
  const sizes = {
    face: [0.38, 0.43],
    eyes: [0.11, 0.075],
    jaw: [0.25, 0.14],
    nose: [0.09, 0.09],
    lips: [0.14, 0.07],
    chest: [0.26, 0.15],
    thighs: [0.13, 0.22],
    arms: [0.1, 0.19],
    calves: [0.1, 0.22],
  };
  const [rx, ry] = sizes[key] || [0.24, 0.18];
  const centers = pin
    ? [{ x: pin[0], y: pin[1], rx, ry, angle: 0 }]
    : key === "free"
      ? [{ x: 0.5, y: 0.5, rx, ry, angle: 0 }]
      : map[key] || [];
  return centers.map((c) => ({
    ...c,
    ...(shape && hasDetail(shape) ? { detail: shape } : {}),
    radius,
    rx: (c.rx * radius) / 100,
    ry: (c.ry * radius) / 100,
    width: Math.max(-100, Math.min(100, width + size)),
    height: Math.max(-100, Math.min(100, height + size)),
  }));
}
export function regionsForState(shapes, map) {
  return Object.keys(parts).flatMap((k) => (nonzero(shapes[k]) ? regionsFor(k, shapes[k], map) : []));
}
export function neededModels(shapes, focused) {
  const active = Object.keys(parts).filter(
    (k) => k !== "free" && (nonzero(shapes[k]) || focused === k) && !shapes[k]?.pin,
  );
  return [...new Set(active.map((k) => (faceParts.includes(k) ? "face" : "pose")))];
}
