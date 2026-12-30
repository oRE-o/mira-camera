import { t } from "./locale.js?v=800";
import { icon } from "./icons.js?v=800";

export function androidFiles() {
  if (location.origin !== "https://appassets.androidplatform.net") return null;
  return window.MiraFiles || null;
}

// A short, bounded file transfer avoids constructing a second copy of a large video.
function dataPart(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(",") + 1));
    reader.readAsDataURL(blob);
  });
}
let writing = false;
export async function writeFile(bridge, file, extension, progress, current = () => true) {
  if (writing || !file.size || file.size > 256 * 1024 * 1024) return false;
  writing = true;
  let began = false;
  try {
    began = bridge.begin(extension, file.size);
    if (!began) return false;
    const size = 192 * 1024;
    for (let i = 0; i < file.size; i += size) {
      const data = await dataPart(file.slice(i, i + size));
      // A preset can be renamed, stripped of manual positions or dismissed
      // while reading a chunk. Cancel the pending row before it is published.
      if (!current() || !bridge.append(data)) throw Error();
      progress?.(Math.floor((100 * Math.min(file.size, i + size)) / file.size));
    }
    if (!current() || !bridge.finish()) throw Error();
    return true;
  } catch {
    if (began) bridge.cancel();
    return false;
  } finally {
    writing = false;
  }
}
export function bindCopy(anchor, blob, keep, notify, onSaved) {
  const bridge = androidFiles();
  let retained = false,
    working = false;
  anchor.onclick = async (event) => {
    if (bridge) event.preventDefault();
    if (working || anchor.getAttribute("aria-disabled") === "true") {
      event.preventDefault();
      return;
    }
    anchor.closest("dialog")?.querySelector("#dialogNote")?.remove();
    if (bridge) {
      working = true;
      const label = anchor.innerHTML;
      const success = await writeFile(bridge, blob, anchor.download.split(".").pop(), (percent) => {
        anchor.textContent = t("저장 중…") + " " + percent + "%";
      });
      if (success) {
        anchor.innerHTML = icon("check") + t("갤러리에 저장했어요.");
        anchor.setAttribute("aria-disabled", "true");
        if (anchor.isConnected && bridge.savedTicket) onSaved?.(bridge.savedTicket());
      } else {
        anchor.innerHTML = label;
        notify("저장에 실패했어요. 여유 공간을 확인해 주세요.");
      }
      working = false;
      if (!success) return;
    }
    if (!retained) {
      keep?.(blob);
      retained = true;
    }
  };
}
export function fileSize(n) {
  if (n < 1024 * 1024) return Math.max(1, Math.round(n / 1024)) + " KB";
  return (n / 1048576).toFixed(1) + " MB";
}
const choices = [
  ["jpg", 2560, "고화질"],
  ["jpg", 1280, "작은 파일"],
  ["png", 2560, "무손실"],
];

function mediaActions(id) {
  const label = t("공유");
  return (
    '<div class="saveActions"><a id="' +
    id +
    '" class="wide pink" hidden></a><button id="shareFile" title="' +
    label +
    '" aria-label="' +
    label +
    '" hidden>' +
    icon("share") +
    "</button></div>"
  );
}

// Web Share gets the exact file shown in the preview. In the Android app,
// only the ticket returned after saving to the gallery can open the chooser.
function bindMedia(sheet, blob, ext, url, { keep, notify }) {
  const bridge = androidFiles();
  const dialog = sheet.closest("dialog");
  dialog.querySelector("#dialogNote")?.remove();
  const video = blob.type.startsWith("video/");
  const link = sheet.querySelector(".saveActions a");
  const share = sheet.querySelector("#shareFile");
  const label = icon("save") + t(bridge ? "갤러리에 저장" : video ? "영상 다운로드" : "사본 다운로드");
  const current = () =>
    sheet.isConnected && dialog.open && !(link.hidden && share.hidden) && link.href === url;
  link.href = url;
  link.download = "Mira-" + Date.now() + "." + ext;
  link.innerHTML = label;
  link.removeAttribute("aria-disabled");
  link.hidden = false;
  share.hidden = true;
  share.disabled = false;
  share.onclick = null;
  bindCopy(link, blob, keep, notify, (ticket) => {
    const method = video ? "shareVideo" : "sharePhoto";
    if (!current() || !bridge?.[method]) return;
    const details = sheet.querySelector(".fileDetails");
    const description = details.textContent;
    share.hidden = false;
    if (video) {
      // Some WebViews omit an icon revealed next to a disabled link from the
      // accessibility tree. Make Share the next full-width, named action.
      link.hidden = true;
      details.textContent = t("갤러리에 저장했어요.");
      share.innerHTML = icon("share") + t("공유");
      share.classList.add("wide", "pink");
      share.focus({ preventScroll: true });
    }
    share.onclick = () => {
      if (!current() || bridge[method](ticket)) return;
      // A deleted gallery item can't be shared. Offer an explicit save again.
      share.hidden = true;
      link.hidden = false;
      link.innerHTML = label;
      link.removeAttribute("aria-disabled");
      details.textContent = description;
      link.focus({ preventScroll: true });
      notify("공유할 수 없어요. 사본을 저장해 주세요.");
    };
  });
  if (bridge) return;
  let files;
  try {
    if (!navigator.share || !navigator.canShare) return;
    files = [new File([blob], link.download, { type: blob.type })];
    if (!navigator.canShare({ files })) return;
  } catch {
    return;
  }
  share.hidden = false;
  share.onclick = async () => {
    if (share.disabled || !current()) return;
    dialog.querySelector("#dialogNote")?.remove();
    share.disabled = true;
    try {
      await navigator.share({ files });
    } catch (error) {
      if (current() && error?.name !== "AbortError") notify("공유할 수 없어요. 사본을 저장해 주세요.");
    } finally {
      if (current()) share.disabled = false;
    }
  };
}

export function showClip(blob, ext, { popup, notify }) {
  popup(
    "영상 저장",
    '<section id="clipSheet"><video class="result" preload="auto" playsinline muted controls aria-label="' +
      t("편집 결과") +
      '"></video><div class="fileDetails" role="status"></div>' +
      mediaActions("clipFile") +
      "</section>",
  );
  const sheet = document.getElementById("clipSheet");
  const player = sheet.querySelector("video");
  const url = URL.createObjectURL(blob);
  const details = sheet.querySelector(".fileDetails");
  const summary = [t("무음"), ext.toUpperCase(), fileSize(blob.size)].join(" · ");
  details.textContent = summary;
  player.onloadeddata = () => {
    if (!sheet.querySelector("#clipFile").hidden) {
      details.textContent = player.videoWidth + " × " + player.videoHeight + " · " + summary;
    }
  };
  player.src = url;
  bindMedia(sheet, blob, ext, url, { notify });
  sheet.closest("dialog").addEventListener(
    "close",
    () => {
      player.onloadeddata = null;
      player.pause();
      player.removeAttribute("src");
      player.load();
      URL.revokeObjectURL(url);
      sheet.remove();
    },
    { once: true },
  );
}

export function showExport(canvas, { popup, keep, notify }) {
  const dialog = document.getElementById("dialog");
  let version = 0,
    url;
  const options = choices
    .map(
      ([ext, , label], i) =>
        '<button data-quality="' +
        i +
        '"><b>' +
        ext.toUpperCase() +
        "</b><span>" +
        t(label) +
        "</span></button>",
    )
    .join("");
  popup(
    "사진 저장",
    '<section id="exportSheet"><img alt="' +
      t("편집 결과") +
      '" class="result"><div class="qualityRow">' +
      options +
      '</div><div class="fileDetails" role="status"></div>' +
      mediaActions("download") +
      "</section>",
  );
  const sheet = document.getElementById("exportSheet");
  const details = sheet.querySelector(".fileDetails");
  const picture = sheet.querySelector(".result");
  const link = sheet.querySelector("#download");
  const share = sheet.querySelector("#shareFile");
  const buttons = [...sheet.querySelectorAll("[data-quality]")];
  const closed = () => {
    version++;
    if (url) URL.revokeObjectURL(url);
    canvas.width = canvas.height = 1;
    sheet.remove();
  };
  dialog.addEventListener("close", closed, { once: true });
  function encode(id) {
    if (writing || !dialog.open) return;
    const job = ++version;
    buttons.forEach((btn, i) => {
      btn.setAttribute("aria-pressed", String(i === id));
    });
    link.hidden = share.hidden = true;
    details.textContent = t("사본 준비 중…");
    const [ext, longest] = choices[id];
    const scale = Math.min(1, longest / Math.max(canvas.width, canvas.height));
    let c = canvas;
    if (scale < 1) {
      c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(canvas.width * scale));
      c.height = Math.max(1, Math.round(canvas.height * scale));
      const ctx = c.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(canvas, 0, 0, c.width, c.height);
    }
    const mime = ext === "png" ? "image/png" : "image/jpeg";
    c.toBlob(
      (blob) => {
        if (job !== version || !dialog.open || !sheet.isConnected) return;
        if (!blob) {
          details.textContent = t("사본을 만들 수 없어요.");
          return;
        }
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        picture.src = url;
        details.textContent = c.width + " × " + c.height + " px  ·  " + fileSize(blob.size);
        bindMedia(sheet, blob, ext, url, { keep, notify });
      },
      mime,
      id === 1 ? 0.82 : 0.95,
    );
  }
  buttons.forEach((btn, i) => {
    btn.onclick = () => encode(i);
  });
  encode(0);
}
