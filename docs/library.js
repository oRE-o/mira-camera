import { icon } from "./icons.js?v=801";
import { t, lang, languages, setLanguage } from "./locale.js?v=801";
const $ = (id) => document.getElementById(id);
const root = $("libraryApp");
const img = (src, alt = "") => '<img src="' + src + '" alt="' + alt + '" draggable="false">';
const asset = (name, alt) => img("assets/" + name + ".webp", alt);
const titles = { home: "홈", gallery: "갤러리", packs: "프리셋", mine: "내 작업", camera: "카메라" };
const pages = [
  ["home", "home"],
  ["gallery", "gallery"],
  ["camera", "camera"],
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
const featureNames = [
  ["Cherry", "Star"],
  ["Blue", "Hour"],
  ["Honey", "Beam"],
];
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
    album = "all",
    slide = 0,
    canResume = false;
  const photos = [];
  const samples = [0, 5, 6, 2, 1, 4, 3];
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
      page === "studio" ? "#101013" : dark ? "#1c1521" : "#fff7fb";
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
    return items
      .map((key) => {
        const own = typeof key === "string";
        const edited = own && api.edited(key);
        const label = own ? t(edited ? "편집 기록이 있는 사진" : "내 사진") : t(api.labels[key]);
        const src = own ? key : "assets/" + api.samples[key] + ".webp";
        return (
          '<button class="libPhoto" ' +
          (own ? 'data-local="' + photos.indexOf(key) + '"' : 'data-pick="' + key + '"') +
          ' aria-label="' +
          label +
          '">' +
          img(src, label) +
          (edited ? '<i class="draftMark">' + icon("edit") + "</i>" : "") +
          (key === 5 || key === 6 ? "<i>" + icon(key === 5 ? "group" : "mask") + "</i>" : "") +
          "</button>"
        );
      })
      .join("");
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
    const mainButtons = [
      ["gallery", "사진 편집", "album"],
      ["camera", "카메라", "camera"],
    ]
      .map(
        ([key, label, image]) =>
          '<button data-go="' +
          key +
          '">' +
          asset(image) +
          "<strong>" +
          t(label) +
          "</strong><i>" +
          icon("arrow") +
          "</i></button>",
      )
      .join("");
    const quick = shortcuts
      .map(
        ([key, symbol, label]) =>
          '<button data-fast="' + key + '"><i>' + icon(symbol) + "</i>" + t(label) + "</button>",
      )
      .join("");
    const art = featureNames
      .map(
        ([a, b], i) =>
          '<button data-feature="' +
          i +
          '" class="heroArt">' +
          asset(["cherry", "nocturne", "meadow"][i]) +
          '<span class="lettering">' +
          a +
          "<em>" +
          b +
          '</em></span><span class="try">' +
          t("체험하기") +
          icon("arrow") +
          "</span></button>",
      )
      .join("");
    const dots = featureNames
      .map(
        ([a, b], i) =>
          '<button data-slide="' +
          i +
          '" aria-label="' +
          a +
          " " +
          b +
          '" aria-pressed="' +
          (i === slide) +
          '"></button>',
      )
      .join("");
    const recent = photos.length ? photos.slice(0, 8) : samples;
    return (
      '<div class="homeGrid"><section class="launch"><div class="launchPads">' +
      mainButtons +
      '</div><div class="shortcuts">' +
      quick +
      "</div></section>" +
      '<section class="feature">' +
      title("추천 프리셋", "packs") +
      '<div class="carousel">' +
      art +
      '</div><div class="slideDots">' +
      dots +
      "</div></section>" +
      '<section class="quickOpen">' +
      title(photos.length ? "최근 사진" : "빠른 편집", "gallery") +
      '<div class="recentRow">' +
      (canResume
        ? '<button data-go="resume" class="resume"><canvas></canvas><span>' +
          t("이어서 편집") +
          "</span></button>"
        : "") +
      photoGrid(recent) +
      "</div></section></div>"
    );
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
    const label = shortcuts.find((s) => s[0] === settings.tool)?.[2] || "사진 선택";
    return '<div class="intent">' + icon("stars") + t(label) + go("clearIntent", "닫기", "close") + "</div>";
  }
  function gallery() {
    const tabs = [
      ["all", "전체"],
      ["local", "내 사진"],
      ["sample", "샘플"],
    ];
    const files = album === "sample" ? [] : photos;
    const list = album === "local" ? [] : samples;
    return (
      '<section class="photoPage"><div class="galleryHeader">' +
      galleryIntent() +
      '<div class="galleryActions"><button id="pickFile" data-go="import">' +
      icon("plus") +
      t("기기에서 가져오기") +
      '</button><button data-go="camera">' +
      icon("camera") +
      t("카메라") +
      "</button></div></div>" +
      '<div class="libTabs">' +
      tabs
        .map(
          ([key, name]) =>
            '<button data-collection="' +
            key +
            '" aria-pressed="' +
            (key === album) +
            '">' +
            t(name) +
            "</button>",
        )
        .join("") +
      (files.length ? go("clear", "사진 비우기", "trash") : "") +
      "</div>" +
      (files.length
        ? "<h3>" +
          t("내 사진") +
          "<small>" +
          t("이 탭에서만 보관") +
          '</small></h3><div class="photoGrid">' +
          photoGrid(files) +
          "</div>"
        : "") +
      (list.length
        ? "<h3>" + t("샘플 사진") + '</h3><div class="photoGrid">' + photoGrid(list) + "</div>"
        : "") +
      (!list.length && !files.length
        ? '<button class="nothing" data-go="import">' +
          icon("gallery") +
          t("사진을 불러와 보세요") +
          "</button>"
        : "") +
      '<p class="libNote">' +
      t("새로고침하거나 탭을 닫으면 가져온 사진이 사라져요.") +
      "</p></section>"
    );
  }
  function collections() {
    const mine = page === "mine";
    const cards = api.presets().filter((entry) => entry.id.startsWith("pack") !== mine);
    const row = cards
      .map((entry, i) => {
        const name = mine ? safe(entry.name) : t(entry.name);
        return (
          '<article class="presetTile"><button data-feature="' +
          entry.id +
          '">' +
          (mine
            ? '<canvas data-paint="' + i + '"></canvas>'
            : asset(["rose", "nocturne", "meadow", "look6", "royal", "look5"][i])) +
          "<span>" +
          name +
          "</span></button>" +
          go("apply:" + entry.id, "내 사진에 적용", "plus") +
          "</article>"
        );
      })
      .join("");
    return (
      '<section class="photoPage">' +
      (mine
        ? '<div class="galleryActions"><button data-go="newPack">' +
          icon("plus") +
          t("프리셋 만들기") +
          '</button><button data-fast="lab">' +
          icon("lab") +
          t("필터 랩") +
          "</button></div>"
        : "") +
      (mine ? "<h3>" + t("내 프리셋") + "</h3>" : "") +
      '<div class="presetGrid">' +
      row +
      "</div>" +
      (!cards.length ? '<p class="libNote">' + t("아직 저장한 프리셋이 없어요.") + "</p>" : "") +
      (mine
        ? title("내 사진", "gallery") +
          '<div class="photoGrid">' +
          photoGrid(photos) +
          "</div>" +
          (photos.length
            ? ""
            : '<button class="nothing" data-go="import">' + icon("gallery") + t("사진 추가") + "</button>")
        : "") +
      "</section>"
    );
  }
  function drawPage() {
    const isEditor = page === "studio";
    $("studio").hidden = !isEditor;
    root.hidden = isEditor;
    document.body.dataset.page = page;
    syncTheme();
    if (isEditor) {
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
    if (page === "home") {
      const carousel = root.querySelector(".carousel");
      const index = () => Math.round(carousel.scrollLeft / Math.max(1, carousel.clientWidth));
      carousel.scrollLeft = slide * carousel.clientWidth;
      carousel.onscroll = () => {
        slide = Math.max(0, Math.min(2, index()));
        for (const b of root.querySelectorAll("[data-slide]"))
          b.setAttribute("aria-pressed", String(+b.dataset.slide === slide));
      };
      const cv = root.querySelector(".resume canvas");
      if (cv) {
        cv.width = $("preview").width;
        cv.height = $("preview").height;
        cv.getContext("2d").drawImage($("preview"), 0, 0);
      }
    }
    if (page === "mine")
      for (const cv of root.querySelectorAll("[data-paint]")) api.preview(cv, +cv.dataset.paint);
  }
  let depth = 0;
  function visit(next, opts = {}, push = true) {
    selection++;
    if (page !== next) $("message").classList.remove("show");
    if (page === "studio" && next !== "studio") api.pause();
    page = next;
    settings = opts;
    if (page === "gallery") album = "all";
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
    const chosenSample = page === "gallery" && settings.preset && opts.sample !== undefined;
    if (opts.url || chosenSample) {
      const image = new Image();
      image.src = opts.url || "assets/" + api.samples[opts.sample] + ".webp";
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
      if (settings.preset) {
        // Read the switch after decoding. Failed imports keep the choice,
        // and Back must never replay it over a user's subsequent edits.
        const keepDraft = settings.newOnly && api.edited(opts.url);
        if (settings.apply && !keepDraft) opts.preset = presetById(settings.preset)?.id;
        setIntent({});
      }
    }
    if (page !== "studio") visit("studio");
    api.enter(opts);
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
    const { go: act, fast, slide: s, feature, pick, local, collection } = el.dataset;
    if (fast) return visit("gallery", { tool: fast });
    if (collection) {
      album = collection;
      drawPage();
      return;
    }
    if (s !== undefined) {
      const c = root.querySelector(".carousel");
      c.scrollTo({
        left: c.clientWidth * +s,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
      return;
    }
    if (feature !== undefined) {
      const id = /^\d$/.test(feature) ? "pack" + feature : feature;
      const sample = [0, 2, 1, 4, 3, 2][+id.slice(4)] ?? 0;
      return enter({ sample, preset: id });
    }
    if (pick !== undefined || local !== undefined)
      return enter(local !== undefined ? { url: photos[+local] } : { sample: +pick });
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
          t("현재 사진은 편집기에 남아요.") +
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
  $("photoFile").onchange = (e) => {
    const files = [...e.target.files].filter((f) =>
      /^image\/(jpeg|jpg|png|webp|avif|gif|heic|heif|bmp)$/i.test(f.type),
    );
    e.target.value = "";
    if (!files.length) return api.toast("JPG, PNG 등 사진 파일을 선택해 주세요.");
    for (const f of files.reverse()) addPhoto(URL.createObjectURL(f));
    if (page === "studio") enter({ url: photos[0], preserve: true });
    else if (files.length === 1) enter({ url: photos[0] });
    else {
      if (page !== "gallery") visit("gallery");
      album = "local";
      drawPage();
    }
  };
  return {
    keep,
    latest: () => photos[0],
    back,
    menu,
    open(preset, fromSample) {
      const entry = presetById(preset);
      // Continue a sample preview on a fresh photo. Transferring a preset
      // from a personal photo or one with manual positions is opt-in.
      if (!entry) return visit("gallery");
      const newOnly = fromSample && !hasPins(entry);
      visit("gallery", { preset, apply: newOnly, newOnly });
    },
    get active() {
      return page === "studio";
    },
    start(which) {
      document.documentElement.lang = lang;
      history.replaceState({ depth: 0, page: which }, "");
      visit(which, {}, false);
    },
  };
}
