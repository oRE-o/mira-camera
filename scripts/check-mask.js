import { testMedia } from "./fixtures.js";
// Synthetic motion test. The image is bundled. No camera access or stored frames.
// Run the real worker once per frame, then withhold alternate face results to
// compare both fallback paths to the same uninterrupted detections.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu"],
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await testMedia(page);
  await page.goto(base);
  const result = await page.evaluate(async () => {
    const { draw } = await import("./renderer.js");
    const { pairPeople, palette, createRoster, projectPeople } = await import("./people.js");
    const worker = new Worker("./detect.worker.js?v=900");
    const image = new Image();
    image.src = "assets/masked.webp";
    await image.decode();
    const canvas = document.createElement("canvas");
    const input = document.createElement("canvas");
    canvas.width = 540;
    canvas.height = 720;
    const { width: w, height: h } = canvas;
    const ctx = canvas.getContext("2d");
    const aspect = w / h;
    const runs = [createRoster(), createRoster(), createRoster()];
    const sums = [[0, 0, 0], [0, 0, 0]];
    let count = 0;
    for (let i = 0; i < 36; i++) {
      const phase = (i * 2 * Math.PI) / 36;
      const zoom = 1.65 + 0.16 * Math.sin(phase / 2);
      ctx.save();
      ctx.fillStyle = "#c3bead";
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2 + Math.sin(phase) * 60, h * 0.32 + Math.sin(2 * phase) * 12);
      ctx.rotate((11 * Math.sin(phase + 0.8) * Math.PI) / 180);
      ctx.scale(zoom, zoom);
      ctx.drawImage(image, -w / 2, -h * 0.17, w, h);
      ctx.restore();
      draw(input, canvas, {}, null, true, 416);
      const bitmap = await createImageBitmap(input);
      const detections = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("Detector timeout")), 45000);
        worker.onmessage = ({ data }) => {
          clearTimeout(timer);
          resolve(data.results);
        };
        worker.onerror = (e) => reject(new Error(e.message));
        worker.postMessage({ id: i, input: bitmap, kinds: ["face", "pose"], live: true }, [bitmap]);
      });
      for (const pose of detections.pose || []) {
        for (const i of [17, 18, 19, 20])
          if (pose[i]?.length !== 3 || !pose[i].every(Number.isFinite)) throw new Error("Missing hand landmark " + i);
      }
      const time = i * 85;
      const [reference, raw, aligned] = runs.map((roster, index) => {
        const frame = structuredClone(detections);
        if (index && i % 2) frame.face = [];
        const people = pairPeople(frame, aspect);
        for (const p of people) p.colors = palette(input.getContext("2d"), p);
        const rows = roster.step(people, true, time, aspect, () => index === 2);
        const [person] = projectPeople(rows, aspect, aspect, false, () => true, time);
        if (person && (person.map.nose || person.map.lips || person.map.jaw))
          throw new Error("Unexpected lower-face correction");
        return person?.map.face?.[0];
      });
      if (!(i % 2) || !detections.face?.length || !detections.pose?.length) continue;
      if (!reference || !raw || !aligned) throw new Error("Missing masked face in a paired detection");
      for (const [index, face] of [raw, aligned].entries()) {
        sums[index][0] += Math.hypot((face.x - reference.x) * w, (face.y - reference.y) * h);
        sums[index][1] += Math.abs(face.rx - reference.rx) * w;
        sums[index][2] += (Math.abs(face.angle - reference.angle) * 180) / Math.PI;
      }
      count++;
    }
    worker.terminate();
    const [raw, aligned] = sums.map((values) => values.map((n) => n / count));
    return { count, raw, aligned };
  });
  console.log("Simulated loss. Mean errors for center (px), radius (px), roll (degrees)", result);
  assert.ok(result.count >= 12, "Too few paired detections to compare");
  for (const i of [0, 1, 2]) assert.ok(result.aligned[i] < result.raw[i], "No improvement on metric " + i);
} finally {
  await browser.close();
}
