import assert from "node:assert/strict";
import { applyCommand, createDocument, createSession } from "../index.ts";

export const base = Object.freeze({ ref: "synthetic:base", width: 8, height: 4 });
export const tile = Object.freeze({ ref: "synthetic:tile", width: 3, height: 2 });
export const alpha = () => Uint8Array.of(0, 1, 127, 128, 254, 255);

export function value(result) {
  assert.equal(result.ok, true, result.error);
  return result.value;
}

export function apply(state, command) {
  const result = applyCommand(state, command);
  assert.equal(result.ok, true, result.error);
  return result.state;
}

export function rejects(state, command, error) {
  const result = applyCommand(state, command);
  assert.equal(result.ok, false);
  assert.equal(result.error, error);
  assert.equal(result.state, state);
}

export const empty = () => createSession(value(createDocument(32)));

export function overlapping() {
  const first = apply(empty(), { type: "addImageLayer", id: "base", source: base });
  return apply(first, { type: "addImageLayer", id: "tile", source: tile });
}

export function closePoint(actual, expected) {
  for (const axis of ["x", "y"]) {
    assert.ok(Math.abs(actual[axis] - expected[axis]) <= 1e-6,
      `Expected ${axis}=${expected[axis]}, got ${actual[axis]}`);
  }
}
