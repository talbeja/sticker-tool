import test from "node:test";
import assert from "node:assert/strict";
import init from "canvaskit-wasm";
import {
  addImageLayer, checkedPng, createDocument, createMask, createSession,
  describeFrame, exportFrame, moveLayer, panViewport, reorderLayer, setLayerMask, zoomViewportAt,
} from "@sticker/editor-core";
import { imageCache } from "@sticker/editor-core/demo";
import { compose, encodePng } from "../rendering/composition.ts";

const kit = await init();
const info = {
  colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Unpremul,
  colorSpace: kit.ColorSpace.SRGB,
};
function solid(width, height, rgba) {
  return { width, height, pixels: Uint8Array.from(Array(width * height).fill(rgba).flat()) };
}
function fixture(t) {
  const sources = new Map([
    ["blue", solid(2, 2, [0, 0, 255, 255])],
    ["red", solid(4, 2, [255, 0, 0, 128])],
  ]);
  const images = imageCache((pixels, width, height) =>
    kit.MakeImage({ ...info, width, height }, pixels, width * 4), image => image.delete(), sources);
  t.after(images.dispose);
  const empty = createSession(createDocument(8).value);
  const base = addImageLayer(empty, "b", { ref: "blue", width: 2, height: 2 },
    { x: 4.5, y: 2.5, rotation: 0, scale: 0.5 }).state;
  const top = addImageLayer(base, "r", { ref: "red", width: 4, height: 2 },
    { x: 5, y: 3, rotation: Math.PI / 2, scale: 0.5 }).state;
  const mask = createMask(4, 2, Uint8Array.of(255, 0, 128, 255, 255, 0, 255, 255)).value;
  return { empty, images, state: setLayerMask(top, "r", mask).state };
}

function decode(bytes) {
  const image = kit.MakeImageFromEncoded(bytes);
  try {
    assert.deepEqual([image.width(), image.height()], [16, 16]);
    const rgba = image.readPixels(0, 0, { ...info, width: 16, height: 16 });
    return (x, y) => Array.from(rgba.slice(4 * (16*y+x), 4 * (16*y+x+1)));
  } finally {
    image.delete();
  }
}

test("PNG round trip: source resolution, rotated mask, source-over, order and clipping", t => {
  const { images, state } = fixture(t);
  const png = s => encodePng(kit, images, s.document, 16);
  const bytes = png(state);
  const pixel = decode(bytes);
  assert.deepEqual(pixel(0, 0), [0, 0, 0, 0]);
  assert.deepEqual(pixel(10, 4), [255, 0, 0, 128]);
  assert.deepEqual(pixel(10, 5), [0, 0, 0, 0]);
  assert.deepEqual(pixel(10, 6), [255, 0, 0, 64]);
  assert.deepEqual(pixel(9, 4), [128, 0, 127, 255]);
  assert.deepEqual(pixel(9, 5), [0, 0, 255, 255]);
  assert.deepEqual(decode(png(reorderLayer(state, "r", 0).state))(9, 4), [0, 0, 255, 255]);
  const clipped = decode(png(moveLayer(state, "r", 3, 0).state));
  assert.deepEqual(clipped(15, 4), [255, 0, 0, 128]);
  assert.deepEqual(clipped(10, 4), [0, 0, 0, 0]);
  assert.throws(() => checkedPng(bytes, 32));
  assert.throws(() => checkedPng(bytes.slice(0, -1), 16));
});

test("a zoomed and panned preview, brush draft or mask bypass cannot leak into PNG", t => {
  const { images, state } = fixture(t);
  const expected = encodePng(kit, images, state.document, 16);
  const zoomed = zoomViewportAt(state, 3, { x: 4, y: 4 }).state;
  const moved = panViewport(zoomed, 1, -2).state;
  const preview = kit.MakeSurface(32, 32);
  t.after(() => preview.dispose());
  compose(kit, preview, images, describeFrame(moved), 4,
    { id: "r", pixels: new Uint8Array(4 * 2 * 4), revision: {} });
  assert.deepEqual(encodePng(kit, images, moved.document, 16), expected);
  compose(kit, preview, images, describeFrame(moved, "r"), 4);
  assert.deepEqual(encodePng(kit, images, moved.document, 16), expected);
});

test("empty, invalid size and encoder failure leave the composition reusable", t => {
  const { images, empty, state } = fixture(t);
  assert.throws(() => exportFrame(empty.document, 16), /Add an image/);
  for (const size of [0, NaN, 1.5, 1e9]) assert.throws(() => exportFrame(state.document, size));
  const expected = encodePng(kit, images, state.document, 16);
  const released = [];
  const broken = Object.create(kit);
  broken.MakeSurface = (w, h) => {
    const surface = kit.MakeSurface(w, h);
    surface.makeImageSnapshot = () => ({
      encodeToBytes: () => null, delete: () => released.push("snapshot"),
    });
    const dispose = surface.dispose.bind(surface);
    surface.dispose = () => { dispose(); released.push("surface"); };
    return surface;
  };
  assert.throws(() => encodePng(broken, images, state.document, 16), /encoding failed/);
  assert.deepEqual(released, ["snapshot", "surface"]);
  assert.deepEqual(encodePng(kit, images, state.document, 16), expected);
});
