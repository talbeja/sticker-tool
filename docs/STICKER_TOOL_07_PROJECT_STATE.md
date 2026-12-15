# Sticker Tool — Project State

**Updated:** 2026-12-15 · **Stage:** P1 bootstrap implemented and verified on the Android emulator.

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

## Agent workflow
Codex primary/OpenCode optional; user defines goals and approves meaningful plans; agent writes/tests in feature branches, independent review for high-risk work, strict checks before merge; update docs at milestones. No LICENSE added without permission.
