import assert from "node:assert/strict";
import test from "node:test";
import { apply, base, overlapping, rejects } from "./fixtures.mjs";

test("selection, removal and reorder preserve surviving layer identities", () => {
  const original = overlapping();
  const selected = apply(original, { type: "selectLayer", id: "tile" });
  assert.equal(selected.selectedLayerId, "tile");
  assert.equal(selected.document, original.document);
  assert.equal(apply(selected, { type: "selectLayer", id: "tile" }), selected);
  const third = apply(selected, { type: "addImageLayer", id: "extra", source: base });
  const [bottom, middle, top] = third.document.layers;
  const first = apply(third, { type: "reorderLayer", id: "extra", index: 0 });
  assert.deepEqual(first.document.layers.map(layer => layer.id), ["extra", "base", "tile"]);
  assert.equal(first.document.layers[2], middle);
  const last = apply(first, { type: "reorderLayer", id: "base", index: 2 });
  assert.deepEqual(last.document.layers.map(layer => layer.id), ["extra", "tile", "base"]);
  assert.equal(last.document.layers[2], bottom);
  assert.equal(last.document.layers[0], top);
  assert.equal(last.selectedLayerId, "tile");
  assert.equal(apply(last, { type: "reorderLayer", id: "base", index: 2 }), last);
  const removed = apply(last, { type: "removeLayer", id: "base" });
  assert.equal(removed.selectedLayerId, "tile");
  assert.equal(apply(removed, { type: "removeLayer", id: "tile" }).selectedLayerId, null);
  const cleared = apply(removed, { type: "clearSelection" });
  assert.equal(cleared.selectedLayerId, null);
  assert.equal(cleared.document, removed.document);
  assert.equal(apply(cleared, { type: "clearSelection" }), cleared);
  assert.equal(original.selectedLayerId, null);
  assert.equal(original.document.layers[0], bottom);
});

test("relative edits compose in document units around a fixed center; absolute placement replaces them", () => {
  const state = overlapping();
  const [baseLayer, tileLayer] = state.document.layers;
  const moved = apply(state, { type: "moveLayer", id: "tile", dx: 1.5, dy: -3 });
  const scaled = apply(moved, { type: "scaleLayer", id: "tile", factor: 2 });
  const enlarged = apply(scaled, { type: "scaleLayer", id: "tile", factor: 1.5 });
  const turned = apply(enlarged, { type: "rotateLayer", id: "tile", radians: Math.PI });
  const result = apply(turned, { type: "rotateLayer", id: "tile", radians: -Math.PI / 2 });
  const edited = result.document.layers[1];
  assert.deepEqual(edited.transform, { x: 17.5, y: 13, scale: 3, rotation: Math.PI / 2 });
  assert.deepEqual(tileLayer.transform, { x: 16, y: 16, scale: 1, rotation: 0 });
  assert.notEqual(edited, tileLayer);
  assert.equal(edited.source, tileLayer.source);
  assert.equal(result.document.layers[0], baseLayer);
  assert.equal(result.viewport, state.viewport);
  const absolute = { x: -7, y: 4, scale: 0.25, rotation: -0.87 };
  const reset = apply(result, { type: "setLayerTransform", id: "tile", transform: absolute });
  absolute.x = 99;
  assert.equal(reset.document.layers[1].transform.x, -7);
  assert.equal(apply(reset, { type: "moveLayer", id: "tile", dx: 0, dy: 0 }), reset);
});

test("missing layers and out-of-range final indices return the previous session", () => {
  const state = overlapping();
  for (const command of [
    { type: "selectLayer" }, { type: "removeLayer" }, { type: "reorderLayer", index: 0 },
    { type: "moveLayer", dx: 1, dy: 1 }, { type: "rotateLayer", radians: 1 },
    { type: "scaleLayer", factor: 2 }, { type: "setLayerTransform" },
    { type: "setLayerMask" }, { type: "clearLayerMask" },
  ]) rejects(state, { ...command, id: "missing" }, "layer-not-found");
  for (const index of [-1, 2, 0.5, Infinity, NaN]) {
    rejects(state, { type: "reorderLayer", id: "base", index }, "invalid-index");
  }
});

test("invalid or unrepresentable placements fail before entering the document", () => {
  const state = overlapping();
  const valid = state.document.layers[0].transform;
  for (const transform of [
    null, { ...valid, x: NaN }, { ...valid, y: Infinity }, { ...valid, rotation: -Infinity },
    ...[0, -1, Infinity, NaN, Number.MIN_VALUE, Number.MAX_VALUE].map(scale => ({ ...valid, scale })),
  ]) {
    rejects(state, { type: "addImageLayer", id: "bad", source: base, transform }, "invalid-transform");
    rejects(state, { type: "setLayerTransform", id: "base", transform }, "invalid-transform");
  }
  for (const command of [
    { type: "scaleLayer", factor: -2 }, { type: "scaleLayer", factor: "2" },
    { type: "moveLayer", dx: 1, dy: Infinity }, { type: "rotateLayer", radians: NaN },
  ]) rejects(state, { ...command, id: "base" }, "invalid-transform");
});
