import { chooseFile } from "./fixtures.js";
// Only the bundled synthetic demos. No uploads, camera permissions or personal photos.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { linkFor } from "../docs/presets.js";
import { controls } from "../docs/sculpt.js";
import { catalog } from "../docs/locale.js";

const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu"],
});
try {
  const errors = [];
  const makePage = async () => {
    const page = await b.newPage({
      locale: "ko-KR",
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(20000);
    return page;
  };
  const p = await makePage();
  const tap = (selector) => p.locator(selector).tap();
  const settle = (page = p) =>
    page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))),
    );
  const ready = async (page = p) => {
    await page.waitForSelector('#bgProtect[data-status="ready"]');
    await page.waitForFunction(() => document.querySelectorAll("#regions i").length === 2);
    await settle(page);
  };
  const clean = async () => {
    await settle();
    for (const item of ["#meshGuide", "#regions i", "#fixedPoints i"]) {
      assert.equal(await p.locator(item).first().isVisible(), false, item);
    }
  };
  const set = async (key, v) => {
    await tap("[data-dial=" + key + "]");
    await p.locator(".range:visible input").evaluate((input, value) => {
      input.value = value;
      input.dispatchEvent(new Event("input"));
      input.dispatchEvent(new Event("change"));
    }, v);
    assert.equal(await p.inputValue("[data-key=" + key + "]"), String(v));
    await settle();
  };
  const pixels = (page = p) => page.locator("#preview").evaluate((c) => c.toDataURL("image/jpeg", 0.98));
  const val = (k) => p.inputValue("[data-key=" + k + "]");
  const area = () => p.getAttribute("#meshView", "aria-pressed");
  const touch = async (u, v) => {
    const r = await p.locator("#preview").boundingBox();
    await p.touchscreen.tap(r.x + u * r.width, r.y + v * r.height);
    await settle();
  };
  await p.goto(base + "?try=eyes&lang=ko");
  await chooseFile(p, "rose");
  await ready();
  await clean();
  assert.equal(await area(), "false");
  assert.equal(await p.locator(".range:visible input").getAttribute("aria-label"), "눈 크기");
  const original = await pixels();
  const variants = new Set([original]);
  for (const key of Object.keys(controls.eyes)) {
    await set(key, 48);
    await clean();
    const data = await pixels();
    assert.ok(!variants.has(data), "independent pixel effect " + key);
    variants.add(data);
    await tap(".range:visible output");
    await settle();
    assert.ok(original === (await pixels()), "one-dial reset " + key);
  }
  await set("width", 22);
  await set("tilt", -27);
  await set("scale", 25);
  await tap("#undo");
  assert.equal(await val("scale"), "0");
  assert.equal(await val("tilt"), "-27");
  await tap("#redo");
  assert.equal(await val("width"), "22");
  assert.equal(await val("scale"), "25");
  await clean();
  const edited = await pixels();
  await tap("#meshView");
  assert.equal(await area(), "true");
  const outline = p.locator("#meshGuide path");
  assert.equal(await outline.count(), 1);
  assert.equal((await outline.getAttribute("d")).match(/C/g)?.length, 4);
  assert.ok(await outline.isVisible());
  assert.equal(await p.locator("#regions i").first().isVisible(), false);
  assert.ok(edited === (await pixels()));
  await tap("#compare");
  await clean();
  assert.ok(original === (await pixels()));
  await tap("#compare");
  await p.waitForSelector("#meshGuide");
  await tap("#full");
  await clean();
  await tap("#full");
  await tap("#meshView");
  await clean();
  await tap("[data-tool=mix]");
  await tap("#captureSet");
  const [dl] = await Promise.all([p.waitForEvent("download"), tap("#exportSet")]);
  const item = JSON.parse(await readFile(await dl.path(), "utf8"));
  assert.deepEqual(item.shapes.eyes, { width: 22, height: 0, radius: 100, scale: 25, tilt: -27 });
  const next = await makePage();
  await next.goto(base + "?try=eyes&lang=en" + new URL(linkFor(item, base)).hash);
  await next.click("#keepSet");
  await next.waitForSelector(".nextPreset");
  await chooseFile(next);
  await next.click("button[data-tool=body]");
  await next.click("[data-region=eyes]");
  await ready(next);
  assert.ok(edited === (await pixels(next)), "preset must reproduce every eye edit");
  await next.close();
  await tap("#close");
  await tap("[data-tool=body]");
  await ready();
  await tap("#meshView");
  await touch(0.38, 0.41);
  await p.waitForSelector("#regions i");
  assert.equal(await p.locator("#regions i").count(), 1);
  assert.equal(
    await p.locator("#regions i").evaluate((i) => getComputedStyle(i, "::before").content),
    "none",
  );
  assert.equal(await p.locator("[data-dial=spacing]").count(), 0);
  await tap("#meshView");
  await clean();
  await tap("#rescan");
  await ready();
  assert.equal(await val("tilt"), "-27");
  await tap("#holdSpot");
  await touch(0.4, 0.4);
  await p.waitForSelector("#fixedPoints i");
  await tap("#holdSpot");
  await clean();
  await tap("#meshView");
  await p.waitForSelector("#fixedPoints i");
  await tap("[data-tool=beauty]");
  await tap("[data-tool=body]");
  await ready();
  await clean();
  assert.equal(await area(), "false");
  await p.goto(base + "?try=duo&lang=ko");
  await chooseFile(p, "duo");
  await p.waitForSelector('#portraits [data-person="2"]');
  await tap("[data-tool=body]");
  await tap("[data-region=eyes]");
  await ready();
  await tap('#portraits [data-person="1"]');
  await set("spacing", 32);
  await tap('#portraits [data-person="2"]');
  assert.equal(await val("spacing"), "0");
  await set("tilt", 18);
  await tap('#portraits [data-person="1"]');
  assert.equal(await val("spacing"), "32");
  assert.equal(await val("tilt"), "0");
  await clean();
  for (const [lang, width, height] of [
    ["ko", 320, 568],
    ["en", 375, 760],
    ["ja", 360, 742],
    ["en", 844, 390],
    ["ja", 1280, 800],
  ]) {
    await p.setViewportSize({ width, height });
    await p.goto(base + "?try=eyes&lang=" + lang);
    await chooseFile(p, "rose");
    await ready();
    await clean();
    for (const [k, label] of Object.entries(controls.eyes)) {
      const dial = p.locator("[data-dial=" + k + "]");
      assert.equal(await dial.innerText(), catalog.get(label)[lang]);
      await dial.tap();
      const visible = await p.locator(".partControls .range:visible input").getAttribute("data-key");
      assert.equal(visible, k);
      assert.ok(await dial.evaluate((el) => el.offsetHeight >= 44 && el.offsetWidth >= 44));
    }
    assert.ok(
      await p.evaluate(() => {
        const tray = document.getElementById("panel").getBoundingClientRect();
        return (
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll(".smartBar button, .range:not([hidden]) output")].every((el) => {
            const r = el.getBoundingClientRect();
            return r.right <= tray.right + 1 && r.left >= tray.left - 1 && r.bottom <= tray.bottom + 1;
          })
        );
      }),
      lang + " " + width,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Clean preview, outlines, 6 eye controls, JPG pixels, manual recovery, people and 3 locales passed.",
  );
} finally {
  await b.close();
}
