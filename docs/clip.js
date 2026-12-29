import { t } from "./locale.js?v=710";
// The preview canvas contains the processed image only. It has no UI or microphone track.
export function clipRecorder(canvas, button, done, notify) {
  let rec, clock;
  const formats = ["video/mp4;codecs=avc1.42E01E", "video/webm;codecs=vp8", "video/webm", "video/mp4"];
  const mime =
    globalThis.MediaRecorder &&
    canvas.captureStream &&
    formats.find((f) => MediaRecorder.isTypeSupported(f));
  button.hidden = !mime;
  function stop() {
    if (rec?.state === "recording") rec.stop();
  }
  function start() {
    if (!mime || rec) return;
    const output = canvas.captureStream(24);
    const chunks = [];
    const release = () => {
      clearInterval(clock);
      for (const t of output.getTracks()) t.stop();
      document.body.classList.remove("recording");
      button.textContent = t("무음 녹화");
      button.title = t("무음 녹화 시작");
      rec = null;
    };
    try {
      rec = new MediaRecorder(output, { mimeType: mime, videoBitsPerSecond: 3500000 });
      rec.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      rec.onerror = () => notify("이 기기에서 녹화를 계속할 수 없어요.");
      rec.onstop = () => {
        const type = mime.split(";")[0];
        release();
        if (chunks.length) done(new Blob(chunks, { type }), type.split("/")[1]);
        else notify("녹화된 영상이 없어요.");
      };
      rec.start(1000);
      document.body.classList.add("recording");
      const now = performance.now();
      button.title = t("녹화 종료");
      const tick = () => {
        const n = Math.floor((performance.now() - now) / 1000);
        button.textContent = t("정지") + "  " + Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
      };
      clock = setInterval(tick, 400);
      tick();
    } catch {
      release();
      notify("이 브라우저에서는 녹화를 시작할 수 없어요.");
    }
  }
  return {
    start,
    stop,
    get active() {
      return !!rec;
    },
  };
}
