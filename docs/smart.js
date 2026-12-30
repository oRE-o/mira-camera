// The mask covers the unmirrored sensor. Match the exact central crop used by draw().
export function matteAt(mask, w, h, mirror) {
  const { width: mw, height: mh, data } = mask;
  const step = Math.min(mw / w, mh / h);
  const dx = mirror ? -step : step;
  const x0 = (mw - dx * w + dx - 1) / 2,
    y0 = (mh - step * h + step - 1) / 2;
  return (x, y) => {
    const u = Math.max(0, Math.min(mw - 1, x0 + dx * x));
    const v = Math.max(0, Math.min(mh - 1, y0 + step * y));
    const i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j;
    const p = j * mw + i,
      q = i + 1 < mw ? p + 1 : p,
      below = j + 1 < mh ? mw : 0;
    const confidence =
      (1 - b) * ((1 - a) * data[p] + a * data[q]) + b * ((1 - a) * data[p + below] + a * data[q + below]);
    // Feather the uncertain edge while keeping confident background pixels exact.
    const t = Math.max(0, Math.min(1, (confidence - 38) / 172));
    return t * t * (3 - 2 * t);
  };
}

const limit = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
// Meter the current crop with a small luminance histogram. Bound changes so
// night scenes keep their shadows, and approximate neutral casts only from grays.
export function meter(pixels) {
  const hist = new Uint32Array(256);
  let sum = 0,
    sat = 0,
    cast = 0,
    neutral = 0;
  const n = pixels.length / 4;
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i],
      g = pixels[i + 1],
      b = pixels[i + 2];
    const y = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    hist[y]++;
    sum += y;
    const range = Math.max(r, g, b) - Math.min(r, g, b);
    sat += range;
    if (range < 38 && y > 60 && y < 238) {
      cast += r - b;
      neutral++;
    }
  }
  const quantile = (p) => {
    let count = 0;
    for (let i = 0; i < 256; i++) {
      count += hist[i];
      if (count >= p * n) return i;
    }
    return 255;
  };
  const lo = quantile(0.04),
    hi = quantile(0.96);
  return [
    limit((139 - sum / n) * 0.33, -18, Math.min(25, Math.max(4, 250 - hi))),
    limit((193 - hi + lo) * 0.17, -7, 18),
    limit((55 - sat / n) * 0.25, -8, 12),
    neutral > n * 0.04 ? limit((-0.45 * cast) / neutral, -12, 12) : 0,
    0,
    0,
  ];
}
// Only the active part changes. Keep radius and a manually placed center.
export function autoPart(part, shape) {
  const [width, height] = {
    face: [0, 0],
    eyes: [0, 0],
    jaw: [-19, -6],
    nose: [-10, 0],
    lips: [6, 9],
    shoulders: [-11, 0],
    chest: [12, 6],
    waist: [-23, 0],
    hips: [12, 0],
    arms: [-15, 0],
    thighs: [-14, 0],
    calves: [-12, 0],
    free: [-12, -12],
  }[part];
  const next = { ...shape, width: shape.width || width, height: shape.height || height };
  if (part === "face" && !next.size && !(next.width && next.width === next.height)) next.size = -20;
  if (part === "eyes" && !next.scale) next.scale = 21;
  return next;
}
