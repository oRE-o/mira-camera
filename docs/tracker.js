import { poseEyes, matchEyes } from "./eyes.js?v=900";
import { neededModels, visibleWarp } from "./regions.js?v=900";
import { createRoster, pairPeople, palette, projectPeople, needsSubjectChoice } from "./people.js?v=900";
import { draw } from "./renderer.js?v=900";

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
    assist,
    group = false,
    stillPlan = null,
    aspect = 1;
  let confirmed = null, retry = null;
  const needsChoice = () =>
    !live && !group && needsSubjectChoice(visible, aspect) && confirmed !== visible[0].id;
  const unavailable = new Set();
  function reset(clear = false) {
    generation++;
    retry = null;
    confirmed = null;
    result = {};
    lastSample = 0;
    if (clear) {
      roster = createRoster();
      group = false;
      visible = [];
      people = [];
    } else roster.clearHistory();
  }
  function setSource(source, isLive, plan = null) {
    if (live) input.width = 1;
    reset(true);
    previous = source;
    live = isLive;
    stillPlan = plan;
    group = !!plan;
  }
  function observe(detections) {
    const candidates = pairPeople(detections, aspect);
    const ctx = input.getContext("2d");
    for (const person of candidates) person.colors = palette(ctx, person);
    visible = roster.step(candidates, live, lastSample, aspect, assist);
    if (visible.some((p) => p.id !== 1)) group = true;
  }
  function fail() {
    failed = true;
    retry = null;
    busy = false;
    clearTimeout(watchdog);
    worker?.terminate();
    worker = null;
    visible = [];
    people = [];
    refresh();
  }
  // In a full-length photo the 512px pass can miss a small face. Retry
  // once from original pixels, only for a single unambiguous pose. Keep the
  // first pass untouched until the detailed eyes agree with the pose.
  function retryFace(results, id) {
    if (live || results.pose?.length !== 1 || (results.face ?? result.face)?.length !== 0) return false;
    if (needsSubjectChoice(pairPeople(results, aspect), aspect)) return false;
    const eyes = poseEyes(results.pose[0], aspect);
    if (!eyes || eyes.span > 0.14) return false;
    const width = previous.naturalWidth || previous.width;
    const height = previous.naturalHeight || previous.height;
    const side = eyes.span * width * 4.8;
    const x = eyes.x * width - side * 0.5, y = eyes.y * width - side * 0.43;
    const crop = new OffscreenCanvas(320, 320);
    crop.getContext("2d").drawImage(previous, x, y, side, side, 0, 0, 320, 320);
    const bitmap = crop.transferToImageBitmap();
    worker.postMessage({ id, input: bitmap, kinds: ["face"], live: false }, [bitmap]);
    retry = { results, width, height, side, x, y };
    return true;
  }
  function finishRetry(faces) {
    const { results, width, height, side, x, y } = retry;
    retry = null;
    if (faces?.length !== 1) return results;
    const face = faces[0], pose = results.pose[0];
    for (const point of Object.values(face)) {
      point[0] = (x + point[0] * side) / width;
      point[1] = (y + point[1] * side) / height;
    }
    const pair = pairPeople({ face: [face], pose: [pose] }, aspect);
    if (pair.length === 1 && pair[0].pose && matchEyes({ face, pose }, null, aspect, lastSample))
      results.face = [face];
    return results;
  }
  function start() {
    worker = new Worker(new URL("./detect.worker.js?v=900", import.meta.url));
    worker.onerror = fail;
    worker.onmessage = ({ data }) => {
      const { id } = data;
      let { results } = data;
      if (id === generation) {
        if (retry) results = finishRetry(results.face);
        else {
          try {
            if (retryFace(results, id)) return;
          } catch {
            // A failed optional crop must not discard the original pose.
          }
        }
      }
      clearTimeout(watchdog);
      busy = false;
      if (id === generation) {
        if (live) result = {};
        for (const k of ["face", "pose", "mask"]) {
          if (results[k + "Error"]) unavailable.add(k);
          if (Object.hasOwn(results, k)) result[k] = results[k];
        }
        if (!live && (results.face || results.pose)) {
          stillPlan ??= { faceFirst: !results.pose, pose: false };
          if (results.pose) {
            // A small head on the left may only appear in the pose pass.
            // If faces originally received IDs first, replay that assignment
            // from the same worker response before merging in the poses.
            if (results.face && stillPlan.faceFirst && !visible.length) observe({ face: results.face });
            stillPlan.pose = true;
          }
        }
        observe(result);
      }
      // Live video will use the new geometry on its next frame. An immediate
      // refresh here used to paint the same input twice on 10–12 fps cameras.
      if (!live) refresh();
    };
  }
  function update(source, state, focused, isLive, selectable = false) {
    // The same video element can point to different lenses. Never reuse
    // the previous camera's group, person numbers or in-flight detections.
    const key = isLive ? source.srcObject?.id ?? source : source;
    if (previous !== key || live !== isLive) setSource(key, isLive);
    target = state.target || 1;
    const width = source.videoWidth || source.naturalWidth || source.width;
    const height = source.videoHeight || source.naturalHeight || source.height;
    aspect = width / height;
    assist = (id) => (id === target ? state.maskAssist : state.others?.[id]?.maskAssist);
    people = projectPeople(visible, aspect, state.ratio || aspect, state.mirror, assist).filter(
      (p) => Object.keys(p.map).length,
    );
    const edits = [state, ...Object.values(state.others || {})];
    const pose = edits.some((s) => neededModels(s.shapes, s === state ? focused : null).includes("pose"));
    const face =
      pose ||
      selectable ||
      (group && !stillPlan) || // Keep tracking live groups and refresh a new capture.
      edits.some(
        (s) =>
          s.iris || s.lashes || s.lipTint || s.blush ||
          s.glitter ||
          s.soft ||
          s.glow ||
          neededModels(s.shapes, s === state ? focused : null).includes("face"),
      );
    requested = face ? ["face"] : [];
    if (
      pose ||
      (face &&
        ((group && stillPlan?.pose) ||
          edits.some((s) => s.maskAssist) ||
          (Object.hasOwn(result, "face") && !result.face?.length)))
    )
      requested.push("pose");
    // Do not pay the model cost for browsing regular filters.
    if (state.protect && (focused || edits.some((s) => Object.values(s.shapes).some(visibleWarp))))
      requested.push("mask");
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
      draw(input, source, {}, null, true, live ? 416 : 512);
      watchdog = setTimeout(fail, 45000);
      createImageBitmap(input)
        .then((bitmap) => {
          if (failed) {
            bitmap.close();
            return;
          }
          worker.postMessage(
            { id, input: bitmap, kinds, live: isLive, faces: live ? undefined : result.face },
            [bitmap],
          );
        })
        .catch(fail);
    } catch {
      fail();
    }
  }
  return {
    reset: () => reset(),
    // Leave the settled geometry in memory only for the life of one camera
    // interruption. Do not redetect an unchanged still after switching lenses.
    // The function is never part of the serializable draft or a preset.
    parkStill(still) {
      if (!still || live || failed || busy || previous !== still) return;
      const parked = [result, roster, visible, confirmed, group, stillPlan, requested];
      return () => {
        if (live || previous !== still) return;
        [result, roster, visible, confirmed, group, stillPlan, requested] = parked;
      };
    },
    // Only the detector choices belong in the in-memory draft, never their outputs.
    groupPlan(source) {
      return previous === source && !live && group ? stillPlan : null;
    },
    restoreGroup(still, plan) {
      // Even a single-person draft must invalidate late live detections
      // when leaving the studio before another preview can be drawn.
      setSource(still, false, plan);
    },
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
    get matte() {
      return result.mask;
    },
    get maskStatus() {
      if (!requested.includes("mask")) return "off";
      if (failed || unavailable.has("mask")) return "failed";
      return result.mask ? "ready" : "loading";
    },
    get needsChoice() {
      return needsChoice();
    },
    confirm(id) {
      if (needsChoice() && visible[0].id === id) confirmed = id;
    },
    get map() {
      if (needsChoice()) return {};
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
