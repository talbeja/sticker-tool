# Sticker Tool — Project State

**Updated:** 2026-12-15 · **Stage:** P2 in-memory editor core implemented and verified. P3 rendering adapters are next.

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
4. Follow AGENTS.md for routine verification. Reserve physical-device checks for major milestones, significant architecture changes and issues that automated environments cannot reliably reproduce.

## P1 bootstrap

The Expo and mobile-web entrypoints each display the width and height from the same synthetic fixture in `@sticker/editor-core`. The package exposes its TypeScript source directly to Metro and Vite.

| Workspace | Pins |
| --- | --- |
| Root | Node 24.22.0, pnpm 11.25.0, TypeScript 6.0.3 |
| Mobile | Expo 57.0.34, React Native 0.86.3, React 19.2.3, React types 19.2.4 |
| Web | Vite 8.4.2, React and React DOM 19.2.3, React types 19.2.4, React DOM types 19.2.3 |
| Editor core | Zero external dependencies |

| Verification from the repository root | Result |
| --- | --- |
| `node --version` and `pnpm --version` | v24.22.0 and 11.25.0 |
| `pnpm install --lockfile-only` | Passed. The root lockfile links both apps to the local core. |
| `node --test packages/editor-core/index.test.mjs` | Passed, 1 test. Width and height each equal 256. |
| `pnpm install --frozen-lockfile` | Passed on Windows with the refreshed lockfile. The lockfile SHA-256 was identical before and after installation. |
| `pnpm -r list --depth 0`, `pnpm -r why react`, `pnpm -r why react-native` | Both apps resolve the local core and React 19.2.3. The mobile app resolves React Native 0.86.3. |
| `pnpm -r run typecheck` | Passed for editor-core, mobile and web. |
| `pnpm --dir apps/mobile exec expo install --check` | Passed after updating both apps from @types/react 19.2.2 to the approved 19.2.4. Expo reported all dependencies up to date. |
| `pnpm --dir apps/web exec vite build` | Passed. Vite emitted the HTML, CSS and JavaScript under `apps/web/dist`. |

Device acceptance requires seeing `256 × 256` after launch and reload. Run `pnpm --dir apps/mobile exec expo start --go --lan` for native checks and `pnpm --dir apps/web exec vite preview --host 0.0.0.0 --port 4173 --strictPort` for browser checks.

| Target | Device or client | Launch and reload |
| --- | --- | --- |
| Android emulator | Medium Phone, Android 17 (API 37), Expo Go 57.0.9 | Passed. UI Automator found the dimensions before and after selecting Reload in Expo Go. |
| Chrome on Android | Same emulator, Chrome 145.0.7632.218 | Passed. Chrome reported the dimensions on navigation and reload. The page fit the 411 CSS pixel viewport without horizontal overflow. |
| Physical Android | Expo Go and Chrome | Deferred to physical-device validation. |
| Safari on iPhone | iOS and Safari versions pending | Deferred to physical-device validation. |

## P2 in-memory editor core

`packages/editor-core/index.ts` exposes the document and session factories, semantic editing commands and coordinate mappings. The P1 apps continue to display `squareFixture`. The core has zero runtime dependencies.

- Create a transparent square with `createDocument(size)` and pass its successful value to `createSession(document)`. Layers have caller-supplied IDs and opaque source references with original pixel dimensions. Adding a layer places it on top, centered at native resolution by default. Reordering uses the final bottom-to-top index.
- A UI can call the named edit functions or dispatch their typed equivalents through `applyCommand`. Successful edits share unaffected objects. Failed edits return an error code and the identical input session. Selection and viewport belong to the session.
- Layer centers use document pixels, positive uniform scale and clockwise radians. Both axes start at the top left, with X increasing rightward and Y downward. Hit testing takes a document point and returns the topmost layer ID within image bounds. Screen-space callers first apply `screenToDocument`.
- `createMask(width, height, alpha)` snapshots one row-major byte per source pixel. A layer accepts one matching mask. Transforms reuse the mask, and `copyAlpha()` gives consumers an independent buffer.

| Verification | Result |
| --- | --- |
| `pnpm test` on Node 24.22.0 and pnpm 11.25.0 | 21 tests passed, including the P1 fixture, command failures, immutability, transformed bounds, coordinate round trips within 1e-6, focal zoom and mask ownership. |
| `pnpm typecheck` | Passed for all three workspaces. |
| `pnpm --dir apps/web exec vite build` | Production build passed. |
| `pnpm --dir apps/mobile exec expo install --check` | Expo reported all dependencies up to date. |
| Android Metro and Expo Go 57.0.9 | Metro bundled the Android entrypoint. UI Automator found `256 × 256` after cold launch and after choosing Reload on the read-only Medium Phone API 37 emulator. |
| Chrome 159.0.8154.58 on the same emulator | Chrome debugging confirmed `256 × 256` on navigation and reload of the production preview. Content and viewport widths both measured 411 CSS pixels. |

Rendering the layer stack begins in P3, gestures in P4, interactive mask editing and alpha composition in P5, and performance evaluation in P6. Physical-device and iOS verification remain future milestones.

## Agent workflow
Codex primary/OpenCode optional; user defines goals and approves meaningful plans; agent writes/tests in feature branches, independent review for high-risk work, strict checks before merge; update docs at milestones. No LICENSE added without permission.
