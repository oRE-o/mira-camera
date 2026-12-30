import { test } from "node:test";
import assert from "node:assert/strict";
import { layout, lutHeader, unpackLut } from "../docs/lut.js";
import { frameSize, sceneLut } from "../docs/effect-package.js";
import { blank, recolor, sample } from "../docs/color.js";
import { makePreset, parsePreset, linkFor, readLink } from "../docs/presets.js";
import { stocks } from "../docs/stocks.js";
import { grain } from "../docs/film.js";
import { focus } from "../docs/people.js";
import { drawContacts } from "../docs/lenses.js";

function lattice(n, cols) {
  const width = n * cols,
    height = (n * n) / cols,
    data = new Uint8ClampedArray(n ** 3 * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const z = Math.floor(x / n) + Math.floor(y / n) * cols;
      data.set(
        [x % n, y % n, z, 255].map((v, i) => (i < 3 ? (255 * v) / (n - 1) : v)),
        4 * (y * width + x),
      );
    }
  return { data, width, height };
}
const base = {
  soft: 0,
  glow: 0,
  blush: 0,
  glitter: 0,
  shapes: {},
  effects: {},
  strength: 50,
  adjust: blank,
};
test("square, packed, horizontal and vertical identity LUTs keep every RGB axis and its endpoints", () => {
  for (const [n, columns] of [
    [64, 8],
    [32, 8],
    [32, 32],
    [16, 1],
    [16, 4],
  ]) {
    const lut = unpackLut(lattice(n, columns), "Identity");
    assert.equal(lut.table.byteLength, n ** 3 * 3);
    for (const rgb of [
      [0, 0, 0],
      [255, 0, 0],
      [0, 255, 0],
      [0, 0, 255],
      [254, 81, 117],
      [127, 132, 251],
    ]) {
      const out = [];
      sample(lut, ...rgb, out);
      assert.ok(rgb.every((v, c) => Math.abs(v - out[c]) < 0.51));
    }
  }
});
test("preflight rejects a giant image, a wrong aspect, photo gradients and alpha masks", () => {
  assert.throws(() => layout(4096, 4096));
  assert.throws(() => layout(255, 256));
  const image = lattice(16, 4);
  image.data[3] = 254;
  assert.throws(() => unpackLut(image, "alpha"));
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) image.data.set([x * 4, y * 4, x + y, 255], 4 * (x + y * 64));
  assert.throws(() => unpackLut(image, "non-tiled gradient"));
  assert.throws(() =>
    lutHeader(new DataView(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 1, 0, 0, 0, 0, 0, 0]).buffer)),
  );
  const png = new DataView(new ArrayBuffer(24));
  [0x89504e47, 0x0d0a1a0a, 13, 0x49484452, 512, 512].forEach((v, i) => {
    png.setUint32(i * 4, v);
  });
  assert.equal(lutHeader(png), "image/png");
  png.setUint32(20, 65535);
  assert.throws(() => lutHeader(png));
});
test("package reader accepts one size-bounded frame and rejects extra frames and malformed scenes", () => {
  const frame = Uint8Array.of(40, 181, 47, 253, 0xa0, 0, 4, 0, 0, 3, 32, 0, 0);
  assert.equal(frameSize(frame), 1024);
  assert.throws(() => frameSize(frame.subarray(0, 10)));
  assert.throws(() => frameSize(Uint8Array.from([...frame, ...frame])));
  frame[8] = 12;
  assert.throws(() => frameSize(frame));
  assert.throws(() => sceneLut(new Uint8Array(512)));
  assert.throws(() => sceneLut(new Uint8Array(4096).fill(7)));
});
test("the two single-blue-slice samplers agree with independent integer formulas at all 256 levels", () => {
  const lut = unpackLut(lattice(64, 8), "Levels");
  for (const sampling of ["step", "spark"]) {
    const look = { ...lut, sampling };
    for (let b = 0; b < 256; b++) {
      const z = sampling === "step" ? Math.floor((b * 63) / 255) : b >> 2;
      const expected = Math.round((255 * z) / 63);
      const actual = new Uint8ClampedArray([45, 67, b, 180]);
      recolor(actual, look, 100);
      assert.equal(actual[2], expected);
      assert.equal(actual[3], 180);
      const scalar = [];
      sample(look, 45, 67, b, scalar);
      assert.equal(Math.round(scalar[2]), expected);
    }
  }
});
test("8-bit imports preserve scene parameters in portable float presets and reject invented modes", () => {
  const look = { ...unpackLut(lattice(16, 4), "Table"), sampling: "step", strength: 30, offset: -20 };
  const item = makePreset("Demo", base, look);
  const copy = parsePreset(JSON.parse(JSON.stringify(item)));
  const input = new Uint8ClampedArray([155, 2, 219, 129, 99, 215, 9, 255]);
  for (const t of [0, 15, 30, 70, 100]) {
    const a = input.slice(),
      b = input.slice();
    recolor(a, look, t);
    recolor(b, copy, t);
    assert.deepEqual(a, b);
    if (!t) assert.deepEqual(input, a);
  }
  assert.equal(linkFor(item, "https://example.org"), null);
  for (const bad of [{ sampling: "script" }, { offset: 1001 }, { nominal: 0 }, { injected: "bad" }]) {
    assert.throws(() => parsePreset({ ...item, color: { ...item.color, ...bad } }));
  }
});
test("each original stock shares via short link and preserves built-in contacts, bloom and grain", () => {
  const sig = new Set();
  for (const look of stocks) {
    const state = { ...base, iris: 72, lens: "violet", effects: { bloom: 42, grain: 11 } };
    const file = makePreset("Photo", state, look);
    const link = linkFor(file, "https://example.org");
    assert.ok(link.length < 1024);
    const copy = parsePreset(readLink(new URL(link).hash));
    assert.equal(copy.stock, look.stock);
    assert.equal(copy.settings.lens, "violet");
    assert.equal(copy.settings.iris, 72);
    assert.deepEqual(copy.settings.effects, state.effects);
    assert.equal(copy.table.length, 25 ** 3 * 3);
    assert.ok(copy.table.every((v) => v >= 0 && v <= 255));
    const pixel = new Uint8ClampedArray([185, 81, 61, 255, 69, 109, 167, 127]);
    recolor(pixel, copy, 100);
    sig.add(pixel.join(","));
    assert.throws(() => parsePreset({ ...file, color: { stock: "unknown" } }));
    assert.throws(() => parsePreset({ ...file, beauty: { ...file.beauty, lens: "local1" } }));
  }
  assert.equal(sig.size, 6);
});
test("contacts are per subject, skipped on closed eyes and custom texture handles never travel", () => {
  const s = { ...base, target: 1, others: {}, iris: 80, lens: "local1" };
  focus(s, 2);
  assert.equal(s.iris, 0);
  focus(s, 1);
  assert.equal(s.lens, "local1");
  const file = makePreset("My lens", s, stocks[1]);
  assert.equal(file.beauty.lens, undefined);
  assert.equal(file.beauty.iris, undefined);
  drawContacts(
    {},
    { eyes: [{ rig: { iris: { openness: 0, radius: 0.1, lid: [] } } }] },
    { ...s, lens: "amber" },
    400,
    400,
  );
});
test("film grain is deterministic, luminance-dependent and never modifies alpha", () => {
  const raw = new Uint8ClampedArray(128 * 4).fill(128);
  const a = raw.slice(),
    b = raw.slice();
  grain(a, 52);
  grain(b, 52);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, raw);
  for (let i = 0; i < a.length; i += 4) {
    assert.equal(a[i], a[i + 2]);
    assert.equal(a[i + 3], 128);
  }
});
