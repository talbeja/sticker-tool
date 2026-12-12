# Sticker Tool — Architecture Draft

**Status:** APPROVED — Architecture Baseline · Updated 2026-12-12. Not implemented or approved for bootstrap.

## Platform/monorepo direction
- `apps/mobile`: Expo + React Native + TypeScript for Android/iOS; `apps/web`: **separate** React + TypeScript mobile-web entry. Desktop web out of scope, including preparatory scaffolding.
- `packages/editor-core`: pure TypeScript domain model, layer order/transforms, mask operations, semantic editing commands and session-only state. **No React/Expo/Skia dependency**.
- pnpm workspaces; extract other packages gradually. No backend.
- Separate adapters for renderer, touch/pointer input, main-subject selection, **export and saved exported-sticker library**.
- Expo single-entry web is a legitimate professional option but independent entries are a deliberate project decision.

## Research-informed candidates (not final dependency approvals)
- **Native:** React Native Skia **v2 candidate** for the first prototype; verify exact Expo SDK compatibility. Skia v3/Vulkan Android compatibility not yet validated.
- **Web:** CanvasKit via a separate web shell as first browser candidate; benchmark startup, WASM/WebGL memory and mobile browser touch behavior. **PixiJS v8** is a plausible interchangeable fallback, not a selected dependency.
- **Gestures:** native Gesture Handler/Reanimated candidates; browser Pointer Events; shared pure coordinate/transform geometry.
- **Auto selection (post-POC MVP):** shared `SubjectSelector` interface returning editable alpha mask. Benchmark **BiRefNet-V2 Lite** as general-purpose candidate, MODNet as portrait baseline and MediaPipe as lightweight deployment baseline. Native ONNX Runtime RN and ONNX Runtime Web/WASM may need separate runtimes. Model/weights/backbone licenses require verification before inclusion.
- **State:** React built-in state/Context is sufficient to start; renderer-local gesture state for high-frequency events; revisit Zustand only if measured component coordination issues justify it. No Redux requirement.
- **History:** hybrid reversible metadata operations + regional mask diffs is research-recommended, pending POC tradeoff evaluation. Session-only, no durable history.
- **Export:** shared RGBA composition contract; browser/native platform encoders permitted, actual PNG/WebP outputs validated.

## Logical layers
1. **App shell/UI:** library of exported stickers, import, navigation, tool panels, accessibility, native permissions and theme.
2. **Editor core:** in-memory editing document, transformations, layer operations, mask math, semantic commands. No persistence contract for editable documents.
3. **Renderer/input adapters:** viewport rendering, layer hit testing, compositing, pointer/touch gestures, preview resources, high-quality output path.
4. **Segmentation adapter:** compute final-quality alpha mask and report progress/failures. No uploads/network calls without later consent and approval.
5. **Export adapter:** render flattening, file encoding, exact preset validation, browser download/native share/save handling.
6. **Exported-sticker library adapter:** only flattened output files and lightweight metadata; native app-managed files or platform media storage as justified; browser IndexedDB for Blob metadata/content if validated, plus user download. No saved editable project snapshots, project asset graph, project DB or project crash recovery protocol.

## Conceptual interfaces (examples only)
```ts
interface SubjectSelector {
  selectMainSubject(source: ImageSource, signal?: AbortSignal): Promise<AlphaMask>;
}
interface StickerExporter {
  exportFlattened(session: EditorSession, preset: ExportPreset): Promise<ExportedSticker>;
}
interface ExportedStickerLibrary {
  list(): Promise<SavedStickerSummary[]>;
  save(exported: ExportedSticker): Promise<SavedStickerSummary>;
  get(id: string): Promise<ExportedSticker>;
  delete(id: string): Promise<void>;
}
```
Neither API signatures nor the library's exact features are final. A sticker in the library is **not an editable project**.

## State boundaries
- Session document: editable layers, masks, transforms, effects; expires when the session ends.
- Ephemeral interaction: selected layer/tool, gesture pointers, canvas viewport, session undo history.
- UI: navigation, dialogs, theme, current exported-sticker library view.
- Persisted user data: **only flattened exported sticker files plus their library metadata**. No autosave of editor state in MVP.

## Proposed repository map — directories still require specific approval
```text
sticker-app/
  apps/mobile/            # Expo native app
  apps/web/               # separate mobile-web React app
  packages/editor-core/   # independent TS core
  docs/                   # specifications, task plans, ADRs
  AGENTS.md
  pnpm-workspace.yaml
  package.json
```
Do not create separate `project-storage` or `recovery` packages in prototype/MVP. Additional packages only when justified and user-approved.

## Exported-sticker persistence, not project persistence
- Native: use platform file storage/media-save APIs suitable for user-exported stickers, and metadata/index if required; details after testing.
- Web: provide download as an independent copy; optionally retain exported sticker blobs/library entries in IndexedDB, accounting for quota/eviction and private mode. User-facing messaging must not promise durable browser storage.
- If browser-local saved stickers disappear due to eviction, downloaded files remain independently available to the user. Do not build persistent editable project storage to solve this issue.
- Research R5 (SQLite/project snapshots/OPFS recovery) is **deferred archival material** only; no project schema migrations, autosave, crash-safe project commit or orphaned-project-asset garbage collector required.
- Future possible crash-session recovery: **TBD post-MVP**; no implementation assumption or scaffolding.

## Performance and cross-platform validation
- Preview proxies, incremental mask updates and limited decoded full-resolution surfaces to contain memory. Benchmark proposed 20 MiB file / 12 MP / 4096 px dimension / 8 layers, do not hardcode without approval.
- Test on Android emulator + physical older/midrange Android, Chrome Android and Safari iOS; iOS native after Android prototype. Provisional product targets Android 10+, iOS 16.4+ pending test evidence.
- Compare input, frame pacing, mask alpha fidelity, memory, cross-platform export bytes and actual formats. Browser WebP encoding might require a dedicated encoder.
- Accessibility: semantic layer list, explicit numeric/nudge/reorder controls, use proper native and web accessibility semantics. Fine brush/lasso alternatives may remain an acknowledged limitation pending review.
- Core tests, reference-image tests and manual journeys initially; add CI after POC.
- Audit transitive package/native/model/asset licenses before publication; no LICENSE in public repo without explicit approval.

## Technical gates
R1 rendering POC measurement, R2 segmentation quality/license trial, R3 device limits, R4 output verification, R7 rights audit, R8 support matrix, R9 accessibility, R10 state management measurement, R11 mobile-browser parity of **editing, selection, exports and exported-sticker library**. R5 project persistence/recovery is deferred, not an exit criterion.
