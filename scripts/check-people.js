import { testMedia, chooseFile } from "./fixtures.js";
// Browser integration with synthetic group samples only. Never open a hardware camera.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
const base = process.env.MIRA_URL || "http://127.0.0.1:4173/";
const b = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "chrome",
  args: ["--disable-gpu"],
});
try {
  const p = await b.newPage({
    locale: "ko-KR",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  await mkdir("tmp/qa", { recursive: true });
  const errors = [];
  p.on("pageerror", (err) => {
    errors.push(err.message);
    console.log("Page error", err.message);
  });
  p.setDefaultTimeout(30000);
  const click = (s) => p.locator(s).click();
  const focus = (n) => click("#portraits [data-person='" + n + "']");
  const tab = (k) => click("button[data-tool=" + k + "]");
  const sel = (n) => "#faces [data-person='" + n + "']";
  const active = (n) => p.waitForSelector(sel(n) + "[aria-pressed=true]");
  const frames = () =>
    p.evaluate(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))),
    );
  const set = async (k, v) => {
    await p.locator("[data-key=" + k + "]").evaluate((el, v) => {
      el.value = v;
      el.dispatchEvent(new Event("input"));
      el.dispatchEvent(new Event("change"));
    }, v);
    await frames();
  };
  const val = (k) => p.inputValue("[data-key=" + k + "]");
  const shot = async (name) => {
    await frames();
    await p.screenshot({ path: "tmp/qa/" + name + ".jpg", quality: 94 });
  };
  const pixels = async () => {
    await frames();
    return p.evaluate(() => {
      const c = document.querySelector("#preview");
      // Exact, lossless pixel comparisons of the central 35% on each side.
      const cut = document.createElement("canvas");
      cut.width = Math.floor(c.width * 0.35);
      cut.height = c.height;
      return [0.08, 0.57].map((x) => {
        cut.getContext("2d").drawImage(c, -Math.floor(x * c.width), 0);
        return cut.toDataURL();
      });
    });
  };
  const oneChanged = (a, b, n) => {
    assert.equal(a[n] === b[n], false, "missing changes for selected person " + (n + 1));
    assert.equal(a[1 - n] === b[1 - n], true, "changed neighboring portrait " + (2 - n));
  };
  await p.addInitScript(() => {
    if (!navigator.mediaDevices) return;
    navigator.mediaDevices.getUserMedia = async () => {
      const img = new Image();
      img.src = "assets/duo.webp";
      await img.decode();
      const c = document.createElement("canvas");
      c.width = 540;
      c.height = 720;
      const ctx = c.getContext("2d");
      window.movePeople = (order) => {
        ctx.fillStyle = "#cde";
        ctx.fillRect(0, 0, c.width, c.height);
        order.forEach((from, to) => {
          if (from < 0) return;
          ctx.drawImage(img, img.width * 0.5 * from, 0, img.width * 0.5, img.height, 270 * to, 0, 270, 720);
        });
      };
      window.movePeople([0, 1]);
      const stream = c.captureStream(15);
      const timer = setInterval(() => {
        if (!stream.active) return clearInterval(timer);
        ctx.fillRect(0, 0, 1, 1);
      }, 60);
      return stream;
    };
  });
  // Make the first background download finish only after a slider edit.
  // This also exercises the cold-network path when testing on localhost.
  let releaseMask;
  const gate = new Promise((resolve) => {
    releaseMask = resolve;
  });
  await p.route(
    "**/selfie.tflite",
    async (route) => {
      await gate;
      await route.continue();
    },
    { times: 1 },
  );
  await testMedia(p);
  await p.goto(base + "?try=duo");
  await chooseFile(p, "duo");
  await active(1);
  await p.waitForSelector(sel(2));
  await set("blush", 48);
  await shot("duo");
  const before = await pixels();
  await click(sel(2));
  await active(2);
  assert.equal(await val("blush"), "0");
  assert.deepEqual(
    (await pixels()).map((s, i) => s === before[i]),
    [true, true],
  );
  for (const field of ["soft", "glow", "blush", "glitter"]) await set(field, 80);
  const makeup = await pixels();
  oneChanged(before, makeup, 1);
  await focus(1);
  await active(1);
  assert.equal(await val("blush"), "48");
  await tab("body");
  const face = await pixels();
  try {
    await set("width", -33);
    await p.waitForSelector('#bgProtect[data-status="loading"]');
    assert.deepEqual(
      (await pixels()).map((s, i) => s === face[i]),
      [true, true],
      "A pending warp must preserve both people's existing makeup",
    );
  } finally {
    releaseMask();
  }
  await p.waitForSelector('#bgProtect[data-status="ready"]');
  oneChanged(face, await pixels(), 0);
  await click("[data-region=chest]");
  await frames();
  await p.waitForFunction(
    () =>
      document.querySelector("#tracking")?.textContent === "자동 감지" &&
      parseFloat(document.querySelector("#regions i")?.style.top) > 48,
  );
  await shot("duo-chest");
  const chest = await pixels();
  await set("width", 32);
  oneChanged(chest, await pixels(), 0);
  await focus(2);
  await active(2);
  await frames();
  await p.waitForFunction(
    () =>
      document.querySelector("#tracking")?.textContent === "자동 감지" &&
      parseFloat(document.querySelector("#regions i")?.style.top) > 48,
  );
  assert.equal(await val("width"), "0");
  const otherChest = await pixels();
  await set("width", 26);
  oneChanged(otherChest, await pixels(), 1);
  await click("#undo");
  assert.equal(await val("width"), "0");
  await click("#redo");
  assert.equal(await val("width"), "26");
  await click("#clearPerson");
  assert.equal(await val("width"), "0");
  await click("#undo");
  assert.equal(await val("width"), "26");
  await click("#mirror");
  await frames();
  assert.ok(await p.locator(sel(2)).evaluate((b) => parseFloat(b.style.left) < 45));
  assert.equal(await val("width"), "26");
  await click("#mirror");
  await click("#ratio");
  await frames();
  await active(2);
  await tab("mix");
  const pack = await pixels();
  await click("[data-preset=pack0]");
  await frames();
  oneChanged(pack, await pixels(), 1);
  await click("#captureSet");
  const [file] = await Promise.all([p.waitForEvent("download"), click("#exportSet")]);
  const preset = JSON.parse(await readFile(await file.path(), "utf8"));
  assert.deepEqual(Object.keys(preset.shapes).sort(), ["eyes", "jaw"]);
  assert.equal(preset.beauty.blush, 39);
  for (const k of ["people", "others", "colors", "target"]) assert.equal(k in preset, false);
  await click("#close");
  await focus(1);
  await tab("body");
  assert.equal(await val("width"), "32");
  await click("#save");
  await p.waitForSelector("#download");
  await click("#close");
  await tab("mix");
  const old = await pixels();
  await p.check("#withColor");
  await click("[data-preset=pack1]");
  const graded = await pixels();
  assert.ok(old.every((v, i) => v !== graded[i]));
  console.log(
    "Selective beauty, face, chest, shared color, undo, mirror, JPG export and preset isolation passed",
  );

  // Person 1 supplies the shared color. Person 2 wears a different saved
  // look. Its name, confirmation and actual removal must all use the same ID.
  const savePreset = async (name) => {
    await click("#captureSet");
    await p.fill("#setName", name);
    await click("#keepSet");
  };
  const stored = () => p.evaluate(() => JSON.parse(localStorage.getItem("mira.presets")));
  const cover = (selector) => p.locator(selector).evaluate((canvas) => canvas.toDataURL());
  await savePreset("Group & Gold");
  await focus(2);
  await p.uncheck("#withColor");
  const personal = "Eyes & Moon";
  await savePreset(personal);
  await click("#linkSet");
  assert.equal(await p.inputValue("#setName"), personal);
  await click("#close");
  await click("#packs");
  assert.equal(await p.locator("#trash").count(), 0);
  await click("#library");
  await p.setViewportSize({ width: 568, height: 320 });
  await frames();
  const edits = await pixels();
  const [individual, shared] = await stored();
  assert.equal(individual.name, personal);
  assert.equal(shared.name, "Group & Gold");
  const card = await cover(".mixCard[aria-pressed=true] canvas");
  const trash = p.getByRole("button", { name: "이 프리셋 삭제 · " + personal, exact: true });
  await trash.tap();
  assert.equal(await p.innerText("#removeName"), personal);
  assert.match(await p.innerText("#removeDetails"), /인물 2/);
  assert.ok((await cover("#removePreset canvas")) === card);
  await click("#cancelDelete");
  assert.deepEqual(await stored(), [individual, shared]);
  await trash.tap();

  // A failed write must leave the dialog retryable. Between attempts, a
  // different tab could add another preset with the same display name.
  await p.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key !== "mira.presets") return write.call(this, key, value);
      Storage.prototype.setItem = write;
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await click("#confirmDelete");
  assert.equal(await p.isVisible("#confirmDelete"), true);
  assert.match(await p.innerText("#removeNote"), /삭제를 반영할 수 없어요/);
  assert.equal(await p.locator(".mixCard").count(), 2);
  assert.deepEqual(await stored(), [individual, shared]);
  const extra = { ...individual, strength: 23 };
  await p.evaluate((items) => localStorage.setItem("mira.presets", JSON.stringify(items)), [
    extra,
    individual,
    shared,
  ]);
  await click("#confirmDelete");
  assert.deepEqual(await stored(), [extra, shared]);
  assert.equal(await p.locator("#trash").count(), 0);
  assert.ok((await pixels()).every((v, i) => v === edits[i]), "deletion changed a person's edit");
  await focus(1);
  assert.equal(await p.innerText(".mixCard[aria-pressed=true] span"), shared.name);
  console.log("Group preset names, cancel, retry, same-name additions and unchanged portrait pixels passed");
  for (const [width, height] of [
    [320, 568],
    [430, 932],
    [844, 390],
    [1280, 800],
  ]) {
    await p.setViewportSize({ width, height });
    await frames();
    assert.ok(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector("#portraits").getBoundingClientRect().right <= innerWidth,
      ),
      "layout " + width,
    );
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(base + "?try=duo");
  await chooseFile(p, "duo");
  await active(1);
  await click("[data-mode=camera]");
  await tab("beauty");

  await p.waitForSelector("#liveTools");
  await p.waitForFunction(
    () => parseFloat(document.querySelector("#faces [data-person='1']")?.style.left) > 55,
  );
  await set("blush", 71);
  const second = p.locator("#portraits [data-person='2']");
  await second.press("Space");
  await active(2);
  await frames();
  // Watch actual live redraws. Replacing identical text in a status region
  // can repeatedly interrupt a screen reader even if the pixels look right.
  await p.evaluate(() => {
    window.announcements = [];
    window.watchPeople = new MutationObserver((changes) => {
      for (const { target } of changes) window.announcements.push(target.id || target.tagName);
    });
    for (const el of document.querySelectorAll("#who, #faceStatus, #portraits, #faces"))
      window.watchPeople.observe(el, {
        childList: true,
        subtree: true,
        attributeFilter: ["aria-label", "aria-pressed"],
      });
  });
  await set("blush", 13);
  await frames();
  assert.deepEqual(
    await p.evaluate(() => {
      window.watchPeople.disconnect();
      return window.announcements;
    }),
    [],
  );
  assert.ok(await second.evaluate((el) => el === document.activeElement));
  await focus(1);
  await active(1);
  await p.evaluate(() => window.movePeople([-1, 1]));
  await p.waitForFunction(() => document.querySelectorAll("#faces button").length === 1);
  await p.waitForSelector(sel(2));
  assert.equal(await p.locator(sel(2)).getAttribute("aria-pressed"), "false");
  await p.evaluate(() => window.movePeople([1, 0]));
  await p.waitForFunction(
    () => parseFloat(document.querySelector("#faces [data-person='1']")?.style.left) < 45,
  );
  await active(1);
  assert.equal(await val("blush"), "71");
  await focus(2);
  assert.equal(await val("blush"), "13");
  await shot("duo-crossed");
  await p.setViewportSize({ width: 320, height: 568 });
  await tab("body");
  await frames();
  // The shutter's transparent gradient used to intercept the mirror button.
  const mirror = p.locator("#mirror");
  const mirrored = await mirror.getAttribute("aria-pressed");
  await mirror.tap();
  assert.notEqual(await mirror.getAttribute("aria-pressed"), mirrored);
  await mirror.tap();
  await tab("beauty");
  await active(2);
  await click("#snap");
  await p.setViewportSize({ width: 390, height: 844 });
  await tab("beauty");
  await active(2);
  await p.waitForTimeout(500);
  assert.equal(await val("blush"), "13");
  await focus(1);
  assert.equal(await val("blush"), "71");
  console.log("Mirrored live subjects, disappearance, swapped positions and capture passed");
  // Two side-by-side full-body figures where the face detector alone cannot see tiny faces.
  await p.evaluate(async () => {
    const img = new Image();
    img.src = "assets/royal.webp";
    await img.decode();
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 684;
    const ctx = c.getContext("2d");
    for (let i = 0; i < 2; i++) ctx.drawImage(img, 512 * i, 0, 512, 684);
    const files = new DataTransfer();
    files.items.add(new File([await new Promise((r) => c.toBlob(r))], "pair.png", { type: "image/png" }));
    const el = document.querySelector("#photoFile");
    el.files = files.files;
    el.dispatchEvent(new Event("change"));
  });
  await p.waitForFunction(() => document.querySelector("#preview").width === 1024);
  await tab("body");
  await click("[data-region=thighs]");
  await active(1);
  await p.waitForSelector(sel(2));
  await p.waitForFunction(() => document.querySelectorAll("#regions i").length === 2);
  await focus(2);
  await active(2);
  const legs = await pixels();
  await set("width", -44);
  oneChanged(legs, await pixels(), 1);
  await shot("duo-legs");
  console.log("Separate full-body thigh adjustment passed");
  // Four large faces on a 2x2 canvas, with independently editable values.
  await tab("beauty");
  await p.evaluate(async () => {
    const img = new Image();
    img.src = "assets/duo.webp";
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 900;
    const ctx = c.getContext("2d");
    for (let i = 0; i < 2; i++) ctx.drawImage(img, 0, 209, img.width, img.width / 2, 0, i * 450, 900, 450);
    const files = new DataTransfer();
    files.items.add(new File([await new Promise((r) => c.toBlob(r))], "group.png", { type: "image/png" }));
    const el = document.querySelector("#photoFile");
    el.files = files.files;
    el.dispatchEvent(new Event("change"));
  });
  await p.waitForFunction(() => document.querySelector("#preview").width === 900);
  await p.waitForFunction(() => document.querySelectorAll("#portraits button").length === 4);
  for (const n of [1, 2, 3, 4]) {
    await focus(n);
    await active(n);
    await set("blush", n * 21);
  }
  for (const n of [2, 4, 1, 3]) {
    await focus(n);
    await active(n);
    assert.equal(await val("blush"), String(n * 21));
  }
  await shot("four");
  console.log("Four independently editable people passed");

  // Change language without reloading the existing face buttons, then rotate
  // the same photo. Viewport overflow alone misses a zero-height preview.
  for (const [lang, name] of [
    ["ja", "人物4を選択"],
    ["en", "Select person 4"],
    ["ko", "인물 4 선택"],
  ]) {
    await click("#editorMenu");
    await click("[data-do=lang]");
    await click("[data-lang=" + lang + "]");
    await frames();
    for (const id of ["#portraits", "#faces"])
      assert.equal(await p.locator(id).getByRole("button", { name, exact: true }).count(), 1);
    for (const [width, height] of [
      [320, 568],
      [568, 320],
    ]) {
      await p.setViewportSize({ width, height });
      for (const tool of ["beauty", "body", "mix"]) {
        await tab(tool);
        await frames();
        const result = await p.evaluate(() => {
          const box = (selector) => document.querySelector(selector).getBoundingClientRect();
          const stage = box("#stage");
          const preview = box("#preview");
          const buttons = [
            ...document.querySelectorAll("#portraits button, #applyColor, #clearPerson"),
          ].filter((el) => el.offsetHeight);
          const reachable = (el) => {
            const { x, y, width, height } = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
          };
          return {
            preview: Math.min(preview.width, preview.height) >= 160,
            targets:
              buttons.length === 5 &&
              buttons.every((el) => {
                const r = el.getBoundingClientRect();
                return (
                  r.width >= 44 &&
                  r.height >= 44 &&
                  r.left >= stage.left &&
                  r.right <= stage.right &&
                  r.top >= stage.top &&
                  r.bottom <= stage.bottom &&
                  reachable(el)
                );
              }),
            // Reshape hides number badges on the image. The actual face
            // underneath each hidden badge must still be selectable.
            markers: [...document.querySelectorAll("#faces [aria-pressed=false] b")].every((badge) =>
              document.body.dataset.tool === "body"
                ? !badge.offsetWidth && reachable(badge.parentElement)
                : reachable(badge),
            ),
          };
        });
        assert.deepEqual(result, { preview: true, targets: true, markers: true }, lang + width + tool);
        if (tool === "beauty") {
          await p.locator("#portraits").getByRole("button", { name, exact: true }).tap();
          await active(4);
          assert.equal(await val("blush"), "84");
        } else if (tool === "body") {
          await p.locator("#portraits [data-person='3']").press("Enter");
          await active(3);
          const range = p.locator(".range:not([hidden]) input");
          const value = Number(await range.inputValue());
          await range.press("ArrowRight");
          assert.equal(Number(await range.inputValue()), value + 1);
        } else {
          const withColor = p.locator("#withColor");
          const checked = await withColor.isChecked();
          await p.locator("#applyColor").tap();
          assert.equal(await withColor.isChecked(), !checked);
        }
      }
    }
  }
  console.log("Live focus, localized controls, touch targets and four-person rotation passed");
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
