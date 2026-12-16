# Sticker Tool — Decision Register and Research Backlog

**Status:** ACTIVE — Decision Register · Consolidated 2026-12-12. Earlier decisions remain historical unless superseded below.

## Decisions D01–D29 (condensed historical baseline)
| ID | Decision / status |
|---|---|
| D01–D02 | Advanced layer editor with photo/text, future shapes/drawing/effects; extensive cutouts. |
| D03 | Individual PNG/WebP exports first, WhatsApp preset; packs/share integrations later. |
| D04 | **SUPERSEDED by D30:** local saved editable projects, autosave, project library, backups/favorites/trash envisioned. |
| D05–D06 | Library-first mobile nav, focused cutout workspace, contextual tools; advanced interactions; snapping toggle on by default long-term. |
| D07 | One editable nondestructive alpha mask per image layer, replace/add/subtract/intersect; refinements later. |
| D08 | Square canvas, original-resolution assets, output presets; **structured persistent project format superseded by D30**. |
| D09 | Mobile-first, parity by capability; later superseded on web timing by D29. |
| D10 | Shared core, adaptable renderers, modular pnpm monorepo, no backend, native modules where justified. |
| D11 | Main-subject auto-select for MVP, high edge quality, evaluate on-device first; magic region selection later. |
| D12 | Image/text/vector/drawing future domain; one mask/image; editable effects; group-ready; undo technique open. |
| D13 | **SUPERSEDED by D30:** persistent project autosave/recovery/shared asset graph; 30-day project trash. |
| D14 | Midrange devices, ~12 MP, fixed limits via benchmark, preview quality vs final quality, progress/cancel. |
| D15–D16 | Core/visual tests and manual UI E2E; independent reviews; CI after POC; system picker/privacy and just-in-time permissions. |
| D17 | MVP editor/cutout + export; **persistent project/library parts superseded by D30**. |
| D18–D20 | Gradual pnpm package separation, explicit adapters; React state approach tentative; Codex primary; Windows Android dev + early web; minimal bootstrap. |
| D21 | Canvas/layers/gestures/masks POC; **JSON project save/load superseded by D30**. |
| D22–D25 | Human sets goals and approves plans; strict quality gates; all directory ops require specific approval; GitHub Issues/docs; source-of-truth hierarchy. |
| D26–D28 | Playful white/blue brand, provisional name, public GitHub without open-source license, approve changes and research unknowns before coding. |
| D29 (2026-12-10) | Functional mobile web in POC/full MVP; independent `apps/web`, shared core; desktop web deferred. |

## D30 — Exported-stickers-only saving (2026-12-12)
- **The entire editable-project saving feature set is deferred indefinitely**: no project save/load, autosave, database/files of editor documents, project-library UI, project backup/sync, saved layers/masks, project revisions/checkpoints, or restoration after restart in POC/MVP.
- **Only exported/flattened stickers may be saved**, with a local exported-sticker library/metadata and platform file/download behavior.
- A previously exported sticker may be imported as a new flattened source image, not reopened as the old project.
- A possible future feature to recover the in-progress editor after an app crash is **post-MVP and wholly TBD**, with no promise or preparatory recovery system.
- Supersedes related text in D04, D08 (stored project format), D13, D17, D21 and dependent persistence portions of D05/D09/D12/D24, without removing the core editor's transient in-memory document model.
- Applies equally to Android, iOS and mobile web. Any reintroduction requires explicit requirement approval and documented impact.

## Incorporated research from user-provided `findings.md` (R1–R11)
| Topic | Research-informed direction | Status / required validation |
|---|---|---|
| R1 Rendering | Skia v2 native, CanvasKit browser, PixiJS v8 fallback; independent editor core, alpha/masks, preview proxies | [P6](STICKER_TOOL_08_PROTOTYPE_EVALUATION.md) measured Skia and CanvasKit on Android. Release profiling, preview optimization and replacement trial pending |
| R2 Subject segmentation | BiRefNet-V2 Lite quality candidate; MODNet portrait baseline; MediaPipe feasibility baseline; ONNX runtimes as options | Quality, latency, license and device benchmarks pending; no model final |
| R3 Resource caps | Provisional 20 MiB compressed, 12 MP, max 4096 px side, 8 layers, previews 1024–2048 px | One synthetic 12 MP source completed on Pixel 8 and AVD. Full redraw latency is a blocker for interactive use. Limits remain open |
| R4 Export | WhatsApp 512×512 static transparent WebP ≤100 KiB; separate high-quality PNG/WebP | Automated actual-encoding and fidelity validation pending |
| R5 Project persistence/recovery | SQLite/files + IndexedDB/OPFS, snapshot protocols described in research | **DEFERRED indefinitely by D30**; not a prototype/MVP workstream |
| R6 Undo | Hybrid metadata reversible operations + regional mask diffs, session-only | Compare implementation/memory after canvas POC; not mandatory to persist history |
| R7 Rights | Public repo without license; audit all dependency/native/model/fixture rights; no unauthorized personal assets | Actual dependency/weights/assets audit before publication |
| R8 Platform | Provisional Android 10+, iOS 16.4+, Chrome Android/Safari iOS | Android 17 Pixel 8 and API 37 AVD tested. Older Android and iPhone Safari pending |
| R9 Accessibility | Semantic layer list, explicit transform/order controls; WCAG-informed; path editing limits reviewed | Layer and adjustment semantics inspected. Manual TalkBack acceptance pending |
| R10 State | React state/Context and renderer-local mutable gestures initially; Zustand only if justified | P6 uninterrupted previews showed zero shell updates. Retain local state provisionally |
| R11 Mobile-web parity | Independent web renderer/selection/export; browser Blob library IndexedDB optionally, user download | Benchmark cutouts, alpha, export, exported-sticker retention/eviction; **project persistence tests removed** |

## Risks / implementation gates
1. No selection-model adoption before licensed set comparison (hair, fur, thin objects, complex backgrounds), memory and latency measurements on representative native/web devices. Commercial redistribution of weights is a separate review.
2. Verify Skia v2 compatibility with actual installed Expo version; test CanvasKit in a mobile browser; compare PixiJS fallback if bottleneck occurs. Do not claim either is fast without measurement.
3. Browser-local exported stickers may be evicted and WebP encoding support is variable. Verify output bytes and tell users about retention limits.
4. Performance/import/layer limits remain starting points, not hardcoded commitments until approved. Memory/decoded pixels, not just compressed bytes, constrain editor.
5. Screen-reader accessibility of freehand path tools remains unresolved; provide semantic operations and accessible alternatives where feasible.
6. Explicit approval before every directory creation/rename/deletion, new dependencies/major upgrades, significant architecture or MVP scope changes; agent merge only with passing applicable checks.
7. No silent reintroduction of project saving under terms like local drafts, session checkpoints, JSON load/save, persistence adapters, or recovery helpers.
8. Repository public but not open-source licensed; no third-party code/model/data redistribution without license audit.

## Deferred product possibilities
Persistent editable projects, project saves, autosave/reopen, backups, cloud sync and project trash/folders/favorites/search; editor crash-session recovery (entirely TBD after MVP); region-guided magic selection, advanced edge refinement, vector/drawing, layer groups, native WhatsApp/Telegram packs, advanced sharing, animation, desktop web, custom dimensions. Do not treat any as approved backlog tasks.
