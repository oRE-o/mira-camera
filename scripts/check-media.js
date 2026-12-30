import { chooseFile } from "./fixtures.js";
// Only local test doubles receive files. The emulator check opens and cancels
// the Android chooser without selecting a recipient.
import assert from "node:assert/strict";

export async function webShareProbe(page) {
  await page.evaluate(() => {
    Object.defineProperty(navigator, "canShare", {
      value: ({ files }) => {
        if (window.blockShare) throw new DOMException("Unavailable", "NotAllowedError");
        return files?.length === 1;
      },
    });
    Object.defineProperty(navigator, "share", {
      value: async ({ files }) => {
        if (window.denied) throw new DOMException("Denied", "NotAllowedError");
        window.shared = files[0];
        throw new DOMException("Dismissed", "AbortError");
      },
    });
  });
}

export async function verifySharedFile(page, download, bytes) {
  await page.evaluate(() => {
    window.denied = true;
  });
  await page.click("#shareFile");
  await page.waitForSelector("#dialogNote");
  await page.evaluate(() => {
    window.denied = false;
  });
  await page.click("#shareFile");
  await page.waitForSelector("#shareFile:enabled");
  const [name, type, data] = await page.evaluate(async () => {
    const file = window.shared;
    const reader = new FileReader();
    const result = new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = reject;
    });
    reader.readAsDataURL(file);
    return [file.name, file.type, await result];
  });
  assert.equal(name, download.suggestedFilename());
  assert.equal(type, "video/" + name.split(".").pop());
  assert.ok(bytes.equals(Buffer.from(data, "base64")));
  assert.equal(await page.locator("#dialogNote").count(), 0);
}

export async function checkMediaExport(setup, base) {
  const page = await setup();
  const origin = "https://appassets.androidplatform.net";
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.endsWith(".webp")) return route.fallback();
    const source = new URL(url.pathname.slice(1) + url.search, base);
    return route.fetch({ url: source.href }).then((response) => route.fulfill({ response }));
  });
  await page.addInitScript(() => {
    window.records = [];
    window.tickets = [];
    window.MiraFiles = {
      begin(ext, length) {
        window.pending = { ext, length, data: "" };
        return true;
      },
      append(fragment) {
        window.pending.data += atob(fragment);
        return true;
      },
      finish() {
        if (window.pending.data.length !== window.pending.length) return false;
        window.records.push(window.pending);
        return true;
      },
      cancel() {},
      savedTicket: () => window.records.length,
      shareVideo(ticket) {
        window.tickets.push(ticket);
        return !window.removed && ticket === window.records.length;
      },
      sharePhoto() {
        throw Error("Video passed to the photo chooser");
      },
    };
  });
  const tap = (id) => page.locator("#" + id).tap();
  await page.goto(origin + "/index.html?try=camera&lang=ja");
  await chooseFile(page, "rose");
  await page.waitForSelector(".look");
  await page.locator("[data-mode=camera]").tap();
  await page.waitForSelector("#liveTools");
  await tap("clip");
  await page.waitForSelector("body.recording");
  await page.waitForTimeout(1250);
  await tap("clip");
  await page.waitForSelector("#clipFile");
  assert.equal(await page.isVisible("#shareFile"), false);
  assert.equal(await page.innerText("#clipFile"), "ギャラリーに保存");
  await tap("clipFile");
  await page.waitForSelector("#shareFile");
  assert.equal(await page.getAttribute("#shareFile", "aria-label"), "共有");
  assert.equal(await page.innerText("#shareFile"), "共有");
  assert.equal(await page.isVisible("#clipFile"), false);
  assert.equal(await page.innerText("#clipSheet .fileDetails"), "ギャラリーに保存しました。");
  assert.ok(
    await page.evaluate(async () => {
      const src = document.querySelector("#clipSheet video").src;
      const data = new Uint8Array(await (await fetch(src)).arrayBuffer());
      const first = window.records[0];
      return (
        src === document.querySelector("#clipFile").href &&
        first.ext === document.querySelector("#clipFile").download.split(".").pop() &&
        first.length === data.length &&
        data.every((b, i) => b === first.data.charCodeAt(i))
      );
    }),
  );
  for (const [width, height] of [
    [320, 568],
    [520, 280],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(230);
    const fits = await page.evaluate(() => {
      const dialog = document.querySelector("#dialog");
      return (
        dialog.scrollHeight <= dialog.clientHeight + 1 &&
        dialog.scrollWidth <= dialog.clientWidth + 1 &&
        ["shareFile", "close"].every((id) => {
          const el = document.getElementById(id);
          const r = el.getBoundingClientRect();
          return (
            r.bottom <= innerHeight &&
            r.right <= innerWidth &&
            r.x >= 0 &&
            r.y >= 0 &&
            r.height >= 44 &&
            r.width >= 44 &&
            el.scrollWidth <= el.clientWidth + 1
          );
        })
      );
    });
    assert.ok(fits, "Video save controls at " + width + " × " + height);
    await tap("shareFile");
  }
  const log = () => page.evaluate(() => [window.records.length, window.tickets]);
  assert.deepEqual(await log(), [1, [1, 1, 1]]);
  await page.evaluate(() => {
    window.removed = true;
  });
  await tap("shareFile");
  await page.waitForSelector("#dialogNote");
  assert.equal(await page.isVisible("#shareFile"), false);
  assert.equal(await page.getAttribute("#clipFile", "aria-disabled"), null);
  await page.evaluate(() => {
    window.removed = false;
  });
  await tap("clipFile");
  await tap("shareFile");
  assert.deepEqual(await log(), [2, [1, 1, 1, 1, 2]]);
  assert.equal(await page.locator("#dialogNote").count(), 0);
  await tap("close");
  await page.waitForSelector("#clipSheet", { state: "detached" });
  await page.close();
  console.log(
    "Video preview bytes, gallery tickets, deleted file recovery and compact layouts passed.",
  );
}
