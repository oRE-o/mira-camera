// A striped cuff and a glove over the first leg. Keep the same joints,
// triangle solver and slider value on both sides of the comparison.
import { projectPerson } from "../people.js?v=715";
import { regionsFor } from "../regions.js?v=715";
import { reshape } from "../renderer.js?v=715";

const w = 480, h = 640;
const joints = {
  11: [146, 160], 12: [334, 160],
  13: [92, 316], 15: [166, 389], 17: [192, 420], 19: [208, 399],
  23: [168, 300], 24: [312, 300],
  25: [151, 460], 26: [336, 465], 27: [128, 610], 28: [332, 610],
};
export const seated = {
  id: 1,
  pose: Object.fromEntries(Object.entries(joints).map(([id, [x, y]]) => [id, [x / w, y / h, 0.95]])),
};
const { map } = projectPerson(seated, w / h, w / h, false);
const sleeve = 1, glove = 2, leg = 3;
let sample;

function paint() {
  const data = new Uint8ClampedArray(w * h * 4);
  const labels = new Uint8Array(w * h);
  const palette = [
    0xf6eef7, 0xe7dceb, 0x5746ae, 0x9383e4, 0x2f2269, 0xf9bbd7,
    0xff9d46, 0x943946, 0xffdb79, 0x13616a, 0x173451, 0x78eccf, 0xfffbdd,
  ].map((hex) => [hex >> 16, (hex >> 8) & 255, hex & 255, 255]);
  const length = Math.hypot(74, 73);
  const handLength = Math.hypot(34, 20);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let shade = x % 20 === 0 || y % 20 === 0 ? 1 : 0;
      const side = x - 168 + (17 * (y - 300)) / 160;
      const edge = Math.abs(side) - (36 - (y - 300) * 0.043);
      if (edge <= 0 && y >= 280) {
        labels[i] = leg;
        shade = (side + 60) % 12 < 1.3 || y % 14 < 1.3 ? 3 : 2;
        if (edge > -2 || (edge < -5 && edge > -9)) shade = 4;
        if (edge < -6 && edge > -8) shade = 5;
      }
      const dx = x - 166, dy = y - 389;
      const along = (dx * 34 + dy * 20) / handLength;
      const across = Math.abs(dx * 20 - dy * 34) / handLength;
      const radius = Math.hypot(across, Math.max(-along, 0, along - handLength));
      if (radius <= 11) {
        labels[i] = glove;
        shade = radius > 9 ? 10 : radius > 7.8 ? 11 : 9;
        if (Math.abs(along - 29) + across * 1.4 < 8) shade = 11;
        if (Math.abs(along - 29) + across * 1.4 < 4) shade = 12;
      }
      const u = -(74 * dx + 73 * dy) / length;
      const v = Math.abs(73 * dx - 74 * dy) / length;
      if (u >= 0 && u <= length && v <= 13) {
        labels[i] = sleeve;
        shade = u < 14 ? 7 : u % 14 < 3 ? 8 : 6;
        if (v > 11 || u % 14 < 1.5) shade = 7;
        if (u > 2 && u < 12 && v < 10) shade = u < 5 || u > 9 ? 8 : 6;
      }
      data.set(palette[shade], 4 * i);
    }
  }
  return { data, labels };
}

export function compareLap(width) {
  sample ??= paint();
  const [region] = regionsFor("thighs", { width }, map);
  const unprotected = { ...region, rig: { ...region.rig, arms: [] } };
  return [unprotected, region].map((target) => {
    const frame = { width: w, height: h, data: sample.data.slice() };
    reshape(frame, target, null, null);
    const original = new Uint32Array(sample.data.buffer);
    const edited = new Uint32Array(frame.data.buffer);
    const changes = [0, 0, 0, 0];
    for (let i = 0; i < original.length; i++) {
      if (original[i] !== edited[i]) changes[sample.labels[i]]++;
    }
    return { frame, stats: { sleeve: changes[sleeve], glove: changes[glove], leg: changes[leg] } };
  });
}
