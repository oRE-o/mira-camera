// A glove across a checkered jacket. Both sides use the same triangle
// solver and joint positions. Only the two hand landmarks are withheld
// from the first run. No camera, image files or detector are involved.
import { projectPerson } from "../people.js?v=715";
import { regionsFor } from "../regions.js?v=715";
import { reshape } from "../renderer.js?v=715";

const width = 480, height = 640;
const joints = {
  11: [144, 152], 12: [336, 152],
  13: [71, 398], 15: [125, 303], 17: [181, 314], 19: [190, 264],
  23: [169, 372], 24: [311, 372],
};
export const gesture = {
  id: 1,
  pose: Object.fromEntries(Object.entries(joints).map(([id, [x, y]]) => [id, [x / width, y / height, 0.96]])),
};

function stroke(from, to, fraction = 1) {
  const [ax, ay] = from;
  const dx = to[0] - ax, dy = to[1] - ay;
  return (x, y) => {
    const t = Math.max(0, Math.min(fraction, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - ax - t * dx, y - ay - t * dy);
  };
}

function paint() {
  const data = new Uint8ClampedArray(width * height * 4);
  const labels = new Uint8Array(width * height);
  const colors = [
    0xf8edf5, 0xeedfeb, 0x534594, 0x7364ba, 0xb3a6ef, 0x322465, 0xffbbd7,
    0x782839, 0xe64d59, 0xffb269, 0xfffeda, 0x12585e, 0x39c7ad, 0x8bffdc,
  ].map((v) => [v >> 16, (v >> 8) & 255, v & 255, 255]);
  const [elbow, wrist, pinky, index] = [13, 15, 17, 19].map((id) => joints[id]);
  const sleeve = stroke(elbow, wrist);
  const left = stroke(wrist, index), right = stroke(wrist, pinky);
  const hand = stroke(wrist, [185.5, 289], 0.56);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let ink = x % 20 === 0 || y % 20 === 0 ? 1 : 0;
      const edge = 84 + 0.0015 * (y - 289) ** 2 - Math.abs(x - 240);
      if (edge >= 0 && y > 165 && y < 388) {
        labels[i] = 2;
        ink = (x % 36 < 18) === (y % 36 < 18) ? 2 : 3;
        if (x % 18 < 1 || y % 18 < 1) ink = 4;
        if (edge < 2 || Math.abs(x - 240) <= 5) ink = 5;
        if (edge > 4 && edge < 6) ink = 6;
        if (Math.hypot(x - 240, y - 288) <= 4) ink = 10;
      }
      const radius = Math.min(hand(x, y) - 10, left(x, y) - 5, right(x, y) - 5);
      if (radius <= 0) {
        labels[i] = 1;
        ink = radius > -1.8 ? 11 : radius > -3 ? 13 : 12;
        const star = Math.abs(x - 151) + Math.abs(y - 297) * 0.8;
        if (star < 8) ink = star < 5 ? 10 : 11;
      }
      const across = sleeve(x, y);
      const along = ((125 - x) * 54 + (y - 303) * 95) / Math.hypot(54, 95);
      if (along >= -3 && across <= 12) {
        labels[i] = 1;
        ink = across > 10 || along % 14 < 1 ? 7 : along % 14 < 4 ? 9 : 8;
        if (along < 8 && across < 10) ink = along > 0 && along < 5 ? 10 : 9;
      }
      data.set(colors[ink], 4 * i);
    }
  }
  return { data, labels };
}

let sample;
export function comparePalm(amount) {
  sample ??= paint();
  return [false, true].map((protect) => {
    const pose = { ...gesture.pose };
    if (!protect) {
      delete pose[17];
      delete pose[19];
    }
    const { map } = projectPerson({ pose, id: 1 }, 0.75, 0.75, false);
    const [region] = regionsFor("waist", { width: amount }, map);
    const frame = { width, height, data: sample.data.slice() };
    reshape(frame, region, null, null);
    const before = new Uint32Array(sample.data.buffer), after = new Uint32Array(frame.data.buffer);
    const changes = [0, 0, 0];
    for (let i = 0; i < before.length; i++) if (before[i] !== after[i]) changes[sample.labels[i]]++;
    return { frame, stats: { glove: changes[1], jacket: changes[2] } };
  });
}
