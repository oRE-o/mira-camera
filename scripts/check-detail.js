import { chooseFile } from "./fixtures.js";
// Exercise actual Chrome touch events with a bundled photo and no camera permissions.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome", args: ["--disable-gpu"] });
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "ko-KR",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(18000);
  const settle = () => p.evaluate(() =>
    new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))));
  const tap = async (s) => { await p.locator(s).tap(); await settle(); };
  const value = (k) => p.inputValue('[data-key="' + k + '"]');
  const set = async (k, n) => {
    await tap('[data-dial="' + k + '"]');
    await p.locator(".range:visible input").evaluate((input, n) => {
      input.value = n;
      input.dispatchEvent(new Event("input"));
      input.dispatchEvent(new Event("change"));
    }, n);
    await settle();
  };
  const pixels = () => p.locator("#preview").evaluate((c) => c.toDataURL("image/jpeg", 0.98));
  const transform = () => p.locator("#imagePlane").evaluate((el) => el.style.transform);
  const photo = () => p.locator("#frame").boundingBox();
  const touch = async () => {
    const r = await photo();
    await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    await settle();
  };
  const jpg = async () => {
    await tap("#save");
    const link = p.locator('#download[download$=".jpg"]:visible');
    const bytes = await link.evaluate(async (a) => {
      const blob = await (await fetch(a.href)).blob();
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
    });
    assert.match(bytes.slice(0, 23), /^data:image\/jpeg;base64,/);
    await tap("#close");
    return bytes;
  };

  await p.goto(base + "?lang=ko");
  await tap("[data-fast=face]");
  await p.setInputFiles("#photoFile", "tests/fixtures/masked.webp");
  await p.waitForSelector('body[data-sample="-1"] #bgProtect[data-status=ready]');
  await tap("[data-tool=filters]");
  assert.equal(await value("strength"), "0");
  assert.equal(await p.innerText(".lookName strong"), "원본");
  const neutral = await pixels();
  await tap("#compare");
  assert.ok(neutral === await pixels(), "imported colors changed");
  await tap("#compare");
  await tap("[data-tool=body]");
  await tap("#maskAssist");
  await tap("[data-region=eyes]");
  await p.waitForFunction(() => document.querySelectorAll("#regions i").length === 2);
  await set("tilt", 27);
  await set("spacing", 7);
  await tap("[data-region=lips]");
  await tap("[data-region=eyes]");
  assert.equal(await p.getAttribute(".range:visible input", "data-key"), "spacing");
  await tap("#autoEdit");
  assert.deepEqual(await Promise.all(["tilt","spacing","scale"].map(value)), ["27","7","21"]);
  const saved = await jpg();
  await tap("#detail");
  const first = await transform();
  assert.ok(first && (await p.locator("#preview").boundingBox()).width > (await photo()).width);
  assert.equal(await p.locator(".onphoto").isVisible(), false);
  await tap("#compare");
  assert.equal(await transform(), first);
  await tap("#compare");
  assert.ok(saved === await jpg(), "zoom changed exported JPEG bytes");
  await tap("[data-region=face]");
  assert.notEqual(await transform(), first);
  await set("width", -22);
  await set("size", -6);
  assert.equal(await value("width"), "-22");
  await tap(".range:visible output");
  assert.equal(await value("width"), "-22");
  assert.equal(await value("size"), "0");

  const plus = p.locator(".range:visible .stepUp");
  const point = await plus.boundingBox();
  await p.mouse.move(point.x + point.width / 2, point.y + point.height / 2);
  await p.mouse.down();
  await p.waitForFunction(() => +document.querySelector("[data-key=size]").value >= 3);
  await p.mouse.up();
  await tap("#undo");
  assert.equal(await value("size"), "0");
  await tap("#full");
  await touch();
  await tap("#compare");
  await tap("#compare");
  await p.keyboard.press("Escape");
  assert.equal(await p.innerText("#tracking"), "자동 감지");
  assert.ok(await transform());
  await p.keyboard.press("Escape");
  assert.equal(await transform(), "");
  await touch();
  assert.equal(await p.innerText("#tracking"), "자동 감지");
  await tap("#meshView");

  const cdp = await p.context().newCDPSession(p);
  const frame = await photo();
  const x = frame.x + frame.width * 0.5, y = frame.y + frame.height * 0.5;
  const fingers = (type, xs) => cdp.send("Input.dispatchTouchEvent", {
    type, touchPoints: xs.map((dx, id) => ({ id, x: x + dx, y })),
  });
  await fingers("touchStart", [-22, 22]);
  await fingers("touchMove", [-48, 48]);
  await fingers("touchEnd", []);
  await settle();
  const pinch = await transform();
  assert.ok(pinch && (await p.locator("#preview").boundingBox()).width > frame.width * 1.5);
  await fingers("touchStart", [0]);
  await fingers("touchMove", [25]);
  await fingers("touchEnd", []);
  await settle();
  assert.notEqual(await transform(), pinch);
  assert.equal(await p.innerText("#tracking"), "자동 감지");
  await tap("#holdSpot");
  await fingers("touchStart", [0]);
  await fingers("touchCancel", []);
  await settle();
  assert.equal(await p.locator("#fixedPoints i").count(), 0);
  await touch();
  const marker = await p.locator("#fixedPoints i").boundingBox();
  assert.ok(Math.abs(marker.x + marker.width / 2 - x) < 2 && Math.abs(marker.y + marker.height / 2 - y) < 2);
  await touch();
  assert.equal(await p.locator("#fixedPoints i").count(), 0);
  await tap("#holdSpot");
  await touch();
  assert.equal(await p.innerText("#tracking"), "직접 지정");
  await tap("#undo");
  assert.equal(await p.innerText("#tracking"), "자동 감지");
  await tap("#detail");
  assert.equal(await transform(), "");

  for (const [width,height,lang] of [[320,568,"ja"],[568,320,"en"],[768,1024,"ko"]]) {
    await p.setViewportSize({ width, height });
    await p.goto(base + "?try=duo&lang=" + lang);
    await chooseFile(p, "duo");
    await tap("[data-tool=body]");
    await p.waitForSelector("#portraits [data-person='2']");
    await tap("[data-region=eyes]");
    await tap("#portraits [data-person='1']");
    await p.waitForFunction(() => document.querySelectorAll("#regions i").length === 2);
    await tap("#detail");
    const person = await transform();
    await tap("#portraits [data-person='2']");
    assert.notEqual(await transform(), person);
    await tap("#full");
    await tap("#full");
    await tap("#detail");
    assert.equal(await transform(), "");
  }
  // Hold the pose pass after the eyes have appeared. A cancelled request
  // must not reopen the sheet, and a single Save must suffice on retry.
  await p.setViewportSize({ width: 390, height: 844 });
  let releasePose;
  const gate = new Promise((resolve) => { releasePose = resolve; });
  await p.route("**/pose.task", async (route) => {
    await gate;
    await route.continue();
  });
  await p.goto(base + "?try=eyes&detail=1&lang=ko");
  await chooseFile(p, "rose");
  await p.waitForSelector("#frame.detail");
  await p.waitForFunction(() => document.querySelectorAll("#regions i").length === 2);
  await set("tilt", 12);
  await tap("#maskAssist");
  await tap("#save");
  await p.waitForSelector("#preparingPhoto");
  await tap("#close");
  assert.equal(await p.locator("dialog").isVisible(), false);
  await tap("#save");
  await p.waitForSelector("#preparingPhoto");
  releasePose();
  await p.waitForSelector("#download:visible");
  await tap("#close");
  await tap("[data-region=eyes]");
  assert.equal(await value("tilt"), "12");
  assert.deepEqual(errors, []);
  console.log("Neutral import, independent edits, hold/undo, pinch, pins, group zoom, full screen, delayed save and identical JPEG passed.");
} finally {
  await browser.close();
}
