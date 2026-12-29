import assert from "node:assert/strict";
import { test } from "node:test";
import { clipRecorder } from "../docs/clip.js";

const avc = "video/mp4;codecs=avc1.42E01E";
const autoAvc = "video/mp4;codecs=avc1";
const vp8 = "video/webm;codecs=vp8";
const cannotStart = "이 브라우저에서는 녹화를 시작할 수 없어요.";
const interrupted = "이 기기에서 녹화를 계속할 수 없어요.";

function setup(t, { supports = () => true, fault } = {}) {
  const tracks = [],
    attempts = [],
    clips = [],
    messages = [],
    recorders = [];
  const button = {
    setAttribute(key, value) {
      this[key] = value;
    },
  };
  const classes = new Set();
  const classList = { add: (k) => classes.add(k), remove: (k) => classes.delete(k) };
  const canvas = {
    captureStream() {
      if (fault === "capture") throw Error();
      const track = {
        stops: 0,
        stop() {
          this.stops++;
        },
      };
      tracks.push(track);
      return { getTracks: () => [track] };
    },
  };
  class Recorder {
    static isTypeSupported = supports;
    constructor(stream, { mimeType }) {
      attempts.push(mimeType);
      if (fault === "constructor" && mimeType === avc) throw Error();
      this.mimeType = mimeType;
      recorders.push(this);
    }
    start() {
      if (fault === "all" || (fault === "start" && this.mimeType.startsWith("video/mp4")))
        throw Error();
      this.state = "recording";
    }
    stop() {
      if (fault === "stop") throw Error();
      this.state = "inactive";
    }
    data(text, type = "") {
      this.ondataavailable?.({ data: new Blob([text], { type }) });
    }
  }
  globalThis.document = { body: { classList } };
  globalThis.MediaRecorder = fault === "missing" ? undefined : Recorder;
  const clip = clipRecorder(
    canvas,
    button,
    (blob, ext) => clips.push({ blob, ext }),
    (message) => messages.push(message),
  );
  t.after(() => {
    recorders.at(-1)?.onerror?.();
    delete globalThis.document;
    delete globalThis.MediaRecorder;
  });
  function idle() {
    assert.equal(clip.active, false);
    assert.equal(classes.has("recording"), false);
    assert.equal(button["aria-label"], "무음 녹화 시작");
    assert.ok(tracks.every((track) => track.stops === 1));
  }
  return { button, clip, idle, tracks, attempts, clips, messages, recorders };
}

for (const fault of ["missing", "unsupported", "probe throws"]) {
  test("silent video stays hidden if recording is unavailable: " + fault, (t) => {
    const { clip, idle, button, attempts, messages } = setup(t, {
      fault,
      supports: () => {
        if (fault === "probe throws") throw Error();
        return false;
      },
    });
    assert.equal(button.hidden, true);
    clip.start();
    clip.stop();
    assert.deepEqual([attempts, messages], [[], []]);
    idle();
  });
}

for (const fault of ["constructor", "start"]) {
  test(
    "a synchronous " + fault + " failure releases the stream and tries the next codec",
    async (t) => {
      const { clip, idle, button, tracks, attempts, recorders, messages, clips } = setup(t, {
        fault,
      });
      clip.start();
      clip.start();
      const mp4 = fault === "constructor";
      const expected = mp4 ? [avc, autoAvc] : [avc, autoAvc, vp8];
      assert.deepEqual(attempts, expected);
      assert.deepEqual(
        tracks.map((tr) => tr.stops),
        mp4 ? [1, 0] : [1, 1, 0],
      );
      assert.equal(button["aria-label"], "녹화 종료");
      const active = recorders.at(-1);
      active.data("a");
      clip.stop();
      clip.stop();
      assert.ok(clip.active, "the last data event is still pending");
      clip.start();
      assert.deepEqual(attempts, expected);
      active.data("b", mp4 ? avc : vp8);
      await active.onstop();
      idle();
      assert.deepEqual(messages, []);
      assert.equal(clips.length, 1);
      assert.equal(clips[0].ext, mp4 ? "mp4" : "webm");
      assert.equal(clips[0].blob.type, mp4 ? "video/mp4" : "video/webm");
      assert.equal(await clips[0].blob.text(), "ab");
    },
  );
}

for (const fault of ["capture", "all", "stop"]) {
  test("no active output or partial file after a recording failure: " + fault, (t) => {
    const { clip, idle, attempts, recorders, messages, clips } = setup(t, { fault });
    clip.start();
    recorders.at(-1)?.data("unfinished");
    clip.stop();
    recorders.at(-1)?.onstop?.();
    idle();
    assert.equal(attempts.length, { capture: 0, all: 5, stop: 1 }[fault]);
    assert.deepEqual(messages, [fault === "stop" ? interrupted : cannotStart]);
    assert.deepEqual(clips, []);
  });
}

test("an encoder error discards pending bytes and cannot disturb a fresh recording", async (t) => {
  const { clip, idle, attempts, recorders, messages, clips } = setup(t);
  clip.start();
  const first = recorders[0];
  first.data("broken");
  const lateStop = first.onstop;
  const lateError = first.onerror;
  first.onerror();
  idle();
  assert.deepEqual(attempts, [avc]);
  clip.start();
  assert.deepEqual(attempts, [avc, vp8]);
  first.data("old");
  lateStop();
  lateError();
  assert.ok(clip.active);
  assert.deepEqual(messages, [interrupted]);
  assert.deepEqual(clips, []);
  recorders[1].data("fresh");
  await recorders[1].onstop();
  idle();
  assert.equal(clips.length, 1);
  assert.equal(clips[0].ext, "webm");
  assert.equal(await clips[0].blob.text(), "fresh");
});

test("use the chunk MIME type and reject empty or conflicting output", (t) => {
  const { clip, idle, messages, recorders, clips } = setup(t, {
    supports: (mime) => {
      if (mime === avc) throw Error();
      return mime === vp8;
    },
  });
  clip.start();
  assert.equal(recorders[0].mimeType, vp8);
  recorders[0].data("ok", "VIDEO/MP4; codecs=avc1");
  recorders[0].onstop();
  assert.equal(clips[0].blob.type, "video/mp4");
  assert.equal(clips[0].ext, "mp4");
  clip.start();
  recorders[1].data("");
  recorders[1].onstop();
  clip.start();
  recorders[2].data("a", "video/webm");
  recorders[2].data("b", "video/mp4");
  clip.start();
  recorders[3].data("c", "audio/webm");
  idle();
  assert.equal(clips.length, 1);
  assert.deepEqual(messages, ["녹화된 영상이 없어요.", interrupted, interrupted]);
});

test("keep the recorder locked while finishing WebM and ignore a superseded result", async (t) => {
  const { clip, idle, attempts, recorders, messages, clips } = setup(t, {
    supports: (mime) => mime === vp8,
  });
  clip.start();
  const active = recorders[0];
  active.data("partial", vp8);
  clip.stop();
  const finishing = active.onstop();
  assert.equal(clip.active, true);
  clip.start();
  assert.equal(attempts.length, 1);
  active.onerror();
  clip.start();
  await finishing;
  assert.equal(clip.active, true);
  assert.equal(clips.length, 0);
  assert.deepEqual(messages, [interrupted]);
  recorders[1].data("fresh", vp8);
  clip.stop();
  await recorders[1].onstop();
  idle();
  assert.equal(await clips[0].blob.text(), "fresh");
});
