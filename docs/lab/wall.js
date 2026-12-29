// A straight coat over a tiled wall gives us exact known background pixels.
// Both panels use one pose, the same segmentation and the same moved mesh.
import { buildMesh, warpMesh } from "../mesh.js?v=715";
import { locate, regionsFor } from "../regions.js?v=715";
import { matteAt } from "../smart.js";

const width = 480,
  height = 640;
const map = locate(
  {
    pose: {
      11: [0.3, 0.24, 1],
      12: [0.7, 0.24, 1],
      23: [0.38, 0.58, 1],
      24: [0.62, 0.58, 1],
    },
  },
  width / height,
);
const cy = map.waist[0].y * height;
const distance = (x) => Math.abs(x - width / 2);
const coat = (x) => distance(x) < 80;
const grout = (y) => (Math.abs(y - cy) + 11) % 32 < 3;
const line = (x) => distance(x) >= 86 && distance(x) < 89;
let original;
function paint() {
  const data = new Uint8ClampedArray(width * height * 4);
  const alpha = new Uint8Array(width * height);
  const fabric = [104, 67, 155, 255],
    wall = [222, 228, 222, 255],
    seam = [30, 42, 43, 255];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      data.set(coat(x) ? fabric : grout(y) || line(x) ? seam : wall, 4 * i);
      alpha[i] = coat(x) ? 255 : 0;
    }
  return { data, matte: matteAt({ width, height, data: alpha }, width, height, false) };
}
export function compareWall(amount) {
  original ??= paint();
  const region = regionsFor("waist", { width: amount }, map)[0];
  const mesh = buildMesh(region, width, height, original.matte);
  return [false, true].map((fillGaps) => {
    const data = original.data.slice();
    const frame = { width, height, data };
    warpMesh(frame, mesh, original.matte, fillGaps);
    let copies = 0,
      span = 0;
    for (let y = 0; y < height; y++) {
      if (grout(y)) continue;
      for (let x = 161; x <= 319; x++) {
        // Blue stays above 100 for both the purple fabric and pale wall.
        if (data[4 * (y * width + x) + 2] < 100) copies++;
      }
    }
    for (let x = 0; x < width; x++) {
      const i = 4 * (Math.round(cy) * width + x);
      if (data[i + 2] - data[i + 1] > 30) span++;
    }
    return { frame, stats: { copies, span } };
  });
}
