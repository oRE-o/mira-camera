import { performance } from "node:perf_hooks";
import { reshape, warpManual } from "../docs/renderer.js";
import { locate, regionsFor } from "../docs/regions.js";
import { matteAt } from "../docs/smart.js";

const pose = {
  11: [0.3, 0.24, 1],
  12: [0.7, 0.24, 1],
  23: [0.38, 0.58, 1],
  24: [0.62, 0.58, 1],
  13: [0.335, 0.365, 1],
  15: [0.335, 0.54, 1],
  14: [0.82, 0.42, 1],
  16: [0.84, 0.56, 1],
  25: [0.33, 0.79, 1],
  26: [0.68, 0.77, 1],
  27: [0.27, 0.96, 1],
  28: [0.76, 0.92, 1],
};
const map = locate({ pose }, 0.75);
const matte = {
  width: 192,
  height: 256,
  data: Uint8Array.from({ length: 192 * 256 }, (_, i) => (Math.abs((i % 192) - 96) < 35 ? 255 : 0)),
};
const n = 60;
console.log(
  "Synthetic 3:4 RGBA tile, foreground matte enabled. Times in ms. Excludes model, camera, color and display.",
);
console.log(process.version, process.platform, process.arch);
const bench = (part, modern, size) => {
  const w = size * 0.75,
    h = size;
  const f = { width: w, height: h, data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => i % 255) };
  const source = f.data.slice();
  const mask = matteAt(matte, w, h, false);
  const targets = regionsFor(part, { width: -45, height: 15 }, map);
  const samples = [];
  for (let j = 0; j < n + 12; j++) {
    f.data.set(source);
    const start = performance.now();
    for (const t of targets) {
      if (modern) reshape(f, t, null, mask);
      else warpManual(f, t, null, mask);
    }
    if (j >= 12) samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  return {
    median: +((samples[n / 2 - 1] + samples[n / 2]) / 2).toFixed(2),
    p95: +samples[Math.ceil(n * 0.95) - 1].toFixed(2),
  };
};
const rows = [];
for (const s of [720, 1220])
  for (const part of ["waist", "thighs"]) {
    const old = bench(part, false, s);
    const mesh = bench(part, true, s);
    rows.push({
      part,
      size: s * 0.75 + " × " + s,
      "oval median": old.median,
      "oval p95": old.p95,
      "mesh median": mesh.median,
      "mesh p95": mesh.p95,
    });
  }
console.table(rows);
