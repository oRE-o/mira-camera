import { builtins, blank, recipe, parseLook, parseCube, toCube, recolor } from "./color.js";
import { draw } from "./renderer.js";
import { icon } from "./icons.js";

const $ = (id) => document.getElementById(id);
const { body } = document,
  canvas = $("preview"),
  frame = $("frame"),
  video = $("video");
const samples = ["rose", "meadow", "nocturne", "royal", "lilac"];
const sampleLabels = ["로즈", "데이지", "야경", "전신", "라일락"];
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
    soft: 0,
    glow: 0,
    mirror: false,
    ratio: 0,
    width: 0,
    height: 0,
    radius: 28,
    x: 0.5,
    y: 0.5,
    fx: "none",
    amount: 80,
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
const current = () => looks().find((l) => l.id === state.look) || builtins[0];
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
  if (!from.length || mode === "lab") return;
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
    state = { ...initial(), strength: 0 };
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
    draw(canvas, source, mode === "lab" ? labState() : state, active(), comparing, stream ? 720 : 1220);
    fit();
    const el = $("ellipse");
    el.style.cssText =
      "left:" + state.x * 100 + "%;top:" + state.y * 100 + "%;width:" + state.radius * 2 + "%";
    body.classList.toggle("comparing", comparing);
    press($("compare"), comparing);
    $("original").hidden = !comparing;
    $("grid").classList.toggle("on", grid && !comparing);
  });
}
function labState() {
  return { ...initial(), ratio: state.ratio, mirror: state.mirror, strength: 100 };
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
  source = lastPhoto = image;
  sample = lastIndex = index;
  comparing = false;
  past = [];
  future = [];
  const start = initial();
  state = {
    ...start,
    look: state.look,
    strength: state.strength,
    ...(index === 3 ? { y: 0.345, x: 0.515, radius: 23 } : {}),
  };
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
function stopVideo(restore = true) {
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
    if (restore && source) replaceSource(source, sample);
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
  stopVideo();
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
    state = { ...initial(), mirror: front, look: state.look, strength: state.strength };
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
$("mirror").onclick = () => change(() => (state.mirror = !state.mirror));
const ratios = [0, 0.75, 1, 9 / 16, 4 / 3];
$("ratio").onclick = () =>
  change(() => (state.ratio = ratios[(ratios.indexOf(state.ratio) + 1) % ratios.length]));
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
      else state[key] = +el.value;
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
  state.x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  state.y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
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
    beauty: "화면 전체를 부드럽게 하고 중간 밝기를 살려요.",
    body: "사진을 눌러 중심을 옮기세요. 원 안의 배경도 함께 변해요.",
    stars: "빛과 장식을 사진 위에 더해요.",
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
    html += slider("부드러움", "soft", state.soft, 0) + slider("광채", "glow", state.glow, 0);
  if (tool === "body")
    html +=
      slider("폭", "width", state.width) +
      slider("길이", "height", state.height) +
      slider("범위", "radius", state.radius, 7, 65);
  if (tool === "stars") {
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
            (state.fx === fx) +
            '">' +
            icon(ic) +
            title +
            "</button>",
        )
        .join("") +
      "</div>" +
      slider("강도", "amount", state.amount, 0);
  }
  $("panel").innerHTML = html + "</div>";
  for (const b of $all("[data-fx]")) b.onclick = () => change(() => (state.fx = b.dataset.fx));
  $("clearTool").onclick = () =>
    change(() => {
      const fields = {
        beauty: ["soft", "glow"],
        body: ["width", "height", "radius", "x", "y"],
        adjust: ["adjust"],
        stars: ["fx", "amount"],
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
  mode = "edit";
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
    '<p class="hint">색 설정만 저장해요. 사진과 체형 보정은 포함되지 않아요.</p></div>' +
    '<div class="labBottom"><button id="json">JSON ↓</button><button id="cube">CUBE ↓</button><button id="apply" class="pink">저장 후 적용</button></div>';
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
    const look = /\.cube$/i.test(file.name) ? parseCube(text) : parseLook(text);
    if (stream) snapVideoOnly();
    addCustom(look);
  } catch (err) {
    toast(err.message);
  }
};
function update() {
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
  else if (tool === "filters") filters();
  else controls();
  if (rail && document.querySelector(".looks")) {
    const next = document.querySelector(".looks");
    next.scrollLeft = scroll;
    next.scrollTop = top;
  }
  strip();
  bindRanges();
  syncHistory();
  render();
}
$("save").onclick = () => {
  if (!source) return;
  if (stream) snap();
  const result = document.createElement("canvas");
  draw(result, source, mode === "lab" ? labState() : state, active(), false, 2560);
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
chooseSample(0);
