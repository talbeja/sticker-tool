import assert from "node:assert/strict";
import test from "node:test";
import {
  imageToDocument, documentToImage, imageToDocumentMatrix, documentToImageMatrix, hitTest,
} from "../index.ts";
import { apply, closePoint, empty, overlapping } from "./fixtures.mjs";

test("center is in document units; the rightward image axis rotates clockwise", () => {
  const state = overlapping();
  for (const [rotation, expected] of [
    [0, { x: 15, y: -6 }], [Math.PI / 2, { x: 11, y: -2 }], [Math.PI, { x: 7, y: -6 }],
  ]) {
    const transform = { x: 11, y: -6, scale: 2, rotation };
    const layer = apply(state, { type: "setLayerTransform", id: "base", transform }).document.layers[0];
    closePoint(imageToDocument(layer, { x: 4, y: 2 }), transform);
    closePoint(imageToDocument(layer, { x: 6, y: 2 }), expected);
    closePoint(documentToImage(layer, expected), { x: 6, y: 2 });
  }
});

test("explicit forward and inverse matrices map pixel corners with rotation, translation and scale", () => {
  const transform = { x: 9, y: 7, scale: 2, rotation: Math.PI / 2 };
  const layer = apply(overlapping(), { type: "setLayerTransform", id: "base", transform }).document.layers[0];
  const forward = imageToDocumentMatrix(layer);
  closePoint({ x: forward.a, y: forward.b }, { x: 0, y: 2 });
  closePoint({ x: forward.c, y: forward.d }, { x: -2, y: 0 });
  closePoint({ x: forward.e, y: forward.f }, { x: 13, y: -1 });
  const inverse = documentToImageMatrix(layer);
  closePoint({ x: inverse.a, y: inverse.b }, { x: 0, y: -0.5 });
  closePoint({ x: inverse.c, y: inverse.d }, { x: 0.5, y: 0 });
  closePoint({ x: inverse.e, y: inverse.f }, { x: 0.5, y: 6.5 });
});

test("image and document points round trip through translated non-square layers", () => {
  const state = overlapping();
  for (const rotation of [0, Math.PI / 2, Math.PI, 0.773, -2.459]) {
    for (const scale of [0.125, 1, 3.75]) {
      const transform = { x: -11.125, y: 9.75, rotation, scale };
      const layer = apply(state, { type: "setLayerTransform", id: "tile", transform }).document.layers[1];
      for (const point of [{ x: 0, y: 0 }, { x: 3, y: 2 }, { x: 1.25, y: 0.75 }, { x: -9, y: 44 }]) {
        closePoint(documentToImage(layer, imageToDocument(layer, point)), point);
        closePoint(imageToDocument(layer, documentToImage(layer, point)), point);
      }
    }
  }
});

test("bounds hits respect final stack order, image-local extents and transformed shape", () => {
  const state = overlapping();
  const center = { x: 16, y: 16 };
  assert.equal(hitTest(empty().document, center), null);
  assert.equal(hitTest(state.document, center), "tile");
  const reordered = apply(state, { type: "reorderLayer", id: "base", index: 1 });
  assert.equal(hitTest(reordered.document, center), "base");
  assert.equal(hitTest(state.document, { x: 12, y: 14 }), "base");
  assert.equal(hitTest(state.document, { x: 20, y: 16 }), null);
  assert.equal(hitTest(state.document, { x: 16, y: 18 }), null);

  const doc = apply(state, { type: "setLayerTransform", id: "tile",
    transform: { x: 25, y: 25, scale: 2, rotation: Math.PI / 4 } }).document;
  assert.equal(hitTest(doc, { x: 27, y: 27 }), "tile");
  // Inside the rotated layer's axis-aligned bounding box, outside the image.
  assert.equal(hitTest(doc, { x: 28, y: 22 }), null);
  assert.equal(hitTest(doc, center), "base");
});

test("rotated bounds keep top/left inclusive and bottom/right exclusive at pixel edges", () => {
  for (const rotation of [0, Math.PI / 2, Math.PI, 0.78, -1.73]) {
    const { document } = apply(empty(), {
      type: "addImageLayer", id: "edge", source: { ref: "synthetic:edge", width: 5, height: 2 },
      transform: { x: -1.33, y: 33.77, scale: 1.75, rotation },
    });
    const layer = document.layers[0];
    for (const [x, y, expected] of [
      [0, 0, "edge"], [0, 1, "edge"], [2.5, 0, "edge"], [5, 1, null], [2, 2, null],
      [-0.000001, 1, null], [4.999999, 1, "edge"],
    ]) assert.equal(hitTest(document, imageToDocument(layer, { x, y })), expected);
  }
});
