import { effectiveAlpha, type AlphaMask } from "../mask.ts";
import { assets } from "./artwork.ts";
import type { Frame } from "./frame.ts";
import type { BrushPreview } from "../interaction/brush.ts";

/** Straight RGBA. The platform image loader handles premultiplication exactly once. */
export function maskedPixels(source: Uint8Array, mask: AlphaMask | null) {
  const pixels = source.slice();
  if (mask) {
    if (pixels.length !== mask.width * mask.height * 4) throw new Error("Mask size mismatch");
    for (let y = 0, i = 3; y < mask.height; y++) {
      for (let x = 0; x < mask.width; x++, i += 4)
        pixels[i] = effectiveAlpha(source[i], mask.alphaAt(x, y));
    }
  }
  return pixels;
}

// Source images are permanent. Keep at most one derived image per layer, even
// across hundreds of frames in a single stroke. A renderer owns its own cache.
export function imageCache<T extends object>(
  make: (bytes: Uint8Array) => T | null,
  release: (image: T) => void,
) {
  const originals = new Map<string, T>();
  const derived = new Map<string, { ref: string; key: object; image: T }>();
  function drop(id: string) {
    const entry = derived.get(id);
    if (entry) release(entry.image);
    derived.delete(id);
  }
  function clearDerived() {
    for (const id of derived.keys()) drop(id);
  }
  function dispose() {
    for (const image of originals.values()) release(image);
    originals.clear();
    clearDerived();
  }
  try {
    for (const [ref, pixels] of assets) {
      const image = make(pixels);
      if (!image) throw new Error("Cannot load " + ref);
      originals.set(ref, image);
    }
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    dispose,
    clearDerived,
    get size() { return originals.size + derived.size; },
    prepare(frame: Frame) {
      for (const id of derived.keys())
        if (!frame.layers.some(layer => layer.id === id)) drop(id);
    },
    get(ref: string, mask: AlphaMask | null, id: string, draft?: BrushPreview) {
      const stroke = draft?.id === id ? draft : undefined;
      const key = stroke?.revision ?? mask;
      if (!key) {
        drop(id);
        return originals.get(ref)!;
      }
      const cached = derived.get(id);
      if (cached?.ref === ref && cached.key === key) return cached.image;
      const image = make(stroke?.pixels ?? maskedPixels(assets.get(ref)!, mask));
      if (!image) throw new Error("Cannot render mask for " + ref);
      drop(id);
      derived.set(id, { ref, key, image });
      return image;
    },
  };
}
