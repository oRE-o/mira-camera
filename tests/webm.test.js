import { test } from "node:test";
import assert from "node:assert/strict";
import { withWebmDuration } from "../docs/webm.js";

// Tiny EBML fixtures. The cluster body is an opaque byte sequence, not a movie.
const root = "1a45dfa3874282847765626d";
const stream = "1853806701ffffffffffffff";
const tags = "4d80844d6972615741844d697261";
const scale = "2ad7b1830f4240";
const payload = "1654ae6b82ae801f43b675ffe78100a38881000080448988ff";
const hex = (s) => Buffer.from(s, "hex");
const webm = (data) => new Blob([data], { type: "video/webm" });
const read = async (file) => Buffer.from(await file.arrayBuffer());

function sample(fields = scale + tags, prefix = root + stream, tail = payload) {
  const size = (128 + fields.length / 2).toString(16);
  return webm(hex(prefix + "1549a966" + size + fields + tail));
}

test("a live WebM receives exactly one duration, retaining tracks, timestamps and frame data", async () => {
  const original = sample();
  const result = await withWebmDuration(original, 1250.5);
  assert.equal(result.size, original.size + 11);
  assert.equal(result.type, "video/webm");
  const duration = Buffer.alloc(8);
  duration.writeDoubleBE(1250.5);
  const expected = sample(scale + tags + "448988" + duration.toString("hex"));
  assert.deepEqual(await read(result), await read(expected));
  assert.equal(await withWebmDuration(result, 9000), result);
});

test("duration uses the actual timestamp scale, including a one-byte unknown segment size", async () => {
  const source = sample(tags + "2ad7b18307a120", root + "18538067ff");
  const result = await read(await withWebmDuration(source, 33.25));
  const field = result.indexOf(hex("448988"));
  assert.ok(field > 0);
  assert.equal(result.readDoubleBE(field + 3), 66.5);
});

test("skip non-streaming, indexed, checksummed, unsupported, truncated or already timed data", async () => {
  const source = await read(sample());
  for (const file of [
    new Blob([source], { type: "video/mp4" }),
    sample(scale + tags, root + "18538067c0"),
    sample(scale + tags, root + stream + "114d9b7480"),
    sample(scale + tags, root + stream, "1654ae6b801c53bb6b80" + payload),
    sample(scale + tags + "bf8400000000"),
    sample(scale + tags + "44898440a00000"),
    sample(scale + scale),
    sample("2ad7b18100"),
    sample("2ad7b1ff"),
    sample(tags),
    sample(scale + "4d80eb" + "00".repeat(107)),
    webm(source.subarray(0, 31)),
    webm(new Uint8Array(128)),
  ]) {
    assert.equal(await withWebmDuration(file, 450), file);
  }
  const file = sample();
  for (const ms of [0, -10, NaN, Infinity, Number.MAX_VALUE]) {
    assert.equal(await withWebmDuration(file, ms), file);
  }
});

test("only read the prefix and preserve the original clip if storage cannot supply it", async () => {
  const source = webm(new Blob([await read(sample()), new Uint8Array(900000)]));
  const calls = [];
  source.slice = (start, end) => {
    calls.push([start, end]);
    return Blob.prototype.slice.call(source, start, end);
  };
  const result = await withWebmDuration(source, 100);
  assert.equal(result.size, source.size + 11);
  assert.deepEqual(calls, [
    [0, 2048],
    [hex(root + stream + "1549a96680" + scale + tags).length, undefined],
  ]);
  source.slice = () => {
    throw Error("unavailable");
  };
  assert.equal(await withWebmDuration(source, 100), source);
});
