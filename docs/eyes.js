// Eye geometry uses frame width as its unit, including the vertical axis.
// Face landmarks can report zero visibility even for measured points. Only
// the pose detector supplies a useful visibility score for each eye.
const finite = (points, i) => Number.isFinite(points[i]?.[0]) && Number.isFinite(points[i]?.[1]);
const point = (points, i, aspect) => [points[i][0], points[i][1] / aspect];
const middle = (a, b) => [a[0] + (b[0] - a[0]) / 2, a[1] + (b[1] - a[1]) / 2];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function line(left, right, ears) {
  const dx = right[0] - left[0],
    dy = right[1] - left[1],
    span = Math.hypot(dx, dy);
  if (!(span >= 0.011 && span <= 0.63)) return;
  const [x, y] = middle(left, right);
  return { left, right, x, y, dx, dy, span, width: Math.max(span * 2.1, Math.min(ears, span * 2.55)) };
}

export function faceEyes(f, aspect) {
  if (!f || ![33, 133, 263, 362].every((i) => finite(f, i))) return;
  const pt = (i) => point(f, i, aspect);
  const width = finite(f, 234) && finite(f, 454) ? distance(pt(234), pt(454)) : 0;
  return line(middle(pt(33), pt(133)), middle(pt(263), pt(362)), width);
}

// Only use the iris when it has a plausible span and lies inside the
// eye. Coordinates are local to the same oriented cage as the eyelids.
export function eyeProfile(f, aspect, center, angle, headWidth) {
  if (!f) return;
  const co = Math.cos(angle), sn = Math.sin(angle);
  for (const [start, upper, lower] of [[469, 159, 145], [474, 386, 374]]) {
    if (![start, start + 1, start + 2, start + 3, upper, lower].every((i) => finite(f, i))) continue;
    const p = (i) => point(f, i, aspect);
    const horizontal = middle(p(start), p(start + 2));
    const vertical = middle(p(start + 1), p(start + 3));
    const iris = middle(horizontal, vertical);
    const radius = (distance(p(start), p(start + 2)) + distance(p(start + 1), p(start + 3))) / 4;
    if (radius < headWidth * 0.019 || radius > headWidth * 0.085 ||
        distance(center, iris) > headWidth * 0.092 || distance(horizontal, vertical) > radius * 0.6) continue;
    const dx = iris[0] - center[0], dy = iris[1] - center[1];
    const gap = distance(p(upper), p(lower));
    const rim = start === 469
      ? [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246]
      : [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398];
    return {
      x: dx * co + dy * sn,
      y: dy * co - dx * sn,
      radius,
      lid: rim.every((i) => finite(f, i)) ? rim.map(p) : undefined,
      openness: Math.min(1, gap / (1.1 * radius)),
    };
  }
}

function poseLine(p, aspect) {
  const seen = (i) => p && finite(p, i) && p[i][2] > 0.35;
  if (!seen(2) || !seen(5)) return;
  const pt = (i) => point(p, i, aspect);
  const width = seen(7) && seen(8) ? distance(pt(7), pt(8)) : 0;
  return line(pt(2), pt(5), width);
}

const dot = (a, b) => (a.dx * b.dx + a.dy * b.dy) / (a.span * b.span);
const shift = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / b.span;
const lifetime = 480;
const hold = 220;

// Learn a short-lived correction only when both detectors see the same
// eyes. Store the offsets along and across the pose eye line. No image,
// mask or lower-face landmarks are needed to transfer them to a new pose.
export function matchEyes({ face, pose }, previous, aspect, sampledAt) {
  const p = poseLine(pose, aspect);
  if (!p || Math.min(pose[2][2], pose[5][2]) < 0.55) return;
  if (!face) {
    if (!previous || previous.aspect !== aspect || sampledAt - previous.at >= lifetime) return;
    const base = previous.base;
    const zoom = p.span / base.span;
    if (zoom < 0.75 || zoom > 1.33 || shift(p, base) > 0.85 || dot(p, base) < 0.86) return;
    // A small change in pose eye spacing can make the whole mask pulse.
    // Dampen only scale for the first few samples. Follow a deliberate
    // approach quickly and keep translation and rotation responsive.
    const elapsed = sampledAt - previous.at;
    const gain = Math.min(1, elapsed / 340 + 4 * Math.max(0, Math.abs(zoom - 1) - 0.05));
    return { ...previous, stretch: (1 + gain * (zoom - 1)) / zoom };
  }
  const f = faceEyes(face, aspect);
  if (!f) return;
  // The two detectors may list the eyes in opposite orders.
  const direction = dot(f, p);
  const ratio = f.span / p.span;
  if (Math.abs(direction) < 0.9 || ratio < 0.67 || ratio > 1.5 || shift(f, p) > 0.55) return;
  const local = ([x, y]) => {
    const u = (x - p.x) / (p.span * p.span),
      v = (y - p.y) / (p.span * p.span);
    return [u * p.dx + v * p.dy, v * p.dx - u * p.dy];
  };
  return {
    at: sampledAt,
    aspect,
    base: { x: p.x, y: p.y, dx: p.dx, dy: p.dy, span: p.span },
    reversed: direction < 0,
    left: local(f.left),
    right: local(f.right),
    widthRatio: f.width / p.span,
    stretch: 1,
  };
}

export function poseEyes(pose, aspect, fit, mirror, now) {
  const p = poseLine(pose, aspect);
  if (!fit || !p || now - fit.at >= lifetime) return p;
  // Recompute on every draw, including between detector responses. Fade to
  // the current pose estimate if the detailed detector doesn't return.
  const k = Math.min(1, (lifetime - (now - fit.at)) / (lifetime - hold));
  const follow = (raw, [u, v]) => {
    if (mirror) v = -v;
    const x = p.x + (p.dx * u - p.dy * v) * fit.stretch,
      y = p.y + (p.dy * u + p.dx * v) * fit.stretch;
    return [raw[0] + k * (x - raw[0]), raw[1] + k * (y - raw[1])];
  };
  const left = follow(fit.reversed ? p.right : p.left, fit.left);
  const right = follow(fit.reversed ? p.left : p.right, fit.right);
  const width = p.width + k * (p.span * fit.widthRatio * fit.stretch - p.width);
  return line(left, right, width) || p;
}
