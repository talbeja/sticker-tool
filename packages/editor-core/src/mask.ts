import { validDimensions, type Result } from "./validation.ts";
import type { Point } from "./geometry.ts";
import type { ImageLayer } from "./layer.ts";

class OwnedMask {
  readonly width: number;
  readonly height: number;
  readonly #alpha: Uint8Array;

  constructor(width: number, height: number, alpha: Uint8Array) {
    this.width = width;
    this.height = height;
    this.#alpha = new Uint8Array(alpha);
    Object.freeze(this);
  }

  /** Row-major, one byte per source pixel. The caller owns the returned copy. */
  copyAlpha(): Uint8Array {
    return this.#alpha.slice();
  }

  alphaAt(x: number, y: number): number {
    if (!(x >= 0 && x < this.width && y >= 0 && y < this.height)) return 0;
    return this.#alpha[Math.floor(y) * this.width + Math.floor(x)];
  }
}

export type AlphaMask = OwnedMask;

export function createMask(width: number, height: number, alpha: Uint8Array): Result<AlphaMask> {
  if (!validDimensions(width, height)) return { ok: false, error: "invalid-dimensions" };
  if (!(alpha instanceof Uint8Array) || alpha.length !== width * height) {
    return { ok: false, error: "invalid-mask" };
  }
  return { ok: true, value: new OwnedMask(width, height, alpha) };
}

export function isOwnedMask(mask: AlphaMask): boolean {
  return mask instanceof OwnedMask;
}

export type MaskOperation = "replace" | "add" | "subtract" | "intersect";

export function effectiveAlpha(source: number, mask: number) {
  return Math.round((source * mask) / 255);
}

/** Union, difference and intersection of independent alpha coverages. */
export function combineMasks(base: AlphaMask, incoming: AlphaMask, op: MaskOperation): Result<AlphaMask> {
  if (base.width !== incoming.width || base.height !== incoming.height)
    return { ok: false, error: "mask-size-mismatch" };
  if (op === "replace") return { ok: true, value: incoming };
  const bytes = base.copyAlpha();
  const other = incoming.copyAlpha();
  for (let i = 0; i < bytes.length; i++) {
    const a = bytes[i], b = other[i], overlap = effectiveAlpha(a, b);
    bytes[i] = op === "add" ? a + b - overlap : op === "subtract" ? a - overlap : overlap;
  }
  return { ok: true, value: new OwnedMask(base.width, base.height, bytes) };
}

export type BrushMode = "Erase" | "Restore";
export const brushRadius = 12;

/** A private working copy for one gesture. Rasterize the swept disc, including taps. */
export function beginStroke(
  layer: ImageLayer,
  mode: BrushMode,
  inside?: (x: number, y: number) => boolean,
) {
  const { width, height } = layer.source;
  const alpha = layer.mask?.copyAlpha() ?? new Uint8Array(width * height).fill(255);
  const value = mode === "Erase" ? 0 : 255;
  let previous: Point | undefined;
  let changed = false;
  return {
    paint(to: Point, update?: (index: number, alpha: number) => void) {
      if (!Number.isFinite(to.x) || !Number.isFinite(to.y)) return;
      const from = previous ?? to;
      previous = to;
      const dx = to.x - from.x, dy = to.y - from.y;
      const length2 = dx * dx + dy * dy;
      const left = Math.max(0, Math.floor(Math.min(from.x, to.x) - brushRadius));
      const right = Math.min(width, Math.ceil(Math.max(from.x, to.x) + brushRadius));
      const top = Math.max(0, Math.floor(Math.min(from.y, to.y) - brushRadius));
      const bottom = Math.min(height, Math.ceil(Math.max(from.y, to.y) + brushRadius));
      for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
          const i = y * width + x;
          if (alpha[i] === value) continue;
          const u = x + 0.5 - from.x, v = y + 0.5 - from.y;
          const t = length2 ? Math.max(0, Math.min(1, (u * dx + v * dy) / length2)) : 0;
          if ((u - t * dx) ** 2 + (v - t * dy) ** 2 > brushRadius ** 2) continue;
          if (inside && !inside(x + 0.5, y + 0.5)) continue;
          alpha[i] = value;
          changed = true;
          update?.(i, value);
        }
      }
    },
    finish: () => changed ? new OwnedMask(width, height, alpha) : layer.mask,
  };
}
