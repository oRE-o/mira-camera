import { chooseFile } from "./fixtures.js";
// All images are generated samples in the repo. No real camera access.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu"],
});
try {
  const p = await browser.newPage({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    colorScheme: "dark",
  });
  p.setDefaultTimeout(22000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const models = [];
  p.context().on("request", (r) => {
    if (/\.(task|tflite)$/.test(r.url())) models.push(r.url().split("/").at(-1));
  });
  const wait = (s) => p.waitForSelector(s);
  const click = (s) => p.locator(s).click();
  await mkdir("tmp/qa", { recursive: true });
  const settle = () =>
    p.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))),
    );
  const shot = async (name) => {
    await settle();
    await p.screenshot({ path: "tmp/qa/" + name + ".jpg", quality: 92 });
  };
  const set = async (key, n) => {
    await p.locator('[data-key="' + key + '"]').evaluate((el, v) => {
      el.value = v;
      el.dispatchEvent(new Event("input"));
      el.dispatchEvent(new Event("change"));
    }, n);
    await settle();
  };
  const val = (k) => p.inputValue('[data-key="' + k + '"]');
  await p.goto(base);
  await wait('html[data-theme="dark"]');
  await shot("dark");
  assert.deepEqual(models, []);
  await click(".libTop [data-go=theme]");
  await wait('html[data-theme="light"]');
  await p.reload();
  await wait('html[data-theme="light"]');
  await click(".libTop [data-go=settings]");
  await click("[data-do=theme]");
  await click("[data-theme-id=system]");
  await wait('html[data-theme="dark"]');
  await click("#dock [data-go=gallery]");
  await shot("gallery-dark");
  await chooseFile(p,"masked");
  await click("button[data-tool=body]");
  await click("[data-region=face]");
  await click("#maskAssist");
  await wait("#bgProtect[data-status=ready]");
  await p.waitForSelector("#regions i", { state: "attached" });
  assert.equal(await p.getAttribute("#maskAssist", "aria-pressed"), "true");
  const face = await p
    .locator("#regions i")
    .evaluate((el) => [parseFloat(el.style.left), parseFloat(el.style.top)]);
  assert.ok(Math.abs(face[0] - 50) < 7 && Math.abs(face[1] - 17) < 6);
  await click("#autoEdit");
  await settle();
  assert.equal(await val("size"), "-20");
  await shot("mask");
  await set("size", 25);
  assert.equal(await val("height"), "0");
  assert.equal(await val("width"), "0");
  await click("#undo");
  assert.equal(await val("size"), "-20");
  await click("#clearTool");
  await click("[data-region=waist]");
  await p.waitForSelector("#regions i", { state: "attached" });
  await click("#autoEdit");
  assert.equal(await val("width"), "-23");
  await shot("protected");
  await set("radius", 185);
  await set("width", 0);
  const capture = async () =>
    p.locator("#preview").evaluate((c) => {
      const { width: w, height: h } = c;
      const ctx = c.getContext("2d");
      window.baseline = ctx.getImageData(0, 0, w, h).data;
    });
  const changes = async () =>
    p.locator("#preview").evaluate((c) => {
      const { width: w, height: h } = c;
      const d = c.getContext("2d").getImageData(0, 0, w, h).data;
      let columns = 0,
        person = 0;
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const a = 4 * (j * w + i);
          if (
            d[a] === window.baseline[a] &&
            d[a + 1] === window.baseline[a + 1] &&
            d[a + 2] === window.baseline[a + 2]
          )
            continue;
          if (i < w * 0.1 || i > w * 0.9) columns++;
          if (i > w * 0.43 && i < w * 0.57) person++;
        }
      return { columns, person };
    });
  await capture();
  await set("width", -70);
  const locked = await changes();
  await click("#bgProtect");
  await settle();
  const off = await changes();
  console.log("Background column / subject pixels changed", { locked, off });
  // The tracked cage itself now stops before the outer columns. Keep a
  // separate wide, untracked brush as a positive control for segmentation.
  assert.equal(locked.columns, 0);
  assert.equal(off.columns, 0);
  assert.ok(locked.person > 5000 && off.person > 5000);
  await click("#bgProtect");
  await wait("#bgProtect[data-status=ready]");
  await settle();
  assert.deepEqual(await changes(), locked);
  await click("[data-region=free]");
  await set("radius", 200);
  await set("width", 0);
  await capture();
  await set("width", -70);
  const maskedBrush = await changes();
  await click("#bgProtect");
  await settle();
  const bareBrush = await changes();
  console.log("Background positive control", { maskedBrush, bareBrush });
  assert.ok(
    bareBrush.columns > 500 && maskedBrush.columns < bareBrush.columns * 0.08 && maskedBrush.person > 5000,
  );
  await click("#bgProtect");
  await click("#clearTool");
  await click("[data-region=waist]");
  await wait("#bgProtect[data-status=ready]");
  await click("#save");
  await wait("#download");
  await click("#close");
  await click("button[data-tool=adjust]");
  await click("#autoEdit");
  assert.ok((await Promise.all(["a0", "a1", "a2", "a3"].map(val))).some((x) => x !== "0"));
  await click("#undo");
  assert.equal(await val("a1"), "0");
  await click("button[data-tool=beauty]");
  await click("#autoEdit");
  assert.equal(await val("glitter"), "18");
  assert.equal(await val("blush"), "0");
  for (const [w, h, code] of [
    [320, 568, "ja"],
    [360, 740, "en"],
    [844, 390, "en"],
    [1260, 800, "en"],
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await p.goto(base + "?try=mask&lang=" + code);
    await chooseFile(p, "masked");
    await wait("#bgProtect[data-status=ready]");
    await settle();
    const inside = await p.locator(".smartBar").evaluate((el) => {
      const box = el.getBoundingClientRect();
      return [...el.children].every((item) => {
        const r = item.getBoundingClientRect();
        return r.left >= box.left - 1 && r.right <= box.right + 1;
      });
    });
    assert.ok(inside, "toolbar clipped at width " + w);
    assert.doesNotMatch(await p.innerText("#panel"), /[가-힣]/);
  }
  // Verify that eye anchors still work when the entire face model is unavailable.
  const recovery = await browser.newPage({ locale: "ko-KR", viewport: { width: 390, height: 844 } });
  await recovery.context().route("**/face.task", (r) => r.abort());
  await recovery.goto(base + "?try=mask");
  await chooseFile(recovery, "masked");
  await recovery.waitForSelector("#bgProtect[data-status=ready]");
  await recovery.waitForSelector("#regions i", { state: "attached" });
  assert.equal(await recovery.innerText("#tracking"), "자동 감지");
  assert.ok(
    Math.abs((await recovery.locator("#regions i").evaluate((i) => parseFloat(i.style.left))) - 50) < 8,
  );
  assert.deepEqual(errors, []);
  console.log("Theme, eye-based face size, pose-only fallback, auto, undo, save and narrow screens passed.");
} finally {
  await browser.close();
}
