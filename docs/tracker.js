import { neededModels } from "./regions.js";
import { createRoster, pairPeople, palette, projectPerson } from "./people.js";
import { draw } from "./renderer.js?v=3";

// Only one frame in flight, even when both detectors are needed.
export function createTracker(refresh) {
  const input = document.createElement("canvas");
  let worker,
    generation = 0,
    busy = false,
    previous,
    lastSample = 0,
    live = false,
    failed = false,
    watchdog;
  let result = {},
    requested = [],
    roster = createRoster(),
    visible = [],
    people = [],
    target = 1,
    group = false,
    aspect = 1;
  const unavailable = new Set();
  function reset(clear = false) {
    generation++;
    result = {};
    lastSample = 0;
    if (clear) {
      roster = createRoster();
      group = false;
      visible = [];
      people = [];
    }
  }
  function fail() {
    failed = true;
    busy = false;
    clearTimeout(watchdog);
    worker?.terminate();
    worker = null;
    visible = [];
    people = [];
    refresh();
  }
  function start() {
    worker = new Worker(new URL("./detect.worker.js?v=3", import.meta.url));
    worker.onerror = fail;
    worker.onmessage = ({ data: { id, results } }) => {
      clearTimeout(watchdog);
      busy = false;
      if (id === generation) {
        if (live) result = {};
        for (const k of ["face", "pose"]) {
          if (results[k + "Error"]) unavailable.add(k);
          if (Object.hasOwn(results, k)) result[k] = results[k];
        }
        const candidates = pairPeople(result, aspect);
        const ctx = input.getContext("2d");
        for (const person of candidates) person.colors = palette(ctx, person);
        visible = roster.step(candidates, live);
        if (visible.some((p) => p.id !== 1)) group = true;
      }
      refresh();
    };
  }
  function update(source, state, focused, isLive, selectable = false) {
    if (previous !== source || live !== isLive) {
      reset(true);
      previous = source;
      live = isLive;
    }
    target = state.target || 1;
    const width = source.videoWidth || source.naturalWidth || source.width;
    const height = source.videoHeight || source.naturalHeight || source.height;
    aspect = width / height;
    people = visible
      .map((p) => projectPerson(p, aspect, state.ratio || aspect, state.mirror))
      .filter((p) => Object.keys(p.map).length);
    const edits = [state, ...Object.values(state.others || {})];
    const pose = edits.some((s) => neededModels(s.shapes, s === state ? focused : null).includes("pose"));
    const face =
      pose ||
      selectable ||
      group ||
      edits.some(
        (s) =>
          s.blush ||
          s.glitter ||
          s.soft ||
          s.glow ||
          neededModels(s.shapes, s === state ? focused : null).includes("face"),
      );
    requested = face ? ["face"] : [];
    if (pose || (face && Object.hasOwn(result, "face") && !result.face?.length)) requested.push("pose");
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
      draw(input, source, {}, null, true, 512);
      watchdog = setTimeout(fail, 45000);
      createImageBitmap(input)
        .then((bitmap) => {
          if (failed) {
            bitmap.close();
            return;
          }
          worker.postMessage({ id, input: bitmap, kinds, faces: live ? undefined : result.face }, [bitmap]);
        })
        .catch(fail);
    } catch {
      fail();
    }
  }
  return {
    reset: () => reset(),
    // A still from this camera has the same subjects. Refresh with the captured pixels.
    freeze(still) {
      reset();
      previous = still;
      live = false;
    },
    update,
    get people() {
      return people;
    },
    get group() {
      return group;
    },
    get map() {
      return people.find((p) => p.id === target)?.map || {};
    },
    get pending() {
      return !failed && requested.some((k) => !unavailable.has(k) && !Object.hasOwn(result, k));
    },
    get failed() {
      return failed || requested.some((k) => unavailable.has(k));
    },
  };
}
