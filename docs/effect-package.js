// Data-only import of the colour stage in a single FilterV2 scene.
// Never extract paths to disk, load a model or evaluate package scripts.
const fail = () => {
  throw Error("unsupported package");
};
const text = new TextDecoder("latin1");
const maxSize = 32 * 1024 ** 2;

export function frameSize(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (view.getUint32(0, true) !== 0xfd2fb528) fail();
  const header = data[4],
    count = header >>> 6;
  const single = (header & 32) !== 0;
  if (header & 0x1b || count === 3 || (!single && !count)) fail();
  const field = single ? 5 : 6;
  if (!single && data[5] > 120) fail();
  const size =
    count === 2 ? view.getUint32(field, true) : count === 1 ? view.getUint16(field, true) + 256 : data[5];
  if (size < 1024 || size > maxSize || size % 512) fail();
  // Only a single frame, with a declared output size. Do not follow an
  // attacker-controlled second frame or an unbounded number of empty blocks.
  let offset = field + (1 << count);
  for (let i = 0; i < 4096; i++) {
    if (offset + 3 > data.length) fail();
    const block = data[offset] | (data[offset + 1] << 8) | (data[offset + 2] << 16);
    const type = (block >> 1) & 3;
    if (type === 3 || block >>> 3 > 131072) fail();
    offset += 3 + (type === 1 ? 1 : block >>> 3);
    if (block & 1) {
      if (offset + (header & 4 ? 4 : 0) !== data.length) fail();
      return size;
    }
  }
  fail();
}

function readTar(bytes) {
  const files = new Map();
  const field = (i, n) => text.decode(bytes.subarray(i, i + n)).split("\0")[0];
  let p = 0;
  for (let i = 0; i < 4096 && p + 512 <= bytes.length; i++) {
    const name = field(p, 100);
    if (!name) return files;
    const octal = field(p + 124, 12).trim();
    if (!/^[0-7]+$/.test(octal)) fail();
    const size = Number.parseInt(octal, 8);
    const kind = bytes[p + 156];
    let sum = 0;
    for (let j = 0; j < 512; j++) sum += j >= 148 && j < 156 ? 32 : bytes[p + j];
    if (sum !== Number.parseInt(field(p + 148, 8), 8)) fail();
    p += 512;
    if (size > bytes.length - p) fail();
    if (
      (kind === 0 || kind === 48) &&
      /^AmazingFeature\/(main\.scene|texture\/[\w.-]+\.(png|jpe?g))$/i.test(name)
    ) {
      if (files.has(name)) fail();
      files.set(name, bytes.subarray(p, p + size));
    }
    p += Math.ceil(size / 512) * 512;
  }
  fail();
}

export function sceneLut(bytes, lens = false) {
  const files = readTar(bytes);
  const scene = files.get("AmazingFeature/main.scene");
  if (!scene || scene.length > 2 ** 20) fail();
  const s = text.decode(scene);
  const name = lens ? "eyeTexture" : "lutTexture";
  const start = s.indexOf(name);
  if (start < 0 || start !== s.lastIndexOf(name) || !s.includes(lens ? "EyeColor" : "FilterV2")) fail();
  const view = new DataView(scene.buffer, scene.byteOffset, scene.byteLength);
  const len = view.getUint32(start + 30, true);
  const tail = start + 34 + len;
  const path = s.slice(start + 34, tail);
  if (len > 92 || !/^texture\/[\w.-]+\.(png|jpe?g)$/i.test(path)) fail();
  const image = files.get("AmazingFeature/" + path);
  if (!image) fail();
  if (lens) return { bytes: image.slice() };
  const begin = s.lastIndexOf("FilterV2", start),
    stop = s.indexOf("FilterV2", tail);
  if (begin < 0 || stop < 0 || stop - begin > 2048) fail();
  const field = (name) => {
    const pos = s.indexOf(name, begin);
    return pos < begin || pos >= stop ? -1 : pos;
  };
  const lut = field("lutEnabled");
  if (lut < 0 || scene[lut + 18] !== 1) fail();
  const read = (name, fallback) => {
    const pos = field(name);
    if (pos < 0) return fallback;
    const end = pos + name.length;
    if (view.getUint32(end + 4, true) !== 5) return fallback;
    const value = view.getFloat64(end + 8, true);
    if (!Number.isFinite(value) || Math.abs(value) > 1) fail();
    return value;
  };
  const strength = Math.round(100 * read("intensity", 1));
  if (strength < 1) fail();
  const color = field("colorCorrEnabled");
  const offset = color >= 0 && scene[color + 24] === 1 ? Math.round(1000 * read("brightness", 0)) : 0;
  return { bytes: image.slice(), strength, offset };
}
