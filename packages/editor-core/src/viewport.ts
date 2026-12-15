import type { Point } from "./geometry.ts";
import { failure, success, type EditorSession, type EditResult } from "./session.ts";

/** x and y are screen-space offsets, zoom is screen units per document pixel. */
export interface Viewport extends Point { readonly zoom: number }

export function documentToScreen(viewport: Viewport, point: Point): Point {
  return { x: point.x * viewport.zoom + viewport.x, y: point.y * viewport.zoom + viewport.y };
}

export function screenToDocument(viewport: Viewport, point: Point): Point {
  return { x: (point.x - viewport.x) / viewport.zoom, y: (point.y - viewport.y) / viewport.zoom };
}

function setViewport(state: EditorSession, x: number, y: number, zoom: number): EditResult {
  if (![x, y, zoom, 1 / zoom].every(Number.isFinite) || zoom <= 0) {
    return failure(state, "invalid-viewport");
  }
  const old = state.viewport;
  if (old.x === x && old.y === y && old.zoom === zoom) return success(state);
  return success({ ...state, viewport: Object.freeze({ x, y, zoom }) });
}

export function panViewport(state: EditorSession, dx: number, dy: number): EditResult {
  const { x, y, zoom } = state.viewport;
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return failure(state, "invalid-viewport");
  return setViewport(state, x + dx, y + dy, zoom);
}

export function zoomViewportAt(state: EditorSession, factor: number, focalPoint: Point): EditResult {
  if (!Number.isFinite(factor) || factor <= 0 ||
      !Number.isFinite(focalPoint?.x) || !Number.isFinite(focalPoint?.y)) {
    return failure(state, "invalid-viewport");
  }
  if (factor === 1) return success(state);
  const anchor = screenToDocument(state.viewport, focalPoint);
  const zoom = state.viewport.zoom * factor;
  return setViewport(state, focalPoint.x - anchor.x * zoom, focalPoint.y - anchor.y * zoom, zoom);
}
