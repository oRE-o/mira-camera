// Optical effects run after the colour grade and portrait pass. The two
// glow scales depend on frame size, not on a fixed blur radius in pixels.
let lights, halo;
function smallCanvas(width, height, previous) {
  const c = previous || document.createElement("canvas");
  if (c.width !== width || c.height !== height) {
    c.width = width;
    c.height = height;
  }
  return c;
}
export function bloom(ctx, w, h, amount) {
  const scale = Math.min(1, 260 / Math.max(w, h));
  const sw = Math.max(1, Math.round(w * scale)),
    sh = Math.max(1, Math.round(h * scale));
  lights = smallCanvas(sw, sh, lights);
  halo = smallCanvas(Math.max(1, Math.round(sw / 5)), Math.max(1, Math.round(sh / 5)), halo);
  const light = lights.getContext("2d", { willReadFrequently: true });
  light.drawImage(ctx.canvas, 0, 0, sw, sh);
  const pixels = light.getImageData(0, 0, sw, sh);
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.24 * d[i] + 0.67 * d[i + 1] + 0.09 * d[i + 2];
    const a = Math.max(0, (y - 136) / 119);
    d[i] *= a;
    d[i + 1] *= a * 0.93;
    d[i + 2] *= a * 0.9;
  }
  light.putImageData(pixels, 0, 0);
  halo.getContext("2d").drawImage(lights, 0, 0, halo.width, halo.height);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 0.004 * amount;
  ctx.drawImage(halo, 0, 0, w, h);
  ctx.globalAlpha = 0.0028 * amount;
  ctx.drawImage(lights, 0, 0, w, h);
  ctx.restore();
}

// Lock grain to output coordinates. Editing a slider or pausing the video
// should not introduce a new random field each time a frame is drawn.
export function grain(d, amount) {
  let n = 12400751;
  for (let i = 0; i < d.length; i += 4) {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    const y = (d[i] + 2 * d[i + 1] + d[i + 2]) / 1020;
    const noise =
      ((n & 255) + ((n >>> 8) & 255) + ((n >>> 16) & 255) - 382.5) *
      amount *
      0.0014 *
      (0.18 + 3.28 * y * (1 - y));
    d[i] += noise;
    d[i + 1] += noise;
    d[i + 2] += noise;
  }
}
