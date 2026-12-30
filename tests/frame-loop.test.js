import { test } from "node:test";
import assert from "node:assert/strict";
import { previewLoop } from "../docs/frame-loop.js";

function scheduler(native = true) {
  let t = 0,
    frame,
    animation,
    watch,
    frames = 0;
  const video = native
    ? {
        requestVideoFrameCallback(fn) {
          frame = fn;
          return 5;
        },
        cancelVideoFrameCallback(id) {
          assert.equal(id, 5);
          frame = null;
        },
      }
    : {};
  const clock = {
    performance: { now: () => t },
    requestAnimationFrame(fn) {
      animation = fn;
      return 0;
    },
    cancelAnimationFrame(id) {
      assert.equal(id, 0);
      animation = null;
    },
    setInterval(fn) {
      watch = fn;
      return 1;
    },
    clearInterval(id) {
      assert.equal(id, 1);
      watch = null;
    },
  };
  const stop = previewLoop(video, () => frames++, clock);
  return {
    stop,
    output: () => frames,
    video(now) {
      t = now;
      frame?.(t);
    },
    time(now) {
      t = now;
      watch?.();
      animation?.(t);
    },
    idle: () => !watch && !animation && !frame,
    get frame() {
      return frame;
    },
    get fallback() {
      return !!animation;
    },
  };
}
test("the preview draws 10 fresh camera frames rather than polling a slow sensor", () => {
  const s = scheduler();
  for (let t = 0; t < 1000; t += 10) {
    if (t % 100 === 0) s.video(t);
    s.time(t);
  }
  assert.equal(s.output(), 10);
  const late = s.frame;
  s.stop();
  s.stop();
  late(2000);
  assert.equal(s.output(), 10);
  assert.ok(s.idle());
});
test("a 120Hz camera is capped and a stalled callback recovers without two render loops", () => {
  const s = scheduler();
  for (let i = 0; i < 120; i++) s.video((i * 1000) / 120);
  assert.equal(s.output(), 25);
  s.time(1700);
  assert.ok(s.fallback);
  s.time(1750);
  assert.equal(s.output(), 27);
  s.video(1800);
  assert.ok(!s.fallback);
  assert.equal(s.output(), 28);
  s.stop();
  assert.ok(s.idle());
});
test("a device without video frame notifications uses a cancellable display callback", () => {
  const s = scheduler(false);
  for (let i = 0; i < 60; i++) s.time((i * 1000) / 60);
  assert.equal(s.output(), 25);
  s.stop();
  assert.ok(s.idle());
});
