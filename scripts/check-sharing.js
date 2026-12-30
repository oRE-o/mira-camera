// Isolated profile. Never invoke a real share sheet, clipboard or camera.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { readLink, parsePreset, makePreset } from "../docs/presets.js";
import { parseCube } from "../docs/color.js";
import { checkAndroidShare } from "./check-android-share.js";

const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu"],
});
try {
  const p = await browser.newPage({
    locale: "ko-KR",
    isMobile: true,
    hasTouch: true,
    viewport: { width: 320, height: 568 },
  });
  p.setDefaultTimeout(24000);
  const errors = [],
    downloads = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("download", (file) => downloads.push(file.suggestedFilename()));
  await p.addInitScript(() => {
    window.calls = [];
    window.mode = "deny";
    const send = async (type, data) => {
      window.calls.push(type);
      if (window.mode === "hold")
        return new Promise((resolve, reject) => {
          window.finish = (ok) => (ok ? resolve() : reject(new DOMException("Denied", "NotAllowedError")));
        });
      if (window.mode === "abort") throw new DOMException("Cancelled", "AbortError");
      if (window.mode === "deny") throw new DOMException("Denied", "NotAllowedError");
      if (data.files) window.sentFile = JSON.parse(await data.files[0].text());
      else window.sentLink = data.url;
    };
    Object.defineProperties(navigator, {
      clipboard: { value: { writeText: (url) => send("copy", { url }) } },
      share: { value: (data) => send("share", data) },
      canShare: { value: () => window.mode !== "unsupported" },
    });
  });

  const tap = (id) => p.locator("#" + id).tap();
  const fill = (value) => p.fill("#setName", value);
  const preview = () => p.locator("#smallShot").evaluate((c) => c.toDataURL());
  const read = (url) => readLink(new URL(url).hash);
  const field = () => p.inputValue("#shareText").then(read);
  const absent = async () => assert.equal(await p.locator("#shareText").count(), 0);
  const mode = (value) =>
    p.evaluate((next) => {
      window.mode = next;
      window.calls = [];
      delete window.finish;
    }, value);
  const finish = async (ok = false) => {
    await p.evaluate((ok) => window.finish(ok), ok);
    await p.evaluate(() => new Promise(requestAnimationFrame));
  };
  const load = async (item) => {
    await p.setInputFiles("#lookFile", {
      name: "Mira.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(item)),
    });
    await p.waitForSelector("#presetEditor");
  };
  const file = async (id) => {
    const [download] = await Promise.all([p.waitForEvent("download"), tap(id)]);
    return JSON.parse(await readFile(await download.path(), "utf8"));
  };

  await p.goto(base + "?try=mesh&lang=ko");
  await p.waitForSelector('#bgProtect[data-status="ready"]');
  await p.waitForSelector("#meshView");
  await tap("meshView");
  const rect = await p.locator("#preview").boundingBox();
  await p.touchscreen.tap(rect.x + rect.width * 0.5, rect.y + rect.height * 0.44);
  await p.waitForFunction(() => document.querySelector("#tracking").textContent === "직접 지정");
  await p.locator("button[data-tool=mix]").tap();
  await tap("captureSet");
  await fill("가을");
  await tap("copySet");
  const original = await field();
  assert.ok(original.shapes.waist.pin);
  const pinned = await preview();
  await fill("");
  await absent();
  await tap("withShape");
  assert.ok((await preview()) !== pinned, "empty name blocked a change to the preview");
  assert.doesNotMatch(await p.innerText("#shareNotice"), /직접 지정/);
  await tap("copySet");
  assert.equal(await p.getAttribute("#setName", "aria-invalid"), "true");
  await absent();
  await fill("겨울");
  const stripped = { ...original, name: "겨울", shapes: {} };
  await tap("copySet");
  assert.deepEqual(await field(), stripped);
  await tap("withShape");
  await absent();
  assert.equal((await preview()) === pinned, true);
  await tap("withShape");
  assert.deepEqual(await file("exportSet"), stripped);
  await mode("ok");
  await tap("shareSet");
  assert.deepEqual(read(await p.evaluate(() => window.sentLink)), stripped);
  await tap("keepSet");
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem("mira.presets"))[0]), stripped);
  console.log("Manual position, preview, fallback link, file, Web Share and saved selection agree");

  // Let a preset arrive before the first bundled image has decoded.
  const gate = Promise.withResolvers();
  await p.route(
    "**/assets/rose.webp",
    async (route) => {
      await gate.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await p.goto(base + "?try=edit", { waitUntil: "domcontentloaded" });
  await load(original);
  assert.ok(await p.isHidden("#smallShot"));
  await tap("withShape");
  gate.resolve();
  await p.waitForSelector("#smallShot");
  assert.equal(await p.innerText("#setAlert"), "");
  assert.equal(await p.innerText("#tagline"), "색감");
  await tap("close");

  for (const [lang, label] of [
    ["en", "Preset link"],
    ["ja", "プリセットのリンク"],
    ["ko", "프리셋 링크"],
  ]) {
    await p.goto(base + "?try=edit&lang=" + lang);
    await p.waitForSelector("body[data-sample] [data-key=a0]", { state: "attached" });
    await load(original);
    await tap("copySet");
    assert.deepEqual(await field(), original);
    assert.equal(await p.getAttribute("#shareText", "aria-label"), label);
    await p.setViewportSize({ width: 568, height: 320 });
    assert.ok(
      await p.locator("#dialog").evaluate(async (d) => {
        await document.fonts.ready;
        await Promise.allSettled(d.getAnimations().map((animation) => animation.finished));
        await new Promise(requestAnimationFrame);
        const controls = d.querySelectorAll("#close,.keep,#shareText,.presetActions button");
        return (
          d.scrollWidth <= d.clientWidth &&
          [...controls].every((el) => {
            const r = el.getBoundingClientRect();
            return (
              el.offsetHeight >= 44 &&
              el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
            );
          })
        );
      }),
      lang + " landscape controls",
    );
    await tap("withShape");
    await absent();
    if (lang !== "ko") assert.doesNotMatch(await p.innerText("#setAlert"), /[가-힣]/);
    await tap("close");
    await p.setViewportSize({ width: 320, height: 568 });
  }

  await load(original);
  await mode("hold");
  await tap("shareSet");
  await tap("withShape");
  await finish();
  assert.deepEqual(await p.evaluate(() => window.calls), ["share"], "stale share wrote the clipboard");
  await absent();
  await tap("copySet");
  await fill("New");
  const hint = await p.innerText("#setAlert");
  await finish(true);
  assert.ok(hint && hint === (await p.innerText("#setAlert")), "old copy success replaced the hint");
  await tap("copySet");
  await tap("close");
  await load(original);
  await finish();
  await absent();
  assert.equal(await p.innerText("#setAlert"), "");
  await mode("abort");
  await tap("shareSet");
  assert.deepEqual(await p.evaluate(() => window.calls), ["share"]);
  await absent();
  await tap("close");
  console.log("Three languages, rotation, delayed permissions, reopened editor and cancellation passed");

  const table = parseCube(await readFile("docs/examples/apricot.cube", "utf8"));
  const cube = makePreset("Apricot", parsePreset(original).settings, table);
  await load(cube);
  assert.ok(await p.isDisabled("#copySet"));
  await mode("hold");
  await tap("shareSet");
  await tap("withShape");
  await finish();
  await mode("ok");
  await tap("shareSet");
  await p.waitForFunction(() => window.sentFile);
  const fileOnly = { ...cube, shapes: {} };
  assert.deepEqual(await p.evaluate(() => window.sentFile), fileOnly);
  await mode("unsupported");
  assert.deepEqual(await file("shareSet"), fileOnly);
  assert.equal(downloads.length, 2, "unexpected download from a stale or cancelled request");
  await absent();
  assert.deepEqual(errors, []);
  console.log("CUBE JSON stays file-only, including unavailable and delayed Web Share");
  await checkAndroidShare(browser, base, original);
} finally {
  await browser.close();
}
