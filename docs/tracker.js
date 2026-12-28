import { locate, neededModels } from "./regions.js";
import { draw } from "./renderer.js?v=2";

// A single in-flight frame bounds memory use even if inference falls behind.
export function createTracker(refresh) {
  const input = document.createElement("canvas");
  let worker,
    generation = 0,
    busy = false,
    previous,
    viewport = "",
    lastSample = 0,
    live = false,
    failed = false,
    watchdog;
  let result = {},
    map = {},
    requested = [];
  const unavailable = new Set();
  function reset() {
    generation++;
    result = {};
    map = {};
    lastSample = 0;
  }
  function fail() {
    failed = true;
    busy = false;
    clearTimeout(watchdog);
    worker?.terminate();
    worker = null;
    map = {};
    refresh();
  }
  function smooth(points, prev) {
    if (!live || !points || !prev) return points;
    for (const [id, cur] of Object.entries(points)) {
      const old = prev[id];
      if (!old) continue;
      const k = Math.min(1, 0.36 + Math.hypot(old[0] - cur[0], old[1] - cur[1]) * 9);
      for (let i = 0; i < 2; i++) cur[i] = old[i] + k * (cur[i] - old[i]);
    }
    return points;
  }
  function start() {
    worker = new Worker(new URL("./detect.worker.js", import.meta.url));
    worker.onerror = fail;
    worker.onmessage = ({ data: { id, results } }) => {
      clearTimeout(watchdog);
      busy = false;
      if (id === generation) {
        for (const k of ["face", "pose"]) {
          if (results[k + "Error"]) unavailable.add(k);
          if (Object.hasOwn(results, k)) result[k] = smooth(results[k], result[k]);
        }
        map = locate(result, input.width / input.height);
      }
      refresh();
    };
  }
  function update(source, state, focused, isLive) {
    const view = [state.ratio, state.mirror, source.videoWidth, source.videoHeight].join("/");
    if (previous !== source || view !== viewport || live !== isLive) {
      reset();
      previous = source;
      viewport = view;
      live = isLive;
    }
    requested = neededModels(state.shapes, focused);
    if ((state.blush || state.glitter) && !requested.includes("face")) requested.push("face");
    if (requested.includes("face") && result.face === null && !requested.includes("pose"))
      requested.push("pose");
    const kinds = requested.filter((k) => !unavailable.has(k) && (live || !Object.hasOwn(result, k)));
    if (!kinds.length || busy || failed || (live && performance.now() - lastSample < 85)) return;
    if (!globalThis.createImageBitmap || !globalThis.Worker || !globalThis.OffscreenCanvas) {
      failed = true;
      return;
    }
    lastSample = performance.now();
    busy = true;
    const id = generation;
    try {
      if (!worker) start();
      draw(input, source, state, null, true, 512);
      watchdog = setTimeout(fail, 45000);
      createImageBitmap(input)
        .then((bitmap) => {
          if (failed) {
            bitmap.close();
            return;
          }
          worker.postMessage({ id, input: bitmap, kinds }, [bitmap]);
        })
        .catch(fail);
    } catch {
      fail();
    }
  }
  return {
    reset,
    update,
    get map() {
      return map;
    },
    get pending() {
      return !failed && requested.some((k) => !unavailable.has(k) && !Object.hasOwn(result, k));
    },
    get failed() {
      return failed || requested.some((k) => unavailable.has(k));
    },
  };
}
