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
function channel(d, a, u, v, dx, dy, dz) {
  const low =
    (1 - dy) * (d[a] * (1 - dx) + d[a + 3] * dx) + dy * (d[a + u] * (1 - dx) + d[a + u + 3] * dx);
  const high =
    (1 - dy) * (d[a + v] * (1 - dx) + d[a + v + 3] * dx) +
    dy * (d[a + v + u] * (1 - dx) + d[a + v + u + 3] * dx);
  return low * (1 - dz) + high * dz;
}
function blueLevel(value, n, sampling) {
  if (sampling === "step") return Math.floor(value * (n - 1) / 255);
  if (sampling === "spark") return Math.floor(value * n / 256);
  return value * ((n - 1) / 255);
}
export function sample({ table: d, size: n, sampling }, r, g, b, out) {
  const step = (n - 1) / 255,
    x = r * step,
    y = g * step,
    z = blueLevel(b, n, sampling);
  const i = Math.min(n - 2, x | 0),
    j = Math.min(n - 2, y | 0),
    k = Math.min(n - 2, z | 0);
  const dx = x - i,
    dy = y - j,
    dz = z - k,
    u = n * 3,
    v = n * u;
  const a = 3 * i + u * j + v * k;
  out[0] = channel(d, a, u, v, dx, dy, dz);
  out[1] = channel(d, a + 1, u, v, dx, dy, dz);
  out[2] = channel(d, a + 2, u, v, dx, dy, dz);
}
// Only coordinate weights are reusable across frames. They depend on the
// lattice size, never on the image or even the values in the current LUT.
// Keep the fractions in double precision like the general sample() above.
let lastAxis;
function cubeAxis(size, sampling) {
  if (lastAxis?.size === size && lastAxis.sampling === sampling) return lastAxis;
  const step = (size - 1) / 255;
  const cell = new Uint8Array(256);
  const weight = new Float64Array(256);
  const blue = new Uint8Array(256), blueWeight = new Float64Array(256);
  for (let value = 0; value < 256; value++) {
    const x = value * step;
    cell[value] = Math.min(size - 2, x | 0);
    weight[value] = x - cell[value];
    const z = blueLevel(value, size, sampling);
    blue[value] = Math.min(size - 2, z | 0);
    blueWeight[value] = z - blue[value];
  }
  const row = size * 3;
  lastAxis = { size, sampling, cell, weight, blue, blueWeight, row, plane: row * size };
  return lastAxis;
}

const lookStrength = (look, intensity) =>
  intensity && (look.table || look.values?.some(Boolean)) ? intensity / 100 : 0;

// Check before reading back the canvas when there are no shape operations.
export function needsColor(look, intensity, adjust = blank, glow = 0) {
  return !!(glow || lookStrength(look, intensity) || adjust.some(Boolean));
}

// Keep channels in local numbers until the single write to the output.
// A temporary byte buffer here would round between the two color passes.
export function recolor(d, look, intensity, adjust = blank, glow = 0) {
  const values = look.values || blank;
  const cube = look.table;
  const t = lookStrength(look, intensity);
  const changes = adjust.some(Boolean);
  const light = glow * 0.000008;
  if (!t && !changes && !light) return;
  const [yr, yg, yb, k, br, bg, bb] = matrix(values);
  const [ar, ag, ab, gain, red, green, blue] = matrix(adjust);
  const grid = cube && t ? cubeAxis(look.size, look.sampling) : null;
  // Fade the scene's separate brightness correction down with its slider
  // below the authored intensity. Zero always returns the original.
  const offset = look.offset ? look.offset * 0.255 * Math.min(1, intensity / look.strength) : 0;

  const axis = d.BYTES_PER_ELEMENT === 1 ? grid : null;
  const fractional = grid && !axis ? [] : null;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i],
      g = d[i + 1],
      b = d[i + 2];
    if (t) {
      if (axis) {
        const { cell, weight, row, plane } = axis;
        const a = 3 * cell[r] + row * cell[g] + plane * axis.blue[b];
        const dx = weight[r],
          dy = weight[g],
          dz = axis.blueWeight[b];
        r += (channel(cube, a, row, plane, dx, dy, dz) - r) * t;
        g += (channel(cube, a + 1, row, plane, dx, dy, dz) - g) * t;
        b += (channel(cube, a + 2, row, plane, dx, dy, dz) - b) * t;
      } else if (fractional) {
        sample(look, r, g, b, fractional);
        r += (fractional[0] - r) * t;
        g += (fractional[1] - g) * t;
        b += (fractional[2] - b) * t;
      } else {
        const y = yr * r + yg * g + yb * b;
        r += (clamp(y + k * r + br) - r) * t;
        g += (clamp(y + k * g + bg) - g) * t;
        b += (clamp(y + k * b + bb) - b) * t;
      }
    }
    if (offset) {
      r = clamp(r + offset);
      g = clamp(g + offset);
      b = clamp(b + offset);
    }
    // The first clamp precedes mixing. A second clamp precedes glow.
    // Combining the two matrices would change clipped highlights.
    if (changes) {
      const y = ar * r + ag * g + ab * b;
      r = clamp(y + gain * r + red);
      g = clamp(y + gain * g + green);
      b = clamp(y + gain * b + blue);
    }
    if (light) {
      r += light * r * (255 - r);
      g += light * g * (255 - g);
      b += light * b * (255 - b);
    }
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }
}
