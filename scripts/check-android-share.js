import { chooseFile } from "./fixtures.js";
// Serve the editor from its offline Android origin. This is a bridge double,
// not a system share sheet. The real chooser is covered in emulator-test.py.
import assert from "node:assert/strict";
import { makePreset, parsePreset, readLink } from "../docs/presets.js";

export async function checkAndroidShare(browser, base, original) {
  const origin = "https://appassets.androidplatform.net";
  const p = await browser.newPage({
    locale: "ko-KR",
    isMobile: true,
    hasTouch: true,
    viewport: { width: 320, height: 568 },
  });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("download", () => errors.push("Unexpected WebView download"));
  await p.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const source = new URL(url.pathname.slice(1) + url.search, base);
    return route.fulfill({ response: await route.fetch({ url: source.href }) });
  });
  await p.addInitScript(() => {
    const log = { writes: [], shares: [], links: [], cancels: 0 };
    window.log = log;
    let pending;
    window.MiraFiles = {
      begin(ext, bytes) {
        if (pending || ext !== "json") return false;
        pending = { bytes, chunks: [] };
        return true;
      },
      append(data) {
        if (window.fail || data.length > 262144) return false;
        pending.bytes -= atob(data).length;
        pending.chunks.push(data);
        return true;
      },
      finish() {
        if (pending.bytes !== 0) return false;
        log.writes.push(pending.chunks);
        pending = null;
        return true;
      },
      cancel() {
        log.cancels++;
        pending = null;
      },
      savedTicket: () => log.writes.length,
      sharePreset(ticket) {
        if (window.rejectShare || ticket !== log.writes.length || !ticket) return false;
        log.shares.push(ticket);
        return true;
      },
      shareLook(url) {
        log.links.push(url);
        return true;
      },
    };
    Object.defineProperty(navigator, "share", { value: undefined });
    const read = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (blob) {
      if (!window.hold) return read.call(this, blob);
      window.hold = false;
      window.resumeWrite = () => read.call(this, blob);
    };
  });
  const open = async (item) => {
    await p.setInputFiles("#lookFile", {
      name: "Mira.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(item)),
    });
    await p.waitForSelector("#presetEditor");
  };
  const tap = (id) => p.locator("#" + id).tap();
  const share = async () => {
    await tap("shareSet");
    await p.waitForSelector("#shareSet:enabled");
  };
  const written = async (n) => {
    const chunks = await p.evaluate((i) => window.log.writes[i], n);
    assert.ok(chunks.length >= 3);
    const bytes = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk, "base64")));
    return JSON.parse(bytes.toString("utf8"));
  };
  const counts = () =>
    p.evaluate(() => [window.log.writes.length, window.log.shares, window.log.links.length, window.log.cancels]);
  const cube = makePreset("가을 🌙", parsePreset(original).settings, {
    size: 33,
    table: Float32Array.from({ length: 33 ** 3 * 3 }, (_, i) => i % 256),
  });
  await p.goto(origin + "/index.html?try=edit&lang=ko");
  await chooseFile(p, "rose");
  await p.waitForSelector("body[data-sample]");
  await open(original);
  await share();
  assert.deepEqual(await counts(), [0, [], 1, 0]);
  const link = new URL(await p.evaluate(() => window.log.links[0]));
  assert.equal(link.origin, "https://ore-o.github.io");
  assert.deepEqual(readLink(link.hash), original);
  await tap("close");
  await open(cube);
  assert.match(await p.innerText("#shareNotice"), /Download\/Mira/);
  await tap("withShape");
  await share();
  await p.waitForFunction(() => window.log.writes.length === 1);
  assert.deepEqual(await counts(), [1, [1], 1, 0]);
  assert.deepEqual(await written(0), { ...cube, shapes: {} });
  await share();
  assert.deepEqual(await counts(), [1, [1, 1], 1, 0]);
  await tap("withShape");
  await tap("exportSet");
  await p.waitForFunction(() => window.log.writes.length === 2);
  await share();
  assert.deepEqual(await counts(), [2, [1, 1, 2], 1, 0]);
  assert.deepEqual(await written(1), cube);

  // Change the selection or close the dialog while reading the first chunk.
  for (const id of ["withShape", "close"]) {
    await p.fill("#setName", "New " + id);
    await p.evaluate(() => {
      window.hold = true;
      delete window.resumeWrite;
    });
    await tap("shareSet");
    await p.waitForFunction(() => window.resumeWrite);
    assert.ok(await p.isDisabled("#shareSet"));
    assert.ok(await p.isDisabled("#exportSet"));
    await tap(id);
    if (id === "close") await open(cube);
    await p.evaluate(() => window.resumeWrite());
    await p.waitForFunction((n) => window.log.cancels === n, id === "close" ? 2 : 1);
    assert.equal(await p.innerText("#setAlert"), "");
  }
  await p.evaluate(() => {
    window.fail = true;
  });
  await share();
  assert.match(await p.innerText("#setAlert"), /실패/);
  assert.deepEqual(await counts(), [2, [1, 1, 2], 1, 3]);
  await p.evaluate(() => {
    window.fail = false;
    window.rejectShare = true;
  });
  await share();
  assert.match(await p.innerText("#setAlert"), /공유/);
  assert.deepEqual(await counts(), [3, [1, 1, 2], 1, 3]);
  await p.evaluate(() => {
    window.rejectShare = false;
  });
  await p.fill("#setName", "冬");
  await share();
  assert.equal((await written(3)).name, "冬");
  assert.deepEqual(await counts(), [4, [1, 1, 2, 4], 1, 3]);
  // A plain JSON file is still exportable, but Share must use its link.
  await tap("close");
  await open(original);
  await tap("exportSet");
  await p.waitForFunction(() => window.log.writes.length === 5);
  await share();
  assert.deepEqual(await counts(), [5, [1, 1, 2, 4], 2, 3]);
  assert.deepEqual(errors, []);
  await p.close();
  console.log("Android bridge passed link, CUBE file, reuse, selection, abort, rejected handoff and retry.");
}
