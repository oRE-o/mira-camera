import { test } from "node:test";
import assert from "node:assert/strict";
import { paintTriangle, tintMouth, tintLids, lipMesh, applyMakeup } from "../docs/cosmetics.js";
import { sceneCosmetics } from "../docs/effect-package.js";
import { personal, focus } from "../docs/people.js";
import { makePreset } from "../docs/presets.js";
import { blank } from "../docs/color.js";
import { stocks } from "../docs/stocks.js";

function solid(w, h) {
  const data = new Uint8ClampedArray(4 * w * h);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 200;
    data[i + 3] = 255;
  }
  return { w, h, data };
}
function frame(n = 100) {
  return { width: n, height: n, data: new Uint8ClampedArray(4 * n * n) };
}
test("half-open patches blend once across shared edges and respect the destination alpha", () => {
  const f = frame(20),
    texture = solid(10, 10);
  const a = [0, 0, 1, 1],
    b = [20, 0, 6, 1],
    c = [20, 20, 6, 6],
    d = [0, 20, 1, 6];
  paintTriangle(f, texture, 0.5, a, b, c);
  paintTriangle(f, texture, 0.5, c, d, a);
  for (let i = 0; i < f.data.length; i += 4) {
    assert.equal(f.data[i], 100);
    assert.equal(f.data[i + 3], 0);
  }
  const before = f.data.slice();
  paintTriangle(f, texture, 0.8, b, b, b);
  paintTriangle(f, texture, 0.8, [NaN, 1, 1, 1], d, a);
  assert.deepEqual(f.data, before);
});
test("an open mouth leaves the teeth and the surrounding skin clear, also in the mirror", () => {
  assert.equal(lipMesh(null, 1), undefined);
  assert.equal(lipMesh([[0, 0]], 1), undefined);
  for (const mirrored of [false, true]) {
    const f = frame(),
      texture = solid(230, 115);
    const row = (y) =>
      Array.from({ length: 11 }, (_, i) => [mirrored ? 0.8 - i * 0.06 : 0.2 + i * 0.06, y]);
    tintMouth(f, texture, 0.7, [row(0.3), row(0.4), row(0.6), row(0.7)]);
    const channel = (x, y) => f.data[(y * 100 + x) * 4];
    for (const y of [20, 45, 55, 80]) assert.equal(channel(50, y), 0);
    for (const y of [33, 65]) assert.ok(channel(50, y) > 55);
    assert.equal(channel(4, 50), 0);
  }
});
test("lashes frame each lid, skip a blink and do not cross the pupil", () => {
  const f = frame(),
    texture = solid(400, 200);
  const line = (i, sign) => [0.3 + i * 0.05, 0.5 + sign * 0.07 * Math.sin((i * Math.PI) / 8)];
  const lid = [
    ...Array.from({ length: 9 }, (_, i) => line(i, 1)),
    ...Array.from({ length: 7 }, (_, i) => line(7 - i, -1)),
  ];
  const iris = { lid, openness: 0.1 },
    eye = { rig: { iris, outward: -1 } };
  tintLids(f, texture, 1, eye);
  assert.ok(f.data.every((v) => v === 0));
  iris.openness = 1;
  tintLids(f, texture, 1, eye);
  assert.ok(f.data.some((v) => v > 0));
  assert.equal(f.data[(50 * 100 + 50) * 4], 0);
  applyMakeup(() => assert.fail(), { eyes: [eye] }, { paint: "missing", lashes: 100 });
});
test("makeup follows the selected subject and never embeds textures in a shared preset", () => {
  const s = {
    paint: "paint7",
    lipTint: 62,
    lashes: 18,
    shapes: {},
    soft: 0,
    glow: 0,
    blush: 0,
    glitter: 0,
    strength: 50,
    adjust: blank,
    effects: {},
    target: 1,
    others: {},
  };
  focus(s, 2);
  assert.equal(personal(s).lipTint, 0);
  assert.equal(personal(s).paint, null);
  focus(s, 1);
  assert.equal(s.lashes, 18);
  assert.equal(s.paint, "paint7");
  const file = makePreset("My look", s, stocks[1]);
  assert.doesNotMatch(JSON.stringify(file), /paint7|lipTint|lashes/);
});
function tar(name, bytes) {
  const hdr = Buffer.alloc(512);
  hdr.write("AmazingFeature/" + name);
  hdr.write(bytes.length.toString(8).padStart(11, "0"), 124);
  hdr.fill(32, 148, 156);
  hdr[156] = 48;
  const sum = hdr.reduce((a, b) => a + b, 0);
  hdr.write(sum.toString(8).padStart(6, "0") + "\0 ", 148);
  return Buffer.concat([hdr, bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512)]);
}
function cosmeticFixture({ level = 0.2, missing = false, link = "texture/eyes.png", width = 400 } = {}) {
  function png(w) {
    const h = Buffer.alloc(33);
    h.write("89504e470d0a1a0a", "hex");
    h.write("IHDR", 12);
    h.writeUInt32BE(w, 16);
    h.writeUInt32BE(w / 2, 20);
    return h;
  }
  function tag(name, path) {
    const b = Buffer.alloc(24);
    b.writeUInt32LE(path.length, 20);
    return Buffer.concat([Buffer.from(name), b, Buffer.from(path)]);
  }
  function material(isLip) {
    const p = isLip ? "texture/mouth.png" : link;
    const strength = Buffer.alloc(16);
    strength.writeUInt32LE(5, 4);
    strength.writeDoubleLE(isLip ? level : 0.4, 8);
    return Buffer.concat([
      Buffer.from(isLip ? "FaceMaskLips." : "FaceMaskWhole."),
      Buffer.from("_Intensity"),
      strength,
      tag("_BaseTexture", p),
      tag("_OpacityTexture", p),
      isLip ? tag("_MaskTexture", p) : Buffer.alloc(0),
    ]);
  }
  return Buffer.concat([
    tar(
      "main.scene",
      Buffer.from("FaceMakeupController material/eye.material " + (missing ? "" : "material/lip.material")),
    ),
    tar("material/eye.material", material(false)),
    tar("material/lip.material", material(true)),
    tar("texture/eyes.png", png(width)),
    tar("texture/mouth.png", png(230)),
    Buffer.alloc(1024),
  ]);
}
test("cosmetics parser requires two referenced materials with the expected atlas and valid opacity", () => {
  const c = sceneCosmetics(cosmeticFixture());
  assert.equal(c.lashes.strength, 40);
  assert.equal(c.lipTint.strength, 20);
  for (const args of [
    { level: NaN },
    { level: 2 },
    { missing: true },
    { width: 4096 },
    { link: "../texture/eyes.png" },
  ])
    assert.throws(() => sceneCosmetics(cosmeticFixture(args)));
});
