import { test } from "node:test";
import assert from "node:assert/strict";
import { tileSampler } from "../docs/resample.js";
import { compareWall } from "../docs/lab/wall.js";
import { locate, regionsFor } from "../docs/regions.js";
import { reshape, warpManual } from "../docs/renderer.js";
import { matteAt } from "../docs/smart.js";

test("shrinking a coat does not draw a second door frame or suppress the edit", () => {
  for (const [strength, copies, span] of [
    [-45, 368, 137],
    [-65, 588, 125],
    [-100, 728, 107],
  ]) {
    const [old, current] = compareWall(strength);
    assert.deepEqual(old.stats, { copies, span });
    assert.deepEqual(current.stats, { copies: 0, span });
    const { data, width, height } = current.frame;
    // Pixels in the originally visible wall, including the true seams, do not move.
    for (let i = 0; i < width * height; i++) {
      if (Math.abs((i % width) - 240) < 80) continue;
      const p = 4 * i;
      if (
        data[p] !== old.frame.data[p] ||
        data[p + 1] !== old.frame.data[p + 1] ||
        data[p + 2] !== old.frame.data[p + 2]
      ) {
        assert.fail("wall changed at pixel " + i);
      }
    }
  }
});

test("expanding a subject may still cover the wall, and zero is exact", () => {
  for (const [width, span] of [
    [0, 159],
    [45, 181],
    [100, 211],
  ]) {
    const [old, current] = compareWall(width);
    assert.equal(current.stats.span, span);
    assert.ok(current.frame.data.every((v, i) => v === old.frame.data[i]));
  }
});

// A two-sided soft mask over a flat wall. The horizontal and vertical
// cases use different axes and lengths, with a perpendicular grout line.
function scene(vertical, brush) {
  const width = 480,
    height = 640;
  const map = locate(
    { pose: { 11: [0.3, 0.24, 1], 12: [0.7, 0.24, 1], 23: [0.38, 0.58, 1], 24: [0.62, 0.58, 1] } },
    width / height,
  );
  const [region] = regionsFor("waist", { width: vertical ? 0 : -65, height: vertical ? -79 : 0 }, map);
  const cx = region.x * width,
    cy = region.y * height;
  const distance = (x, y) => Math.abs(vertical ? y - cy : x - cx) - (vertical ? 50 : 80);
  const seam = (x, y) => (Math.abs(vertical ? x - cx : y - cy) + 11) % 32 < 3;
  const data = new Uint8ClampedArray(width * height * 4);
  const alpha = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const d = distance(x, y);
      const dark = seam(x, y) || (d >= 4 && d < 7);
      alpha[i] = 255 * (0.5 - d / 10);
      data.set(d < 0 ? [104, 67, 155, 255] : dark ? [30, 42, 43, 255] : [222, 228, 222, 255], 4 * i);
    }
  const before = data.slice();
  const mask = matteAt({ width, height, data: alpha }, width, height, false);
  const apply = brush ? warpManual : reshape;
  apply({ width, height, data }, region, null, mask);
  let extra = 0,
    crossing = 0,
    changed = 0,
    exterior = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = (y * width + x) * 4;
      if (distance(x, y) >= 0) {
        if (data[p] !== before[p] || data[p + 1] !== before[p + 1] || data[p + 2] !== before[p + 2])
          exterior++;
      } else if (seam(x, y)) {
        if (data[p + 2] < 100) crossing++;
      } else {
        if (data[p + 2] < 100) extra++;
        if (data[p + 1] > 200) changed++;
      }
    }
  return { extra, crossing, changed, exterior };
}
test("soft masks leave the wall in place and continue cross-lines on either axis", () => {
  for (const vertical of [false, true])
    for (const brush of [false, true]) {
      const result = scene(vertical, brush);
      assert.equal(result.extra, 0);
      assert.ok(result.crossing > 15 && result.changed > 250, JSON.stringify(result));
      assert.ok(result.exterior < 100, JSON.stringify(result));
    }
});

test("an unreliable strip falls back to bilinear color without reading a second person's side", () => {
  const width = 50,
    height = 9;
  const matte = (x) => (x < 20 || x === 22 ? 1 : 0);
  const data = Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => (i % 4 === 3 ? 237 : 232));
  data.fill(26, (4 * width + 26) * 4, (4 * width + 26) * 4 + 3);
  const sample = tileSampler({ width, height, data }, 0, 0, width, height, matte);
  sample(16, 4, 26.25, 4);
  const pos = (4 * width + 16) * 4;
  assert.deepEqual([...data.subarray(pos, pos + 4)], [78, 78, 78, 237]);
});

test("the background cache stays local to one direction and a contiguous silhouette", () => {
  const width = 128,
    height = 4;
  const matte = (x) => Number((x >= 18 && x < 46) || (x >= 80 && x < 105));
  const render = (order) => {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      const x = i % width;
      const g = matte(x) ? 120 : x < 18 ? 40 : x < 80 ? 210 : 65;
      const col = [10, 51, 75, 111].includes(x) ? 4 : g;
      data.set([col, col, col, 255], 4 * i);
    }
    const sample = tileSampler({ width, height, data }, 0, 0, width, height, matte);
    for (const [x, u] of order) sample(x, 2, u, 2);
    return data;
  };
  const requests = [
    [37, 51],
    [40, 51],
    [100, 111],
    [25, 10],
    [42, 51],
    [96, 111],
    [81, 75],
  ];
  const image = render(requests);
  assert.deepEqual(image, render([...requests].reverse()));
  assert.deepEqual(
    requests.map(([x]) => image[4 * (2 * width + x)]),
    [210, 210, 65, 40, 210, 65, 210],
  );
});

test("a background changing to a different surface does not streak across a row", () => {
  const width = 50,
    height = 40;
  const data = new Uint8ClampedArray(width * height * 4);
  const matte = (x) => Number(x < 20);
  // Seven of nine taps share one wall color. Both far-end taps are on a
  // different surface, so extending the majority color would leave a streak.
  for (let i = 0; i < width * height; i++) {
    const x = i % width;
    data.set(x < 20 ? [142, 32, 67, 255] : x <= 26 ? [20, 58, 96, 255] : [138, 156, 174, 255], 4 * i);
  }
  const sample = tileSampler({ width, height, data }, 0, 0, width, height, matte);
  sample(16, 4, 28, 4);
  const p = 4 * (4 * width + 16);
  assert.deepEqual([...data.subarray(p, p + 4)], [138, 156, 174, 255]);
});
