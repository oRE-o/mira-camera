// Use exactly the same measured joints, including the neighbor's elbows,
// for both images. Only the cross-person sleeve constraint changes.
import { createRoster, projectPeople, projectPerson } from "../people.js?v=715";
import { regionsFor } from "../regions.js?v=715";
import { guard, reshape } from "../renderer.js?v=715";

const w = 480,
  h = 640;
export const pair = [
  {
    id: 1,
    pose: {
      11: [0.164, 0.245, 1],
      12: [0.456, 0.245, 1],
      23: [0.214, 0.59, 1],
      24: [0.406, 0.59, 1],
      25: [0.21, 0.82, 1],
      26: [0.41, 0.82, 1],
    },
  },
  {
    id: 2,
    pose: {
      11: [0.53, 0.225, 1],
      12: [0.89, 0.225, 1],
      13: [0.535, 0.43, 1],
      15: [0.258, 0.486, 1],
      23: [0.592, 0.61, 1],
      24: [0.828, 0.61, 1],
    },
  },
];
const group = projectPeople(pair, w / h, w / h, false);
const first = projectPerson(pair[0], w / h, w / h, false);
const cx = Math.round(group[0].map.waist[0].x * w);
const cy = Math.round(group[0].map.waist[0].y * h);
const elbow = pair[1].pose[13],
  wrist = pair[1].pose[15];
const ex = elbow[0] * w,
  ey = elbow[1] * h;
const dx = wrist[0] * w - ex,
  dy = wrist[1] * h - ey;
const length = Math.hypot(dx, dy);
const radius = 0.08 * (pair[1].pose[12][0] - pair[1].pose[11][0]) * w;
let pixels, masks;
function paint() {
  pixels = new Uint8ClampedArray(w * h * 4);
  masks = new Uint8Array(w * h);
  const colors = [
    [245, 242, 247, 255],
    [213, 204, 225, 255],
    [88, 73, 156, 255],
    [188, 190, 244, 255],
    [255, 146, 192, 255],
    [37, 104, 106, 255],
    [123, 200, 182, 255],
    [246, 168, 75, 255],
    [133, 73, 25, 255],
  ];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const grid = (x - cx + w) % 18 < 2 || (y - cy + h) % 18 < 2;
      const i = y * w + x;
      let color = grid ? 1 : 0;
      if (Math.abs(cx - x) < 59 + 14 * Math.min(1, ((y - cy) / 100) ** 2)) {
        masks[i] = 1;
        color = Math.abs(y - cy) < 5 ? 4 : grid ? 3 : 2;
      }
      if (Math.abs(341 - x) < 77 + 14 * Math.min(1, ((y - cy) / 100) ** 2)) color = grid ? 6 : 5;
      if (Math.abs(x - ex) < radius && y <= ey) color = Math.abs(x - ex) > radius - 3 || y % 16 < 3 ? 8 : 7;
      const along = Math.max(0, Math.min(length, ((x - ex) * dx + (y - ey) * dy) / length));
      const d = Math.hypot(x - ex - (along * dx) / length, y - ey - (along * dy) / length);
      if (d <= radius) {
        masks[i] = 2;
        color = d > radius - 3 || along % 16 < 3 ? 8 : 7;
      }
      pixels.set(colors[color], 4 * i);
    }
  }
}
export function compareOverlap(amount) {
  return compareMaps(amount, [first.map, group[0].map]);
}

// Replay from the start so seeking backwards never borrows a later detection.
export const sequence = [0.56, 0.54, 0.56, 0.54, 0.54, 0.54, 0.54, 0.56, 0.42, 0.56].map(
  (confidence, i) => ({ confidence, time: i * 85 }),
);
export function compareTracking(index) {
  const roster = createRoster();
  let tracks;
  for (const { time, confidence } of sequence.slice(0, index + 1)) {
    const detections = pair.map(({ id, pose }) => ({
      x: (pose[11][0] + pose[12][0]) / 2,
      y: 0.16,
      size: 0.13,
      colors: [id * 80],
      pose: Object.fromEntries(Object.entries(pose).map(([key, point]) => [key, [...point]])),
    }));
    for (const joint of [13, 15]) detections[1].pose[joint][2] = confidence;
    tracks = roster.step(detections, true, time, w / h);
  }
  // Both views receive the same joints. Only the right has recent observations.
  const single = tracks.map(({ id, pose }) => ({ id, pose }));
  const maps = [single, tracks].map(
    (rows) => projectPeople(rows, w / h, w / h, false, undefined, sequence[index].time)[0].map,
  );
  return compareMaps(-45, maps);
}
function compareMaps(amount, maps) {
  if (!pixels) paint();
  return maps.map((map) => {
    const region = regionsFor("waist", { width: amount }, map)[0];
    const frame = { width: w, height: h, data: pixels.slice() };
    // Keep the same waist-midpoint protection in both runs.
    reshape(frame, region, guard(group, group[0], "waist", region, w, h), null);
    const stats = { sleeve: 0, subject: 0 };
    for (let i = 0; i < masks.length; i++) {
      const j = i * 4;
      if (
        !masks[i] ||
        (pixels[j] === frame.data[j] &&
          pixels[j + 1] === frame.data[j + 1] &&
          pixels[j + 2] === frame.data[j + 2])
      )
        continue;
      if (masks[i] === 2) stats.sleeve++;
      else stats.subject++;
    }
    return { frame, stats };
  });
}
