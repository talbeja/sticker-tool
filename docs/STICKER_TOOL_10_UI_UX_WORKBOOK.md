# Sticker Tool — UI/UX workbook

Use this checklist for workstream C of the [MVP roadmap](STICKER_TOOL_09_MVP_ROADMAP.md). It is a working document, not a new set of product requirements. Tick items as you go, paste links to sketches or screenshots, and record decisions at the end. Paper, a notes app or a design tool all work.

**Start here:** If you have one hour, do steps 1–3. Stop with two rough editor sketches and a preferred layout. Don't wait for export, segmentation or iOS setup. Use mock states for features that aren't built yet.

## 1. Set the brief · 5 minutes

- [x] Read the [product journeys](STICKER_TOOL_01_PRODUCT.md#user-journeys) and [editing rules](STICKER_TOOL_02_EDITOR_SPEC.md). Keep the current prototype handy for comparison, not as a layout requirement.
- [x] Pick a rights-cleared example photo, a second image with transparency and a short caption. Use the same content throughout so layout differences are obvious.
- [x] **Intended experience:** “I want someone to make a sticker quickly and easily, see each change as they make it, and fine-tune every detail without hunting through menus.”

**Keep fixed:** Mobile web, Android and iOS; library-first home; square transparent artwork; original pixels preserved; one editable mask per image; white/light-blue playful direction with system dark mode. Only finished stickers are saved. No drafts, project reopening or direct WhatsApp installation.

## 2. Collect references · 15 minutes

- [x] Collect references for the library, creation, small-screen editing, precision tools and saving.
- [x] Summarize one useful interaction and one thing to avoid for each reference below.
- [x] **Interface:** inviting, flowy, easy. **Avoid:** clutter or complicated navigation that makes the next step hard to find.
- [ ] Find a layer picker that shows how to select a fully covered image. The supplied screenshots don't show this interaction.

The notes below group the 11 supplied screenshots by task. They translate the annotations into ideas to test, not final layout decisions.

| Reference | Task | Borrow the principle | Avoid |
|---|---|---|---|
| Sticker.ly · Home and Create sticker | Start a sticker | Make **Create** easy to spot with a labeled button near the thumb. | Banners, templates and unrelated choices competing with the first tap. |
| Sticker Maker · Community and pack grid | Find a sticker | Let people recognize saved stickers by scanning thumbnails. | Filling the library with numbered empty slots or covering thumbnails with a floating button. |
| Stickify Maker · Your Packs and creation sheet | Make the first sticker | Pair the empty-state message with a clear **New sticker** action. | Asking people to organize an empty library or choose a format before picking a photo. |
| Stickify Maker · Crop Image, collapsed and expanded | Choose a cutout tool | Keep the photo large and reveal more selection methods on request. | Mixing shapes, background removal, flip and rotation in one crowded menu. |
| Stickify Maker · Cutout preview and Adjust | Correct an automatic selection that kept the hand instead of the toy | Show the mask over the original and keep **Erase**, **Restore**, brush size and **Undo** within reach. | Treating the automatic result as final or letting the photo extend behind the top bar. |
| Stickify Maker · Save Sticker sheet | Check the result and save | Show the sticker preview and destination together, with a way back to editing. | Truncating the destination or leaving people guessing whether **Save** means library or file. |

**Test in both sketches:** Can someone go straight from a photo to a sticker, then find the tools to fix a bad edge without losing sight of it?

## 3. Sketch two editor layouts · 40 minutes

- [ ] Draw a portrait phone frame around 390 CSS px wide. Reserve space for system insets and browser controls. Keep the same artwork and zoom in both options.
- [ ] **A: canvas first.** Show a compact top bar and bottom tools. Open a temporary sheet for layers or settings.
- [ ] **B: controls in view.** Show a compact layer strip and a contextual toolbar that changes with selection. Keep the canvas as large as practical.
- [ ] For each, draw the default view and the view with the lower of two overlapping layers selected. Mark Add image, Layers, Cutout, Undo, Redo, Export and Back.
- [ ] Trace this task with a finger: add a second image → select the obscured layer → erase an edge → undo → export. Mark hidden actions, accidental taps and canvas obstruction.
- [ ] Pick a layout using the comparison below. If tied, prefer the one that keeps more of the artwork visible while correcting a mistake.

| Compare | A | B |
|---|---|---|
| Can I find Add and Export without guessing? | | |
| Can I select a fully covered layer? | | |
| Can I see the edge under my finger and undo a stroke? | | |
| What disappears when a panel opens? | | |
| Biggest drawback | | |

**Preferred sketch / link:** ___ · **Why:** ___ · **Question to test:** ___

## 4. Map the journeys before polishing screens

- [ ] Draw the main path: empty library → new sticker → pick photo → edit → cutout → export → save to library → view result.
- [ ] Draw the return path: populated library → view sticker → use as new image. Make clear this creates one flattened image, not the old layers.
- [ ] Draw exits: cancel picker, dismiss a panel, cancel a cutout, abandon an edit and return after exporting. Label what is kept and what is lost.
- [ ] Distinguish **Export file** from **Save to library**. Decide what success looks like for each, including when only one succeeds.
- [ ] Define how native Back, browser Back, visible Back and sheet dismissal behave. Warn before losing edits where feasible; never promise recovery.

**Output:** One flow diagram with each arrow labeled by a user action. Circle any screen that has no clear way back.

## 5. Build low-fidelity screens in priority order

Start with the first four rows for the PNG workflow. For each row, sketch the normal state and the most confusing alternate state. Use simple boxes and real labels, not final colors.

| Done | Screen | What to show | Alternate state to check |
|---|---|---|---|
| [ ] | New sticker / import | Empty canvas, Add image, system picker return | Cancel, unsupported file or memory limit; preserve existing edits |
| [ ] | Editor / layers | Selection outline, transforms, stacking order, remove, duplicate, undo/redo | Nothing selected, obscured layer, last layer removed |
| [ ] | Cutout | Zoom, brush/eraser, size, original/result, undo, done/cancel | Finger covers edge; accidental stroke; rotated image |
| [ ] | Export / result | Transparent preview, PNG, output dimensions, save/download destination | Cancel, encoding failure or destination unavailable; retry without losing edits |
| [ ] | Library / detail | Empty and populated home, create, view, reuse, download and delete | Missing file, storage full, deletion confirmation |
| [ ] | Text / styling | Text, font, size, color, alignment, outline and shadow | Keyboard open, long caption, clipped effect |
| [ ] | Full cutout | Automatic subject, lasso, rectangle, ellipse, replace/add/subtract/intersect | Processing, cancellation, no useful result, manual correction |
| [ ] | Additional presets | High-quality WebP and WhatsApp static; show format and constraints | Cannot meet 512 × 512 and ≤100 KiB at acceptable quality |

- [ ] Write actual button labels and error messages. Each error should tell the user what happened and what they can do next.
- [ ] Mark future controls on the design, not as nonfunctional buttons in the current app.

## 6. Specify touch behavior and accessible alternatives

- [ ] Fill in the table. Use the [editor specification](STICKER_TOOL_02_EDITOR_SPEC.md) for behavior; flag any proposed change rather than silently changing it.

| Action | Gesture / primary control | Non-gesture alternative | Visible feedback / undo |
|---|---|---|---|
| Select covered image | Layer list | Labeled layer button | Highlight selected layer |
| Pan or zoom viewport | | | |
| Move / scale / rotate layer | | | |
| Reorder layer | | | |
| Erase / restore mask | | | |
| Finish or cancel cutout | | | |

- [ ] Decide how a user knows whether a gesture will move the canvas, move a layer or paint a mask. Sketch the active-mode indicator.
- [ ] Specify which actions make one undo step. Include a drag, a continuous brush stroke, text changes and a cancelled operation.
- [ ] Label icon-only controls, selected/disabled states and layer order for screen readers. Plan focus when opening and closing panels; do not rely on color alone.
- [ ] Check reachability, generous touch targets, text scaling and contrast. Record any precision task that still lacks a practical accessible alternative.

## 7. Choose the visual system

- [ ] Apply two visual treatments to the **same** chosen editor layout. Compare legibility and how strongly the controls compete with the sticker.
- [ ] Choose a palette for surfaces, text, primary actions, selection, danger, focus and transparency. Test light and dark modes with both white and dark artwork.
- [ ] Specify type sizes and hierarchy, icon family and labels, spacing, corner radii and pressed, selected, disabled and loading states.
- [ ] Make one reusable component sheet: toolbar item, primary button, layer row, slider, panel, dialog, status message and sticker thumbnail.
- [ ] Record sources and license status for fonts and icons before handing them to engineering.

## 8. Walk through a prototype

- [ ] Link the minimum screens or arrange paper sketches in order. Try at 320 px and a typical 390–411 px width, then landscape, increased text size and keyboard open.
- [ ] Ask someone to complete the tasks below without coaching if possible. Otherwise do a self-walkthrough and label it as such. Record observations, not just preferences.

| Task | Where did they hesitate or make a mistake? | Change / retest |
|---|---|---|
| Make a sticker from two photos and move the back image | | |
| Correct a bad cutout without starting over | | |
| Export a transparent PNG and find the result | | |
| Reuse a saved sticker and explain what remains editable | | |
| Leave an unfinished edit without losing it accidentally | | |

- [ ] Fix blockers first: lost edits, wrong layer, hidden completion action, inaccessible controls or misleading save behavior. Retest the affected journey.
- [ ] Keep real TalkBack, VoiceOver, file handling and device checks on the implementation checklist. A clickable mockup cannot verify them.

## 9. Hand off in small batches

- [ ] **First handoff:** preferred editor layout, PNG journey, layer and brush states, export copy, cancellation and error paths. Do not wait for every future feature.
- [ ] **Second handoff:** component sheet, light/dark examples, navigation, accessibility annotations and interaction table.
- [ ] **Later handoffs:** text/effects, advanced cutout, WebP presets and library details before their respective implementation phases.
- [ ] For each batch, link the latest frames, list unresolved decisions and identify what is deliberately deferred. Update the decision log rather than keeping competing versions unlabeled.

| Decision | Chosen behavior and reason | Sketch / evidence | Open question or retest |
|---|---|---|---|
| Editor layout | | | |
| Layer vs viewport gestures | | | |
| Cutout done / cancel | | | |
| Export vs library save | | | |
| Visual direction | | | |

**Ready for implementation when:** someone can follow the first journey without narration, identify the selected layer and active mode, recover from a mistake, and explain exactly what gets saved.
