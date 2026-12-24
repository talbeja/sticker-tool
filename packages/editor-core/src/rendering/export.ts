import type { EditorDocument } from "../document.ts";
import { inspectImage } from "../imageHeader.ts";
import { describeFrame } from "./frame.ts";

// Working choices, not a final preset policy. RGBA targets cost 4 and 16 MiB.
export const pngSizes = [1024, 2048] as const;

/** Only committed document data crosses the export boundary. The target
 * transform maps document units to output pixels, not display pixels. */
export function exportFrame(document: EditorDocument, size: number) {
  if (!document.layers.length) throw Error("Add an image before exporting.");
  if (!Number.isSafeInteger(size) || size < 1 || size > pngSizes[1])
    throw Error("Unsupported output size.");
  return describeFrame({
    document,
    selectedLayerId: null,
    viewport: { zoom: size / document.width, x: 0, y: 0 },
  });
}

export function checkedPng(bytes: Uint8Array | null, size: number) {
  if (!bytes) throw Error("PNG encoding failed.");
  const header = inspectImage(bytes);
  if (header.format !== "png" || header.width !== size || header.height !== size ||
      bytes[24] !== 8 || bytes[25] !== 6)
    throw Error("Expected an 8-bit RGBA PNG at the requested size.");
  return bytes;
}
