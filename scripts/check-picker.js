// Use only test fixtures in an isolated gallery. Never open the device picker.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { makePreset, starterPresets } from "../docs/presets.js";

const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const source = starterPresets[4];
const shapes = { waist: { width: -41, height: 0, radius: 80, pin: [0.46, 0.48] } };
const pinned = makePreset("Night & Stars ✦", { ...source.settings, shapes }, source);
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu"],
});
try {
  const p = await browser.newPage({
    locale: "ko-KR",
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(25000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript((item) => localStorage.setItem("mira.presets", JSON.stringify([item])), pinned);
  const click = (sel) => p.locator(sel).click();
  const wait = (sel) => p.waitForSelector(sel);
  const toggle = p.getByRole("switch");
  const checkSwitch = async (enabled, caption) => {
    assert.equal(await toggle.getAttribute("aria-checked"), String(enabled));
    assert.equal(await toggle.locator("small").textContent(), caption);
  };
  const photo = async (i) => {
    await click('[data-local="' + i + '"]');
    await wait('body[data-page=studio][data-sample="-1"]');
  };
  const leave = async () => {
    await click("#leave");
    await wait('[data-local="0"]');
    assert.equal(await toggle.count(), 0, "Back must not replay a previous request");
  };
  const waist = async (width, pin = false) => {
    await click("button[data-tool=body]");
    await click("[data-region=waist]");
    assert.equal(await p.inputValue("[data-key=width]"), String(width));
    await p.waitForFunction(() => document.getElementById("tracking")?.textContent);
    assert.equal((await p.innerText("#tracking")) === "직접 지정", pin);
  };

  // A failed file does not consume the request. The first successful apply
  // creates a draft and has its own undo step even on a never-edited photo.
  await p.goto(base + "?lang=ko&page=packs");
  await click('[data-feature=pack4]');
  await p.setInputFiles("#photoFile", { name: "bad.jpg", mimeType: "image/jpeg", buffer: Buffer.from("bad") });
  await wait("#message.show");
  await checkSwitch(true, "다음 사진에 적용");
  await p.setInputFiles("#photoFile", ["tests/fixtures/royal.webp", "tests/fixtures/rose.webp", "tests/fixtures/lilac.webp", "tests/fixtures/meadow.webp"]);
  await photo(0);
  await waist(-13);
  await click("#undo");
  await waist(0);
  await click("#redo");
  await waist(-13);
  await leave();
  assert.equal(await p.locator(".draftMark").count(), 1);
  await photo(0);
  await waist(-13);
  await p.locator("[data-key=width]").evaluate((el) => {
    el.value = -35;
    el.dispatchEvent(new Event("input"));
    el.dispatchEvent(new Event("change"));
  });
  await leave();
  await photo(0);
  await waist(-35);
  await leave();
  await photo(1);
  await waist(0);
  await click("button[data-tool=beauty]");
  assert.equal(await p.inputValue("[data-key=glitter]"), "0");
  await leave();

  // Pinned positions always require a choice when continuing a preview.
  await click("#dock [data-go=mine]");
  await click("[data-feature=user0]");
  await checkSwitch(true, "보정 위치까지 다음 사진에 적용");
  await toggle.click();
  await checkSwitch(false, "보정 위치까지 다음 사진에 적용");
  assert.equal(await toggle.locator("b").textContent(), pinned.name);
  await photo(1);
  await waist(0);
  await leave();
  await click("#dock [data-go=mine]");
  await click('[data-feature=user0]');
  await checkSwitch(true, "보정 위치까지 다음 사진에 적용");
  await photo(1);
  await waist(-41, true);
  await click("#pickAgain");
  await checkSwitch(false, "보정 위치까지 다음 사진에 적용");
  await toggle.press("Space");
  await checkSwitch(true, "보정 위치까지 다음 사진에 적용");
  await photo(0);
  await waist(-41, true);
  await click("#undo");
  await waist(-35);
  await leave();

  // A preset starts on a user-selected photo. Moving on must protect existing edits.
  await click("#dock [data-go=packs]");
  await click("[data-feature=pack4]");
  await checkSwitch(true, "다음 사진에 적용");
  await photo(3);
  await wait("[data-preset=pack4][aria-pressed=true]");
  await click("#pickAgain");
  await checkSwitch(false, "다음 사진에 적용");
  await photo(0);
  await waist(-35);
  await click("#pickAgain");
  await checkSwitch(false, "다음 사진에 적용");

  // A slow decoder must respect the last switch position, even if the user
  // changes it after tapping a thumbnail.
  await toggle.click();
  await p.evaluate(() => {
    const decode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = async function () {
      if (this.src.startsWith("blob:")) {
        HTMLImageElement.prototype.decode = decode;
        await new Promise((resolve) => {
          window.finishDecode = resolve;
        });
      }
      return decode.call(this);
    };
  });
  await click('[data-local="2"]');
  await p.waitForFunction(() => Boolean(window.finishDecode));
  await toggle.click();
  await p.evaluate(() => window.finishDecode());
  await wait('body[data-page=studio][data-sample="-1"]');
  await waist(0);
  assert.equal(await p.isEnabled("#undo"), false);
  assert.deepEqual(errors, []);
  console.log("Gallery presets OK: single use, draft isolation, undo/redo, pinned positions and delayed imports.");
} finally {
  await browser.close();
}
