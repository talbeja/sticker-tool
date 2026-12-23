import { applyCommand, type EditorCommand } from "../commands.ts";
import { documentToImage, imageToDocument, type Point } from "../geometry.ts";
import type { ImageLayer } from "../layer.ts";
import { effectiveAlpha } from "../mask.ts";
import type { EditorSession } from "../session.ts";
import { documentToScreen, screenToDocument } from "../viewport.ts";

export interface Artwork {
  // Source-pixel bounds of the nontransparent artwork, right and bottom exclusive.
  bounds: { left: number; top: number; right: number; bottom: number };
  alphaAt(x: number, y: number): number;
}
export type ArtworkLookup = (ref: string, source: ImageLayer["source"]) => Artwork;
export interface Contact extends Point {
  id: string;
}
export type TouchFrame = {
  phase: "down" | "move" | "up";
  // Local logical pixels. Include the departing pointer in an up frame.
  contacts: readonly Contact[];
  size: number;
};
export type Target = "move" | "resize" | "rotate" | "pan" | "pinch";
export interface Gesture {
  start: EditorSession;
  size: number;
  target: Target;
  origin: Contact;
  second?: Contact;
  layer?: ImageLayer;
  moved: boolean;
  preview: EditorSession;
}

export function clampScale(v: number, layer: ImageLayer) {
  const fit = 256 / Math.max(layer.source.width, layer.source.height);
  return Math.max(0.1 * fit, Math.min(8 * fit, v));
}
export const clampZoom = (v: number) => Math.max(0.25, Math.min(8, v));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export function screen(state: EditorSession, size: number, p: Point): Point {
  const k = state.document.width / size;
  return { x: p.x * k, y: p.y * k };
}

export function visibleHit(state: EditorSession, point: Point, lookup: ArtworkLookup) {
  const { width, height, layers } = state.document;
  if (point.x < 0 || point.y < 0 || point.x >= width || point.y >= height) return;
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    const { x, y } = documentToImage(layer, point);
    if (
      x >= 0 &&
      y >= 0 &&
      x < layer.source.width &&
      y < layer.source.height &&
      effectiveAlpha(lookup(layer.source.ref, layer.source).alphaAt(Math.floor(x), Math.floor(y)),
        layer.mask?.alphaAt(x, y) ?? 255) > 0
    )
      return layer;
  }
}

/** Outline and touch targets use the same local coordinates, independent of device density. */
export function selectionGeometry(state: EditorSession, size: number, lookup: ArtworkLookup) {
  const layer = state.document.layers.find((l) => l.id === state.selectedLayerId);
  if (!layer) return;
  const { left, top, right, bottom } = lookup(layer.source.ref, layer.source).bounds;
  function local(p: Point) {
    const s = documentToScreen(state.viewport, p);
    return { x: (s.x * size) / state.document.width, y: (s.y * size) / state.document.width };
  }
  const corners = [
    [left, top],
    [right, top],
    [right, bottom],
    [left, bottom],
  ].map(([x, y]) => local(imageToDocument(layer, { x, y })));
  // Keep both controls reachable on small or partially clipped selections.
  const clamp = (n: number) => Math.max(16, Math.min(size - 16, n));
  const handle = (p: Point) => ({ x: clamp(p.x), y: clamp(p.y) });
  const rotate = handle(corners[1]),
    resize = handle(corners[2]);
  if (distance(rotate, resize) < 48) {
    const y = Math.max(40, Math.min(size - 40, (rotate.y + resize.y) / 2));
    rotate.y = y - 24;
    resize.y = y + 24;
  }
  return { corners, rotate, resize, layer };
}

export function beginGesture(start: EditorSession, frame: TouchFrame, lookup: ArtworkLookup): Gesture {
  const {
    size,
    contacts: [origin, second],
  } = frame;
  const base = { start, size, origin, moved: false, preview: start };
  if (second) return { ...base, target: "pinch", second };
  const selected = selectionGeometry(start, size, lookup);
  if (selected) {
    for (const target of ["rotate", "resize"] as const) {
      if (distance(origin, selected[target]) <= 22) return { ...base, target, layer: selected.layer };
    }
  }
  const point = screenToDocument(start.viewport, screen(start, size, origin));
  const layer = visibleHit(start, point, lookup);
  return { ...base, target: layer ? "move" : "pan", layer };
}

export function advanceGesture(g: Gesture, frame: TouchFrame): Gesture {
  const { start, origin, second, size, layer, target } = g;
  const a = frame.contacts.find((p) => p.id === origin.id);
  const b = frame.contacts.find((p) => p.id === second?.id);
  if (!a || (second && !b)) return g;
  const moved = g.moved || distance(origin, a) >= 5 || !!(second && b && distance(second, b) >= 5);
  const edit = (command: EditorCommand, session = start) => applyCommand(session, command).state;
  const at = (p: Point) => screen(start, size, p);
  let preview = start;
  if (second && b) {
    if (!moved) return g;
    const from = at(midpoint(origin, second)),
      to = at(midpoint(a, b));
    const span = distance(origin, second);
    const ratio = span < 1 ? 1 : distance(a, b) / span;
    const zoom = start.viewport.zoom;
    const scaled = edit({
      type: "zoomViewportAt",
      factor: clampZoom(zoom * ratio) / zoom,
      focalPoint: from,
    });
    preview = edit({ type: "panViewport", dx: to.x - from.x, dy: to.y - from.y }, scaled);
  } else if (!moved) {
    if (frame.phase === "up")
      preview = edit(layer ? { type: "selectLayer", id: layer.id } : { type: "clearSelection" });
  } else if (!layer) {
    preview = edit({ type: "panViewport", dx: at(a).x - at(origin).x, dy: at(a).y - at(origin).y });
  } else {
    const { id, transform } = layer;
    const selected = edit({ type: "selectLayer", id });
    const from = screenToDocument(start.viewport, at(origin)),
      to = screenToDocument(start.viewport, at(a));
    if (target === "move") {
      preview = edit({ type: "moveLayer", id, dx: to.x - from.x, dy: to.y - from.y }, selected);
    } else {
      const before = distance(from, transform),
        after = distance(to, transform);
      if (before < 1e-6 || (target === "rotate" && after < 1e-6)) return g;
      if (target === "resize") {
        const scale = clampScale((transform.scale * after) / before, layer);
        preview = edit({ type: "setLayerTransform", id, transform: { ...transform, scale } }, selected);
      } else {
        const angle = (p: Point) => Math.atan2(p.y - transform.y, p.x - transform.x);
        const delta = angle(to) - angle(from);
        preview = edit(
          { type: "rotateLayer", id, radians: Math.atan2(Math.sin(delta), Math.cos(delta)) },
          selected,
        );
      }
    }
  }
  return { ...g, moved, preview };
}
