// Interactive research figure. Both panels use the editor's actual rasterizer.
// These fixed sample landmarks are deliberately easy to inspect and reproduce.
import { compareWall } from "./wall.js?v=715";
import { compareLap } from "./lap.js?v=715";
import { comparePalm } from "./palm.js?v=715";
import { compareOverlap, compareTracking, sequence } from "./overlap.js?v=715";
import { locate, regionsFor } from "../regions.js?v=715";
import { reshape, warpManual } from "../renderer.js?v=715";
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
  const control = lab.querySelector("#labStrength");
  const step = lab.querySelector("#labFrame");
  step.max = sequence.length;
  const jitterHint = lab.querySelector(".jitterHint");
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
  const views = {
    pin: {
      titles: titles.map((title) => title.textContent),
      fields: [
        ["소매", "sleeve"],
        ["단추", "button"],
      ],
      run: compare,
      x: 64,
      y: 122,
    },
    pair: {
      titles: ["중심 거리만", "소매도 보호"],
      fields: [
        ["소매", "sleeve"],
        ["옷", "subject"],
      ],
      run: compareOverlap,
      x: 26,
      y: 145,
    },
    palm: {
      titles: ["손목까지만", "손끝도 보호"],
      fields: [
        ["장갑", "glove"],
        ["재킷", "jacket"],
      ],
      run: comparePalm,
      x: 92,
      y: 216,
      zoom: true,
    },
    lap: {
      titles: ["다리 메쉬", "손·소매 보호"],
      fields: [
        ["소매", "sleeve"],
        ["장갑", "glove"],
      ],
      run: compareLap,
      x: 68,
      y: 312,
      zoom: true,
    },
    wall: {
      titles: ["기존 보호", "줄눈 보호"],
      fields: [
        ["겹친 선", "copies"],
        ["옷 폭", "span"],
      ],
      run: compareWall,
      x: 80,
      y: 215,
      zoom: true,
    },
  };
  views.jitter = {
    ...views.pair,
    titles: ["한 장씩 판정", "연속 추적"],
    x: 102,
    y: 218,
    zoom: true,
    run() {
      const index = Number(step.value) - 1;
      const { confidence, time } = sequence[index];
      const info = time + " ms · 관절 신뢰도 " + confidence + " · 허리 폭 −45";
      lab.querySelector("output[for=labFrame]").textContent = step.value + "/" + step.max;
      step.setAttribute("aria-valuetext", step.value + "번째 프레임 · " + info);
      jitterHint.textContent = info;
      return compareTracking(index);
    },
  };
  let view;
  function choose(name) {
    view = Object.hasOwn(views, name) ? views[name] : views.pin;
    scenes.forEach((button) => {
      button.setAttribute("aria-pressed", String(views[button.dataset.scene] === view));
    });
    lab.querySelector(".testPin").hidden = view !== views.pin;
    lab.querySelector("#widthLabel").textContent = view === views.lap ? "허벅지 폭" : "허리 폭";
    lab.querySelector(".lapHint").hidden = view !== views.lap;
    lab.querySelector(".palmHint").hidden = view !== views.palm;
    lab.querySelector(".armHint").hidden = view !== views.pair;
    lab.querySelector(".wallHint").hidden = view !== views.wall;
    control.parentElement.hidden = view === views.jitter;
    step.parentElement.hidden = jitterHint.hidden = view !== views.jitter;
    titles.forEach((title, i) => {
      title.textContent = view.titles[i];
      panels[i].setAttribute("aria-label", title.textContent + " 결과");
      panels[i].width = view.zoom ? 176 : 352;
      panels[i].height = view.zoom ? 147 : 294;
    });
    render();
  }
  function render() {
    const both = view.run(Number(control.value), pin.checked);
    lab.querySelector("output[for=labStrength]").textContent = control.value;
    panels.forEach((panel, i) => {
      const { frame, stats } = both[i];
      const ctx = panel.getContext("2d");
      ctx.putImageData(new ImageData(frame.data, w, h), -view.x, -view.y);
      if (view === views.pin && i && pin.checked) {
        ctx.beginPath();
        ctx.arc(303 - view.x, cy - view.y, 0.041 * w, 0, Math.PI * 2);
        ctx.strokeStyle = "#56efd3";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      view.fields.forEach(([title, key], j) => {
        const line = measurements[i][j];
        line.label.data = title + " ";
        line.value.textContent = stats[key].toLocaleString("ko") + " px";
      });
    });
  }
  let raf;
  lab.oninput = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(render);
  };
  scenes.forEach((button) => {
    button.onclick = () => choose(button.dataset.scene);
  });
  choose(new URLSearchParams(location.search).get("scene"));
}
