# AGENTS.md — Sticker Tool (ACTIVE — Agent Rules; not installed)

## Authority and scope
- PRD determines behavior and MVP scope; editor spec describes observable contracts; architecture specifies implementation approach; ADRs record decisions. Current docs are drafts until user approval.
- **D30 supersedes old project persistence decisions.** Do not add any editable project save/load, autosave, backup, project library, project storage layer, editor crash recovery, project JSON save/load UI, or related infrastructure to POC or MVP. Only exported **flattened sticker files** may be saved. Crash-session recovery is entirely TBD post-MVP.
- Mobile-web is first-class for POC and MVP via `apps/web`; no desktop-web work. Keep `editor-core` React/Expo/Skia independent.

## Mandatory permissions
1. **Request explicit user approval BEFORE creating, renaming or deleting ANY directory**, including directories created indirectly by package managers, generators or tests. Identify exact planned paths; broad plan approval is not blanket permission.
2. Request approval before any new dependency, major dependency upgrade, meaningful implementation plan, significant architecture/scope change, or replacement/reduction of agreed MVP features.
3. Routine commands only in approved workspace; obey tool permissions and sandboxes. No credential exposure, destructive Git actions or external image uploads without specific approval.
4. Don't add a LICENSE or claim code is open source; public repo licensing undecided. Audit actual dependencies, model weights and bundled asset redistribution rights.
5. Research summaries provide **candidates, not verified production choices**. Don't claim latency, memory, device support or quality measurements without running appropriate tests.

## Workflow
1. Read current PROJECT_STATE, relevant issue and specs; propose scoped plan, acceptance criteria, changes, exact directory operations and dependency additions.
2. Obtain approvals, then implement in a short-lived feature branch.
3. Run relevant core tests and real device/browser checks where available; record unperformed checks honestly.
4. Inspect diffs and stop on major scope drift; use independent review for significant/high-risk changes.
5. Commit and merge only if applicable checks pass, acceptance criteria met and significant review concerns resolved.
6. Update docs after milestones and summarize design decisions, tradeoffs and mistakes.

## Technical constraints
- In-memory session editor document; one nondestructive mask per image layer; original image data untouched. Undo is session-only.
- Persist only exported finished sticker files and their lightweight metadata. Reimported output is a flattened image, not a reopened editable document.
- On-device main-subject inference first; don't add models or weights without checking redistribution/commercial conditions and obtaining dependency approval.
- Native Skia v2 / browser CanvasKit / PixiJS alternatives are provisional; maintain replaceable adapters and evidence-backed decisions.
- Use realistic preview limits and resource checks; exact caps TBD physical validation.
- For web, test actual PNG/WebP bytes and alpha and report browser-local saved sticker eviction risks.
- No backend, cloud upload or automated personal image telemetry authorized.

## If blocked
After reasonable attempts, report blockers, commands/tests run, affected files, failures and the exact approval needed. Never bypass quality checks or silently reduce native/web requirements.
