export { benchmark, type Sources } from "./benchmark.ts";
import { pacing } from "./benchmark.ts";
import { assets } from "./artwork.ts";
export { assets, artwork } from "./artwork.ts";
import { addImageLayer, reorderLayer, setLayerTransform, setLayerMask } from "../commands.ts";
import { createMask } from "../mask.ts";
import { createDocument } from "../document.ts";
import { createSession, type EditResult, type EditorSession } from "../session.ts";
import { panViewport, zoomViewportAt } from "../viewport.ts";
import { documentToImage } from "../geometry.ts";
import { clampZoom } from "../interaction/gestures.ts";
export * from "../interaction/controls.ts";
export type { BrushPreview, MaskTool } from "../interaction/brush.ts";
export { imageCache } from "./masked.ts";
export { checkFileSize, importImage, layerActions } from "../importImage.ts";

export const actions = ["Reorder", "Transform", "Zoom", "Reset"] as const;
export type Action = (typeof actions)[number];
function checked(result: EditResult) {
  if (!result.ok) throw new Error(result.error);
  return result.state;
}
export function demoSession() {
  const doc = createDocument(256);
  if (!doc.ok) throw new Error(doc.error);
  let state = createSession(doc.value);
  for (const ref of ["Sun", "Cloud"]) {
    state = checked(addImageLayer(state, ref, { ref, width: 256, height: 256 }));
  }
  return state;
}

export function changeDemo(state: EditorSession, action: Action) {
  const [first, last] = state.document.layers;
  switch (action) {
    case "Reset":
      return demoSession();
    case "Reorder":
      return checked(reorderLayer(state, first.id, 1));
    case "Transform":
      return checked(
        setLayerTransform(
          state,
          last.id,
          last.transform.rotation
            ? { x: 128, y: 128, scale: 1, rotation: 0 }
            : { x: 142, y: 112, scale: 0.82, rotation: Math.PI / 6 },
        ),
      );
    case "Zoom": {
      const zoomed = state.viewport.zoom !== 1;
      const factor = zoomed ? 0.8 : 1.25;
      const centered = checked(
        zoomViewportAt(state, clampZoom(state.viewport.zoom * factor) / state.viewport.zoom, {
          x: 128,
          y: 128,
        }),
      );
      return checked(panViewport(centered, zoomed ? -8 : 10, zoomed ? 4 : -5));
    }
  }
}

// Independent reference values in premultiplied RGBA, including Cloud over Sun.
const swatches = [
  ["Sun", 70, 68, 0, [0, 0, 0, 0]],
  ["Sun", 82, 68, 64, [64, 52, 17, 64]],
  ["Sun", 94, 68, 128, [128, 104, 34, 128]],
  ["Sun", 106, 68, 192, [192, 156, 50, 192]],
  ["Sun", 118, 68, 255, [255, 207, 67, 255]],
  ["Sun", 213, 89, 128, [64, 42, 9, 64]],
  ["Cloud", 106, 143, 128, [208, 200, 126, 255]],
  ["Cloud", 145, 129, 0, [255, 207, 67, 255]],
  ["Cloud", 155, 180, 0, [0, 0, 0, 0]],
] as const;

export function maskFixture() {
  let state = demoSession();
  for (const { id } of state.document.layers) {
    const bytes = new Uint8Array(256 * 256).fill(255);
    for (const [ref, x, y, alpha] of swatches) {
      if (ref !== id) continue;
      for (let row = y - 4; row <= y + 4; row++)
        bytes.fill(alpha, row * 256 + x - 4, row * 256 + x + 5);
    }
    const mask = createMask(256, 256, bytes);
    if (!mask.ok) throw new Error(mask.error);
    state = checked(setLayerMask(state, id, mask.value));
  }
  return state;
}

type ReadPixel = (x: number, y: number) => ArrayLike<number> | null;
function checkSample(read: ReadPixel, x: number, y: number, expected: readonly number[]) {
  const actual = read(x, y);
  if (!actual || expected.some(
    (v, k) => !Number.isFinite(actual[k]) || Math.abs(v - actual[k]) > (k === 3 && !v ? 0 : 2),
  )) throw new Error("Pixel mismatch at " + x + "," + y + " got " + actual + " expected " + expected);
}

export function checkMaskPixels(read: ReadPixel) {
  for (const [, x, y, , expected] of swatches) checkSample(read, x, y, expected);
  return swatches.length;
}

// Sample flat interiors, away from antialiasing and sampling boundaries.
export function checkPixels(
  state: EditorSession,
  read: ReadPixel,
) {
  const { zoom, x: tx, y: ty } = state.viewport;
  let count = 0;
  for (const [x, y] of [
    [8, 8],
    [96, 66],
    [106, 143],
    [145, 129],
    [155, 180],
    [213, 89],
    [197, 68],
    [65, 99],
    [111, 170],
  ]) {
    const sx = Math.floor(x * zoom + tx),
      sy = Math.floor(y * zoom + ty);
    if (sx < 0 || sy < 0 || sx >= 256 || sy >= 256) continue;
    const expected = [0, 0, 0, 0];
    let flat = true;
    for (const layer of state.document.layers) {
      const p = documentToImage(layer, { x, y });
      const bytes = assets.get(layer.source.ref)!;
      const i = (Math.floor(p.y) * 256 + Math.floor(p.x)) * 4;
      if (p.x < 2 || p.y < 2 || p.x >= 254 || p.y >= 254) {
        flat = false;
        break;
      }
      const coverage = layer.mask?.alphaAt(p.x, p.y) ?? 255;
      const a = Math.round(bytes[i + 3] * coverage / 255) / 255;
      for (let k = 0; k < 4; k++) {
        for (const offset of [-2, 0, 2])
          for (const row of [-512, 0, 512]) {
            if (bytes[i + k] !== bytes[i + k + 4 * (offset + row)]) flat = false;
          }
        expected[k] = (k === 3 ? 255 : bytes[i + k]) * a + expected[k] * (1 - a);
      }
    }
    if (!flat) continue;
    checkSample(read, sx, sy, expected);
    count++;
  }
  if (!count) throw new Error("No pixel samples");
  return count;
}

export function measureFrames(
  update: (state: EditorSession) => void,
  state: EditorSession,
  done: (summary: string) => void,
  schedule: (cb: (time: number) => void) => number,
  cancel: (id: number) => void,
  report?: (stats: ReturnType<typeof pacing>) => void,
) {
  const times: number[] = [];
  let start: number | undefined,
    previous = 0,
    id: number;
  function tick(now: number) {
    if (start === undefined) start = now;
    else times.push(now - previous);
    previous = now;
    const elapsed = now - start;
    if (elapsed >= 10000) {
      update(state);
      report?.(pacing(times));
      times.sort((a, b) => a - b);
      done(
        Math.round((times.length * 1000) / elapsed) +
          " fps · p95 " +
          Math.round(times[Math.floor(times.length * 0.95)]) +
          " ms",
      );
      return;
    }
    update(checked(panViewport(state, 12 * Math.sin(elapsed / 400), 0)));
    id = schedule(tick);
  }
  id = schedule(tick);
  return () => cancel(id);
}
