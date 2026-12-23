import test from "node:test";
import assert from "node:assert/strict";
import { crc32, deflateSync } from "node:zlib";
import { addImageLayer, describeFrame, visibleHit } from "../index.ts";
import {
  adjust, checkFileSize, demoSession, imageCache, importImage, layerActions, lookup,
} from "../src/rendering/demo.ts";
import { brushGesture } from "../src/interaction/brush.ts";
import { orientRGBA } from "../src/importImage.ts";

function png(width, height) {
  function chunk(type, data) {
    const bytes = Buffer.alloc(data.length + 12);
    bytes.writeUInt32BE(data.length);
    bytes.write(type, 4);
    bytes.set(data, 8);
    bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4);
    return bytes;
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header.set([8, 6], 8);
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.alloc((4 * width + 1) * height))), chunk("IEND", []),
  ]);
}

const act = (s, label) => layerActions(s).find(a => a.label === label).apply();
const empty = () => act(demoSession(), "Reset");

test("oriented RGBA preserves all four channels across each reflection and rotation", () => {
  const raw = Uint8Array.from({ length: 24 }, (_, i) => i);
  const orders = ["012345", "210543", "543210", "345012", "031425", "304152", "524130", "251403"];
  orders.forEach((order, i) => {
    const { pixels, width, height } = orientRGBA(raw, 3, 2, i + 1);
    assert.deepEqual([width, height], i < 4 ? [3, 2] : [2, 3]);
    assert.deepEqual([...pixels], [...order].flatMap(n => [0, 1, 2, 3].map(c => 4 * n + c)));
  });
});

test("real-size source bounds, hit testing, independent masks, order and renderer lifetime", async () => {
  let live = 0;
  const cache = imageCache(bytes => ({ bytes, token: ++live }), () => live--, new Map());
  const bytes = png(384, 192);
  const raw = new Uint8Array(384 * 192 * 4).fill(128);
  const first = await importImage(empty(), bytes, () => raw, cache.stage);
  raw.fill(0);
  const top = await importImage(first, bytes, () => new Uint8Array(raw.length).fill(255), cache.stage);
  assert.equal(top.selectedLayerId, "Image 2");
  const hit = s => visibleHit(s, { x: 128, y: 128 }, lookup)?.id;
  assert.equal(hit(top), "Image 2");
  assert.equal(visibleHit(top, { x: 128, y: 60 }, lookup), undefined);
  const lower = act(top, "Lower");
  assert.equal(hit(lower), "Image 1");
  assert.equal(hit(act(lower, "Raise")), "Image 2");
  const brush = (state, mode) => brushGesture(state, {
    size: 256, contacts: [{ id: "a", x: 128, y: 128 }],
  }, mode).commit();
  const cut = brush(top, "Erase");
  assert.equal(hit(cut), "Image 1");
  assert.equal(cut.document.layers[0], first.document.layers[0]);
  const restored = brush(cut, "Restore");
  assert.equal(hit(restored), "Image 2");
  const moved = adjust(adjust(cut, "Rotate left"), "Shrink layer");
  const layer = moved.document.layers[1];
  assert.equal(layer.mask, cut.document.layers[1].mask);
  assert.ok(layer.transform.scale < 256 / 384);
  cache.prepare(describeFrame(moved));
  const center = 4 * (96 * 384 + 192) + 3;
  assert.equal(cache.get(layer.id, layer.mask, layer.id).bytes[center], 0);
  assert.equal(live, 3);
  assert.equal(cache.get(layer.id, null, layer.id).bytes[center], 255);
  assert.equal(cache.get("Image 1", null, "Image 1").bytes[center], 128);
  const removed = act(moved, "Remove");
  cache.prepare(describeFrame(removed));
  assert.equal(live, 1);
  const again = await importImage(removed, bytes, () => raw.fill(99), cache.stage);
  assert.equal(again.document.layers[1].mask, null);
  assert.equal(cache.get("Image 2", null, "Image 2").bytes[center], 99);
  cache.prepare(describeFrame(act(again, "Reset")));
  assert.equal(live, 0);
  cache.dispose();
});

test("invalid, over-budget, decode and allocation failures cannot publish a partial layer", async () => {
  const bytes = png(2, 2);
  const cache = imageCache(() => null, assert.fail, new Map());
  const state = await importImage(empty(), bytes, () => new Uint8Array(16).fill(255), () => {});
  const original = state.document.layers[0];
  assert.throws(() => checkFileSize(21 * 1024 * 1024));
  for (const invalid of [bytes.subarray(0, -1), png(4100, 1), png(3200, 3000)]) {
    let decoded = false;
    await assert.rejects(importImage(state, invalid, () => { decoded = true; }, assert.fail));
    assert.equal(decoded, false);
  }
  await assert.rejects(importImage(state, bytes, () => new Uint8Array(4), cache.stage), /decode/);
  await assert.rejects(importImage(state, bytes, () => new Uint8Array(16), cache.stage), /transparent/);
  await assert.rejects(importImage(state, bytes, () => new Uint8Array(16).fill(1), cache.stage), /prepare/);
  assert.equal(cache.size, 0);
  assert.equal(state.selectedLayerId, original.id);
  assert.deepEqual(state.document.layers, [original]);
});

test("aggregate working set and layer count are checked before decode", async () => {
  let state = empty();
  const sample = png(2048, 1536);
  let calls = 0;
  const decode = () => { calls++; throw Error(); };
  for (let n = 1; n <= 8; n++) {
    const ref = `photo-${n}`;
    state = addImageLayer(state, ref, { ref, width: 2048, height: 1536 }).state;
    if (n === 1) await assert.rejects(importImage(state, sample, decode, assert.fail), /decode/);
    if (n === 4) await assert.rejects(importImage(state, sample, decode, assert.fail), /memory/);
  }
  await assert.rejects(importImage(state, png(1, 1), decode, assert.fail), /Remove a layer/);
  assert.equal(calls, 1);
});
