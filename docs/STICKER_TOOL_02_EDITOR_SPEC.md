# Sticker Tool — Editor Behavioral Specification

**Status:** APPROVED — MVP Baseline · 2026-12-12. PRD controls MVP scope.

## Editor lifetime and document model
- Editor document is **in-memory session state**, not a persisted user project. It may have temporary IDs, canvas dimensions, layer data, mask data and transforms.
- Default transparent square canvas; original imported images remain unchanged while the session is active. Viewport pan/zoom must not change output composition.
- Image and text layers are required in MVP. Vector/drawing types and groups are architectural future possibilities, not current implementations.
- Layer IDs and ordering must be deterministic for active-session operations and core tests. JSON fixtures/roundtrip tests may check data-model correctness **without exposing save/load to users**.
- Navigating away should warn of discarded unsaved edits if practical; a crash can lose the session. No MVP autosave or recovery.

## Layer and canvas controls
- Select, drag, resize, rotate, reorder image/text layers; test image-local, document and device-screen coordinate mappings.
- Separate viewport transforms from layer transforms; ensure device pixel ratio and touch hit testing are handled correctly.
- Intended longer-term precision tools include snapping (enabled by default, toggleable), alignment guides, layer lock and magnifier; only MVP-listed interactions are mandatory.
- Provide accessible layer list and explicit controls for important semantic operations where feasible; don't require multi-touch for every transform.

## Nondestructive cutouts in session
- Each image layer may have one authoritative editable alpha mask; all selection tools operate on this mask and never alter source image pixels.
- MVP: auto main-subject selection; lasso; rectangle/ellipse; brush add and eraser; replace/add/subtract/intersect selection operations.
- Future: region-guided magic selection, feather/smooth/expand-contract/invert, detailed brush settings and overlay tools.
- Mask math should be renderer-independent and tested on synthetic cases, including transparent/sem transparent edge behavior.
- The model selector interface returns an alpha mask; do not commit to a model until licensed-fixture testing on real devices demonstrates quality and memory/latency feasibility.
- Image-mask coordinate matrices must be explicit and tested under scale, rotation, pan and zoom.

## Text and effects
- Editable text plus basic outlines/shadows/effect parameters during session.
- All effects are non-destructive until output composition. Original source image preserved.

## Undo/redo
- Editor action history (if included in a stage) is session-only. No history or document state is saved between launches.
- R6 recommends hybrid metadata reversible commands and region-based mask diffs; **not yet selected or implemented**. Avoid copying full masks per pointer movement.

## Export contracts
- Export is from the entire document composition, not its viewport image or editing overlays; preserve layer order, effects, alpha and aspect ratio.
- WhatsApp static preset: exact 512×512 WebP with transparent pixels and ≤100 KiB; test actual encoded bytes/MIME; report when quality requirements prevent compliant encoding.
- High-quality PNG: lossless transparent RGBA at approved full-quality dimensions. High-quality WebP: alpha, high quality or lossless where supported; no WhatsApp 100 KiB limit.
- Platform encoder implementations may differ but must meet shared output contracts. Validate WebP output on mobile browsers instead of assuming canvas encoding returns WebP.
- Save/export **flattened stickers only**. If users reimport an exported sticker it is a new image source and does not restore the previous document layers or masks.

## Acceptance examples
- Two overlapping image layers reorder correctly and export reflects their order.
- Rotated image mask follows correct pixels after pan/zoom; original source checksum unchanged in the session.
- Synthetic shape mask operations produce predictable alpha results on Android/mobile web.
- Text remains editable during a session and export includes effects.
- Output matches preset constraints, transparent edges and representative visual references.
- Discarding/restarting the app does **not** expose project re-open actions; no durable editable document is promised.

## Remaining evaluation
Skia/CanvasKit/Pixi renderer and input adapters; alpha premultiplication; masks, full-quality compositing, exact import limits, performance, automatic selection candidates and accessible editing controls. Detailed MVP behavior must be approved before implementation.
