# Sticker Tool — engineering mandate

Build a feature-rich, polished, professionally engineered sticker editor for mobile web, Android and iOS. This is a portfolio and AI-workflow learning project with potential future commercial reuse, not a production service requiring commercial-scale assurance today. Favor product value, correctness, maintainability and timely delivery together.

## Scope and architecture
- Product: `docs/STICKER_TOOL_01_PRODUCT.md`; architecture: `docs/STICKER_TOOL_03_ARCHITECTURE.md`; current progress: `docs/STICKER_TOOL_07_PROJECT_STATE.md`. Read relevant sections only. Consult milestone history only when needed.
- Keep `packages/editor-core` pure and platform-independent; `apps/mobile` is Expo native; `apps/web` is separate React mobile web. Preserve equivalent editing behavior where required.
- Preserve source pixels, nondestructive masks, coordinate and alpha semantics, and correct resource lifecycles.
- Editor documents, masks and undo state are session-only. Persist only exported stickers. Editable-project persistence, crash recovery, desktop web and backend infrastructure remain outside MVP unless the owner changes scope.

## Authority
An owner request authorizes routine work within its scope: implementation, ordinary dependencies, local commands, tests, builds, bounded refactoring and related low-risk fixes. The primary agent owns technical decisions and may implement, delegate, debug and integrate directly. Workers resolve routine decisions within their briefs.

Ask the owner only for material product/UX or scope changes, significant architectural or stack changes, major dependencies or external/paid services, meaningful privacy/security exposure, destructive Git operations or substantial deletion, or new consequential personal-device risks. Present consequences and a recommendation, not technical audit questions. A known, authorized routine operation needs no repeated approval. Do not bypass tool permissions or genuine safety controls.

## Delivery
- For a clear request, proceed; no separate plan approval. For substantial work, briefly identify outcome, boundaries and acceptance checks; ask only if an approval condition above applies.
- Choose the simplest reliable implementation using existing patterns. No speculative abstractions, new infrastructure, or commercial hardening without a present need.
- Prefer direct work for small or tightly coupled changes; delegate independent deliverables when parallelism or independent judgment adds value. No mandatory agent pipeline.
- Finish once the requested outcome and required checks are satisfied. Do not pursue optional uncertainty unless it could materially change the decision. After two failed attempts at the same issue, reassess, change approach or report the blocker; do not repeat blindly.
- Update active documentation only when product, architecture or progress materially changes. Historical evidence is not automatically an active requirement. Respect explicit current acceptance and safety requirements; resolve conflicting historical rules rather than silently ignoring them.

## Verification
The implementer owns initial verification. Select checks by changed behavior and risk:
- Docs or nonbehavioral edits: inspect diff; no unrelated builds/tests.
- Routine fixes/features: focused regression/behavior tests and relevant type/build checks; UI changes need a representative visual or interaction check where practical.
- Shared logic, rendering, masks, export or resource lifecycle: meaningful deterministic tests plus affected-platform integration checks; verify actual exported output when relevant. Check broader suites when shared interfaces or release readiness warrant them.
- Performance: representative measurements sufficient for the decision; exhaustive profiling only for a justified requirement. Physical devices only for milestone readiness or behavior not credibly verified otherwise; respect device safety and owner access boundaries.
Use existing tests and batch predictable UI actions into short observable sequences. Reuse passing evidence when relevant inputs have not changed. Separate product failures from harness/environment failures. If a harness issue consumes about 10 minutes or two focused attempts, reassess necessity and alternatives; report unverified required behavior honestly. Do not build a framework for a one-off check. Never mark an unrun test as passed or waive a required check to meet a budget.

## Integration and reporting
Inspect the final diff and resolve material defects. Independent testing/review is selective, not a prerequisite for every change. Do not merge with failing applicable required checks or unresolved material defects. Commit/merge only within authorized repository workflow; do not push or perform destructive Git operations without authorization. Report delivered behavior, checks actually run, meaningful limitations and any owner decision needed. Keep incidental logs and worker histories out of the owner summary.
