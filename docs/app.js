import { builtins, blank, recipe, parseLook, parseCube, toCube, recolor, safeName } from "./color.js";
import { draw } from "./renderer.js?v=3";
import { icon } from "./icons.js?v=2";

import { clipRecorder } from "./clip.js";
import { createTracker } from "./tracker.js?v=3";
import { focus, personal } from "./people.js";
import { parts, regionsFor, nonzero, shapeDefault } from "./regions.js";
import {
  starterPresets,
  makePreset,
  parsePreset,
  openLook,
  linkFor,
  readLink,
  beautyFields,
  cleanBeauty,
  effectLabels,
  settingsFor,
} from "./presets.js";

const tracker = createTracker(render);
let part = "face",
  inLibrary = false,
  selectedFx = "none";
const $ = (id) => document.getElementById(id);
const { body } = document,
  canvas = $("preview"),
  frame = $("frame"),
  video = $("video");
const samples = ["rose", "meadow", "nocturne", "royal", "lilac", "duo"];
const sampleLabels = ["로즈", "데이지", "야경", "전신", "라일락", "두 사람"];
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
  label +
  '" aria-label="' +
  label +
  '">' +
  icon(name) +
  "</button>";
const press = (el, value) => el.setAttribute("aria-pressed", String(value));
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
let favorites = read("hearts");
function initial() {
  return {
    look: "l0",
    strength: 75,
    adjust: [...blank],
    ...cleanBeauty(),
    shapes: {},
    target: 1,
    others: {},
    pack: null,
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
  sample = 0,
  comparing = false,
  showOwn = false,
  grid = false,
  timer = 0,
  countdown,
  stream,
  front = true;
let lab = [...blank],
  labName = "My Look",
  notice,
  saveUrl,
  loadId = 0,
  streamID = 0,
  paint = 0;
const looks = () => [...custom, ...builtins];
const current = () =>
  archive.get(state.look) ||
  starterPresets.find((l) => l.id === state.look) ||
  looks().find((l) => l.id === state.look) ||
  builtins[0];
const active = () => (mode === "lab" ? { values: lab } : current());
const $all = (selector) => [...document.querySelectorAll(selector)];
for (const el of $all("[data-icon]")) {
  const label = el.textContent;
  if (el.title) el.setAttribute("aria-label", el.title);
  if (label) el.setAttribute("aria-label", label);
  el.innerHTML = icon(el.dataset.icon) + (label ? "<span>" + label + "</span>" : "");
}
function toast(text) {
  clearTimeout(notice);
  $("message").textContent = text;
  $("message").classList.add("show");
  notice = setTimeout(() => $("message").classList.remove("show"), 2800);
}
function popup(title, html) {
  $("dialogTitle").textContent = title;
  $("content").innerHTML = html;
  if (!$("dialog").open) $("dialog").showModal();
}
$("close").onclick = () => $("dialog").close();
$("dialog").onclose = () => {
  if (saveUrl) {
    $("content").replaceChildren();
    URL.revokeObjectURL(saveUrl);
    saveUrl = null;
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
function render() {
  cancelAnimationFrame(paint);
  paint = requestAnimationFrame(() => {
    if (!source) return;
    const visible = mode === "lab" ? labState() : state;
    tracker.update(source, visible, regionChoice(), !!stream, canSelect());
    draw(canvas, source, visible, active(), comparing, stream ? 720 : 1220, tracker.map, groupLayers());
    fit();
    refreshPeople();
    refreshRegions();
    const faceStatus = $("faceStatus");
    if (faceStatus)
      faceStatus.textContent = tracker.group
        ? tracker.map.face
          ? "인물 " + state.target + " 선택됨"
          : "선택한 얼굴을 찾는 중…"
        : state.blush || state.glitter
          ? tracker.map.face
            ? "얼굴 감지됨"
            : tracker.pending
              ? "얼굴 찾는 중…"
              : "얼굴을 찾지 못했어요."
          : "";

    body.classList.toggle("comparing", comparing);
    press($("compare"), comparing);
    $("original").hidden = !comparing;
    $("grid").classList.toggle("on", grid && !comparing);
  });
}
function canSelect() {
  return mode !== "lab" && ["beauty", "body", "mix"].includes(tool);
}
function groupLayers(active = state) {
  if (!tracker.group) return tracker.pending && !tracker.people.length ? [] : null;
  return tracker.people.map((person) => ({
    ...person,
    settings: person.id === state.target ? active : state.others[person.id],
  }));
}
function choosePerson(id) {
  if (id === state.target) return;
  focus(state, id);
  comparing = false;
  before = undefined;
  update();
}
$("clearPerson").onclick = () =>
  change(() => {
    Object.assign(state, cleanBeauty(), { shapes: {}, pack: null });
  });
function refreshPeople() {
  const people = tracker.people.filter((p) => p.anchor);
  const open = tracker.group && canSelect();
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
  $("applyColor").hidden = tool !== "mix";
  $("clearPerson").hidden = tool === "mix";
  const id = state.target;
  const present = people.some((p) => p.id === id);
  $("who").textContent = present ? "인물 " + id + " 보정" : id + "번 찾는 중";
  if (tool === "beauty")
    document.querySelector("#panel .hint").textContent = "얼굴이나 썸네일을 눌러 사람을 바꿔 보세요.";
  if (tool === "body") $("wipeBody").textContent = "부위 모두 초기화";
  if (!visible) return;
  const wanted = people.map((person) => String(person.id));
  for (const list of [faces, portraits])
    for (const el of [...list.children]) if (!wanted.includes(el.dataset.person)) el.remove();
  for (const person of people) {
    const { x, y, rx, ry } = person.anchor;
    const active = person.id === id;
    const size = Math.max(0.056, Math.min(0.72, rx * (person.map.face ? 1.61 : 0.72)));
    const sel = '[data-person="' + person.id + '"]';
    let ring = faces.querySelector(sel),
      pic = portraits.querySelector(sel);
    if (!ring) {
      ring = document.createElement("button");
      pic = document.createElement("button");
      for (const el of [ring, pic]) {
        el.dataset.person = person.id;
        el.setAttribute("aria-label", "인물 " + person.id + " 선택");
        el.onclick = () => choosePerson(person.id);
        const badge = document.createElement("b");
        badge.textContent = person.id;
        el.append(badge);
      }
      const thumb = document.createElement("canvas");
      thumb.width = thumb.height = 96;
      pic.prepend(thumb);
      faces.append(ring);
      const later = [...portraits.children].find((el) => +el.dataset.person > person.id);
      portraits.insertBefore(pic, later || null);
    }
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
function strip() {
  $("strip").innerHTML =
    button("add", "plus", "사진 추가") +
    samples
      .map(
        (name, i) =>
          '<button data-sample="' +
          i +
          '" aria-label="' +
          sampleLabels[i] +
          ' 샘플" aria-pressed="' +
          (sample === i && !stream) +
          '"><img alt="" src="assets/' +
          name +
          '.webp"></button>',
      )
      .join("");
  $("add").onclick = openPhoto;
  for (const b of $all("[data-sample]")) b.onclick = () => chooseSample(+b.dataset.sample);
}
let lastPhoto, lastIndex;
function replaceSource(image, index) {
  $("withColor").checked = false;
  source = lastPhoto = image;
  sample = lastIndex = index;
  comparing = false;
  past = [];
  future = [];
  const selected = current();
  state = { ...initial(), look: state.look, strength: state.strength };
  if (selected.settings) restoreSettings(selected);
  update();
}
async function loadImage(url, index) {
  const id = ++loadId;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (id !== loadId) return;
    stopVideo(false);
    replaceSource(img, index);
  } catch {
    toast("사진을 열 수 없어요. JPG 또는 PNG를 선택해 주세요.");
  } finally {
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
  }
}
function chooseSample(i) {
  return loadImage("assets/" + samples[i] + ".webp", i);
}
function openPhoto() {
  $("photoFile").click();
}
$("photoFile").onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (!/^image\/(jpeg|jpg|png|webp|avif|gif|heic|heif|bmp)$/i.test(file.type))
    return toast("JPG, PNG 등 사진 파일을 선택해 주세요.");
  loadImage(URL.createObjectURL(file), -1);
};
$("album").onclick = () => {
  popup(
    "사진 열기",
    '<div class="picker"><button id="pickFile" class="wide pink">' +
      icon("plus") +
      "내 사진</button>" +
      samples
        .map(
          (name, i) =>
            '<button data-pick="' +
            i +
            '"><img alt="' +
            sampleLabels[i] +
            '" src="assets/' +
            name +
            '.webp">' +
            sampleLabels[i] +
            "</button>",
        )
        .join("") +
      "</div>",
  );
  $("pickFile").onclick = () => {
    $("dialog").close();
    openPhoto();
  };
  for (const el of $all("[data-pick]"))
    el.onclick = () => {
      $("dialog").close();
      chooseSample(+el.dataset.pick);
    };
};
const clip = clipRecorder(
  canvas,
  $("clip"),
  (blob, ext) => {
    saveUrl = URL.createObjectURL(blob);
    popup(
      "영상 저장",
      '<video class="result" playsinline muted controls src="' +
        saveUrl +
        '"></video><p>무음 · ' +
        ext.toUpperCase() +
        " · " +
        (blob.size / 1048576).toFixed(1) +
        ' MB</p><a id="clipFile" class="wide pink" href="' +
        saveUrl +
        '" download="Mira-' +
        Date.now() +
        "." +
        ext +
        '">' +
        icon("save") +
        " 영상 다운로드</a>",
    );
  },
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
        "#modes,.links,#capture,#strip,#history,#inspect,#reset,#ratio,#timer,#off,#import,#captureSet,#linkSet,#sendSet,#firstSet,#trash,#empty",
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
function stopVideo(restore = true) {
  clip.stop();
  streamID++;
  cancelTimer();
  if (stream) {
    stream.getTracks().forEach((t) => {
      t.stop();
    });
    stream = null;
    video.srcObject = null;
    source = lastPhoto;
    sample = lastIndex;
    if (restore && source) {
      if (beforeCamera) state = beforeCamera;
      beforeCamera = null;
      past = [];
      future = [];
      update();
    }
  }
}
async function camera() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    popup(
      "카메라 연결",
      '<p>실시간 카메라는 HTTPS 주소에서 열어 주세요. 여기서는 사진을 선택해 편집할 수 있어요.</p><a class="pink wide" href="https://ore-o.github.io/mira-camera/" target="_blank" rel="noopener">HTTPS 데모 열기</a><button id="choose" class="wide">사진 열기</button>',
    );
    $("choose").onclick = () => {
      $("dialog").close();
      openPhoto();
    };
    return;
  }
  if (stream) front = !front;
  else beforeCamera = JSON.parse(snapshot());
  stopVideo(false);
  const id = ++streamID;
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
    stream = result;
    video.srcObject = stream;
    await video.play();
    if (id !== streamID) return;
    source = video;
    state = { ...state, mirror: front, target: 1, others: {} };
    $("withColor").checked = false;
    // Pins were set for the previous photo. Keep the shape values and re-acquire on the camera.
    for (const s of Object.values(state.shapes)) delete s.pin;
    past = [];
    future = [];
    comparing = false;
    update();
    let last = 0;
    function loop(t) {
      if (id !== streamID || !stream) return;
      if (t - last >= 40) {
        last = t;
        render();
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  } catch {
    if (id === streamID) {
      stopVideo();
      update();
      toast("카메라 권한과 연결을 확인해 주세요. 사진 열기도 가능해요.");
    }
  }
}
$("live").onclick = camera;
$("off").onclick = () => stopVideo();
window.addEventListener("pagehide", () => stopVideo());
document.addEventListener("visibilitychange", () => {
  if (document.hidden && stream) stopVideo();
});
function cancelTimer() {
  clearInterval(countdown);
  countdown = null;
  $("count").textContent = "";
}
function snap() {
  if (!source) return;
  if (stream) snapVideoOnly();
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
$("mirror").onclick = () =>
  change(() => {
    state.mirror = !state.mirror;
    for (const owner of [state, ...Object.values(state.others)])
      for (const s of Object.values(owner.shapes)) if (s.pin) s.pin[0] = 1 - s.pin[0];
  });
const ratios = [0, 0.75, 1, 9 / 16, 4 / 3];
$("ratio").onclick = () =>
  change(() => {
    const sw = source.videoWidth || source.naturalWidth || source.width;
    const sh = source.videoHeight || source.naturalHeight || source.height;
    const crop = (ratio) => {
      const w = Math.min(sw, sh * (ratio || sw / sh));
      return [w, w / (ratio || sw / sh)];
    };
    const old = crop(state.ratio);
    state.ratio = ratios[(ratios.indexOf(state.ratio) + 1) % ratios.length];
    const next = crop(state.ratio);
    for (const owner of [state, ...Object.values(state.others)])
      for (const [key, s] of Object.entries(owner.shapes)) {
        if (!s.pin) continue;
        s.pin = s.pin.map((v, i) => ((v - 0.5) * old[i]) / next[i] + 0.5);
        if (s.pin.some((v) => v < 0 || v > 1)) delete owner.shapes[key];
      }
  });
$("compare").onclick = () => {
  comparing = !comparing;
  render();
};
$("full").onclick = () => {
  const zoom = body.classList.toggle("zoom");
  press($("full"), zoom);
  $("full").innerHTML = icon(zoom ? "close" : "full");
  fit();
};

function changeMode(next) {
  if (next === mode) return;
  cancelTimer();
  if (stream) snapVideoOnly();
  else streamID++;
  if (next === "lab") {
    lab = [...(current().values || blank)];
    labName = current().values ? current().name.slice(0, 25) + " Mix" : "My Look";
    if (current().table) toast("색상표는 역변환하지 않고 새 필터로 시작해요.");
  }
  mode = next;
  comparing = false;
  tool = "filters";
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
  beforeCamera = null;
  source = lastPhoto = still;
  sample = lastIndex = -1;
}
for (const b of $all("nav [data-mode]")) b.onclick = () => changeMode(b.dataset.mode);
for (const b of $all("nav [data-tool]"))
  b.onclick = () => {
    if (mode === "lab") mode = "edit";
    tool = b.dataset.tool;
    comparing = false;
    update();
  };
document.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT" || $("dialog").open) return;
  if (e.key === "Escape" && body.classList.contains("zoom")) $("full").click();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    $(e.shiftKey ? "redo" : "undo").click();
  }
});

function slider(label, key, value, min = -100, max = 100) {
  return (
    '<label class="range"><span>' +
    label +
    '</span><input aria-label="' +
    label +
    '" type="range" data-key="' +
    key +
    '" min="' +
    min +
    '" max="' +
    max +
    '" value="' +
    value +
    '"><output>' +
    value +
    "</output></label>"
  );
}
function fill(input) {
  input.style.setProperty("--fill", ((input.value - input.min) / (input.max - input.min)) * 100 + "%");
  input.nextElementSibling.value = input.value;
}
function bindRanges() {
  for (const el of $all('input[type="range"]')) {
    fill(el);
    el.oninput = () => {
      if (!before) before = snapshot();
      const key = el.dataset.key;
      if (/^a[0-5]$/.test(key)) (mode === "lab" ? lab : state.adjust)[+key.slice(1)] = +el.value;
      else if (key === "amount") state.effects[selectedFx] = +el.value;
      else if (regionChoice()) {
        state.shapes[part] ??= shapeDefault();
        const s = state.shapes[part];
        s[key] = +el.value;
        document.querySelector("[data-region=" + part + "]").classList.toggle("modified", !!nonzero(s));
      } else state[key] = +el.value;
      fill(el);
      comparing = false;
      render();
    };
    el.onchange = () => {
      record(before);
      before = undefined;
    };
  }
}
let dragging = false;
function place(e) {
  if (!dragging) return;
  const r = canvas.getBoundingClientRect();
  state.shapes[part] ??= shapeDefault();
  const s = state.shapes[part];
  s.pin = [
    Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
    Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
  ];
  render();
}
canvas.onpointerdown = (e) => {
  if (tool !== "body" || mode === "lab" || comparing) return;
  canvas.setPointerCapture(e.pointerId);
  dragging = true;
  before = snapshot();
  place(e);
};
canvas.onpointermove = place;
canvas.onlostpointercapture = () => {
  if (dragging) {
    dragging = false;
    record(before);
    before = undefined;
  }
};
const heading = (title, actions = "") =>
  '<div class="panelTop"><h2>' + title + "</h2>" + actions + "</div>";
const groups = ["추천", "셀피", "코스튬", "필름", "내 필터"];
function filters() {
  const list =
    category === "추천"
      ? builtins.slice(0, 9)
      : looks().filter((look) =>
          category === "♥" ? favorites.includes(look.id) : look.group === category,
        );
  $("panel").innerHTML =
    heading(
      "필터",
      button("previewType", "photo", "현재 사진으로 미리보기") +
        button("import", "upload", "필터 가져오기"),
    ) +
    '<div class="categories">' +
    button("favorites", "heart", "즐겨찾기") +
    groups
      .map(
        (g) =>
          '<button aria-pressed="' + (category === g) + '" data-category="' + g + '">' + g + "</button>",
      )
      .join("") +
    "</div>" +
    '<div class="looks">' +
    list
      .map((look) => {
        const selected = look.id === state.look;
        return (
          '<div class="tile"><button class="look" data-look="' +
          look.id +
          '" aria-pressed="' +
          selected +
          '">' +
          '<span class="cover">' +
          (showOwn || !look.cover
            ? '<canvas aria-hidden="true"></canvas>'
            : '<img alt="" src="assets/' + look.cover + '.webp">') +
          (selected ? "<i>" + icon("check") + "</i>" : "") +
          '</span><span class="caption">' +
          escapeText(look.name) +
          "</span></button></div>"
        );
      })
      .join("") +
    (!list.length
      ? '<button class="empty" id="empty">' +
        (category === "♥" ? "하트로 좋아하는 필터를 모아 보세요." : "＋ 필터 만들기") +
        "</button>"
      : "") +
    "</div>" +
    '<div class="strength"><div class="lookName"><strong>' +
    escapeText(current().name) +
    "</strong>" +
    button("favorite", "heart", "이 필터 즐겨찾기") +
    "</div>" +
    slider("강도", "strength", state.strength, 0) +
    "</div>";
  press($("favorites"), category === "♥");
  press($("favorite"), favorites.includes(state.look));
  press($("previewType"), showOwn);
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
  $("previewType").onclick = () => {
    showOwn = !showOwn;
    update();
  };
  $("import").onclick = () => $("lookFile").click();
  for (const b of $all("[data-category]"))
    b.onclick = () => {
      category = b.dataset.category;
      update();
    };
  if ($("empty"))
    $("empty").onclick = () => {
      if (category === "♥") {
        category = "추천";
        update();
      } else changeMode("lab");
    };
  for (const b of $all("[data-look]")) {
    const look = list.find((l) => l.id === b.dataset.look);
    b.onclick = () =>
      change(() => {
        state.look = look.id;
        if (!state.strength || look.group === "내 필터") state.strength = 100;
      });
    const cv = b.querySelector("canvas");
    if (cv && source) {
      cv.width = cv.height = 160;
      const w = source.videoWidth || source.naturalWidth || source.width,
        h = source.videoHeight || source.naturalHeight || source.height,
        m = Math.min(w, h);
      const ctx = cv.getContext("2d");
      ctx.drawImage(source, (w - m) / 2, (h - m) / 2, m, m, 0, 0, 160, 160);
      const pic = ctx.getImageData(0, 0, 160, 160);
      recolor(pic.data, look, 100);
      ctx.putImageData(pic, 0, 0);
    }
  }
}
function controls() {
  const hints = {
    beauty: "블러셔와 눈밑 펄은 얼굴을 따라가요.",
    stars: "효과를 겹쳐 보세요. 선택한 효과를 다시 누르면 꺼져요.",
    adjust: "필터 위에 적용하는 색 조정이에요.",
  };
  const title = { beauty: "뷰티", body: "체형", stars: "효과", adjust: "조정" }[tool];
  let html =
    heading(title, button("clearTool", "reset", "이 도구 초기화")) +
    '<p class="hint">' +
    hints[tool] +
    '</p><div class="controls">';
  if (tool === "adjust")
    html += labels.map((name, i) => slider(name, "a" + i, state.adjust[i], i === 5 ? 0 : -100)).join("");
  if (tool === "beauty")
    html +=
      Object.entries(beautyFields)
        .map(([key, title]) => slider(title, key, state[key], 0))
        .join("") + '<div id="faceStatus" role="status"></div>';
  if (tool === "stars") {
    if (!Object.hasOwn(state.effects, selectedFx)) selectedFx = Object.keys(state.effects).at(-1) || "none";
    html +=
      '<div class="fx">' +
      [
        ["none", "none", "없음"],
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
            title +
            "</button>",
        )
        .join("") +
      "</div>" +
      (selectedFx === "none"
        ? ""
        : slider(effectLabels[selectedFx], "amount", state.effects[selectedFx], 0));
  }
  $("panel").innerHTML =
    html +
    '</div><div class="toSet"><button class="wide" id="captureSet">' +
    icon("layers") +
    " 전체 프리셋 저장</button></div>";
  $("captureSet").onclick = () => openStudio();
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
          state.effects[fx] ??= 65;
        }
      });
  $("clearTool").onclick = () =>
    change(() => {
      const fields = {
        beauty: Object.keys(beautyFields),
        adjust: ["adjust"],
        stars: ["effects"],
      };
      for (const k of fields[tool]) state[k] = initial()[k];
    });
}
function addCustom(look) {
  const isCube = !!look.table;
  const id = isCube ? "cube" + Date.now() : "saved" + custom.filter((l) => !l.table).length;
  custom.unshift({ ...look, id, group: "내 필터" });
  const saved = custom
    .filter((l) => !l.table)
    .reverse()
    .map((l) => recipe(l.name, l.values));
  const stored = !isCube && write("looks", saved);
  category = "내 필터";
  if (mode === "lab") mode = "edit";
  tool = "filters";
  change(() => {
    state.look = id;
    state.strength = 100;
  });
  toast(
    isCube
      ? "색상표를 적용했어요. 이 탭에서만 유지돼요."
      : stored
        ? "내 필터에 저장했어요."
        : "이 탭에서만 저장됩니다.",
  );
}
function download(file, name) {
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
    '<div class="controls"><input id="lookName" aria-label="필터 이름" maxlength="32" placeholder="필터 이름" value="' +
    escapeText(labName) +
    '">' +
    labels.map((name, i) => slider(name, "a" + i, lab[i], i === 5 ? 0 : -100)).join("") +
    '<button id="allFromLab" class="wide">보정과 함께 프리셋 만들기</button></div>' +
    '<div class="labBottom"><button id="json">JSON ↓</button><button id="cube">CUBE ↓</button><button id="apply" class="pink">저장 후 적용</button></div>';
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
$("lookFile").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    if (!/\.(cube|json)$/i.test(file.name)) throw Error("미라 JSON 또는 3D CUBE를 선택해 주세요.");
    if (file.size > 12 * 1024 * 1024) throw Error("12 MB 이하의 파일을 선택해 주세요.");
    const text = await file.text();
    const look = /\.cube$/i.test(file.name) ? parseCube(text) : openLook(text);
    if (look.version === 2) openStudio(look);
    else addCustom(look);
  } catch (err) {
    toast(err.message);
  }
};
function regionChoice() {
  return mode !== "lab" && tool === "body" ? part : null;
}
function currentRegion() {
  return state.shapes[part] || shapeDefault();
}
function refreshRegions() {
  const overlay = $("regions");
  if (!regionChoice() || comparing) {
    overlay.replaceChildren();
    return;
  }
  const s = currentRegion();
  const boxes = regionsFor(part, s, tracker.map);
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
  const label = s.pin
    ? "직접 지정"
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
  status.textContent = label;
  status.classList.toggle("locked", !!boxes.length);
  $("placeNote").textContent = s.pin
    ? "눌러서 이동 · 자동으로 돌아가려면 재탐색"
    : !boxes.length
      ? "보정할 위치를 사진에서 눌러 주세요."
      : "사진을 누르면 위치를 직접 정할 수 있어요.";
  $("rescan").title = s.pin ? "자동 위치로 돌아가기" : "위치 다시 찾기";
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
        label +
        "</button>",
    )
    .join("");
  $("panel").innerHTML =
    heading(
      "부위 보정",
      '<span id="tracking" role="status"></span>' +
        button("rescan", "target", "자동 위치 찾기") +
        button("clearTool", "reset", "선택한 부위 초기화"),
    ) +
    '<div class="partTabs">' +
    chips +
    '</div><div class="controls partControls">' +
    slider("폭", "width", s.width) +
    slider("길이", "height", s.height) +
    slider("범위", "radius", s.radius, 35, 200) +
    '<div class="shapeInfo"><span id="placeNote"></span><button id="wipeBody">전체 초기화</button></div></div>' +
    '<div class="toSet"><button class="wide" id="captureSet">' +
    icon("layers") +
    " 전체 프리셋 저장</button></div>";
  for (const el of $all("[data-region]"))
    el.onclick = () => {
      part = el.dataset.region;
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
const archive = new Map();
const presets = [];
let seq = 0;
for (const item of read("presets")) {
  try {
    const entry = { ...parsePreset(item), item, id: "user" + seq++ };
    presets.push(entry);
    archive.set(entry.id, entry);
  } catch {}
}
function restoreSettings(entry) {
  const s = settingsFor(entry);
  state = { ...state, ...s, look: entry.id, pack: entry.id };
}
function applySet(entry) {
  if (mode === "lab") mode = "edit";
  tool = "mix";
  change(() => {
    if (!tracker.group || $("withColor").checked) restoreSettings(entry);
    else Object.assign(state, personal(settingsFor(entry)), { pack: entry.id });
  });
}
function storeSet(item) {
  const entry = { ...parsePreset(item), item, id: "user" + seq++ };
  presets.unshift(entry);
  archive.set(entry.id, entry);
  const ok = write(
    "presets",
    presets.map((p) => p.item),
  );

  $("dialog").close();
  inLibrary = true;
  applySet(entry);
  toast(ok ? "내 프리셋에 저장했어요." : "브라우저 저장 공간이 부족해요. 파일로 내려받아 주세요.");
}
function summary(settings) {
  const tags = ["색감"];
  if (Object.keys(beautyFields).some((k) => (settings.beauty || settings)[k])) tags.push("뷰티");
  const labels = Object.keys(settings.shapes)
    .filter((k) => nonzero(settings.shapes[k]))
    .map((k) => parts[k]);
  tags.push(...labels);
  for (const [fx, amount] of Object.entries(settings.effects)) if (amount) tags.push(effectLabels[fx]);
  return tags;
}
function mixPanel() {
  const activeId = tracker.group ? state.pack : state.look;
  const entries = inLibrary ? presets : starterPresets;
  const card = (entry) =>
    '<button class="mixCard" aria-pressed="' +
    (entry.id === activeId) +
    '" data-preset="' +
    entry.id +
    '">' +
    '<div class="mixCover">' +
    (entry.cover
      ? '<img src="assets/' + entry.cover + '.webp" alt="">'
      : '<canvas aria-hidden="true"></canvas>') +
    (entry.id === activeId ? "<i>" + icon("check") + "</i>" : "") +
    "</div><span>" +
    escapeText(entry.name) +
    "</span><small>" +
    summary(entry.settings).join(" · ") +
    "</small></button>";
  $("panel").innerHTML =
    heading(
      "프리셋",
      button("import", "upload", "프리셋 가져오기") + button("sendSet", "share", "현재 보정 공유"),
    ) +
    '<div class="setTabs"><button id="packs" aria-pressed="' +
    !inLibrary +
    '">추천</button><button id="library" aria-pressed="' +
    inLibrary +
    '">내 프리셋 ' +
    presets.length +
    "</button>" +
    (presets.some((p) => p.id === activeId) ? button("trash", "trash", "이 프리셋 삭제") : "") +
    "</div>" +
    '<div class="mixCards">' +
    (entries.map(card).join("") ||
      '<button class="empty" id="firstSet">지금 보정을 첫 프리셋으로 저장해 보세요.</button>') +
    "</div>" +
    '<div class="setActions"><button class="wide pink" id="captureSet">' +
    icon("plus") +
    ' 지금 보정 저장</button><button class="wide" id="linkSet">' +
    icon("share") +
    " 공유</button></div>";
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
  if ($("trash"))
    $("trash").onclick = () => {
      popup(
        "이 프리셋을 삭제할까요?",
        "<p>" +
          escapeText(current().name) +
          ' · 지금 편집 중인 사진은 유지됩니다.</p><button id="confirmDelete" class="wide pink">삭제</button>',
      );
      $("confirmDelete").onclick = () => {
        const idx = presets.findIndex((p) => p.id === activeId);
        if (idx !== -1) presets.splice(idx, 1);
        const ok = write(
          "presets",
          presets.map((p) => p.item),
        );
        $("dialog").close();
        update();
        if (!ok) toast("브라우저에 삭제를 반영할 수 없어요.");
      };
    };
  for (const b of $all("[data-preset]")) {
    const entry = entries.find((e) => e.id === b.dataset.preset);
    b.onclick = () => applySet(entry);
    const cv = b.querySelector("canvas");
    if (cv && source)
      draw(cv, source, { ...entry.settings, ratio: 1, mirror: state.mirror }, entry, false, 180);
  }
}
function openStudio(incoming = null) {
  const fromLab = mode === "lab";
  const defaultName =
    incoming?.name ??
    (fromLab
      ? labName.trim() || "My Look"
      : current().settings
        ? current().name
        : current().name.slice(0, 26) + " Mix");
  const draft = (include = true) =>
    makePreset(
      $("setName").value,
      fromLab ? { ...state, strength: 100 } : state,
      fromLab ? { values: lab } : current(),
      include,
    );
  popup(
    incoming ? "받은 프리셋" : "전체 프리셋",
    '<div id="presetEditor"><div class="miniLook"><canvas id="smallShot"></canvas><div><label for="setName">프리셋 이름</label><input id="setName" placeholder="이름 입력" maxlength="32" value="' +
      escapeText(defaultName) +
      '"><div id="tagline"></div></div></div>' +
      '<label class="keep"><input type="checkbox" id="withShape" checked> 얼굴·체형 보정 포함</label>' +
      '<p id="shareNotice"></p><div role="status" id="setAlert"></div>' +
      '<button class="pink wide" id="keepSet">' +
      (incoming ? "내 프리셋에 저장 후 적용" : "내 프리셋에 저장") +
      "</button>" +
      '<div class="sharing"><button id="copySet">' +
      icon("link") +
      '링크 복사</button><button id="exportSet">' +
      icon("save") +
      '파일</button><button id="shareSet">' +
      icon("share") +
      "공유</button></div></div>",
  );
  const build = () => {
    if (!incoming) return draft($("withShape").checked);
    const item = { ...incoming, name: safeName($("setName").value) };
    if (!$("withShape").checked) item.shapes = {};
    return item;
  };
  const error = (message) => {
    $("setAlert").textContent = message;
  };
  const show = () => {
    const localOnly = tracker.group && incoming && !$("withColor").checked;
    const item = build(),
      preview = parsePreset(item);
    const pinned = Object.values(item.shapes).some((s) => s.pin);
    $("tagline").textContent = summary(item).join(" · ");
    $("shareNotice").textContent =
      (tracker.group
        ? incoming
          ? localOnly
            ? "선택한 인물의 뷰티와 부위 보정만 바꿔요. "
            : "선택한 인물과 사진 전체의 색·효과에 적용해요. "
          : "인물 " + state.target + "의 보정과 사진 전체 색·효과만 담아요. "
        : "") +
      "사진과 자동 추적 좌표는 공유되지 않아요." +
      (pinned ? " 직접 지정한 위치는 포함돼요." : "") +
      (item.color.rgb ? " CUBE가 포함되어 파일로만 공유할 수 있어요." : "");
    $("copySet").disabled = !!item.color.rgb;
    draw(
      $("smallShot"),
      source,
      localOnly ? state : { ...preview.settings, ratio: state.ratio, mirror: state.mirror },
      localOnly ? current() : preview,
      false,
      300,
      tracker.map,
      groupLayers(preview.settings),
    );
  };
  const link = (item) =>
    linkFor(item, location.protocol === "https:" ? location.href : "https://ore-o.github.io/mira-camera/");
  const file = (item) =>
    new File(
      [JSON.stringify(item, null, 2)],
      "Mira-" + item.name.replace(/[^가-힣a-z0-9 _-]/gi, "") + ".json",
      { type: "application/json" },
    );
  async function copy(url) {
    if (navigator.clipboard?.writeText)
      try {
        await navigator.clipboard.writeText(url);
        error("프리셋 링크를 복사했어요.");
        return;
      } catch {}
    error("링크를 길게 눌러 복사하세요.");
    let text = $("shareText");
    if (!text) {
      text = document.createElement("input");
      text.id = "shareText";
      text.readOnly = true;
      $("setAlert").after(text);
    }
    text.value = url;
    text.focus();
    text.select();
  }
  async function action(id) {
    const item = build();
    if (id === "keepSet") return storeSet(item);
    if (id === "exportSet") {
      const f = file(item);
      download(f, f.name);
      return;
    }
    const url = link(item);
    if (id === "copySet") return copy(url);
    if (navigator.share) {
      const data = url ? { title: item.name + " · Mira", url } : { files: [file(item)] };
      if (!navigator.canShare || navigator.canShare(data)) {
        try {
          await navigator.share(data);
          return;
        } catch (e) {
          if (e.name === "AbortError") return;
        }
      }
    }
    if (url) return copy(url);
    const f = file(item);
    download(f, f.name);
    error("파일을 저장한 뒤 전송해 주세요.");
  }
  for (const id of ["keepSet", "copySet", "exportSet", "shareSet"])
    $(id).onclick = () => action(id).catch((e) => error(e.message));
  $("withShape").onchange = () => {
    try {
      show();
    } catch (e) {
      error(e.message);
    }
  };
  try {
    show();
  } catch (e) {
    error(e.message);
  }
}
function receiveLink() {
  if (!location.hash.startsWith("#look=") || !source) return;
  try {
    const item = readLink(location.hash);
    history.replaceState(null, "", location.pathname + location.search);
    openStudio(item);
  } catch {
    toast("유효한 미라 프리셋 링크인지 확인해 주세요.");
  }
}
window.addEventListener("hashchange", receiveLink);

function update() {
  const cards = document.querySelector(".mixCards");
  const sx = cards?.scrollLeft || 0,
    sy = cards?.scrollTop || 0;
  const rail = document.querySelector(".looks"),
    scroll = rail?.scrollLeft || 0,
    top = rail?.scrollTop || 0;
  body.dataset.mode = mode;
  body.dataset.tool = tool;
  for (const el of $all("nav [data-mode]")) press(el, el.dataset.mode === mode);
  for (const el of $all("nav [data-tool]")) press(el, mode !== "lab" && el.dataset.tool === tool);
  $("ratio").textContent = ["원본", "3:4", "1:1", "9:16", "4:3"][ratios.indexOf(state.ratio)];
  press($("mirror"), state.mirror);
  $("liveTools").hidden = !stream;
  $("live").innerHTML = icon(stream ? "flip" : "camera");
  $("live").title = stream ? "카메라 전환" : "카메라 켜기";
  $("live").setAttribute("aria-label", $("live").title);
  if (mode === "lab") labView();
  else if (tool === "mix") mixPanel();
  else if (tool === "body") regionPanel();
  else if (tool === "filters") filters();
  else controls();
  if (rail && document.querySelector(".looks")) {
    const next = document.querySelector(".looks");
    next.scrollLeft = scroll;
    next.scrollTop = top;
  }
  if (cards && document.querySelector(".mixCards")) {
    const next = document.querySelector(".mixCards");
    next.scrollLeft = sx;
    next.scrollTop = sy;
  }
  strip();
  bindRanges();
  syncHistory();
  render();
}
$("save").onclick = () => {
  if (!source) return;
  tracker.update(source, state, regionChoice(), !!stream, canSelect());
  if (
    tracker.pending &&
    [state, ...Object.values(state.others)].some(
      (s) => s.blush || s.glitter || s.glow || s.soft || Object.values(s.shapes).some(nonzero),
    )
  )
    return toast("보정 위치를 찾은 다음 저장해 주세요.");
  if (stream) snap();
  const result = document.createElement("canvas");
  draw(
    result,
    source,
    mode === "lab" ? labState() : state,
    active(),
    false,
    2560,
    tracker.map,
    groupLayers(),
  );
  result.toBlob(
    (blob) => {
      if (!blob) return toast("사본을 만들 수 없어요.");
      saveUrl = URL.createObjectURL(blob);
      popup(
        "사진 저장",
        '<img alt="편집 결과" class="result" src="' +
          saveUrl +
          '"><p>JPG · ' +
          result.width +
          " × " +
          result.height +
          '<br>휴대폰에서는 사진을 길게 눌러 저장할 수도 있어요.</p><a id="download" class="wide pink" href="' +
          saveUrl +
          '" download="Mira-' +
          Date.now() +
          '.jpg">' +
          icon("save") +
          " 사본 다운로드</a>",
      );
    },
    "image/jpeg",
    0.95,
  );
};
const demo = new URLSearchParams(location.search).get("try");
chooseSample(demo === "duo" ? 5 : demo === "body" ? 3 : 0).then(() => {
  if (demo === "duo") {
    mode = "edit";
    tool = "beauty";
    Object.assign(state, { glow: 24, soft: 18, blush: 48, glitter: 86, strength: 36 });
    update();
  }
  if (demo === "face" || demo === "body") {
    const isFace = demo === "face";
    part = isFace ? "eyes" : "thighs";
    tool = isFace ? "beauty" : "body";
    mode = isFace ? "camera" : "edit";
    restoreSettings(starterPresets[isFace ? 0 : 4]);
    update();
  }
  receiveLink();
});
