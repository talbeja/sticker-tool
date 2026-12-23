import test from "node:test";
import assert from "node:assert/strict";
import { inspectImage } from "../src/imageHeader.ts";
import { crc32 } from "node:zlib";

// ---- fixture builders (no image encoder dependency) ----

function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let pos = 0;
  for (const part of parts) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

const copy = bytes => Uint8Array.from(bytes);

function ascii(text) {
  return Uint8Array.from(text, ch => ch.charCodeAt(0));
}

const bytes = (...values) => Uint8Array.from(values);
const u16be = v => bytes((v >>> 8) & 0xff, v & 0xff);
const u32be = v => bytes((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
const u32le = v => bytes(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);

function tiffOrientation(orientations, { bigEndian = false } = {}) {
  const list = Array.isArray(orientations) ? orientations : [orientations];
  const u16 = v => bigEndian ? u16be(v) : bytes(v & 0xff, (v >>> 8) & 0xff);
  const u32 = v => bigEndian ? u32be(v) : u32le(v);
  const entries = list.map(value => concat(
    u16(0x0112), u16(3), u32(1), u16(value), bytes(0, 0),
  ));
  return concat(
    ascii(bigEndian ? "MM" : "II"), u16(42), u32(8),
    u16(list.length), ...entries, u32(0),
  );
}

function pngChunk(type, data = new Uint8Array()) {
  const body = concat(ascii(type), data);
  return concat(u32be(data.length), body, u32be(crc32(body)));
}

function pngFixture({ width = 40, height = 30, colorType = 6, bitDepth = 8, chunks = [] } = {}) {
  const ihdr = concat(u32be(width), u32be(height), bytes(bitDepth, colorType, 0, 0, 0));
  return concat(
    bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
    pngChunk("IHDR", ihdr),
    ...chunks,
    pngChunk("IDAT", bytes(0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01)),
    pngChunk("IEND"),
  );
}

function exifApp1(tiff) {
  const payload = concat(ascii("Exif\0\0"), tiff);
  return concat(bytes(0xff, 0xe1), u16be(payload.length + 2), payload);
}

function jpegFixture({
  width = 40,
  height = 30,
  tiff = null,
  extraApp1 = [],
  sofMarker = 0xc0,
  entropy = bytes(0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56),
} = {}) {
  const sof = concat(
    bytes(0xff, sofMarker), u16be(11), bytes(8), u16be(height), u16be(width),
    bytes(1, 1, 0x11, 0),
  );
  const sos = concat(bytes(0xff, 0xda), u16be(8), bytes(1, 1, 0, 0, 0x3f, 0));
  const parts = [bytes(0xff, 0xd8)];
  if (tiff) parts.push(exifApp1(tiff));
  for (const extra of extraApp1) parts.push(extra);
  parts.push(sof, sos, entropy, bytes(0xff, 0xd9));
  return concat(...parts);
}

function riffChunk(fourcc, data) {
  const pad = data.length & 1 ? bytes(0) : new Uint8Array();
  return concat(ascii(fourcc), u32le(data.length), data, pad);
}

function webpFixture(chunks) {
  const body = concat(...chunks);
  return concat(ascii("RIFF"), u32le(4 + body.length), ascii("WEBP"), body);
}

function vp8lChunk(width, height, { alpha = false } = {}) {
  const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14) | ((alpha ? 1 : 0) << 28);
  return riffChunk("VP8L", concat(bytes(0x2f), u32le(bits)));
}

function vp8Chunk(width, height, { partition = bytes(0xaa, 0xbb) } = {}) {
  const tag = (partition.length << 5) | (1 << 4);
  return riffChunk("VP8 ", concat(
    u32le(tag).subarray(0, 3), bytes(0x9d, 0x01, 0x2a),
    Uint8Array.of(width & 0xff, (width >>> 8) & 0x3f, height & 0xff, (height >>> 8) & 0x3f),
    partition,
  ));
}

function vp8xData(flags, width, height) {
  const w = width - 1;
  const h = height - 1;
  return bytes(
    flags, 0, 0, 0,
    w & 0xff, (w >>> 8) & 0xff, (w >>> 16) & 0xff,
    h & 0xff, (h >>> 8) & 0xff, (h >>> 16) & 0xff,
  );
}

function extendedWebp({ flags, width, height, image = vp8lChunk(width, height), extras = [] }) {
  return webpFixture([riffChunk("VP8X", vp8xData(flags, width, height)), image, ...extras]);
}

function exifChunk(tiff, prefix = false) {
  return riffChunk("EXIF", concat(prefix ? ascii("Exif\0\0") : new Uint8Array(), tiff));
}

function rejects(fn) {
  assert.throws(fn, Error);
}

// ---- JPEG ----

test("JPEG returns raw dimensions plus original orientation and neutralizes owned bytes", () => {
  const original = jpegFixture({ width: 40, height: 20, tiff: tiffOrientation(6) });
  const originalSnapshot = copy(original);
  const working = copy(original);
  assert.deepEqual(inspectImage(working), { width: 40, height: 20, orientation: 6, format: "jpeg" });
  assert.deepEqual(original, originalSnapshot, "only the supplied buffer is mutated");
  assert.equal(working.length, original.length);
  assert.notDeepEqual(working, original, "orientation metadata was rewritten in place");
  assert.deepEqual(inspectImage(working), { width: 40, height: 20, orientation: 1, format: "jpeg" });
});

test("JPEG defaults orientation to 1 and reads big-endian EXIF", () => {
  const plain = jpegFixture({ width: 64, height: 32 });
  assert.deepEqual(inspectImage(plain), { width: 64, height: 32, orientation: 1, format: "jpeg" });
  const big = jpegFixture({ width: 10, height: 8, tiff: tiffOrientation(3, { bigEndian: true }) });
  assert.deepEqual(inspectImage(big), { width: 10, height: 8, orientation: 3, format: "jpeg" });
  assert.deepEqual(inspectImage(big), { width: 10, height: 8, orientation: 1, format: "jpeg" });
  const progressive = jpegFixture({ width: 12, height: 6, sofMarker: 0xc2 });
  assert.deepEqual(inspectImage(progressive), { width: 12, height: 6, orientation: 1, format: "jpeg" });
});

test("JPEG mirrored square keeps raw dimensions and neutralizes orientation to 1", () => {
  for (const orientation of [2, 4, 5, 7]) {
    const working = jpegFixture({ width: 32, height: 32, tiff: tiffOrientation(orientation) });
    assert.deepEqual(inspectImage(working), { width: 32, height: 32, orientation, format: "jpeg" });
    assert.deepEqual(inspectImage(working), { width: 32, height: 32, orientation: 1, format: "jpeg" });
  }
});

test("JPEG rejects malformed, truncated and ambiguous metadata", () => {
  const valid = jpegFixture({ width: 20, height: 10, tiff: tiffOrientation(6) });
  const bad = copy(valid);
  bad[bad.length - 2] = 0x00;
  rejects(() => inspectImage(bad));
  rejects(() => inspectImage(valid.slice(0, valid.length - 1)));
  rejects(() => inspectImage(valid.slice(0, 10)));
  rejects(() => inspectImage(concat(valid, bytes(0x00))));
  rejects(() => inspectImage(bytes(0xff, 0xd8)));
  rejects(() => inspectImage(jpegFixture({ tiff: tiffOrientation(0) })));
  rejects(() => inspectImage(jpegFixture({ tiff: tiffOrientation(9) })));
  rejects(() => inspectImage(jpegFixture({ tiff: tiffOrientation([6, 3]) })));
  rejects(() => inspectImage(jpegFixture({
    tiff: tiffOrientation(6),
    extraApp1: [exifApp1(tiffOrientation(3))],
  })));
  rejects(() => inspectImage(jpegFixture({ width: 0 })));
  rejects(() => inspectImage(jpegFixture({ entropy: bytes() })));
  const brokenLength = copy(valid);
  brokenLength[5] = 0xff;
  rejects(() => inspectImage(brokenLength));
});

test("invalid input is not mutated on rejection", () => {
  const invalid = jpegFixture({ tiff: tiffOrientation(9) });
  const before = copy(invalid);
  rejects(() => inspectImage(invalid));
  assert.deepEqual(invalid, before);
});

// ---- PNG ----

test("PNG returns dimensions and orientation, neutralizing eXIf and repairing CRC", () => {
  const original = pngFixture({ width: 48, height: 24, chunks: [pngChunk("eXIf", tiffOrientation(6))] });
  const originalSnapshot = copy(original);
  const working = copy(original);
  assert.deepEqual(inspectImage(working), { width: 48, height: 24, orientation: 6, format: "png" });
  assert.deepEqual(original, originalSnapshot);
  assert.equal(working.length, original.length);
  // Re-inspection validates the rewritten chunk CRC and sees orientation 1.
  assert.deepEqual(inspectImage(working), { width: 48, height: 24, orientation: 1, format: "png" });

  const plain = pngFixture({ width: 7, height: 5, colorType: 2 });
  assert.deepEqual(inspectImage(plain), { width: 7, height: 5, orientation: 1, format: "png" });
  const prefixed = pngFixture({
    chunks: [pngChunk("eXIf", concat(ascii("Exif\0\0"), tiffOrientation(8, { bigEndian: true })))],
  });
  assert.equal(inspectImage(prefixed).orientation, 8);
  assert.equal(inspectImage(prefixed).orientation, 1);
});

test("PNG mirrored square neutralization leaves a valid, self-consistent chunk", () => {
  const working = pngFixture({ width: 32, height: 32, chunks: [pngChunk("eXIf", tiffOrientation(5))] });
  assert.deepEqual(inspectImage(working), { width: 32, height: 32, orientation: 5, format: "png" });
  assert.deepEqual(inspectImage(working), { width: 32, height: 32, orientation: 1, format: "png" });
  const corrupted = copy(working);
  const at = Buffer.from(corrupted).indexOf("eXIf");
  corrupted[at + 4] ^= 0xff;
  rejects(() => inspectImage(corrupted));
});

test("PNG rejects animation, malformed chunks, truncation and ambiguous metadata", () => {
  const base = pngFixture({ width: 20, height: 10 });
  rejects(() => inspectImage(base.slice(0, 12)));
  rejects(() => inspectImage(base.slice(0, base.length - 3)));
  rejects(() => inspectImage(concat(base, bytes(0))));
  rejects(() => inspectImage(pngFixture({ chunks: [pngChunk("acTL", bytes(0, 0, 0, 0, 0, 1, 0, 0))] })));
  rejects(() => inspectImage(pngFixture({ chunks: [pngChunk("fcTL", bytes(0, 0, 0, 0, 0, 0, 0, 0))] })));
  rejects(() => inspectImage(pngFixture({ chunks: [
    pngChunk("eXIf", tiffOrientation(6)), pngChunk("eXIf", tiffOrientation(1)),
  ] })));
  rejects(() => inspectImage(pngFixture({ chunks: [pngChunk("eXIf", tiffOrientation([6, 1]))] })));
  rejects(() => inspectImage(pngFixture({ chunks: [pngChunk("eXIf", tiffOrientation(0))] })));
  rejects(() => inspectImage(pngFixture({ width: 0 })));
  rejects(() => inspectImage(pngFixture({ colorType: 6, bitDepth: 4 })));
  rejects(() => inspectImage(pngFixture({ chunks: [pngChunk("PLTE", bytes(1, 2, 3))], colorType: 0 })));
  rejects(() => inspectImage(pngFixture({ chunks: [pngChunk("XXXX", bytes(1))] })));
  const badCrc = copy(base);
  badCrc[badCrc.length - 1] ^= 0xff;
  rejects(() => inspectImage(badCrc));
  const ihdr = concat(u32be(4), u32be(4), bytes(8, 6, 0, 0, 0));
  const sig = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  const split = concat(
    sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", bytes(1)),
    pngChunk("tEXt", ascii("a\0b")), pngChunk("IDAT", bytes(2)), pngChunk("IEND"),
  );
  rejects(() => inspectImage(split));
  rejects(() => inspectImage(concat(sig, pngChunk("IHDR", ihdr), pngChunk("IEND"))));
});

// ---- WebP ----

test("WebP inspects static VP8L, VP8 and VP8X+EXIF containers", () => {
  assert.deepEqual(inspectImage(webpFixture([vp8lChunk(17, 9)])),
    { width: 17, height: 9, orientation: 1, format: "webp" });
  assert.deepEqual(inspectImage(webpFixture([vp8Chunk(30, 20)])),
    { width: 30, height: 20, orientation: 1, format: "webp" });
  const withExif = extendedWebp({ flags: 0x08, width: 16, height: 12, extras: [exifChunk(tiffOrientation(6))] });
  const before = copy(withExif);
  assert.deepEqual(inspectImage(withExif), { width: 16, height: 12, orientation: 6, format: "webp" });
  assert.equal(withExif.length, before.length);
  assert.notDeepEqual(withExif, before);
  assert.deepEqual(inspectImage(withExif), { width: 16, height: 12, orientation: 1, format: "webp" });
  const prefixed = extendedWebp({
    flags: 0x08, width: 5, height: 4,
    extras: [exifChunk(tiffOrientation(8, { bigEndian: true }), true)],
  });
  assert.equal(inspectImage(prefixed).orientation, 8);
  assert.equal(inspectImage(prefixed).orientation, 1);
});

test("WebP accepts static alpha and mirrored-square neutralization", () => {
  const alph = riffChunk("ALPH", bytes(0x00, 0xff));
  const lossyAlpha = webpFixture([
    riffChunk("VP8X", vp8xData(0x10, 30, 20)), alph, vp8Chunk(30, 20),
  ]);
  assert.deepEqual(inspectImage(lossyAlpha), { width: 30, height: 20, orientation: 1, format: "webp" });
  const losslessAlpha = extendedWebp({
    flags: 0x10, width: 12, height: 7, image: vp8lChunk(12, 7, { alpha: true }),
  });
  assert.deepEqual(inspectImage(losslessAlpha), { width: 12, height: 7, orientation: 1, format: "webp" });

  const working = extendedWebp({
    flags: 0x08, width: 24, height: 24,
    extras: [exifChunk(tiffOrientation(5))],
  });
  assert.deepEqual(inspectImage(working), { width: 24, height: 24, orientation: 5, format: "webp" });
  assert.deepEqual(inspectImage(working), { width: 24, height: 24, orientation: 1, format: "webp" });
});

test("WebP rejects animation, malformed containers and ambiguous metadata", () => {
  const valid = extendedWebp({ flags: 0x08, width: 16, height: 12, extras: [exifChunk(tiffOrientation(6))] });
  rejects(() => inspectImage(valid.slice(0, valid.length - 1)));
  rejects(() => inspectImage(valid.slice(0, 11)));
  rejects(() => inspectImage(concat(valid, bytes(0))));
  rejects(() => inspectImage(extendedWebp({ flags: 0x02, width: 16, height: 12 })));
  rejects(() => inspectImage(webpFixture([
    riffChunk("VP8X", vp8xData(0x02, 16, 12)),
    riffChunk("ANIM", bytes(0, 0, 0, 0, 0, 0)),
    vp8lChunk(16, 12),
  ])));
  rejects(() => inspectImage(webpFixture([riffChunk("ANMF", bytes(0, 0))])));
  rejects(() => inspectImage(extendedWebp({
    flags: 0x08, width: 16, height: 12,
    extras: [exifChunk(tiffOrientation(6)), exifChunk(tiffOrientation(1))],
  })));
  rejects(() => inspectImage(extendedWebp({
    flags: 0x08, width: 16, height: 12, extras: [exifChunk(tiffOrientation([6, 1]))],
  })));
  rejects(() => inspectImage(extendedWebp({
    flags: 0x08, width: 16, height: 12, extras: [exifChunk(tiffOrientation(9))],
  })));
  rejects(() => inspectImage(webpFixture([
    riffChunk("VP8X", vp8xData(0, 16, 12)), vp8lChunk(15, 12),
  ])));
  rejects(() => inspectImage(extendedWebp({ flags: 0x08, width: 16, height: 12 })));
  rejects(() => inspectImage(extendedWebp({
    flags: 0, width: 16, height: 12, extras: [exifChunk(tiffOrientation(6))],
  })));
  rejects(() => inspectImage(extendedWebp({
    flags: 0, width: 12, height: 7, image: vp8lChunk(12, 7, { alpha: true }),
  })));
  rejects(() => inspectImage(webpFixture([riffChunk("VP8X", vp8xData(0, 16, 12))])));
  rejects(() => inspectImage(webpFixture([vp8lChunk(4, 4), vp8lChunk(4, 4)])));
  rejects(() => inspectImage(webpFixture([riffChunk("VP8L", bytes(0x2e, 0, 0, 0, 0))])));
  rejects(() => inspectImage(webpFixture([riffChunk("VP8L", bytes(0x2f, 0, 0, 0, 0x20))])));
  rejects(() => inspectImage(webpFixture([riffChunk("VP8 ", bytes(1, 0, 0, 0x9d, 1, 0x2a, 1, 0, 1, 0))])));
  const badRiff = copy(webpFixture([vp8lChunk(4, 4)]));
  new DataView(badRiff.buffer).setUint32(4, badRiff.length + 10, true);
  rejects(() => inspectImage(badRiff));
  rejects(() => inspectImage(webpFixture([riffChunk("JUNK", bytes(1, 2))])));
  rejects(() => inspectImage(webpFixture([])));
});

// ---- unsupported ----

test("rejects empty, arbitrary, truncated and unsupported inputs", () => {
  rejects(() => inspectImage(new Uint8Array()));
  rejects(() => inspectImage(ascii("not an image at all")));
  rejects(() => inspectImage(ascii("GIF89a")));
  rejects(() => inspectImage(ascii("RIFF")));
  rejects(() => inspectImage(ascii("RIFF\0\0\0\0WAVE")));
  rejects(() => inspectImage(bytes(0x89, 0x50, 0x4e)));
  assert.throws(() => inspectImage("nope"), Error);
});
