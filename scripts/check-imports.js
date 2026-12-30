// Browser integration using only original procedural colour grids and a
// synthetic data-only effect archive. No network access to social platforms.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, webkit, firefox } from "playwright";
import { chooseFile } from "./fixtures.js";
import { parsePreset } from "../docs/presets.js";

function member(name, bytes) {
  const header = Buffer.alloc(512);
  header.write(name, 0);
  header.write(bytes.length.toString(8).padStart(11, "0"), 124);
  header.fill(32, 148, 156);
  header[156] = 48;
  const sum = header.reduce((a, b) => a + b, 0);
  header.write(sum.toString(8).padStart(6, "0") + "\0 ", 148);
  return Buffer.concat([header, bytes, Buffer.alloc((512 - (bytes.length % 512)) % 512)]);
}

function packageFixture(image, lens) {
  const name = "texture/test.png";
  const link = (key, path = name) => {
    const bytes = Buffer.alloc(34 + path.length);
    bytes.write(key);
    bytes.writeUInt32LE(path.length, 30);
    bytes.write(path, 34);
    return bytes;
  };
  const scalar = (key, v) => {
    const bytes = Buffer.alloc(key.length + 16);
    bytes.write(key);
    bytes.writeUInt32LE(5, key.length + 4);
    bytes.writeDoubleLE(v, key.length + 8);
    return bytes;
  };
  const scene = Buffer.concat([
    Buffer.from("FilterV2"),
    link("lutTexture"),
    Buffer.from("lutEnabled"),
    Buffer.alloc(8),
    Buffer.of(1),
    scalar("intensity", 0.48),
    Buffer.from("FilterV2 EyeColor"),
    link("eyeTexture", "texture/lens.png"),
  ]);
  const raw = Buffer.concat([
    member("AmazingFeature/main.scene", scene),
    member("AmazingFeature/" + name, image),
    member("AmazingFeature/texture/lens.png", lens),
    member("ignored.js", Buffer.from("throw Error('never evaluated')")),
    Buffer.alloc(1024),
  ]);
  // A single Zstandard frame composed entirely of uncompressed blocks.
  const header = Buffer.from([40, 181, 47, 253, 0xa0, 0, 0, 0, 0]);
  header.writeUInt32LE(raw.length, 5);
  const chunks = [header];
  for (let p = 0; p < raw.length; p += 65536) {
    const part = raw.subarray(p, p + 65536);
    const code = part.length * 8 + Number(p + part.length === raw.length);
    chunks.push(Buffer.of(code & 255, (code >> 8) & 255, code >> 16), part);
  }
  return { name: "Studio.tar.zst", mimeType: "application/zstd", buffer: Buffer.concat(chunks) };
}

const root = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const engine = { chromium, firefox, webkit }[process.env.MIRA_ENGINE || "chromium"];
const browser = await engine.launch(
  engine === chromium
    ? {
        channel: process.env.BROWSER_CHANNEL || "chrome",
        args: ["--disable-gpu"],
      }
    : {},
);
try {
  const page = await browser.newPage({
    locale: "ko-KR",
    isMobile: engine !== firefox,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(14000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const tap = (sel) => page.locator(sel).tap();
  const wait = (sel) => page.waitForSelector(sel);
  await page.goto(root + "?lang=ko");
  await chooseFile(page);
  const [png, lens] = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d");
    const image = ctx.createImageData(512, 512);
    for (let y = 0; y < 512; y++)
      for (let x = 0; x < 512; x++) {
        const z = Math.floor(x / 64) + Math.floor(y / 64) * 8;
        image.data.set(
          [((63 - (x % 64)) * 255) / 63, ((y % 64) * 255) / 63, (z * 255) / 63, 255],
          4 * (x + y * 512),
        );
      }
    ctx.putImageData(image, 0, 0);
    const out = c.toDataURL();
    c.width = c.height = 128;
    ctx.fillStyle = "#cc0022";
    ctx.beginPath();
    ctx.arc(64, 64, 64, 0, Math.PI * 2);
    ctx.fill();
    return [out, c.toDataURL()].map((s) => s.split(",")[1]);
  });
  const file = { name: "Reversal.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") };
  const effect = packageFixture(file.buffer, Buffer.from(lens, "base64"));
  const broken = { ...effect, name: "Bad.zst", buffer: effect.buffer.subarray(0, 50) };
  const importFiles = (files) => page.setInputFiles("#lookFile", files);
  await importFiles([effect, file, broken]);
  await wait("#sampling");
  assert.equal(await page.locator(".look").count(), 2);
  assert.equal(await page.inputValue("#sampling"), "step");
  assert.equal(await page.inputValue("[data-key=strength]"), "48");
  await tap("#undo");
  assert.equal(await page.inputValue("[data-key=strength]"), "0");
  await tap("#redo");
  await tap("#packageLens");
  assert.equal(await page.getAttribute("#packageLens", "aria-pressed"), "true");
  await tap("#undo");
  assert.equal(await page.getAttribute("#packageLens", "aria-pressed"), "false");
  await page.selectOption("#sampling", "spark");
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [768, 1024],
    [1024, 768],
    [1180, 820],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    for (const selector of ["#packageLens", "#import", "#deleteLut", "#sampling", "[data-key=strength]"]) {
      const hit = await page.locator(selector).evaluate((el) => {
        const b = el.getBoundingClientRect();
        return (
          b.width > 0 &&
          b.height > 0 &&
          el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
        );
      });
      assert.ok(hit, selector + " is clipped at " + width + "×" + height);
    }
  }
  await tap("[data-tool=beauty]");
  await tap("[data-dial=iris]");
  await wait("[data-lens=local1]");
  await page.setInputFiles("#lensFile", effect);
  await wait("[data-lens=local2]");
  await tap("[data-tool=mix]");
  await tap("#captureSet");
  assert.match(await page.innerText("#shareNotice"), /렌즈/);
  const [download] = await Promise.all([page.waitForEvent("download"), tap("#exportSet")]);
  const parsed = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.ok(!Object.hasOwn(parsed.beauty, "lens"));
  const look = parsePreset(parsed);
  assert.equal(look.size, 64);
  assert.equal(look.sampling, "spark");
  assert.equal(look.settings.strength, 48);
  await tap("#close");
  await page.reload();
  await chooseFile(page);
  await tap('[data-category="내 필터"]');
  await wait(".look");
  assert.equal(await page.locator(".look").count(), 2);
  assert.equal(await page.locator("#packageLens").count(), 0);
  const storedLens = await page.evaluate(async () =>
    (await (await import("./lut-store.js")).savedLuts()).some((row) => "contact" in row),
  );
  assert.equal(storedLens, false);
  await importFiles([effect, file]);
  await wait("#sampling");
  assert.equal(await page.locator(".look").count(), 2);
  await tap("#deleteLut");
  await tap("#confirmDelete");
  await page.waitForSelector("#dialog:not([open])", { state: "attached" });
  await page.waitForFunction(() => document.querySelectorAll(".look").length === 1);
  await page.reload();
  await chooseFile(page);
  await tap('[data-category="내 필터"]');
  await wait(".look");
  assert.equal(await page.locator(".look").count(), 1);
  await tap("#pickAgain");
  await tap('[data-go="clear"]');
  await tap("#clearFiles");
  await tap('#dock [data-go="home"]');
  assert.equal(await page.locator(".resume,[data-local]").count(), 0);
  assert.equal(await page.locator("#preview").evaluate((c) => c.width), 1);
  assert.deepEqual(errors, []);
  console.log(
    "FilterV2, PNG and contacts, 6 layouts, presets, partial batches, reload, delete and session cleanup passed.",
  );
} finally {
  await browser.close();
}
