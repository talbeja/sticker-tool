/**
 * Header inspection for static JPEG, PNG and WebP bytes.
 *
 * `inspectImage` validates the container and EXIF orientation, then neutralizes
 * EXIF orientation to 1 in place in the supplied (owned, temporary) bytes so
 * platform decoders cannot apply orientation a second time. It returns the
 * orientation that was present before neutralization.
 */

export function inspectImage(bytes: Uint8Array): {
  width: number;
  height: number;
  orientation: number;
  format: "jpeg" | "png" | "webp";
} {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const result = starts(bytes, 0, "RIFF")
    ? inspectWebp(bytes, dv)
    : bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8
      ? inspectJpeg(bytes, dv)
      : bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 &&
          bytes[2] === 0x4e && bytes[3] === 0x47
        ? inspectPng(bytes, dv)
        : fail("Unsupported image format");

  if (result.edit && result.orientation !== 1) {
    const { edit } = result;
    dv.setUint16(edit.offset, 1, edit.little);
    if (edit.pngChunk) {
      const crcOffset = edit.pngChunk.start + 8 + edit.pngChunk.length;
      dv.setUint32(crcOffset, crc32(bytes, edit.pngChunk.start + 4, crcOffset), false);
    }
  }
  return {
    width: result.width,
    height: result.height,
    orientation: result.orientation,
    format: result.format,
  };
}

type Format = "jpeg" | "png" | "webp";
interface Edit {
  offset: number;
  little: boolean;
  pngChunk?: { start: number; length: number };
}
interface Inspected {
  width: number;
  height: number;
  orientation: number;
  format: Format;
  edit: Edit | null;
}

function fail(message: string): never {
  throw new Error(message);
}

function need(condition: boolean, message: string): asserts condition {
  if (!condition) fail(message);
}

function starts(bytes: Uint8Array, offset: number, text: string): boolean {
  if (offset < 0 || offset + text.length > bytes.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function u24le(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Find EXIF orientation (tag 0x0112) in the first IFD of a TIFF block. */
function tiffOrientation(bytes: Uint8Array, dv: DataView, base: number, end: number): Edit & { orientation: number } | null {
  need(end - base >= 8, "Truncated EXIF header");
  const little = bytes[base] === 0x49 && bytes[base + 1] === 0x49;
  const big = bytes[base] === 0x4d && bytes[base + 1] === 0x4d;
  need(little || big, "Invalid EXIF byte order");
  const u16 = (offset: number) => dv.getUint16(offset, little);
  const u32 = (offset: number) => dv.getUint32(offset, little);
  need(u16(base + 2) === 42, "Invalid EXIF TIFF magic");
  const ifdOffset = u32(base + 4);
  need(ifdOffset >= 8, "Invalid EXIF IFD offset");
  const ifd = base + ifdOffset;
  need(ifd + 2 <= end, "Truncated EXIF IFD");
  const count = u16(ifd);
  const entries = ifd + 2;
  need(entries + count * 12 + 4 <= end, "Truncated EXIF IFD entries");
  let found: (Edit & { orientation: number }) | null = null;
  for (let i = 0; i < count; i++) {
    const entry = entries + i * 12;
    if (u16(entry) !== 0x0112) continue;
    need(!found, "Ambiguous duplicate EXIF orientation");
    need(u16(entry + 2) === 3 && u32(entry + 4) === 1, "Invalid EXIF orientation field");
    const orientation = u16(entry + 8);
    need(orientation >= 1 && orientation <= 8, "Invalid EXIF orientation");
    found = { orientation, offset: entry + 8, little };
  }
  return found;
}

// ---------- JPEG ----------

function parseJpegExif(bytes: Uint8Array, dv: DataView, start: number, end: number): Edit & { orientation: number } | null {
  need(end - start >= 14, "Truncated JPEG EXIF segment");
  return tiffOrientation(bytes, dv, start + 6, end);
}

function jpegSof(marker: number): boolean {
  return (marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) ||
    (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf);
}

function inspectJpeg(bytes: Uint8Array, dv: DataView): Inspected {
  const len = bytes.length;
  let pos = 2;
  let width = 0, height = 0, orientation = 1;
  let sawSof = false, sawSos = false, sawEoi = false, sawExif = false;
  let components: Set<number> | null = null;
  let edit: Edit | null = null;

  while (pos < len) {
    need(bytes[pos] === 0xff, "Expected JPEG marker");
    while (pos < len && bytes[pos] === 0xff) pos++;
    need(pos < len, "Truncated JPEG marker");
    const marker = bytes[pos++];
    if (marker === 0xd9) {
      need(pos === len, "Unexpected bytes after JPEG EOI");
      sawEoi = true;
      break;
    }
    need(marker !== 0x00 && marker !== 0xd8, "Invalid JPEG marker");
    need(!(marker >= 0xd0 && marker <= 0xd7), "JPEG restart marker outside scan");
    if (marker === 0x01) continue;

    need(pos + 2 <= len, "Truncated JPEG segment length");
    const length = dv.getUint16(pos, false);
    need(length >= 2, "Invalid JPEG segment length");
    const end = pos + length;
    need(end <= len, "Truncated JPEG segment");
    const start = pos + 2;

    if (jpegSof(marker)) {
      need(!sawSof && !sawSos, "Ambiguous JPEG frame structure");
      need(length >= 8, "Truncated JPEG SOF");
      const precision = bytes[start];
      const h = dv.getUint16(start + 1, false);
      const w = dv.getUint16(start + 3, false);
      const n = bytes[start + 5];
      need(n >= 1 && n <= 4 && length === 8 + 3 * n, "Invalid JPEG SOF");
      need(precision === 8 || precision === 12 || precision === 16, "Invalid JPEG precision");
      need(w > 0 && h > 0, "Invalid JPEG dimensions");
      const ids = new Set<number>();
      for (let i = 0; i < n; i++) {
        const p = start + 6 + i * 3;
        const id = bytes[p], sampling = bytes[p + 1], quant = bytes[p + 2];
        const hs = sampling >> 4, vs = sampling & 0x0f;
        need(!ids.has(id), "Invalid JPEG component");
        need(hs >= 1 && hs <= 4 && vs >= 1 && vs <= 4 && quant <= 3, "Invalid JPEG component parameters");
        ids.add(id);
      }
      sawSof = true;
      width = w;
      height = h;
      components = ids;
    } else if (marker === 0xda) {
      need(sawSof && components !== null, "JPEG scan before frame header");
      const n = bytes[start];
      need(n >= 1 && n <= 4 && length === 6 + 2 * n, "Invalid JPEG scan header");
      for (let i = 0; i < n; i++) {
        need(components.has(bytes[start + 1 + i * 2]), "JPEG scan references unknown component");
      }
      sawSos = true;
      pos = scanJpegEntropy(bytes, end);
      need(pos > end, "Empty JPEG scan");
      continue;
    } else if (marker === 0xe1 && end - start >= 6 && starts(bytes, start, "Exif\0\0")) {
      need(!sawExif, "Ambiguous multiple JPEG EXIF segments");
      sawExif = true;
      const parsed = parseJpegExif(bytes, dv, start, end);
      if (parsed) {
        orientation = parsed.orientation;
        edit = parsed;
      }
    }
    pos = end;
  }

  need(sawEoi, "Truncated JPEG: missing EOI");
  need(sawSof, "JPEG missing frame header");
  need(sawSos, "JPEG missing scan data");
  return { width, height, orientation, format: "jpeg", edit };
}

function scanJpegEntropy(bytes: Uint8Array, pos: number): number {
  const len = bytes.length;
  while (pos < len) {
    if (bytes[pos] !== 0xff) {
      pos++;
      continue;
    }
    let next = pos + 1;
    need(next < len, "Truncated JPEG entropy data");
    while (next < len && bytes[next] === 0xff) next++;
    need(next < len, "Truncated JPEG entropy data");
    const marker = bytes[next];
    if (marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
      pos = next + 1;
      continue;
    }
    return next - 1;
  }
  fail("Truncated JPEG entropy data");
}

// ---------- PNG ----------

function inspectPng(bytes: Uint8Array, dv: DataView): Inspected {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  need(bytes.length >= 8, "Truncated PNG signature");
  need(signature.every((b, i) => bytes[i] === b), "Invalid PNG signature");

  let pos = 8;
  let width = 0, height = 0, colorType = -1, orientation = 1;
  let sawIhdr = false, sawPlte = false, sawIdat = false, idatClosed = false;
  let sawIend = false, sawExif = false;
  let edit: Edit | null = null;

  while (pos < bytes.length) {
    need(pos + 8 <= bytes.length, "Truncated PNG chunk header");
    const start = pos;
    const length = dv.getUint32(start, false);
    need(length <= 0x7fffffff, "Invalid PNG chunk length");
    const dataStart = start + 8;
    const dataEnd = dataStart + length;
    need(dataEnd + 4 <= bytes.length, "Truncated PNG chunk");
    const crcOffset = dataEnd;
    for (let i = 4; i < 8; i++) {
      const b = bytes[start + i];
      need((b >= 0x41 && b <= 0x5a) || (b >= 0x61 && b <= 0x7a), "Invalid PNG chunk type");
    }
    need((bytes[start + 6] & 0x20) === 0, "Invalid PNG reserved type bit");
    need(dv.getUint32(crcOffset, false) === crc32(bytes, start + 4, crcOffset), "PNG CRC mismatch");
    const end = crcOffset + 4;
    const type = String.fromCharCode(bytes[start + 4], bytes[start + 5], bytes[start + 6], bytes[start + 7]);

    if (type === "acTL" || type === "fcTL" || type === "fdAT") fail("Animated PNG is not supported");
    if (type === "IHDR") {
      need(!sawIhdr && start === 8 && length === 13, "Invalid PNG IHDR");
      const w = dv.getUint32(dataStart, false);
      const h = dv.getUint32(dataStart + 4, false);
      const depth = bytes[dataStart + 8];
      const ct = bytes[dataStart + 9];
      need(w > 0 && h > 0 && w <= 0x7fffffff && h <= 0x7fffffff, "Invalid PNG dimensions");
      const depths = ct === 0 ? [1, 2, 4, 8, 16]
        : ct === 2 || ct === 4 || ct === 6 ? [8, 16]
        : ct === 3 ? [1, 2, 4, 8] : [];
      need(depths.includes(depth), "Invalid PNG color type or bit depth");
      need(bytes[dataStart + 10] === 0 && bytes[dataStart + 11] === 0 && bytes[dataStart + 12] <= 1,
        "Unsupported PNG compression, filter or interlace");
      sawIhdr = true;
      width = w;
      height = h;
      colorType = ct;
    } else if (type === "PLTE") {
      need(sawIhdr && !sawPlte && !sawIdat, "Invalid PNG PLTE placement");
      need(colorType !== 0 && colorType !== 4, "PNG PLTE not allowed for grayscale");
      need(length >= 3 && length <= 768 && length % 3 === 0, "Invalid PNG PLTE length");
      sawPlte = true;
    } else if (type === "IDAT") {
      need(sawIhdr && !idatClosed, "Invalid PNG IDAT placement");
      need(colorType !== 3 || sawPlte, "Indexed PNG missing PLTE");
      sawIdat = true;
    } else {
      if (sawIdat) idatClosed = true;
      if (type === "IEND") {
        need(length === 0 && sawIhdr && sawIdat, "Invalid PNG IEND");
        need(end === bytes.length, "Unexpected bytes after PNG IEND");
        sawIend = true;
        pos = end;
        break;
      } else if (type === "eXIf") {
        need(!sawExif, "Ambiguous multiple PNG eXIf chunks");
        sawExif = true;
        const tiffStart = length >= 6 && starts(bytes, dataStart, "Exif\0\0") ? dataStart + 6 : dataStart;
        need(tiffStart + 8 <= dataEnd, "Truncated PNG eXIf chunk");
        const parsed = tiffOrientation(bytes, dv, tiffStart, dataEnd);
        if (parsed) {
          orientation = parsed.orientation;
          edit = { ...parsed, pngChunk: { start, length } };
        }
      } else {
        const critical = bytes[start + 4] >= 0x41 && bytes[start + 4] <= 0x5a;
        need(!critical, "Unsupported critical PNG chunk");
      }
    }
    pos = end;
  }
  need(sawIend, "Truncated PNG: missing IEND");
  return { width, height, orientation, format: "png", edit };
}

// ---------- WebP ----------

function inspectWebp(bytes: Uint8Array, dv: DataView): Inspected {
  need(bytes.length >= 12, "Truncated WebP header");
  need(starts(bytes, 8, "WEBP"), "Unsupported RIFF format");
  const riffSize = dv.getUint32(4, true);
  need(riffSize + 8 <= bytes.length, "Truncated WebP RIFF payload");
  need(riffSize + 8 === bytes.length, "Unexpected bytes after WebP RIFF payload");

  let pos = 12, chunks = 0;
  let vp8x: { flags: number; width: number; height: number } | null = null;
  let image: { kind: "vp8" | "vp8l"; width: number; height: number; alpha: boolean } | null = null;
  let alphaChunk = false, iccp = false, exif = false, xmp = false;
  let orientation = 1;
  let edit: Edit | null = null;

  while (pos < bytes.length) {
    need(pos + 8 <= bytes.length, "Truncated WebP chunk header");
    const start = pos;
    for (let i = 0; i < 4; i++) need(bytes[start + i] >= 0x20 && bytes[start + i] <= 0x7e, "Invalid WebP chunk type");
    const size = dv.getUint32(start + 4, true);
    const dataStart = start + 8;
    const dataEnd = dataStart + size;
    const end = dataEnd + (size & 1);
    need(end <= bytes.length, "Truncated WebP chunk");
    const type = String.fromCharCode(bytes[start], bytes[start + 1], bytes[start + 2], bytes[start + 3]);

    if (type === "ANIM" || type === "ANMF") fail("Animated WebP is not supported");
    if (type === "VP8X") {
      need(!vp8x && chunks === 0 && size === 10, "Invalid WebP VP8X");
      const flags = bytes[dataStart];
      need((flags & 0x02) === 0, "Animated WebP is not supported");
      need((flags & 0xc1) === 0, "Invalid WebP VP8X flags");
      need(bytes[dataStart + 1] === 0 && bytes[dataStart + 2] === 0 && bytes[dataStart + 3] === 0,
        "Invalid WebP VP8X reserved bytes");
      vp8x = { flags, width: 1 + u24le(bytes, dataStart + 4), height: 1 + u24le(bytes, dataStart + 7) };
    } else if (type === "VP8 ") {
      need(!image && size >= 10, "Invalid WebP VP8 chunk");
      const tag = dv.getUint32(start + 8, true) & 0xffffff;
      need((tag & 1) === 0, "WebP VP8 is not a keyframe");
      need(bytes[dataStart + 3] === 0x9d && bytes[dataStart + 4] === 0x01 && bytes[dataStart + 5] === 0x2a,
        "Invalid WebP VP8 start code");
      const w = dv.getUint16(dataStart + 6, true) & 0x3fff;
      const h = dv.getUint16(dataStart + 8, true) & 0x3fff;
      need(w > 0 && h > 0, "Invalid WebP VP8 dimensions");
      need(10 + (tag >>> 5) <= size, "Truncated WebP VP8 partition");
      image = { kind: "vp8", width: w, height: h, alpha: false };
    } else if (type === "VP8L") {
      need(!image && size >= 5, "Invalid WebP VP8L chunk");
      need(bytes[dataStart] === 0x2f, "Invalid WebP VP8L signature");
      const bits = dv.getUint32(dataStart + 1, true);
      need((bits >>> 29) === 0, "Unsupported WebP VP8L version");
      image = {
        kind: "vp8l",
        width: (bits & 0x3fff) + 1,
        height: ((bits >>> 14) & 0x3fff) + 1,
        alpha: ((bits >>> 28) & 1) !== 0,
      };
    } else if (type === "ALPH") {
      need(vp8x !== null && !alphaChunk && size >= 1, "Invalid WebP ALPH chunk");
      need((bytes[dataStart] & 0xe0) === 0 && (bytes[dataStart] & 3) <= 1, "Unsupported WebP ALPH flags");
      alphaChunk = true;
    } else if (type === "ICCP" || type === "XMP " || type === "EXIF") {
      need(vp8x !== null && size > 0, "WebP metadata requires VP8X");
      if (type === "EXIF") {
        need(!exif, "Ambiguous multiple WebP EXIF chunks");
        exif = true;
        let tiffStart = dataStart;
        if (size >= 6 && starts(bytes, dataStart, "Exif\0\0")) tiffStart += 6;
        else need(!(size >= 4 && starts(bytes, dataStart, "Exif")), "Invalid WebP EXIF identifier");
        need(tiffStart + 8 <= dataEnd, "Truncated WebP EXIF chunk");
        const parsed = tiffOrientation(bytes, dv, tiffStart, dataEnd);
        if (parsed) {
          orientation = parsed.orientation;
          edit = parsed;
        }
      } else if (type === "ICCP") {
        need(!iccp, "Duplicate WebP ICCP chunk");
        iccp = true;
      } else {
        need(!xmp, "Duplicate WebP XMP chunk");
        xmp = true;
      }
    } else {
      fail("Unsupported WebP chunk");
    }
    chunks++;
    pos = end;
  }

  need(image !== null, "WebP missing image bitstream");
  need(!(image.kind === "vp8l" && alphaChunk), "Lossless WebP must not contain ALPH");
  if (vp8x) {
    need(vp8x.width === image.width && vp8x.height === image.height, "WebP canvas does not match image");
    need(((vp8x.flags & 0x20) !== 0) === iccp && ((vp8x.flags & 0x08) !== 0) === exif &&
      ((vp8x.flags & 0x04) !== 0) === xmp, "WebP VP8X metadata flags mismatch");
    need(((vp8x.flags & 0x10) !== 0) === (alphaChunk || image.alpha), "WebP VP8X alpha flag mismatch");
  }
  return { width: image.width, height: image.height, orientation, format: "webp", edit };
}
