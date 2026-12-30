// Match a slow camera's cadence while bounding work on 60/120 Hz screens.
// Video frame notifications can stop on hidden media in some WebViews.
export function previewLoop(video, render, clock = window) {
  const onFrames =
    typeof video.requestVideoFrameCallback === "function" &&
    typeof video.cancelVideoFrameCallback === "function";
  let live = true,
    animation,
    frame,
    watchdog,
    next = 0;
  let lastFrame = clock.performance.now();
  function tick(now) {
    if (!live || now < next - 0.5) return;
    next = Math.max(now - 16, next) + 40;
    render();
  }
  function fallback(now) {
    if (!live) return;
    tick(now);
    animation = clock.requestAnimationFrame(fallback);
  }
  function receive(now) {
    if (!live) return;
    lastFrame = now;
    if (animation !== undefined) {
      clock.cancelAnimationFrame(animation);
      animation = undefined;
    }
    tick(now);
    frame = video.requestVideoFrameCallback(receive);
  }
  if (onFrames) {
    frame = video.requestVideoFrameCallback(receive);
    watchdog = clock.setInterval(() => {
      if (live && animation === undefined && clock.performance.now() - lastFrame > 360)
        animation = clock.requestAnimationFrame(fallback);
    }, 250);
  } else animation = clock.requestAnimationFrame(fallback);
  return () => {
    if (!live) return;
    live = false;
    if (watchdog !== undefined) clock.clearInterval(watchdog);
    if (frame !== undefined) video.cancelVideoFrameCallback(frame);
    if (animation !== undefined) clock.cancelAnimationFrame(animation);
  };
}
