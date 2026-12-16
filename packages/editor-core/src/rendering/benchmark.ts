import { addImageLayer, setLayerMask, rotateLayer } from "../commands.ts";
import { createDocument } from "../document.ts";
import { beginStroke } from "../mask.ts";
import { createSession, type EditorSession, type EditResult } from "../session.ts";
import { assets } from "./artwork.ts";

export function pacing(intervals: number[]) {
  const sorted = intervals.slice().sort((a, b) => a - b);
  const elapsed = sorted.reduce((a, b) => a + b, 0);
  const at = (p: number) => sorted[Math.floor(sorted.length * p)] ?? 0;
  return {
    samples: sorted.length,
    fps: elapsed ? Math.round((sorted.length * 1000) / elapsed) : 0,
    p50: at(0.5),
    p95: at(0.95),
    max: sorted.at(-1) ?? 0,
  };
}

export type Sources = ReadonlyMap<string, { width: number; height: number; pixels: Uint8Array }>;
export type StressTarget = {
  draw(state: EditorSession): void;
  read(): ArrayLike<number> | null;
  size(): number;
  dispose(): void;
};

function checked(result: EditResult) {
  if (!result.ok) throw Error(result.error);
  return result.state;
}

export function stressFixture(width: number, height: number) {
  const pixels = new Uint8Array(width * height * 4);
  // Opaque red on the left, transparent on the right to expose the reference layer.
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width / 2; x++) {
      const i = 4 * (y * width + x);
      pixels[i] = pixels[i + 3] = 255;
    }
  }
  const sources: Sources = new Map([
    ["Cloud", { width: 256, height: 256, pixels: assets.get("Cloud")! }],
    ["Stress", { width, height, pixels }],
  ]);
  const doc = createDocument(256);
  if (!doc.ok) throw Error(doc.error);
  const base = checked(
    addImageLayer(createSession(doc.value), "Cloud", { ref: "Cloud", width: 256, height: 256 }),
  );
  const state = checked(
    addImageLayer(
      base,
      "Stress",
      { ref: "Stress", width, height },
      { x: 128, y: 128, scale: 256 / width, rotation: 0 },
    ),
  );
  return { state, sources, pixels };
}

function checksum(pixels: Uint8Array) {
  let hash = 0;
  for (let i = 0; i < pixels.length; i++) hash = (Math.imul(hash, 31) + pixels[i]) | 0;
  return hash;
}

// Each draw is followed by a synchronous pixel probe. These timings include readback.
export async function benchmark(
  open: (sources: Sources) => StressTarget,
  progress: (message: string) => void,
  cancelled: () => boolean,
  renders: () => number,
  next: () => Promise<void>,
  now: () => number,
  log: (summary: string) => void,
  widths = [256, 1024, 2048, 4000],
) {
  let summary = "P6 complete";
  for (const width of widths) {
    const height = width === 256 ? width : (width * 3) / 4;
    if (cancelled()) return "Cancelled";
    progress("Testing " + width + " × " + height);
    await next();
    if (cancelled()) return "Cancelled";
    const start = now();
    const { state, sources, pixels } = stressFixture(width, height);
    const sourceMs = now() - start;
    const before = checksum(pixels);
    const upload = now();
    const target = open(sources);
    const createImageMs = now() - upload;
    const intervals: number[] = [];
    const edits: number[] = [];
    const masks: number[] = [];
    let firstDrawMs = 0,
      peak = 0,
      cleanupMs = 0;
    const initial = renders();
    function draw(s: EditorSession, erased = false) {
      target.draw(s);
      const p = target.read();
      const value = erased ? 0 : 255;
      if (!p || p[0] !== value || p[1] !== 0 || p[2] !== 0 || p[3] !== value)
        throw Error("Stress pixel mismatch at " + width);
      peak = Math.max(peak, target.size());
      if (peak > 3) throw Error("Stress cache overflow");
    }
    try {
      const first = now();
      draw(state);
      firstDrawMs = now() - first;
      let last = now();
      let current = state;
      for (let i = 0; i < 16; i++) {
        await next();
        if (cancelled()) return "Cancelled";
        const t = now();
        intervals.push(t - last);
        last = t;
        if (i < 12) {
          draw(checked(rotateLayer(state, "Stress", i * 0.01)));
        } else {
          const erase = i % 2 === 0;
          const stroke = beginStroke(current.document.layers[1], erase ? "Erase" : "Restore");
          stroke.paint({ x: (16 * width) / 256, y: height / 2 });
          stroke.paint({ x: (18 * width) / 256, y: height / 2 });
          const mask = stroke.finish();
          if (!mask) throw Error("Missing stress mask");
          current = checked(setLayerMask(current, "Stress", mask));
          masks.push(now() - t);
          const edit = now();
          draw(current, erase);
          edits.push(now() - edit);
        }
      }
      draw(state);
      if (target.size() !== 2 || checksum(pixels) !== before) throw Error("Stress reset failed");
    } finally {
      const cleanup = now();
      target.dispose();
      cleanupMs = now() - cleanup;
    }
    log(
      JSON.stringify({
        width,
        height,
        sourceMs,
        createImageMs,
        firstDrawMs,
        masks,
        edits,
        cleanupMs,
        peak,
        updates: renders() - initial,
        ...pacing(intervals.slice(1)),
      }),
    );
    summary = "P6 complete · " + width + " px · " + Math.round(edits[0]) + " ms erase draw";
    progress(width + " px · " + Math.round(edits[0]) + " ms erase draw");
    await next();
  }
  return cancelled() ? "Cancelled" : summary;
}
