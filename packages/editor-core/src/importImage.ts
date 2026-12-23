import { addImageLayer, removeLayer, reorderLayer, selectLayer } from "./commands.ts";
import { inspectImage } from "./imageHeader.ts";
import type { ImageLayer } from "./layer.ts";
import { ownPixels } from "./rendering/artwork.ts";
import { createSession, type EditorSession } from "./session.ts";

// Provisional editing guards, not device RAM guarantees or product limits.
const MiB = 1024 * 1024;
const limits = { file: 20 * MiB, side: 4096, pixels: 12_000_000, layers: 8, working: 192 * MiB };

export function checkFileSize(size: number) {
  if (!Number.isSafeInteger(size) || size <= 0) throw Error("Cannot read this file. Choose a local image.");
  if (size > limits.file) throw Error("Choose an image file up to 20 MiB.");
}

function checkBudget(state: EditorSession, width: number, height: number, bytes: number) {
  const count = width * height;
  if (Math.max(width, height) > limits.side || count > limits.pixels)
    throw Error("Choose a smaller image (up to 4096 px per side and 12 MP).");
  let total = count, largest = count;
  for (const { source } of state.document.layers) {
    const n = source.width * source.height;
    total += n;
    largest = Math.max(largest, n);
  }
  // Original RGBA, renderer copy, masked image and mask per layer; allow
  // overlapping stroke buffers / image replacement or a temporary decode.
  const peak = 13 * total + Math.max(11 * largest, 8 * count + 2 * bytes);
  if (peak > limits.working)
    throw Error("Not enough editing memory. Choose a smaller image or remove a layer.");
}

// Decoder receives neutral EXIF. Map raw pixels exactly once, including
// reflections where neither dimensions nor aspect ratio reveal orientation.
export function orientRGBA(raw: Uint8Array, w: number, h: number, orientation: number) {
  if (orientation === 1) return { width: w, height: h, pixels: new Uint8Array(raw) };
  const swap = orientation >= 5;
  const width = swap ? h : w, height = swap ? w : h;
  const flipX = [2, 3, 6, 7].includes(orientation);
  const flipY = [3, 4, 7, 8].includes(orientation);
  const pixels = new Uint8Array(raw.length);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      const u = swap ? y : x, v = swap ? x : y;
      const j = 4 * ((flipY ? height - 1 - v : v) * width + (flipX ? width - 1 - u : u));
      pixels[j] = raw[i];
      pixels[j + 1] = raw[i + 1];
      pixels[j + 2] = raw[i + 2];
      pixels[j + 3] = raw[i + 3];
    }
  }
  return { width, height, pixels };
}

/** Takes ownership of temporary file bytes. Publish only after the renderer
 * has allocated the original. No prior session object is modified. */
export async function importImage(
  state: EditorSession,
  bytes: Uint8Array,
  decode: (bytes: Uint8Array, width: number, height: number) => Uint8Array | Promise<Uint8Array>,
  stage: (layer: ImageLayer) => void,
) {
  checkFileSize(bytes.length);
  const { layers, width: size } = state.document;
  if (layers.length >= limits.layers) throw Error("Remove a layer before adding another image.");
  let header;
  try {
    header = inspectImage(bytes);
  } catch {
    throw Error("Cannot open this file. Choose a valid static JPEG, PNG or WebP.");
  }
  checkBudget(state, header.width, header.height, bytes.length);
  let raw: Uint8Array;
  try {
    raw = await decode(bytes, header.width, header.height);
    if (!(raw instanceof Uint8Array) || raw.length !== header.width * header.height * 4) throw Error();
  } catch {
    throw Error("Cannot decode this image. Try another static JPEG, PNG or WebP.");
  }
  const { width, height, pixels } = orientRGBA(raw, header.width, header.height, header.orientation);
  let n = 1;
  while (layers.some(l => l.id === `Image ${n}`)) n++;
  const id = `Image ${n}`;
  const added = addImageLayer(state, id, { ref: id, width, height }, {
    x: size / 2, y: size / 2, rotation: 0, scale: size / Math.max(width, height),
  });
  if (!added.ok) throw Error("Could not add image.");
  const layer = added.state.document.layers[layers.length];
  ownPixels(layer.source, pixels);
  const next = selectLayer(added.state, id).state;
  try {
    stage(layer);
  } catch {
    throw Error("Cannot prepare this image. Try a smaller one.");
  }
  return next;
}

export function layerActions(state: EditorSession) {
  const { layers } = state.document;
  const id = state.selectedLayerId;
  const index = layers.findIndex(layer => layer.id === id);
  function move(label: string, to: number) {
    return {
      label, disabled: !id || to < 0 || to >= layers.length,
      apply: () => id ? reorderLayer(state, id, to).state : state,
    };
  }
  return [
    move("Raise", index + 1), move("Lower", index - 1),
    {
      label: "Remove", disabled: !id,
      apply() {
        if (!id) return state;
        const next = removeLayer(state, id).state;
        const neighbor = layers[index - 1] ?? layers[index + 1];
        return neighbor ? selectLayer(next, neighbor.id).state : next;
      },
    },
    {
      label: "Reset", disabled: false,
      apply: () => createSession(Object.freeze({ ...state.document, layers: Object.freeze([]) })),
    },
  ];
}
