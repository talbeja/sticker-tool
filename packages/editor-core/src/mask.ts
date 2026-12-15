import { validDimensions, type Result } from "./validation.ts";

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
