// Photographic locks are stored on the unmirrored, uncropped source.
// They stay in the current undo/draft state, never in a shared recipe.
export const maxLocks = 8;
export function sourcePoint(x, y, aspect, ratio, mirror) {
  const sx = Math.max(1, aspect / ratio),
    sy = Math.max(1, ratio / aspect);
  return [0.5 + ((x - 0.5) * (mirror ? -1 : 1)) / sx, 0.5 + (y - 0.5) / sy];
}
export function projectLocks(state, aspect) {
  const ratio = state.ratio || aspect;
  const sx = Math.max(1, aspect / ratio),
    sy = Math.max(1, ratio / aspect);
  return (state.locks || []).map(([x, y]) => [
    0.5 + (x - 0.5) * sx * (state.mirror ? -1 : 1),
    0.5 + (y - 0.5) * sy,
    0.041 * Math.min(1, 1 / aspect) * sx,
  ]);
}
export function protectLocks(locks, region, w, h, guard = null) {
  if (!locks.length) return guard;
  const targets = locks.map(([x, y, r]) => [(x - region.x) * w, (y - region.y) * h, 1 / (r * r * w * w)]);
  return (x, y) => {
    let factor = guard ? guard(x, y) : 1;
    for (const [px, py, inv] of targets) {
      const d2 = ((x - px) ** 2 + (y - py) ** 2) * inv;
      if (d2 <= 1) return 0;
      if (d2 >= 9) continue;
      const t = (Math.sqrt(d2) - 1) * 0.5;
      factor = Math.min(factor, t * t * (3 - 2 * t));
    }
    return factor;
  };
}
