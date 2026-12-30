import { chooseFile } from "./fixtures.js";
// Uses only bundled demonstration assets. No user gallery or camera required.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir, readFile } from "node:fs/promises";
const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const output = process.env.MIRA_SHOTS_DIR || "tmp/qa";
await mkdir(output, { recursive: true });
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu"],
});
try {
  const p = await b.newPage({
    locale: "ko-KR",
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
  });
  p.setDefaultTimeout(24000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (sel) => p.locator(sel).click();
  const wait = (sel) => p.waitForSelector(sel);
  const shot = async (name) => {
    await p.waitForTimeout(220);
    await p.screenshot({ path: output + "/" + name + ".jpg", quality: 90 });
  };
  const ready = async () => {
    await wait('#bgProtect[data-status="ready"]');
    await wait("#meshView");
    if (await p.getAttribute("#meshView", "aria-pressed") === "false") {
      assert.equal(await p.isVisible("#meshGuide"), false);
      await click("#meshView");
    }
    await wait("#meshGuide");
    await p.waitForFunction(() => document.querySelector("#meshGuide path")?.getAttribute("d")?.length > 80);
    await p.waitForTimeout(320);
  };
  const preview = () => p.locator("#preview").evaluate((canvas) => canvas.toDataURL("image/jpeg", 0.9));
  const number = () => p.locator("#fixedPoints i").count();
  const center = () =>
    p
      .locator("#fixedPoints i")
      .first()
      .evaluate((i) => [parseFloat(i.style.left), parseFloat(i.style.top)]);
  const hit = async (x, y) => {
    const r = await p.locator("#preview").boundingBox();
    await p.touchscreen.tap(r.x + x * r.width, r.y + y * r.height);
    await p.waitForTimeout(250);
  };
  const set = async (k, v) => {
    await p.locator("[data-key=" + k + "]").evaluate((el, v) => {
      el.value = v;
      el.dispatchEvent(new Event("input"));
      el.dispatchEvent(new Event("change"));
    }, v);
    await p.waitForTimeout(225);
  };
  const file = async (selector) => {
    const [dl] = await Promise.all([p.waitForEvent("download"), click(selector)]);
    return readFile(await dl.path());
  };
  const jpeg = async () => {
    await click("#save");
    await wait("#download");
    const data = await file("#download");
    await click("#close");
    return data;
  };
  await p.goto(base + "?try=mesh&lang=ko");
  await chooseFile(p, "royal");
  await ready();
  assert.equal(await p.getAttribute("#meshView", "aria-pressed"), "true");
  await shot("mesh");
  const warped = await preview();
  await click("#holdSpot");
  await hit(0.44, 0.36);
  assert.equal(await number(), 1);
  const [x, y] = await center();
  const pinned = await preview();
  assert.ok(warped !== pinned, "locking the belt must change the warp");
  await click("#undo");
  await p.waitForTimeout(280);
  assert.equal(await number(), 0);
  assert.ok((await preview()) === warped);
  await click("#redo");
  await wait("#fixedPoints i");
  await click("#mirror");
  await p.waitForTimeout(260);
  assert.ok(Math.abs((await center())[0] + x - 100) < 0.01);
  await click("#ratio");
  await click("#ratio");
  await p.waitForTimeout(280);
  await click("#undo");
  await click("#undo");
  await click("#undo");
  await p.waitForTimeout(250);
  assert.ok(Math.abs((await center())[1] - y) < 0.01);
  await hit(0.563, 0.36);
  await click("#holdSpot");
  assert.equal(await number(), 2);
  await shot("pins");
  const first = await jpeg();
  await click("#meshView");
  assert.ok(first.equals(await jpeg()), "guide must not be baked into saved JPGs");
  await click('[data-tool="mix"]');
  await click("#captureSet");
  const recipe = JSON.parse(await file("#exportSet"));
  assert.equal(recipe.shapes.waist.width, -32);
  assert.equal("locks" in recipe, false);
  await click("#close");
  await click('[data-tool="body"]');
  await wait("#releaseSpots");
  await click("#releaseSpots");
  await p.waitForTimeout(250);
  assert.equal(await number(), 0);
  await click("#meshView");
  await click('[data-region="thighs"]');
  await ready();
  await set("width", -36);
  assert.equal(await p.locator("#regions i").count(), 2);
  await shot("legmesh");
  for (const [lang, label] of [
    ["en", "Pin"],
    ["ja", "固定点"],
  ]) {
    await p.setViewportSize({ width: 320, height: 568 });
    await p.goto(base + "?try=mesh&lang=" + lang);
    await chooseFile(p, "royal");
    await ready();
    assert.equal(await p.innerText("#holdLabel"), label);
    await click("#holdSpot");
    await hit(0.431, 0.36);
    assert.equal(await number(), 1);
    await hit(0.431, 0.36);
    assert.equal(await number(), 0);
    await click("#holdSpot");
    await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForTimeout(330);
    assert.ok(await p.isVisible("#meshView"));
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  }
  // On narrow phones the two counters must never wrap a lone "px".
  await p.setViewportSize({ width: 320, height: 640 });
  await p.goto(base + "mesh.html?scene=pair#s0");
  const metrics = p.locator("#warpLab small strong");
  await metrics.first().waitFor();
  assert.deepEqual(await metrics.allTextContents(), ["1,460 px", "3,714 px", "0 px", "3,214 px"]);
  assert.equal(await p.isVisible("#warpLab .testPin"), false);
  assert.ok(
    await p
      .locator("#warpLab small span")
      .evaluateAll((rows) =>
        rows.every((el) => el.scrollWidth <= el.clientWidth + 1 && el.clientHeight < 27),
      ),
  );
  await p.locator("#labStrength").press("End");
  await p.waitForFunction(() => document.querySelector("#warpLab output").value === "100");
  assert.equal(await metrics.nth(2).textContent(), "0 px");
  await click("#warpLab .scenes button:first-child");
  assert.equal(await p.isVisible("#warpLab .testPin"), true);
  await click("#warpLab [data-scene=pair]");
  assert.equal(await p.isVisible("#warpLab .armHint"), true);
  await click("#warpLab [data-scene=wall]");
  assert.equal(await p.isVisible("#warpLab .armHint"), false);
  assert.equal(await p.isVisible("#warpLab .wallHint"), true);
  await p.locator("#labStrength").press("Home");
  await p.waitForFunction(() => document.querySelector("#warpLab output").value === "-100");
  assert.deepEqual(await metrics.allTextContents(), ["728 px", "107 px", "0 px", "107 px"]);
  await p.goto(base + "mesh.html?scene=wall#s0");
  await metrics.first().waitFor();
  assert.deepEqual(await metrics.allTextContents(), ["368 px", "137 px", "0 px", "137 px"]);
  await click("#warpLab [data-scene=jitter]");
  const step = p.getByRole("slider", { name: "소매 추적 프레임" });
  assert.equal(await p.isVisible("#labStrength"), false);
  assert.deepEqual(await metrics.allTextContents(), ["1,460 px", "3,714 px", "0 px", "3,214 px"]);
  for (const [key, frame, sleeve] of [
    ["Home", 1, "0 px"],
    ["End", 10, "0 px"],
    ["ArrowLeft", 9, "1,460 px"],
    ["ArrowLeft", 8, "0 px"],
    ["ArrowLeft", 7, "1,460 px"],
    ["ArrowLeft", 6, "0 px"],
  ]) {
    await step.press(key);
    await p.waitForFunction((n) => document.querySelector("output[for=labFrame]").value === n + "/10", frame);
    assert.equal(await metrics.nth(2).textContent(), sleeve);
  }
  await click("#warpLab [data-scene=palm]");
  const waist = p.getByRole("slider", { name: "허리 폭" });
  await waist.waitFor();
  assert.equal(await p.isVisible("#warpLab .palmHint"), true);
  assert.deepEqual(await metrics.allTextContents(), ["1,051 px", "8,735 px", "0 px", "6,409 px"]);
  await waist.press("Home");
  await p.waitForFunction(() => document.querySelector("#warpLab output").value === "-100");
  assert.deepEqual(await metrics.allTextContents(), ["1,127 px", "13,397 px", "0 px", "8,975 px"]);
  await p.goto(base + "mesh.html?scene=lap#s0");
  const thigh = p.getByRole("slider", { name: "허벅지 폭" });
  await thigh.waitFor();
  assert.equal(await p.isVisible("#warpLab .palmHint"), false);
  assert.deepEqual(await metrics.allTextContents(), ["1,282 px", "532 px", "0 px", "0 px"]);
  await thigh.press("End");
  await p.waitForFunction(() => document.querySelector("#warpLab output").value === "100");
  assert.deepEqual(await metrics.allTextContents(), ["1,461 px", "652 px", "0 px", "0 px"]);
  assert.ok(
    await p.locator("#warpLab .scenes button").evaluateAll((items) =>
      items.every((el) => el.offsetWidth >= 44 && el.offsetHeight >= 44 && el.scrollWidth <= el.clientWidth + 1),
    ),
  );
  await click("#warpLab [data-scene=pin]");
  assert.equal(await p.getByRole("slider", { name: "허리 폭" }).isVisible(), true);
  assert.equal(await step.isVisible(), false);
  assert.equal(await p.isVisible("#labStrength"), true);
  assert.equal(await p.locator("#warpLab canvas").first().getAttribute("width"), "352");
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
  assert.deepEqual(errors, []);
  console.log(
    "Mesh, locks, crop, mirror, undo, JPEG equality, preset privacy, 3 languages, sleeves, gloves, jitter and wall seams passed",
  );
} finally {
  await b.close();
}
