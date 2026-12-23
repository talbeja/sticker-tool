import * as DocumentPicker from "expo-document-picker";
import { File, FileMode } from "expo-file-system";
import { checkFileSize } from "@sticker/editor-core/demo";

export interface PickedImage {
  readonly uri: string;
  readonly size?: number;
}

const CHUNK = 1 << 20;

/**
 * Open Android's system document picker without copying the chosen image into
 * the app cache. copyToCacheDirectory: false returns the system-granted
 * content:// URI, readable through SAF without storage permissions or leaving
 * a picker copy behind. Nothing is written or deleted.
 */
export async function pickImageFile(): Promise<PickedImage | null> {
  let result: DocumentPicker.DocumentPickerResult;
  try {
    result = await DocumentPicker.getDocumentAsync({
      type: "image/*",
      copyToCacheDirectory: false,
      multiple: false,
    });
  } catch {
    throw new Error("Could not open the image picker. Try again.");
  }
  if (result.canceled || !result.assets.length) return null;
  const asset = result.assets[0];
  if (!asset || typeof asset.uri !== "string" || !asset.uri) {
    throw new Error("Could not read the selected image. Choose a local image.");
  }
  if (!asset.uri.startsWith("content://") && !asset.uri.startsWith("file://")) {
    throw new Error("Could not read the selected image. Choose a local image.");
  }
  return {
    uri: asset.uri,
    size: typeof asset.size === "number" ? asset.size : undefined,
  };
}

/**
 * Check the compressed byte size through FileSystem before reading, then read
 * at most that many bytes. The returned buffer is temporary and owned by the
 * importer; the source file is never modified.
 */
export async function readImageFile(picked: PickedImage): Promise<Uint8Array> {
  let file: File;
  try {
    file = new File(picked.uri);
  } catch {
    throw new Error("Could not read the selected image file.");
  }
  let size: number | undefined;
  try {
    const measured = file.size;
    if (Number.isSafeInteger(measured) && measured > 0) size = measured;
  } catch {
    // Fall through to the picker's declared size when available.
  }
  if (size === undefined && picked.size !== undefined &&
      Number.isSafeInteger(picked.size) && picked.size > 0) {
    size = picked.size;
  }
  if (size === undefined) {
    throw new Error("Could not determine the selected image's size. Choose another local image.");
  }
  // Throws actionable errors for empty and oversized files before any read.
  checkFileSize(size);

  let handle: ReturnType<File["open"]>;
  try {
    handle = file.open(FileMode.ReadOnly);
  } catch {
    throw new Error("Could not open the selected image file.");
  }
  try {
    const bytes = new Uint8Array(size);
    let offset = 0;
    while (offset < size) {
      const request = Math.min(CHUNK, size - offset);
      let chunk: Uint8Array;
      try {
        chunk = handle.readBytes(request);
      } catch {
        throw new Error("Could not read the selected image file.");
      }
      if (!(chunk instanceof Uint8Array) || chunk.length === 0) {
        throw new Error("The selected image changed while being read. Try again.");
      }
      if (chunk.length > request) {
        throw new Error("The selected image is larger than its reported size. Try again.");
      }
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const extra = handle.readBytes(1);
    if (extra instanceof Uint8Array && extra.length > 0) {
      throw new Error("The selected image is larger than its reported size. Try again.");
    }
    return bytes;
  } finally {
    try {
      handle.close();
    } catch {
      // Best-effort close; the read outcome is already decided.
    }
  }
}
