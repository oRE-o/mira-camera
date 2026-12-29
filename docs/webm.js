// MediaRecorder emits a live WebM segment, often with no end time. Only
// edit the small, unindexed header produced by our canvas recorder.
// Matroska §5.1.2.9–10: https://www.rfc-editor.org/rfc/rfc9559.html
const EBML = 0x1a45dfa3;
const SEGMENT = 0x18538067;
const INFO = 0x1549a966;
const TRACKS = 0x1654ae6b;
const CLUSTER = 0x1f43b675;

// EBML variable-width integers. IDs retain the width marker. For a size,
// all payload bits set means that the length is not known yet.
function read(bytes, at, id = false) {
  const width = Math.clz32(bytes[at]) - 23;
  if (width > (id ? 4 : 8) || at + width > bytes.length) return null;
  const mask = 0xff >> width;
  let value = bytes[at] & (id ? 0xff : mask);
  let unknown = !id && value === mask;
  for (let i = 1; i < width; i++) {
    value = value * 256 + bytes[at + i];
    if (bytes[at + i] !== 0xff) unknown = false;
  }
  if (!unknown && !Number.isSafeInteger(value)) return null;
  return { value: unknown ? Infinity : value, next: at + width };
}

function element(bytes, at) {
  const id = read(bytes, at, true);
  const size = id && read(bytes, id.next);
  if (!size) return null;
  return { id: id.value, sizeAt: id.next, start: size.next, end: size.next + size.value };
}

function header(bytes) {
  const root = element(bytes, 0);
  if (root?.id !== EBML) return;
  const segment = element(bytes, root.end);
  if (segment?.id !== SEGMENT || segment.end !== Infinity) return;
  const info = element(bytes, segment.start);
  if (info?.id !== INFO || info.start !== info.sizeAt + 1 || info.end > bytes.length) return;
  const tracks = element(bytes, info.end);
  if (tracks?.id !== TRACKS || element(bytes, tracks.end)?.id !== CLUSTER) return;

  let scale;
  for (let at = info.start; at < info.end; ) {
    const field = element(bytes, at);
    if (!field || field.end > info.end) return;
    if (field.id === 0x2ad7b1) {
      if (scale !== undefined || field.end - field.start > 6) return;
      scale = 0;
      for (let i = field.start; i < field.end; i++) scale = scale * 256 + bytes[i];
    } else if (field.id !== 0x4d80 && field.id !== 0x5741) {
      // Leave existing Duration, checksums and unfamiliar layouts untouched.
      return;
    }
    at = field.end;
  }
  if (scale > 0) return { ...info, scale };
}

export async function withWebmDuration(blob, elapsedMs) {
  if (blob.type !== "video/webm" || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return blob;
  try {
    const bytes = new Uint8Array(await blob.slice(0, 2048).arrayBuffer());
    const info = header(bytes);
    if (!info) return blob;
    const duration = new Uint8Array(11);
    duration.set([0x44, 0x89, 0x88]);
    const ticks = (elapsedMs * 1e6) / info.scale;
    if (!Number.isFinite(ticks)) return blob;
    new DataView(duration.buffer).setFloat64(3, ticks);
    const size = info.end - info.start + duration.length;
    if (size >= 127) return blob;
    bytes[info.sizeAt] = 0x80 | size;
    // Keep every encoded frame and timestamp. The payload is a slice, not
    // a second recording-sized ArrayBuffer on the phone.
    return new Blob([bytes.subarray(0, info.end), duration, blob.slice(info.end)], { type: blob.type });
  } catch {
    return blob;
  }
}
