import { Directory } from "expo-file-system";

export interface SavedPng {
  /** Display name used when creating the file. */
  readonly name: string;
  /** SAF or file URI returned by the document provider. */
  readonly uri: string;
  /** Number of PNG bytes written. */
  readonly bytes: number;
  readonly size: number;
}

function pad(value: number, length = 2) {
  return String(value).padStart(length, "0");
}

/** A collision-resistant, human-readable name for one completed export. */
function pngFileName(size: number, now = new Date()) {
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}` +
    `-${pad(now.getMilliseconds(), 3)}`;
  return `sticker-${size}-${stamp}.png`;
}

function isPickerCancel(error: unknown) {
  if (typeof error === "object" && error !== null) {
    const { code, message } = error as { code?: unknown; message?: unknown };
    if (code === "ERR_PICKER_CANCELLED") return true;
    if (typeof message === "string" && /picker was cancell?ed/i.test(message)) return true;
  }
  return false;
}

/**
 * Open Android's Storage Access Framework folder picker. Returns null when the
 * user cancels; other failures throw a user-facing error. Nothing is written
 * until a folder is chosen, so cancelling leaves the destination unchanged.
 */
export async function pickSaveDirectory(): Promise<Directory | null> {
  let directory: Directory;
  try {
    directory = await Directory.pickDirectoryAsync();
  } catch (error) {
    if (isPickerCancel(error)) return null;
    throw new Error("Could not open the folder picker. Try again.");
  }
  let uri: string;
  try {
    uri = directory.uri;
  } catch {
    throw new Error("Could not access the selected folder. Choose another location.");
  }
  if (
    typeof uri !== "string" ||
    !(uri.startsWith("content://") || uri.startsWith("file://"))
  ) {
    throw new Error("Could not access the selected folder. Choose another location.");
  }
  return directory;
}

/**
 * Create a new PNG in the chosen SAF folder and write every byte. Existing
 * files are never overwritten: each export gets a unique timestamped name.
 * The bytes are already validated by the shared PNG encoder. If writing fails
 * or the document reports a different length, the incomplete file is left in
 * place and the error tells the user it may remain; deletion through a SAF
 * tree could recurse, so this adapter never deletes documents.
 */
export function writePngFile(directory: Directory, bytes: Uint8Array, size: number): SavedPng {
  const name = pngFileName(size);
  let file: ReturnType<Directory["createFile"]>;
  try {
    file = directory.createFile(name, "image/png");
  } catch {
    throw new Error("Could not create the PNG in the selected folder. Try another location.");
  }
  try {
    file.write(bytes);
    if (!file.exists || file.size !== bytes.length) {
      throw new Error("The written PNG did not match the encoded bytes.");
    }
  } catch {
    throw new Error(
      "Could not save the PNG. An incomplete file may remain in the selected folder.",
    );
  }
  return { name, uri: file.uri, bytes: bytes.length, size };
}
