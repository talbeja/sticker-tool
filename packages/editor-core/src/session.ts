import type { EditorDocument } from "./document.ts";
import type { EditorError } from "./validation.ts";
import type { Viewport } from "./viewport.ts";

export interface EditorSession {
  readonly document: EditorDocument;
  readonly selectedLayerId: string | null;
  readonly viewport: Viewport;
}

export type EditResult =
  | { readonly ok: true; readonly state: EditorSession }
  | { readonly ok: false; readonly state: EditorSession; readonly error: EditorError };

/** Start an interaction session over a document returned by the core. */
export function createSession(document: EditorDocument): EditorSession {
  return Object.freeze({
    document, selectedLayerId: null, viewport: Object.freeze({ x: 0, y: 0, zoom: 1 }),
  });
}

export function success(state: EditorSession): EditResult {
  return { ok: true, state: Object.freeze(state) };
}

export function failure(state: EditorSession, error: EditorError): EditResult {
  return { ok: false, state, error };
}
