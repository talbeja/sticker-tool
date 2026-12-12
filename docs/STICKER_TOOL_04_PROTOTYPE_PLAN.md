# Sticker Tool — First Technical Prototype Plan

**Status:** APPROVED — Ready for Implementation; no bootstrap or directory changes approved. Android + functioning mobile web.

## Objective
Validate a responsive layered image editor with nondestructive masks on Android and in a **separate-entry mobile web app**, sharing platform-independent editor-core behavior. POC is **not** required to save editable work or preserve it after exiting.

## Explicit POC scope
- In-memory sample editor document with two or more image layers, transforms/ordering, basic masks and touch gestures.
- Native Skia v2 and web CanvasKit as starting *candidates* to be verified; web PixiJS fallback only if necessary and approved.
- Pan/zoom viewport, select/move/resize/rotate/reorder layers, mask visibility and minimal editing/compositing on both platforms.
- Deterministic unit tests and synthetic/image fixtures; manual physical Android and mobile-browser tests.
- **No JSON project save/load workflow, editable project files, project library, autosave, project database or crash recovery.** Test-only document roundtrip serialization may be used internally if useful, but it is not a user feature or exit gate.
- Full automatic subject ML, complete library, PNG/WebP export UI and CI are not required in this first canvas/mask POC unless separately approved.

## Ordered tasks and gate criteria
### P0 — Compatibility and permissions plan
- Check Expo/React Native/Skia/CanvasKit exact version compatibility, web build (Vite candidate), and Windows instructions; list dependencies and each planned directory operation for approval.
- Prepare synthetic/licensed fixtures and a provisional device/browser test matrix.
- Output: task plan, acceptance criteria, open risks and requested explicit approvals. **No implementation before approval.**
### P1 — Minimal monorepo bootstrap
- Approved pnpm workspace with runnable `apps/mobile`, runnable `apps/web`, shared `packages/editor-core`, minimal agent instructions.
- Verify native Android launch, mobile-web startup and shared tests. No desktop scaffolding.
### P2 — Pure in-memory editor model
- Layer/transform/mask structures and pure edit operations, validation, semantic operations usable by gestures and accessibility UI.
- Unit test invariants, ordering, coordinate transforms; no project persistence module.
### P3 — Rendering adapters
- Display two image layers and transparent background on Android/mobile web, separate viewport from document transforms, verify alpha behavior.
- Start memory/fps instrumentation; evaluate renderer replacement boundary.
### P4 — Touch/pointer interaction
- Select/drag/resize/rotate and canvas zoom/pan on physical devices. Browser mobile Pointer Events and native gesture adapters may differ.
- Verify equivalent editor-core operations and no app-wide rerender storms.
### P5 — Basic masks
- Alpha masks per image layer, renderer-independent mask operations and simple on-canvas adjustment; original input images unchanged.
- Compare synthetic mask/alpha fixtures across Android and mobile web.
### P6 — Prototype evaluation
- Record device/browser versions, 12 MP stress tests where feasible, frame pacing and memory, alpha correctness, browser startup and fallback feasibility.
- Add manual accessibility check of layer list and transformations; record known limitations.
- Review architecture, technical blockers, source licenses, independent agent review for important changes.

## Exit criteria
- Working native Android (emulator + physical device) and mobile-web editor from independent `apps/web` entry.
- Correct canvas/layer transforms and mask compositing in both; original source remains intact.
- Shared editor core without React/Expo/Skia runtime imports; core tests pass; real manual device evidence and benchmark notes captured.
- No loss of *saved exported stickers* (if such a feature was separately prototyped), but **no project save/reopen, JSON load/save UI or crash recovery expectation**.
- Renderer decision remains provisional until performance/stability measurements. No weakening of web parity without approval.

## Research schedule after POC
- R2 benchmark licensed general-subject models BiRefNet-V2 Lite, MODNet and MediaPipe before MVP auto-select commitment; test native/web quality, licensing and runtime costs.
- R3 validate file/layer limits; R4 implement and verify preset exports; R8–R11 validate device, accessibility, state and browser parity.
- R5 project persistence/crash recovery and R6 persisted history are **not MVP work**. Session-only undo can be evaluated separately using R6's hybrid research.

## Agent-learning overlay
P1 planning/context, P2 core tests, P3–P4 debugging/measurement, P5 independent technical review, P6 evidence-based assessment and retrospective. Approval required for all directory creation, renaming and deletion, new dependencies, significant scope shifts and substantial architecture changes.
