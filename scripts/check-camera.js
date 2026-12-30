import { testMedia } from "./fixtures.js";
// An isolated profile, bundled pictures and synthetic streams only.
import assert from "node:assert/strict";
import { chromium } from "playwright";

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
  p.setDefaultTimeout(25000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.feeds = [];
    window.stillPasses = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...rest) {
      if (message?.kinds && message.live === false) window.stillPasses++;
      return post.call(this, message, ...rest);
    };
    navigator.mediaDevices.getUserMedia = async () => {
      if (window.hold) {
        window.hold = false;
        const allowed = await new Promise((resolve) => {
          window.reply = resolve;
        });
        window.reply = null;
        if (!allowed) throw new DOMException("Test rejection", "NotAllowedError");
      }
      const image = new Image();
      image.src = window.feeds.length ? "assets/rose.webp" : "assets/duo.webp";
      await image.decode();
      const c = document.createElement("canvas");
      c.width = 540;
      c.height = 720;
      const ctx = c.getContext("2d");
      ctx.drawImage(image, 0, 0, c.width, c.height);
      const stream = c.captureStream(15);
      window.feeds.push(stream);
      const id = setInterval(() => {
        if (!stream.active) return clearInterval(id);
        ctx.fillRect(0, 0, 1, 1);
      }, 65);
      return stream;
    };
  });
  const click = (s) => p.locator(s).click();
  const wait = (s) => p.waitForSelector(s);
  const camera = () => click("#modes [data-mode=camera]");
  const set = (key, n) =>
    p.locator("[data-key=" + key + "]").evaluate((el, value) => {
      el.value = value;
      el.dispatchEvent(new Event("input"));
      el.dispatchEvent(new Event("change"));
    }, n);
  const menu = async (key) => {
    await click("#editorMenu");
    await click("[data-do=" + key + "]");
  };
  const defer = async (open) => {
    await p.evaluate(() => {
      window.hold = true;
    });
    await open();
    await p.waitForFunction(() => !!window.reply);
  };
  const reply = (ok) => p.evaluate((allowed) => window.reply(allowed), ok);
  const stopped = () =>
    p.waitForFunction(() => !document.querySelector("#video").srcObject && window.feeds.every((s) => !s.active));
  const restored = async () => {
    await stopped();
    await wait("#portraits [data-person='2'][aria-pressed=true]");
    await wait("#tools [data-tool=beauty][aria-pressed=true]");
    await wait("[data-dial=blush][aria-pressed=true]");
    await p.waitForFunction(() => document.querySelector("#preview").toDataURL() === window.edited, null, {
      polling: 150,
    });
    assert.equal(await p.inputValue("[data-key=blush]"), "78");
    assert.ok(await p.isEnabled("#undo"));
    assert.ok(await p.isEnabled("#redo"));
  };

  await testMedia(p);
  await p.goto(base + "?lang=ko&page=gallery");
  await p.setInputFiles("#photoFile", ["tests/fixtures/duo.webp", "tests/fixtures/royal.webp"]);
  await click("[data-local='0']");
  await click("#tools [data-tool=body]");
  await wait('#bgProtect[data-status="ready"]');
  await click("#portraits [data-person='2']");
  await click("#meshView");
  const rect = await p.locator("#preview").boundingBox();
  await p.touchscreen.tap(rect.x + 0.72 * rect.width, rect.y + 0.36 * rect.height);
  await p.waitForFunction(() => document.querySelector("#tracking")?.textContent === "직접 지정");
  await set("width", -36);
  await click("#tools [data-tool=beauty]");
  await click("[data-dial=blush]");
  await set("blush", 78);
  await set("glow", 48);
  await click("#undo");
  await p.evaluate(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const preview = document.querySelector("#preview");
    window.parkedPasses = window.stillPasses;
    window.edited = preview.toDataURL();
    window.still = preview.cloneNode();
    window.still.getContext("2d", { alpha: false, willReadFrequently: true }).drawImage(preview, 0, 0);
  });

  await camera();
  await wait("#liveTools");
  await wait("#portraits [data-person='1'][aria-pressed=true]");
  await click("[data-dial=glow]");
  await set("glow", 71);
  await defer(() => click("#live"));
  for (const id of ["snap", "save", "clip", "ratio"]) assert.ok(await p.isDisabled("#" + id));
  await reply(true);
  await p.waitForFunction(() => document.querySelector("#faceStatus")?.textContent === "얼굴 감지됨");
  assert.equal(await p.locator("#people").isVisible(), false);
  await p.evaluate(() => window.feeds.at(-1).getVideoTracks()[0].dispatchEvent(new Event("ended")));
  await restored();
  assert.ok(await p.evaluate(() => window.parkedPasses > 0 && window.stillPasses === window.parkedPasses),
    "the stationary photo was unnecessarily tracked again");
  console.log("A new lens discarded the old group. Losing the stream restored the photo, pin and history.");

  await camera();
  await wait("#liveTools");
  await set("blush", 11);
  await defer(() => click("#live"));
  await reply(false);
  await restored();
  await camera();
  await wait("#liveTools");
  await p.waitForFunction(() => document.querySelector("#preview").width === 540);
  await menu("home");
  await stopped();
  await wait(".resume canvas");
  // Compare the home thumbnail with the still as it looked before opening the camera.
  assert.ok(
    await p.evaluate(() => {
      const actual = document.querySelector(".resume canvas");
      const expected = document.createElement("canvas");
      expected.width = actual.width;
      expected.height = actual.height;
      expected.getContext("2d").drawImage(window.still, 0, 0, actual.width, actual.height);
      return expected.toDataURL() === actual.toDataURL();
    }),
  );
  await click("[data-go=resume]");
  await restored();
  console.log("A rejected lens change and a trip home preserved the edit and stopped every track.");

  await click("#modes [data-mode=lab]");
  await set("a0", 53);
  await menu("gallery");
  await wait("[data-local='0'] .draftMark");
  await click("[data-local='1']");
  await wait("body[data-page=studio]");
  await click("#leave");
  await click("[data-local='0']");
  await restored();
  await click("#redo");
  assert.equal(await p.inputValue("[data-key=glow]"), "48");
  await click("#undo");
  await restored();
  console.log("The lab kept temporary colors separate from photo edits and undo/redo.");

  await defer(camera);
  const count = await p.evaluate(() => window.feeds.length);
  await p.setInputFiles("#photoFile", "tests/fixtures/lilac.webp");
  await wait("#undo:disabled");
  await reply(true);
  await p.waitForFunction((n) => window.feeds.length === n + 1, count);
  await stopped();
  assert.equal(await p.isVisible("#liveTools"), false);
  await click("#leave");
  await click("[data-local='1']");
  await restored();
  console.log("A late camera grant could not replace a newly opened photo.");

  await defer(camera);
  await set("blush", 51);
  await reply(true);
  await wait("#liveTools");
  await set("blush", 14);
  await click("#off");
  await stopped();
  assert.equal(await p.inputValue("[data-key=blush]"), "51");
  await click("#undo");
  assert.equal(await p.inputValue("[data-key=blush]"), "78");
  console.log("A photo edit made during the permission prompt survived turning off the camera.");

  await click("#tools [data-tool=body]");
  await click("[data-region=waist]");
  await click("#meshView");
  const frame = await p.locator("#preview").boundingBox();
  await p.touchscreen.tap(frame.x + 0.9 * frame.width, frame.y + 0.65 * frame.height);
  await p.waitForFunction(() => document.querySelector("#tracking")?.textContent === "직접 지정");
  await set("width", 41);
  for (let i = 0; i < 3; i++) await click("#ratio");
  await p.waitForFunction(() => document.querySelector("#tracking")?.textContent === "화면 밖");
  await camera();
  await wait("#liveTools");
  assert.equal(await p.inputValue("[data-key=width]"), "0");
  await click("#off");
  await stopped();
  await p.waitForFunction(() => document.querySelector("#tracking")?.textContent === "화면 밖");
  assert.equal(await p.inputValue("[data-key=width]"), "41");
  assert.deepEqual(errors, []);
  console.log("Off-screen manual edits stayed on the parked photo and did not activate on the camera.");
} finally {
  await browser.close();
}
