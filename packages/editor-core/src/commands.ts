import type { Point } from "./geometry.ts";
import { makeLayer, ownedTransform, type ImageLayer, type ImageSource, type LayerTransform } from "./layer.ts";
import { isOwnedMask, type AlphaMask } from "./mask.ts";
import { failure, success, type EditorSession, type EditResult } from "./session.ts";
import { nonblank, type Result } from "./validation.ts";
import { panViewport, zoomViewportAt } from "./viewport.ts";

export type EditorCommand =
  | { type: "addImageLayer"; id: string; source: ImageSource; transform?: LayerTransform }
  | { type: "removeLayer" | "selectLayer" | "clearLayerMask"; id: string }
  | { type: "reorderLayer"; id: string; index: number }
  | { type: "clearSelection" }
  | { type: "moveLayer"; id: string; dx: number; dy: number }
  | { type: "scaleLayer"; id: string; factor: number }
  | { type: "rotateLayer"; id: string; radians: number }
  | { type: "setLayerTransform"; id: string; transform: LayerTransform }
  | { type: "setLayerMask"; id: string; mask: AlphaMask }
  | { type: "panViewport"; dx: number; dy: number }
  | { type: "zoomViewportAt"; factor: number; focalPoint: Point };

function layerIndex(state: EditorSession, id: string): Result<number> {
  if (!nonblank(id)) return { ok: false, error: "invalid-id" };
  const index = state.document.layers.findIndex(layer => layer.id === id);
  if (index < 0) return { ok: false, error: "layer-not-found" };
  return { ok: true, value: index };
}

function withLayers(state: EditorSession, layers: ImageLayer[], selectedLayerId = state.selectedLayerId): EditResult {
  const document = Object.freeze({ ...state.document, layers: Object.freeze(layers) });
  return success({ ...state, document, selectedLayerId });
}

/** Append on top, centered on the canvas at native resolution unless positioned explicitly. */
export function addImageLayer(state: EditorSession, id: string, source: ImageSource, transform: LayerTransform = {
  x: state.document.width / 2, y: state.document.height / 2, scale: 1, rotation: 0,
}): EditResult {
  if (state.document.layers.some(layer => layer.id === id)) return failure(state, "duplicate-id");
  const layer = makeLayer(id, source, transform);
  if (!layer.ok) return failure(state, layer.error);
  return withLayers(state, [...state.document.layers, layer.value]);
}

export function removeLayer(state: EditorSession, id: string): EditResult {
  const index = layerIndex(state, id);
  if (!index.ok) return failure(state, index.error);
  const layers = state.document.layers.slice();
  layers.splice(index.value, 1);
  return withLayers(state, layers, state.selectedLayerId === id ? null : state.selectedLayerId);
}

/** Index is the layer's final position in bottom-to-top order. */
export function reorderLayer(state: EditorSession, id: string, index: number): EditResult {
  const from = layerIndex(state, id);
  if (!from.ok) return failure(state, from.error);
  if (!Number.isInteger(index) || index < 0 || index >= state.document.layers.length) {
    return failure(state, "invalid-index");
  }
  if (from.value === index) return success(state);
  const layers = state.document.layers.slice();
  const [layer] = layers.splice(from.value, 1);
  layers.splice(index, 0, layer);
  return withLayers(state, layers);
}

export function selectLayer(state: EditorSession, id: string): EditResult {
  const index = layerIndex(state, id);
  if (!index.ok) return failure(state, index.error);
  return success(id === state.selectedLayerId ? state : { ...state, selectedLayerId: id });
}

export function clearSelection(state: EditorSession): EditResult {
  return success(state.selectedLayerId === null ? state : { ...state, selectedLayerId: null });
}

function editLayer(state: EditorSession, id: string, edit: (layer: ImageLayer) => Result<ImageLayer>): EditResult {
  const index = layerIndex(state, id);
  if (!index.ok) return failure(state, index.error);
  const previous = state.document.layers[index.value];
  const next = edit(previous);
  if (!next.ok) return failure(state, next.error);
  if (previous === next.value) return success(state);
  const layers = state.document.layers.slice();
  layers[index.value] = Object.freeze(next.value);
  return withLayers(state, layers);
}

function transformed(layer: ImageLayer, transform: LayerTransform): Result<ImageLayer> {
  const next = ownedTransform(layer.source, transform);
  if (!next.ok) return next;
  const { x, y, scale, rotation } = layer.transform;
  const same = x === next.value.x && y === next.value.y && scale === next.value.scale && rotation === next.value.rotation;
  return { ok: true, value: same ? layer : { ...layer, transform: next.value } };
}

export function setLayerTransform(state: EditorSession, id: string, transform: LayerTransform): EditResult {
  return editLayer(state, id, layer => transformed(layer, transform));
}

export function moveLayer(state: EditorSession, id: string, dx: number, dy: number): EditResult {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return failure(state, "invalid-transform");
  return editLayer(state, id, layer => transformed(layer, {
    ...layer.transform, x: layer.transform.x + dx, y: layer.transform.y + dy,
  }));
}

export function scaleLayer(state: EditorSession, id: string, factor: number): EditResult {
  if (!Number.isFinite(factor) || factor <= 0) return failure(state, "invalid-transform");
  return editLayer(state, id, layer => transformed(layer, {
    ...layer.transform, scale: layer.transform.scale * factor,
  }));
}

export function rotateLayer(state: EditorSession, id: string, radians: number): EditResult {
  if (!Number.isFinite(radians)) return failure(state, "invalid-transform");
  return editLayer(state, id, layer => transformed(layer, {
    ...layer.transform, rotation: layer.transform.rotation + radians,
  }));
}

export function setLayerMask(state: EditorSession, id: string, mask: AlphaMask): EditResult {
  return editLayer(state, id, layer => {
    if (!isOwnedMask(mask)) return { ok: false, error: "invalid-mask" };
    if (mask.width !== layer.source.width || mask.height !== layer.source.height) {
      return { ok: false, error: "mask-size-mismatch" };
    }
    return { ok: true, value: layer.mask === mask ? layer : { ...layer, mask } };
  });
}

export function clearLayerMask(state: EditorSession, id: string): EditResult {
  return editLayer(state, id, layer => ({ ok: true, value: layer.mask ? { ...layer, mask: null } : layer }));
}

export function applyCommand(state: EditorSession, command: EditorCommand): EditResult {
  switch (command.type) {
    case "addImageLayer": return addImageLayer(state, command.id, command.source, command.transform);
    case "removeLayer": return removeLayer(state, command.id);
    case "reorderLayer": return reorderLayer(state, command.id, command.index);
    case "selectLayer": return selectLayer(state, command.id);
    case "clearSelection": return clearSelection(state);
    case "moveLayer": return moveLayer(state, command.id, command.dx, command.dy);
    case "scaleLayer": return scaleLayer(state, command.id, command.factor);
    case "rotateLayer": return rotateLayer(state, command.id, command.radians);
    case "setLayerTransform": return setLayerTransform(state, command.id, command.transform);
    case "setLayerMask": return setLayerMask(state, command.id, command.mask);
    case "clearLayerMask": return clearLayerMask(state, command.id);
    case "panViewport": return panViewport(state, command.dx, command.dy);
    case "zoomViewportAt": return zoomViewportAt(state, command.factor, command.focalPoint);
  }
}
