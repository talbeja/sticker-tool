import { pacing } from "../rendering/benchmark.ts";
import type { EditorSession } from "../session.ts";
import { applyCommand } from "../commands.ts";
import { assets } from "../rendering/artwork.ts";
import { brushGesture, type BrushPreview, type MaskTool } from "./brush.ts";
import type { BrushMode } from "../mask.ts";
import {
  advanceGesture,
  beginGesture,
  clampScale,
  clampZoom,
  selectionGeometry,
  type Artwork,
  type Gesture,
  type TouchFrame,
} from "./gestures.ts";

const artwork = new Map<string, Artwork>();
for (const [id, bytes] of assets) {
  const alphaAt = (x: number, y: number) => bytes[4 * (y * 256 + x) + 3];
  let left = 256,
    top = 256,
    right = 0,
    bottom = 0;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      if (!alphaAt(x, y)) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
    }
  }
  artwork.set(id, { alphaAt, bounds: { left, top, right, bottom } });
}
export const lookup = (id: string) => artwork.get(id)!;

export type MaskPanel = { mode: BrushMode; original: boolean } | null;
export function maskControls(
  state: EditorSession,
  panel: MaskPanel,
  change: (next: MaskPanel) => void,
  commit: (next: EditorSession) => void,
) {
  const layer = state.document.layers.find(l => l.id === state.selectedLayerId);
  const tool: MaskTool = panel?.original ? "Original" : panel?.mode ?? null;
  const button = (label: string, press: () => void, disabled = false, pressed?: boolean) =>
    ({ label, press, disabled, pressed });
  const choose = (mode: BrushMode) => change({ mode, original: false });
  const rows = !panel || !layer
    ? [[button("Edit mask", () => choose("Erase"), !layer)]]
    : [
        (["Erase", "Restore"] as const).map(mode =>
          button(mode, () => choose(mode), false, tool === mode)),
        [
          button(panel.original ? "Show mask" : "Show original",
            () => change({ ...panel, original: !panel.original }), !layer.mask, panel.original),
          button("Clear mask", () => {
            commit(applyCommand(state, { type: "clearLayerMask", id: layer.id }).state);
            choose(panel.mode);
          }, !layer.mask || panel.original),
          button("Done", () => change(null)),
        ],
      ];
  return {
    rows, tool,
    select(id: string) {
      if (panel) choose(panel.mode);
      commit(applyCommand(state, { type: "selectLayer", id }).state);
    },
  };
}

export function overlay(state: EditorSession, size: number) {
  const box = selectionGeometry(state, size, lookup);
  if (!box) return;
  const lines = box.corners.map((p, i) => {
    const q = box.corners[(i + 1) % 4];
    const width = Math.hypot(q.x - p.x, q.y - p.y);
    return {
      width,
      left: (p.x + q.x - width) / 2,
      top: (p.y + q.y) / 2 - 1,
      angle: Math.atan2(q.y - p.y, q.x - p.x) + "rad",
    };
  });
  return {
    lines,
    handles: [
      { ...box.rotate, icon: "↻" },
      { ...box.resize, icon: "⤢" },
    ],
  };
}

export const adjustments = [
  ["←", "Move left"],
  ["→", "Move right"],
  ["↑", "Move up"],
  ["↓", "Move down"],
  ["−", "Shrink layer"],
  ["+", "Enlarge layer"],
  ["↶", "Rotate left"],
  ["↷", "Rotate right"],
] as const;
export type Adjustment = (typeof adjustments)[number][1] | "Zoom out" | "Zoom in";
export function adjust(state: EditorSession, action: Adjustment) {
  if (action === "Zoom out" || action === "Zoom in") {
    const z = state.viewport.zoom;
    return applyCommand(state, {
      type: "zoomViewportAt",
      focalPoint: { x: 128, y: 128 },
      factor: clampZoom(z * (action === "Zoom in" ? 1.25 : 0.8)) / z,
    }).state;
  }
  const layer = state.document.layers.find((l) => l.id === state.selectedLayerId);
  if (!layer) return state;
  const { id, transform } = layer;
  switch (action) {
    case "Rotate left":
    case "Rotate right":
      return applyCommand(state, {
        type: "rotateLayer",
        id,
        radians: ((action === "Rotate left" ? -1 : 1) * Math.PI) / 36,
      }).state;
    case "Shrink layer":
    case "Enlarge layer":
      return applyCommand(state, {
        type: "setLayerTransform",
        id,
        transform: {
          ...transform,
          scale: clampScale(transform.scale * (action === "Shrink layer" ? 1 / 1.1 : 1.1)),
        },
      }).state;
    default:
      return applyCommand(state, {
        type: "moveLayer",
        id,
        dx: action === "Move left" ? -1 : action === "Move right" ? 1 : 0,
        dy: action === "Move up" ? -1 : action === "Move down" ? 1 : 0,
      }).state;
  }
}

// The adapters own contact tracking. This controller owns only the current preview.
// Dropping the second finger ends navigation. Remaining moves cannot start a drag.
export function interaction(
  preview: (state: EditorSession, draft?: BrushPreview) => void,
  commit: (state: EditorSession) => void,
  schedule: (cb: (time: number) => void) => number,
  unschedule: (id: number) => void,
  report: (stats: string) => void,
) {
  let active: Gesture | ReturnType<typeof brushGesture>, pending: number | undefined;
  let events = 0,
    frames = 0,
    first = 0,
    last = 0;
  const intervals: number[] = [];
  function draw(time: number) {
    pending = undefined;
    if (!active) return;
    // Bound diagnostic memory even if the contact is held indefinitely.
    if (frames) intervals[(frames - 1) % 2048] = time - last;
    else first = time;
    frames++;
    last = time;
    if ("draft" in active) preview(active.start, active.draft);
    else preview(active.preview);
  }
  function finish(cancel: boolean) {
    if (!active) return;
    if (pending !== undefined) unschedule(pending);
    pending = undefined;
    const { start, target } = active;
    const state = cancel ? start : "draft" in active ? active.commit() : active.preview;
    active = undefined;
    if (cancel) preview(start);
    else commit(state);
    intervals.sort((a, b) => a - b);
    const fps = last > first ? Math.round((1000 * (frames - 1)) / (last - first)) : 0;
    const p95 = Math.round(intervals[Math.floor(intervals.length * 0.95)] ?? 0);
    report(
      JSON.stringify({
        ...pacing(intervals),
        target,
        cancel,
        events,
        frames,
        fps,
        p95,
        selected: state.selectedLayerId,
        viewport: state.viewport,
        layers: state.document.layers.map((l) => [l.id, l.transform]),
      }),
    );
    frames = events = first = last = intervals.length = 0;
  }
  return {
    cancel: () => finish(true),
    input(state: EditorSession, frame: TouchFrame, tool: MaskTool = null) {
      if (
        frame.contacts.length > 2 ||
        !frame.contacts.length ||
        frame.size <= 0 ||
        (active && active.size !== frame.size)
      )
        return finish(true);
      if (frame.phase === "down") {
        if (frame.contacts.length === 2) {
          if (pending !== undefined) unschedule(pending);
          pending = undefined;
          active = beginGesture(active?.start ?? state, frame, lookup);
        } else if (tool === "Original") return;
        else active = tool ? brushGesture(state, frame, tool) : beginGesture(state, frame, lookup);
      } else if (active) {
        if ("draft" in active) active.advance(frame);
        else active = advanceGesture(active, frame);
      }
      if (!active) return;
      events++;
      if (frame.phase === "up") return finish(false);
      if (pending === undefined && active.moved) pending = schedule(draw);
      if (frame.phase === "down" && active.second) preview(active.start);
    },
  };
}
