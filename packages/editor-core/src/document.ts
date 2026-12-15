import type { ImageLayer } from "./layer.ts";
import { validDimensions, type Result } from "./validation.ts";

export interface EditorDocument {
  readonly width: number;
  readonly height: number;
  readonly background: "transparent";
  /** Bottom to top, in drawing order. */
  readonly layers: readonly ImageLayer[];
}

export function createDocument(size = 256): Result<EditorDocument> {
  if (!validDimensions(size, size)) return { ok: false, error: "invalid-dimensions" };
  return { ok: true, value: Object.freeze({
    width: size, height: size, background: "transparent", layers: Object.freeze([]),
  }) };
}
