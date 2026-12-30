import { sculpt } from "./sculpt.js?v=900";
import { tileSampler } from "./resample.js?v=72";
// A cage is local to one projected feature. Source positions (x,y) and
// deformed positions (u,v) are in pixels, including for non-square crops.
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
function ramp(lo, hi, value) {
  const t = clamp((value - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
}
function boneDistance(x, y, [[ax, ay], [bx, by]]) {
  const dx = bx - ax,
    dy = by - ay;
  const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}
function guardDistance(x, y, arm) {
  const d = boneDistance(x, y, arm.axis);
  // Two overlapping branches are one hand. Apply one weight even when
  // both branches touch a vertex, as the pixel mask does below.
  return arm.branch ? Math.min(d, boneDistance(x, y, arm.branch)) : d;
}
function angleOf([a, b]) {
  return Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2;
}
// A narrow limb can cross between mesh vertices. Protect the inner sleeve
// at output resolution as well as damping the surrounding control points.
function armGuard(arms, scale) {
  if (!arms?.length) return null;
  const bones = [];
  function add([[ax, ay], [bx, by]], span) {
    const radius = span * scale * 0.16;
    const dx = (bx - ax) * scale,
      dy = (by - ay) * scale;
    bones.push({
      inner: (span * scale * 0.085) ** 2,
      outer: radius ** 2,
      x: ax * scale,
      y: ay * scale,
      dx,
      dy,
      inv: 1 / (dx * dx + dy * dy || 1),
      left: Math.min(ax, bx) * scale - radius,
      right: Math.max(ax, bx) * scale + radius,
      top: Math.min(ay, by) * scale - radius,
      bottom: Math.max(ay, by) * scale + radius,
    });
  }
  for (const arm of arms) {
    add(arm.axis, arm.span);
    if (arm.branch) add(arm.branch, arm.span);
  }
  // One conservative bounding-box test per triangle keeps the inner loop
  // exact even where two limbs, a sleeve edge and a pin intersect.
  const nearby = [];
  function select(left, top, right, bottom) {
    nearby.length = 0;
    for (const b of bones) {
      if (b.right < left || b.bottom < top || b.left > right || b.top > bottom) continue;
      nearby.push(b);
    }
    return nearby.length ? sample : null;
  }
  function sample(x, y) {
    let k = 1;
    for (let i = 0; i < nearby.length; i++) {
      const b = nearby[i],
        u = x - b.x,
        v = y - b.y;
      const t = clamp((u * b.dx + v * b.dy) * b.inv);
      const sq = (u - b.dx * t) ** 2 + (v - b.dy * t) ** 2;
      if (sq <= b.inner) return 0;
      if (sq < b.outer) k = Math.min(k, ramp(b.inner, b.outer, sq));
    }
    return k;
  }
  return select;
}
// Horizontal intersections of the observed face oval in the local frame.
function contourWidth(outline, y, side, base) {
  let best = 0;
  for (let i = 0; i < outline.length; i++) {
    const [ax, ay] = outline[i],
      [bx, by] = outline[(i + 1) % outline.length];
    if (ay > y === by > y) continue;
    best = Math.max(best, side * (ax + ((bx - ax) * (y - ay)) / (by - ay)));
  }
  return best > 0 ? clamp(best, base * 0.38, base * 1.34) : base;
}
// Walk from the bone outwards. Ignore an uncertain center, the image edge
// and outlying transitions such as the far side of a touching second leg.
function scan(mask, w, h, x, y, nx, ny, prior) {
  if (!mask || x < 0 || x >= w || y < 0 || y >= h || mask(x, y) < 0.62) return prior;
  let prev = 1;
  for (let j = 1; j <= 25; j++) {
    const t = j * 0.06;
    const px = x + nx * t * prior,
      py = y + ny * t * prior;
    if (px < 0 || px >= w || py < 0 || py >= h) break;
    const alpha = mask(px, py);
    if (alpha <= 0.5) {
      const ratio = t - (0.06 * (0.5 - alpha)) / (prev - alpha || 1);
      const conf = ramp(0.32, 0.65, ratio) * (1 - ramp(1.22, 1.5, ratio));
      return prior * (1 + conf * (ratio - 1));
    }
    prev = alpha;
  }
  return prior;
}
const factors = {
  face: 0.56,
  jaw: 0.69,
  eyes: 0.57,
  lips: 0.68,
  nose: 0.56,
  shoulders: 0.56,
  chest: 0.52,
  waist: 0.51,
  hips: 0.55,
  arms: 0.41,
  thighs: 0.5,
  calves: 0.43,
};
const sections = 16;
const rail = [-1.86, -1.52, -1.22, -1, -0.72, -0.44, -0.22, 0, 0.22, 0.44, 0.72, 1, 1.22, 1.52, 1.86];
const cols = rail.length;
const indices = [];
for (let r = 0; r < sections; r++)
  for (let c = 0; c < cols - 1; c++) {
    const a = r * cols + c,
      b = a + 1,
      d = a + cols,
      e = d + 1;
    if ((r + c) % 2) indices.push(a, b, d, d, b, e);
    else indices.push(a, b, e, a, e, d);
  }
function area(a, b, c, t) {
  const ax = a.x + t * a.dx,
    ay = a.y + t * a.dy;
  return (b.x + t * b.dx - ax) * (c.y + t * c.dy - ay) - (b.y + t * b.dy - ay) * (c.x + t * c.dx - ax);
}
// Every triangle must keep its orientation and at least 20% of its rest
// area. A single multiplier keeps neighboring triangles welded together.
function safeGain(vertices) {
  let gain = 1;
  for (let k = 0; k < indices.length; k += 3) {
    const a = vertices[indices[k]],
      b = vertices[indices[k + 1]],
      c = vertices[indices[k + 2]];
    const min = area(a, b, c, 0) * 0.2;
    if (!(min > 0)) return 0;
    // The signed area is a quadratic in the gain. Even a valid final
    // triangle can pass through a collapsed shape on its way there.
    const quadratic = (b.dx - a.dx) * (c.dy - a.dy) - (b.dy - a.dy) * (c.dx - a.dx);
    const linear = area(a, b, c, 1) - area(a, b, c, 0) - quadratic;
    const worst = quadratic > 0 ? clamp(-linear / (2 * quadratic), 0, gain) : gain;
    if (area(a, b, c, worst) >= min) continue;
    let lo = 0,
      hi = worst;
    for (let j = 0; j < 10; j++) {
      const mid = (lo + hi) / 2;
      if (area(a, b, c, mid) >= min) lo = mid;
      else hi = mid;
    }
    gain = lo;
  }
  return gain;
}

export function buildMesh(region, w, h, matte = null, guard = null) {
  const { rig, x, y, width, height, detail } = region;
  if (!rig) return null;
  const { key, axis, limb, neighbor } = rig;
  const factor = region.radius / 100 || 1;
  const cx = x * w,
    cy = y * h;
  const angle = axis ? angleOf(axis) : region.angle;
  const co = Math.cos(angle),
    sn = Math.sin(angle);
  const halfWidth = ((region.rx * w) / factor) * factors[key];
  let upper = (region.ry * w) / Math.sqrt(factor),
    lower = upper;
  if (limb) {
    const len = w * Math.hypot(axis[1][0] - axis[0][0], axis[1][1] - axis[0][1]);
    upper = len * rig.mid * Math.min(1, Math.sqrt(factor));
    lower = len * (1 - rig.mid) * Math.min(1, Math.sqrt(factor));
  } else if (axis && (key === "chest" || key === "waist")) {
    upper = Math.min(upper, w * Math.hypot(x - axis[0][0], cy / w - axis[0][1]));
    lower = Math.min(lower, w * Math.hypot(x - axis[1][0], cy / w - axis[1][1]));
  }
  if (!(halfWidth > 0 && upper > 0 && lower > 0)) return null;
  const outline = (rig.outline || []).map(([px, py]) => {
    const dx = px * w - cx,
      dy = py * w - cy;
    return [dx * co + dy * sn, dy * co - dx * sn];
  });
  const rows = [];
  for (let r = 0; r <= sections; r++) {
    const t = (2 * r) / sections - 1;
    const dy = t * (t < 0 ? upper : lower);
    const centerX = cx - sn * dy,
      centerY = cy + co * dy;
    const profile = key === "calves" ? 1 - 0.19 * t : key === "thighs" ? 1 - 0.14 * t : 1;
    const spans = [-1, 1].map((side) => {
      const base = halfWidth * profile;
      if (outline.length >= 6) return contourWidth(outline, dy, side, base);
      return axis ? scan(matte, w, h, centerX, centerY, co * side, sn * side, base) : base;
    });
    rows.push({ t, dy, centerX, centerY, spans });
  }
  // At most four tracked people, with up to six arm and hand guards each.
  // Bound both initial and moved vertices before the expensive per-vertex
  // loop. Row smoothing is a convex blend and cannot exceed the widest row.
  let arms = rig.arms;
  // A forced stop at the glove can reverse the sample order on nearby
  // fabric even when the triangles themselves have positive area. Spread
  // stronger adjustments over more vertices without enlarging the fixed core.
  const palmFade = 0.19 + 0.17 * ramp(0, 100, Math.max(Math.abs(width), Math.abs(height)));
  const fade = (arm) => arm.palm ? palmFade : 0.19;
  if (arms?.length) {
    let widest = 0;
    for (const row of rows) widest = Math.max(widest, row.spans[0], row.spans[1]);
    const reach = Math.hypot(
      widest * (rail[cols - 1] + Math.abs(width) * 0.0036),
      Math.max(upper, lower) * (1 + Math.abs(height) * 0.0046),
    );
    arms = arms.filter((arm) => guardDistance(cx / w, cy / w, arm) <= (reach + 1) / w + arm.span * fade(arm));
  }
  const vertices = [];
  const offset = { x: 0, y: 0 };
  for (let r = 0; r <= sections; r++) {
    const { t, dy, centerX, centerY, spans } = rows[r];
    const ends = spans.map(
      (s, i) =>
        0.5 * s + 0.25 * (rows[Math.max(0, r - 1)].spans[i] + rows[Math.min(sections, r + 1)].spans[i]),
    );
    const vertical = 1 - ramp(limb ? 0.13 : key === "face" ? 0.45 : 0.23, 1, Math.abs(t));
    for (const q of rail) {
      const k = Math.abs(q);
      const side = ends[Number(q > 0)];
      const dx = q * side;
      const px = centerX + dx * co,
        py = centerY + dx * sn;
      // Dampen nearby vertices as well as the gaps between them.
      let weight = vertical;
      if (arms)
        for (const arm of arms)
          weight *= ramp(0.064, fade(arm), guardDistance(px / w, py / w, arm) / arm.span);
      if (neighbor) {
        const gap = boneDistance(px / w, py / w, neighbor) * w - Math.abs(dx);
        weight *= ramp(0, 0.58 * halfWidth, gap);
      }
      if (guard) weight *= guard(px - cx, py - cy);
      const support = clamp(0.86 + 0.72 * factor, 1.08, 1.86);
      const lateral = 1 - ramp(Math.min(0.88, 0.55 + 0.3 * factor), support, k);
      // Width and length preserve the center. The outer rails taper
      // both these edits and deliberate feature shifts into the original.
      let sx = clamp(q, -1, 1) * side * width * 0.0036 * lateral * weight;
      let sy = dy * height * 0.0046 * lateral * weight;
      // Directional edits should move the lids and corners much more than
      // the iris. Uniform magnification and position still move the whole eye.
      if (rig.iris) {
        const iris = rig.iris;
        const u = Math.abs(dx / w - iris.x) / iris.radius;
        const v = Math.abs(dy / w - iris.y) / iris.radius;
        sx *= 0.14 + 0.86 * ramp(0.55, 1.85, u);
        sy *= (0.22 + 0.78 * ramp(0.28, 1.2, v)) * (0.15 + 0.85 * iris.openness);
      }
      if (detail) {
        sculpt(detail, q, t, side, t < 0 ? upper : lower, rig.outward, offset);
        sx += offset.x * lateral * weight;
        sy += offset.y * lateral * weight;
      }
      const edge = r === 0 || r === sections || k === rail[cols - 1];
      vertices.push({ x: px, y: py, dx: edge ? 0 : co * sx - sn * sy, dy: edge ? 0 : sn * sx + co * sy });
    }
  }
  const gain = safeGain(vertices);
  for (const p of vertices) {
    p.u = p.x + p.dx * gain;
    p.v = p.y + p.dy * gain;
  }
  return {
    vertices,
    indices,
    cols,
    rows: sections + 1,
    gain,
    cx,
    cy,
    guard,
    armMask: armGuard(arms, w),
  };
}

// Inverse piecewise-affine rasterization. The immutable tile also makes
// shared triangle edges deterministic: every write samples the same source.
export function warpMesh(frame, mesh, matte = null, fillGaps = true) {
  const { width: w, height: h } = frame;
  const { vertices, indices, gain, guard, cx, cy, armMask } = mesh;
  if (!gain) return;
  let left = w,
    right = 0,
    top = h,
    bottom = 0;
  for (const p of vertices) {
    left = Math.min(left, p.x, p.u);
    right = Math.max(right, p.x, p.u);
    top = Math.min(top, p.y, p.v);
    bottom = Math.max(bottom, p.y, p.v);
  }
  left = Math.max(0, Math.floor(left) - 1);
  top = Math.max(0, Math.floor(top) - 1);
  right = Math.min(w, Math.ceil(right) + 2);
  bottom = Math.min(h, Math.ceil(bottom) + 2);
  if (right <= left || bottom <= top) return;
  const sample = tileSampler(frame, left, top, right, bottom, matte, fillGaps);
  for (let i = 0; i < indices.length; i += 3) {
    const a = vertices[indices[i]],
      b = vertices[indices[i + 1]],
      c = vertices[indices[i + 2]];
    if (!a.dx && !a.dy && !b.dx && !b.dy && !c.dx && !c.dy) continue;
    const x0 = Math.max(left, Math.ceil(Math.min(a.u, b.u, c.u)));
    const x1 = Math.min(right - 1, Math.floor(Math.max(a.u, b.u, c.u)));
    const y0 = Math.max(top, Math.ceil(Math.min(a.v, b.v, c.v)));
    const y1 = Math.min(bottom - 1, Math.floor(Math.max(a.v, b.v, c.v)));
    const sleeves = armMask && armMask(x0, y0, x1, y1);
    const det = (b.u - a.u) * (c.v - a.v) - (b.v - a.v) * (c.u - a.u);
    if (!(det > 1e-8)) continue;
    const kx = (c.v - a.v) / det,
      ky = (a.u - c.u) / det;
    const lx = (a.v - b.v) / det,
      ly = (b.u - a.u) / det;
    for (let y = y0; y <= y1; y++) {
      let m = kx * (x0 - a.u) + ky * (y - a.v);
      let n = lx * (x0 - a.u) + ly * (y - a.v);
      for (let x = x0; x <= x1; x++, m += kx, n += lx) {
        const z = 1 - m - n;
        if (m < -1e-6 || n < -1e-6 || z < -1e-6) continue;
        const amount = (guard ? gain * guard(x - cx, y - cy) : gain) * (sleeves ? sleeves(x, y) : 1);
        const dx = amount * (z * a.dx + m * b.dx + n * c.dx),
          dy = amount * (z * a.dy + m * b.dy + n * c.dy);
        if (Math.abs(dx) + Math.abs(dy) < 1e-5) continue;
        const u = clamp(x - dx, left, right - 1),
          v = clamp(y - dy, top, bottom - 1);
        sample(x, y, u, v);
      }
    }
  }
}
