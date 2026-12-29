// A deformation can reveal a strip that used to be covered by clothing.
// Pulling the whole background through the same warp copies nearby posts
// and door frames into that strip. Look along the direction of retreat,
// keeping the destination row (or column) so a crossing seam can continue.
function extension(src, stride, left, top, right, bottom, matte, spacing) {
  const cache = [];
  const taps = [];
  const light = (i) => src[i] + 2 * src[i + 1] + src[i + 2];
  const order = (a, b) => light(a) - light(b);
  const similar = (i, j) => distance(src, i, j) <= 66;
  const steps = [0, 0.5, 1, 1.65, 2.5, 4, 5.7, 7.7, 10].map((v, i) => Math.max(i, Math.round(v * spacing)));
  function consensus(x, y, sx, sy, result) {
    taps.length = 0;
    // Sample one continuous background run. Stop at a second silhouette,
    // the edge of the source tile, or an uncertain mask.
    for (let offset = 0; taps.length < steps.length; offset++) {
      const px = x + sx * offset,
        py = y + sy * offset;
      if (px < left || px >= right || py < top || py >= bottom || matte(px, py) > 0.075) break;
      if (offset === steps[taps.length]) taps.push((py - top) * stride + 4 * (px - left));
    }
    if (taps.length < 4) return;
    // Pick an actual RGB triple near the middle luminance. In a detailed
    // background with no majority color, keep the ordinary warp.
    const begin = taps[0],
      next = taps[1],
      end = taps[taps.length - 1],
      prev = taps[taps.length - 2];
    taps.sort(order);
    const ref = taps[taps.length >> 1];
    let votes = 0,
      sum = 0;
    for (const i of taps) {
      const d = distance(src, i, ref);
      if (d <= 30) {
        votes++;
        sum += d;
      }
    }
    // Match both ends of the strip. A single color occupying most of one
    // side of a gradient is not evidence for an isolated background line.
    if (votes < Math.ceil((taps.length * 2) / 3)) return;
    const near = Math.min(distance(src, begin, ref), distance(src, next, ref));
    const far = Math.min(distance(src, end, ref), distance(src, prev, ref));
    const spread = Math.max(near, far, (2 * sum) / votes);
    if (spread >= 32) return;
    result.index = ref;
    result.strength = 1 - ramp(6, 32, spread);
    result.reach = steps[taps.length - 1];
  }
  // Low resolution masks can stop just inside a cuff. A consistent
  // foreground color next to a contrasting background is extra evidence
  // for the few uncertain pixels in the transition. Never expand the
  // search across another foreground island.
  function inside(x, y, sx, sy, ref) {
    for (let n = 1; n <= spacing * 4; n++) {
      const ax = x - n * sx,
        ay = y - n * sy;
      const bx = ax - spacing * sx,
        by = ay - spacing * sy;
      if (bx < left || bx >= right || by < top || by >= bottom) break;
      const confidence = matte(ax, ay);
      if (confidence <= 0.035) break;
      if (confidence < 0.9) continue;
      const i = (ay - top) * stride + 4 * (ax - left),
        j = (by - top) * stride + 4 * (bx - left);
      if (matte(bx, by) > 0.9 && similar(i, j) && distance(src, i, ref) > 105) return i;
      break;
    }
    return -1;
  }
  return (x, y, u, v) => {
    const dx = u - x,
      dy = v - y;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const travel = horizontal ? dx : dy;
    if (Math.abs(travel) < 1) return null;
    const sign = travel > 0 ? 1 : -1;
    const sx = horizontal ? sign : 0,
      sy = horizontal ? 0 : sign;
    // A fractional sample on a crisp garment edge already contains the
    // correct subpixel coverage. Leave that transition intact.
    if (matte(u - sx, v - sy) > 0.78) return null;
    // Index by scanline and direction. Only reuse the interval already
    // checked, never a color across a different foreground island.
    const key = 2 * (horizontal ? y - top : bottom - top + x - left) + Number(sign < 0);
    const k = sign * (horizontal ? x : y);
    const limit = Math.ceil(Math.abs(travel)) + spacing;
    const hit = cache[key];
    // An oblique silhouette may never exit along the chosen axis.
    // Discard that uncertain case instead of walking a long masked row.
    const farX = Math.max(left, Math.min(right - 1, x + sx * limit));
    const farY = Math.max(top, Math.min(bottom - 1, y + sy * limit));
    if (matte(farX, farY) > 0.075) return null;
    if (hit && k >= hit.start && k < hit.end) return hit.end - k <= limit ? hit : null;
    for (let d = 1; d <= limit; d++) {
      if (hit && k + d === hit.start) {
        hit.start = k;
        return hit.end - k <= limit ? hit : null;
      }
      const px = x + d * sx,
        py = y + d * sy;
      if (px < left || px >= right || py < top || py >= bottom) return null;
      if (matte(px, py) > 0.035) continue;
      const result = { start: k, end: k + d, index: -1, foreground: -1, strength: 0, reach: 0 };
      consensus(px, py, sx, sy, result);
      if (result.index >= 0) result.foreground = inside(px, py, sx, sy, result.index);
      cache[key] = result;
      return result;
    }
    return null;
  };
}

function bilinear(src, p, q, step, fx, fy) {
  return (1 - fy) * ((1 - fx) * src[p] + fx * src[q]) + fy * ((1 - fx) * src[p + step] + fx * src[q + step]);
}
function distance(src, i, j) {
  return Math.abs(src[i] - src[j]) + Math.abs(src[i + 1] - src[j + 1]) + Math.abs(src[i + 2] - src[j + 2]);
}
function ramp(lo, hi, v) {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}
// Both a triangular cage and a freehand brush sample one immutable tile.
// Read the inverse sample's matte first. An opaque source already covers
// the destination, so this still needs only one mask lookup per interior pixel.
export function tileSampler(frame, left, top, right, bottom, matte, fillGaps = true) {
  const { width: w, height: h, data } = frame;
  const stride = 4 * (right - left);
  const src = new Uint8ClampedArray(stride * (bottom - top));
  for (let y = top; y < bottom; y++)
    src.set(data.subarray(4 * (y * w + left), 4 * (y * w + right)), (y - top) * stride);
  let background;
  return (x, y, u, v) => {
    const source = matte ? matte(u, v) : 1;
    let dest = source < 1 ? matte(x, y) : 1;
    if (!source && !dest) return;
    const ox = u | 0,
      oy = v | 0,
      fx = u - ox,
      fy = v - oy;
    const p = (oy - top) * stride + 4 * (ox - left),
      q = ox < right - 1 ? p + 4 : p;
    const step = oy < bottom - 1 ? stride : 0;
    const dst = 4 * (y * w + x),
      from = (y - top) * stride + 4 * (x - left);
    let mix = 0,
      ref = -1;
    let opacity = Math.max(source, dest);
    if (fillGaps && source < dest && dest > 0.035 && source < 0.56) {
      background ??= extension(
        src,
        stride,
        left,
        top,
        right,
        bottom,
        matte,
        Math.max(1, Math.round(Math.min(w, h) / 160)),
      );
      const edge = background(x, y, u, v);
      if (edge && edge.index >= 0) {
        ref = edge.index;
        const fg = edge.foreground;
        mix = 1 - ramp(0.3, 0.56, source);
        if (fg >= 0) {
          const near = (fy < 0.5 ? 0 : step) + (fx < 0.5 ? p : q);
          // A matching sample still belongs to the garment. Keep its
          // texture, even when the low resolution mask is uncertain.
          mix *= ramp(12, 65, distance(src, near, fg));
          if (dest < 1) {
            const evidence = 1 - ramp(12, 65, distance(src, from, fg));
            dest += (1 - dest) * evidence * ramp(0.035, 0.18, dest);
          }
        }
        // Trust the estimate only within the observed strip.
        const travel = Math.max(Math.abs(u - x), Math.abs(v - y));
        const here = Math.abs(u - x) >= Math.abs(v - y) ? Math.sign(u - x) * x : Math.sign(v - y) * y;
        const past = here + travel - edge.end;
        const confidence = edge.strength * (1 - ramp(edge.reach * 0.8, edge.reach, past));
        const coverage = ramp(0.54, 0.8, dest);
        opacity += confidence * (source + (dest - source) * coverage - opacity);
        mix *= coverage * confidence;
        if (!opacity) return;
      }
    }
    if (mix) {
      for (let j = 0; j < 3; j++) {
        const sample = bilinear(src, p + j, q + j, step, fx, fy);
        const delta = src[ref + j] - sample;
        const value = sample + mix * ramp(4, 24, Math.abs(delta)) * delta;
        data[dst + j] = src[from + j] + opacity * (value - src[from + j]);
      }
      return;
    }
    for (let j = 0; j < 3; j++) {
      const sample = bilinear(src, p + j, q + j, step, fx, fy);
      data[dst + j] = src[from + j] + opacity * (sample - src[from + j]);
    }
  };
}
