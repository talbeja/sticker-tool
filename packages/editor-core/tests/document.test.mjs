import assert from "node:assert/strict";
import test from "node:test";
import { createDocument, squareFixture } from "../index.ts";
import { apply, base, empty, overlapping, rejects } from "./fixtures.mjs";

test("the square fixture is 256 pixels wide and 256 pixels high", () => {
  assert.equal(squareFixture.width, 256);
  assert.equal(squareFixture.height, 256);
});

test("a session starts with a transparent square, an empty stack and identity viewport", () => {
  const state = empty();
  assert.deepEqual(state.document, { width: 32, height: 32, background: "transparent", layers: [] });
  assert.equal(state.selectedLayerId, null);
  assert.deepEqual(state.viewport, { x: 0, y: 0, zoom: 1 });
  assert.equal(createDocument().value.width, 256);
  assert.deepEqual(overlapping(), overlapping());
});

test("canvas and source sizes must be positive safe integer pixels", () => {
  const state = empty();
  for (const size of [0, -1, 2.5, NaN, Infinity, 2 ** 53, "3", null]) {
    assert.deepEqual(createDocument(size), { ok: false, error: "invalid-dimensions" });
    for (const axis of ["width", "height"]) {
      rejects(state, { type: "addImageLayer", id: "x", source: { ...base, [axis]: size } }, "invalid-dimensions");
    }
  }
});

test("IDs are caller-supplied, nonblank and unique within the stack; sources may be reused", () => {
  const state = overlapping();
  for (const id of ["", "   ", null, 4]) {
    rejects(state, { type: "addImageLayer", id, source: base }, "invalid-id");
    rejects(state, { type: "selectLayer", id }, "invalid-id");
  }
  for (const source of [null, { ...base, ref: " " }, { ...base, ref: 5 }]) {
    rejects(state, { type: "addImageLayer", id: "x", source }, "invalid-source");
  }
  rejects(state, { type: "addImageLayer", id: "base", source: base }, "duplicate-id");
  assert.equal(apply(state, { type: "addImageLayer", id: "copy", source: base }).document.layers.length, 3);
});

test("insertion snapshots source metadata and placement without retaining caller pixels", () => {
  const pixels = Uint8Array.of(23, 42);
  const source = { ...base, pixels };
  const transform = { x: 0, y: 5, scale: 2, rotation: 3 };
  const original = empty();
  const state = apply(original, { type: "addImageLayer", id: "x", source, transform });
  const layer = state.document.layers[0];
  source.ref = "other";
  source.width = 100;
  transform.scale = -2;
  assert.deepEqual(layer.source, base);
  assert.equal(layer.transform.scale, 2);
  assert.deepEqual(pixels, Uint8Array.of(23, 42));
  for (const object of [state, state.document, state.document.layers, layer, layer.source, layer.transform, state.viewport]) {
    assert.ok(Object.isFrozen(object));
  }
  assert.deepEqual(original.document.layers, []);
});
