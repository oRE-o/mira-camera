import { safeName } from "./color.js?v=900";

const invalid = "PNG·JPG 색상표를 확인해 주세요.";
const wrongSize = "512×512 타일 또는 3D LUT 스트립을 선택해 주세요.";

// Tiles advance in blue, from left to right and then top to bottom.
// An ordinary photograph must never become a stored color table.
export function layout(width, height) {
  const size = Math.round(Math.cbrt(width * height));
  if (![16, 32, 64].includes(size) || size ** 3 !== width * height || width % size || height % size)
    throw Error(wrongSize);
  return { size, columns: width / size };
}

// Check actual header dimensions before asking the browser to allocate pixels.
// Some effect exports contain a JPEG stream with a .png filename.
export function lutHeader(view) {
  if (
    view.byteLength >= 24 &&
    view.getUint32(0) === 0x89504e47 &&
    view.getUint32(4) === 0x0d0a1a0a &&
    view.getUint32(8) === 13 &&
    view.getUint32(12) === 0x49484452
  ) {
    layout(view.getUint32(16), view.getUint32(20));
    return "image/png";
  }
  if (view.byteLength >= 4 && view.getUint16(0) === 0xffd8) {
    for (let p = 2; p + 8 < view.byteLength && view.getUint8(p) === 255; ) {
      const marker = view.getUint8(++p);
      if (marker === 255) continue;
      if (marker === 0xda || marker === 0xd9) break;
      const length = view.getUint16(++p);
      if (length < 2 || p + length > view.byteLength) break;
      if (marker >= 0xc0 && marker <= 0xc2 && length >= 8) {
        layout(view.getUint16(p + 5), view.getUint16(p + 3));
        return "image/jpeg";
      }
      p += length;
    }
  }
  throw Error(invalid);
}

export function unpackLut({ data, width, height }, name) {
  const { size: n, columns } = layout(width, height);
  if (data.length !== 4 * n ** 3) throw Error(invalid);
  const table = new Uint8Array(3 * n ** 3);
  let k = 0;
  for (let b = 0; b < n; b++) {
    const tile = (Math.floor(b / columns) * width + (b % columns)) * n;
    for (let g = 0; g < n; g++) {
      let pos = (tile + g * width) * 4;
      for (let r = 0; r < n; r++, pos += 4) {
        if (data[pos + 3] !== 255) throw Error(invalid);
        table[k++] = data[pos];
        table[k++] = data[pos + 1];
        table[k++] = data[pos + 2];
      }
    }
  }
  // A LUT has smooth changes between slices and repeats the same two
  // in-tile axes. A 512px photo usually changes abruptly between slices.
  // Check topology rather than RGB signs so monochrome and hue swaps work.
  let across = 0,
    jump = 0;
  const row = n * 3,
    plane = n * row,
    span = n - 1;
  for (let b = 0; b < n; b++) {
    const base = b * plane;
    for (let i = 0; i < n; i++) {
      const left = base + i * row,
        top = base + i * 3;
      for (let c = 0; c < 3; c++) {
        across += Math.abs(table[left + c] - table[left + span * 3 + c]);
        across += Math.abs(table[top + c] - table[top + span * row + c]);
      }
    }
  }
  for (let i = plane; i < table.length; i++) jump += Math.abs(table[i] - table[i - plane]);
  if (across < n * n * 48 || jump > across * 5) throw Error(invalid);
  return { name: safeName(name), table, size: n };
}

export async function imageLut(file) {
  if (file.size > 4 * 1024 * 1024) throw Error(invalid);
  const type = lutHeader(new DataView(await file.arrayBuffer()));
  const blob = file.slice(0, file.size, type);
  const name =
    file.name
      .replace(/\.[^.]*$/, "")
      .replace(/_/g, " ")
      .trim()
      .slice(0, 32) || "LUT";
  let bitmap, url;
  try {
    if (typeof createImageBitmap === "function") {
      bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none" });
    } else {
      bitmap = new Image();
      url = URL.createObjectURL(blob);
      bitmap.src = url;
      await bitmap.decode();
    }
    const { width, height } = bitmap;
    layout(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, width, height);
    canvas.width = canvas.height = 1;
    return unpackLut(pixels, name);
  } catch (err) {
    if (err.name === "Error") throw err;
    throw Error(invalid);
  } finally {
    bitmap?.close?.();
    if (url) URL.revokeObjectURL(url);
  }
}

// A short-lived worker keeps decompression and parsing out of the camera loop.
export async function effectLut(file, lens = false) {
  if (file.size > 12 * 1024 * 1024) throw Error("12 MB 이하의 파일을 선택해 주세요.");
  const unsupported = lens
    ? "이 효과에 호환되는 렌즈가 없어요."
    : "이 효과에서 지원하는 색상표를 찾지 못했어요.";
  const data = new Uint8Array(await file.arrayBuffer());
  const item = await new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./effect.worker.js?v=900", import.meta.url), { type: "module" });
    const timer = setTimeout(() => finish(null), 8000);
    function finish(result) {
      clearTimeout(timer);
      worker.terminate();
      if (result) resolve(result);
      else reject(Error(unsupported));
    }
    worker.onerror = (event) => {
      event.preventDefault();
      finish(null);
    };
    worker.onmessage = (event) => finish(event.data);
    worker.postMessage({ data, lens }, [data.buffer]);
  });
  if (item.cosmetics) return {cosmetics: item.cosmetics};
  const name = file.name.replace(/(\.tar)?\.zst$/i, "") + ".png";
  const texture = new File([item.bytes], name);
  if (lens) return texture;
  const lut = await imageLut(texture);
  if (lut.size !== 64) throw Error(unsupported);
  const contact = item.contact ? new Blob([item.contact], { type: "image/png" }) : undefined;
  return { ...lut, sampling: "step", strength: item.strength, offset: item.offset, contact };
}
