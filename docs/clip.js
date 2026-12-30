import { withWebmDuration } from "./webm.js?v=718";
import { t } from "./locale.js?v=800";

// Let the browser choose its own AVC profile before switching containers.
// A bare video/mp4 request can select VP9 instead of H.264.
const formats = [
  "video/mp4;codecs=avc1.42E01E",
  "video/mp4;codecs=avc1",
  "video/webm;codecs=vp8",
  "video/webm",
  "video/mp4",
];
const container = (mime) => mime.split(";")[0].trim().toLowerCase();
const supported = (type) => type === "video/mp4" || type === "video/webm";
function closeOutput(stream) {
  for (const track of stream.getTracks()) track.stop();
}

// Only capture the processed canvas. Never stop the input camera or request a microphone.
export function clipRecorder(canvas, button, done, notify) {
  const Encoder = globalThis.MediaRecorder;
  let current;
  let choices = formats.filter((mime) => {
    if (!Encoder?.isTypeSupported || typeof canvas.captureStream !== "function") return false;
    try {
      return Encoder.isTypeSupported(mime);
    } catch {
      return false;
    }
  });
  button.hidden = !choices.length;
  function label(text) {
    button.title = text;
    button.setAttribute("aria-label", text);
  }
  label(t("무음 녹화 시작"));

  function stop() {
    const job = current;
    if (!job || job.rec.state === "inactive") return;
    // Stop the clock at the tap, before the encoder flushes its last bytes.
    job.ended = performance.now();
    try {
      job.rec.stop();
    } catch {
      job.fail();
    }
  }

  function start() {
    if (!choices.length || current) return;
    // A positive support check doesn't guarantee an encoder can start on this device.
    for (const mime of choices) {
      let output, rec;
      try {
        output = canvas.captureStream(24);
      } catch {
        break;
      }
      try {
        rec = new Encoder(output, { mimeType: mime, videoBitsPerSecond: 3500000 });
        rec.start(1000);
      } catch {
        closeOutput(output);
        continue;
      }
      listen(rec, output, mime);
      return;
    }
    notify("이 브라우저에서는 녹화를 시작할 수 없어요.");
  }

  function listen(rec, output, mime) {
    const chunks = [];
    let type;
    const now = performance.now();
    const tick = () => {
      const n = Math.floor((performance.now() - now) / 1000);
      button.textContent =
        t("정지") + "  " + Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
    };
    const clock = setInterval(tick, 400);
    function release() {
      if (current?.rec !== rec) return false;
      current = null;
      clearInterval(clock);
      rec.ondataavailable = null;
      rec.onerror = null;
      rec.onstop = null;
      closeOutput(output);
      document.body.classList.remove("recording");
      button.textContent = t("무음 녹화");
      label(t("무음 녹화 시작"));
      return true;
    }
    // Data and stop events can follow an error. Drop the partial clip and
    // try the other container first the next time the user taps Record.
    function fail() {
      if (!release()) return;
      const same = (f) => container(f) === container(mime);
      choices = [
        ...choices.filter((f) => !same(f)),
        ...choices.filter((f) => same(f) && f !== mime),
        mime,
      ];
      notify("이 기기에서 녹화를 계속할 수 없어요.");
    }
    const job = { rec, fail };
    current = job;
    rec.onerror = fail;
    rec.ondataavailable = ({ data }) => {
      if (!data.size) return;
      if (data.type) {
        const next = container(data.type);
        if ((type && next !== type) || !supported(next)) return fail();
        type = next;
      }
      chunks.push(data);
    };
    rec.onstop = async () => {
      if (current !== job) return;
      const actual = type || container(rec.mimeType || mime);
      if (!supported(actual)) return fail();
      if (!chunks.length) {
        release();
        notify("녹화된 영상이 없어요.");
        return;
      }
      const elapsed = (job.ended ?? performance.now()) - now;
      let clip;
      try {
        clip = new Blob(chunks, { type: actual });
        if (actual === "video/webm") clip = await withWebmDuration(clip, elapsed);
      } catch {
        return fail();
      }
      if (release()) done(clip, actual.split("/")[1]);
    };
    document.body.classList.add("recording");
    label(t("녹화 종료"));
    tick();
  }
  return {
    start,
    stop,
    get active() {
      return !!current;
    },
  };
}
