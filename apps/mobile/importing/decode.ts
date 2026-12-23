// The v2.6.2 barrel loads animation helpers even without optional Reanimated.
import "@shopify/react-native-skia/lib/commonjs/skia/NativeSetup";
import {
  AlphaType,
  ColorType,
  Skia,
  type SkData,
  type SkImage,
} from "@shopify/react-native-skia/lib/commonjs/skia";

const DECODE_ERROR = "Cannot decode this image. Try another static JPEG, PNG or WebP.";

/** Convert premultiplied RGBA bytes in place to straight RGBA. */
function unpremultiply(pixels: Uint8Array) {
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha === 255) continue;
    if (alpha === 0) {
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 0;
      continue;
    }
    pixels[i] = Math.min(255, Math.round((pixels[i] * 255) / alpha));
    pixels[i + 1] = Math.min(255, Math.round((pixels[i + 1] * 255) / alpha));
    pixels[i + 2] = Math.min(255, Math.round((pixels[i + 2] * 255) / alpha));
  }
}

/**
 * Decode one validated static JPEG, PNG or WebP into a newly allocated
 * straight-alpha RGBA buffer at the caller's expected raw dimensions. The
 * shared importer neutralizes EXIF orientation before decoding and applies it
 * exactly once afterwards, so dimensions must match the header here.
 */
export function decodeImage(bytes: Uint8Array, width: number, height: number): Uint8Array {
  let data: SkData | undefined;
  let image: SkImage | undefined;
  try {
    data = Skia.Data.fromBytes(bytes);
    try {
      image = Skia.Image.MakeImageFromEncoded(data) ?? undefined;
    } finally {
      data.dispose();
      data = undefined;
    }
    if (!image) throw new Error("No image");
    if (image.width() !== width || image.height() !== height) throw new Error("Dimension mismatch");
    const opaque = image.getImageInfo().alphaType === AlphaType.Opaque;
    const expected = width * height * 4;
    const read = (alphaType: AlphaType) => {
      const result = image!.readPixels(0, 0, {
        width,
        height,
        colorType: ColorType.RGBA_8888,
        alphaType,
      });
      return result instanceof Uint8Array && result.length === expected ? result : null;
    };
    if (opaque) {
      const pixels = read(AlphaType.Opaque);
      if (!pixels) throw new Error("Read failed");
      for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
      return pixels;
    }
    const straight = read(AlphaType.Unpremul);
    if (straight) return straight;
    // Some images can only be read premultiplied; straighten exactly once.
    const premultiplied = read(AlphaType.Premul);
    if (!premultiplied) throw new Error("Read failed");
    unpremultiply(premultiplied);
    return premultiplied;
  } catch {
    throw new Error(DECODE_ERROR);
  } finally {
    try {
      data?.dispose();
    } catch {
      // Best-effort release.
    }
    try {
      image?.dispose();
    } catch {
      // Best-effort release.
    }
  }
}
