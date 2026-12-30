import { safeName } from "./color.js?v=900";
import { androidFiles, writeFile } from "./export.js?v=900";
import { t } from "./locale.js?v=900";
import { linkFor } from "./presets.js?v=900";

function asFile(item) {
  const name = "Mira-" + item.name.replace(/[^\p{L}\p{N} _-]/gu, "") + ".json";
  return new File([JSON.stringify(item, null, 2)], name, { type: "application/json" });
}

export function canSharePresetFile(bridge = androidFiles()) {
  return !!(bridge?.sharePreset && bridge.savedTicket);
}

// The preview, saved preset and outbound files all use the same selection.
// Validate the name on submission so clearing it never blocks a privacy change.
export function bindPresetEditor(editor, initial, { preview, save, download }) {
  const dialog = editor.closest("dialog");
  const name = editor.querySelector("#setName");
  const include = editor.querySelector("#withShape");
  const status = editor.querySelector("#setAlert");
  const bridge = androidFiles();
  const nativeFile = canSharePresetFile(bridge);
  const fileButtons = editor.querySelectorAll("#exportSet, #shareSet");
  let savedTicket = null;
  const draft = () => ({ ...initial, shapes: include.checked ? initial.shapes : {} });
  let revision = 0;
  let usedLink = false;

  function resetFeedback() {
    revision++;
    editor.querySelector("#shareText")?.remove();
    name.removeAttribute("aria-invalid");
    const hint = usedLink ? t("설정이 바뀌었어요. 링크를 다시 복사해 주세요.") : "";
    if (status.textContent !== hint) status.textContent = hint;
  }

  // Reopening the Android chooser for this exact selection reuses its saved
  // JSON. Explicit file exports always create a fresh copy.
  async function sendFile(item, share, current, report) {
    if (!share || savedTicket === null || savedTicket !== bridge.savedTicket()) {
      savedTicket = null;
      for (const button of fileButtons) button.disabled = true;
      try {
        report("저장 중…");
        const ok = await writeFile(bridge, asFile(item), "json", null, current);
        if (!current()) return;
        if (!ok) return report("저장에 실패했어요. 여유 공간을 확인해 주세요.");
        savedTicket = bridge.savedTicket();
      } finally {
        for (const button of fileButtons) button.disabled = false;
      }
    }
    if (share && !bridge.sharePreset(savedTicket)) {
      savedTicket = null;
      return report("공유할 수 없어요. Download/Mira에서 파일을 확인해 주세요.");
    }
    report("다운로드 폴더에 저장했어요.");
  }

  // A browser permission prompt can outlive this dialog. A late rejection
  // must not copy, download or focus a link from an earlier selection.
  async function submit(action, current, report) {
    let title;
    try {
      title = safeName(name.value);
    } catch (err) {
      name.setAttribute("aria-invalid", "true");
      name.focus();
      report(err.message);
      return;
    }
    const item = { ...draft(), name: title };
    if (action === "keepSet") return save(item);
    if (nativeFile && (action === "exportSet" || (action === "shareSet" && item.color.rgb)))
      return sendFile(item, action === "shareSet", current, report);
    if (action === "exportSet") {
      const file = asFile(item);
      return download(file, file.name, report);
    }
    const base =
      location.protocol === "https:" && !bridge ? location.href : "https://ore-o.github.io/mira-camera/";
    const url = linkFor(item, base);
    if (action === "shareSet") {
      if (url && bridge?.shareLook?.(url)) return;
      const file = url ? null : asFile(item);
      if (navigator.share) {
        const data = url ? { title: title + " · Mira", url } : { files: [file] };
        try {
          if (!navigator.canShare || navigator.canShare(data)) {
            await navigator.share(data);
            return;
          }
        } catch (err) {
          if (err.name === "AbortError") return;
        }
      }
      if (!current()) return;
      if (file) {
        report("파일을 저장한 뒤 전송해 주세요.");
        return download(file, file.name, report);
      }
    }
    if (!url) return;
    usedLink = true;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        report("프리셋 링크를 복사했어요.");
        return;
      }
    } catch {
      // Some webviews expose the API but deny writes.
    }
    if (!current()) return;
    report("링크를 길게 눌러 복사하세요.");
    const field = document.createElement("input");
    field.id = "shareText";
    field.readOnly = true;
    field.setAttribute("aria-label", t("프리셋 링크"));
    field.setAttribute("aria-describedby", status.id);
    field.value = url;
    status.after(field);
    field.focus();
    field.select();
  }

  for (const id of ["keepSet", "copySet", "exportSet", "shareSet"]) {
    editor.querySelector("#" + id).onclick = () => {
      usedLink = false;
      resetFeedback();
      const job = revision;
      const current = () => job === revision && dialog.open && editor.isConnected;
      const report = (message) => {
        if (current()) status.textContent = t(message);
      };
      submit(id, current, report).catch((err) => report(err.message));
    };
  }
  function refresh() {
    if (!dialog.open || !editor.isConnected) return;
    try {
      preview(draft());
    } catch (err) {
      status.textContent = t(err.message);
    }
  }
  name.oninput = () => {
    savedTicket = null;
    resetFeedback();
  };
  include.onchange = () => {
    savedTicket = null;
    resetFeedback();
    refresh();
  };
  refresh();
  return refresh;
}
