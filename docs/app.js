import { previewLoop } from "./frame-loop.js?v=900";
import { registerMakeup, activeMakeup, forgetMakeup } from "./cosmetics.js?v=900";
import { stocks } from "./stocks.js?v=900";
import { lenses, localLenses, forgetLenses, lensTexture, importLens } from "./lenses.js?v=900";
import { imageLut, effectLut } from "./lut.js?v=900";
import { savedLuts, eraseLut, persistLuts, budget } from "./lut-store.js?v=900";
import { paintSwatch } from "./swatch.js?v=900";
import { detailView } from "./detail-view.js?v=900";
import { controls as partDials, firstDial } from "./sculpt.js?v=900";
import { sourcePoint, projectLocks, maxLocks, reframe } from "./anchors.js?v=713";
import { drawGuide } from "./mesh-guide.js?v=900";
import { editSession } from "./session.js?v=900";
import { androidFiles, showClip, showExport, writeFile } from "./export.js?v=900";
import { meter, autoPart } from "./smart.js?v=900";
import { t, lang } from "./locale.js?v=900";
import { createLibrary } from "./library.js?v=900";
import { builtins, blank, recipe, parseLook, parseCube, toCube, recolor } from "./color.js?v=900";
import { draw } from "./renderer.js?v=900";
import { icon } from "./icons.js?v=900";

import { bindPresetEditor, canSharePresetFile } from "./preset-share.js?v=900";
import { createPresetStore } from "./preset-store.js?v=900";
import { clipRecorder } from "./clip.js?v=900";
import { createTracker } from "./tracker.js?v=900";
import { focus, personal, portraitLayers } from "./people.js?v=900";
import { parts, regionsFor, nonzero, outsideCrop, visibleWarp, shapeDefault } from "./regions.js?v=900";
import {
  starterPresets,
  makePreset,
  parsePreset,
  openLook,
  readLink,
  beautyFields,
  cleanBeauty,
  effectLabels,
  settingsFor,
} from "./presets.js?v=900";

const tracker = createTracker(render);
let part = "face",
  inLibrary = false,
  selectedFx = "none";
const $ = (id) => document.getElementById(id);
const { body } = document,
  canvas = $("preview"),
  frame = $("frame"),
  video = $("video");
const labels = ["밝기", "대비", "채도", "색온도", "색조", "페이드"];
const escapeText = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const button = (id, name, label, cls = "") =>
  '<button type="button" id="' +
  id +
  '" class="' +
  cls +
  '" title="' +
  t(label) +
  '" aria-label="' +
  t(label) +
  '">' +
  icon(name) +
  "</button>";
// Live previews refresh many times a second. Replacing unchanged status text
// can queue the same announcement on every frame.
function setText(el, value) {
  if (el.textContent !== value) el.textContent = value;
}
function press(el, value) {
  const next = String(value);
  if (el.getAttribute("aria-pressed") !== next) el.setAttribute("aria-pressed", next);
}
const snapshot = () => JSON.stringify(state);
function read(key) {
  try {
    const data = JSON.parse(localStorage.getItem("mira." + key));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}
function write(key, data) {
  try {
    localStorage.setItem("mira." + key, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
let custom = read("looks").flatMap((look, i) => {
  try {
    return [{ ...parseLook(JSON.stringify(look)), id: "saved" + i, group: "내 필터" }];
  } catch {
    return [];
  }
});
custom.reverse();
let tableLoad;
function restoreLuts() {
  tableLoad ??= savedLuts().then((rows) => {
    custom.unshift(...rows);
    if (source && tool === "filters" && (category === "내 필터" || category === "♥")) update();
  }).catch(() => {});
  return tableLoad;
}
let favorites = read("hearts");
function initial() {
  return {
    look: "l0",
    strength: 0,
    adjust: [...blank],
    ...cleanBeauty(),
    lens: "frost",
    paint: null, lashes: 0, lipTint: 0,
    shapes: {},
    target: 1,
    others: {},
    pack: null,
    protect: true,
    locks: [],
    maskAssist: false,
    mirror: false,
    ratio: 0,
    effects: {},
  };
}
let state = initial(),
  past = [],
  future = [],
  before,
  mode = "camera",
  tool = "filters",
  category = "추천";
let source,
  comparing = false,
  grid = false,
  timer = 0,
  countdown,
  stream,
  front = true;
let lab = [...blank],
  labName = "My Look",
  notice,
  streamID = 0,
  paint = 0;
const looks = () => [...custom, ...stocks, ...builtins];
const lookup = () =>
  archive.get(state.look) ||
  starterPresets.find((l) => l.id === state.look) ||
  looks().find((l) => l.id === state.look) ||
  builtins[0];
function current() {
  const look = lookup();
  if (!look.table || !state.sampling) return look;
  return { ...look, sampling: state.sampling === "linear" ? undefined : state.sampling };
}
const active = () => (mode === "lab" ? { values: lab } : current());
const $all = (selector) => [...document.querySelectorAll(selector)];
// Store original UI labels once. User-entered filter names and file values never pass through the dictionary.
const uiText = [];
for (const el of $all("[title],[aria-label]")) {
  for (const key of ["title", "aria-label"]) {
    const text = el.getAttribute(key);
    if (text) uiText.push(() => el.setAttribute(key, t(text)));
  }
}
for (const el of $all("[data-icon]")) {
  const label = el.textContent;
  const name = label || el.title;
  if (el.title) el.setAttribute("aria-label", el.title);
  el.innerHTML = icon(el.dataset.icon) + (label ? "<span></span>" : "");
  if (name)
    uiText.push(() => {
      el.setAttribute("aria-label", t(name));
      if (label) el.querySelector("span").textContent = t(name);
    });
}
function translate() {
  document.documentElement.lang = lang;
  document.title = "Mira · " + t("사진 편집");
  for (const apply of uiText) apply();
  for (const el of $all("[data-person]"))
    el.setAttribute("aria-label", t("인물 {n} 선택", el.dataset.person));
  for (const key of ["save", "original", "clip"]) {
    $(key).textContent = t({ save: "저장", original: "원본", clip: "무음 녹화" }[key]);
  }
  $("applyColor").lastChild.nodeValue = " " + t("색·효과 포함");
  if (detail.zoomed()) viewLabel($("detail"), true, "fit", "사진 전체 보기");
}
const localName = (entry) => (entry.id?.startsWith("pack") ? t(entry.name) : entry.name);
function toast(text) {
  clearTimeout(notice);
  if ($("dialog").open) {
    let note = $("dialogNote");
    if (!note) {
      note = document.createElement("p");
      note.id = "dialogNote";
      note.role = "status";
      $("content").append(note);
    }
    note.textContent = t(text);
    return;
  }
  if (!$("studio").hidden)
    $("message").style.setProperty("--panel-edge", $("panel").getBoundingClientRect().top + "px");
  $("message").textContent = t(text);
  $("message").classList.add("show");
  notice = setTimeout(() => $("message").classList.remove("show"), 2800);
}
function popup(title, html) {
  $("dialogTitle").textContent = t(title);
  $("content").onclick = null;
  $("content").innerHTML = html;
  if (!$("dialog").open) $("dialog").showModal();
}
$("close").onclick = () => $("dialog").close();
$("dialog").onclose = () => {
  if (!$("dialog").open) {
    waitingForSave = null;
    $("presetEditor")?.remove();
    $("removePreset")?.remove();
  }
};
function record(previous) {
  if (previous && previous !== snapshot()) {
    past.push(previous);
    if (past.length > 50) past.shift();
    future = [];
    syncHistory();
  }
}
function change(fn, refresh = true) {
  const old = snapshot();
  fn();
  record(old);
  comparing = false;
  if (refresh) update();
  else render();
}
function traverse(from, to) {
  if (!from.length || mode === "lab" || clip.active) return;
  to.push(snapshot());
  state = JSON.parse(from.pop());
  comparing = false;
  update();
}
function syncHistory() {
  $("undo").disabled = !past.length || mode === "lab";
  $("redo").disabled = !future.length || mode === "lab";
}
$("undo").onclick = () => traverse(past, future);
$("redo").onclick = () => traverse(future, past);
$("reset").onclick = () => {
  if (mode === "lab") {
    lab = [...blank];
    update();
    return;
  }
  change(() => {
    state = { ...initial(), strength: 0, target: state.target };
  });
};
function fit() {
  const { clientWidth: w, clientHeight: h } = $("workspace");
  const ratio = canvas.width / canvas.height;
  const ww = Math.min(w, h * ratio);
  frame.style.width = ww + "px";
  frame.style.height = ww / ratio + "px";
  $("workspace").classList.toggle("tight", w - ww < 120);
  $("workspace").classList.toggle("short", h - ww / ratio > 96);
}
new ResizeObserver(fit).observe($("workspace"));
// Keep the slider responsive. Once a magnified photo settles, redraw from
// the original at higher resolution instead of enlarging the small preview.
let refineTimer;
function render(quality) {
  clearTimeout(refineTimer);
  cancelAnimationFrame(paint);
  paint = requestAnimationFrame(() => {
    if (!source || $("studio").hidden || switchingLens()) return;
    const visible = mode === "lab" ? labState() : state;
    tracker.update(source, visible, regionChoice(), !!stream, canSelect());
    // While dragging on a phone, do not read back a full tablet-sized canvas
    // on each pointer move. Zoomed retouching and live video keep their scale.
    const dragging = quality === "drag" && !stream && !detail.zoomed();
    let limit = 1220;
    if (stream) limit = 720;
    else if (quality === "detail" && detail.zoomed()) limit = 2048;
    else if (dragging) {
      limit = Math.max(576, Math.min(832, Math.round(Math.max(frame.clientWidth, frame.clientHeight) / 16) * 16));
    }
    draw(
      canvas,
      source,
      visible,
      active(),
      comparing,
      limit,
      tracker.map,
      groupLayers(),
      activeMatte(),
    );
    fit();
    detail.sync(source, state.ratio + "/" + state.mirror);
    if (dragging) refineTimer = setTimeout(() => render(), 190);
    else if (detail.zoomed() && quality !== "detail" &&
        Math.max(source.naturalWidth || source.width, source.naturalHeight || source.height) > 1220)
      refineTimer = setTimeout(() => render("detail"), 320);
    refreshPeople();
    refreshRegions();
    const lensHint = $("lensHint");
    if (lensHint) lensHint.hidden = !state.iris || selectedDial.beauty !== "iris" ||
      !!tracker.map.eyes?.some((eye) => eye.rig?.iris?.lid && eye.rig.iris.openness > 0.17);
    const faceStatus = $("faceStatus");
    if (faceStatus && selectedDial.beauty === "lipTint" && state.maskAssist)
      setText(faceStatus, t("마스크 모드에서는 립 컬러가 꺼져요."));
    else if (faceStatus && ["lipTint","lashes"].includes(selectedDial.beauty) && tracker.map.face)
      setText(faceStatus, t("가져온 메이크업 · 현재 탭에서만"));
    else if (faceStatus)
      setText(
        faceStatus,
        tracker.group
          ? tracker.map.face
            ? t("인물 {n} 선택됨", state.target)
            : t("선택한 얼굴을 찾는 중…")
          : tracker.map.face
            ? t("얼굴 감지됨")
            : tracker.pending
              ? t("얼굴 찾는 중…")
              : t("얼굴을 찾지 못했어요."),
      );

    body.classList.toggle("comparing", comparing);
    press($("compare"), comparing);
    $("original").hidden = !comparing;
    $("grid").classList.toggle("on", grid && !comparing);
    if (waitingForSave && !tracker.pending) {
      const requested = waitingForSave;
      waitingForSave = null;
      if (requested === source && $("dialog").open && $("preparingPhoto")) exportPhoto();
    }
  });
}
function activeMatte() {
  return state.protect ? tracker.matte : null;
}
function canSelect() {
  return mode !== "lab" && ["beauty", "body", "mix"].includes(tool);
}
function groupLayers(active = state) {
  const waiting = state.protect && tracker.maskStatus === "loading";
  if (tracker.group) {
    const layers = portraitLayers(tracker.people, state, active, !stream && !!photoKey);
    // Only the warp needs the matte. Keep everyone's existing makeup visible
    // while the background model loads, without changing the stored edits.
    if (waiting) {
      for (const layer of layers)
        if (layer.settings) layer.settings = { ...layer.settings, shapes: {} };
    }
    return layers;
  }
  if (waiting && Object.values(active.shapes).some(visibleWarp)) return [];
  // Withhold auto-targeted portrait effects. A user can still place a manual pin.
  if (tracker.needsChoice) return [{ map: {}, settings: active }];
  return tracker.pending && !tracker.people.length ? [] : null;
}
function choosePerson(id) {
  if (tracker.needsChoice) {
    tracker.confirm(id);
    update();
    return;
  }
  if (id === state.target) return;
  placingLocks = false;
  focus(state, id);
  comparing = false;
  before = undefined;
  update();
}
$("clearPerson").onclick = () =>
  change(() => {
    Object.assign(state, cleanBeauty(), { shapes: {}, pack: null, paint: null, lashes: 0, lipTint: 0 });
  });
function refreshPeople() {
  const people = tracker.people.filter((p) => p.anchor);
  const choose = tracker.needsChoice;
  const open = (tracker.group || choose) && canSelect();
  const visible = open && !comparing;
  const faces = $("faces"),
    bar = $("people"),
    portraits = $("portraits");
  bar.hidden = !open;
  faces.hidden = !visible;
  body.classList.toggle("groupEdit", open);
  if (!open) {
    if (faces.childElementCount) {
      faces.replaceChildren();
      portraits.replaceChildren();
    }
    return;
  }
  $("applyColor").hidden = choose || tool !== "mix";
  $("clearPerson").hidden = choose || tool === "mix";
  const id = state.target;
  const present = people.some((p) => p.id === id);
  setText(
    $("who"),
    choose
      ? t("보정할 얼굴이면 눌러 주세요.")
      : present
        ? t("인물 {n} 보정", id)
        : t("{n}번 찾는 중", id),
  );
  if (tool === "beauty")
    setText(document.querySelector("#panel .hint"), t("얼굴이나 썸네일을 눌러 사람을 바꿔 보세요."));
  if (tool === "body") setText($("wipeBody"), t("부위 모두 초기화"));
  if (!visible) return;
  const wanted = people.map((person) => String(person.id));
  for (const list of [faces, portraits])
    for (const el of [...list.children]) if (!wanted.includes(el.dataset.person)) el.remove();
  for (const person of people) {
    const { x, y, rx, ry } = person.anchor;
    const active = !choose && person.id === id;
    const size = Math.max(0.056, Math.min(0.72, rx * (person.map.face ? 1.61 : 0.72)));
    const sel = '[data-person="' + person.id + '"]';
    let ring = faces.querySelector(sel),
      pic = portraits.querySelector(sel);
    if (!ring) {
      ring = document.createElement("button");
      pic = document.createElement("button");
      for (const el of [ring, pic]) {
        el.dataset.person = person.id;
        el.setAttribute("aria-label", t("인물 {n} 선택", person.id));
        el.onclick = () => choosePerson(person.id);
        el.append(document.createElement("b"));
      }
      const thumb = document.createElement("canvas");
      thumb.width = thumb.height = 96;
      pic.prepend(thumb);
      faces.append(ring);
      const later = [...portraits.children].find((el) => +el.dataset.person > person.id);
      portraits.insertBefore(pic, later || null);
    }
    const badge = choose ? "?" : String(person.id);
    setText(pic.querySelector("b"), badge);
    setText(ring.querySelector("b"), badge);
    press(pic, active);
    press(ring, active);
    const ratio = canvas.width / canvas.height;
    const height = person.map.face ? ry * 1.55 : size;
    ring.style.cssText =
      "left:" +
      x * 100 +
      "%;top:" +
      y * 100 +
      "%;width:" +
      size * 100 +
      "%;height:" +
      height * ratio * 100 +
      "%";
    ring.classList.toggle(
      "nearTop",
      y * frame.clientHeight - Math.max(39, height * frame.clientWidth) / 2 < 16,
    );
    const side = 1.16 * Math.max(size, height) * canvas.width;
    const thumb = pic.firstChild.getContext("2d");
    thumb.fillStyle = "#272429";
    thumb.fillRect(0, 0, 96, 96);
    thumb.drawImage(
      canvas,
      x * canvas.width - side / 2,
      y * canvas.height - side * 0.54,
      side,
      side,
      0,
      0,
      96,
      96,
    );
  }
}

function labState() {
  return { ...state, strength: 100 };
}
const session = editSession();
let photoKey = null;
function photoPanel() {
  return {
    tool,
    part,
    selectedFx,
    dials: { ...selectedDial },
    groupPlan: tracker.groupPlan(source),
  };
}
function rememberPhoto(panel = photoPanel()) {
  if (!photoKey || stream || mode === "lab") return;
  session.remember(photoKey, state, past, future, panel);
}
function restoreEdits(draft) {
  showArea = false;
  tracker.restoreGroup(source, draft.panel.groupPlan);
  state = draft.state;
  past = draft.past;
  future = draft.future;
  before = undefined;
  tool = draft.panel.tool;
  part = draft.panel.part;
  selectedFx = draft.panel.selectedFx;
  Object.assign(selectedDial, draft.panel.dials);
}
function replaceSource(image) {
  $("withColor").checked = false;
  placingLocks = false;
  showArea = false;
  selectedDial = { ...defaultDials, body: firstDial(part) };
  detail.reset();
  source = image;
  photoKey = image.src;
  body.dataset.sample = "-1";
  comparing = false;
  before = undefined;
  past = [];
  future = [];
  state = initial();
}
const clip = clipRecorder(
  canvas,
  $("clip"),
  (blob, ext) => showClip(blob, ext, { popup, notify: toast }),
  toast,
);
$("clip").onclick = () => {
  if (clip.active) {
    clip.stop();
    return;
  }
  if (comparing || tracker.pending) return toast("원본 비교를 끄고 보정이 준비된 뒤 녹화해 주세요.");
  cancelTimer();
  clip.start();
};
document.addEventListener(
  "click",
  (e) => {
    if (
      clip.active &&
      e.target.closest(
        "#leave,#pickAgain,#modes,.links,#capture,#strip,#history,#inspect,#reset,#ratio,#timer,#off,#import,#captureSet,#linkSet,#sendSet,#firstSet,#trash,#empty",
      )
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
      toast("녹화를 마친 뒤 사용할 수 있어요.");
    }
  },
  true,
);
let beforeCamera;
function parkPhoto() {
  const panel = photoPanel();
  rememberPhoto(panel);
  // Home draws its resume card synchronously, before the next animation frame.
  // Keep just a small copy of the preceding still, never a live frame.
  const thumb = document.createElement("canvas");
  const scale = Math.min(1, 256 / Math.max(canvas.width, canvas.height));
  thumb.width = Math.max(1, Math.round(canvas.width * scale));
  thumb.height = Math.max(1, Math.round(canvas.height * scale));
  thumb.getContext("2d").drawImage(canvas, 0, 0, thumb.width, thumb.height);
  beforeCamera = { source, state, past, future, panel, thumb, resume: tracker.parkStill(source) };
  // Live sliders, mirrors and pin removal must not mutate the parked photo.
  state = JSON.parse(snapshot());
}
let cancelPreview;
function releaseFeed() {
  cancelPreview?.();
  cancelPreview = undefined;
  if (!video.srcObject) return;
  video.srcObject.getTracks().forEach((track) => {
    track.stop();
  });
  video.srcObject = null;
}
// During a lens change the previous session is still cancelable, but the
// video element has no usable frame until the new input starts playing.
const switchingLens = () => !!stream && video.srcObject !== stream;
function syncCapture() {
  const pending = switchingLens();
  $("capture").setAttribute("aria-busy", String(pending));
  for (const id of ["snap", "clip", "save", "ratio"]) $(id).disabled = pending;
}
function stopVideo(restore = true) {
  clip.stop();
  streamID++;
  cancelTimer();
  releaseFeed();
  stream = null;
  syncCapture();
  const draft = beforeCamera;
  beforeCamera = null;
  if (!draft || !restore) return;
  source = draft.source;
  restoreEdits(draft);
  draft.resume?.();
  comparing = false;
  $("faces").replaceChildren();
  $("portraits").replaceChildren();
  canvas.width = draft.thumb.width;
  canvas.height = draft.thumb.height;
  canvas.getContext("2d").drawImage(draft.thumb, 0, 0);
  update();
}
async function camera() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    popup(
      "카메라 연결",
      "<p>" +
        t("실시간 카메라는 HTTPS 주소에서 열어 주세요. 여기서는 사진을 선택해 편집할 수 있어요.") +
        '</p><a class="pink wide" href="https://ore-o.github.io/mira-camera/" target="_blank" rel="noopener">' +
        t("HTTPS 데모 열기") +
        '</a><button id="choose" class="wide">' +
        t("사진 열기") +
        "</button>",
    );
    $("choose").onclick = () => {
      $("dialog").close();
      shell.open();
    };
    return;
  }
  // A lens switch releases the sensor, but keeps the original photo parked
  // until the replacement starts or the user leaves the camera.
  if (stream) front = !front;
  cancelTimer();
  const id = ++streamID;
  releaseFeed();
  syncCapture();
  try {
    const result = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: front ? "user" : "environment" },
        width: { ideal: 1280 },
        height: { ideal: 1280 },
      },
      audio: false,
    });
    if (id !== streamID || document.hidden) {
      result.getTracks().forEach((t) => {
        t.stop();
      });
      return;
    }
    result.getVideoTracks()[0]?.addEventListener(
      "ended",
      () => {
        if (id === streamID) stopVideo();
      },
      { once: true },
    );
    video.srcObject = result;
    await video.play();
    if (id !== streamID) return;
    // A permission prompt can outlive edits on the still. Snapshot at handoff.
    if (!beforeCamera) parkPhoto();
    stream = result;
    source = video;
    showArea = false;
    syncCapture();
    before = undefined;
    state = { ...state, mirror: front, target: 1, others: {}, locks: [] };
    $("withColor").checked = false;
    // Only active adjustments can follow us to the new camera. Re-acquire
    // their centers without reactivating hidden edits on a different person.
    for (const [key, s] of Object.entries(state.shapes)) {
      if (outsideCrop(s)) delete state.shapes[key];
      else delete s.pin;
    }
    past = [];
    future = [];
    comparing = false;
    update();
    cancelPreview = previewLoop(video, () => {
      if (id === streamID && stream) render();
    });
  } catch {
    if (id === streamID) {
      stopVideo();
      toast("카메라 권한과 연결을 확인해 주세요. 사진 열기도 가능해요.");
    }
  }
}
$("live").onclick = $("startCamera").onclick = camera;
$("choosePhoto").onclick = () => $("photoFile").click();
$("off").onclick = () => stopVideo();
window.addEventListener("pagehide", () => stopVideo());
document.addEventListener("visibilitychange", () => {
  if (document.hidden && (stream || video.srcObject)) stopVideo();
});
function cancelTimer() {
  clearInterval(countdown);
  countdown = null;
  $("count").textContent = "";
}
function snap() {
  if (!source) return;
  if (stream) {
    snapVideoOnly();
    source.toBlob?.((blob) => shell.keep(blob), "image/jpeg", 0.94);
  }
  canvas.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 220 });
  changeMode("edit");
  toast("사진 편집에서 이어서 보정하세요.");
}
$("snap").onclick = () => {
  if (countdown) {
    cancelTimer();
    return;
  }
  if (!timer) return snap();
  let n = timer;
  $("count").textContent = n;
  countdown = setInterval(() => {
    if (--n === 0) {
      cancelTimer();
      snap();
    } else $("count").textContent = n;
  }, 1000);
};
$("timer").onclick = () => {
  cancelTimer();
  timer = timer === 0 ? 3 : timer === 3 ? 5 : 0;
  $("timer").innerHTML = timer ? timer + "s" : icon("timer");
  press($("timer"), !!timer);
};
$("guide").onclick = () => {
  grid = !grid;
  press($("guide"), grid);
  render();
};
function changeFrame(ratio, mirror) {
  if (!source || switchingLens()) return;
  change(() => reframe(state, sourceAspect(), ratio, mirror));
}
$("mirror").onclick = () => changeFrame(state.ratio, !state.mirror);
const ratios = [0, 0.75, 1, 9 / 16, 4 / 3];
$("ratio").onclick = () => changeFrame(ratios[(ratios.indexOf(state.ratio) + 1) % ratios.length], state.mirror);
// Tap to toggle, or hold for a temporary before/after comparison.
let compareTimer,
  held = false,
  wasComparing = false;
const compare = $("compare");
compare.onpointerdown = (e) => {
  if (e.button !== 0) return;
  held = false;
  wasComparing = comparing;
  compare.setPointerCapture(e.pointerId);
  compareTimer = setTimeout(() => {
    held = true;
    comparing = true;
    render();
  }, 230);
};
compare.onpointerup =
  compare.onpointercancel =
  compare.onlostpointercapture =
    () => {
      clearTimeout(compareTimer);
      if (held) {
        comparing = wasComparing;
        render();
      }
    };
compare.onclick = (e) => {
  if (held && e.detail) {
    held = false;
    return;
  }
  comparing = !comparing;
  render();
};
$("full").onclick = () => {
  const zoom = body.classList.toggle("zoom");
  viewLabel($("full"), zoom, zoom ? "close" : "full", zoom ? "편집으로 돌아가기" : "사진 크게 보기");
  fit();
};

function changeMode(next) {
  if (next === mode) return;
  if (stream?.active) snapVideoOnly();
  else stopVideo();
  if (next === "lab") {
    rememberPhoto();
    lab = [...(current().values || blank)];
    labName = current().values ? current().name.slice(0, 25) + " Mix" : "My Look";
    if (current().table) toast("색상표는 역변환하지 않고 새 필터로 시작해요.");
  }
  mode = next;
  comparing = false;
  if (next !== "camera" || !photoKey) tool = "filters";
  update();
}
function snapVideoOnly() {
  if (!video.videoWidth) {
    stopVideo();
    return;
  }
  const still = document.createElement("canvas");
  still.width = video.videoWidth;
  still.height = video.videoHeight;
  still.getContext("2d").drawImage(video, 0, 0);
  stopVideo(false);
  tracker.freeze(still);
  photoKey = null;
  source = still;
  body.dataset.sample = "-1";
}
for (const b of $all("nav [data-mode]"))
  b.onclick = () => {
    changeMode(b.dataset.mode);
    if (b.dataset.mode === "camera" && !stream) camera();
  };
for (const b of $all("nav [data-tool]"))
  b.onclick = () => {
    if (mode === "lab") mode = "edit";
    tool = b.dataset.tool;
    comparing = false;
    update();
  };
document.addEventListener("keydown", (e) => {
  if ((e.target.tagName === "INPUT" && e.target.type !== "range") || $("dialog").open) return;
  if (!shell.active) return;
  if (e.key === "Escape") {
    if (!backToEditor()) shell.back();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    $(e.shiftKey ? "redo" : "undo").click();
  }
});

// One full-width slider per active control. Tool changes keep the last control.
const defaultDials = { beauty: "soft", body: "size", adjust: "a0", lab: "a0" };
let selectedDial = { ...defaultDials };
function setupDials() {
  const key = mode === "lab" ? "lab" : tool;
  const group = $("panel").querySelector(".controls");
  if (!group || !selectedDial[key]) return;
  const ranges = [...group.querySelectorAll(".range")];
  const switches = document.createElement("div");
  switches.className = "dialChoices " + key;
  const controls = [];
  function select(dial, scroll) {
    selectedDial[key] = dial;
    if (key === "beauty") {
      $("lensBar").hidden = dial !== "iris";
      $("faceStatus").hidden = dial === "iris";
      if (dial === "iris") {
        const button = $("lensBar").querySelector('[aria-pressed="true"]');
        if (button) $("lensBar").scrollLeft = button.offsetLeft - 72;
      }
    }
    if (key === "body") selectedDial["part-" + part] = dial;
    for (const { button, range, input } of controls) {
      const on = input.dataset.key === dial;
      press(button, on);
      range.hidden = !on;
      if (on && scroll) {
        // Keep the row still when moving between adjacent, fully visible dials.
        const left = button.offsetLeft - switches.scrollLeft;
        if (key === "body" && left >= 0 && left + button.offsetWidth <= switches.clientWidth) continue;
        switches.scrollTo({
          left: button.offsetLeft - (switches.clientWidth - button.offsetWidth) / 2,
          behavior: "auto",
        });
      }
    }
  }
  for (const range of ranges) {
    const input = range.querySelector("input");
    const dial = input.dataset.key;
    const button = document.createElement("button");
    const eyeDial = key === "body" && part === "eyes" &&
      { scale: "eyeSize", width: "eyeWidth", height: "eyeOpen" }[dial];
    button.dataset.dial = dial;
    button.innerHTML =
      "<i>" +
      icon(eyeDial || (dial === "a0" ? "sun" : dial === "scale" ? "size" : dial)) +
      "</i><span>" +
      input.getAttribute("aria-label") +
      "</span>";
    button.onclick = () => select(dial, true);
    switches.append(button);
    controls.push({ button, range, input });
  }
  if (ranges.length) {
    ranges[0].before(switches);
    select(
      controls.some((c) => c.input.dataset.key === selectedDial[key])
        ? selectedDial[key]
        : controls[0].input.dataset.key,
      true,
    );
  }
}
function adjustOne(input, step, commit = true) {
  const reset = input.dataset.key === "radius" ? 100 : 0;
  input.value = step ? +input.value + step : reset;
  input.dispatchEvent(new Event("input"));
  if (commit) input.dispatchEvent(new Event("change"));
}

// A sustained press is one edit, even if it spans many frames.
function stepButton(button, input, step) {
  let repeat, repeated = false;
  function tick() {
    if (!button.isConnected) return stop();
    repeated = true;
    adjustOne(input, step, false);
    repeat = setTimeout(tick, 90);
  }
  function stop() {
    if (!repeat) return;
    clearTimeout(repeat);
    repeat = 0;
    if (repeated) input.dispatchEvent(new Event("change"));
  }
  button.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    repeated = false;
    button.setPointerCapture(e.pointerId);
    repeat = setTimeout(tick, 360);
  };
  button.onlostpointercapture = button.onpointerup = button.onpointercancel = stop;
  button.onclick = (e) => {
    if (!repeated || !e.detail) adjustOne(input, step);
    repeated = false;
  };
}

function slider(label, key, value, min = -100, max = 100) {
  label = t(label);
  return (
    '<div class="range"><span>' +
    label +
    '</span><button class="stepDown" aria-label="' +
    label +
    ' −">−</button><input aria-label="' +
    label +
    '" type="range" data-key="' +
    key +
    '" min="' +
    min +
    '" max="' +
    max +
    '" value="' +
    value +
    '"><button class="stepUp" aria-label="' +
    label +
    ' +">+</button><output>' +
    value +
    "</output></div>"
  );
}
function fill(input) {
  input.style.setProperty("--fill", ((input.value - input.min) / (input.max - input.min)) * 100 + "%");
  const output = input.parentElement.querySelector("output");
  const zero = input.dataset.key === "radius" ? 100 : 0;
  input.style.setProperty("--zero", ((zero - input.min) / (input.max - input.min)) * 100 + "%");
  output.value = (+input.min < 0 && +input.value > 0 ? "+" : "") + input.value;
  const dial = document.querySelector('[data-dial="' + input.dataset.key + '"]');
  dial?.classList.toggle("changed", +input.value !== zero);
}
function bindRanges() {
  for (const el of $all('input[type="range"]')) {
    fill(el);
    stepButton(el.previousElementSibling, el, -1);
    stepButton(el.nextElementSibling, el, 1);
    el.ondblclick = () => adjustOne(el, 0);
    const reset = el.parentElement.querySelector("output");
    reset.setAttribute("role", "button");
    reset.tabIndex = 0;
    reset.title = t("{n} 초기화", el.getAttribute("aria-label"));
    reset.setAttribute("aria-label", reset.title);
    reset.onclick = () => adjustOne(el, 0);
    reset.onkeydown = (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      adjustOne(el, 0);
    };
    el.oninput = () => {
      if (!before) before = snapshot();
      const key = el.dataset.key;
      if (/^a[0-5]$/.test(key)) (mode === "lab" ? lab : state.adjust)[+key.slice(1)] = +el.value;
      else if (key === "amount") state.effects[selectedFx] = +el.value;
      else if (regionChoice()) {
        state.shapes[part] ??= shapeDefault();
        const s = state.shapes[part];
        if (+el.value || key === "width" || key === "height" || key === "radius") s[key] = +el.value;
        else delete s[key];
        document.querySelector("[data-region=" + part + "]").classList.toggle("modified", !!nonzero(s));
      } else {
        state[key] = +el.value;
        if (key === "lashes" || key === "lipTint") {
          state.paint ||= activeMakeup();
          state.pack = null;
        }
        if (key === "strength") {
          $("favorite").disabled = !state.strength;
          setText(document.querySelector(".lookName strong"), state.strength ? localName(current()) : t("원본"));
          for (const tile of $all("[data-look]")) press(tile, !!state.strength && tile.dataset.look === state.look);
        }
      }
      if (key === "iris") for (const button of $all("[data-lens]"))
        press(button, !!state.iris && state.lens === button.dataset.lens);
      fill(el);
      comparing = false;
      render("drag");
    };
    el.onchange = () => {
      record(before);
      before = undefined;
      render();
    };
  }
}
let placingLocks = false;
const sourceAspect = () =>
  (source.videoWidth || source.naturalWidth || source.width) /
  (source.videoHeight || source.naturalHeight || source.height);
function photoLocks() {
  return stream || !source ? [] : projectLocks(state, sourceAspect());
}
function toggleLock(e) {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width,
    y = (e.clientY - rect.top) / rect.height;
  const existing = photoLocks().findIndex(
    ([u, v, r]) => Math.hypot((u - x) * rect.width, (v - y) * rect.height) <= Math.max(18, r * rect.width),
  );
  if (existing < 0 && (state.locks?.length || 0) >= maxLocks)
    return toast("고정점은 8개까지 놓을 수 있어요.");
  change(() => {
    state.locks ??= [];
    if (existing >= 0) state.locks.splice(existing, 1);
    else state.locks.push(sourcePoint(x, y, sourceAspect(), state.ratio || sourceAspect(), state.mirror));
  }, false);
}
$("holdSpot").onclick = () => {
  placingLocks = !placingLocks;
  refreshRegions();
};
$("releaseSpots").onclick = () =>
  change(() => {
    state.locks = [];
  }, false);
function showLocks() {
  const enabled = !!regionChoice() && mode === "edit" && !stream;
  if (!enabled) placingLocks = false;
  const visible = enabled && !comparing;
  $("lockStrip").hidden = !visible;
  frame.classList.toggle("placing", visible && placingLocks);
  const markers = $("fixedPoints");
  if (!visible) {
    if (markers.childElementCount) markers.replaceChildren();
    return;
  }
  press($("holdSpot"), placingLocks);
  const pins = photoLocks();
  $("releaseSpots").hidden = !pins.length;
  setText($("holdLabel"), t(placingLocks ? "완료" : "고정점") + (pins.length ? " " + pins.length : ""));
  markers.hidden = !placingLocks && !showArea;
  if (markers.hidden) {
    if (markers.childElementCount) markers.replaceChildren();
    return;
  }
  markers.innerHTML = pins
    .map(([x, y, r]) => '<i style="left:' + x * 100 + "%;top:" + y * 100 + "%;width:" + r * 200 + '%"></i>')
    .join("");
}
function placement() {
  if (!regionChoice() || comparing || body.classList.contains("zoom")) return null;
  if (placingLocks && mode === "edit" && !stream) return "lock";
  if (showArea || part === "free" || outsideCrop(currentRegion())) return "pin";
  if (!currentRegion().pin && !tracker.pending && !tracker.map[part]?.length && !tracker.needsChoice)
    return "pin";
  return detail.zoomed() ? null : "hint";
}
function place(action, e) {
  if (action === "lock") return toggleLock(e);
  if (action === "hint") return toast(part === "eyes"
    ? "범위 보기를 켜면 눈 위치를 직접 지정할 수 있어요."
    : "범위 보기를 켜면 보정 위치를 옮길 수 있어요.");
  const r = canvas.getBoundingClientRect();
  const singleEye = part === "eyes" && !currentRegion().pin;
  change(() => {
    state.shapes[part] ??= shapeDefault();
    state.shapes[part].pin = [
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    ];
  }, singleEye);
}
function viewLabel(el, active, glyph, label) {
  press(el, active);
  el.title = t(label);
  el.setAttribute("aria-label", el.title);
  el.innerHTML = icon(glyph);
}
const detail = detailView({
  frame, canvas, plane: $("imagePlane"),
  enabled: () => mode === "edit" && !stream,
  focus() {
    const key = regionChoice() || "face";
    const boxes = regionsFor(key, state.shapes[key], tracker.map);
    const fallback = boxes.length ? boxes : tracker.map.face || [];
    return { key: [state.target, key, state.maskAssist, boxes.length, fallback.length].join("/"), boxes: fallback };
  },
  label(on) {
    viewLabel($("detail"), on, on ? "fit" : "magnify", on ? "사진 전체 보기" : "선택 부위 확대");
    render();
  },
  placement, place,
});
$("detail").onclick = detail.toggle;
function backToEditor() {
  if (body.classList.contains("zoom")) $("full").click();
  else if (detail.zoomed()) detail.reset();
  else return false;
  return true;
}
const heading = (title, actions = "") =>
  '<div class="panelTop"><h2>' + t(title) + "</h2>" + actions + "</div>";
const packageContacts = new Map();
const groups = ["추천", "셀피", "코스튬", "필름", "내 필터"];
function filters() {
  if (category === "내 필터" || category === "♥") restoreLuts();
  const base = current();
  const imported = base.table && custom.find((item) => item.id === base.id);
  const contact = imported && packageContacts.get(imported.id);
  const list =
    category === "추천"
      ? [...stocks, ...builtins.slice(0, 9)]
      : looks().filter((look) => (category === "♥" ? favorites.includes(look.id) : look.group === category));
  $("panel").innerHTML =
    heading(
      "필터",
      (base.table && !base.stock ? samplingMenu(base) : "") +
        (imported ? button("deleteLut", "trash", "색상표 삭제") : "") +
        button("import", "upload", "필터 가져오기"),
    ) +
    '<div class="categories">' +
    button("favorites", "heart", "즐겨찾기") +
    groups
      .map(
        (g) =>
          '<button aria-pressed="' + (category === g) + '" data-category="' + g + '">' + t(g) + "</button>",
      )
      .join("") +
    "</div>" +
    '<div class="looks" data-group="' + category + '">' +
    list
      .map((look) => {
        const selected = look.id === state.look && !!state.strength;
        return (
          '<div class="tile"><button class="look" data-look="' +
          look.id +
          '" aria-pressed="' +
          selected +
          '">' +
          '<span class="cover">' +
          '<canvas aria-hidden="true"></canvas>' +
          (selected ? "<i>" + icon("check") + "</i>" : "") +
          '</span><span class="caption">' +
          escapeText(look.name) +
          "</span></button></div>"
        );
      })
      .join("") +
    (!list.length
      ? category === "♥"
        ? '<button class="empty" id="empty">' + t("하트로 좋아하는 필터를 모아 보세요.") + "</button>"
        : '<div class="addLooks"><button id="pickLook">' + icon("upload") + t("필터 가져오기") +
          '<small>PNG · CUBE · ZST</small></button><button id="empty">' + t("＋ 필터 만들기") + "</button></div>"
      : "") +
    "</div>" +
    '<div class="strength"><div class="lookName"><strong>' +
    escapeText(state.strength ? localName(current()) : t("원본")) +
    "</strong>" +
    (contact ? button("packageLens", "iris", "이 필터의 렌즈") : "") +
    button("favorite", "heart", "이 필터 즐겨찾기") +
    "</div>" +
    slider("강도", "strength", state.strength, 0) +
    "</div>";
  if (contact) {
    const toggle = $("packageLens");
    toggle.innerHTML = '<canvas width="60" height="60" aria-hidden="true"></canvas>';
    toggle.firstChild.getContext("2d").drawImage(lensTexture(contact), 0, 0, 60, 60);
    const enabled = state.lens === contact && state.iris > 0;
    press(toggle, enabled);
    toggle.onclick = () => {
      change(() => {
        state.lens = contact;
        state.iris = enabled ? 0 : state.iris || 75;
        state.pack = null;
      });
      if (!enabled && !tracker.map.eyes?.some((eye) => eye.rig?.iris?.lid && eye.rig.iris.openness > 0.17))
        toast("눈을 찾는 중");
    };
  }
  if (imported) $("deleteLut").onclick = () => confirmLutRemoval(imported);
  if ($("sampling")) $("sampling").onchange = (event) => {
    change(() => { state.sampling = event.target.value; });
  };
  press($("favorites"), category === "♥");
  const selectedGroup = document.querySelector(".categories [aria-pressed=true]");
  if (selectedGroup) {
    const tabs = selectedGroup.parentElement;
    tabs.scrollLeft = selectedGroup.offsetLeft - tabs.offsetLeft + (selectedGroup.clientWidth - tabs.clientWidth) / 2;
  }
  $("favorite").disabled = !state.strength;
  press($("favorite"), favorites.includes(state.look));
  $("favorites").onclick = () => {
    category = category === "♥" ? "추천" : "♥";
    update();
  };
  $("favorite").onclick = () => {
    if (favorites.includes(state.look)) favorites = favorites.filter((v) => v !== state.look);
    else favorites.push(state.look);
    if (!write("hearts", favorites)) toast("이 탭에서만 즐겨찾기를 유지합니다.");
    update();
  };
  $("import").onclick = () => $("lookFile").click();
  for (const b of $all("[data-category]"))
    b.onclick = () => {
      category = b.dataset.category;
      update();
    };
  if ($("pickLook")) $("pickLook").onclick = $("import").onclick;
  if ($("empty"))
    $("empty").onclick = () => {
      if (category === "♥") {
        category = "추천";
        update();
      } else changeMode("lab");
    };
  const thumb = filterThumbnail();
  for (const b of $all("[data-look]")) {
    const look = list.find((l) => l.id === b.dataset.look);
    b.onclick = () =>
      change(() => {
        state.look = look.id;
        delete state.sampling;
        if (!state.strength || look.group === "내 필터") state.strength = look.strength || 100;
      });
    const cv = b.querySelector("canvas");
    if (!thumb) continue;
    cv.width = cv.height = thumb.width;
    const grade = look.id === base.id ? base : look;
    const key = look.id + "/" + (grade.sampling || "");
    let pic = previews.get(key);
    if (!pic) {
      pic = new ImageData(thumb.data.slice(), thumb.width, thumb.height);
      recolor(pic.data, grade, grade.strength || 100);
      if (previews.size >= 48) previews.delete(previews.keys().next().value);
      previews.set(key,pic);
    }
    cv.getContext("2d").putImageData(pic, 0, 0);
  }
}
// One downsample and readback per source, independent of the number of looks.
let thumbSource, thumbMirror, cachedThumb;
const previews = new Map();
function filterThumbnail() {
  if (!source || switchingLens()) return;
  if (source === thumbSource && thumbMirror === state.mirror && !stream) return cachedThumb;
  const w = source.videoWidth || source.naturalWidth || source.width;
  const h = source.videoHeight || source.naturalHeight || source.height;
  const m = Math.min(w, h);
  if (!m) return;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 156;
  const ctx = cv.getContext("2d");
  if (state.mirror) {
    ctx.translate(cv.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, (w - m) / 2, (h - m) * 0.22, m, m, 0, 0, cv.width, cv.height);
  previews.clear();
  thumbSource = stream ? null : source;
  thumbMirror = state.mirror;
  cachedThumb = ctx.getImageData(0, 0, cv.width, cv.height);
  return cachedThumb;
}
function smartControl(id, symbol, text, on) {
  return (
    '<button class="smart" id="' +
    id +
    '"' +
    (on === undefined ? "" : ' aria-pressed="' + on + '"') +
    ' title="' +
    t(text) +
    '">' +
    icon(symbol) +
    "<span>" +
    t(text) +
    "</span></button>"
  );
}
function autoEdit() {
  if (!source) return;
  if (tracker.needsChoice && tool !== "adjust" && !(tool === "body" && currentRegion().pin))
    return toast("보정할 얼굴이면 눌러 주세요.");
  if (tool === "adjust") {
    const cv = document.createElement("canvas");
    draw(cv, source, { ratio: state.ratio, mirror: state.mirror }, null, true, 112);
    if (!cv.width || !cv.height) return;
    const values = meter(cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data);
    change(() => {
      state.adjust = values.map((v, i) => state.adjust[i] || v);
    });
    return;
  }
  if (tool === "beauty") {
    if (!tracker.map.face) return toast("얼굴을 찾지 못했어요.");
    change(() =>
      Object.assign(state, {
        soft: state.soft || 26,
        glow: state.glow || 19,
        blush: state.blush || (state.maskAssist ? 0 : 15),
        glitter: state.glitter || 18,
        pack: null,
      }),
    );
    return;
  }
  const current = currentRegion();
  if (!regionsFor(part, current, tracker.map).length) return toast("보정할 위치를 사진에서 눌러 주세요.");
  const tuned = autoPart(part, current);
  if (JSON.stringify(tuned) === JSON.stringify(current)) return toast("이미 보정한 값은 그대로 두었어요.");
  change(() => {
    state.shapes[part] = tuned;
    state.pack = null;
  });
}
function lensBar() {
  const bar = $("lensBar");
  const ids = [...Object.keys(lenses), ...localLenses()];
  bar.innerHTML = button("addLens", "plus", "렌즈 가져오기") +
    ids.map((id,i) => {
      const label = lenses[id] ? t(lenses[id][0]) : t("내 렌즈 {n}",i + 1 - Object.keys(lenses).length);
      return '<button data-lens="' + id + '" title="' + label + '" aria-label="' + label +
        '" aria-pressed="' + (state.iris > 0 && state.lens === id) +
        '"><canvas width="58" height="58" aria-hidden="true"></canvas></button>';
    }).join("");
  $("addLens").onclick = () => $("lensFile").click();
  for (const el of bar.querySelectorAll("[data-lens]")) {
    const id = el.dataset.lens;
    el.firstChild.getContext("2d").drawImage(lensTexture(id),0,0,58,58);
    el.onclick = () => change(() => {
      state.lens = id;
      state.iris ||= 68;
    });
  }
}
$("lensFile").onchange = async (event) => {
  const [file] = event.target.files;
  event.target.value = "";
  if (!file) return;
  const photo = source, who = state.target;
  try {
    const id = await importLens(/\.zst$/i.test(file.name) ? await effectLut(file, true) : file);
    if (!shell.active || photo !== source || who !== state.target || tool !== "beauty") return;
    change(() => { state.lens = id; state.iris ||= 75; });
    toast("가져온 렌즈는 이번 편집 세션에만 남아요.");
  } catch (error) { toast(error.message); }
};
function controls() {
  const hints = {
    beauty: "블러셔와 눈밑 펄은 얼굴을 따라가요.",
    stars: "효과를 겹쳐 보세요. 선택한 효과를 다시 누르면 꺼져요.",
    adjust: "필터 위에 적용하는 색 조정이에요.",
  };
  const title = { beauty: "뷰티", body: "체형", stars: "효과", adjust: "조정" }[tool];
  let html =
    heading(
      title,
      (tool === "beauty" ? '<small id="lensHint" hidden>' + t("눈을 찾는 중") + '</small>' : "") +
      (tool === "beauty" || tool === "adjust" ? smartControl("autoEdit", "wand", "자동") : "") +
        button("clearTool", "reset", "이 도구 초기화"),
    ) +
    '<p class="hint">' +
    t(hints[tool]) +
    '</p><div class="controls">';
  if (tool === "adjust")
    html += labels.map((name, i) => slider(name, "a" + i, state.adjust[i], i === 5 ? 0 : -100)).join("");
  if (tool === "beauty")
    html +=
      Object.entries(activeMakeup() ? {...beautyFields, lashes: "속눈썹", lipTint: "립 컬러"} : beautyFields)
        .map(([key, title]) => slider(title, key, state[key], 0))
        .join("") + '<div id="faceStatus" role="status"></div><div id="lensBar" hidden></div>';
  if (tool === "stars") {
    if (!Object.hasOwn(state.effects, selectedFx)) selectedFx = Object.keys(state.effects).at(-1) || "none";
    html +=
      '<div class="fx">' +
      [
        ["none", "none", "없음"],
        ["bloom", "bloom", "빛 번짐"],
        ["grain", "grain", "입자"],
        ["stars", "stars", "별빛"],
        ["bubbles", "bubbles", "버블"],
        ["light", "sun", "빛샘"],
        ["vignette", "vignette", "비네트"],
      ]
        .map(
          ([fx, ic, title]) =>
            '<button data-fx="' +
            fx +
            '" aria-pressed="' +
            (selectedFx === fx || Object.hasOwn(state.effects, fx)) +
            '" data-selected="' +
            (selectedFx === fx) +
            '">' +
            icon(ic) +
            t(title) +
            "</button>",
        )
        .join("") +
      "</div>" +
      (selectedFx === "none" ? "" : slider(effectLabels[selectedFx], "amount", state.effects[selectedFx], 0));
  }
  $("panel").innerHTML =
    html +
    '</div><div class="toSet"><button class="wide" id="captureSet">' +
    icon("layers") +
    " " +
    t("전체 프리셋 저장") +
    "</button></div>";
  $("captureSet").onclick = () => openStudio();
  if ($("autoEdit")) $("autoEdit").onclick = autoEdit;
  if (tool === "beauty") lensBar();
  for (const b of $all("[data-fx]"))
    b.onclick = () =>
      change(() => {
        const fx = b.dataset.fx;
        if (fx === "none") {
          state.effects = {};
          selectedFx = "none";
        } else if (selectedFx === fx) {
          delete state.effects[fx];
          selectedFx = "none";
        } else {
          selectedFx = fx;
          state.effects[fx] ??= fx === "grain" ? 35 : 65;
        }
      });
  $("clearTool").onclick = () =>
    change(() => {
      const fields = {
        beauty: [...Object.keys(beautyFields), "lens", "paint", "lashes", "lipTint"],
        adjust: ["adjust"],
        stars: ["effects"],
      };
      for (const k of fields[tool]) state[k] = initial()[k];
    });
}
function addCustom(look) {
  const id = "saved" + custom.filter((l) => !l.table).length;
  custom.unshift({ ...look, id, group: "내 필터" });
  const saved = custom
    .filter((l) => !l.table)
    .reverse()
    .map((l) => recipe(l.name, l.values));
  const stored = write("looks", saved);
  category = "내 필터";
  if (mode === "lab") mode = "edit";
  tool = "filters";
  change(() => {
    state.look = id;
    delete state.sampling;
    state.strength = 100;
  });
  toast(stored ? "내 필터에 저장했어요." : "이 탭에서만 저장됩니다.");
}
function download(file, name, notify = toast) {
  if (androidFiles()) {
    writeFile(androidFiles(), file, name.split(".").pop().toLowerCase()).then((ok) =>
      notify(ok ? "다운로드 폴더에 저장했어요." : "저장에 실패했어요. 여유 공간을 확인해 주세요."),
    );
    return;
  }
  const url = URL.createObjectURL(file),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function labView() {
  $("panel").innerHTML =
    heading(
      "필터 랩",
      button("clearLab", "reset", "색 설정 초기화") + button("import", "upload", "필터 가져오기"),
    ) +
    '<div class="controls"><input id="lookName" aria-label="' +
    t("필터 이름") +
    '" maxlength="32" placeholder="' +
    t("필터 이름") +
    '" value="' +
    escapeText(labName) +
    '">' +
    labels.map((name, i) => slider(name, "a" + i, lab[i], i === 5 ? 0 : -100)).join("") +
    '<button id="allFromLab" class="wide">' +
    t("보정과 함께 프리셋 만들기") +
    "</button></div>" +
    '<div class="labBottom"><button id="json">JSON ↓</button><button id="cube">CUBE ↓</button><button id="apply" class="pink">' +
    t("저장 후 적용") +
    "</button></div>";
  $("allFromLab").onclick = () => openStudio();
  $("lookName").oninput = (e) => (labName = e.target.value);
  $("clearLab").onclick = () => {
    lab = [...blank];
    update();
  };
  $("import").onclick = () => $("lookFile").click();
  for (const id of ["apply", "json", "cube"])
    $(id).onclick = () => {
      try {
        const file = recipe(labName, lab);
        if (id === "apply") {
          addCustom(file);
          return;
        }
        const content = id === "json" ? JSON.stringify(file, null, 2) : toCube(file);
        download(
          new Blob([content], { type: id === "json" ? "application/json" : "text/plain" }),
          "mira-look." + id,
        );
      } catch (e) {
        toast(e.message);
      }
    };
}
function samplingMenu(base) {
  const choices = [["linear", "3D LUT"], ["step", "TikTok"], ["spark", "Spark AR"]];
  return '<select id="sampling" aria-label="' + t("색상표 읽기 방식") + '">' +
    choices.map(([key, label]) => '<option value="' + key + '"' +
      ((base.sampling || "linear") === key ? " selected" : "") + '>' + label + "</option>").join("") +
    "</select>";
}
function confirmLutRemoval(entry) {
  popup("이 필터를 삭제할까요?",
    '<bdi>' + escapeText(entry.name) + '</bdi><p>' + t("지금 편집 중인 사진은 유지됩니다.") +
    '</p><div class="saveActions"><button id="cancelDelete" class="wide">' + t("취소") +
    '</button><button id="confirmDelete" class="wide">' + t("삭제") + "</button></div>");
  $("cancelDelete").onclick = () => $("dialog").close();
  $("confirmDelete").onclick = async () => {
    try {
      if (!entry.temporary) await eraseLut(entry.id);
      // Keep references used by undo or a draft until the session is closed.
      archive.set(entry.id, entry);
      packageContacts.delete(entry.id);
      custom = custom.filter((look) => look !== entry);
      favorites = favorites.filter((id) => id !== entry.id);
      write("hearts", favorites);
      $("dialog").close();
      update();
    } catch { toast("브라우저에 삭제를 반영할 수 없어요."); }
  };
}
async function readFilter(file) {
  if (file.size > 12 * 1024 * 1024) throw Error("12 MB 이하의 파일을 선택해 주세요.");
  if (/\.zst$/i.test(file.name)) return effectLut(file);
  if (/\.(png|jpe?g)$/i.test(file.name)) return imageLut(file);
  if (/\.cube$/i.test(file.name)) return parseCube(await file.text());
  if (/\.json$/i.test(file.name)) return openLook(await file.text());
  throw Error("색상표, CUBE, 미라 JSON 또는 효과 파일을 선택해 주세요.");
}
function sameTable(a, b) {
  return a.name === b.name && a.table?.length === b.table.length && a.sampling === b.sampling &&
    a.offset === b.offset && a.strength === b.strength && a.table.every((v, i) => v === b.table[i]);
}
let importing = false;
$("lookFile").onchange = async (e) => {
  const batch = [...e.target.files];
  e.target.value = "";
  if (!batch.length || importing) return;
  if (batch.length > 32) return toast("필터는 한 번에 32개까지 열 수 있어요.");
  if (batch.length > 1 && batch.some((file) => /\.json$/i.test(file.name)))
    return toast("프리셋 JSON은 하나씩 열어 주세요.");
  const photo = source;
  const who = state.target;
  const accepted = [], additions = [];
  let error, firstContact, makeup;
  importing = true;
  try {
    await restoreLuts();
    if (batch.length > 1) toast("가져오는 중…");
    let used = custom.reduce((sum, look) => sum + (look.table?.byteLength || 0), 0);
    for (const file of batch) {
      try {
        const { contact, ...look } = await readFilter(file);
        if (look.cosmetics) {
          if (makeup || photo !== source || who !== state.target || !shell.active || clip.active) continue;
          const paint = await registerMakeup(look.cosmetics);
          if (paint && photo === source && who === state.target) makeup = {paint, lashes: look.cosmetics.lashes.strength, lipTint: look.cosmetics.lipTint.strength};
          continue;
        }
        if (!look.table) {
          if (photo !== source || !shell.active) return;
          if (look.version === 2) openStudio(look);
          else addCustom(look);
          return;
        }
        const match = [...custom, ...additions].find((entry) => sameTable(entry, look));
        if (match) {
          if (!accepted.length) firstContact = contact;
          accepted.push(match);
          continue;
        }
        if (used + look.table.byteLength > budget) throw Error("색상표 저장 공간이 가득 찼어요.");
        used += look.table.byteLength;
        const id = "lut" + Date.now() + "-" + crypto.getRandomValues(new Uint32Array(1))[0];
        const entry = { ...look, id, group: "내 필터" };
        if (!accepted.length) firstContact = contact;
        additions.push(entry);
        accepted.push(entry);
      } catch (err) {
        error = err.message;
      }
    }
    if (additions.length) {
      try {
        await persistLuts(additions);
      } catch {
        for (const entry of additions) entry.temporary = true;
      }
      custom.unshift(...additions.reverse());
    }
    const first = accepted[0];
    if (makeup && who !== state.target) makeup = null;
    if (!first && !makeup) return toast(error || "이 메이크업을 열 수 없어요.");
    // Only decode the first selection. Raw lens files never reach IndexedDB.
    if (firstContact && photo === source && shell.active && !packageContacts.has(first.id)) {
      try {
        const id = await importLens(firstContact);
        if (photo === source && shell.active) packageContacts.set(first.id, id);
      } catch {
        // A bad or over-budget optional lens must not block colour import.
      }
    }
    if (photo === source && shell.active && !clip.active) {
      if (first) category = "내 필터";
      if (mode === "lab") mode = "edit";
      tool = makeup ? "beauty" : "filters";
      if (makeup) selectedDial.beauty = "lashes";
      change(() => {
        if (makeup) Object.assign(state, makeup, { pack: null });
        if (first) {
          state.look = first.id;
          delete state.sampling;
          state.strength = first.strength || 100;
        }
      });
      document.querySelector('.look[aria-pressed=true]')?.scrollIntoView({block:"nearest", inline:"nearest"});
    }
    const skipped = batch.length - accepted.length - Number(!!makeup);
    const notes = [];
    if (makeup) notes.push(t("속눈썹과 립 컬러를 가져왔어요."));
    if (packageContacts.has(first?.id)) notes.push(t("렌즈는 하트 옆에서 켤 수 있어요."));
    else if (accepted.some((row) => row.sampling === "step")) notes.push(t("색상만 가져왔어요. 얼굴 효과는 포함되지 않아요."));
    else if (accepted.length) notes.push(t("필터 {n}개를 가져왔어요.", accepted.length));
    if (skipped) notes.push(t("{n}개 건너뜀", skipped));
    if (accepted.some((row) => row.temporary)) notes.push(t("이 탭에서만 저장됩니다."));
    toast(notes.join(" · "));
  } finally { importing = false; }
};
function regionChoice() {
  return mode !== "lab" && tool === "body" ? part : null;
}
function currentRegion() {
  return state.shapes[part] || shapeDefault();
}
let showArea = false;
function refreshRegions() {
  showLocks();
  const overlay = $("regions");
  const net = $("meshGuide");
  if (!regionChoice() || comparing) {
    net.style.display = "none";
    overlay.hidden = true;
    if (overlay.childElementCount) overlay.replaceChildren();
    return;
  }
  const s = currentRegion();
  const boxes = regionsFor(part, s, tracker.map);
  const rigged = !!boxes[0]?.rig;
  const visible = showArea && !placingLocks;
  overlay.hidden = !visible || rigged;
  net.style.display = visible && rigged ? "block" : "none";
  if (visible && rigged)
    drawGuide(net, boxes, canvas, activeMatte(), state.mirror, groupLayers(), state.target, photoLocks());
  while (overlay.children.length > boxes.length) overlay.lastElementChild.remove();
  while (overlay.children.length < boxes.length) overlay.append(document.createElement("i"));
  boxes.forEach(({ x, y, rx, ry, angle }, i) => {
    const el = overlay.children[i];
    el.style.cssText =
      "left:" +
      x * 100 +
      "%;top:" +
      y * 100 +
      "%;width:" +
      rx * 200 +
      "%;height:" +
      (ry * 200 * canvas.width) / canvas.height +
      "%;transform:translate(-50%,-50%) rotate(" +
      angle +
      "rad)";
  });
  const status = $("tracking");
  if (!status) return;
  const hidden = outsideCrop(s);
  const label = s.pin
    ? hidden
      ? "화면 밖"
      : "직접 지정"
    : part === "free"
      ? "자유 조절"
      : boxes.length
        ? stream
          ? "추적 중"
          : "자동 감지"
        : tracker.pending
          ? "위치 찾는 중"
          : tracker.failed
            ? "수동 모드"
            : "위치 미감지";
  const bg = $("bgProtect");
  bg.dataset.status = tracker.maskStatus;
  press(bg, state.protect && tracker.maskStatus !== "failed");
  bg.setAttribute("aria-busy", String(tracker.maskStatus === "loading"));
  bg.title = tracker.maskStatus === "failed" ? t("배경 보호를 사용할 수 없어요.") : t("배경 보호");
  setText(status, tracker.needsChoice && !s.pin ? t("인물 확인") : t(label));
  status.classList.toggle("locked", !!boxes.length);
  status.classList.toggle("cropped", hidden && !placingLocks);
  let note = "";
  if (placingLocks) note = t("사진을 눌러 고정 · 다시 눌러 해제");
  else if (hidden) note = t("비율 변경 · 눌러 이동");
  else if (tracker.maskStatus === "failed") note = t("배경 보호를 사용할 수 없어요.");
  else if (tracker.maskStatus === "loading") note = t("배경 분리 중…");
  else if (!boxes.length && !tracker.pending) note = t("보정할 위치를 사진에서 눌러 주세요.");
  else if (part === "eyes" && s.pin) note = t("한쪽 눈 · 조준점으로 복귀");
  else if (state.maskAssist && part === "face" && !s.pin) note = t("눈 기준");
  setText($("placeNote"), note);
  const rescan = $("rescan");
  const title = s.pin ? t("자동 위치로 돌아가기") : t("위치 다시 찾기");
  if (rescan.title !== title) {
    rescan.title = title;
    rescan.setAttribute("aria-label", title);
  }
}
function regionPanel() {
  const s = currentRegion();
  const chips = Object.entries(parts)
    .map(
      ([key, label]) =>
        '<button data-region="' +
        key +
        '" aria-pressed="' +
        (key === part) +
        '" class="' +
        (nonzero(state.shapes[key]) ? "modified" : "") +
        '">' +
        icon(key) +
        "<span>" +
        t(label) +
        "</span>" +
        "</button>",
    )
    .join("");
  $("panel").innerHTML =
    '<div class="panelTop smartBar">' +
    smartControl("autoEdit", "wand", "자동") +
    smartControl("bgProtect", "shield", "배경 보호", state.protect) +
    smartControl("maskAssist", "mask", "마스크", state.maskAssist) +
    smartControl("meshView", "area", "범위 보기", showArea) +
    button("rescan", "target", "자동 위치 찾기") +
    button("clearTool", "reset", "선택한 부위 초기화") +
    "</div>" +
    '<div class="partTabs">' +
    chips +
    '</div><div class="controls partControls">' +
    Object.entries(partDials[part])
      .filter(([key]) => !(part === "eyes" && s.pin && (key === "tilt" || key === "spacing")))
      .map(([key, label]) =>
        slider(label, key, s[key] ?? 0),
      ).join("") +
    slider("적용 범위", "radius", s.radius, 35, 200) +
    '<div class="shapeInfo"><span id="tracking" role="status" aria-describedby="placeNote"></span><span id="placeNote"></span><button id="wipeBody">' +
    t("전체 초기화") +
    "</button></div></div>" +
    '<div class="toSet"><button class="wide" id="captureSet">' +
    icon("layers") +
    " " +
    t("전체 프리셋 저장") +
    "</button></div>";
  $("meshView").onclick = () => {
    placingLocks = false;
    showArea = !showArea;
    press($("meshView"), showArea);
    if (comparing) {
      comparing = false;
      render();
    } else refreshRegions();
  };
  $("bgProtect").onclick = () =>
    change(() => {
      state.protect = !state.protect;
    });
  $("autoEdit").onclick = autoEdit;
  $("maskAssist").onclick = () =>
    change(() => {
      state.maskAssist = !state.maskAssist;
      if (state.maskAssist) {
        part = "face";
        selectedDial.body = "size";
        if (state.shapes.face) delete state.shapes.face.pin;
      }
    });
  for (const el of $all("[data-region]"))
    el.onclick = () => {
      placingLocks = false;
      part = el.dataset.region;
      selectedDial.body = selectedDial["part-" + part] || firstDial(part);
      comparing = false;
      update();
    };
  const tabs = document.querySelector(".partTabs"),
    selected = tabs.querySelector("[aria-pressed=true]");
  tabs.scrollLeft = selected.offsetLeft - (tabs.clientWidth - selected.offsetWidth) / 2;
  $("rescan").onclick = () =>
    change(() => {
      if (state.shapes[part]) delete state.shapes[part].pin;
      tracker.reset();
    });
  $("clearTool").onclick = () =>
    change(() => {
      delete state.shapes[part];
    });
  $("wipeBody").onclick = () =>
    change(() => {
      state.shapes = {};
    });
  $("captureSet").onclick = () => openStudio();
}
const presetStore = createPresetStore();
const { archive, presets } = presetStore;
function selectedPreset() {
  if (!state.pack || (!tracker.group && state.pack !== state.look)) return null;
  return presets.find((p) => p.id === state.pack) ?? starterPresets.find((p) => p.id === state.pack);
}
function restoreSettings(entry) {
  const s = settingsFor(entry);
  state = { ...state, paint:null, lashes:0, lipTint:0, ...s, look: entry.id, pack: entry.id };
  delete state.sampling;
}
function applySet(entry, localShapes = null, localLens = null) {
  if (mode === "lab") mode = "edit";
  tool = "mix";
  change(() => {
    if (!tracker.group || $("withColor").checked) restoreSettings(entry);
    else Object.assign(state, personal(settingsFor(entry)), { pack: entry.id });
    // Saving this photo's own settings should leave its off-screen pins
    // intact. They belong only to this edit, never to the portable preset.
    if (localShapes) state.shapes = localShapes;
    if (localLens) Object.assign(state,localLens);
  });
}
function storeSet(item, localShapes, localLens) {
  const entry = presetStore.add(item);
  $("dialog").close();
  inLibrary = true;
  if (shell.active && source) applySet(entry, localShapes, localLens);
  else shell.open(entry.id, true);
  toast(entry.temporary ? "브라우저 저장 공간이 부족해요. 파일로 내려받아 주세요." : "내 프리셋에 저장했어요.");
}
function summary(settings) {
  const tags = ["색감"];
  if (Object.keys(beautyFields).some((k) => (settings.beauty || settings)[k])) tags.push("뷰티");
  const labels = Object.keys(settings.shapes)
    .filter((k) => nonzero(settings.shapes[k]))
    .map((k) => parts[k]);
  tags.push(...labels);
  for (const [fx, amount] of Object.entries(settings.effects)) if (amount) tags.push(effectLabels[fx]);
  return tags.map((key) => t(key));
}
function confirmPresetRemoval(entry) {
  // A group's shared color and the selected person's preset can differ.
  // Keep this exact card through the entire confirmation, including retries.
  const cover = document.querySelector(".mixCard[aria-pressed=true] canvas");
  const details = [t("강도") + " " + entry.settings.strength + "%"];
  if (tracker.group) details.unshift(t("인물 {n} 보정", state.target));
  popup(
    "이 프리셋을 삭제할까요?",
    '<div id="removePreset"><div class="miniLook"><canvas aria-hidden="true"></canvas><div>' +
      '<bdi id="removeName">' +
      escapeText(entry.name) +
      '</bdi><small id="removeDetails">' +
      details.join(" · ") +
      '</small></div></div><p id="removeNote" role="status">' +
      t("지금 편집 중인 사진은 유지됩니다.") +
      '</p><div class="saveActions"><button id="cancelDelete" class="wide">' +
      t("취소") +
      '</button><button id="confirmDelete" class="wide" aria-describedby="removeName removeDetails removeNote">' +
      t("삭제") +
      "</button></div></div>",
  );
  const preview = $("removePreset").querySelector("canvas");
  if (cover) {
    preview.width = cover.width;
    preview.height = cover.height;
    preview.getContext("2d").drawImage(cover, 0, 0);
  } else preview.hidden = true;
  $("cancelDelete").onclick = () => $("dialog").close();
  $("confirmDelete").onclick = () => {
    const result = presetStore.remove(entry);
    if (result === "failed") {
      $("removeNote").textContent = t("브라우저에 삭제를 반영할 수 없어요.");
      return;
    }
    $("dialog").close();
    update();
    $("library")?.focus({ preventScroll: true });
    if (result === "changed") toast("프리셋 목록이 바뀌어 다시 불러왔어요.");
  };
}
function mixPanel() {
  const selected = selectedPreset();
  const entries = inLibrary ? presets : starterPresets;
  const removable = inLibrary && presets.includes(selected);
  const card = (entry) =>
    '<button class="mixCard" aria-pressed="' +
    (entry === selected) +
    '" data-preset="' +
    entry.id +
    '">' +
    '<div class="mixCover">' +
    '<canvas aria-hidden="true"></canvas>' +
    (entry === selected ? "<i>" + icon("check") + "</i>" : "") +
    "</div><span>" +
    escapeText(localName(entry)) +
    "</span><small>" +
    summary(entry.settings).join(" · ") +
    "</small></button>";
  $("panel").innerHTML =
    heading(
      "프리셋",
      (removable ? button("trash", "trash", "이 프리셋 삭제") : "") +
        button("import", "upload", "프리셋 가져오기") +
        button("sendSet", "share", "현재 보정 공유"),
    ) +
    '<div class="setTabs"><button id="packs" aria-pressed="' +
    !inLibrary +
    '">' +
    t("추천") +
    '</button><button id="library" aria-pressed="' +
    inLibrary +
    '">' +
    t("내 프리셋") +
    "<span>" +
    presets.length +
    "</span></button></div>" +
    '<div class="mixCards">' +
    (entries.map(card).join("") ||
      '<button class="empty" id="firstSet">' + t("지금 보정을 첫 프리셋으로 저장해 보세요.") + "</button>") +
    "</div>" +
    '<div class="setActions"><button class="wide pink" id="captureSet">' +
    icon("plus") +
    " " +
    t("지금 보정 저장") +
    '</button><button class="wide" id="linkSet">' +
    icon("share") +
    " " +
    t("공유") +
    "</button></div>";
  $("packs").onclick = () => {
    inLibrary = false;
    update();
  };
  $("library").onclick = () => {
    inLibrary = true;
    update();
  };
  $("import").onclick = () => $("lookFile").click();
  $("captureSet").onclick = () => openStudio();
  if ($("firstSet")) $("firstSet").onclick = () => openStudio();
  $("linkSet").onclick = $("sendSet").onclick = () => openStudio();
  if (removable) {
    $("trash").setAttribute("aria-label", t("이 프리셋 삭제") + " · " + selected.name);
    $("trash").onclick = () => confirmPresetRemoval(selected);
  }
  for (const b of $all("[data-preset]")) {
    const entry = entries.find((e) => e.id === b.dataset.preset);
    b.onclick = () => applySet(entry);
    const cv = b.querySelector("canvas");
    if (cv && source)
      draw(cv, source, { ...entry.settings, ratio: 1, mirror: state.mirror }, entry, false, 180);
  }
}
function suggestedPresetName() {
  if (mode === "lab") return labName.trim() || "My Look";
  const preset = selectedPreset();
  if (preset) return localName(preset);
  if (tracker.group) return t("인물 {n} 보정", state.target);
  return current().settings ? localName(current()) : current().name.slice(0, 26) + " Mix";
}
function openStudio(incoming = null) {
  const fromLab = mode === "lab";
  const localLens = !incoming && state.iris && !Object.hasOwn(lenses, state.lens)
    ? { iris: state.iris, lens: state.lens } : null;
  const localPaint = !incoming && state.paint && (state.lashes || state.lipTint)
    ? {paint:state.paint, lashes:state.lashes, lipTint:state.lipTint} : null;
  const hiddenPins = !incoming && Object.values(state.shapes).some(outsideCrop);
  const defaultName = incoming?.name ?? suggestedPresetName();
  // Snapshot once. Editing the name or inclusion setting should not rebuild a 3D LUT.
  let initial, preview;
  try {
    initial =
      incoming ??
      makePreset(
        fromLab ? "My Look" : defaultName,
        fromLab ? { ...state, strength: 100 } : state,
        fromLab ? { values: lab } : current(),
      );
    preview = parsePreset(initial);
  } catch (err) {
    return toast(err.message);
  }
  popup(
    incoming ? "받은 프리셋" : "전체 프리셋",
    '<div id="presetEditor"><div class="miniLook"><canvas id="smallShot"></canvas><div><label for="setName">' +
      t("프리셋 이름") +
      '</label><input id="setName" placeholder="' +
      t("이름 입력") +
      '" maxlength="32" aria-errormessage="setAlert" value="' +
      escapeText(defaultName) +
      '"><div id="tagline"></div></div></div>' +
      '<label class="keep"><input type="checkbox" id="withShape" checked> ' +
      t("얼굴·체형 보정 포함") +
      "</label>" +
      '<p id="shareNotice"></p><div class="presetActions"><div role="status" id="setAlert"></div>' +
      '<button class="pink wide" id="keepSet">' +
      (incoming ? t("내 프리셋에 저장 후 적용") : t("내 프리셋에 저장")) +
      "</button>" +
      '<div class="sharing"><button id="copySet">' +
      icon("link") +
      t("링크 복사") +
      '</button><button id="exportSet">' +
      icon("save") +
      t("파일") +
      '</button><button id="shareSet">' +
      icon("share") +
      t("공유") +
      "</button></div></div></div>",
  );
  const show = (item) => {
    const localOnly = tracker.group && incoming && !$("withColor").checked;
    const settings = { ...preview.settings, shapes: item.shapes };
    const pinned = Object.values(item.shapes).some((s) => s.pin);
    let pinNote = pinned ? t("직접 지정한 위치는 포함돼요.") : "";
    if (hiddenPins && $("withShape").checked)
      pinNote = pinned ? t("화면에 보이는 지정 위치만 담아요.") : t("화면 밖의 보정은 제외돼요.");
    const fileNote = canSharePresetFile()
      ? t("공유하면 Download/Mira에 JSON 사본이 남아요.")
      : t("CUBE가 포함되어 파일로만 공유할 수 있어요.");
    $("tagline").textContent = summary(item).join(" · ");
    $("shareNotice").textContent =
      (tracker.group
        ? incoming
          ? localOnly
            ? t("선택한 인물의 뷰티와 부위 보정만 바꿔요.") + " "
            : t("선택한 인물과 사진 전체의 색·효과에 적용해요.") + " "
          : t("인물 {n}의 보정과 사진 전체 색·효과만 담아요.", state.target) + " "
        : "") +
      t("사진과 자동 추적 좌표는 공유되지 않아요.") +
      (pinNote ? " " + pinNote : "") +
      (localLens ? " " + t("가져온 렌즈는 프리셋에 포함되지 않아요.") : "") +
      (localPaint ? " " + t("가져온 메이크업은 프리셋에 포함되지 않아요.") : "") +
      (item.color.rgb ? " " + fileNote : "");
    $("copySet").disabled = !!item.color.rgb;
    $("smallShot").hidden = !source || !shell.active;
    if (!source || !shell.active) return;
    draw(
      $("smallShot"),
      source,
      localOnly ? state : { ...settings, ratio: state.ratio, mirror: state.mirror },
      localOnly ? current() : preview,
      false,
      300,
      tracker.map,
      groupLayers(settings),
      activeMatte(),
    );
  };
  bindPresetEditor($("presetEditor"), initial, {
    preview: show,
    save: (item) => storeSet(item, hiddenPins && $("withShape").checked ? state.shapes : null, {...localLens, ...localPaint}),
    download,
  });
}
function receiveLink() {
  if (!location.hash.startsWith("#look=")) return;
  try {
    const item = readLink(location.hash);
    history.replaceState(history.state, "", location.pathname + location.search);
    openStudio(item);
  } catch {
    toast("유효한 미라 프리셋 링크인지 확인해 주세요.");
  }
}
window.addEventListener("hashchange", receiveLink);

// Keep the checkmark and the card under the delete action together when
// switching people or rotating between the strip and the two-column grid.
function revealPreset() {
  document.querySelector('.mixCard[aria-pressed="true"]')?.scrollIntoView({
    block: "nearest",
    inline: "nearest",
  });
}
new ResizeObserver(revealPreset).observe($("panel"));
function update() {
  body.classList.toggle("emptyStudio", !source);
  if (!source) return;
  const cards = document.querySelector(".mixCards");
  const sx = cards?.scrollLeft || 0,
    sy = cards?.scrollTop || 0;
  const rail = document.querySelector(".looks"),
    scroll = rail?.scrollLeft || 0,
    top = rail?.scrollTop || 0;
  if (!regionChoice() || body.dataset.mode !== mode) showArea = false;
  body.dataset.mode = mode;
  body.dataset.tool = tool;
  for (const el of $all("nav [data-mode]")) press(el, el.dataset.mode === mode);
  for (const el of $all("nav [data-tool]")) press(el, mode !== "lab" && el.dataset.tool === tool);
  $("ratio").textContent = [t("원본"), "3:4", "1:1", "9:16", "4:3"][ratios.indexOf(state.ratio)];
  press($("mirror"), state.mirror);
  $("liveTools").hidden = !stream;
  $("live").innerHTML = icon(stream ? "flip" : "camera");
  if (mode === "camera") shell.album($("album"));
  $("live").title = stream ? t("카메라 전환") : t("카메라 켜기");
  $("live").setAttribute("aria-label", $("live").title);
  if (mode === "lab") labView();
  else if (tool === "mix") mixPanel();
  else if (tool === "body") regionPanel();
  else if (tool === "filters") filters();
  else controls();
  if (rail?.dataset.group === category && document.querySelector(".looks")) {
    const next = document.querySelector(".looks");
    next.scrollLeft = scroll;
    next.scrollTop = top;
  }
  if (cards && document.querySelector(".mixCards")) {
    const next = document.querySelector(".mixCards");
    next.scrollLeft = sx;
    next.scrollTop = sy;
  }
  if (tool === "mix") revealPreset();
  setupDials();
  bindRanges();
  syncHistory();
  render();
}
// Tracking can still be finishing the pose pass after eyes have appeared.
// Keep the sheet cancellable and prepare only this photo on the final draw.
let waitingForSave = null;
$("save").onclick = () => {
  if (!source) return;
  tracker.update(source, state, regionChoice(), !!stream, canSelect());
  if (
    tracker.pending &&
    [state, ...Object.values(state.others)].some(
      (s) => s.iris || s.lashes || s.lipTint || s.blush || s.glitter || s.glow || s.soft || Object.values(s.shapes).some(visibleWarp),
    )
  ) {
    if (stream || mode !== "edit") return toast("보정 위치를 찾은 다음 저장해 주세요.");
    waitingForSave = source;
    popup("사진 저장", '<p id="preparingPhoto" role="status">' + t("보정 위치를 확인하고 있어요…") + "</p>");
    return;
  }
  exportPhoto();
};
function exportPhoto() {
  const exportMatte = activeMatte(),
    exportLayers = groupLayers(),
    exportMap = tracker.map;
  if (stream) snap();
  const result = document.createElement("canvas");
  draw(
    result,
    source,
    mode === "lab" ? labState() : state,
    active(),
    false,
    2560,
    exportMap,
    exportLayers,
    exportMatte,
  );
  showExport(result, { popup, keep: shell.keep, notify: toast });
}
const shell = createLibrary({
  hasImage: () => !!source && !stream,
  presets: () => [...starterPresets, ...presets],
  update,
  toast,
  popup,
  translate,
  saveSet: () => openStudio(),
  edited: (key) => session.has(key),
  clearEdits() {
    session.clear();
    forgetLenses();
    packageContacts.clear();
    forgetMakeup();
    category = "추천";
    for (const id of archive.keys()) if (id.startsWith("lut")) archive.delete(id);
    previews.clear();
    stopVideo(false);
    photoKey = null;
    source = thumbSource = cachedThumb = undefined;
    tracker.restoreGroup(null, null);
    state = initial();
    past = [];
    future = [];
    comparing = false;
    before = undefined;
    canvas.width = canvas.height = 1;
    $("panel").replaceChildren();
    $("album").replaceChildren();
    update();
  },
  canCopy: () => mode !== "lab",
  canPaste: () => mode !== "lab" && session.canPaste,
  copyColors() {
    session.copy(state);
    toast("필터와 색 조정을 복사했어요.");
  },
  pasteColors() {
    if (!session.canPaste) return;
    change(() => {
      session.paste(state);
    });
    toast("색감을 적용했어요. 인물 보정은 그대로예요.");
  },
  lab: () => changeMode("lab"),
  pause() {
    stopVideo();
    rememberPhoto();
    detail.reset();
    if (body.classList.contains("zoom")) $("full").click();
  },
  preview: paintSwatch,
  async enter({ url, image, tool: choice, preset, camera: wantCamera, preserve, detail: enlarge }) {
    if (wantCamera) {
      changeMode("camera");
      if (!stream) await camera();
      return;
    }
    if (!image || !shell.active) return;
    rememberPhoto();
    stopVideo(false);
    replaceSource(image);
    const draft = session.recall(url);
    const lastTool = tool;
    mode = "edit";
    if (draft) restoreEdits(draft);
    else tool = preserve ? lastTool : "filters";
    if (["adjust","beauty","filters","mix"].includes(choice)) tool = choice;
    if (choice === "duo") tool = "beauty";
    if (["face","body","eyes","mesh","mask"].includes(choice)) {
      part = choice === "eyes" ? "eyes" : ["body","mesh"].includes(choice) ? "waist" : "face";
      tool = "body";
      selectedDial.body = selectedDial["part-" + part] || firstDial(part);
      if (choice === "mask") state.maskAssist = true;
      if (!draft && choice === "mesh") state.shapes.waist = { ...shapeDefault(), width: -32 };
    }
    const entry = starterPresets.find((e) => e.id === preset) || presets.find((e) => e.id === preset);
    if (entry) {
      const prior = snapshot();
      restoreSettings(entry);
      record(prior);
      tool = "mix";
      inLibrary = entry.id.startsWith("user");
    }
    if (choice === "lab") return changeMode("lab");
    update();
    if (enlarge) requestAnimationFrame(() => {
      if (source === image && regionChoice() === "eyes" && !detail.zoomed() && shell.active) detail.toggle();
    });
  },
});
$("leave").onclick = () => shell.back();
$("editorMenu").onclick = () => shell.menu("edit");
$("pickAgain").onclick = $("album").onclick = () => {
  const suggestion = mode === "lab" ? null : session.suggestPreset(state);
  shell.open(suggestion);
};
if (androidFiles()) {
  window.miraBack = () => {
    if ($("dialog").open) {
      $("dialog").close();
      return true;
    }
    if (clip.active) {
      clip.stop();
      return true;
    }
    if (body.dataset.page === "home") return false;
    if (shell.active && backToEditor()) return true;
    shell.back();
    return true;
  };
}
const params = new URLSearchParams(location.search);
const demo = params.get("try");
const page = params.get("page");
const routes = { edit: "adjust", face: "face", body: "body", mesh: "mesh", eyes: "eyes",
  beauty: "beauty", filters: "filters", duo: "duo", mask: "mask", lab: "lab", camera: "filters" };
const requested = Object.hasOwn(routes, demo) ? routes[demo] : null;
const first = requested ? "gallery" : ["gallery", "packs", "mine"].includes(page) ? page : "home";
translate();
shell.start(first, requested ? { tool: requested, detail: params.get("detail") === "1" } : {});
receiveLink();
