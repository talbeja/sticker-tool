import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  beginStroke, combineMasks, createMask, describeFrame, documentToScreen,
  drawFrame, effectiveAlpha, imageToDocument, visibleHit,
} from "../index.ts";
import {
  assets, changeDemo, checkMaskPixels, demoSession, imageCache,
  interaction, lookup, maskControls, maskFixture,
} from "../src/rendering/demo.ts";
import { maskedPixels } from "../src/rendering/masked.ts";
import { apply, value } from "./fixtures.mjs";

const mask = (...bytes) => value(createMask(bytes.length, 1, Uint8Array.from(bytes)));
const cloud = s => s.document.layers.find(l => l.id === "Cloud");
const selected = () => apply(demoSession(), { type: "selectLayer", id: "Cloud" });
const sums = () => Array.from(assets.values(), b => createHash("sha256").update(b).digest("hex"));

test("mask operations use bounded alpha coverage, independent bytes and exact endpoints", () => {
  const a = mask(0, 64, 128, 192, 255), b = mask(255, 128, 128, 64, 0);
  const result = op => [...value(combineMasks(a, b, op)).copyAlpha()];
  assert.deepEqual(result("replace"), [255, 128, 128, 64, 0]);
  assert.deepEqual(result("add"), [255, 160, 192, 208, 255]);
  assert.deepEqual(result("subtract"), [0, 32, 64, 144, 255]);
  assert.deepEqual(result("intersect"), [0, 32, 64, 48, 0]);
  assert.deepEqual([...a.copyAlpha()], [0, 64, 128, 192, 255]);
  assert.equal(a.alphaAt(2.99, 0.5), 128);
  assert.equal(a.alphaAt(5, 0), 0);
  assert.equal(a.alphaAt(-1, 1), 0);
  assert.equal(combineMasks(a, mask(2), "add").error, "mask-size-mismatch");
  assert.equal(effectiveAlpha(160, 128), 80);
  assert.equal(effectiveAlpha(1, 127), 0);
});

test("swept 12 px brush is continuous across sparse input and clipped to source", () => {
  const layer = cloud(selected());
  const stroke = beginStroke(layer, "Erase");
  stroke.paint({ x: -10, y: 15.5 });
  stroke.paint({ x: 270, y: 15.5 });
  const result = stroke.finish();
  for (let x = 0; x < 256; x++) {
    assert.equal(result.alphaAt(x, 15), 0);
    assert.equal(result.alphaAt(x, 27), 0);
    assert.equal(result.alphaAt(x, 28), 255);
  }
  stroke.paint({ x: 20, y: 100 });
  assert.equal(result.alphaAt(20, 100), 255);
  stroke.paint({ x: Infinity, y: 100 });
  assert.equal(stroke.finish().alphaAt(240, 100), 255);
  assert.equal(layer.mask, null);
});

function harness(state = selected(), size = 256) {
  const previews = [], commits = [];
  let tick;
  const controller = interaction(
    (s, draft) => previews.push({ s, draft }), s => commits.push(s),
    fn => { tick = fn; return 1; }, () => { tick = undefined; }, () => {},
  );
  return {
    previews, commits, cancel: controller.cancel,
    flush() { const fn = tick; tick = undefined; fn?.(16); },
    input(phase, x, y, tool = "Erase", second) {
      const contacts = [{ x, y, id: "1" }];
      if (second) contacts.push({ x: second, y, id: "2" });
      controller.input(state, { phase, size, contacts }, tool);
    },
  };
}

function tap(state, x, y, mode, size) {
  const h = harness(state, size);
  h.input("down", x, y, mode);
  h.input("up", x, y, mode);
  return h.commits[0];
}

test("preview coalesces, updates one RGBA buffer, commits final sample and restores exact source alpha", () => {
  const original = sums(), state = selected(), h = harness(state);
  h.input("down", 106, 143);
  h.flush();
  const first = h.previews[0].draft;
  assert.equal(first.cursor.diameter, 24);
  assert.equal(first.pixels[4 * (143 * 256 + 106) + 3], 0);
  h.input("move", 130, 143);
  h.input("move", 150, 143);
  h.flush();
  assert.equal(h.previews.length, 2);
  assert.equal(first.pixels, h.previews[1].draft.pixels);
  assert.notEqual(first.revision, h.previews[1].draft.revision);
  assert.equal(h.commits.length, 0);
  h.input("up", 190, 143);
  const erased = h.commits[0];
  assert.equal(cloud(erased).mask.alphaAt(190, 143), 0);
  assert.equal(cloud(state).mask, null);
  assert.equal(visibleHit(erased, { x: 106, y: 143 }, lookup).id, "Sun");
  const restored = tap(erased, 106, 143, "Restore");
  assert.equal(visibleHit(restored, { x: 106, y: 143 }, lookup).id, "Cloud");
  const pixels = maskedPixels(assets.get("Cloud"), cloud(restored).mask);
  assert.equal(pixels[4 * (143 * 256 + 106) + 3], 160);
  assert.equal(cloud(restored).mask.alphaAt(170, 143), 0);
  assert.equal(cloud(erased).mask.alphaAt(106, 143), 0);
  assert.deepEqual(sums(), original);
});

test("cancel and second contact discard uncommitted pixels and keep prior edits", () => {
  const state = tap(selected(), 155, 180);
  for (const pinch of [false, true]) {
    const h = harness(state);
    h.input("down", 106, 143);
    h.flush();
    if (pinch) {
      h.input("down", 106, 143, "Erase", 156);
      h.input("up", 81, 143, "Erase", 181);
      assert.equal(h.commits[0].document, state.document);
      assert.equal(h.commits[0].viewport.zoom, 2);
    } else {
      h.cancel();
      assert.equal(h.commits.length, 0);
    }
    h.flush();
    assert.deepEqual(h.previews.at(-1), { s: state, draft: undefined });
    assert.equal(cloud(state).mask.alphaAt(106, 143), 255);
    assert.equal(cloud(state).mask.alphaAt(155, 180), 0);
  }
});

test("source mapping agrees under rotation, scale, reorder, zoom, pan and layout changes", () => {
  let state = selected();
  for (const action of ["Transform", "Zoom", "Reorder"]) state = changeDemo(state, action);
  const p = documentToScreen(state.viewport, imageToDocument(cloud(state), { x: 106, y: 143 }));
  const results = [292, 363.42, 440].map(size =>
    cloud(tap(state, p.x * size / 256, p.y * size / 256, "Erase", size)).mask);
  assert.equal(results[0].alphaAt(106, 143), 0);
  for (const m of results) assert.deepEqual(m.copyAlpha(), results[0].copyAlpha());
});

test("brush cannot edit hidden pixels beyond the document or visible viewport", () => {
  let state = apply(selected(), { type: "moveLayer", id: "Cloud", dx: -155, dy: 0 });
  state = apply(state, { type: "panViewport", dx: 100, dy: 0 });
  assert.equal(tap(state, 51, 143), state);
  const edge = cloud(tap(state, 100, 143)).mask;
  assert.equal(edge.alphaAt(154, 143), 255);
  assert.equal(edge.alphaAt(155, 143), 0);
  state = apply(selected(), { type: "panViewport", dx: -100, dy: 0 });
  const cropped = cloud(tap(state, 0, 143)).mask;
  assert.equal(cropped.alphaAt(99, 143), 255);
  assert.equal(cropped.alphaAt(100, 143), 0);
});

test("all nine reference patches match source-over output and reject transparency errors", () => {
  const original = sums();
  const layers = maskFixture().document.layers.map(layer =>
    maskedPixels(assets.get(layer.source.ref), layer.mask));
  const read = (x, y) => {
    const i = (y * 256 + x) * 4;
    return layers.reduce((out, bytes) => {
      const alpha = bytes[i + 3] / 255;
      return out.map((v, k) => v * (1 - alpha) + (k === 3 ? 255 : bytes[i + k]) * alpha);
    }, [0, 0, 0, 0]);
  };
  assert.equal(checkMaskPixels(read), 9);
  assert.throws(() => checkMaskPixels((x, y) => x === 70 ? [0, 0, 0, 1] : read(x, y)), /mismatch/);
  assert.deepEqual(sums(), original);
});

test("renderer reuses masks by layer, handles bypass and releases replaced and reset resources", () => {
  let live = 0;
  const cache = imageCache(bytes => ({ bytes, n: ++live }), image => {
    assert.ok(image.bytes);
    image.bytes = null;
    live--;
  });
  function render(state, bypass) {
    const frame = describeFrame(state, bypass);
    cache.prepare(frame);
    const images = {};
    drawFrame(frame, {
      begin() {}, end() {},
      image(ref, matrix, mask, id) { images[id] = cache.get(ref, mask, id); },
    });
    assert.equal(cache.size, live);
    return images;
  }
  const original = render(selected());
  const state = maskFixture();
  const first = render(state);
  assert.equal(live, 4);
  assert.equal(render(changeDemo(state, "Transform")).Cloud, first.Cloud);
  assert.equal(render(changeDemo(state, "Reorder")).Sun, first.Sun);
  const bypass = render(state, "Cloud");
  assert.equal(bypass.Cloud, original.Cloud);
  assert.equal(bypass.Sun, first.Sun);
  assert.equal(first.Cloud.bytes, null);
  for (let n = 0; n < 20; n++) {
    render(maskFixture());
    assert.equal(live, 4);
    render(changeDemo(state, "Reset"));
    assert.equal(live, 2);
  }
  cache.dispose();
  assert.equal(live, 0);
});

test("panel protects original preview, switches fully hidden layers and clears only the target", () => {
  let state = demoSession(), panel = null;
  const controls = () => maskControls(state, panel, p => { panel = p; }, s => { state = s; });
  const button = label => controls().rows.flat().find(b => b.label === label);
  assert.equal(button("Edit mask").disabled, true);
  state = apply(maskFixture(), { type: "setLayerMask", id: "Cloud",
    mask: value(createMask(256, 256, new Uint8Array(65536))) });
  const original = state.document;
  controls().select("Cloud");
  button("Edit mask").press();
  button("Restore").press();
  button("Show original").press();
  assert.equal(controls().tool, "Original");
  assert.equal(button("Clear mask").disabled, true);
  assert.equal(tap(state, 106, 143, controls().tool), undefined);
  button("Show mask").press();
  assert.equal(controls().tool, "Restore");
  assert.equal(state.document, original);
  controls().select("Sun");
  assert.equal(state.selectedLayerId, "Sun");
  controls().select("Cloud");
  button("Clear mask").press();
  assert.equal(cloud(state).mask, null);
  assert.equal(state.document.layers[0], original.layers[0]);
  button("Done").press();
  assert.equal(controls().tool, null);
});
