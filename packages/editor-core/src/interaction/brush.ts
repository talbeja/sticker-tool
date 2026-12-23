import { setLayerMask } from "../commands.ts";
import { documentToImage, imageToDocumentMatrix, type Point } from "../geometry.ts";
import { beginStroke, brushRadius, effectiveAlpha, type BrushMode } from "../mask.ts";
import { sourcePixels } from "../rendering/artwork.ts";
import { maskedPixels } from "../rendering/masked.ts";
import type { EditorSession } from "../session.ts";
import { screenToDocument } from "../viewport.ts";
import { screen, type TouchFrame } from "./gestures.ts";

export type MaskTool = BrushMode | "Original" | null;
export interface BrushPreview {
  id: string;
  pixels: Uint8Array;
  revision: object;
  cursor: { left: number; top: number; diameter: number };
}

export function brushGesture(start: EditorSession, frame: TouchFrame, mode: BrushMode) {
  const layer = start.document.layers.find(l => l.id === start.selectedLayerId);
  if (!layer) return;
  const { size, contacts: [origin] } = frame;
  const localRadius = Math.max(0.75, brushRadius * Math.max(layer.source.width, layer.source.height) / 256);
  const radius = localRadius * layer.transform.scale * start.viewport.zoom * size / start.document.width;
  // Clip pixel centers, not the pointer path. A captured pointer can leave the
  // canvas and return, and the document may be partly outside the viewport.
  const { viewport: view, document: doc } = start;
  const left = Math.max(0, -view.x / view.zoom);
  const top = Math.max(0, -view.y / view.zoom);
  const right = Math.min(doc.width, (doc.width - view.x) / view.zoom);
  const bottom = Math.min(doc.height, (doc.height - view.y) / view.zoom);
  const { a, b, c, d, e, f } = imageToDocumentMatrix(layer);
  const stroke = beginStroke(layer, mode, (x, y) => {
    const px = a * x + c * y + e, py = b * x + d * y + f;
    return px >= left && px < right && py >= top && py < bottom;
  }, localRadius);
  const source = sourcePixels(layer.source);
  const pixels = maskedPixels(source, layer.mask);
  let revision = {};
  const paint = (contact: Point): BrushPreview => {
    const point = screenToDocument(start.viewport, screen(start, size, contact));
    let changed = false;
    stroke.paint(documentToImage(layer, point), (i, alpha) => {
      const channel = i * 4 + 3;
      const next = effectiveAlpha(source[channel], alpha);
      if (pixels[channel] !== next) changed = true;
      pixels[channel] = next;
    });
    if (changed) revision = {};
    return {
      id: layer.id, pixels, revision,
      cursor: { left: contact.x - radius, top: contact.y - radius, diameter: 2 * radius },
    };
  };
  return {
    start, size, target: mode, moved: true, second: undefined,
    draft: paint(origin),
    advance(next: TouchFrame) {
      const contact = next.contacts.find(p => p.id === origin.id);
      if (contact && Number.isFinite(contact.x) && Number.isFinite(contact.y))
        this.draft = paint(contact);
    },
    commit() {
      const mask = stroke.finish();
      return mask ? setLayerMask(start, layer.id, mask).state : start;
    },
  };
}
