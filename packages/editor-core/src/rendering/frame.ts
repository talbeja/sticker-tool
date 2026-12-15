import { imageToDocumentMatrix, type Affine } from "../geometry.ts";
import type { EditorSession } from "../session.ts";
import type { AlphaMask } from "../mask.ts";

export function describeFrame({ document, viewport }: EditorSession, bypassId?: string) {
  return {
    width: document.width,
    height: document.height,
    viewport,
    layers: document.layers.map((layer) => ({
      id: layer.id,
      mask: layer.id === bypassId ? null : layer.mask,
      source: layer.source,
      matrix: imageToDocumentMatrix(layer),
    })),
  };
}
export type Frame = ReturnType<typeof describeFrame>;

function rows({ a, b, c, d, e, f }: Affine) {
  return [a, c, e, b, d, f, 0, 0, 1];
}

// Adapter supplies a fresh, transparent target and owns all image resources.
export function drawFrame(
  frame: Frame,
  target: {
    begin(view: number[], width: number, height: number): void;
    image(ref: string, matrix: number[], mask: AlphaMask | null, id: string): void;
    end(): void;
  },
) {
  const { zoom, x, y } = frame.viewport;
  target.begin([zoom, 0, x, 0, zoom, y, 0, 0, 1], frame.width, frame.height);
  try {
    for (const layer of frame.layers)
      target.image(layer.source.ref, rows(layer.matrix), layer.mask, layer.id);
  } finally {
    target.end();
  }
}
