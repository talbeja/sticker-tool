import assert from "node:assert/strict";
import test from "node:test";
import { createMask, hitTest, imageToDocument } from "../index.ts";
import { alpha, apply, overlapping, rejects, value } from "./fixtures.mjs";

test("mask creation snapshots exactly the supplied byte view and all reads return owned bytes", () => {
  const buffer = Uint8Array.of(33, ...alpha(), 44);
  const mask = value(createMask(3, 2, buffer.subarray(1, 7)));
  buffer.fill(42);
  mask.copyAlpha().fill(15);
  assert.deepEqual(mask.copyAlpha(), alpha());
  assert.equal(mask.width, 3);
  assert.equal(mask.height, 2);
  assert.ok(Object.isFrozen(mask));
});

test("reject invalid dimensions, wrong element types and buffers of the wrong length", () => {
  for (const size of [0, -1, 1.5, Infinity, 2 ** 53]) {
    assert.equal(createMask(1, size, alpha()).error, "invalid-dimensions");
    assert.equal(createMask(size, 1, alpha()).error, "invalid-dimensions");
  }
  for (const bytes of [null, [1, 2], new Uint8ClampedArray(6), new Uint16Array(6),
    new ArrayBuffer(6), new Uint8Array(5), new Uint8Array(7)]) {
    assert.deepEqual(createMask(3, 2, bytes), { ok: false, error: "invalid-mask" });
  }
});

test("a single source-aligned mask is shared across transforms, replaced and cleared immutably", () => {
  const state = overlapping();
  const mask = value(createMask(3, 2, alpha()));
  const attached = apply(state, { type: "setLayerMask", id: "tile", mask });
  assert.equal(attached.document.layers[0], state.document.layers[0]);
  assert.equal(state.document.layers[1].mask, null);
  assert.equal(apply(attached, { type: "setLayerMask", id: "tile", mask }), attached);
  const transform = { x: -2, y: 10, scale: 3, rotation: 0.78 };
  const moved = apply(attached, { type: "setLayerTransform", id: "tile", transform });
  const layer = moved.document.layers[1];
  assert.equal(layer.mask, mask);
  assert.equal(layer.source, state.document.layers[1].source);
  // Pixel (0,0) has zero alpha but is still inside the layer's selection bounds.
  assert.equal(hitTest(moved.document, imageToDocument(layer, { x: 0.5, y: 0.5 })), "tile");
  const replacement = value(createMask(3, 2, new Uint8Array(6)));
  const replaced = apply(moved, { type: "setLayerMask", id: "tile", mask: replacement });
  assert.equal(replaced.document.layers[1].mask, replacement);
  const cleared = apply(replaced, { type: "clearLayerMask", id: "tile" });
  assert.equal(cleared.document.layers[1].mask, null);
  assert.deepEqual(layer.mask.copyAlpha(), alpha());
  assert.equal(replaced.document.layers[1].mask, replacement);
  assert.equal(apply(cleared, { type: "clearLayerMask", id: "tile" }), cleared);
});

test("mask assignment checks both source dimensions and rejects unowned buffers", () => {
  const state = overlapping();
  const mask = value(createMask(2, 3, alpha()));
  rejects(state, { type: "setLayerMask", id: "tile", mask }, "mask-size-mismatch");
  for (const mask of [null, alpha(), { width: 3, height: 2, alpha: alpha() }]) {
    rejects(state, { type: "setLayerMask", id: "tile", mask }, "invalid-mask");
  }
});
