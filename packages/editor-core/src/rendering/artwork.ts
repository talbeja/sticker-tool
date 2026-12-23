import type { ImageSource } from "../layer.ts";
import type { Artwork } from "../interaction/gestures.ts";

// Original sticker artwork, rasterized once into straight-alpha sRGB bytes.
export function artwork(ref: string) {
  if (ref !== "Sun" && ref !== "Cloud") throw new Error("Unknown image " + ref);
  const sun = ref === "Sun";
  const pixels = new Uint8Array(256 * 256 * 4);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const circle = (cx: number, cy: number, r: number) => Math.hypot(x - cx, y - cy) - r;
      const dx = x - 103,
        dy = y - 99;
      const angle = Math.atan2(dy, dx);
      const radius = Math.hypot(dx, dy);
      const shape = sun
        ? radius - 67 - 10 * Math.cos(12 * angle)
        : Math.min(
            circle(95, 163, 34),
            circle(140, 146, 47),
            circle(185, 161, 36),
            Math.max(95 - x, x - 185, 160 - y, y - 197),
          );
      let color = 0xffffff,
        alpha = Math.round(255 * Math.min(1, Math.max(0, 6 - shape)));
      if (shape <= 0) {
        color = sun ? (radius > 54 ? 0xff9438 : 0xffcf43) : y > 186 ? 0x4387ed : 0x68baff;
        const cx = sun ? 96 : 149,
          cy = sun ? 88 : 157;
        const u = Math.abs(x - cx),
          v = y - cy;
        if (Math.hypot((u - 30) * 0.65, v - 9) < 5) color = sun ? 0xff8670 : 0xffafbc;
        if (Math.hypot((u - 21) * 1.5, v) < 6 || (v >= 4 && Math.abs(Math.hypot(u, v - 4) - 8) < 1.7))
          color = 0x172e54;
        if (Math.hypot(u - 20, v + 2) < 1.6) color = 0xffffff;
        if (!sun && circle(106, 143, 9) < 0) alpha = 160;
        if (!sun && circle(127, 116, 6) < 0) color = 0xbdeaff;
      }
      // Floating four-point glints, including a translucent swatch.
      if (
        sun &&
        (Math.sqrt(Math.abs(x - 197)) + Math.sqrt(Math.abs(y - 68)) < 4.2 ||
          Math.sqrt(Math.abs(x - 213)) + Math.sqrt(Math.abs(y - 89)) < 3.4)
      ) {
        color = 0xffa622;
        alpha = x > 205 ? 128 : 255;
      }
      const i = (y * 256 + x) * 4;
      pixels[i] = color >> 16;
      pixels[i + 1] = color >> 8;
      pixels[i + 2] = color;
      pixels[i + 3] = alpha;
    }
  return pixels;
}
export const assets = new Map(["Sun", "Cloud"].map((ref) => [ref, artwork(ref)]));

// Commands retain the frozen source object across layer edits. Key by that
// identity, not a display name that can be reused in a different session.
const imported = new WeakMap<ImageSource, { pixels: Uint8Array; art: Artwork }>();

function describe(pixels: Uint8Array, width: number, height: number): Artwork {
  const alphaAt = (x: number, y: number) => pixels[4 * (y * width + x) + 3];
  let left = width, top = height, right = 0, bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!alphaAt(x, y)) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = y + 1;
    }
  }
  if (!right) throw new Error("This image is completely transparent. Choose another image.");
  return { alphaAt, bounds: { left, top, right, bottom } };
}

const samples = new Map(Array.from(assets, ([id, pixels]) => [id, describe(pixels, 256, 256)]));
export function ownPixels(source: ImageSource, pixels: Uint8Array) {
  imported.set(source, { pixels, art: describe(pixels, source.width, source.height) });
}
export function sourcePixels(source: ImageSource) {
  return imported.get(source)?.pixels ?? assets.get(source.ref)!;
}
export function lookup(ref: string, source: ImageSource) {
  return imported.get(source)?.art ?? samples.get(ref)!;
}
