# Sticker Tool — Product Requirements (PRD)

**Status:** APPROVED — MVP Baseline · 2026-12-12 · Working name: Sticker Tool.

## Vision and audience
Create a playful but uncluttered, professional-quality sticker editor for WhatsApp-compatible and general-chat stickers. The main value is a layer-based composition editor with precise nondestructive cutouts **within an editing session**. Portfolio-quality first, public distribution later.

## Platforms and experience
- First-class MVP: Android, iOS, **mobile web**. Separate React/TypeScript mobile-web app entry from the Expo Android/iOS app; shared editor core.
- The prototype must be functional on Android and mobile web. iOS validation is introduced after the initial Android prototype.
- Comparable native and mobile-web MVP features, output quality and design language; implementation and UX may differ. Desktop web has no current requirements or groundwork.
- Library-first home, mobile bottom navigation, editor bottom toolbar/contextual panels, focused cutout workspace.
- White/light-blue playful branding, clean editor, light/dark themes using system preference, accessible controls and scalable text, English initially with localization-ready structure.
- Native mobile editing should work offline. Mobile web may need connectivity; do not claim its local saved data has permanent retention.

## First functional MVP — required on Android, iOS and mobile web
### Editor
- Import selected images, including existing sticker images, using least-privilege/system picker where available.
- Multiple editable **image and text layers** during a session; select, move, resize, rotate and reorder.
- Basic editable outlines, shadows and effects. Square transparent canvas by default.
- Original imported pixels remain unchanged while editing. Responsive previews are acceptable; export renders at full permitted quality.
### Cutout
- Automatic main-subject selection and manual lasso, rectangle/ellipse, selection brush and eraser.
- One nondestructive editable alpha mask per image layer **for the current session**; combination modes replace, add, subtract, intersect.
- Accurate/fine edges prioritized. Show completed selection results, not knowingly approximate segmentation previews; indicate progress and allow cancellation when feasible.
### Saved results and library
- **Only completed exported stickers are saved.** Provide an in-app library of saved flattened sticker files and relevant lightweight metadata (ID, format, dimensions, created date, thumbnail, location/handle).
- Allow viewing/re-exporting or downloading saved exported stickers where supported; importing one starts a **new edit**, with no restoration of the original editable layers/masks.
- No saved editable projects, project drafts, project library, automatic project save, JSON project save/load UI, persistent editing history, project backup, or project synchronization.
- Session ends when app/tab is closed, killed, or navigated away from in a way that discards the editor; warn about unsaved edits when possible. Do not promise crash recovery.
### Export
- Individual transparent PNG/WebP exports; WhatsApp-compatible and high-quality presets.
- WhatsApp static preset contract to validate: **512 × 512 WebP, alpha, maximum 100 KiB**. High-quality PNG/WebP must not inherit WhatsApp limits.
- Verify actual format/bytes, alpha, dimensions and fidelity; report failure if constraints cannot be met above an approved quality floor.
- No direct WhatsApp pack installation or native Telegram integration in MVP.

## Prototype (POC) goal
- Separate runnable Android and mobile-web apps using a shared pure TypeScript editor core.
- Demonstrate layered canvas, touch interactions, basic editable masks, deterministic core tests, manual cross-platform comparison and representative performance measurements.
- **No user-facing project save/load or library required for the POC.** In-memory sample documents and test fixtures suffice.

## Nonfunctional targets — provisional until measurements
- Broad midrange devices including somewhat older models; proposed Android 10+ and iOS 16.4+ compatibility targets, pending validation.
- Approx. 12 MP images common; provisional benchmark limits: 20 MiB compressed per image, 12 MP, 4096 px maximum dimension, 8 editable layers. These are **not yet product guarantees or approved caps**.
- Reduce decode/preview resolution during interaction (~1024–2048 px longest side benchmark candidates); preserve originals during session where feasible.
- Memory safety, stable touch interactions, progress/cancel where possible, graceful unsupported/overlimit messages.
- System picker, just-in-time permissions, explicit future cloud-upload opt-in, no backend in first release, minimal analytics and privacy-conscious crash reporting without user assets.
- Accessible semantic layer list and non-gesture alternatives for common transformations and selection actions; investigate fine-grained path-tool limitations honestly.

## User journeys
1. Import photo → create layered composition → select and refine a mask → add text/effect → export PNG/WebP → optionally save the exported sticker to the library.
2. Start fresh → combine images and text → export WhatsApp preset → verify valid static WebP → access exported sticker later in library.
3. Reimport an exported sticker → start a new composition from that flattened image; prior independent layers are **not** recoverable.
4. Exit editor without exporting → warn about losing the current editable session where feasible. No durable draft is promised.
5. Encounter import/encoding/resource failure → receive actionable feedback; don't corrupt existing exported stickers.

## Explicitly out of MVP / deferred
- **Indefinitely deferred:** persistent editable projects, project saving/reopening, project-specific library, project backups/sync, autosave, crash-safe project writes and project trash. These are not queued for the next release.
- **Entirely TBD post-MVP:** possible recovery of *current in-progress editor session after an app crash*; no design/format/approval yet.
- Region-guided magic selection, dedicated multi-object selection, advanced mask refinement, drawing/vector editor, grouping UI, advanced filters, favorites/collections/search if not separately selected for exported stickers, native sticker packs, share-sheet enhancements, animation, AI generation, cloud features, custom canvas sizes and desktop web.
- The previously discussed 30-day trash policy is dormant; no trash feature is included in the current MVP.

## Definition of done
On Android, iOS and mobile web, user can import, edit and export high-quality transparent stickers; view saved **exported outputs** in the local library; cutout tools and layer behavior work correctly; tests and representative manual/visual checks pass. Project reopening and crash recovery are **not** MVP acceptance criteria.

## Open approvals
Renderer and segmentation backends, model/asset licenses, browser WebP encoding and exported-sticker storage behavior, precise resource caps/targets, platform support matrix, accessibility limitations, fixture rights and final branding.
