# Sticker Tool — Project State

**Updated:** 2026-12-12 · **Stage:** ACTIVE — Pre-Implementation.

## Current scope
- Portfolio-oriented layer editor for Android, iOS and mobile web; separate `apps/mobile` Expo and `apps/web` React entry; shared pure TypeScript `packages/editor-core`; desktop web deferred.
- **D30:** Editor work is transient. **Only completed/exported sticker files may be saved** and shown in an in-app exported-sticker library. No saved editable projects, autosave, project reopen, project backups or project library in POC/MVP.
- Crash-session recovery is entirely TBD beyond MVP and must not be implemented implicitly.
- POC: runnable Android and mobile web canvas/layers/gestures/basic masks + core tests, with **no JSON project save/load requirement**.
- MVP: image/text layers, transformations, basic effects, automatic main-subject + manual cutouts, PNG/WebP/WhatsApp presets, exported-sticker library, accessible controls.
- User research R1–R11 captured in `findings.md`; conclusions are provisional until actual benchmarks, approval and license audits.

## Research/approval gates
1. User reviews revised PRD/editor/architecture/POC/agent rules, including D30's removal of persistence.
2. Validate exact Expo/Skia v2/CanvasKit/web setup, with alternative PixiJS only if warranted; benchmark native/mobile-web rendering.
3. Later pre-MVP: verify licensed auto-selection models (BiRefNet-V2 Lite/MODNet/MediaPipe), actual PNG/WebP constraints, import limits, compatibility and exported-sticker-only browser storage.
4. Codex proposes complete bootstrap plan with exact directory paths, dependencies and verification commands; user explicitly approves *every* directory creation/rename/deletion and all new dependencies.

## Immediate next task
Commit reviewed specifications into the existing `sticker-app` repo; start Codex with **planning-only** bootstrap instructions. Approve specific paths and packages before generating apps; bootstrap runnable Android, mobile web and editor-core; then implement POC tasks in approved small branches.

## Agent workflow
Codex primary/OpenCode optional; user defines goals and approves meaningful plans; agent writes/tests in feature branches, independent review for high-risk work, strict checks before merge; update docs at milestones. No LICENSE added without permission.
