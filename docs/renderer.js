import { projectLocks, protectLocks } from "./anchors.js?v=7";
import { buildMesh, warpMesh } from "./mesh.js?v=71";
import { matteAt } from "./smart.js";
import { recolor } from "./color.js";

import { regionsForState, regionsFor, nonzero } from "./regions.js?v=71";

// Fade out a local edit as it approaches the midpoint to another person's
// corresponding feature. This is a proximity guard, not a segmentation mask.
export function guard(people, who, key, origin, w, h) {
  const neighbors = [];
  for (const other of people) {
    if (other === who) continue;
    const first = other.map[key] || other.map.face || other.map.shoulders;
    for (const b of first || []) {
      const dx = (b.x - origin.x) * w,
        dy = (b.y - origin.y) * h;
      const sq = dx * dx + dy * dy;
      if (sq > 0) neighbors.push([dx / sq, dy / sq]);
    }
  }
  if (!neighbors.length) return null;
  return (x, y) => {
    let max = 0;
    for (let i = 0; i < neighbors.length; i++) {
      const b = neighbors[i];
      max = Math.max(max, x * b[0] + y * b[1]);
    }
    return Math.min(1, Math.max(0, (0.5 - max) * 9));
  };
}

export function reshape(frame, region, protect, matte) {
  const mesh = buildMesh(region, frame.width, frame.height, matte, protect);
  if (mesh) return warpMesh(frame, mesh, matte);
  return warpManual(frame, region, protect, matte);
}
// User-placed regions have no tracked anatomy. Retain the free-form brush.
export function warpManual(frame, { x, y, rx, ry, angle, width, height }, protect, matte) {
  if (!width && !height) return;
  const { width: w, height: h, data: d } = frame;
  rx *= w;
  ry *= w;
  const cx = x * w,
    cy = y * h,
    co = Math.cos(angle),
    sn = Math.sin(angle);
  const bx = Math.hypot(rx * co, ry * sn),
    by = Math.hypot(rx * sn, ry * co);
  const left = Math.max(0, Math.floor(cx - bx) - 1),
    top = Math.max(0, Math.floor(cy - by) - 1);
  const right = Math.min(w, Math.ceil(cx + bx) + 2),
    bottom = Math.min(h, Math.ceil(cy + by) + 2);
  const span = (right - left) * 4;
  if (!span || bottom <= top) return;
  const src = new Uint8ClampedArray(span * (bottom - top));
  for (let j = top; j < bottom; j++)
    src.set(d.subarray((j * w + left) * 4, (j * w + right) * 4), (j - top) * span);
  for (let j = top; j < bottom; j++) {
    for (let i = left; i < right; i++) {
      const dx = (i - cx) * co + (j - cy) * sn,
        dy = (j - cy) * co - (i - cx) * sn;
      const weight = 1 - (dx / rx) ** 2 - (dy / ry) ** 2;
      if (weight <= 0) continue;
      const k = weight * weight * 0.0042 * (protect ? protect(i - cx, j - cy) : 1);
      if (!k) continue;
      const xx = Math.min(right - 1, Math.max(left, i - k * (dx * width * co - dy * height * sn)));
      const yy = Math.min(bottom - 1, Math.max(top, j - k * (dx * width * sn + dy * height * co)));
      // Composite the moved foreground over stationary background. The
      // union lets an expanded silhouette cover the background, and uses
      // adjacent pixels for the thin strip exposed by a contracted silhouette.
      const opacity = matte ? Math.max(matte(i, j), matte(xx, yy)) : 1;
      if (!opacity) continue;
      const a = xx | 0,
        b = yy | 0,
        f = xx - a,
        g = yy - b;
      const p = (b - top) * span + 4 * (a - left),
        q = a < right - 1 ? p + 4 : p,
        step = b < bottom - 1 ? span : 0;
      for (let c = 0; c < 3; c++) {
        const dst = 4 * (j * w + i) + c;
        const value =
          (1 - g) * ((1 - f) * src[p + c] + f * src[q + c]) +
          g * ((1 - f) * src[p + c + step] + f * src[q + c + step]);
        d[dst] += opacity * (value - d[dst]);
      }
    }
  }
}

function effects(ctx, state, w, h) {
  const { fx, amount, soft } = state;
  ctx.save();
  if (soft) {
    const small = document.createElement("canvas");
    small.width = Math.max(1, Math.round(w / 8));
    small.height = Math.max(1, Math.round(h / 8));
    small.getContext("2d").drawImage(ctx.canvas, 0, 0, small.width, small.height);
    ctx.globalAlpha = soft * 0.007;
    ctx.drawImage(small, 0, 0, w, h);
  }
  ctx.globalAlpha = amount / 100;
  if (fx === "stars" || fx === "bubbles") {
    let seed = fx === "stars" ? 21 : 108;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    ctx.shadowColor = "#fff";
    ctx.shadowBlur = 0.009 * w;
    ctx.fillStyle = "#fff";
    for (let i = 0; i < 42; i++) {
      const x = random() * w,
        y = random() * h,
        r = (0.004 + random() * 0.035) * w;
      if (x > 0.28 * w && x < 0.72 * w && y > 0.23 * h && y < 0.73 * h) continue;
      ctx.beginPath();
      if (fx === "stars") {
        ctx.moveTo(x - r, y);
        ctx.quadraticCurveTo(x, y, x, y - 1.42 * r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.quadraticCurveTo(x, y, x, y + 1.42 * r);
        ctx.quadraticCurveTo(x, y, x - r, y);
        ctx.fill();
      } else {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, "#ffe2fb00");
        grad.addColorStop(0.8, "#92e6ff55");
        grad.addColorStop(1, "#fff");
        ctx.fillStyle = grad;
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (fx === "light" || fx === "vignette") {
    const leak = fx === "light";
    const g = leak
      ? ctx.createRadialGradient(0, h * 0.8, 0, 0, h * 0.7, w * 0.87)
      : ctx.createRadialGradient(w / 2, h / 2, w * 0.19, w / 2, h / 2, Math.hypot(w, h) / 2);
    g.addColorStop(0, leak ? "#ffca73" : "#13071400");
    g.addColorStop(0.5, leak ? "#ff457b88" : "#13071433");
    g.addColorStop(1, leak ? "#ff457b00" : "#130714dd");
    if (leak) ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}
function scopedBeauty(ctx, people, w, h) {
  let low;
  for (const who of people) {
    const { map, settings } = who;
    const head = map.face?.[0];
    if (!head || !settings) continue;
    const { soft, glow } = settings;
    if (soft || glow) {
      const cx = head.x * w,
        cy = head.y * h,
        rx = head.rx * w * 0.79,
        ry = head.ry * w * 0.84;
      const x0 = Math.max(0, Math.floor(cx - rx)),
        y0 = Math.max(0, Math.floor(cy - ry));
      const width = Math.min(w, Math.ceil(cx + rx)) - x0,
        height = Math.min(h, Math.ceil(cy + ry)) - y0;
      if (width <= 0 || height <= 0) continue;
      const patch = ctx.getImageData(x0, y0, width, height);
      const protect = guard(people, who, "face", head, w, h);
      if (soft && !low) {
        low = document.createElement("canvas");
        low.width = Math.max(1, Math.round(w / 8));
        low.height = Math.max(1, Math.round(h / 8));
        low.getContext("2d").drawImage(ctx.canvas, 0, 0, low.width, low.height);
      }
      let blurred;
      if (soft) {
        const temp = document.createElement("canvas");
        temp.width = width;
        temp.height = height;
        const b = temp.getContext("2d");
        b.drawImage(low, -x0, -y0, w, h);
        blurred = b.getImageData(0, 0, width, height).data;
      }
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const dx = x + x0 - cx,
            dy = y + y0 - cy;
          const t = 1 - (dx / rx) ** 2 - (dy / ry) ** 2;
          if (t <= 0) continue;
          const opacity = Math.min(1, t * 1.7) * (protect ? protect(dx, dy) : 1);
          for (let c = 0; c < 3; c++) {
            const i = (y * width + x) * 4 + c;
            const v = patch.data[i];
            const delta = glow * 0.000008 * v * (255 - v) + (soft ? (blurred[i] - v) * soft * 0.007 : 0);
            patch.data[i] = v + opacity * delta;
          }
        }
      ctx.putImageData(patch, x0, y0);
    }
    makeup(ctx, map, settings, w, h);
  }
}
export function draw(
  canvas,
  source,
  state,
  look,
  original = false,
  limit = 1152,
  map = {},
  group = null,
  mask = null,
) {
  const sw = source.videoWidth || source.naturalWidth || source.width,
    sh = source.videoHeight || source.naturalHeight || source.height;
  if (!sw || !sh) return;
  const ratio = state.ratio || sw / sh;
  const cropW = Math.min(sw, sh * ratio),
    cropH = cropW / ratio;
  const scale = Math.min(1, limit / Math.max(cropW, cropH));
  const w = Math.max(1, Math.round(cropW * scale)),
    h = Math.max(1, Math.round(cropH * scale));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d", { willReadFrequently: true, alpha: false });
  ctx.save();
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, w, h);
  if (state.mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, (sw - cropW) / 2, (sh - cropH) / 2, cropW, cropH, 0, 0, w, h);
  ctx.restore();
  if (original) return;
  const frame = ctx.getImageData(0, 0, w, h);
  const matte = mask ? matteAt(mask, w, h, state.mirror) : null;
  const locks = projectLocks(state, sw / sh);
  const apply = (region, block = null) =>
    reshape(frame, region, protectLocks(locks, region, w, h, block), matte);
  if (group) {
    for (const who of group) {
      if (!who.settings) continue;
      for (const [key, shape] of Object.entries(who.settings.shapes)) {
        if (!nonzero(shape)) continue;
        for (const region of regionsFor(key, shape, who.map)) {
          const protect = shape.pin || key === "free" ? null : guard(group, who, key, region, w, h);
          apply(region, protect);
        }
      }
    }
  } else for (const region of regionsForState(state.shapes || {}, map)) apply(region);
  recolor(frame.data, look, state.strength, state.adjust, group ? 0 : state.glow);
  ctx.putImageData(frame, 0, 0);
  if (group) scopedBeauty(ctx, group, w, h);
  else makeup(ctx, map, state, w, h);
  if (!group && state.soft) effects(ctx, { soft: state.soft, amount: 0 }, w, h);
  for (const fx of ["light", "vignette", "bubbles", "stars"]) {
    if (state.effects[fx]) effects(ctx, { fx, amount: state.effects[fx] }, w, h);
  }
}

function makeup(ctx, map, state, w, h) {
  if (!map.face || (!state.blush && !state.glitter)) return;
  const face = map.face[0],
    eyes = map.eyes;
  if (!eyes || eyes.length < 2) return;
  const scale = (face.rx * w) / 0.9;
  ctx.save();
  ctx.translate(((eyes[0].x + eyes[1].x) * w) / 2, ((eyes[0].y + eyes[1].y) * h) / 2);
  ctx.rotate(face.angle);
  ctx.scale(scale, scale);
  for (const sign of [-1, 1]) {
    if (state.blush) {
      ctx.save();
      ctx.globalAlpha = state.blush * 0.006;
      ctx.globalCompositeOperation = "soft-light";
      ctx.translate(sign * 0.285, 0.166);
      ctx.scale(1, 0.6);
      const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.216);
      gradient.addColorStop(0, "#ff245c");
      gradient.addColorStop(1, "#ff547700");
      ctx.fillStyle = gradient;
      ctx.fillRect(-0.22, -0.22, 0.44, 0.44);
      ctx.restore();
    }
    if (state.glitter) {
      ctx.globalAlpha = state.glitter / 100;
      ctx.fillStyle = "#fff6fe";
      for (const [pos, y, r] of [
        [0.244, 0.113, 0.009],
        [0.3, 0.099, 0.026],
        [0.35, 0.071, 0.012],
        [0.328, 0.144, 0.006],
      ]) {
        const x = pos * sign;
        ctx.beginPath();
        ctx.moveTo(x - r, y);
        ctx.quadraticCurveTo(x, y, x, y - r * 1.28);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.quadraticCurveTo(x, y, x, y + r * 1.28);
        ctx.quadraticCurveTo(x, y, x - r, y);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
