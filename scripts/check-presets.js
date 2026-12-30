import { testMedia, chooseFile } from "./fixtures.js";
// Functional verification with a private test profile. No real camera, clipboard or user photos.
import { checkMediaExport, webShareProbe, verifySharedFile } from "./check-media.js";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu"],
});
const errors = [];
const viewport = { width: 390, height: 844 };
await mkdir("tmp/qa", { recursive: true });
const setup = async () => {
  const p = await browser.newPage({ locale: "ko-KR", viewport, hasTouch: true, isMobile: true });
  p.setDefaultTimeout(18000);
  p.on("pageerror", (err) => {
    errors.push(err.message);
    console.error(err.message);
  });
  await testMedia(p);
  await p.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    });
    if (navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = async () => {
        const img = Object.assign(new Image(), {
          src: window.closeup ? "assets/rose.webp" : "assets/royal.webp",
        });
        await img.decode();
        const c = document.createElement("canvas");
        c.width = 540;
        c.height = 720;
        const ctx = c.getContext("2d");
        window.shiftPerson = (n = 0) => {
          ctx.fillStyle = "#eee";
          ctx.fillRect(0, 0, 540, 720);
          ctx.drawImage(img, n, 0, 540, 720);
        };
        window.shiftPerson();
        const live = c.captureStream(15);
        const id = setInterval(() => {
          if (!live.active) return clearInterval(id);
          ctx.fillRect(0, 0, 1, 1);
        }, 60);
        return live;
      };
  });
  return p;
};
try {
  const p = await setup();
  const click = (s) => p.locator(s).click();
  const wait = () => p.waitForTimeout(240);
  const set = async (key, n) =>
    p.locator('[data-key="' + key + '"]').evaluate((el, n) => {
      el.value = n;
      el.dispatchEvent(new Event("input"));
      el.dispatchEvent(new Event("change"));
    }, n);
  const pick = (key) => click("[data-region=" + key + "]");
  const go = (key) => click("button[data-tool=" + key + "]");
  const photo = async (page = p) =>
    page.locator("#preview").evaluate((c) => c.toDataURL("image/jpeg", 0.92));
  const shot = async (name) => {
    await wait();
    await p.screenshot({ path: "tmp/qa/" + name + ".jpg", quality: 91 });
  };
  const twoLegs = () => p.waitForFunction(() => document.querySelectorAll("#regions i").length === 2);
  await p.goto(base + "?try=camera");
  await chooseFile(p, "rose");
  await p.waitForSelector(".look");
  await go("body");
  await p.waitForSelector("#regions i", { state: "attached" });
  const neutral = await photo();
  await set("width", -23);
  await wait();
  assert.notEqual((await photo()) === neutral, true);
  await pick("eyes");
  await twoLegs();
  await set("height", 24);
  await go("beauty");
  await set("glitter", 92);
  await set("blush", 58);
  await shot("beauty");
  await click("#pickAgain");
  await chooseFile(p,"royal");
  await go("body");
  for (const [k, v] of [
    ["face", -20],
    ["chest", 31],
    ["waist", -22],
    ["thighs", -17],
  ]) {
    await pick(k);
    await p.waitForSelector("#regions i", { state: "attached" });
    if (k === "thighs") await twoLegs();
    await wait();
    const before = await photo();
    await set("width", v);
    await wait();
    assert.ok((await photo()) !== before, "pixel effect " + k);
  }
  await shot("thighs");
  await click("#undo");
  assert.equal(await p.inputValue("[data-key=width]"), "0");
  await click("#redo");
  assert.equal(await p.inputValue("[data-key=width]"), "-17");
  await go("stars");
  await click("[data-fx=stars]");
  await set("amount", 37);
  await click("[data-fx=light]");
  await set("amount", 52);
  await shot("fx");
  await go("beauty");
  await set("soft", 28);
  await set("glitter", 37);
  await go("adjust");
  await set("a3", 18);
  await set("a0", 7);
  await go("mix");
  await click("#captureSet");
  await p.fill("#setName", "밤의 기사 ✦");
  await shot("share");
  await click("#copySet");
  const url = await p.evaluate(() => window.copied);
  assert.match(url, /^https:.*#look=/);
  const [dl] = await Promise.all([p.waitForEvent("download"), click("#exportSet")]);
  const item = JSON.parse(await readFile(await dl.path(), "utf8"));
  assert.deepEqual(item.effects, { stars: 37, light: 52 });
  assert.equal(item.shapes.chest.width, 31);
  assert.equal(item.shapes.thighs.width, -17);
  assert.equal(item.adjust[3], 18);
  assert.equal(item.beauty.glitter, 37);
  await click("#keepSet");
  await wait();
  const expected = await photo();
  const next = await setup();
  await next.goto(base + new URL(url).hash);
  await next.waitForSelector("#keepSet");
  assert.equal(await next.inputValue("#setName"), item.name);
  await next.click("#keepSet");
  await next.waitForSelector(".nextPreset");
  await chooseFile(next,"royal");
  await next.click("button[data-tool=body]");
  await next.click("[data-region=thighs]");
  await next.waitForFunction(() => document.querySelectorAll("#regions i").length === 2);
  await next.waitForTimeout(300);
  const actual = await photo(next);
  if (expected !== actual) console.log("Different image lengths", expected.length, actual.length);
  assert.ok(expected === actual, "full JPEG equality on two independent profiles");
  await next.close();
  await p.goto(base + "?try=camera");
  await chooseFile(p, "rose");
  await p.waitForSelector(".look");
  await go("mix");
  await click("#library");
  assert.equal(await p.locator(".mixCard").count(), 1);
  await click(".mixCard");
  await p.setInputFiles(
    "#lookFile",
    await dl.path().then(async (file) => ({
      name: "preset.json",
      mimeType: "application/json",
      buffer: await readFile(file),
    })),
  );
  await p.waitForSelector("#keepSet");
  await p.uncheck("#withShape");
  await click("#keepSet");
  await go("body");
  await pick("chest");
  assert.equal(await p.inputValue("[data-key=width]"), "0");
  await click("[data-mode=camera]");
  await p.waitForSelector("#liveTools");
  await p.waitForFunction(() => document.querySelector("#tracking").textContent === "추적 중");
  await set("width", 20);
  const center = () =>
    p
      .locator("#regions i")
      .first()
      .evaluate((e) => parseFloat(e.style.left));
  const old = await center();
  await p.evaluate(() => window.shiftPerson(80));
  await p.waitForFunction(
    (old) => parseFloat(document.querySelector("#regions i")?.style.left) < old - 8,
    old,
  );
  console.log("Mirrored live tracking x%", old, await center());
  await shot("live");
  await webShareProbe(p);
  const recordClip = async (share = true) => {
    await click('#clip[aria-label="무음 녹화 시작"]');
    await p.waitForSelector('.recording #clip[aria-label="녹화 종료"]');
    await p.waitForTimeout(1500);
    await click("#clip");
    await p.waitForSelector("#clipFile");
    await p.waitForFunction(() => {
      const video = document.querySelector("#content video");
      return video.videoWidth > 100 && video.readyState >= 2;
    });
    const [clip] = await Promise.all([p.waitForEvent("download"), click("#clipFile")]);
    const bytes = await readFile(await clip.path());
    assert.ok(bytes.length > 1000);
    const ext = clip.suggestedFilename().split(".").pop();
    if (ext === "mp4") assert.equal(bytes.toString("ascii", 4, 8), "ftyp");
    else {
      assert.equal(ext, "webm");
      assert.equal(bytes.readUInt32BE(), 0x1a45dfa3);
      const duration = await p.locator("#content video").evaluate((v) => v.duration);
      assert.ok(Number.isFinite(duration) && duration >= 1, "WebM needs a finite duration");
      await p.locator("#content video").evaluate((v) => {
        v.currentTime = v.duration / 2;
        return v.play();
      });
      await p.waitForFunction(() => {
        const v = document.querySelector("#content video");
        return !v.seeking && v.currentTime > v.duration / 2 + 0.1;
      });
      await p.locator("#content video").evaluate((v) => v.pause());
      console.log("WebM seek and playback passed", duration);
    }
    if (share) await verifySharedFile(p, clip, bytes);
    else assert.equal(await p.isVisible("#shareFile"), false);
    console.log(share ? "Shared identical bytes" : "Download only", clip.suggestedFilename(), bytes.length);
    await click("#close");
    await p.waitForSelector("#clipFile", { state: "detached" });
    assert.ok(await p.locator("#video").evaluate((video) => video.srcObject.active));
    return ext;
  };
  const firstFormat = await recordClip();
  const hasVP8 = await p.evaluate(() => MediaRecorder.isTypeSupported("video/webm;codecs=vp8"));
  if (firstFormat === "mp4" && hasVP8) {
    // Refuse only MP4 startup. Chrome still captures and encodes the actual edited preview.
    await p.evaluate(() => {
      const start = MediaRecorder.prototype.start;
      window.outputs = [];
      MediaRecorder.prototype.start = function (slice) {
        window.outputs.push(this.stream);
        if (this.mimeType.startsWith("video/mp4")) throw new DOMException("Busy", "NotSupportedError");
        return start.call(this, slice);
      };
    });
    assert.equal(await recordClip(), "webm");
    const tracks = await p.evaluate(() =>
      window.outputs.map((s) => s.getTracks().map((tr) => [tr.kind, tr.readyState])),
    );
    assert.ok(tracks.length >= 2);
    for (const stream of tracks) assert.deepEqual(stream, [["video", "ended"]]);
  }
  await p.evaluate(() => {
    window.blockShare = true;
  });
  await recordClip(false);
  await click("#snap");
  assert.equal(await p.locator("#video").evaluate((el) => el.srcObject), null);
  await p.goto(base + "?try=face");
  await chooseFile(p, "rose");
  await go("beauty");
  await p.waitForFunction(() => document.querySelector("#faceStatus")?.textContent === "얼굴 감지됨");
  await p.evaluate(() => {
    window.closeup = true;
  });
  await click("[data-mode=camera]");
  await p.waitForSelector("#liveTools");
  await go("body");
  await pick("face");
  await p.waitForFunction(() => document.querySelector("#tracking").textContent === "추적 중");
  const oldFace = await center();
  await p.evaluate(() => window.shiftPerson(60));
  await p.waitForFunction(
    (old) => parseFloat(document.querySelector("#regions i")?.style.left) < old - 6,
    oldFace,
  );
  console.log("Face tracking x%", oldFace, await center());
  await click("#off");
  await p.goto(base + "?try=body");
  await chooseFile(p, "royal");
  await go("mix");
  await click("[data-preset=pack4]");
  await go("body");
  await pick("thighs");
  await twoLegs();
  assert.equal(await p.inputValue("[data-key=width]"), "-10");
  await p.close();
  const manual = await setup();
  await manual.addInitScript(() => Object.defineProperty(window, "Worker", { value: undefined }));
  await manual.goto(base + "?try=body");
  await chooseFile(manual, "royal");
  await manual.waitForSelector("#tracking");
  await manual.waitForFunction(() => document.querySelector("#tracking").textContent === "수동 모드");
  await manual.click("#preview", { position: { x: 135, y: 190 } });
  await manual.waitForSelector("#regions i", { state: "attached" });
  assert.equal(await manual.innerText("#tracking"), "직접 지정");
  await manual.close();
  await checkMediaExport(setup, base);
  assert.deepEqual(errors, []);
  console.log("All preset, transfer, live tracking and clip checks passed");
} finally {
  await browser.close();
}
