import { chooseFile, testMedia } from "./fixtures.js";
// Run with npm run demo listening in a separate terminal.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});
try {
  const p = await browser.newPage({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (s) => p.locator(s).click();
  const ready = async () => {
    await p.waitForSelector(".look");
    await p.evaluate(() => document.fonts.ready);
  };
  const set = async (key, val) =>
    p.locator('[data-key="' + key + '"]').evaluate((el, n) => {
      el.value = n;
      el.dispatchEvent(new Event("input"));
      el.dispatchEvent(new Event("change"));
    }, val);
  const photo = () =>
    p.locator("#preview").evaluate((canvas) => {
      const { width: w, height: h } = canvas;
      const ctx = canvas.getContext("2d");
      return ctx.getImageData(0, 0, w, h).data.reduce((a, b, i) => a + b * (i % 13), 0);
    });
  const shot = async (name) => {
    await p.waitForTimeout(220);
    await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
    await p.screenshot({ path: (process.env.MIRA_SHOTS_DIR || "docs/shots") + "/" + name + ".jpg", quality: 89 });
    console.log("checked", name);
  };
  await p.goto(base);
  await shot("home");
  await click('.libTop [data-go="theme"]');
  await shot("dark");
  await click('.libTop [data-go="theme"]');
  await click("#dock [data-go=gallery]");
  await shot("gallery");
  await click("#dock [data-go=packs]");
  await shot("collection");
  await p.goto(base + "?page=gallery&lang=ko");
  await p.setInputFiles("#photoFile", ["tests/fixtures/rose.webp", "tests/fixtures/masked.webp", "tests/fixtures/duo.webp"]);
  await click('[data-local="0"]');
  await p.waitForSelector('body[data-sample="-1"]');
  await click('button[data-tool="adjust"]');
  await set("a0", 10);
  await set("a1", 8);
  await click("#editorMenu");
  await click("[data-do=copyColors]");
  await click("#leave");
  await p.waitForSelector(".draftMark");
  await shot("recent");
  await click('[data-local="1"]');
  await p.waitForSelector('body[data-page="studio"]');
  await click("#editorMenu");
  await p.waitForSelector("[data-do=pasteColors]");
  await shot("colors");
  await click("[data-do=pasteColors]");
  await p.waitForSelector("#message.show", { state: "hidden" });
  await click("#save");
  await click("[data-quality='1']");
  await p.waitForSelector("#download[download]");
  await p.waitForFunction(() => document.querySelector(".fileDetails")?.textContent.includes("1280"));
  await shot("compact");
  await p.goto(base + "?try=eyes&lang=ko");
  await chooseFile(p, "rose");
  await p.waitForSelector("#bgProtect[data-status=ready]", { timeout: 30000 });
  await p.waitForFunction(() => document.querySelectorAll("#regions i").length === 2);
  await set("scale", 18);
  await set("width", 9);
  await click("[data-dial=tilt]");
  await set("tilt", 23);
  await shot("eyes");
  await click("#detail");
  await click("#meshView");
  await p.waitForTimeout(400);
  await shot("area");
  await click("#meshView");
  await click("#detail");
  await click("[data-region=lips]");
  await click("[data-dial=smile]");
  await set("smile", 16);
  await shot("smile");
  await p.goto(base + "?try=mask");
  await chooseFile(p, "masked");
  await p.waitForSelector("#bgProtect[data-status=ready]", { timeout: 30000 });
  await p.waitForSelector("#regions i", { state: "attached" });
  await shot("mask");
  await click("#clearTool");
  await click("[data-region=waist]");
  await p.waitForSelector("#regions i", { state: "attached" });
  await click("#autoEdit");
  await shot("protected");
  await p.goto(base + "?try=camera");
  await chooseFile(p, "rose");
  await ready();
  await click("[data-look=l0]");
  await set("strength",75);
  // Preview an isolated stream for the manual. Never access the host camera.
  await testMedia(p);
  await p.evaluate(async () => {
    const image = new Image();
    image.src = "assets/rose.webp";
    await image.decode();
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 720;
      canvas.height = 960;
      const ctx = canvas.getContext("2d");
      const stream = canvas.captureStream(12);
      const timer = setInterval(() => {
        if (!stream.active) return clearInterval(timer);
        ctx.drawImage(image, 0, 0, 720, 960);
      }, 85);
      return stream;
    };
  });
  await click("#modes [data-mode=camera]");
  await p.waitForSelector("#liveTools");
  await p.waitForFunction(() => document.querySelector("#video").videoWidth === 720);
  await shot("camera");
  await click("#snap");
  await p.goto(base + "?lang=ko");
  await chooseFile(p, "rose");
  await ready();
  await click("[data-look=l0]");
  await set("strength",75);
  const normal = await photo();
  await click('[data-look="l3"]');
  await set("strength", 90);
  await p.waitForTimeout(120);
  assert.notEqual(await photo(), normal);
  await click("#undo");
  assert.equal(await p.locator('[data-key="strength"]').inputValue(), "75");
  await click("#redo");
  await click("#favorite");
  await click("#favorites");
  assert.equal(await p.locator(".look").count(), 1);
  await click("#favorites");
  await click("#pickAgain");
  await chooseFile(p,"royal");
  await click('button[data-tool="body"]');
  await click('[data-region="thighs"]');
  await p.waitForFunction(() => document.querySelectorAll("#regions i").length === 2, null, {
    timeout: 18000,
  });
  await set("width", -21);
  await p.waitForTimeout(2850);
  await shot("body");
  await click("#pickAgain");
  await chooseFile(p,"lilac");
  await click('button[data-tool="body"]');
  assert.equal(await p.locator("[data-key=width]").inputValue(), "0");
  await click('button[data-tool="stars"]');
  await click('[data-fx="stars"]');
  await shot("stars");
  await click("#compare");
  await p.waitForSelector("#original");
  await click("#compare");
  await p.waitForSelector("#original", { state: "hidden" });
  await p.locator("#compare").hover();
  await p.mouse.down();
  await p.waitForSelector("#original");
  await p.mouse.up();
  await p.waitForSelector("#original", { state: "hidden" });
  await click("#save");
  await p.waitForSelector("#download");
  await shot("export");
  const [photoFile] = await Promise.all([p.waitForEvent("download"), click("#download")]);
  const bytes = await readFile(await photoFile.path());
  assert.ok(bytes[0] === 255 && bytes[1] === 216);
  await click("#close");
  await p.setInputFiles("#photoFile", "tests/fixtures/meadow.webp");
  await p.waitForTimeout(210);
  await click('button[data-tool="filters"]');
  await click("[data-look=l1]");
  await shot("filters");
  await click('button[data-tool="mix"]');
  await click('[data-preset="pack0"]');
  await p.waitForTimeout(900);
  await shot("presets");
  await click("#captureSet");
  await shot("sharing");
  await click("#close");
  await click('button[data-tool="filters"]');
  await click('button[data-mode="lab"]');
  await p.fill("#lookName", "Apricot");
  for (const [i, n] of [4, 9, 12, 22, 7, 8].entries()) await set("a" + i, n);
  await shot("lab");
  for (const format of ["json", "cube"]) {
    const [dl] = await Promise.all([p.waitForEvent("download"), click("#" + format)]);
    assert.equal(
      (await readFile(await dl.path(), "utf8")).trim(),
      (await readFile("docs/examples/apricot." + format, "utf8")).trim(),
    );
  }
  await click("#apply");
  assert.equal(await p.locator(".lookName strong").textContent(), "Apricot");
  await p.setInputFiles("#lookFile", "docs/examples/apricot.cube");
  await p.waitForFunction(() => document.querySelectorAll(".look").length === 2);
  await p.setInputFiles("#lookFile", {
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await p.waitForFunction(() => document.querySelector("#message").innerText.includes("v1"));
  assert.equal(await p.locator(".look").count(), 2);
  await p.setInputFiles("#lookFile", "docs/examples/apricot.json");
  await p.waitForFunction(() => document.querySelectorAll(".look").length === 3);
  await p.goto(base + "?try=camera");
  await chooseFile(p, "rose");
  await ready();
  await click('[data-category="내 필터"]');
  await p.waitForFunction(() => document.querySelectorAll(".look").length === 3);
  await click("[data-mode=camera]");
  await p.waitForFunction(() => document.querySelector("video").videoWidth > 0);
  await p.waitForSelector("#liveTools");
  await click("#snap");
  assert.ok(await p.locator("video").evaluate((el) => !el.srcObject));
  await p.evaluate(() => localStorage.clear());
  await p.goto(base + "?try=camera");
  await chooseFile(p, "rose");
  await ready();
  await p.goto(base + "?try=face");
  await chooseFile(p, "rose");
  await click("[data-tool=beauty]");
  await click("#autoEdit");
  await p.waitForFunction(
    () => document.querySelector("#faceStatus")?.textContent.includes("감지됨"),
    null,
    { timeout: 18000 },
  );
  await click("[data-dial=glitter]");
  await shot("beauty");
  await p.goto(base + "?try=duo");
  await chooseFile(p, "duo");
  await p.waitForSelector("#faces [data-person='2']", { timeout: 30000 });
  await shot("duo");
  await click("#faces [data-person='2']");
  await click("button[data-tool=body]");
  await click("[data-region=shoulders]");
  await p.waitForFunction(() => parseFloat(document.querySelector("#regions i")?.style.top) > 40, null, {
    timeout: 30000,
  });
  await set("width", 12);
  await shot("duo-body");
  await click("button[data-tool=mix]");
  await click("[data-preset=pack1]");
  await shot("duo-presets");
  await p.goto(base + "?try=camera");
  await chooseFile(p, "rose");
  await ready();
  await p.setViewportSize({ width: 1440, height: 900 });
  await shot("desktop");
  await click("#pickAgain");
  await chooseFile(p,"nocturne");
  await click("[data-look=l3]");
  await click('button[data-mode="edit"]');
  await click('button[data-tool="adjust"]');
  await set("a0", 12);
  await set("a2", -10);
  await shot("editor");
  for (const [width, height] of [
    [320, 568],
    [360, 667],
    [430, 932],
    [844, 390],
    [768, 1024],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(130);
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector("#preview").getBoundingClientRect().height > 100,
      ),
      width + " layout",
    );
  }
  assert.deepEqual(errors, []);
  console.log("Browser checks passed");
} finally {
  await browser.close();
}
