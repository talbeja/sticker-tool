import assert from "node:assert/strict";
import test from "node:test";
import {
  beginGesture,
  advanceGesture,
  visibleHit,
  selectionGeometry,
  screenToDocument,
  imageToDocument,
  documentToScreen,
} from "../index.ts";
import {
  lookup,
  demoSession,
  adjust,
  adjustments,
  assets,
  changeDemo,
  interaction,
} from "../src/rendering/demo.ts";
import { apply, closePoint } from "./fixtures.mjs";

const point = (x, y, id = "1") => ({ x, y, id });
const touch = (phase, contacts, size = 256) => ({ phase, contacts, size });
const selected = () => apply(demoSession(), { type: "selectLayer", id: "Sun" });
const place = (s) => s.document.layers.find((l) => l.id === "Sun").transform;
const near = (x, y) => assert.ok(Math.abs(x - y) <= 1e-6, x + " != " + y);
function drag(state, from, to, size = 256) {
  const g = beginGesture(state, touch("down", [from], size), lookup);
  return advanceGesture(g, touch("up", [to], size)).preview;
}

test("transparent padding passes through and translucent pixels obey stacking and clipping", () => {
  const s = demoSession();
  assert.equal(visibleHit(s, point(96, 66), lookup).id, "Sun");
  assert.equal(visibleHit(s, point(106, 143), lookup).id, "Cloud");
  assert.equal(visibleHit(changeDemo(s, "Reorder"), point(106, 143), lookup).id, "Sun");
  assert.equal(visibleHit(s, point(1, 1), lookup), undefined);
  const off = apply(s, { type: "moveLayer", id: "Sun", dx: -100, dy: 0 });
  assert.equal(visibleHit(off, point(-4, 66), lookup), undefined);
});

test("tap slop, clear selection and empty-space pan preserve document identity", () => {
  const s = demoSession(),
    tap = drag(s, point(96, 66), point(99, 69));
  assert.equal(tap.selectedLayerId, "Sun");
  assert.equal(tap.document, s.document);
  assert.equal(drag(tap, point(8, 9), point(9, 9)).selectedLayerId, null);
  const pan = drag(tap, point(8, 9), point(-2, 27));
  assert.deepEqual(pan.viewport, { x: -10, y: 18, zoom: 1 });
  assert.equal(pan.document, s.document);
  assert.equal(pan.selectedLayerId, "Sun");
});

test("dragging a rotated layer under zoom is identical at different layout sizes", () => {
  let s = apply(selected(), { type: "rotateLayer", id: "Sun", radians: 0.35 });
  s = apply(s, { type: "zoomViewportAt", focalPoint: point(96, 80), factor: 1.5 });
  const p = documentToScreen(s.viewport, imageToDocument(s.document.layers[0], point(90, 70)));
  for (const size of [292, 363, 440]) {
    const k = size / 256;
    const to = drag(s, point(p.x * k, p.y * k), point((p.x + 30) * k, (p.y - 15) * k), size);
    closePoint(place(to), { x: 148, y: 118 });
    assert.equal(to.document.layers[1], s.document.layers[1]);
    assert.equal(to.viewport, s.viewport);
  }
});

test("handles use the original pivot, clamp resize, and unwrap rotation across pi", () => {
  const s = selected(),
    box = selectionGeometry(s, 256, lookup);
  const resized = drag(s, { ...box.resize, id: "1" }, point(128, 128));
  near(place(resized).scale, 0.1);
  near(place(drag(s, { ...box.resize, id: "1" }, point(2000, 2000))).scale, 8);
  const radians = Math.PI - 0.04 - Math.atan2(-111, 97);
  const turned = apply(s, {
    type: "setLayerTransform",
    id: "Sun",
    transform: { ...place(s), rotation: radians, scale: 0.6 },
  });
  const { rotate } = selectionGeometry(turned, 256, lookup);
  const result = drag(turned, { ...rotate, id: "1" }, point(rotate.x, 256 - rotate.y));
  near(place(result).rotation, radians + 0.08);
  closePoint(place(result), place(s));
  near(place(result).scale, 0.6);
});

test("pinch tracks stable contact IDs, moving midpoint, zoom limits and coincident contacts", () => {
  const s = selected();
  const g = beginGesture(s, touch("down", [point(75, 80), point(125, 80, "2")]), lookup);
  for (const [span, zoom] of [
    [0, 0.25],
    [100, 2],
    [800, 8],
  ]) {
    const next = advanceGesture(
      g,
      touch("move", [point(135 + span / 2, 90, "2"), point(135 - span / 2, 90)]),
    ).preview;
    near(next.viewport.zoom, zoom);
    closePoint(screenToDocument(next.viewport, point(135, 90)), point(100, 80));
    assert.equal(next.document, s.document);
    assert.equal(next.selectedLayerId, "Sun");
  }
  const same = beginGesture(s, touch("down", [point(20, 20), point(20, 20, "2")]), lookup);
  assert.equal(
    advanceGesture(same, touch("up", [point(30, 30), point(50, 60, "2")])).preview.viewport.zoom,
    1,
  );
});

function harness() {
  const s = selected(),
    draws = [],
    commits = [],
    stats = [];
  let callback;
  const control = interaction(
    (x) => draws.push(x),
    (x) => commits.push(x),
    (fn) => {
      assert.equal(callback, undefined);
      callback = fn;
      return 0;
    },
    () => {
      callback = undefined;
    },
    (msg) => stats.push(JSON.parse(msg)),
  );
  return {
    s,
    draws,
    commits,
    stats,
    control,
    tick() {
      const fn = callback;
      callback = undefined;
      fn?.(16);
    },
    input(phase, ...contacts) {
      control.input(s, touch(phase, contacts));
    },
  };
}

test("frame coalescing, final sample and cancel do not publish intermediate sessions", () => {
  const h = harness();
  h.input("down", point(96, 66));
  for (let x = 100; x <= 120; x++) h.input("move", point(x, 66));
  h.tick();
  assert.equal(h.draws.length, 1);
  assert.equal(h.commits.length, 0);
  near(place(h.draws[0]).x, 152);
  h.input("move", point(140, 66));
  h.control.cancel();
  h.tick();
  assert.equal(h.draws.at(-1), h.s);
  assert.equal(h.commits.length, 0);
  h.input("down", point(96, 66));
  h.input("up", point(130, 66));
  near(place(h.commits[0]).x, 162);
});

test("a second contact rolls back a provisional move and lifting a finger cannot drag", () => {
  const h = harness();
  h.input("down", point(96, 66));
  h.input("move", point(125, 66));
  h.tick();
  h.input("down", point(125, 66), point(175, 66, "2"));
  assert.equal(h.draws.at(-1), h.s);
  h.input("up", point(100, 66), point(200, 66, "2"));
  h.input("move", point(125, 80));
  h.input("up", point(140, 90));
  assert.equal(h.commits.length, 1);
  assert.equal(h.commits[0].document, h.s.document);
  assert.equal(h.commits[0].viewport.zoom, 2);
});

test("button pairs reverse and source bytes survive repeated gestures and zoom limits", () => {
  const copies = Array.from(assets.values(), (bytes) => bytes.slice());
  let s = selected();
  for (const [, name] of adjustments) s = adjust(s, name);
  closePoint(place(s), place(selected()));
  near(place(s).rotation, 0);
  near(place(s).scale, 1);
  for (let i = 0; i < 20; i++) s = adjust(s, "Zoom in");
  near(s.viewport.zoom, 8);
  for (let i = 0; i < 40; i++) s = adjust(s, "Zoom out");
  near(s.viewport.zoom, 0.25);
  for (let i = 0; i < 50; i++) drag(selected(), point(96, 66), point(i, 66));
  assert.deepEqual(Array.from(assets.values()), copies);
});

test("equivalent batched and per-pointer traces agree after pinch, rotate and resize", () => {
  function replay(size, batched) {
    const k = size / 256;
    let s = selected();
    const p = (x, y, id) => point(x * k, y * k, id);
    const a = p(80, 110),
      b = p(160, 110, "2");
    const first = p(74, 105),
      second = p(168, 112, "2");
    let g = beginGesture(s, touch("down", [a, b], size), lookup);
    if (!batched) g = advanceGesture(g, touch("move", [first, b], size));
    s = advanceGesture(g, touch("up", [second, first], size)).preview;
    for (const key of ["resize", "rotate"]) {
      // Use identical normalized inputs even when a 16 dp handle inset is clamped at the edge.
      const h = selectionGeometry(s, 363, lookup)[key];
      const x = (h.x * 256) / 363, y = (h.y * 256) / 363;
      s = drag(s, p(x, y), p(x - 14, y + 20), size);
    }
    return s;
  }
  const native = replay(363, true),
    web = replay(363.42, false);
  closePoint(native.viewport, web.viewport);
  near(native.viewport.zoom, web.viewport.zoom);
  closePoint(place(native), place(web));
  near(place(native).scale, place(web).scale);
  near(place(native).rotation, place(web).rotation);
  assert.notEqual(place(native).scale, 1);
  assert.notEqual(place(native).rotation, 0);
});

test("extra contacts and layout changes invalidate queued edits", () => {
  for (const frame of [
    touch("down", [point(2, 3), point(3, 4, "2"), point(2, 8, "3")]),
    touch("move", [point(100, 80)], 320),
  ]) {
    const h = harness();
    h.input("down", point(96, 66));
    h.input("move", point(130, 90));
    h.control.input(h.s, frame);
    h.tick();
    h.input("up", point(130, 90));
    assert.equal(h.draws.at(-1), h.s);
    assert.equal(h.commits.length, 0);
  }
});
