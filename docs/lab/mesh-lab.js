// Interactive research figure. Both panels use the editor's actual rasterizer.
// These fixed sample landmarks are deliberately easy to inspect and reproduce.
import { compareOverlap } from "./overlap.js?v=71";
import { locate, regionsFor } from "../regions.js?v=71";
import { reshape, warpManual } from "../renderer.js?v=71";
import { protectLocks } from "../anchors.js?v=7";

const w = 480,
  h = 640;
const cx = w / 2,
  cy = Math.round((0.24 + 0.62 * 0.34) * h);
const map = locate(
  {
    pose: {
      11: [0.3, 0.24, 1],
      12: [0.7, 0.24, 1],
      23: [0.38, 0.58, 1],
      24: [0.62, 0.58, 1],
      13: [0.335, 0.365, 1],
      15: [0.335, 0.54, 1],
      14: [0.82, 0.42, 1],
      16: [0.84, 0.56, 1],
    },
  },
  w / h,
);
const arm = 161;
const width = (y) => 82 + 16 * Math.min(1, ((y - cy) / 85) ** 2);
const inShirt = (x, y) => y >= 135 && y <= 403 && Math.abs(x - cx) < width(y);
const inArm = (x, y) => Math.abs(x - arm) <= 13 && y >= 204 && y <= 347;
export function sample() {
  const data = new Uint8ClampedArray(w * h * 4);
  const colors = [
    [245, 242, 247, 255],
    [213, 204, 225, 255],
    [88, 73, 156, 255],
    [188, 190, 244, 255],
    [246, 168, 75, 255],
    [133, 73, 25, 255],
    [255, 146, 192, 255],
    [255, 255, 255, 255],
  ];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const line = (x - cx + 480) % 20 < 2 || (y - cy + 640) % 20 < 2;
      let id = line ? 1 : 0;
      if (inShirt(x, y)) id = Math.abs(y - cy) < 5 ? 6 : line ? 3 : 2;
      if (inArm(x, y)) id = Math.abs(x - arm) > 10 || y % 16 < 3 ? 5 : 4;
      if (Math.hypot(x - 303, y - cy) < 9) id = 7;
      data.set(colors[id], (y * w + x) * 4);
    }
  return { width: w, height: h, data };
}
const source = sample();
export function compare(amount, useLocks = true) {
  const region = regionsFor("waist", { width: amount }, map)[0];
  const guard = protectLocks(useLocks ? [[303 / w, cy / h, 0.041]] : [], region, w, h);
  const results = [];
  for (const modern of [false, true]) {
    const frame = { ...source, data: source.data.slice() };
    if (modern) reshape(frame, region, guard, null);
    else warpManual(frame, region, null, null);
    let sleeve = 0,
      button = 0,
      grid = 0,
      subject = 0;
    for (let y = 180; y < 399; y++)
      for (let x = 56; x < 424; x++) {
        const i = 4 * (y * w + x);
        if (
          frame.data[i] === source.data[i] &&
          frame.data[i + 1] === source.data[i + 1] &&
          frame.data[i + 2] === source.data[i + 2]
        )
          continue;
        if (inArm(x, y)) sleeve++;
        else if (Math.hypot(x - 303, y - cy) < 10) button++;
        else if (Math.abs(x - cx) > 115) grid++;
        else if (inShirt(x, y)) subject++;
      }
    results.push({ frame, stats: { sleeve, button, grid, subject } });
  }
  return results;
}
if (typeof document !== "undefined") {
  const lab = document.getElementById("warpLab");
  const control = lab.querySelector("input[type=range]");
  const pin = lab.querySelector("input[type=checkbox]");
  const panels = [...lab.querySelectorAll("canvas")];
  const scenes = [...lab.querySelectorAll(".scenes button")];
  const titles = panels.map((panel) => panel.parentElement.querySelector("b"));
  const measurements = panels.map((panel) => {
    const container = panel.parentElement.querySelector("small");
    return [0, 1].map(() => {
      const line = document.createElement("span");
      const value = document.createElement("strong");
      const label = document.createTextNode("");
      line.append(label, value);
      container.append(line);
      return { label, value };
    });
  });
  const captions = [titles.map((title) => title.textContent), ["중심 거리만", "소매도 보호"]];
  let overlap = new URLSearchParams(location.search).get("scene") === "pair";
  function choose(value) {
    overlap = value;
    scenes.forEach((button, i) => {
      button.setAttribute("aria-pressed", String(Boolean(i) === overlap));
    });
    lab.querySelector(".testPin").hidden = overlap;
    lab.querySelector(".pairHint").hidden = !overlap;
    titles.forEach((title, i) => {
      title.textContent = captions[Number(overlap)][i];
      panels[i].setAttribute("aria-label", title.textContent + " 결과");
    });
    render();
  }
  function render() {
    const amount = Number(control.value);
    const both = overlap ? compareOverlap(amount) : compare(amount, pin.checked);
    lab.querySelector("output").textContent = control.value;
    panels.forEach((panel, i) => {
      const { frame, stats } = both[i];
      const ctx = panel.getContext("2d");
      ctx.putImageData(new ImageData(frame.data, w, h), overlap ? -26 : -64, overlap ? -145 : -122);
      if (!overlap && i && pin.checked) {
        ctx.beginPath();
        ctx.arc(303 - 64, cy - 122, 0.041 * w, 0, Math.PI * 2);
        ctx.strokeStyle = "#56efd3";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      const [sleeve, detail] = measurements[i];
      sleeve.label.data = "소매 ";
      sleeve.value.textContent = stats.sleeve.toLocaleString("ko") + " px";
      detail.label.data = overlap ? "옷 " : "단추 ";
      detail.value.textContent = (overlap ? stats.subject : stats.button).toLocaleString("ko") + " px";
    });
  }
  let raf;
  lab.oninput = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(render);
  };
  scenes.forEach((button, i) => {
    button.onclick = () => choose(Boolean(i));
  });
  choose(overlap);
}
