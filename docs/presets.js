import { detailFields } from "./sculpt.js?v=801";
import { safeName, parseLook, blank, builtins } from "./color.js?v=75";
import { parts, visibleWarp, shapeDefault } from "./regions.js?v=801";

export const effectLabels = {
  none: "없음",
  stars: "별빛",
  bubbles: "버블",
  light: "빛샘",
  vignette: "비네트",
};
export const beautyFields = { soft: "부드러움", glow: "광채", blush: "블러셔", glitter: "눈밑 펄" };
export const cleanBeauty = () => Object.fromEntries(Object.keys(beautyFields).map((key) => [key, 0]));
function requireValid(check) {
  if (!check) throw Error("미라 v2 프리셋의 구성이나 값이 올바르지 않아요.");
}
function fields(obj, names) {
  requireValid(
    obj &&
      typeof obj === "object" &&
      !Array.isArray(obj) &&
      Object.keys(obj).length === names.length &&
      names.every((n) => Object.hasOwn(obj, n)),
  );
}
function number(n, min = 0, max = 100) {
  requireValid(Number.isInteger(n) && n >= min && n <= max);
  return n;
}
function six(values) {
  requireValid(Array.isArray(values) && values.length === 6);
  return values.map((v, i) => number(v, i === 5 ? 0 : -100));
}
function encode(bytes) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x4000)
    text += String.fromCharCode(...bytes.subarray(i, i + 0x4000));
  return btoa(text);
}
function decode(text) {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}
function parseShapes(shapes) {
  requireValid(shapes && typeof shapes === "object" && !Array.isArray(shapes));
  const out = {};
  for (const [key, s] of Object.entries(shapes)) {
    requireValid(Object.hasOwn(parts, key));
    requireValid(s && typeof s === "object");
    const extra = detailFields(key, s);
    fields(s, ["width", "height", "radius", ...extra, ...(s.pin ? ["pin"] : [])]);
    out[key] = {
      width: number(s.width, -100),
      height: number(s.height, -100),
      radius: number(s.radius, 35, 200),
    };
    for (const field of extra) {
      const value = number(s[field], -100);
      if (value) out[key][field] = value;
    }
    if (s.pin) {
      requireValid(
        Array.isArray(s.pin) &&
          s.pin.length === 2 &&
          s.pin.every((n) => Number.isFinite(n) && n >= 0 && n <= 1),
      );
      out[key].pin = [...s.pin];
    }
  }
  return out;
}
// The tracker never enters this allowlist. Only manually placed pins may travel.
export function makePreset(name, state, base, includeShape = true) {
  const color = base.table
    ? {
        size: base.size,
        rgb: encode(new Uint8Array(base.table.buffer, base.table.byteOffset, base.table.byteLength)),
      }
    : { values: [...base.values] };
  const shapes = includeShape
    ? Object.fromEntries(Object.entries(state.shapes).filter(([, s]) => visibleWarp(s)))
    : {};
  const beauty = Object.fromEntries(Object.keys(beautyFields).map((key) => [key, state[key]]));
  return {
    format: "mira.look",
    version: 2,
    name: safeName(name),
    color,
    strength: state.strength,
    adjust: [...state.adjust],
    beauty,
    shapes: parseShapes(shapes),
    effects: { ...state.effects },
  };
}
export function parsePreset(item) {
  fields(item, ["format", "version", "name", "color", "strength", "adjust", "beauty", "shapes", "effects"]);
  requireValid(item.format === "mira.look" && item.version === 2);
  const name = safeName(item.name);
  let base;
  if (item.color?.values) {
    fields(item.color, ["values"]);
    base = { values: six(item.color.values) };
  } else {
    fields(item.color, ["size", "rgb"]);
    const { size, rgb } = item.color;
    number(size, 2, 65);
    requireValid(typeof rgb === "string" && rgb.length === size ** 3 * 16 && /^[A-Za-z0-9+/]+$/.test(rgb));
    const table = new Float32Array(decode(rgb).buffer);
    requireValid(
      table.length === size ** 3 * 3 && table.every((v) => Number.isFinite(v) && v >= 0 && v <= 255),
    );
    base = { size, table };
  }
  fields(item.beauty, Object.keys(beautyFields));
  for (const n of Object.values(item.beauty)) number(n);
  requireValid(item.effects && typeof item.effects === "object" && !Array.isArray(item.effects));
  for (const [fx, n] of Object.entries(item.effects)) {
    requireValid(fx !== "none" && Object.hasOwn(effectLabels, fx));
    number(n);
  }
  const settings = {
    strength: number(item.strength),
    adjust: six(item.adjust),
    ...item.beauty,
    shapes: parseShapes(item.shapes),
    effects: { ...item.effects },
  };
  return { ...base, name, settings };
}
export function openLook(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error("JSON 문법을 확인해 주세요.");
  }
  if (data?.version === 2) {
    parsePreset(data);
    return data;
  }
  return parseLook(text);
}
export function linkFor(item, base) {
  if (item.color.rgb) return null;
  const key = encode(new TextEncoder().encode(JSON.stringify(item)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
  return base.split("#")[0].split("?")[0] + "#look=" + key;
}
export function readLink(hash) {
  if (!hash.startsWith("#look=")) return null;
  const raw = hash.slice(6);
  if (!raw || raw.length > 8192 || !/^[A-Za-z0-9_-]+$/.test(raw))
    throw Error("프리셋 링크를 확인해 주세요.");
  const data = JSON.parse(new TextDecoder().decode(decode(raw.replaceAll("-", "+").replaceAll("_", "/"))));
  parsePreset(data);
  return data;
}
export function settingsFor(preset) {
  return structuredCloneSafe(preset.settings);
}
function structuredCloneSafe(value) {
  return JSON.parse(JSON.stringify(value));
}
export const starterPresets = [
  ["체리 스타", 0, "stars", 48, 22, 30, 39, 60, { eyes: [8, 13], jaw: [-12, 0] }],
  ["블루 아워", 3, "vignette", 42, 8, 14, 10, 48, { face: [-9, 0], shoulders: [12, 0] }],
  ["허니 빔", 8, "light", 50, 18, 12, 22, 0, {}],
  ["버블 팝", 6, "bubbles", 65, 12, 28, 31, 20, { eyes: [10, 16] }],
  [
    "밤의 기사",
    2,
    "stars",
    42,
    12,
    6,
    0,
    20,
    { face: [-9, 0], chest: [12, 0], waist: [-13, 0], thighs: [-10, 0] },
  ],
  ["시네마", 5, "vignette", 70, 0, 0, 0, 0, {}],
].map(([name, i, fx, amount, soft, glow, blush, glitter, mods], idx) => {
  const shapes = Object.fromEntries(
    Object.entries(mods).map(([key, [width, height]]) => [key, { ...shapeDefault(), width, height }]),
  );
  const item = makePreset(
    name,
    { strength: 85, adjust: blank, soft, glow, blush, glitter, shapes, effects: { [fx]: amount } },
    builtins[i],
  );
  if (idx === 4) item.effects.light = 28;
  return { ...parsePreset(item), id: "pack" + idx, cover: builtins[i].cover };
});
