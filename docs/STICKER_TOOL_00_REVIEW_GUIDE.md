# Sticker Tool — Specification Review Guide

**Status:** COMPLETED — Specifications Approved · Updated 2026-12-12 · Working name only.

## Priority changes
1. **D30 overrides previous project-saving requirements:** no user-facing editable project save/load, project library, autosave, project backup or restore in the POC or MVP. Editor documents, layers and masks exist **only in the active editing session**. **Only finished/exported stickers may be saved**, including in an in-app sticker library. Exported stickers are flattened assets; reimport is a new editing session, not reopening a project.
2. Crash/interruption session recovery is **beyond the finalized MVP, entirely TBD**. Do not implement checkpointing, crash-safe editor document commits or recovery scaffolding without subsequent approval.
3. **D29 remains:** Android and functional mobile web in the prototype; Android, iOS and comparable mobile web in the MVP; separate `apps/mobile` and `apps/web`. Desktop web deferred.
4. The attached R1–R11 research is incorporated as candidate design directions and validation gates, **not completed device benchmarks or authorization to add dependencies**.

## Reading order / source authority
1. `STICKER_TOOL_01_PRODUCT.md` — product behavior and MVP scope (highest authority for behavior).
2. `STICKER_TOOL_02_EDITOR_SPEC.md` — precise editing and export contracts.
3. `STICKER_TOOL_03_ARCHITECTURE.md` — implementation boundaries and candidate technologies.
4. `STICKER_TOOL_04_PROTOTYPE_PLAN.md` — historical prototype plan.
5. `STICKER_TOOL_05_AGENT_RULES_DRAFT.md` — historical draft; root `AGENTS.md` governs current work.
6. `STICKER_TOOL_06_DECISIONS_AND_RISKS.md` — supersession and unresolved research.
7. [Project state](STICKER_TOOL_07_PROJECT_STATE.md) — current implementation and verification.
8. [Prototype evaluation](STICKER_TOOL_08_PROTOTYPE_EVALUATION.md) — P6 evidence and limitations.
9. [MVP roadmap](STICKER_TOOL_09_MVP_ROADMAP.md) — active delivery sequence and milestone checks.

## Consistency checks
- Advanced editor is the long-term vision; MVP comprises image/text layers, transformations, basic effects, selected cutout tools, exported-sticker library and PNG/WebP presets.
- Region-guided magic selection, advanced mask refinement, layer grouping UI, drawing/shapes, cloud, sticker packs and sharing integrations are deferred.
- One editable nondestructive mask per image layer **during a session**, not a saved project mask.
- JSON document serialization may be used **inside deterministic tests** as an implementation experiment, but no POC or MVP user-facing JSON project save/load, project files, or persistent editable documents.
- Browser storage work applies **only to saved exported stickers**, not persistent projects. Browser eviction/quota limitations must be surfaced; downloads allow an independent copy.
- Undo/redo, if provided during editing, is session-only; hybrid commands + regional mask diffs are provisional research guidance.
- The WhatsApp preset produces an individually exported file; it does not install WhatsApp sticker packs.
- Public GitHub does not mean open-source licensing. No LICENSE without approval; check dependency/model/asset rights.
- Research R5 on project persistence and recovery is archived/deferred, **not an MVP implementation workstream**.
- Exact import limits, layer limits, device/OS targets and ML engine remain provisional until device testing and approval.

## Approval checklist
- [ ] Approve D30's removal of all persistent editable-project features, including from prototype requirements.
- [ ] Approve the exported-sticker-only library and platform parity definition.
- [ ] Review the candidate renderer and segmentation directions and licenses.
- [ ] Review the POC exit criteria (working Android and mobile web **without** project save/load).
- [ ] Approve specific future directory operations and any new dependencies before Codex executes them.
- [ ] Review public-repository rights, fixtures and branding before publishing.

No repository initialization, dependency installation or directory operation is authorized by these drafts.
