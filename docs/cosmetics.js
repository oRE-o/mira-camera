// Texture handles stay in this tab. The renderer receives only a short id.
const styles = new Map();
let serial = 0,
  epoch = 0;
export const activeMakeup = () => [...styles.keys()].at(-1);
export function forgetMakeup() {
  epoch++;
  styles.clear();
}
async function bitmap(bytes, w, h) {
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
  try {
    await img.decode();
    if (img.naturalWidth !== w || img.naturalHeight !== h) throw Error("image");
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, w, h);
    canvas.width = canvas.height = 1;
    return data;
  } finally {
    URL.revokeObjectURL(img.src);
  }
}
async function material(layer, w, h) {
  const data = await bitmap(layer.image, w, h);
  const alpha = await bitmap(layer.opacity, w, h);
  const mask = layer.mask ? await bitmap(layer.mask, w, h) : null;
  for (let p = 0; p < data.length; p += 4) {
    // Some authoring versions duplicate opacity in the diffuse alpha.
    // Do not square it or attenuate fine eyelashes twice.
    data[p + 3] = Math.min(data[p + 3], alpha[p]) * (mask ? mask[p] / 255 : 1);
  }
  return { data, w, h };
}
export async function registerMakeup(layers) {
  const session = epoch;
  try {
    const lashes = await material(layers.lashes, 400, 200);
    const lipTint = await material(layers.lipTint, 230, 115);
    if (epoch !== session) return null;
    for (const [id, prior] of styles) {
      if (
        lashes.data.every((v, i) => v === prior.lashes.data[i]) &&
        lipTint.data.every((v, i) => v === prior.lipTint.data[i])
      )
        return id;
    }
    const id = "paint" + ++serial;
    if (styles.size < 8) {
      styles.set(id, { lashes, lipTint });
      return id;
    }
  } catch {
    throw Error("이 메이크업을 열 수 없어요.");
  }
  throw Error("메이크업은 한 번에 8개까지 열 수 있어요.");
}

// Each vertex has a position in output pixels and a UV in texture pixels.
// Rasterize with half-open edges to avoid drawing semi-transparent seams twice.
export function paintTriangle(frame, texture, mix, a, b, c) {
  const [x, y, u, v] = a,
    dx = b[0] - x,
    dy = b[1] - y,
    ex = c[0] - x,
    ey = c[1] - y;
  const det = dx * ey - dy * ex;
  if (!Number.isFinite(det) || Math.abs(det) < 0.001) return;
  const minX = Math.max(0, Math.floor(Math.min(x, b[0], c[0]))),
    maxX = Math.min(frame.width, Math.ceil(Math.max(x, b[0], c[0]))),
    minY = Math.max(0, Math.floor(Math.min(y, b[1], c[1]))),
    maxY = Math.min(frame.height, Math.ceil(Math.max(y, b[1], c[1])));
  const { w, h, data } = texture,
    out = frame.data;
  const inclusive = (x, y) => dySign(y) > 0 || (y === 0 && dySign(x) < 0);
  const dySign = (z) => (det > 0 ? z : -z);
  const ab = inclusive(dx, dy),
    bc = inclusive(ex - dx, ey - dy),
    ca = inclusive(-ex, -ey);
  for (let py = minY; py < maxY; py++)
    for (let px = minX; px < maxX; px++) {
      const tx = px + 0.5 - x,
        ty = py + 0.5 - y;
      const r = (tx * ey - ty * ex) / det,
        s = (dx * ty - dy * tx) / det,
        q = 1 - r - s;
      if (r < 0 || s < 0 || q < 0 || (r === 0 && !ca) || (s === 0 && !ab) || (q === 0 && !bc)) continue;
      const fx = u * q + b[2] * r + c[2] * s,
        fy = v * q + b[3] * r + c[3] * s;
      const ix = Math.floor(fx),
        iy = Math.floor(fy);
      if (ix < 0 || ix >= w - 1 || iy < 0 || iy >= h - 1) continue;
      const k = 4 * (iy * w + ix),
        j = k + 4 * w;
      const l = fx - ix,
        t = fy - iy;
      const z0 = data[k + 3] * (1 - l) * (1 - t),
        z1 = data[k + 7] * l * (1 - t),
        z2 = data[j + 3] * (1 - l) * t,
        z3 = data[j + 7] * l * t;
      const alpha = z0 + z1 + z2 + z3;
      if (!alpha) continue;
      const p = (px + py * frame.width) * 4;
      let amount = mix,
        light = 1;
      if (a.length > 4) {
        // Soften both lip contours and retain fine shadows on the skin.
        const d = a[4] * q + b[4] * r + c[4] * s;
        const edge = Math.min(1, d * 4.4, (1 - d) * 4.4);
        amount *= edge * edge * (3 - 2 * edge);
        light = 0.48 + (out[p] + 2 * out[p + 1] + out[p + 2]) / 1050;
      }
      for (let m = 0; m < 3; m++) {
        const rgb = data[k + m] * z0 + data[k + m + 4] * z1 + data[j + m] * z2 + data[j + m + 4] * z3;
        out[p + m] += ((rgb * light - alpha * out[p + m]) * amount) / 255;
      }
    }
}
function strip(frame, texture, mix, top, bottom) {
  for (let i = 1; i < top.length; i++) {
    paintTriangle(frame, texture, mix, top[i - 1], top[i], bottom[i - 1]);
    paintTriangle(frame, texture, mix, top[i], bottom[i], bottom[i - 1]);
  }
}

// The inner contour deliberately leaves the teeth and open mouth untouched.
const lipRows = [
  [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291],
  [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308],
  [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308],
  [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291],
];
export function lipMesh(face, aspect) {
  if (
    !face ||
    !lipRows.every((row) =>
      row.every((i) => Number.isFinite(face[i]?.[0]) && Number.isFinite(face[i]?.[1])),
    )
  )
    return;
  return lipRows.map((row) => row.map((i) => [face[i][0], face[i][1] / aspect]));
}
const lipX = [43, 53, 69, 83, 97, 115, 133, 147, 161, 177, 187];
const lipY = [
  [46, 34, 25, 19, 15, 21, 15, 19, 25, 34, 46],
  [46, 47, 48, 47, 47, 49, 47, 47, 48, 47, 46],
  [46, 47, 52, 56, 57, 57, 57, 56, 52, 47, 46],
  [46, 63, 83, 91, 97, 99, 97, 91, 83, 63, 46],
];
export function tintMouth(frame, texture, mix, rows) {
  if (!rows || !mix) return;
  const v = rows.map((row, i) =>
    row.map(([x, y], j) => [x * frame.width, y * frame.width, lipX[j], lipY[i][j], i % 2]),
  );
  const width = Math.hypot(v[0][10][0] - v[0][0][0], v[0][10][1] - v[0][0][1]);
  if (width < 6 || width > frame.width * 0.85) return;
  strip(frame, texture, mix, v[0], v[1]);
  strip(frame, texture, mix, v[2], v[3]);
}

// Each eye follows its own upper and lower margins. Two extra columns
// extend the outer lashes beyond the corners without crossing the iris.
export function tintLids(frame, texture, mix, eye) {
  const { iris, outward } = eye.rig || {};
  if (!iris?.lid || iris.openness <= 0.17 || !mix) return;
  const side = frame.width;
  const rim = iris.lid.map(([x, y]) => [x * side, y * side]);
  const right = rim[0][0] > rim[8][0];
  const first = right ? 8 : 0;
  const from = rim[first],
    to = rim[8 - first],
    dx = to[0] - from[0],
    dy = to[1] - from[1];
  const span = Math.hypot(dx, dy);
  if (span < 5 || span > side * 0.48) return;
  const reverse = outward > 0;
  const strength = mix * Math.min(1, (iris.openness - 0.17) * 3.4);
  for (const upper of [true, false]) {
    const srcY = upper
      ? [105, 102, 96, 92, 90, 90, 92, 97, 105]
      : [105, 111, 116, 119, 119, 118, 116, 112, 105];
    const outer = [],
      inner = [];
    for (let j = -1; j <= 9; j++) {
      const k = Math.max(0, Math.min(8, j)),
        i = right ? 8 - k : k;
      const pt = rim[upper ? (16 - i) % 16 : i];
      const x = pt[0] + (j - k) * dx * 0.39,
        y = pt[1] + (j - k) * dy * 0.39;
      const u = reverse ? 400 - (61 + (8 - j) * 10) : 61 + j * 10;
      const v = srcY[reverse ? 8 - k : k];
      const spread = upper ? -0.51 : 0.31;
      inner.push([x, y, u, v]);
      outer.push([x - dy * spread, y + dx * spread, u, v + 80 * spread]);
    }
    strip(frame, texture, strength, outer, inner);
  }
}
export function applyMakeup(pixels, map, settings) {
  if (!settings?.paint || (!settings.lashes && !settings.lipTint)) return;
  const style = styles.get(settings.paint);
  if (!style) return;
  if (settings.lipTint && !settings.maskAssist && map?.lips?.[0]?.rig?.contour)
    tintMouth(pixels(), style.lipTint, settings.lipTint / 100, map.lips[0].rig.contour);
  if (settings.lashes)
    for (const eye of map?.eyes || []) tintLids(pixels(), style.lashes, settings.lashes / 100, eye);
}
