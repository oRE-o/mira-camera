// Built-in contacts are generated from small radial colour palettes.
// Only these identifiers (and no user textures) can travel in a preset.
export const lenses = {
  frost: ["서리", "#508eb5", "#cbebfc"],
  amber: ["호박색", "#a06432", "#ffdf89"],
  violet: ["보랏빛", "#64429f", "#e6baff"],
  ruby: ["루비", "#aa2046", "#ffb99b"],
};
const cache = new Map();
export function lensTexture(id) {
  if (cache.has(id)) return cache.get(id);
  if (!Object.hasOwn(lenses, id)) return;
  const [, color, light] = lenses[id];
  const tile = document.createElement("canvas");
  tile.width = tile.height = 192;
  const ctx = tile.getContext("2d");
  ctx.translate(96, 96);
  const field = ctx.createRadialGradient(0, 0, 0, 0, 0, 96);
  field.addColorStop(0, "#090517");
  field.addColorStop(0.31, "#130d18");
  field.addColorStop(0.4, light);
  field.addColorStop(0.52, color);
  field.addColorStop(0.72, light);
  field.addColorStop(0.91, color);
  field.addColorStop(1, "#1c1827");
  ctx.fillStyle = field;
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.fill();
  let seed = 57;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 480; i++) {
    ctx.rotate(Math.PI / 240);
    ctx.lineWidth = 0.5 + random() * 2;
    ctx.strokeStyle = ["#110e2380", "#251e3880", "#ffffff50", color][i % 4];
    ctx.beginPath();
    ctx.moveTo(31 + random() * 31, 0);
    ctx.quadraticCurveTo(64, random() * 8 - 4, 68 + random() * 25, 0);
    ctx.stroke();
  }
  const glint = ctx.createRadialGradient(-28, -29, 0, -28, -29, 19);
  glint.addColorStop(0, "#ffffffe8");
  glint.addColorStop(0.48, "#ffffffba");
  glint.addColorStop(1, "#ffffff00");
  ctx.fillStyle = glint;
  ctx.fillRect(-48, -49, 40, 40);
  cache.set(id, tile);
  return tile;
}

export function localLenses() {
  return [...cache.keys()].filter((id) => !Object.hasOwn(lenses, id));
}
let generation = 0;
export function forgetLenses() {
  generation++;
  for (const id of localLenses()) cache.delete(id);
}

let key = 0;
export async function importLens(file) {
  const session = generation;
  const bad = "정사각형 PNG 렌즈를 선택해 주세요.";
  if (localLenses().length >= 16) throw Error("렌즈는 한 번에 16개까지 열 수 있어요.");
  const view = new DataView(await file.slice(0, 24).arrayBuffer());
  if (
    file.size > 3 * 1024 ** 2 ||
    view.byteLength < 24 ||
    view.getUint32(0) !== 0x89504e47 ||
    view.getUint32(4) !== 0x0d0a1a0a ||
    view.getUint32(12) !== 0x49484452 ||
    view.getUint32(16) !== view.getUint32(20) ||
    view.getUint32(16) > 1024 ||
    view.getUint32(16) < 32
  )
    throw Error(bad);
  const image = new Image();
  image.src = URL.createObjectURL(file.slice(0, file.size, "image/png"));
  try {
    await image.decode();
    if (image.width !== image.height || image.width > 1024) throw Error(bad);
    const tile = document.createElement("canvas");
    const n = Math.min(256, image.width);
    tile.width = tile.height = n;
    const ctx = tile.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, n, n);
    // Trim symmetric transparent padding, e.g. on an Effect House Eye Color tile.
    const data = ctx.getImageData(0, 0, n, n).data;
    let pad = n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        if (data[(y * n + x) * 4 + 3] > 24) pad = Math.min(pad, y, x, n - 1 - y, n - 1 - x);
    if (pad > n * 0.35) throw Error(bad);
    const cut = document.createElement("canvas");
    cut.width = cut.height = n;
    const c = cut.getContext("2d");
    c.beginPath();
    c.arc(n / 2, n / 2, n / 2, 0, 2 * Math.PI);
    c.clip();
    c.drawImage(tile, pad, pad, n - 2 * pad, n - 2 * pad, 0, 0, n, n);
    if (session !== generation || localLenses().length >= 16) throw Error(bad);
    const id = "local" + ++key;
    cache.set(id, cut);
    return id;
  } catch {
    throw Error(bad);
  } finally {
    URL.revokeObjectURL(image.src);
  }
}

// This runs before the deformation mesh. The eyelid clip and the texture
// are subsequently resampled together with the eye, even during a blink.
export function drawContacts(ctx, map, settings, w, h) {
  if (!settings?.iris || !map?.eyes) return;
  let image;
  for (const eye of map.eyes) {
    const iris = eye.rig?.iris;
    if (!iris?.lid || iris.openness <= 0.17) continue;
    const radius = iris.radius * w * 1.05;
    if (radius < 1.25) continue;
    image ??= lensTexture(settings.lens);
    if (!image) return;
    ctx.save();
    ctx.beginPath();
    for (const [x, y] of iris.lid) ctx.lineTo(x * w, y * w);
    ctx.closePath();
    ctx.clip();
    ctx.translate(eye.x * w, eye.y * h);
    ctx.rotate(eye.angle);
    ctx.translate(iris.x * w, iris.y * w);
    ctx.globalAlpha = (settings.iris / 100) * Math.min(1, (iris.openness - 0.17) * 3.4);
    ctx.drawImage(image, -radius, -radius, 2 * radius, 2 * radius);
    ctx.restore();
  }
}
