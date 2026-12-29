// Photographic locks are stored on the unmirrored, uncropped source.
// They stay in the current undo/draft state, never in a shared recipe.
export const maxLocks = 8;
export function sourcePoint(x, y, aspect, ratio, mirror) {
  const sx = Math.max(1, aspect / ratio),
    sy = Math.max(1, ratio / aspect);
  return [0.5 + ((x - 0.5) * (mirror ? -1 : 1)) / sx, 0.5 + (y - 0.5) / sy];
}
// Manual edits (unlike locks) use the current view's coordinate system.
// The center can leave the crop and come back. Only snap roundoff at the
// two edges, since clamping a genuinely hidden pin would move the edit.
function reproject(value, scale) {
  if (scale === 1) return value;
  const v = 0.5 + (value - 0.5) * scale;
  return Math.abs(v) < 1e-12 ? 0 : Math.abs(v - 1) < 1e-12 ? 1 : v;
}
export function reframe(state, aspect, ratio, mirror) {
  const from = state.ratio || aspect;
  const to = ratio || aspect;
  const sx = (Math.max(1, aspect / to) / Math.max(1, aspect / from)) * (mirror === state.mirror ? 1 : -1);
  const sy = Math.max(1, to / aspect) / Math.max(1, from / aspect);
  for (const owner of [state, ...Object.values(state.others)]) {
    for (const shape of Object.values(owner.shapes)) {
      if (!shape.pin) continue;
      shape.pin = [reproject(shape.pin[0], sx), reproject(shape.pin[1], sy)];
    }
  }
  state.ratio = ratio;
  state.mirror = mirror;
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
