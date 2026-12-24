# Sticker Tool — MVP roadmap

**2026-12-23 · Active delivery plan.** The P1–P6 prototype is accepted. Local image import is integrated on Android and mobile web. **Next: transparent PNG export.**

The [product requirements](STICKER_TOOL_01_PRODUCT.md) define scope, the [editor specification](STICKER_TOOL_02_EDITOR_SPEC.md) defines behavior, and [project state](STICKER_TOOL_07_PROJECT_STATE.md) records verification and gaps. The phases below describe delivery order, not completed work.

## Phase 1 — Create and export a real sticker

- **1. Establish the import baseline (integrated).** Preserve static JPEG, PNG and WebP import, orientation, transparency, independent layer masks and cleanup on removal/reset. Keep invalid-file and memory-budget failures from changing the composition.
- **2. Export a flattened transparent PNG (next).** Render the entire square document from source pixels at the requested output dimensions, independent of viewport zoom, pan or display resolution. Preserve clipping, transforms, order and mask alpha. Exclude the checkerboard, selection handles and tool previews. Save on Android and download on mobile web without ending the edit.
- **3. Add high-quality WebP and the WhatsApp static preset.** Verify actual encoded format, dimensions, alpha and file size. Require 512 × 512 WebP at most 100 KiB for WhatsApp; report failure if the approved quality floor prevents compliance. Keep high-quality PNG and WebP independent of that limit. Confirm high-quality dimensions and the quality floor before finalizing presets.

**Exit check:** Import overlapping photos, transform, reorder and mask them, then export on both platforms. Decode the saved files and check dimensions, transparent and partially masked pixels, overlap order and edge fidelity. Changing the viewport must not change the output. Cancellation or failure must leave the edit intact.

## Phase 2 — Replace the prototype interface

- **4. Design the main flows.** Map library → new sticker → editor → cutout → export. Define typography, spacing, icons, colors, system light/dark themes, scalable text and accessible controls.
- **5. Build the editor shell.** Prioritize canvas space, bottom navigation and toolbar, contextual panels and an accessible layer list. Provide empty, loading and error states. Move samples and diagnostics out of the normal flow. Connect the saved library in phase 5.
- **6. Add session-only undo and redo.** Group each gesture or brush stroke into one action. Bound memory use, including removed layers and mask edits. Warn before discarding unsaved work where feasible.

**Exit check:** Starting without a sample, a user can create, correct and export a composition on a small screen. Undo and redo restore both the image and its mask correctly.

## Phase 3 — Complete the composition editor

- **7. Expand layer management.** Add duplication, refine selection, removal and reordering, and provide precise non-gesture transform controls.
- **8. Add editable text layers.** Support text, font, size, color, alignment, transforms and stacking. Verify font rights and compare preview with export.
- **9. Add nondestructive styling.** Implement adjustable outlines, shadows and basic effects. Test partially transparent edges and clipping.

**Exit check:** A mixed image/text sticker remains editable in the session, and the exported file matches the composition, including effects.

## Phase 4 — Complete cutouts

- **10. Build the focused manual workspace.** Provide adjustable selection brush and eraser, lasso, rectangle and ellipse, zoom and original/result comparison. Support replace, add, subtract and intersect on one editable mask per image.
- **11. Select an automatic cutout approach.** Use the early research below to compare eligible models on native and mobile web. Resolve license and runtime decisions before integration.
- **12. Add automatic main-subject selection.** Show progress and allow cancellation where feasible. Apply completed results to the editable mask, preserving original pixels and enabling manual refinement and undo.

**Exit check:** Isolate a subject, refine difficult edges at high zoom, undo a correction and inspect the exported alpha. A failed or cancelled selection must preserve the previous mask.

## Phase 5 — Make finished stickers available later

- **13. Store only completed flattened exports.** Save files, thumbnails and minimal metadata locally. Handle storage failures without damaging prior exports. Explain that browser storage may be cleared.
- **14. Complete the library-first home.** Support browsing, preview, download or re-export, deletion and starting fresh. Reimport a saved sticker as a single new image, never as its former editable layers.

**Exit check:** After relaunch, a saved sticker can be viewed and reused. No editable document, mask or undo history survives the session.

## Phase 6 — Verify MVP readiness

- **15. Close platform gaps.** Complete native iOS and mobile Safari parity checks begun during phase 1. Compare import, editing, file handling and output quality with Android and mobile Chrome. Verify native offline editing.
- **16. Optimize observed bottlenecks.** Measure representative multilayer edits and exports on real devices. Use results to tune previews, resource cleanup and practical limits. Do not block export on a new benchmark phase or renderer replacement.
- **17. Verify accessibility and usability.** Exercise TalkBack, VoiceOver, non-gesture controls, text scaling, contrast, touch targets, small screens and orientation changes.
- **18. Run end-to-end acceptance.** Test the product journeys and failure paths on physical Android and iOS devices and mobile browsers. Record supported versions, remaining limitations, export evidence and portfolio examples.

**Exit check:** The [MVP definition of done](STICKER_TOOL_01_PRODUCT.md#definition-of-done) is met across Android, iOS and mobile web.

## Start alongside PNG export

- **Automatic segmentation research:** Screen BiRefNet-V2 Lite, MODNet and MediaPipe candidates for subject coverage and separate code, model-weight and redistribution terms. Compare eligible options on the same rights-cleared people, pet and object images. Record edge quality, runtime support, download size, latency and peak memory. Deliver a shortlist and evidence gaps, not a dependency commitment.
- **UI/UX design:** Follow the [UI/UX workbook](STICKER_TOOL_10_UI_UX_WORKBOOK.md) to sketch the main flow and the smallest-screen editor first. Walk through adding a second photo, refining a mask, undoing a stroke and exporting. Resolve navigation and tool placement before investing in visual polish.
- **iOS environment preparation:** Identify available iPhone, Safari, compatible Expo client and Mac/Xcode access. Start with a real import → mask → PNG save/open check on Safari and native iOS where available. Record versions and gaps separately; do not assume Android results apply to iOS.

## Outside this roadmap

No editable-project persistence, autosave, crash recovery, cloud accounts, desktop web, direct sticker-pack installation, advanced drawing or animation. Research does not authorize paid services, uploading user photos or adopting a model with unresolved rights.
