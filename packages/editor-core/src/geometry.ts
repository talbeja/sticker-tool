import type { EditorDocument } from "./document.ts";
import type { ImageLayer } from "./layer.ts";

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** x' = a*x + c*y + e, y' = b*x + d*y + f. */
export interface Affine {
  readonly a: number;
  readonly b: number;
  readonly c: number;
  readonly d: number;
  readonly e: number;
  readonly f: number;
}

type Placement = Pick<ImageLayer, "source" | "transform">;

/** Image top-left is (0, 0). Positive rotation is clockwise in Y-down document space. */
export function imageToDocumentMatrix({ source, transform }: Placement): Affine {
  const { x, y, scale, rotation } = transform;
  const a = Math.cos(rotation) * scale;
  const b = Math.sin(rotation) * scale;
  const cx = source.width / 2;
  const cy = source.height / 2;
  return { a, b, c: -b, d: a, e: x - a * cx + b * cy, f: y - b * cx - a * cy };
}

export function documentToImageMatrix({ source, transform }: Placement): Affine {
  const { x, y, scale, rotation } = transform;
  const a = Math.cos(rotation) / scale;
  const b = -Math.sin(rotation) / scale;
  return {
    a, b, c: -b, d: a,
    e: source.width / 2 - a * x + b * y,
    f: source.height / 2 - b * x - a * y,
  };
}

function mapPoint({ a, b, c, d, e, f }: Affine, { x, y }: Point): Point {
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}

export function imageToDocument(layer: Placement, point: Point): Point {
  return mapPoint(imageToDocumentMatrix(layer), point);
}

export function documentToImage(layer: Placement, point: Point): Point {
  return mapPoint(documentToImageMatrix(layer), point);
}

/** Treat roundoff at an image edge consistently after a forward/inverse mapping.
 * Limit the allowance to a millionth of a source pixel even for extreme translations.
 */
function insideExtent(position: number, extent: number, magnitude: number): boolean {
  const tolerance = Math.min(1e-6, 8 * Number.EPSILON * Math.max(extent, magnitude));
  return position >= -tolerance && position < extent - tolerance;
}

/** Document-space bounds hit. Right/bottom edges are exclusive. Mask alpha is irrelevant. */
export function hitTest(document: EditorDocument, point: Point): string | null {
  for (let i = document.layers.length - 1; i >= 0; i--) {
    const layer = document.layers[i];
    const matrix = documentToImageMatrix(layer);
    const { x, y } = mapPoint(matrix, point);
    const xMagnitude = Math.abs(matrix.a * point.x) + Math.abs(matrix.c * point.y) + Math.abs(matrix.e);
    const yMagnitude = Math.abs(matrix.b * point.x) + Math.abs(matrix.d * point.y) + Math.abs(matrix.f);
    if (insideExtent(x, layer.source.width, xMagnitude) && insideExtent(y, layer.source.height, yMagnitude)) {
      return layer.id;
    }
  }
  return null;
}
