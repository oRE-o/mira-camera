import { recolor } from "./color.js?v=900";

// Small, local colour studies for preset browsing before the user picks a photo.
// Keep the covers distinct and run them through the same colour transform as the editor.
const palettes = [
  ["#561634", "#ff517c", "#ffbea3", "#fff0d3"],
  ["#0d173f", "#5e73e6", "#9eb6f1", "#ff987b"],
  ["#a94218", "#fba328", "#fce391", "#fffbee"],
  ["#6e3493", "#f4b8ed", "#70bfea", "#e5f9ff"],
  ["#0c101c", "#275260", "#89c6c2", "#fddbb8"],
  ["#25272b", "#a36c58", "#ff9567", "#bfd3bc"],
];
export function paintSwatch(cv, entry) {
  const id = entry.id || entry.name;
  const i = id.startsWith("pack") ? +id.slice(4) : [...id].reduce((v, c) => v + c.codePointAt(0), 0);
  const colors = palettes[i % palettes.length];
  cv.width = 320;
  cv.height = 260;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = colors[0];
  ctx.fillRect(0, 0, 320, 260);
  ctx.translate(160, 130);
  ctx.rotate(0.32 + i * 0.68);
  for (const [x, y, r, c] of [
    [-80, 92, 260, 1],
    [123, 12, 250, 2],
    [-30, -160, 195, 3],
  ]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colors[c]);
    g.addColorStop(1, colors[c] + "00");
    ctx.fillStyle = g;
    ctx.fillRect(-250, -250, 500, 500);
  }
  for (let n = 0; n < 5; n++) {
    ctx.beginPath();
    ctx.ellipse(102, -65, 240 + n * 9, 130 + n * 5, 0.2, 0, Math.PI * 2);
    ctx.strokeStyle = "#fff4";
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  const pixels = ctx.getImageData(0, 0, 320, 260);
  const { strength, adjust } = entry.settings;
  recolor(pixels.data, entry, strength, adjust);
  ctx.putImageData(pixels, 0, 0);
}
