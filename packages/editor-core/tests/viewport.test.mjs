import assert from "node:assert/strict";
import test from "node:test";
import { documentToScreen, screenToDocument, imageToDocument, documentToImage, hitTest } from "../index.ts";
import { apply, closePoint, overlapping, rejects } from "./fixtures.mjs";

test("pan uses screen units and focal zoom keeps the document point under the pointer", () => {
  const state = apply(overlapping(), { type: "selectLayer", id: "tile" });
  const panned = apply(state, { type: "panViewport", dx: -20.5, dy: 71.25 });
  const focalPoint = { x: 110.25, y: -42.75 };
  const anchor = screenToDocument(panned.viewport, focalPoint);
  let current = panned;
  for (const factor of [2.5, 0.4, 0.625]) {
    current = apply(current, { type: "zoomViewportAt", focalPoint, factor });
    closePoint(documentToScreen(current.viewport, anchor), focalPoint);
    closePoint(screenToDocument(current.viewport, focalPoint), anchor);
    assert.equal(current.document, state.document);
    assert.equal(current.selectedLayerId, "tile");
  }
  assert.equal(current.viewport.zoom, 0.625);
  const shifted = apply(current, { type: "panViewport", dx: 7, dy: -1 });
  closePoint(documentToScreen(shifted.viewport, anchor), { x: 117.25, y: -43.75 });
  assert.deepEqual(state.viewport, { x: 0, y: 0, zoom: 1 });
  assert.equal(apply(shifted, { type: "zoomViewportAt", focalPoint, factor: 1 }), shifted);
});

test("a screen point maps to the same source pixel and topmost layer after navigating", () => {
  const state = apply(overlapping(), { type: "setLayerTransform", id: "tile",
    transform: { x: 10, y: 11, scale: 0.4, rotation: -1.345 } });
  const panned = apply(state, { type: "panViewport", dx: -25, dy: 27 });
  const zoomed = apply(panned, { type: "zoomViewportAt", focalPoint: { x: 200, y: 3 }, factor: 4.25 });
  const local = { x: 1.5, y: 0.5 };
  const layer = state.document.layers[1];
  const point = imageToDocument(layer, local);
  for (const { viewport, document } of [state, panned, zoomed]) {
    const mapped = screenToDocument(viewport, documentToScreen(viewport, point));
    closePoint(mapped, point);
    closePoint(documentToImage(layer, mapped), local);
    assert.equal(hitTest(document, mapped), "tile");
  }
});

test("invalid viewport inputs and arithmetic overflow leave state intact", () => {
  const state = overlapping();
  const focalPoint = { x: 0, y: 0 };
  for (const factor of [0, -1, NaN, Infinity, Number.MIN_VALUE, "2"]) {
    rejects(state, { type: "zoomViewportAt", factor, focalPoint }, "invalid-viewport");
  }
  for (const focalPoint of [null, { x: NaN, y: 0 }, { x: 0, y: Infinity }]) {
    rejects(state, { type: "zoomViewportAt", factor: 2, focalPoint }, "invalid-viewport");
  }
  rejects(state, { type: "panViewport", dx: 4, dy: NaN }, "invalid-viewport");
  const large = apply(state, { type: "panViewport", dx: Number.MAX_VALUE, dy: 1 });
  rejects(large, { type: "panViewport", dx: Number.MAX_VALUE, dy: 0 }, "invalid-viewport");
  rejects(large, { type: "zoomViewportAt", focalPoint, factor: 2 }, "invalid-viewport");
});
