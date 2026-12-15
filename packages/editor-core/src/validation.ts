export type EditorError =
  | "invalid-dimensions" | "invalid-source" | "invalid-id" | "duplicate-id"
  | "layer-not-found" | "invalid-index" | "invalid-transform"
  | "invalid-viewport" | "invalid-mask" | "mask-size-mismatch";

export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: EditorError };

export function validDimensions(width: number, height: number): boolean {
  return Number.isSafeInteger(width) && width > 0 && Number.isSafeInteger(height) && height > 0;
}

export function nonblank(value: string): boolean {
  return typeof value === "string" && value.trim().length > 0;
}
