import { chooseFile } from "./fixtures.js";
// New browser context, local test files only. No permission to access a real camera.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});
try {
  const p = await browser.newPage({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const errors = [];
  p.setDefaultTimeout(18000);
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e.message);
  });
  const click = (s) => p.locator(s).click();
  const wait = (s) => p.waitForSelector(s);
  const check = async () => {
    const result = await p.evaluate(() => {
      const current = document.querySelector("#studio[hidden]")
        ? document.querySelector("#libraryApp")
        : document.querySelector("#studio");
      const visible = [current, ...document.querySelectorAll("dialog[open]")];
      const text = visible
        .map(
          (el) =>
            el.innerText +
            " " +
            [...el.querySelectorAll("[aria-label],[title],[placeholder]")]
              .filter((el) => el.getClientRects().length)
              .map((el) => [el.title, el.placeholder, el.getAttribute("aria-label")].join(" "))
              .join(" "),
        )
        .join(" ");
      return {
        lang: document.documentElement.lang,
        text,
        over: document.documentElement.scrollWidth > innerWidth,
        overflow: current.clientWidth > innerWidth,
        weird: current.innerHTML.includes("undefined"),
      };
    });
    assert.ok(!result.over && !result.overflow && !result.weird, JSON.stringify(result));
    if (result.lang !== "ko") assert.doesNotMatch(result.text, /[가-힣]/);
  };
  await mkdir("tmp/qa", { recursive: true });
  const shot = async (name) => {
    await p.waitForTimeout(275);
    await check();
    await p.screenshot({ path: "tmp/qa/ui-" + name + ".jpg", quality: 93 });
  };
  const tab = (k) => click("#tools [data-tool=" + k + "]");
  const language = async (code, editor = false) => {
    if (editor) {
      await click("#editorMenu");
      await click("[data-do=lang]");
    } else await click(".libTop [data-go=lang]");
    await click("[data-lang=" + code + "]");
    await wait("html[lang=" + code + "]");
  };
  await p.goto(base);
  await wait(".launchPads");
  await shot("home");
  assert.equal(await p.locator("img").count(), 0);
  assert.equal(await p.evaluate(() => performance.getEntriesByType("resource").some((r) => r.name.includes(".webp"))), false);
  assert.ok(await p.locator(".launchPads .openPhoto").isVisible());
  await language("ja");
  await shot("ja");
  await p.reload();
  await wait("html[lang=ja]");
  await click("[data-fast=body]");
  await shot("ja-gallery");
  await chooseFile(p,"royal");
  await wait("body[data-sample='-1'][data-tool=body]");
  await p.waitForSelector("#regions i", { state: "attached" });
  await click("[data-dial=height]");
  await click(".range:not([hidden]) .stepUp");
  assert.equal(await p.inputValue("[data-key=height]"), "1");
  await p.locator("[data-key=height]").press("ArrowRight");
  assert.equal(await p.inputValue("[data-key=height]"), "2");
  await shot("ja-shape");
  await language("en", true);
  assert.equal(await p.inputValue("[data-key=height]"), "2");
  await click(".range:not([hidden]) output");
  assert.equal(await p.inputValue("[data-key=height]"), "0");
  await click("#undo");
  assert.equal(await p.inputValue("[data-key=height]"), "2");
  await shot("en-shape");
  for (const tool of ["stars", "beauty", "mix", "filters", "adjust"]) {
    await tab(tool);
    await check();
  }
  await click("[data-dial=a3]");
  await click(".range:not([hidden]) .stepDown");
  assert.equal(await p.inputValue("[data-key=a3]"), "-1");
  await click("#save");
  await wait("#download");
  await shot("en-save");
  const [file] = await Promise.all([p.waitForEvent("download"), click("#download")]);
  assert.match(file.suggestedFilename(), /jpg$/);
  await click("#close");
  await click("#leave");
  await wait("body[data-page=gallery]");
  await click("#dock [data-go=home]");
  await wait(".resume");
  await click(".resume");
  await wait("body[data-page=studio]");
  assert.equal(await p.inputValue("[data-key=a3]"), "-1");
  await click("#pickAgain");
  await p.setInputFiles("#photoFile", ["tests/fixtures/duo.webp", "tests/fixtures/royal.webp"]);
  await wait("[data-local='2']");
  await shot("multi");
  await click("[data-local='0']");
  await wait("body[data-page=studio][data-sample='-1']");
  await tab("beauty");
  await wait("#faces button");
  await shot("en-duo");
  await tab("mix");
  await click("#captureSet");
  await shot("en-preset");
  await p.fill("#setName", "Aurora");
  await click("#keepSet");
  await click("#leave");
  await click("#dock [data-go=mine]");
  await wait("[data-feature=user0]");
  await shot("mine");
  await click("[data-feature=user0]");
  await wait("#pickFile");
  await p.setInputFiles("#photoFile", "tests/fixtures/lilac.webp");
  await wait("body[data-page=studio][data-tool=mix]");
  await wait("[data-preset=user0]");
  await click("#editorMenu");
  await click("[data-do=home]");
  await wait("body[data-page=home]");
  console.log(
    "Three languages, persistent settings, slider changes, undo, upload, resume and download passed",
  );
  await click(".launchPads [data-go=camera]");
  await wait("#liveTools");
  await check();
  await click("#leave");
  await wait("body[data-page=home]");
  assert.ok(await p.locator("#video").evaluate((el) => !el.srcObject));
  for (const [w, h, code] of [
    [320, 568, "ja"],
    [360, 740, "en"],
    [390, 844, "ko"],
    [430, 932, "ja"],
    [768, 1024, "en"],
    [568, 320, "ja"],
    [640, 360, "en"],
    [844, 390, "ko"],
    [1366, 850, "ko"],
  ]) {
    await p.setViewportSize({ width: w, height: h });
    await p.goto(base + "?lang=" + code);
    await wait(".launchPads");
    await shot(code + w);
    await click("#dock [data-go=packs]");
    await check();
    await click("[data-feature=pack0]");
    await chooseFile(p,"rose");
    await wait("body[data-page=studio][data-tool=mix]");
    await wait("[data-preset=pack0][aria-pressed=true]");
    await check();
    await tab("adjust");
    await shot("edit" + w);
    await tab("body");
    await check();
    assert.ok(await p.locator("#preview").evaluate((el) => el.clientHeight > 98), "height " + w);
    if (h <= 390) {
      for (const tool of ["stars", "adjust", "filters"]) {
        await tab(tool);
        await p.waitForFunction(() => document.querySelector("#preview").clientHeight > 120);
        await check();
      }
      const cover = p.locator(".looks .cover").first();
      assert.ok(await cover.evaluate((el) => el.clientWidth >= 48), "filter thumbnail " + w);
      await click("button[data-mode=lab]");
      await p.waitForFunction(() => document.querySelector("#preview").clientHeight > 120);
      await check();
    }
  }
  assert.deepEqual(errors, []);
  console.log("Camera lifecycle and 9 compact, tablet, landscape and desktop layouts passed");
} finally {
  await browser.close();
}
