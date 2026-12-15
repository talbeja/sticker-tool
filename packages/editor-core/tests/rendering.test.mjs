import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { describeFrame, drawFrame } from "../index.ts";
import { changeDemo, demoSession, assets, checkPixels, measureFrames } from "../src/rendering/demo.ts";

function record(state) {
  const calls = [];
  drawFrame(describeFrame(state), {
    begin: (...args) => calls.push(args),
    image: (...args) => calls.push(args),
    end: () => calls.push("end"),
  });
  return calls;
}

test("a recording renderer receives separate viewport and ordered layer matrices", () => {
  const state = demoSession();
  const zoom = changeDemo(state, "Zoom");
  assert.equal(zoom.document, state.document);
  const [view, ...draws] = record(zoom);
  assert.deepEqual(view, [[1.25, 0, -22, 0, 1.25, -37, 0, 0, 1], 256, 256]);
  assert.deepEqual(draws, record(state).slice(1));
  assert.deepEqual(
    draws.slice(0, 2).map((c) => c[0]),
    ["Sun", "Cloud"],
  );
  assert.equal(draws[2], "end");
  assert.deepEqual(record(changeDemo(state, "Reorder")).slice(1, 3), draws.slice(0, 2).reverse());
  assert.deepEqual(changeDemo(zoom, "Zoom").viewport, state.viewport);
});

test("transformed image center, clockwise rotation and reset preserve both source checksums", () => {
  const sums = () =>
    Array.from(assets.values(), (data) => createHash("sha256").update(data).digest("hex"));
  const original = sums();
  const state = demoSession(),
    transformed = changeDemo(state, "Transform");
  const [a, c, x, b, d, y] = record(transformed)[2][1];
  assert.ok(Math.abs(128 * (a + c) + x - 142) < 1e-6);
  assert.ok(Math.abs(128 * (b + d) + y - 112) < 1e-6);
  assert.ok(Math.abs(b - 0.41) < 1e-6);
  assert.deepEqual(record(changeDemo(transformed, "Reset")), record(state));
  assert.deepEqual(sums(), original);
});

test("readback verifies premultiplied translucent and overlap pixels in both orders", () => {
  const state = demoSession();
  for (const reverse of [false, true]) {
    const pixels = new Map([
      [8, [0, 0, 0, 0]],
      [96, [255, 207, 67, 255]],
      [106, reverse ? [255, 207, 67, 255] : [160, 194, 185, 255]],
      [145, reverse ? [255, 207, 67, 255] : [104, 186, 255, 255]],
      [155, [104, 186, 255, 255]],
      [213, [128, 83, 17, 128]],
      [197, [255, 166, 34, 255]],
      [65, [255, 134, 112, 255]],
      [111, [104, 186, 255, 255]],
    ]);
    assert.equal(
      checkPixels(reverse ? changeDemo(state, "Reorder") : state, (x) => pixels.get(x)),
      7,
    );
  }
  assert.throws(() => checkPixels(state, () => [0, 0, 0, 1]), /Pixel mismatch/);
  assert.throws(() => checkPixels(state, () => []), /Pixel mismatch/);
});

test("sampling pans only the viewport and restores the initial session", () => {
  const initial = demoSession();
  let tick, summary, current;
  measureFrames(
    (s) => (current = s),
    initial,
    (result) => (summary = result),
    (cb) => {
      tick = cb;
      return 1;
    },
    () => {},
  );
  tick(0);
  tick(100);
  assert.equal(current.document, initial.document);
  assert.notEqual(current.viewport, initial.viewport);
  for (let i = 2; i <= 100; i++) tick(i * 100);
  assert.equal(current, initial);
  assert.equal(summary, "10 fps · p95 100 ms");
});
