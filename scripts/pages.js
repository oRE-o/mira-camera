import { marked } from "marked";
import { readFileSync, writeFileSync } from "node:fs";
const release = JSON.parse(readFileSync("package.json", "utf8")).version.split(".").slice(0, 2).join(".");
const pages = { plan: "기획서", research: "비교 조사", format: "필터 규격", mesh: "메쉬" };
const screens = [
  ["camera", "필터를 고르며 촬영"],
  ["filters", "같은 사진으로 비교"],
  ["body", "부위별 체형 보정"],
  ["stars", "별빛 효과"],
  ["lab", "색을 조합하는 랩"],
  ["export", "JPG와 PNG 저장"],
  ["beauty", "얼굴 추적과 눈밑 펄"],
  ["presets", "여러 보정을 한 번에"],
  ["sharing", "프리셋 저장과 공유"],
  ["desktop", "가로 화면의 카메라"],
  ["editor", "넓은 화면에서 색 조정"],
];
const gallery = screens
  .map(
    ([name, caption], i) =>
      '<figure class="' +
      (i > 8 ? "wide" : i > 5 ? "extra" : "") +
      '"><a href="shots/' +
      name +
      '.jpg"><img alt="' +
      caption +
      '" src="shots/' +
      name +
      '.jpg"></a><figcaption><b>' +
      String(i + 1).padStart(2, "0") +
      "</b>" +
      caption +
      "</figcaption></figure>",
  )
  .join("");
const strip = (start, items) =>
  '<div class="gallery">' +
  items
    .map(
      ([name, label], i) =>
        '<figure><a href="shots/' +
        name +
        '.jpg"><img alt="' +
        label +
        '" src="shots/' +
        name +
        '.jpg"></a><figcaption><b>' +
        (start + i) +
        "</b>" +
        label +
        "</figcaption></figure>",
    )
    .join("") +
  "</div>";
const groupGallery = strip(12, [
  ["duo", "얼굴을 눌러 선택"],
  ["duo-body", "다른 사람의 체형 조절"],
  ["duo-presets", "인물별 프리셋 적용"],
]);
const batchGallery = strip(21, [
  ["recent", "편집한 사진 표시"],
  ["colors", "색감만 붙여넣기"],
  ["compact", "작은 JPG와 파일 크기"],
]);
const smartGallery = strip(18, [
  ["dark", "다크 모드"],
  ["mask", "눈을 기준으로 크기 조절"],
  ["protected", "배경 보호와 허리 보정"],
]);
const homeGallery = strip(15, [
  ["home", "홈과 빠른 편집"],
  ["gallery", "사진 선택"],
  ["collection", "프리셋 둘러보기"],
]);
const heroPics = {
  mesh: ["gallery", "home", "collection"],
  plan: ["home", "gallery", "collection"],
  research: ["dark", "collection", "home"],
  format: ["collection", "home", "dark"],
};
const logo = '<a href="index.html" class="logo"><img src="assets/mira.svg" alt="">Mira</a>';
const article = {};
for (const [name, label] of Object.entries(pages)) {
  const text = readFileSync("docs/" + name + ".md", "utf8");
  const [top, ...parts] = marked.parse(text).split("<h2>");
  const title = top.match(/<h1>(.*?)<\/h1>/)[1];
  const hero =
    '<div class="hero"><div><small>MIRA &nbsp; / &nbsp; ' +
    release +
    " &nbsp; &nbsp; " +
    label +
    "</small><h1>" +
    title +
    "</h1>" +
    top.split("</h1>")[1] +
    '</div><div class="art">' +
    heroPics[name].map((n) => '<img alt="" src="shots/' + n + '.jpg">').join("") +
    "</div></div>";
  const sections = parts.map((part, i) => {
    const content = ("<h2>" + part)
      .replace("<!-- SCREENS -->", '<div class="gallery">' + gallery + "</div>")
      .replace("<!-- EYES -->", strip(27, [
        ["eyes", "눈꼬리 조절"],
        ["area", "확대해서 범위 보기"],
        ["smile", "입꼬리 조절"],
      ]))
      .replace("<!-- GROUP -->", groupGallery)
      .replace("<!-- HOME -->", homeGallery)
      .replace("<!-- SMART -->", smartGallery)
      .replace("<!-- BATCH -->", batchGallery)
      .replace(
        "<!-- MESHSHOTS -->",
        strip(24, [
          ["mesh", "양옆의 옷선"],
          ["pins", "버클 고정"],
          ["legmesh", "각 다리의 관절"],
        ]),
      )
      .replace("<!-- PLAYGROUND -->", readFileSync("docs/lab/demo.html", "utf8"));
    return '<section id="s' + i + '">' + content + "</section>";
  });
  article[name] = { hero, sections };
  const nav = Object.entries(pages)
    .map(
      ([key, value]) =>
        '<a href="' + key + '.html" ' + (name === key ? 'aria-current="page"' : "") + ">" + value + "</a>",
    )
    .join("");
  const toc = parts.map((part, i) => '<a href="#s' + i + '">' + part.split("</h2>")[0] + "</a>").join("");
  const menu =
    "<header>" + logo + "<nav>" + nav + '</nav><a href="index.html" class="action">데모 열기 ↗</a></header>';
  const links =
    name === "mesh"
      ? '<div class="resources"><a href="index.html?try=mesh&amp;lang=ko">메쉬 보정 열기 ↗</a><a href="https://github.com/oRE-o/mira-camera">GitHub ↗</a></div>'
      : '<div class="resources"><a href="Mira.pdf" download>기획서와 조사 보고서 PDF ↓</a><a href="https://github.com/oRE-o/mira-camera">GitHub ↗</a></div>';
  const layout =
    menu +
    "<main>" +
    hero +
    links +
    '<div class="reading"><aside><div>' +
    toc +
    "</div></aside><article>" +
    sections.join("") +
    "</article></div></main><footer>" +
    logo +
    nav +
    "</footer>";
  writeFileSync("docs/" + name + ".html", wrap(title, layout));
}
function wrap(title, content) {
  return (
    '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    title +
    ' · Mira</title><link rel="icon" href="assets/mira.svg"><link rel="stylesheet" href="reading.css?v=900"></head><body>' +
    content +
    "</body></html>"
  );
}
export function printPages() {
  const { plan: p, research: r, format: f } = article;
  const [galleryPart, flows] = p.sections[2].split("</div>");
  const [platforms, materials] = r.sections[3].split("<table>");
  const pp = [
    [p.hero, p.sections[0], p.sections[1]],
    [galleryPart.split('<figure class="extra"')[0] + "</div></section>"],
    [
      '<h2>컴퓨터와 태블릿</h2><div class="gallery large"><figure class="wide"' +
        galleryPart.split('<figure class="wide"').slice(1).join('<figure class="wide"') +
        "</div>" +
        flows,
    ],
    [p.sections[3], p.sections[4]],
    [p.sections[5], p.sections[6]],
    [
      p.sections[7],
      '<div class="endpic"><img alt="" src="shots/home.jpg"><img alt="" src="shots/gallery.jpg"><img alt="" src="shots/collection.jpg"><img alt="" src="shots/dark.jpg"></div>',
    ],
    [r.hero, r.sections[0], r.sections[1]],
    [r.sections[2], platforms + "</section>"],
    ["<section><h2>효과를 나누는 기준</h2><table>" + materials, r.sections[4], r.sections[5]],
    [
      f.hero,
      f.sections[0],
      '<div class="gallery extras">' +
        galleryPart.slice(
          galleryPart.indexOf('<figure class="extra"'),
          galleryPart.indexOf('<figure class="wide"'),
        ) +
        "</div>",
    ],
    ["<h2>색 설정과 색상표</h2>", ...f.sections.slice(1)],
    [p.sections[8]],
    [p.sections[9]],
    [p.sections[10]],
    [p.sections[11]],
  ];
  return wrap(
    "Mira · 셀카 카메라 기획과 비교 조사",
    pp
      .map(
        (parts, i) =>
          '<div class="paper"><div class="folio">' +
          logo +
          "<b>" +
          (i < 6
            ? "기획서"
            : i < 9
              ? "비교 조사"
              : i < 11
                ? "필터 규격"
                : ["단체 사진", "앱 화면", "배경 보호", "여러 장 편집"][i - 11]) +
          " &nbsp; / &nbsp; 0.6</b><span>" +
          String(i + 1).padStart(2, "0") +
          " &nbsp; / &nbsp; " +
          pp.length +
          "</span></div>" +
          parts.join("") +
          '<div class="foot"><a href="https://ore-o.github.io/mira-camera/">데모 열기 ↗</a><a href="https://github.com/oRE-o/mira-camera">github.com/oRE-o/mira-camera</a></div></div>',
      )
      .join(""),
  ).replaceAll(/href="(?!https:|#|reading.css|assets)/g, 'href="https://ore-o.github.io/mira-camera/');
}
