import { imageToDocumentMatrix, documentToImageMatrix } from "./geometry.ts";
import type { AlphaMask } from "./mask.ts";
import { nonblank, validDimensions, type Result } from "./validation.ts";

/** Opaque adapter-owned asset reference and original image dimensions in pixels. */
export interface ImageSource {
  readonly ref: string;
  readonly width: number;
  readonly height: number;
}

/** Document-space image center, uniform scale, and clockwise rotation in radians. */
export interface LayerTransform {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rotation: number;
}

export interface ImageLayer {
  readonly id: string;
  readonly source: ImageSource;
  readonly transform: LayerTransform;
  readonly mask: AlphaMask | null;
}

export function ownedTransform(source: ImageSource, transform: LayerTransform): Result<LayerTransform> {
  if (!transform) return { ok: false, error: "invalid-transform" };
  const { x, y, scale, rotation } = transform;
  if (![x, y, scale, rotation].every(Number.isFinite) || scale <= 0) {
    return { ok: false, error: "invalid-transform" };
  }
  const value = Object.freeze({ x, y, scale, rotation });
  const layer = { source, transform: value };
  const matrices = [imageToDocumentMatrix(layer), documentToImageMatrix(layer)];
  if (matrices.some(matrix => !Object.values(matrix).every(Number.isFinite))) {
    return { ok: false, error: "invalid-transform" };
  }
  return { ok: true, value };
}

export function makeLayer(id: string, source: ImageSource, transform: LayerTransform): Result<ImageLayer> {
  if (!nonblank(id)) return { ok: false, error: "invalid-id" };
  if (!source || !nonblank(source.ref)) return { ok: false, error: "invalid-source" };
  const { ref, width, height } = source;
  if (!validDimensions(width, height)) return { ok: false, error: "invalid-dimensions" };
  const placement = ownedTransform(source, transform);
  if (!placement.ok) return placement;
  return { ok: true, value: Object.freeze({
    id, source: Object.freeze({ ref, width, height }), transform: placement.value, mask: null,
  }) };
}
