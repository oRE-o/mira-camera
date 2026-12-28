// All matrix inputs/outputs are display-referred sRGB bytes.
// Order is part of Mira Look v1. See format.md for the interchange contract.
export const keys = ["brightness", "contrast", "saturation", "warmth", "tint", "fade"];
export const blank = [0, 0, 0, 0, 0, 0];
export const builtins = [
  ["Rosy", "셀피", [5, -3, 8, -2, 10, 4]],
  ["Daisy", "셀피", [7, 8, 20, 13, -5, 5]],
  ["Lilac", "코스튬", [6, -5, -6, -23, 18, 11]],
  ["Neon", "코스튬", [-11, 23, 36, -35, -8, 4]],
  ["Peach", "셀피", [8, -8, 10, 38, 12, 10]],
  ["Noir", "필름", [1, 28, -100, 0, 0, 5]],
  ["Soda", "셀피", [12, 9, 16, -21, -13, 2]],
  ["Flash", "필름", [2, 35, 26, 11, 6, 0]],
  ["Honey", "필름", [6, 14, -14, 49, -6, 9]],
  ["Orbit", "코스튬", [2, 18, 28, -3, 23, 0]],
  ["Muse", "필름", [5, 15, -36, 0, -6, 20]],
  ["Eclipse", "코스튬", [-19, 26, 10, -23, 7, 8]],
].map(([name, group, values], i) => ({
  name,
  group,
  values,
  id: "l" + i,
  cover: i < 9 ? "look" + i : ["lilac", "royal", "nocturne"][i - 9],
}));

export function safeName(value) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value.length > 32 ||
    /[\p{Cc}<>\u202a-\u202e\u2066-\u2069]/u.test(value)
  )
    throw Error("이름은 특수 기호 없이 1~32자로 입력해 주세요.");
  return value.trim();
}
export function recipe(name, values) {
  return { format: "mira.look", version: 1, name: safeName(name), values: [...values] };
}
export function parseLook(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw Error("JSON 문법을 확인해 주세요.");
  }
  if (
    !data ||
    data.format !== "mira.look" ||
    data.version !== 1 ||
    Object.keys(data).length !== 4 ||
    !Array.isArray(data.values) ||
    data.values.length !== 6 ||
    data.values.some((v, i) => !Number.isInteger(v) || v > 100 || v < (i === 5 ? 0 : -100))
  ) {
    throw Error("미라 v1 색 설정 파일인지 확인해 주세요.");
  }
  return recipe(data.name, data.values);
}

export function parseCube(text) {
  let size = 0,
    index = 0,
    table,
    title = "My LUT";
  const seen = new Set();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split("#")[0].trim();
    if (!line) continue;
    const [tag, ...parts] = line.split(/\s+/);
    const valid = parts.every((p) => Number.isFinite(Number(p)));
    if (["TITLE", "LUT_3D_SIZE", "DOMAIN_MIN", "DOMAIN_MAX"].includes(tag)) {
      if (seen.has(tag) || index) throw Error("CUBE 머리말이 중복되거나 순서가 다릅니다.");
      seen.add(tag);
      if (tag === "TITLE") title = safeName(line.slice(5).trim().replace(/^"|"$/g, "").slice(0, 32));
      else if (tag === "LUT_3D_SIZE") {
        size = Number(parts[0]);
        if (parts.length !== 1 || !Number.isInteger(size) || size < 2 || size > 65)
          throw Error("2~65 크기의 3D LUT만 읽을 수 있어요.");
        table = new Float32Array(3 * size ** 3);
      } else if (parts.length !== 3 || parts.some((v) => Number(v) !== (tag === "DOMAIN_MIN" ? 0 : 1)))
        throw Error("입력 범위 0~1만 지원합니다.");
    } else {
      if (!table || index >= table.length || parts.length !== 2 || !valid)
        throw Error("3D CUBE의 형식과 행 수를 확인해 주세요.");
      for (const token of [tag, ...parts]) {
        const v = Number(token);
        if (!Number.isFinite(v) || v < 0 || v > 1) throw Error("색상표 값은 0~1 사이여야 합니다.");
        table[index++] = 255 * v;
      }
    }
  }
  if (!table || index !== table.length) throw Error("색상표의 행 수가 부족합니다.");
  return { name: title, size, table };
}

const clamp = (x) => Math.min(255, Math.max(0, x));
export function matrix([b, c, s, w, t, f]) {
  const k = 1 + c * 0.008,
    sat = 1 + s * 0.01,
    fade = 1 - f * 0.006;
  const base = (128 * (1 - k) + b * 1.15) * fade + f * 0.95;
  const l = k * fade * (1 - sat),
    a = k * fade * sat;
  return [
    l * 0.2126,
    l * 0.7152,
    l * 0.0722,
    a,
    base + w * 0.66 + t * 0.28,
    base - t * 0.58,
    base - w * 0.83 + t * 0.35,
  ];
}
export function grade(r, g, b, m, out) {
  const y = m[0] * r + m[1] * g + m[2] * b;
  out[0] = clamp(y + m[3] * r + m[4]);
  out[1] = clamp(y + m[3] * g + m[5]);
  out[2] = clamp(y + m[3] * b + m[6]);
}
export function toCube(look, size = 17) {
  const header = [
    'TITLE "' + safeName(look.name).replace(/["#]/g, " ") + '"',
    "LUT_3D_SIZE " + size,
    "DOMAIN_MIN 0 0 0",
    "DOMAIN_MAX 1 1 1",
  ];
  const m = matrix(look.values),
    p = [],
    step = 255 / (size - 1);
  for (let b = 0; b < size; b++)
    for (let g = 0; g < size; g++)
      for (let r = 0; r < size; r++) {
        grade(r * step, g * step, b * step, m, p);
        header.push(p.map((v) => (v / 255).toFixed(6)).join(" "));
      }
  return header.join("\n") + "\n";
}
// CUBE's fastest-changing coordinate is red.
export function sample({ table: d, size: n }, r, g, b, out) {
  const step = (n - 1) / 255,
    x = r * step,
    y = g * step,
    z = b * step;
  const i = Math.min(n - 2, x | 0),
    j = Math.min(n - 2, y | 0),
    k = Math.min(n - 2, z | 0);
  const dx = x - i,
    dy = y - j,
    dz = z - k,
    u = n * 3,
    v = n * u;
  let a = 3 * i + u * j + v * k;
  for (let c = 0; c < 3; c++, a++) {
    const low =
      (1 - dy) * (d[a] * (1 - dx) + d[a + 3] * dx) + dy * (d[a + u] * (1 - dx) + d[a + u + 3] * dx);
    const high =
      (1 - dy) * (d[a + v] * (1 - dx) + d[a + v + 3] * dx) +
      dy * (d[a + v + u] * (1 - dx) + d[a + v + u + 3] * dx);
    out[c] = low * (1 - dz) + high * dz;
  }
}
export function recolor(d, look, intensity, adjust = [0, 0, 0, 0, 0, 0], glow = 0) {
  const m = matrix(look.values || blank),
    q = matrix(adjust);
  const p = [],
    t = intensity / 100;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i],
      g = d[i + 1],
      b = d[i + 2];
    if (look.table) sample(look, r, g, b, p);
    else grade(r, g, b, m, p);
    grade(r + (p[0] - r) * t, g + (p[1] - g) * t, b + (p[2] - b) * t, q, p);
    for (let c = 0; c < 3; c++) d[i + c] = p[c] + glow * 0.000008 * p[c] * (255 - p[c]);
  }
}
