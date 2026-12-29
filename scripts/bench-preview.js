// Synthetic canvas-to-canvas timings. No camera, model, recording or display.
// With MIRA_BENCH_BASE, serve that local commit's JS in a second module graph
// and alternate the order of both draws. The comparison never checks out files.
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const revision = process.env.MIRA_BENCH_BASE;
if (revision && !/^[0-9a-f]{7,40}$/i.test(revision)) throw new Error("Use a local Git commit hash");
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu"],
});
try {
  const page = await browser.newPage();
  if (revision) {
    execFileSync("git", ["cat-file", "-e", revision + ":docs/renderer.js"]);
    await page.route("**/__baseline__/*.js*", (route) => {
      const file = new URL(route.request().url()).pathname.split("/").pop();
      if (!/^[a-z0-9.-]+\.js$/i.test(file)) return route.abort();
      const body = execFileSync("git", ["show", revision + ":docs/" + file]);
      return route.fulfill({ contentType: "text/javascript", body });
    });
  }
  await page.goto(base);
  const rows = await page.evaluate(async (compare) => {
    const { builtins, parseCube, toCube } = await import("./color.js");
    const { locate } = await import("./regions.js");
    const draw = (await import("./renderer.js")).draw;
    const draws = compare ? [(await import("./__baseline__/renderer.js")).draw, draw] : [draw];
    const w = 540,
      h = 720;
    const canvas = () => Object.assign(document.createElement("canvas"), { width: w, height: h });
    const source = canvas();
    const ctx = source.getContext("2d", { alpha: false, willReadFrequently: true });
    const input = ctx.createImageData(w, h);
    let seed = 98257;
    for (let i = 0; i < w * h; i++) {
      const x = i % w,
        y = (i / w) | 0;
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const z = seed >>> 29;
      input.data.set([x / 2 + z, 255 - y / 3 - z, (x + y) / 5 + z, 255], 4 * i);
    }
    ctx.putImageData(input, 0, 0);
    const pose = {
      11: [0.3, 0.24, 1], 12: [0.7, 0.24, 1],
      13: [0.335, 0.365, 1], 15: [0.335, 0.54, 1],
      14: [0.82, 0.42, 1], 16: [0.84, 0.56, 1],
      23: [0.38, 0.58, 1], 24: [0.62, 0.58, 1],
      25: [0.33, 0.79, 1], 26: [0.68, 0.77, 1],
    };
    const map = locate({ pose }, w / h);
    const mask = {
      width: 192,
      height: 256,
      data: Uint8Array.from({ length: 192 * 256 }, (_, i) => (Math.abs((i % 192) - 96) < 35 ? 255 : 0)),
    };
    const output = draws.map(canvas);
    const contexts = output.map((c) => c.getContext("2d", { alpha: false, willReadFrequently: true }));
    const waist = { width: -45, height: 15, radius: 100 };
    const four = { waist, thighs: { ...waist, width: -25 }, chest: { ...waist, width: 22 } };
    const custom = { adjust: [-12, 10, 13, -2, 6, 4], glow: 37 };
    const cube = parseCube(toCube(builtins[3]));
    function measure(name, shapes, look = builtins[0], extra = {}) {
      const state = { shapes, strength: 75, adjust: [0, 0, 0, 0, 0, 0], glow: 0, effects: {}, ...extra };
      const samples = draws.map(() => []);
      for (let i = 0; i < 72; i++) {
        for (let j = 0; j < draws.length; j++) {
          const k = (i + j) % draws.length;
          const start = performance.now();
          draws[k](output[k], source, state, look, false, h, map, null, mask);
          contexts[k].getImageData(0, 0, 1, 1); // Flush deferred drawing.
          const elapsed = performance.now() - start;
          if (i >= 12) samples[k].push(elapsed);
        }
      }
      if (compare) {
        const [a, b] = contexts.map((c) => c.getImageData(0, 0, w, h).data);
        if (!a.every((v, i) => v === b[i])) throw new Error("Pixel mismatch in " + name);
      }
      const stats = samples.map((times) => {
        times.sort((a, b) => a - b);
        const median = (times[29] + times[30]) / 2;
        return median.toFixed(2) + " / " + times[56].toFixed(2);
      });
      return compare ? { name, baseline: stats[0], current: stats[1] } : { name, current: stats[0] };
    }
    return [
      measure("Rosy", {}),
      measure("Rosy + waist", { waist }),
      measure("Rosy + 4 meshes", four),
      measure("Rosy + waist + adjustments", { waist }, builtins[0], custom),
      measure("17³ CUBE + waist", { waist }, cube),
    ];
  }, !!revision);
  console.log("Chromium", browser.version(), "540 × 720, median / p95 in ms. Synthetic input, no model.");
  if (revision) console.log("Baseline", revision, "matched every output pixel in all five scenes.");
  console.table(rows);
} finally {
  await browser.close();
}
