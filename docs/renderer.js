import { recolor } from "./color.js";

function warp(frame, { x, y, radius, width, height }) {
  if (!width && !height) return;
  const { width: w, height: h, data: d } = frame,
    src = d.slice();
  const rx = (w * radius) / 100,
    ry = rx * 0.83,
    cx = x * w,
    cy = y * h;
  for (let j = Math.max(0, Math.floor(cy - ry)); j < Math.min(h, cy + ry); j++) {
    const dy = (j - cy) / ry;
    for (let i = Math.max(0, Math.floor(cx - rx)); i < Math.min(w, cx + rx); i++) {
      const dx = (i - cx) / rx,
        weight = 1 - dx * dx - dy * dy;
      if (weight <= 0) continue;
      const xx = Math.min(w - 1, Math.max(0, i - (i - cx) * weight * weight * width * 0.004));
      const yy = Math.min(h - 1, Math.max(0, j - (j - cy) * weight * weight * height * 0.004));
      const a = xx | 0,
        b = yy | 0,
        f = xx - a,
        g = yy - b;
      const p = 4 * (b * w + a),
        q = a < w - 1 ? p + 4 : p,
        step = b < h - 1 ? w * 4 : 0;
      for (let c = 0; c < 3; c++) {
        d[4 * (j * w + i) + c] =
          (1 - g) * ((1 - f) * src[p + c] + f * src[q + c]) +
          g * ((1 - f) * src[p + c + step] + f * src[q + c + step]);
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
    let seed = 21;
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
export function draw(canvas, source, state, look, original = false, limit = 1152) {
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
  warp(frame, state);
  recolor(frame.data, look, state.strength, state.adjust, state.glow);
  ctx.putImageData(frame, 0, 0);
  effects(ctx, state, w, h);
}
