export const squareFixture: Readonly<{ width: number; height: number }> = {
  width: 256,
  height: 256,
};

export { createDocument, type EditorDocument } from "./src/document.ts";
export type { ImageLayer, ImageSource, LayerTransform } from "./src/layer.ts";
export { createSession, type EditorSession, type EditResult } from "./src/session.ts";
export {
  addImageLayer, removeLayer, reorderLayer, selectLayer, clearSelection,
  moveLayer, scaleLayer, rotateLayer, setLayerTransform, setLayerMask, clearLayerMask,
  applyCommand, type EditorCommand,
} from "./src/commands.ts";
export {
  imageToDocumentMatrix, documentToImageMatrix, imageToDocument, documentToImage, hitTest,
  type Affine, type Point,
} from "./src/geometry.ts";
export {
  panViewport, zoomViewportAt, screenToDocument, documentToScreen, type Viewport,
} from "./src/viewport.ts";
export {
  createMask, combineMasks, effectiveAlpha, beginStroke, brushRadius,
  type AlphaMask, type MaskOperation, type BrushMode,
} from "./src/mask.ts";
export type { EditorError, Result } from "./src/validation.ts";
export * from "./src/rendering/frame.ts";
export * from "./src/rendering/export.ts";
export * from "./src/interaction/gestures.ts";
