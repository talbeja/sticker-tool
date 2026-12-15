import { interaction, type BrushPreview, type MaskTool } from "@sticker/editor-core/demo";
import type { Contact, EditorSession, TouchFrame } from "@sticker/editor-core";

export function bindPointer(
  canvas: HTMLCanvasElement,
  state: EditorSession,
  preview: (s: EditorSession, draft?: BrushPreview) => void,
  commit: (s: EditorSession) => void,
  renders: () => number,
  busy: { current: boolean },
  tool: MaskTool,
) {
  const fingers = new Map<number, Contact>();
  let initial = 0;
  const gestures = interaction(
    preview,
    commit,
    (cb) => requestAnimationFrame(cb),
    (id) => cancelAnimationFrame(id),
    (stats) => console.log("Gesture", stats, "shell updates", renders() - initial),
  );
  function send(e: PointerEvent, phase: TouchFrame["phase"]) {
    const rect = canvas.getBoundingClientRect();
    const size = rect.width;
    fingers.set(e.pointerId, {
      id: String(e.pointerId),
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
    gestures.input(state, { phase, size, contacts: Array.from(fingers.values()) }, tool);
  }
  function down(e: PointerEvent) {
    if (e.button !== 0) return;
    if (!fingers.size) initial = renders();
    busy.current = true;
    canvas.setPointerCapture(e.pointerId);
    send(e, "down");
  }
  function move(e: PointerEvent) {
    if (fingers.has(e.pointerId)) send(e, "move");
  }
  function up(e: PointerEvent) {
    if (!fingers.has(e.pointerId)) return;
    send(e, "up");
    fingers.delete(e.pointerId);
    busy.current = fingers.size > 0;
  }
  function cancel() {
    gestures.cancel();
    const ids = Array.from(fingers.keys());
    fingers.clear();
    busy.current = false;
    for (const id of ids) if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  function lost(e: PointerEvent) {
    if (fingers.has(e.pointerId)) cancel();
  }
  const listeners = {
    pointerdown: down,
    pointermove: move,
    pointerup: up,
    pointercancel: lost,
    lostpointercapture: lost,
  };
  for (const [name, handler] of Object.entries(listeners))
    canvas.addEventListener(name, handler as EventListener);
  window.addEventListener("blur", cancel);
  window.addEventListener("resize", cancel);
  document.addEventListener("visibilitychange", cancel);
  return () => {
    cancel();
    for (const [name, handler] of Object.entries(listeners))
      canvas.removeEventListener(name, handler as EventListener);
    window.removeEventListener("blur", cancel);
    window.removeEventListener("resize", cancel);
    document.removeEventListener("visibilitychange", cancel);
  };
}
