import { testMedia } from "./fixtures.js";
// Tests use test fixtures and an isolated profile, never a personal gallery.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
await mkdir("tmp/qa", { recursive: true });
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
  });
  p.setDefaultTimeout(20000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (sel) => p.locator(sel).click();
  const wait = (sel) => p.waitForSelector(sel);
  const val = (k) => p.inputValue("[data-key=" + k + "]");
  const set = (k, n) =>
    p.locator("[data-key=" + k + "]").evaluate((el, v) => {
      el.value = v;
      el.dispatchEvent(new Event("input"));
      el.dispatchEvent(new Event("change"));
    }, n);
  const tab = (k) => click("button[data-tool=" + k + "]");
  const photo = async (i) => {
    await click("[data-local='" + i + "']");
    await wait('body[data-page=studio][data-sample="-1"]');
    await p.waitForTimeout(450);
  };
  const menu = async (k) => {
    await click("#editorMenu");
    await click("[data-do=" + k + "]");
  };
  const shot = async (n) => {
    await p.waitForTimeout(230);
    await p.screenshot({ path: "tmp/qa/" + n + ".jpg", quality: 90 });
  };
  await testMedia(p);
  await p.goto(base + "?lang=ko&page=gallery");
  const broken = { name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("bad") };
  await p.setInputFiles("#photoFile", broken);
  await wait("#message.show");
  assert.match(await p.innerText("#message"), /열 수 없어요/);
  assert.equal(await p.locator("[data-local]").count(), 0);
  assert.equal(await p.locator("body").getAttribute("data-page"), "gallery");
  await p.setInputFiles("#photoFile", ["tests/fixtures/masked.webp", "tests/fixtures/duo.webp"]);
  await photo(0);
  await tab("adjust");
  await set("a0", 14);
  await set("a1", 7);
  await p.setInputFiles("#photoFile", broken);
  await wait("#message.show");
  assert.equal(await val("a0"), "14");
  assert.equal(await val("a1"), "7");
  await tab("body");
  await click("[data-region=face]");
  await p.waitForSelector("#regions i", { state: "attached" });
  await set("size", -19);
  await menu("copyColors");
  await click("#leave");
  await wait(".draftMark");
  await shot("recent-edits");
  await photo(1);
  await tab("body");
  await wait("#faces button");
  await click("#faces [data-person='2']");
  await set("width", 11);
  await menu("pasteColors");
  assert.equal(await val("width"), "11");
  await tab("adjust");
  assert.equal(await val("a0"), "14");
  await click("#undo");
  assert.equal(await val("a0"), "0");
  await click("#redo");
  assert.equal(await val("a1"), "7");
  await click("#leave");
  await wait("[data-local='1'] .draftMark");
  await photo(0);
  await wait("[data-key=size]");
  assert.equal(await val("size"), "-19");
  assert.equal(await val("width"), "0");
  await click("#undo");
  assert.equal(await val("width"), "0");
  await tab("adjust");
  assert.equal(await val("a0"), "14");
  await click("#save");
  await wait("#download");
  await shot("export-choices");
  await click('[data-quality="2"]');
  await click('[data-quality="1"]');
  await click('[data-quality="2"]');
  await wait('#download[download$=".png"]:visible');
  const [download] = await Promise.all([p.waitForEvent("download"), click("#download")]);
  const bytes = await readFile(await download.path());
  assert.equal(bytes.readUInt32BE(0), 0x89504e47);
  await click('[data-quality="1"]');
  await wait('#download[download$=".jpg"]:visible');
  assert.match(await p.innerText(".fileDetails"), /1280 px/);
  await click("#close");
  await click("#leave");
  await wait("[data-go=clear]");
  await click("[data-go=clear]");
  await click("#clearFiles");
  assert.equal(await p.locator("[data-local]").count(), 0);
  assert.equal(await p.locator(".draftMark").count(), 0);
  // A preset can hide per-person settings behind its color ID.
  await p.setInputFiles("#photoFile", ["tests/fixtures/royal.webp", "tests/fixtures/rose.webp"]);
  await photo(0);
  await tab("mix");
  await click('[data-preset="pack4"]');
  await tab("body");
  await click("[data-region=waist]");
  assert.equal(await val("width"), "-13");
  await menu("copyColors");
  await click("#leave");
  await wait("[data-local='0'] .draftMark");
  await photo(1);
  await tab("body");
  await click("[data-region=waist]");
  assert.equal(await val("width"), "0");
  await menu("pasteColors");
  assert.equal(await val("width"), "0");
  await tab("beauty");
  assert.equal(await val("glitter"), "0");
  await tab("mix");
  assert.equal(await p.locator('.mixCard[aria-pressed="true"]').count(), 0);
  // A fake, write-only sink tests bounded video chunks and cancellation.
  const chunks = await p.evaluate(async () => {
    const { writeFile } = await import("./export.js?v=900");
    const calls = [];
    const sink = {
      begin: (ext, n) => {
        calls.push([ext, n]);
        return true;
      },
      append: (chunk) => {
        calls.push(atob(chunk).length);
        return true;
      },
      finish: () => true,
      cancel: () => calls.push("cancel"),
    };
    const file = new Blob([new Uint8Array(512345)]);
    const ok = await writeFile(sink, file, "webm");
    sink.append = () => false;
    const bad = await writeFile(sink, file, "webm");
    return { ok, bad, calls };
  });
  assert.equal(chunks.ok, true);
  assert.equal(chunks.bad, false);
  assert.deepEqual(chunks.calls, [["webm", 512345], 196608, 196608, 119129, ["webm", 512345], "cancel"]);

  // Two group drafts. The small figure on the left is found by pose only,
  // after the close portrait on the right has already been assigned number 1.
  await p.goto(base + "?lang=ko&page=gallery");
  await p.evaluate(async () => {
    const images = await Promise.all(
      ["royal", "rose"].map(async (name) => {
        const image = new Image();
        image.src = "assets/" + name + ".webp";
        await image.decode();
        return image;
      }),
    );
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 684;
    const ctx = c.getContext("2d");
    ctx.drawImage(images[0], 0, 0, 568, 684);
    ctx.drawImage(images[1], 568, 0, 456, 684);
    const files = new DataTransfer();
    files.items.add(new File([await new Promise((r) => c.toBlob(r))], "mixed.png", { type: "image/png" }));
    const duo = await (await fetch("assets/duo.webp")).blob();
    files.items.add(new File([duo], "duo.webp", { type: "image/webp" }));
    const el = document.querySelector("#photoFile");
    el.files = files.files;
    el.dispatchEvent(new Event("change"));
    window.previews = [];
  });
  const select = (i) => click("#portraits [data-person='" + i + "']");
  const jpeg = async () => {
    await click("#save");
    const link = await wait('#download[download$=".jpg"]:visible');
    // Read the actual download without inserting a new copy into the gallery.
    const data = await link.evaluate(async (a) => {
      const file = await (await fetch(a.href)).blob();
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(file);
      });
    });
    assert.equal(data.startsWith("data:image/jpeg;base64,"), true);
    await click("#close");
    return data;
  };
  const remember = async (i) => {
    await tab("adjust");
    const file = await jpeg();
    await p.evaluate((n) => {
      window.previews[n] = document.querySelector("#preview").toDataURL();
    }, i);
    await click("#leave");
    await wait("[data-local='" + i + "'] .draftMark");
    return file;
  };
  const verify = async (i, expected) => {
    await photo(i);
    await wait("[data-key=a0]");
    await p.waitForFunction((n) => document.querySelector("#preview").toDataURL() === window.previews[n], i);
    assert.ok(expected === (await jpeg()), "Group export changed after reopening photo " + i);
    await tab("body");
    await wait("#portraits [data-person='2'][aria-pressed=true]");
  };
  await photo(0);
  await tab("beauty");
  await set("blush", 65);
  await p.waitForFunction(() => document.querySelector("#faceStatus")?.textContent === "얼굴 감지됨");
  await tab("body");
  await click("[data-region=chest]");
  await select(2);
  await wait('#bgProtect[data-status="ready"]');
  await p.waitForFunction(() => document.querySelector("#tracking")?.textContent === "자동 감지");
  await set("width", -48);
  const automatic = await remember(0);

  await photo(1);
  await tab("body");
  await click("[data-region=face]");
  await wait("#portraits [data-person='2']");
  await wait('#bgProtect[data-status="ready"]');
  await click("#meshView");
  const rect = await p.locator("#preview").boundingBox();
  await p.touchscreen.tap(rect.x + rect.width * 0.26, rect.y + rect.height * 0.36);
  await p.waitForFunction(() => document.querySelector("#tracking")?.textContent === "직접 지정");
  await set("width", -47);
  await select(2);
  const pinned = await remember(1);

  await verify(0, automatic);
  assert.ok(await p.locator("#faces [data-person='2']").evaluate((el) => parseFloat(el.style.left) < 40));
  assert.equal(await val("width"), "-48");
  await click("#undo");
  assert.equal(await val("width"), "0");
  await click("#redo");
  assert.equal(await val("width"), "-48");
  await click("#leave");
  await verify(1, pinned);
  assert.equal(await val("width"), "0");
  await select(1);
  assert.equal(await val("width"), "-47");
  console.log("Mixed-resolution group numbers, manual pins, preview pixels and JPEG bytes survived gallery changes.");

  // The side pins sit just outside a 9:16 crop. Even the part of their
  // radius still inside the image must leave the export untouched.
  await click("[data-region=waist]");
  await wait('#bgProtect[data-status="ready"]');
  await click("#bgProtect");
  const ratio = async (n) => {
    for (let i = 0; i < n; i++) await click("#ratio");
  };
  const tracking = (text) => p.waitForFunction((t) => document.querySelector("#tracking")?.textContent === t, text);
  const place = async (x) => {
    const r = await p.locator("#preview").boundingBox();
    await p.touchscreen.tap(r.x + r.width * x, r.y + r.height * 0.67);
    await tracking("직접 지정");
  };
  await ratio(3);
  const cropped = await jpeg();
  await ratio(2);
  const original = await jpeg();
  await click("#meshView");
  await place(0.1);
  await set("width", -44);
  await select(2);
  await place(0.9);
  await set("width", 37);
  const both = await jpeg();
  assert.ok(both !== original);
  await ratio(3);
  await tracking("화면 밖");
  assert.equal(await p.locator("#regions i").count(), 0);
  assert.ok(cropped === (await jpeg()));
  await click("#undo");
  await tracking("직접 지정");
  await click("#redo");
  await tracking("화면 밖");
  await click("#mirror");
  await tab("mix");
  await click("#captureSet");
  assert.match(await p.innerText("#shareNotice"), /화면 밖/);
  const [out] = await Promise.all([p.waitForEvent("download"), click("#exportSet")]);
  assert.deepEqual(JSON.parse(await readFile(await out.path(), "utf8")).shapes, {});
  await click("#keepSet");
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem("mira.presets"))[0].shapes), {});
  await tab("body");
  await tracking("화면 밖");
  await click("#leave");
  await photo(1);
  await wait("#portraits [data-person='2'][aria-pressed=true]");
  await tracking("화면 밖");
  assert.equal(await val("width"), "37");
  await ratio(2);
  await tracking("직접 지정");
  assert.ok(await p.locator("#regions i").evaluate((el) => parseFloat(el.style.left) < 12));
  await click("#mirror");
  await select(1);
  assert.equal(await val("width"), "-44");
  assert.ok(both === (await jpeg()));
  await ratio(3);
  await tracking("화면 밖");
  await place(0.5);
  await ratio(2);
  assert.ok(await p.locator("#regions i").evaluate((el) => Math.abs(parseFloat(el.style.left) - 50) < 1));
  console.log("Hidden pins survived ratios, mirror, undo, saving a preset and reopening without leaking into exports.");
  assert.deepEqual(errors, []);
  console.log(
    "Photo-specific undo, copy colors, portrait isolation, gallery cleanup, PNG/JPG switching and bridge writes passed.",
  );
} finally {
  await b.close();
}
