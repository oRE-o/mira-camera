import { createThumbnails } from "./thumbnails.js?v=900";
import { icon } from "./icons.js?v=900";
import { t, lang, languages, setLanguage } from "./locale.js?v=900";
const $ = (id) => document.getElementById(id);
const root = $("libraryApp");
const titles = { home: "홈", gallery: "갤러리", packs: "프리셋", mine: "내 작업", camera: "카메라" };
const pages = [
  ["home", "home"],
  ["gallery", "gallery"],
  ["packs", "layers"],
  ["mine", "user"],
];
const shortcuts = [
  ["face", "face", "얼굴 보정"],
  ["body", "waist", "체형 보정"],
  ["beauty", "beauty", "뷰티"],
  ["duo", "group", "단체 사진"],
  ["lab", "lab", "필터 랩"],
];
// An aperture drawn with overlapping curved blades. The plus remains an
// ordinary button with the same accessible name at every screen size.
function aperture() {
  const hues = ["#ff9975", "#ffb56d", "#ff927a", "#ff647d", "#ff4e86", "#ed4c9f", "#d570c5", "#ef86ba", "#ff8198", "#ff8976"];
  const blades = hues.map((hue, i) =>
    '<path fill="' + hue + '" d="M0 -96A96 96 0 0 1 56.43 -77.67Q15 -64 -4 -38Q-18 -37 -27 -27Q-14 -71 0 -96Z" transform="rotate(' + i * 36 + ')"/>',
  ).join("");
  return '<span class="iris" aria-hidden="true"><svg viewBox="-112 -112 224 224">' +
    '<defs><radialGradient id="depth"><stop offset=".36" stop-color="#38142b" stop-opacity=".28"/><stop offset=".7" stop-color="#fff" stop-opacity="0"/><stop offset=".98" stop-color="#ffd2ad" stop-opacity=".3"/></radialGradient>' +
    '<linearGradient id="rim"><stop stop-color="#fff" stop-opacity=".01"/><stop offset=".45" stop-color="#fff" stop-opacity=".74"/><stop offset="1" stop-color="#fff" stop-opacity=".08"/></linearGradient></defs>' +
    '<circle r="96" fill="#ff7688"/><g class="blades">' + blades +
    '<circle r="96" fill="url(#depth)"/><circle r="95.5" stroke="url(#rim)" fill="none"/></g>' +
    '<circle class="irisTicks" r="106" fill="none" stroke-width="4.5" stroke-dasharray=".74 6.197"/>' +
    '<circle class="pupil" r="39"/><path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="3" d="M0 -14V14M-14 0H14"/></svg></span>';
}
const go = (action, label, symbol, css = "") =>
  '<button class="' +
  css +
  '" data-go="' +
  action +
  '" aria-label="' +
  t(label) +
  '">' +
  icon(symbol) +
  "</button>";
const title = (label, to) =>
  '<div class="libTitle"><h2>' +
  t(label) +
  '</h2><button data-go="' +
  to +
  '">' +
  t("모두 보기") +
  icon("next") +
  "</button></div>";
const safe = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function createLibrary(api) {
  let page = "home",
    settings = {},
    canResume = false;
  const photos = [];
  const thumbs = createThumbnails();
  const objectUrls = new Set();
  const themes = { system: "시스템 설정", light: "라이트 모드", dark: "다크 모드" };
  const media = matchMedia("(prefers-color-scheme: dark)");
  let theme = "system";
  try {
    const choice = new URLSearchParams(location.search).get("theme") || localStorage.getItem("mira.theme");
    if (Object.hasOwn(themes, choice)) theme = choice;
  } catch {}
  function syncTheme() {
    const dark = theme === "dark" || (theme === "system" && media.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content =
      page === "studio" ? "#101013" : dark ? "#101013" : "#faf9f7";
    const quick = root.querySelector('[data-go="theme"]');
    if (quick) quick.innerHTML = icon(dark ? "sun" : "moon");
  }
  media.addEventListener?.("change", syncTheme);
  function pickTheme(choice) {
    theme = choice;
    try {
      localStorage.setItem("mira.theme", theme);
    } catch {}
    const url = new URL(location.href);
    if (url.searchParams.has("theme")) {
      url.searchParams.set("theme", theme);
      history.replaceState(history.state, "", url);
    }
    syncTheme();
  }
  let selection = 0;
  function clear() {
    selection++;
    for (const url of objectUrls) URL.revokeObjectURL(url);
    objectUrls.clear();
    thumbs.clear();
    canResume = false;
    photos.length = 0;
    api.clearEdits();
  }
  function addPhoto(src) {
    photos.unshift(src);
    objectUrls.add(src);
  }
  function keep(blob) {
    if (blob) addPhoto(URL.createObjectURL(blob));
  }
  function photoGrid(items) {
    return items.map((src, i) => {
      const edited = api.edited(src);
      const label = t(edited ? "편집 기록이 있는 사진" : "내 사진") + " " + (i + 1);
      return '<button class="libPhoto" data-local="' + i + '" aria-label="' + label + '">' +
        '<canvas aria-hidden="true" width="1" height="1"></canvas>' +
        (edited ? '<i class="draftMark">' + icon("edit") + "</i>" : "") + "</button>";
    }).join("");
  }
  function nav() {
    return (
      '<nav id="dock" aria-label="Mira">' +
      pages
        .map(
          ([name, symbol]) =>
            '<button data-go="' +
            name +
            '" aria-label="' +
            t(titles[name]) +
            '" aria-pressed="' +
            (name === page) +
            '"><i>' +
            icon(symbol) +
            "</i><span>" +
            t(titles[name]) +
            "</span></button>",
        )
        .join("") +
      "</nav>"
    );
  }
  function top() {
    const right =
      go("theme", "화면 테마", document.documentElement.dataset.theme === "dark" ? "sun" : "moon") +
      go("lang", "언어", "globe") +
      go("settings", "설정", "settings");
    return (
      '<div class="libTop">' +
      (page === "home"
        ? '<h1 class="signature"><i></i>Mira</h1>'
        : go("back", "뒤로", "back") + "<h1>" + t(titles[page]) + "</h1>") +
      "<div>" +
      right +
      "</div></div>"
    );
  }
  function home() {
    const recent = photos.slice(0, 8);
    const quick = shortcuts.map(([key, symbol, label]) =>
      '<button data-fast="' + key + '"><i>' + icon(symbol) + '</i><span>' + t(label) + "</span></button>",
    ).join("");
    const resume = canResume && api.hasImage();
    return '<div class="homeGrid' + (recent.length || resume ? ' started' : '') + '">' +
      '<section class="launchPads">' +
      '<button class="openPhoto" data-go="import" aria-label="' + t("사진 편집") + '">' + aperture() +
      '<strong>' + t("사진 편집") + '</strong></button>' +
      '<button class="openCamera" data-go="camera">' + icon("camera") + t("카메라") + '</button>' +
      '<div class="dropHint">' + t("사진을 끌어오거나 붙여넣기") + '</div></section>' +
      '<div class="quickOpen"><div class="shortcuts">' + quick + '</div>' +
      (resume || recent.length ? title("최근 사진", "gallery") +
        '<div class="recentRow">' +
        (resume ? '<button data-go="resume" class="resume"><canvas></canvas><span>' + icon("edit") +
          t("이어서 편집") + '</span></button>' : '') + photoGrid(recent) + "</div>" : "") +
      '</div></div>';
  }
  const presetById = (id) => id && api.presets().find((e) => e.id === id);
  const hasPins = (entry) => Object.values(entry.settings.shapes).some((shape) => shape.pin);
  function setIntent(next) {
    settings = next;
    history.replaceState({ ...history.state, settings }, "");
  }
  function presetNote(entry) {
    if (hasPins(entry)) return t("보정 위치까지 다음 사진에 적용");
    return settings.newOnly ? t("새 사진에만 적용") : t("다음 사진에 적용");
  }
  function galleryIntent() {
    const entry = presetById(settings.preset);
    if (entry) {
      const name = entry.id.startsWith("pack") ? t(entry.name) : safe(entry.name);
      return (
        '<button class="intent nextPreset" data-go="togglePreset" role="switch" aria-checked="' +
        !!settings.apply +
        '">' +
        icon(hasPins(entry) ? "pin" : "stars") +
        "<span><b>" +
        name +
        "</b><small>" +
        presetNote(entry) +
        '</small></span><i aria-hidden="true"></i></button>'
      );
    }
    if (!settings.tool) return "";
    const label = { eyes: "눈", mesh: "허리", mask: "마스크", adjust: "조정", mix: "프리셋", filters: "필터" }[settings.tool]
      || shortcuts.find((s) => s[0] === settings.tool)?.[2] || "사진 선택";
    return '<div class="intent">' + icon("stars") + t(label) + go("clearIntent", "닫기", "close") + "</div>";
  }
  function gallery() {
    const intent = galleryIntent();
    const empty = !photos.length;
    return '<section class="photoPage galleryPage' + (empty ? ' emptyGallery' : '') + '">' +
      intent + '<div class="galleryActions">' +
      '<button id="pickFile" data-go="import">' + icon("plus") + t("기기에서 가져오기") + '</button>' +
      '<button data-go="camera">' + icon("camera") + t("카메라") + '</button></div>' +
      (empty ? '<button class="emptyArt" data-go="import" aria-label="' + t("사진 열기") +
        '"><i>' + icon("gallery") + '</i></button>' :
        '<div class="libTitle"><h2>' + t("내 사진") + ' <small>' + photos.length + '</small></h2>' +
        go("clear", "사진 비우기", "trash") + '</div><div class="photoGrid">' + photoGrid(photos) + '</div>') +
      '<p class="libNote">' + (empty ? t("선택한 사진만 여기에 표시돼요.") :
        t("새로고침하거나 탭을 닫으면 가져온 사진이 사라져요.")) + '</p></section>';
  }
  function collections() {
    const mine = page === "mine";
    const cards = api.presets().filter((entry) => entry.id.startsWith("pack") !== mine);
    const row = cards.map((entry, i) => {
      const name = mine ? safe(entry.name) : t(entry.name);
      return '<article class="presetTile"><button data-feature="' + entry.id +
        '" aria-label="' + name + ' · ' + t("내 사진에 적용") + '">' +
        '<canvas data-paint="' + i + '" aria-hidden="true"></canvas>' +
        '<span><b>' + name + '</b>' + icon("plus") + '</span></button></article>';
    }).join("");
    return '<section class="photoPage">' +
      (mine ? '<div class="galleryActions"><button data-go="newPack">' + icon("plus") +
        t("프리셋 만들기") + '</button><button data-fast="lab">' + icon("lab") + t("필터 랩") +
        '</button></div><div class="libTitle"><h2>' + t("내 프리셋") + '</h2></div>' : "") +
      (cards.length ? '<div class="presetGrid">' + row + '</div>' :
        '<p class="libNote">' + t("아직 저장한 프리셋이 없어요.") + '</p>') +
      (mine ? title("내 사진", "gallery") + (photos.length ?
        '<div class="photoGrid">' + photoGrid(photos) + '</div>' :
        '<button class="nothing" data-go="import">' + icon("gallery") + t("사진 추가") + '</button>') : "") +
      '</section>';
  }
  function drawPage() {
    thumbs.detach();
    const isEditor = page === "studio";
    $("studio").hidden = !isEditor;
    root.hidden = isEditor;
    document.body.dataset.page = page;
    syncTheme();
    if (isEditor) {
      root.replaceChildren();
      canResume = true;
      api.update();
      return;
    }
    root.innerHTML =
      top() +
      '<div class="libContent">' +
      (page === "home" ? home() : page === "gallery" ? gallery() : collections()) +
      "</div>" +
      nav();
    for (const cv of root.querySelectorAll("[data-local] canvas"))
      thumbs.attach(cv, photos[Number(cv.parentElement.dataset.local)]);
    if (page === "home") {
      const cv = root.querySelector(".resume canvas");
      if (cv) {
        const preview = $("preview");
        const scale = Math.min(1, 256 / Math.max(preview.width,preview.height));
        cv.width = Math.max(1, Math.round(scale * preview.width));
        cv.height = Math.max(1, Math.round(scale * preview.height));
        cv.getContext("2d").drawImage(preview, 0, 0, cv.width, cv.height);
      }
    }
    if (page === "mine" || page === "packs") {
      const cards = api.presets().filter((entry) => entry.id.startsWith("pack") !== (page === "mine"));
      for (const cv of root.querySelectorAll("[data-paint]")) api.preview(cv, cards[+cv.dataset.paint]);
    }
  }
  let depth = 0;
  function visit(next, opts = {}, push = true) {
    selection++;
    if (page !== next) $("message").classList.remove("show");
    if (page === "studio" && next !== "studio") api.pause();
    page = next;
    settings = opts;
    if (push) {
      const url = new URL(location.href);
      url.searchParams.delete("try");
      if (["gallery", "packs", "mine"].includes(page)) url.searchParams.set("page", page);
      else url.searchParams.delete("page");
      url.hash = "";
      history.pushState({ page, settings, depth: ++depth }, "", url);
    }
    drawPage();
  }
  function back() {
    if (document.body.classList.contains("zoom")) {
      $("full").click();
      return;
    }
    if (depth > 0) history.back();
    else {
      const url = new URL(location.href);
      url.searchParams.delete("try");
      url.searchParams.delete("page");
      history.replaceState({ page: "home", depth: 0 }, "", url);
      visit("home", {}, false);
    }
  }
  async function enter(opts = {}) {
    const id = ++selection;
    // Keep the gallery, switch and current draft intact until the image opens.
    if (opts.url) {
      const image = new Image();
      image.src = opts.url;
      try {
        await image.decode();
      } catch {
        if (id !== selection) return;
        const index = photos.indexOf(opts.url);
        if (index !== -1) photos.splice(index, 1);
        if (objectUrls.delete(opts.url)) URL.revokeObjectURL(opts.url);
        if (page !== "studio") drawPage();
        api.toast("사진을 열 수 없어요. JPG 또는 PNG를 선택해 주세요.");
        return;
      }
      if (id !== selection) return;
      opts = { ...opts, image };
    }
    if (page === "gallery" && !opts.camera) {
      opts.tool = settings.tool;
      opts.detail = settings.detail;
      if (settings.preset) {
        // Read the switch after decoding. Failed imports keep the choice,
        // and Back must never replay it over a user's subsequent edits.
        const keepDraft = settings.newOnly && api.edited(opts.url);
        if (settings.apply && !keepDraft) opts.preset = presetById(settings.preset)?.id;
        setIntent({});
      }
    }
    if (page !== "studio") visit("studio");
    await api.enter(opts);
  }
  function menu(action) {
    const row = (id, sym, label, note = "") =>
      '<button data-do="' +
      id +
      '">' +
      icon(sym) +
      "<span>" +
      t(label) +
      "</span><small>" +
      note +
      "</small>" +
      icon("next") +
      "</button>";
    const language = action === "lang";
    const edit = page === "studio";
    const appearance = action === "theme";
    const choices = appearance
      ? Object.entries(themes)
          .map(
            ([id, label]) =>
              '<button data-theme-id="' +
              id +
              '" aria-pressed="' +
              (theme === id) +
              '">' +
              icon(id === "dark" ? "moon" : id === "light" ? "sun" : "system") +
              "<span>" +
              t(label) +
              "</span>" +
              (theme === id ? icon("check") : "") +
              "</button>",
          )
          .join("")
      : language
        ? Object.entries(languages)
            .map(
              ([code, label]) =>
                '<button data-lang="' +
                code +
                '" lang="' +
                code +
                '" aria-pressed="' +
                (lang === code) +
                '"><span>' +
                label +
                "</span>" +
                (lang === code ? icon("check") : "") +
                "</button>",
            )
            .join("")
        : (edit
            ? row("home", "home", "홈") +
              row("gallery", "gallery", "갤러리") +
              (api.canCopy() ? row("copyColors", "copyColor", "색감 복사") : "") +
              (api.canPaste() ? row("pasteColors", "pasteColor", "색감 붙여넣기") : "") +
              row("make", "lab", "필터 랩") +
              row("saveSet", "layers", "지금 보정 저장")
            : "") +
          row("lang", "globe", "언어", languages[lang]) +
          row("theme", "moon", "화면 테마", t(themes[theme])) +
          row("privacy", "user", "개인정보") +
          '<a href="plan.html" target="_blank" rel="noopener">' +
          icon("book") +
          "<span>" +
          t("기획서") +
          "</span><small>" +
          t("한국어 문서") +
          "</small>" +
          icon("next") +
          "</a>";
    api.popup(
      appearance ? "화면 테마" : language ? "언어" : edit ? "더 보기" : "설정",
      '<div class="menuList">' + choices + "</div>",
    );
    $("content").onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const { lang: code, do: act } = b.dataset;
      $("content").onclick = null;
      if (b.dataset.themeId) {
        pickTheme(b.dataset.themeId);
        $("dialog").close();
        return;
      }
      if (act === "lang" || act === "theme") {
        menu(act);
        return;
      }
      if (act === "privacy") {
        api.popup(
          "개인정보",
          "<p>" + t("사진과 영상은 이 기기에서 처리합니다. 프리셋에는 사진이 들어가지 않습니다.") + "</p>",
        );
        return;
      }
      if (act === "saveSet") {
        api.saveSet();
        return;
      }
      $("dialog").close();
      if (code) {
        setLanguage(code);
        api.translate();
        drawPage();
        return;
      }
      if (act === "copyColors") api.copyColors();
      if (act === "pasteColors") api.pasteColors();
      if (act === "make") api.lab();
      if (act === "gallery" || act === "home") visit(act);
    };
  }
  root.onclick = (e) => {
    const el = e.target.closest("button");
    if (!el) return;
    const { go: act, fast, feature, local } = el.dataset;
    if (fast) {
      visit("gallery", { tool: fast });
      if (!photos.length) $("photoFile").click();
      return;
    }
    if (feature !== undefined) return visit("gallery", { preset: feature, apply: true });
    if (local !== undefined) return enter({ url: photos[+local] });
    if (act === "back") return back();
    if (act === "clearIntent") {
      setIntent({});
      drawPage();
      return;
    }
    if (act === "togglePreset") {
      setIntent({ ...settings, apply: !settings.apply });
      el.setAttribute("aria-checked", String(settings.apply));
      return;
    }
    if (act === "camera") return enter({ camera: true });
    if (act === "resume") return visit("studio");
    if (act === "newPack") return visit("gallery", { tool: "mix" });
    if (act === "import") return $("photoFile").click();
    if (act === "theme")
      return pickTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    if (act === "settings" || act === "lang") return menu(act);
    if (act === "clear") {
      api.popup(
        "선택한 사진을 모두 비울까요?",
        "<p>" +
          t("기기 원본은 유지됩니다.") +
          " " +
          t("저장하지 않은 편집은 사라집니다.") +
          '</p><button class="wide pink" id="clearFiles">' +
          t("사진 비우기") +
          "</button>",
      );
      $("clearFiles").onclick = () => {
        clear();
        $("dialog").close();
        drawPage();
      };
      return;
    }
    if (act?.startsWith("apply:")) return visit("gallery", { preset: act.slice(6), apply: true });
    if (act && Object.hasOwn(titles, act) && act !== page) visit(act);
  };
  window.addEventListener("popstate", (e) => {
    if ($("dialog").open) $("dialog").close();
    depth = e.state?.depth || 0;
    visit(e.state?.page || "home", e.state?.settings || {}, false);
  });
  function importPhotos(input) {
    const files = [...input].filter((f) =>
      /^image\/(jpeg|jpg|png|webp|avif|gif|heic|heif|bmp)$/i.test(f.type),
    );
    if (!files.length) return api.toast("JPG, PNG 등 사진 파일을 선택해 주세요.");
    for (const f of files.reverse()) addPhoto(URL.createObjectURL(f));
    if (page === "studio") enter({ url: photos[0], preserve: true });
    else if (files.length === 1) enter({ url: photos[0] });
    else {
      if (page !== "gallery") visit("gallery");
      drawPage();
    }
  }
  $("photoFile").onchange = (e) => {
    const files = [...e.target.files];
    e.target.value = "";
    if (files.length) importPhotos(files);
  };
  document.addEventListener("paste", (e) => {
    if ($("dialog").open || e.target.matches("input:not([type=range]), textarea, [contenteditable]")) return;
    if (e.clipboardData?.files.length) {
      e.preventDefault();
      importPhotos(e.clipboardData.files);
    }
  });
  document.addEventListener("keydown", (e) => {
    if (!$("dialog").open && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "o") {
      e.preventDefault();
      $("photoFile").click();
    }
  });
  document.addEventListener("dragover", (e) => {
    if (!e.dataTransfer?.types.includes("Files")) return;
    e.preventDefault();
    if (!$("dialog").open) document.body.classList.add("draggingPhoto");
  });
  document.addEventListener("dragleave", (e) => {
    if (!e.relatedTarget) document.body.classList.remove("draggingPhoto");
  });
  document.addEventListener("drop", (e) => {
    e.preventDefault();
    document.body.classList.remove("draggingPhoto");
    if (!$("dialog").open && e.dataTransfer?.files.length) importPhotos(e.dataTransfer.files);
  });
  return {
    keep,
    album(el) {
      if (!el.querySelector("svg")) el.innerHTML = icon("gallery");
      if (photos[0]) thumbs.album(el, photos[0]);
    },
    back,
    menu,
    open(preset, fromPreview = false) {
      const entry = presetById(preset);
      // Continue an imported preset on a fresh photo. Transferring a preset
      // from a personal photo or one with manual positions is opt-in.
      if (!entry) return visit("gallery");
      const newOnly = fromPreview && !hasPins(entry);
      visit("gallery", { preset, apply: newOnly, newOnly });
    },
    get active() {
      return page === "studio";
    },
    start(which, opts = {}) {
      document.documentElement.lang = lang;
      history.replaceState({ depth: 0, page: which, settings: opts }, "");
      visit(which, opts, false);
    },
  };
}
