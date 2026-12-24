# Sticker Tool — Project State

**Updated:** 2026-12-23 · **Stage:** Local image import, editable image stacks and flattened PNG export on Android and mobile web. The P1–P6 results below describe that baseline only. `RESET_FINDINGS.md` is advisory, not verification of this checkout.

**Current feature:** Add a local static JPEG, PNG or WebP above the sample or reset to an empty canvas. Export PNG renders committed layers and masks from source pixels to a transparent Skia/CanvasKit surface. The 256-unit document and display viewport do not set output resolution. Choose 1024² or 2048² (default); these are provisional working sizes, not a final quality ceiling. Only the flattened file leaves the session.

**Next:** [MVP roadmap](STICKER_TOOL_09_MVP_ROADMAP.md) phase 1 — high-quality WebP and WhatsApp presets. Confirm full-quality dimensions and the WhatsApp quality floor before finalizing presets. Profiling is driven by observed editing problems, not a P7/P8 prerequisite. TalkBack and broader device coverage remain open.

**PNG verification:** 68 tests passed, including real CanvasKit PNG round trips and encoder failure cleanup. All workspace type checks, the production web build and Android Expo bundle passed. Decoded both sizes from each platform with Pillow; no physical-device or iOS claim.
- Android API 37 emulator / Expo Go: saved to a user-selected folder. Two imported PNGs retained a one-pixel source detail, partial alpha, rotated clipping, mask and overlap order. Identical 2048 files before/after zoom. Back cancelled without writing and editing remained usable. Creation, write and length failures checked with mocks only; a failed provider write may leave an incomplete file.
- Chrome with mobile viewports (320/360 CSS px, DPR 1/2): verified source detail, alpha, transformed overlap, reorder, mask even during Show original, and identical bytes after navigation or retrying a failed or cancelled download. Browser download completion and cancellation after handoff are not observable by the app.

**Import baseline (`5f97c92`):** 65 core tests passed, including orientation, mask independence, renderer lifetime and import failure handling. All three workspace type checks and the production web build passed. Import guards are provisional, not guaranteed device limits.

## Current scope
- Portfolio-oriented layer editor for Android, iOS and mobile web; separate `apps/mobile` Expo and `apps/web` React entry; shared pure TypeScript `packages/editor-core`; desktop web deferred.
- **D30:** Editor work is transient. **Only completed/exported sticker files may be saved** and shown in an in-app exported-sticker library. No saved editable projects, autosave, project reopen, project backups or project library in POC/MVP.
- Crash-session recovery is entirely TBD beyond MVP and must not be implemented implicitly.
- POC: runnable Android and mobile web canvas/layers/gestures/basic masks + core tests, with **no JSON project save/load requirement**.
- MVP: image/text layers, transformations, basic effects, automatic main-subject + manual cutouts, PNG/WebP/WhatsApp presets, exported-sticker library, accessible controls.
- User research R1–R11 captured in `findings.md`; conclusions are provisional until actual benchmarks, approval and license audits.

## Research/approval gates
1. Root `AGENTS.md` supersedes historical agent workflows, review chains and routine approval gates. Product scope and D30 still apply.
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

## P3 rendering adapters

The dependency-free core exposes `describeFrame` and `drawFrame`. The separate `@sticker/editor-core/demo` entry provides original 256 × 256 RGBA artwork, preset commands, reference pixel checks and frame sampling. Android records a Skia picture and checks it on a transparent offscreen surface. Web reads the CanvasKit surface directly. The preview checkerboard stays outside the document. Reorder swaps the layers, Transform toggles the top layer's placement, Zoom changes only the viewport, and Reset recreates the session.

- Android uses @shopify/react-native-skia 2.6.2 (MIT), with pnpm build approval limited to that version. Its main entry loads optional Reanimated helpers in Expo Go. The adapter imports the drawing API and source picture view directly for Metro codegen. Recheck these internal paths before upgrading.
- Web uses canvaskit-wasm 0.41.0 (BSD-3-Clause) with Vite's local WASM URL. The build warns about externalized Node fs/path imports in the loader. Chrome successfully used the browser code path. Web skips library declaration checking because CanvasKit's @webgpu/types 0.1.21 conflicts with TypeScript 6 DOM declarations. Application code remains strict.
- The lockfile also adds Skia platform binaries 147.1.0 (Android and Apple), react-reconciler and scheduler. Full redistribution review remains a publication gate.

### Verification on 2026-12-15

Node 24.22.0 and pnpm 11.25.0 passed frozen install, all 25 tests, recursive type checking, Expo install --check and the production Vite build. Tests include a recording renderer, layer geometry, source checksums, premultiplied color expectations and sampling restoration.

On the read-only Medium Phone API 37 emulator, use Expo Go 57.0.9 with Metro and Chrome Android with Vite preview. For an emulator-only connection, bind preview to 127.0.0.1 and use adb reverse for both server ports. Open the app, select Reorder, Transform, Zoom, then Reset. Check the logs for 7, 7, 4, 4 and 7 flat-interior pixel samples respectively, including the initial frame. Check transparent alpha exactly and other premultiplied channels within two byte values. Run 10s test after resetting.

| Observation | Android Expo Go | Chrome Android (159.0.8154.58 at final check) |
| --- | --- | --- |
| Launch, reload, presets and 20 resets | Passed, two cached source images | Passed, WebGL, two cached source images |
| Startup sample | 267 ms from app module evaluation to first animation callback | 875 ms from navigation to first verified draw |
| 10 s JS callback rate and p95 interval | 30 fps, 46 ms | 55 fps, 33 ms |
| Memory samples before and after exercise | Expo Go process PSS 229,237 to 265,456 KiB | CDP JS heap 4,421,092 to 5,594,284 bytes |

Visual comparisons matched at reset and after the combined presets. Native rotation and background/return were exercised. Chrome fit 411 and 320 CSS pixels without overflow. Blocking the WASM request produced retry feedback and reloading after unblocking restored rendering. The WASM resource was 7,155,820 bytes approximately, with 2,918,934 bytes transferred in the measured run.

These startup measures use different clocks and exclude or include different loading stages. Callback timing does not measure GPU presentation. The image cache stayed at two entries, but process and JS memory increased. These samples cannot establish leak freedom or isolate GPU/WASM allocations. Physical devices, Safari, interactive masks and representative stress measurements remain later gates. Neither renderer is final.

## P4 touch and pointer interaction

Both apps use the same pure TypeScript gesture geometry and commands. Android uses React Native touch events with a canvas responder. Web uses Pointer Events, pointer capture and canvas-only suppression of browser touch gestures. No packages were added for P4.

- Tap or drag visible artwork to select or move the topmost painted layer. Transparent source pixels pass through. Select an obscured layer in the layer list. The original bounds-only hit test is unchanged.
- The round handle rotates and the square handle resizes uniformly about the layer center. The 44-unit touch targets use local layout coordinates. Movement starts at five logical pixels. The prototype limits layer scale to 10–800% and viewport zoom to 25–800%.
- Tap an empty spot to deselect, drag it to pan, or pinch anywhere to pan and zoom around the moving midpoint. Adding a second finger rolls back any provisional edit. Lifting one finger ends the pinch. Cancellation discards the preview.
- The eight adjustment buttons move by one document pixel, resize by a factor of 1.1 or its reciprocal, and rotate by five degrees. Zoom buttons preserve the preview center. Reorder, Transform and Zoom remain P3 demonstration presets. Reset restores the fixture and re-enables reference pixel probes after free editing.

### Verification on 2026-12-15

All 35 Node tests, workspace type checks, Expo dependency validation and the Vite production build passed. The build retains the P3 CanvasKit loader warnings. Tests compare equivalent normalized traces within 1e-6, including different contact batching, and cover alpha, cancellation, focal zoom, transformed handles, clamping, coalescing and source immutability.

Use the P3 emulator setup with Expo Go 57.0.9 and Chrome Android 159.0.8154.58 on the API 37 Medium Phone. Reset, drag Sun, shrink and rotate with its handles, reorder, pinch and pan, move Cloud, interrupt an edit and reset. Also check the labeled controls and P3 preset sequence. Inspect the P4 console summaries for target, selection, layer transforms, viewport, events and app-shell render counts. Chrome was checked at 411 and 320 CSS pixels. Neither width overflowed. Both platforms retained two cached images and the original 7/7/4/4/7 preset probes.

| Emulator measurement | Android Expo Go | Chrome Android WebGL |
| --- | --- | --- |
| Drag, resize, rotate, pinch preview callbacks/s | 30, 30, 30, 30 | 20, 18, 25, 18 |
| p95 interval in ms, same order | 36, 35, 35, 35 | 50, 67, 67, 83 |
| App-shell updates during each gesture before commit | 0 | 0 |
| Built-in 10 s animation callbacks/s and p95 | 30, 34 ms | 48, 33 ms |
| Memory before and after gesture runs | Process PSS 255,487 to 302,144 KiB | CDP JS heap 4,817,328 to 6,150,488 bytes |

Android used ADB swipes and a UI Automator two-pointer path. Chrome used DevTools touch injection at browser page scale 1. Each input ran for at least 10 seconds. A separate ADB swipe in Chrome reached 24 callbacks/s with a 50 ms p95. Timing covers scheduled previews after the movement threshold and depends on input cadence. It does not measure display presentation. Memory samples cover different resources and cannot establish leak freedom. Physical Android touch quality and iPhone Safari are unverified.

For the screenshot comparison, reset and drag Cloud slightly down and right, shrink it to about 85% and rotate it approximately 14 degrees counterclockwise. Leave Cloud selected above Sun at 100% viewport zoom. The two captures use real platform inputs, so fractional coordinate rounding can differ from the deterministic normalized test.

## P5 basic masks

Select Cloud or Sun, choose **Edit mask**, then tap or drag with **Erase** or **Restore**. The ring shows a 12-source-pixel radius. **Show original** bypasses the selected layer's mask and pauses painting until **Show mask** or a brush is selected. **Clear mask** affects just that layer. **Done** returns to transforms. The list can select a fully hidden layer. Reset and reload discard all edits.

- The core keeps one immutable byte mask per layer. Effective alpha is `round(source × mask / 255)`. For existing and incoming coverage A and B, intersection is `round(A × B / 255)`, addition is their union, subtraction removes the overlap and replacement takes B. Only the two brush modes are exposed in P5.
- Pointer samples map through the inverse viewport and layer transform. A swept disc updates affected alpha and preview RGBA bytes. A second contact discards the preview and starts viewport navigation. Release publishes a single mask. Gesture cancellation preserves the prior mask.
- Each adapter owns two original fixture images and at most one derived cache entry per edited layer. A changed preview still uploads a full 256 × 256 RGBA image per rendered revision. Large-image upload costs are a P6 concern. No dependencies added.
- Independent review found that clipped pixels could be painted and nonfinite coordinates could extend a stroke. Both were fixed and covered by regression tests.

### Verification on 2026-12-15

Node 24.22.0 and pnpm 11.25.0 passed all 44 tests and recursive type checks. Expo dependency validation and the Vite production build passed, with the existing CanvasKit fs/path loader warnings. The suite covers source checksums, transformed brush paths at different layout widths, cancellation, layer isolation, hit testing, resource disposal and mask arithmetic.

Use the P3 read-only Medium Phone API 37 setup with Expo Go 57.0.9 and Chrome Android 145.0.7632.218. On startup and reload the transparent Skia offscreen target and CanvasKit WebGL canvas each passed nine independent premultiplied RGBA samples. They cover mask bytes 0, 64, 128, 192 and 255, including translucent artwork and overlapping layers. Zero alpha must match exactly. Other channels allow two byte values of error. The original preset sequence still returned 7/7/4/4/7 samples.

| Measurement | Android Expo Go | Chrome Android |
| --- | --- | --- |
| Erase / Restore preview callbacks per second | 30 / 30 | 27 / 27 |
| Erase / Restore p95 callback interval | 35 / 35 ms | 50 / 50 ms |
| App-shell updates during each uninterrupted stroke | 0 | 0 |
| Memory before strokes, after both strokes, after five reset/edit cycles | Process PSS 270,099 / 285,923 / 286,345 KiB | JS heap 3,801,288 / 4,056,656 / 4,572,656 bytes |
| Cached images during mask probes / after reset | 4 / 2 | 4 / 2 |

Each continuous stroke lasted 10.25 seconds. Inputs used ADB swipes and UI Automator on Android and DevTools touch injection in Chrome. Measurements describe callback scheduling, not display presentation. Process PSS and JS heap measure different resources. These samples cannot establish leak freedom. The browser heap measured 3,765,216 bytes after the final reset.

Both platforms exercised original preview, restore, layer switching, clearing, rotating/scaling, reordering, pinch navigation, editing after transforms, interruption and reload. Rotating the emulator mid-stroke discarded the preview and retained previous edits. Android landscape uses the scrollable layout. Chrome passed at 411 and 320 CSS pixels without horizontal overflow. Physical Android and iPhone Safari remain unverified.

For the paired screenshots, reset, select Cloud above Sun, open **Edit mask** and erase from approximately (120, 120) to (90, 188) in source coordinates at 100% zoom. Sun and the checkerboard are visible through different parts of the same cut. The screenshot files are external test artifacts named `p5-android.png` and `p5-mobile-web.png`.

## P6 prototype evaluation

[Evaluation report, results and manual checklist](STICKER_TOOL_08_PROTOTYPE_EVALUATION.md). Use Expo Go 57.0.9 for the pinned SDK. Run P6 exercises a synthetic source at four sizes through each adapter. The benchmark is opt-in and restores the active session. Cancellation takes effect between frames. On older devices, watch for memory pressure.

The Pixel completed 12 MP on both platforms. The median full masked redraw including readback was 2.81 s in Expo Go and 165 ms in Chrome. Both renderers remain provisional. No product cap or renderer change was approved. Safari remains untested.
