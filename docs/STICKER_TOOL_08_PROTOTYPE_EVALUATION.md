# P6 · Android and mobile-web evaluation

**16 December 2026 · Proceed with conditions. Hands-on editing passed on the Pixel 8 in Expo Go and Chrome.**

On 17 December 2026, the project owner reviewed and accepted the evaluation results and conclusions, including the recommendation to proceed with conditions.

The two-layer editor is a viable basis for the next prototype. Keep Skia v2, CanvasKit and the shared TypeScript core for now. **Resolve large-mask latency and memory before committing to full-resolution interactive editing.** The Pixel 8 completed every synthetic size, but rebuilding a 12 MP masked image took a median 2.81 seconds in Expo Go and 165 ms in Chrome. The timing includes readback. Neither result supports rebuilding that entire image for every brush preview.

## Reproduce the evaluation

The starting revision was `69e734a`. The timed runs used P6 instrumentation, followed by accessibility-label, progress and cleanup refinements. The Node executable reported 24.22.0, pnpm 11.25.0. The sandbox pnpm launcher also reported a Node 24.24.0 engine warning. The Vite production build retained the known CanvasKit fs/path warnings.

| Target | Environment |
| --- | --- |
| Pixel 8 over USB | Android 17, 7,754,764 KiB reported RAM, 1080 × 2400 at 420 dpi, Chrome 159.0.8154.107 |
| Medium Phone AVD, read-only | Android 17 API 37 x86_64, 4,005,304 KiB reported RAM, same resolution and density, Chrome 159.0.8154.81 |
| Native | Expo Go 57.0.9, Metro development bundle, Expo 57.0.34, React Native 0.86.3, React Native Skia 2.6.2 |
| Web | Independent Vite 8.4.2 production preview, CanvasKit 0.41.0 WebGL, DPR 2.625, 411 CSS px and 320 px emulation |

1. Run `pnpm test`, `pnpm typecheck`, `pnpm --dir apps/mobile exec expo install --check` and `pnpm --dir apps/web build`. All passed, including 49 tests. Use SDK 57 Expo Go. Both initial SDK 58 clients rejected this project.
2. Start `pnpm --dir apps/mobile exec expo start --go --localhost --port 8081` and `pnpm --dir apps/web preview --host 127.0.0.1 --port 4173 --strictPort`. For each target use `adb -d reverse tcp:8081 tcp:8081` and repeat for 4173. Substitute `-e` for the emulator. Open `exp://127.0.0.1:8081` in Expo Go and `http://127.0.0.1:4173/` in Chrome.
3. Record startup, select Reorder → Transform → Zoom → Reset, and check probe counts. Run **Run 10s test** three times. Use **Run P6** for three escalating passes. Monitor Metro or ReactNativeJS and the preview tab's console. Cancel between frames if needed. Synchronous allocations and individual draws can delay cancellation. Repeat only while the device remains responsive.
4. Record `adb -d shell dumpsys meminfo host.exp.exponent`, Android gfxinfo and Chrome DevTools Runtime.getHeapUsage around the runs. Report sampled values and the input method. Run the gesture and accessibility checks below.

## Performance

### Synthetic stress results

One generated straight-alpha RGBA image sits above the original 256 px Cloud. It fits a 256 px document. Each size creates a fresh cache, draws the initial frame, rotates 12 times, alternates two erase/restore pairs and resets. Each edit uses a committed byte mask. The probe checks an opaque red or fully transparent pixel after each draw. The source checksum must survive and the cache must return from three to two entries before disposal.

Milliseconds per **masked redraw**, median [minimum–maximum] across 12 edits for each cell. Includes full RGBA reconstruction, renderer image creation, drawing and a synchronous one-pixel read. Excludes mask construction. Android uses a 256 px Skia offscreen surface. Chrome uses the live CanvasKit surface. A brush draft follows a different path that updates affected bytes and still submits a full image. These measurements cannot isolate upload cost or predict production frame rates.

| Source | Pixel native | Pixel Chrome | AVD native | AVD Chrome |
| --- | ---: | ---: | ---: | ---: |
| 256 × 256 | 36 [29–43] | 4.9 [4–8] | 9.1 [9–17] | 8.8 [6–13] |
| 1024 × 768 | 190 [177–236] | 15.6 [11–17] | 101 [98–111] | 14.6 [12–20] |
| 2048 × 1536 | 742 [682–827] | 46 [30–61] | 395 [380–404] | 39 [33–51] |
| 4000 × 3000 | 2810 [2653–2878] | 165 [140–183] | 1526 [1499–1574] | 120 [107–195] |

| 12 MP phase, median ms | Pixel native | Pixel Chrome | AVD native | AVD Chrome |
| --- | ---: | ---: | ---: | ---: |
| Generate source | 314 | 39 | 180 | 18 |
| Create renderer images | 18 | 8.5 | 24 | 5.9 |
| First draw with readback | 24 | 23 | 39 | 49 |
| Construct and commit mask | 28 | 13 | 12 | 14 |
| Dispose cached resources | 5.9 | 0.1 | 2.1 | 0.1 |

All 48 size runs completed. Each reported zero shell updates inside the measured loop. Resource disposal timing measures the API call only. One raw 12 MP RGBA buffer alone takes 48 MB and a byte mask takes 12 MB. The test does not cover photo decoding, eight simultaneous large layers, file-size limits, export or sustained thermal load.

### Startup, frame pacing and memory

Native measures module evaluation to the first scheduled animation callback. On the Pixel, three fresh Expo Go process starts measured 301, 287 and 288 ms and the corresponding menu reloads 272, 270 and 270 ms. These exclude Metro download and most app launch work. Initial cold-start automation occasionally failed to find the editor when restarting immediately. The Pixel retry added a two-second pause after force-stop. On the AVD, three successful launch/reload pairs measured 322/263, 282/277 and 299/281 ms. One earlier AVD attempt failed to reach the startup label during the observation window.

Chrome navigation to first verified render, median [range] in ms over three cache-bypassed and three warm reloads. Pixel **420 [407–438] / 265 [263–269]**, AVD **464 [457–512] / 350 [313–387]**. The WASM decoded body was 7,155,822 bytes, a cold transfer 2,918,934 bytes and a warm revalidation 300 bytes over the local connection. Public-network latency remains unknown.

| 10 s viewport animation, three runs | Callbacks/s | p50 interval ms | p95 interval ms | Worst interval ms |
| --- | ---: | ---: | ---: | ---: |
| Pixel native | 60 [60–60] | 16.7 | 18.9 [18.9–19] | 25.9 |
| Pixel Chrome | 60 [60–60] | 16.7 | 16.8 [16.8–16.8] | 17 |
| AVD native | 29 [29–30] | 32 | 46.5 [45.7–46.7] | 51.4 |
| AVD Chrome | 60 [56–60] | 16.7 | 16.8 [16.8–33.3] | 50 |

The callback counts measure scheduling. Android gfxinfo reported 72 janky frames among 13,092 rendered for the Pixel Expo Go process across the mixed session. This includes app chrome and setup. It cannot isolate canvas presentation.

- Native PSS in KiB after one stress pass, highest sampled during repeats, then after returning to a small edit was 502,609 → 1,166,478 → 845,890 on Pixel and 394,534 → 848,598 → 662,630 on AVD. Pixel later reached 1,100,622 during gesture trials and fell to 774,715. Substantial retained memory warrants profiling even with bounded image counts.
- Chrome JS heap before and after 20 edit/reset cycles was 4,433,832 → 4,660,844 bytes on Pixel and 4,000,712 → 4,498,604 on AVD. The heap after the third large pass was 3,463,220 and 3,429,320 bytes respectively. These counters omit GPU and much WASM storage. Garbage collection timing varies. No leak-freedom claim follows from these samples.

### Touch input

ADB swipes, UI Automator two-contact paths and DevTools touch injection measure different input cadences. Each trial lasted at least 10 seconds. The movement threshold excludes the beginning of a drag. Below, each pair is scheduled preview callbacks/s and p95 callback interval in ms. Use the three-trial median except for the Pixel single-contact column, where Android log rotation left only the final complete set of six trials. All retained uninterrupted trials reported zero shell updates before commit.

| Action | Pixel native | Pixel Chrome | AVD native | AVD Chrome |
| --- | ---: | ---: | ---: | ---: |
| Move | 60 / 20 | 29 / 50 | 29 / 46 | 20 / 83 |
| Resize | 60 / 20 | 29 / 50 | 29 / 46 | 18 / 100 |
| Rotate | 60 / 19 | 29 / 50 | 28 / 47 | 24 / 67 |
| Pan | 58 / 20 | 29 / 50 | 29 / 42 | 20 / 83 |
| Pinch | 59 / 19 | 29 / 50 | 30 / 35 | 19 / 100 |
| Erase | 60 / 18 | 29 / 50 | 29 / 47 | 28 / 50 |
| Restore | 60 / 18 | 29 / 50 | 29 / 46 | 27 / 67 |

Across the three runs per action, Chrome on Pixel ranged from 28–30 callbacks/s with 50 ms p95. Chrome on AVD ranged from 17–28 callbacks/s with 50–100 ms p95. AVD native single-contact runs ranged from 28–30 callbacks/s with 39–47 ms p95. UI Automator initially failed to load a test class. Retrying with the device test library and verifying gesture records produced three native pinches per target, each ending near 208% zoom with unchanged layer matrices. Pixel ranged from 18–19 ms p95 at 59 callbacks/s and AVD from 35–60 ms at 25–30 callbacks/s. The browser animation loop ran faster than the touch traces. Use real fingers and a presentation trace before treating the difference as renderer lag.

## Editing, fallback and accessibility

On the native AVD, rotating during a second erase generated a cancellation with one shell update for the layout change. Returning from the background through Recents preserved the first stroke and discarded the second. Cancelling Run P6 also preserved the mask and active brush. Opening Expo Go from the launcher selected its home screen, so use Recents for the existing editor task.

The Android transparent offscreen target and mobile Chrome WebGL both passed nine independent premultiplied mask probes and the 7/7/4/4/7 preset sequence. Expected zero alpha must be exact. Other channels allow two byte values. The Node tests cover source ownership, coordinate round trips, clipping, cancellation, layer isolation and disposal.

- Select Cloud above Sun, enter Edit mask and erase from about (120,120) to (90,188). Both apps exposed the Sun and checkerboard through the cut. Compare the shape and overlap visually, allowing for different touch sampling. The external captures use synthetic artwork only.
- Exercise Show original, Show mask, Restore, switch layers, clear the target, return to transforms and reset. Chrome touch injection also cancelled a stroke, pinched to about 149%, edited after transforming and reordering, and repeated 20 edit/reset cycles. The 411 and 320 CSS px checks found no horizontal overflow. On both Chrome targets, sampling the canvas interior every eight physical pixels before and after cancelling a benchmark on an edited layer found zero differences.
- Prevent WebGL context creation before page initialization in a test tab. Both browsers selected CanvasKit CPU, passed the probes and accepted an erase gesture. Short CPU strokes yielded 6 callbacks/s on Pixel and 9 on AVD. Treat software rendering as degraded. A context lost after startup or a blocked WASM request showed retry feedback. Reload after restoring availability returned to WebGL. The local demo loses edits on reload.
- The CanvasKit high-level constructor can throw or replace a canvas that already has listeners. Explicit context and surface creation preserves the React-owned target. A failed GPU surface after obtaining a context reports an error because that canvas cannot switch to 2D. No alternate renderer was installed.

### Manual acceptance

**Passed on 16 December 2026.** The user found both apps very responsive and confirmed that editing behaved as expected. This assessment covers the interactive demo. The separate 12 MP stress results still warrant preview optimization.

#### Repeatable checks

Use physical touches in Expo Go and Chrome. Select, drag, shrink, rotate, pinch, pan and paint through a zoomed view. Interrupt a stroke by rotating the phone, then background and resume. Verify that only the active preview is discarded and the previous mask survives. Record lag, lost input and unexpected scrolling separately for each app.

With TalkBack, swipe through the controls and double-tap to select Cloud. Verify top/bottom order, selected and disabled announcements, nudge, scale, rotate, reorder and zoom without canvas gestures. Check focus after entering and leaving mask mode, brush state and access to an obscured layer. Record the spoken result. Freehand painting still requires a spatial path. There is no precise nonvisual equivalent.

UI Automator exposed native control names and Chrome exposed a button tree. Web layer labels now explicitly name the layer and its order. Presets have names without decorative characters. Native adjustment and layer controls expose disabled state. Accessibility-tree inspection alone cannot verify spoken feedback or usable focus order.

## Open gates

TalkBack validation and independent review of the P6 implementation remain open. The findings support continued prototyping. They do not establish readiness to ship.

## Architecture, rights and next work

1. **Prioritize preview work.** Measure a release build with mask arithmetic, RGBA reconstruction, image creation, submission and GPU presentation timed separately. Start with a 1024 px proxy, compare 2048 px, and benchmark dirty-region or tiled updates while retaining a source-resolution mask. Even a 1024 px full rebuild was slow in native development mode. No image, file or layer cap is approved.
2. **Keep the renderer boundary.** The shared frame description carries separate viewport and layer matrices. The recording renderer test and two runtime adapters exercise that contract. The benchmark injects source dimensions through the demo cache. Interactive hit testing, artwork and brush lookup are still fixture-specific. Generalize those paths before import. Check internal Skia imports on upgrades. If browser startup, loss recovery or memory remain blockers after profiling, seek approval for a PixiJS comparison.
3. **Keep session state local.** The core package has zero runtime dependencies and no platform imports. The clean gesture runs show no need for a state-library migration. Monitor memory across longer sessions and profile WASM, graphics and native allocations separately.
4. **Broaden evidence.** Add an older midrange phone, iPhone Safari and manual assistive-input checks before drawing a support matrix. Native iOS, export, segmentation, persisted projects and crash recovery were outside P6. D30 remains in force.

The two source illustrations are procedurally generated in the repository. The stress fixture uses generated bytes. No personal photo, model weights or external asset entered the workload. Local manifest and license-file inspection found MIT for Expo, React Native, React, React DOM, React Native Skia and Vite, BSD-3-Clause for canvaskit-wasm, and Apache-2.0 for TypeScript. The Android Skia binary package 147.1.0 declares MIT but has no top-level license file in this installation. Review upstream binary notices, bundled third-party components and all transitive obligations before distribution. No repository license was added.

**Retrospective.** The independent pixel oracle and deterministic commands made regressions easy to check across renderers. The responsive 256 px demo concealed the cost of rebuilding a full masked source. Reuse this workload for the next optimization, keeping its synchronous readback separate from touch latency. Pin the compatible Expo Go client before a run and capture logs per trial to avoid Android log rotation.
