import test from "node:test";
import assert from "node:assert/strict";
import { benchmark, pacing, stressFixture } from "../src/rendering/benchmark.ts";
import { imageCache } from "../src/rendering/masked.ts";
import { describeFrame } from "../index.ts";

test("callback summary uses elapsed time and leaves samples in order", () => {
  const samples = [50, 30, 20];
  assert.deepEqual(pacing(samples), { samples: 3, fps: 30, p50: 30, p95: 50, max: 50 });
  assert.deepEqual(samples, [50, 30, 20]);
  assert.equal(pacing([]).fps, 0);
});

test("non-square stress source is centered and fitted to the demo", () => {
  const { state, pixels } = stressFixture(1024, 768);
  assert.equal(pixels.length, 1024 * 768 * 4);
  const layer = describeFrame(state).layers[1];
  assert.equal(layer.matrix.a, 0.25);
  assert.equal(layer.matrix.f, 32);
  assert.equal(pixels[3], 255);
  assert.equal(pixels[1023 * 4 + 3], 0);
});

function run({ cancelAt, badPixel, mutate } = {}) {
  let frames = 0,
    live = 0,
    time = 0;
  const rows = [];
  const task = benchmark(
    (sources) => {
      const cache = imageCache(
        (bytes, w, h) => {
          assert.equal(bytes.length, w * h * 4);
          live++;
          return { bytes, w, h };
        },
        () => live--,
        sources,
      );
      let image;
      return {
        draw(state) {
          const layer = state.document.layers[1];
          image = cache.get(layer.id, layer.mask, layer.id);
          if (mutate) sources.get("Stress").pixels[0] = 1;
        },
        read() {
          const i = 4 * ((image.w * image.h) / 2 + image.w / 16);
          // Simulate renderer premultiplication of the straight-alpha source.
          if (badPixel) return null;
          return image.bytes[i + 3] ? image.bytes.subarray(i, i + 4) : [0, 0, 0, 0];
        },
        size: () => cache.size,
        dispose: cache.dispose,
      };
    },
    () => {},
    () => frames === cancelAt,
    () => 7,
    async () => {
      frames++;
    },
    () => ++time,
    (row) => rows.push(JSON.parse(row)),
    [256, 512],
  );
  return { task, rows, live: () => live };
}

test("erase and restore use real cache revisions, then release all resources", async () => {
  const { task, rows, live } = run();
  assert.match(await task, /^P6 complete · 512 px/);
  assert.deepEqual(
    rows.map((r) => [r.width, r.height, r.peak, r.edits.length, r.updates]),
    [
      [256, 256, 3, 4, 0],
      [512, 384, 3, 4, 0],
    ],
  );
  assert.equal(live(), 0);
});

test("cancellation and validation failures dispose the active target and stop escalation", async () => {
  for (const options of [{ cancelAt: 15 }, { badPixel: true }, { mutate: true }]) {
    const { task, rows, live } = run(options);
    if (options.cancelAt) assert.equal(await task, "Cancelled");
    else await assert.rejects(task, /pixel mismatch|reset failed/);
    assert.equal(live(), 0);
    assert.deepEqual(rows, []);
  }
});

test("an allocation failure releases earlier images before leaving the stage", () => {
  const { sources } = stressFixture(512, 384);
  const freed = [];
  assert.throws(
    () =>
      imageCache(
        (_, width) => (width === 256 ? { width } : null),
        (image) => freed.push(image),
        sources,
      ),
    /Cannot load Stress/,
  );
  assert.deepEqual(freed, [{ width: 256 }]);
});
