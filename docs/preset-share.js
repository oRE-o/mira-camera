import { safeName } from "./color.js?v=75";
import { androidFiles } from "./export.js?v=713";
import { t } from "./locale.js?v=713";
import { linkFor } from "./presets.js?v=713";

function asFile(item) {
  const name = "Mira-" + item.name.replace(/[^\p{L}\p{N} _-]/gu, "") + ".json";
  return new File([JSON.stringify(item, null, 2)], name, { type: "application/json" });
}

// The preview, saved preset and outbound files all use the same selection.
// Validate the name on submission so clearing it never blocks a privacy change.
export function bindPresetEditor(editor, initial, { preview, save, download }) {
  const dialog = editor.closest("dialog");
  const name = editor.querySelector("#setName");
  const include = editor.querySelector("#withShape");
  const status = editor.querySelector("#setAlert");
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
    if (action === "exportSet") {
      const file = asFile(item);
      return download(file, file.name, report);
    }
    const bridge = androidFiles();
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
  name.oninput = resetFeedback;
  include.onchange = () => {
    resetFeedback();
    refresh();
  };
  refresh();
  return refresh;
}
