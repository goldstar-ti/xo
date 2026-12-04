# XO handoff

The handoff as it stood before this tidy, with the full detail of every batch and its defaults worth vetoing, is `git show 75f0fe6:HANDOFF.md`. Decisions are in `docs/decisions.md` and each version is in `docs/version-history.md`.

## Plan Z2: XOR labels never clip, every screen full width (2.173.0, D-129), 2026-12-04

- State: committed on `ink-bridge-build` (up to `ecb57c5`), deployed (`make up`, health OK), not pushed. Plan: `/home/pj/.claude/plans/xor-has-such-a-functional-scroll-of-f8960ba3-d670-40eb-bac4-62316a90e67b.md`.
- What exists: L11 in `docs/layout.md` (labels never clip; rows of controls wrap, never scroll sideways, apart from an allow list). Segmented wraps its options and sets `data-wrap` (corners become `--radius`). Every XOR screen uses the full width of `.main`; forms flow into `--form-col` (22rem) columns; prose caps at `--measure`. The gallery packs its cards and specs with flex wrap; the mixer sits in a `.mx-host` container and lays steps 2 to 4 side by side.
- Commits: D1 76d3f53 (Segmented wrap, L11, check K, test sizes 412, 1920, 5120). D2 e5c5c45, 02b3615 (gallery full width and packing, mixer layout). D3 c90e45e (Settings, Appearance, Notes, Inbox, Tracker, Plan, Workbook, More full width). D4 1301f67 (2.173.0, D-129, shots include gallery and appearance), 792015b (format). D5 ecb57c5 (rows wrap, check S, Back to XO on one line).
- Tests: full `make test-e2e` on 792015b plus 29de65b: 29 passed, 1 flaky (`e2e_r_tasks.py:203`, the Archive menu item redrew mid-click, passed on retry), 0 failed. After D5: `e2e_r_layout.py`, `e2e_r_tasks.py`, `e2e_r.py` passed. `make lint` passes. `tests/e2e_r_layout.py` now checks clipped labels (K), rows scrolling sideways (S) and full width at 1920 and 5120 on 16 routes.
- What did not work: two sessions sharing the `xo-test` compose project killed each other's runs (`down -v` removes the other's app, `make test-api` drops its tables): connection refused and deadlocks across the whole suite. Run one lane at a time, or give each lane its own `COMPOSE_PROJECT_NAME`.
- Not verified by eye: Appearance at 5120 after D5, Tracker and Notes with real data, Ribbon rows after D5. At 5K, screens with little content (Settings, Today, Tasks) leave space below; nothing is squeezed.
- Parked: the mixer repeats a label ("Effect: Effect") when the part and setting share a name (`mx-now` in `web/src/ui/Mixer.tsx`); the remaining screens as ScreenGrid cards; lists filling the window height.
- PJ to-do:
  1. Open https://xo.tifunction.com/r/#/gallery on the 5K screen and on the laptop: check the Mixer layout and that no label shows "...".
  2. Open https://xo.tifunction.com/r/#/tasks on the phone: the categories wrap onto two rows.
  3. Read D-129 in `docs/decisions.md` and veto any default that is wrong.

## Plan Z: XOR layout rules and screen grids (2.172.0 to 2.172.3, D-127, D-128), 2026-12-04

- State: committed on `ink-bridge-build` (up to `e074ea8`), not pushed. Deploy: see the PJ to-do below.
- Next: Plan Z2 (above) is done; its full suite run covered Plan Z's commits.
- What exists: `docs/layout.md` holds the layout rules (L1 to L10) and the spacing scale `--sp-1` to `--sp-6`; the XOR screen layer is in `web/src/r.css`. Today, Diary, Tasks, Duties, Bills, Check-ins and Routine are grids of cards on a desktop (`ScreenGrid`, `web/src/screen/`): Arrange (button and Alt+A) moves and resizes cards, heights fit their content unless pinned, layouts are kept per device (localStorage `xo-screen-grid`), and phones, canvas widgets and a main area under 64rem stack the cards.
- Commits:
  - 11a409f rules, scale, screen layer (A1). ae2682a The day, quick actions, Next up (A2); 6f4e072 moved two A2 rules back into place.
  - ae8280c Diary split, Check-ins week cards (A3). 5b6bf58 `tests/e2e_r_layout.py` and XOR screenshots (A4).
  - ac9e9b7 `ScreenGrid` engine (B1). 441b07f Today (B2). 59371be Diary (B3). d02afe8 Tasks (B4). 96d70b9 Duties and Bills (B5). c1a6a03 Check-ins and Routine (B6).
  - c19c0eb grid test lint. a0dabfe 2.172.0, D-127, D-128, README, ROADMAP, components.
  - 0d29b01 2.172.1: default card order (rows spread by `STRIDE`, then compacted) and full width for Today and Duties.
  - f00d6e2 2.172.2: The day at phone width (`dayrows` container query).
  - e074ea8 2.172.3: a popover whose anchor is scrolled out of view centres (it was off screen and moving); `still_grid` test.
- Tests: full `make test-e2e` on a0dabfe: 28 passed, 2 flaky (`e2e_r_canvas.py` roll wait, `e2e_tasks.py` capture list), 0 failed. On f00d6e2: `e2e_r_diary.py` failed twice (form never stable), fixed in e074ea8. That fix passed one targeted run (diary, e2e_r, grid, layout, tasks); the full suite has not run on e074ea8 yet.
- Known flakes: `e2e_r_tasks.py` board drag rank wait; `e2e_r_grid.py` `resize_card(kpis)` null handle and Diary `past` card after reload.
- Defaults worth vetoing:
  1. Under 64rem of main width the cards stack and Arrange hides.
  2. 24 columns of 28 px rows, as on the canvas.
  3. Undo while arranging is per session, in memory.
  4. Today keeps `prefs.hidden` and `prefs.blocks` for show, hide and phone order; desktop position comes from the grid.
  5. A default layout closes its gaps on every load; a saved layout keeps the owner's gaps ("Close the gaps" tidies).
  6. Page heads stay above the grid, not cards.
  7. Under 26rem The day hides the gutter status ring and uses a 4.25rem time gutter.
  8. Tasks: Projects, Board, Table, Inbox, Waiting for and Someday are one `view` card; only the List rows view splits into part cards.
- Parked: Settings, Plan, Notes, Inbox, Workbook, More, Appearance and Tracker on the grid; arranging on the phone; syncing layouts; raw rem left in `r.css`; a check for undefined custom properties.
- PJ to-do:
  1. After Plan Z2 lands, run the full suite once: `cd /home/pj/projects/xo && make test-e2e`
  2. Deploy: `cd /home/pj/projects/xo && make up && sleep 15 && make health`
  3. Try Arrange on Today at `https://xo.tifunction.com/r/#/today` on the laptop, and Today on the phone.

## XOR gallery redesign to the "Components gallery, Ribbon" artboard (2.170.0, D-125), 2026-12-04

- State: committed on `ink-bridge-build`, not pushed, not deployed (`make up` is a PJ to-do).
- What exists: `/r/#/gallery` is a grid of section cards (icon tile, count, fold button) holding captioned spec tiles, with a search box, Fold all, a kit tag and section filter chips. Shell in `web/src/gallery/Shell.tsx` (`GalSection`, `Spec`, `GAL_SECTIONS`); captions under `gallery.specs` in `content/text/gallery.yaml`.
- Commits: fe658c0 shell; 692a5e9 sections; 8c7005f 390 overflow (nav, Mixer); 0cf3667 test R1j and the `.scratch/shots` mount; 64f10d0 version and D-125; e0f1376 two-up width (`#view:has(.gal-grid)` 90rem, card min 28rem), tile overflow, Save fill (`--m` on `.gal-card`).
- Tests: `make test-e2e` 27 passed, 1 flaky (`e2e_r_canvas.py` roll timing, passed on retry). `make web-check` clean. `make lint` fails only on the pre-existing `tests/e2e_pane.py:200` E501.
- Known gaps: Segmented labels truncate to "D...", "W..." in a narrow tile; the Progress tile shows no bar; the kit tag wraps under the search box at 1280; the ColourField pin icon touches its tile edge.
- PJ to-do: `make up` to put 2.170.0 live; look at `.scratch/shots/gallery-*.png`.

## Plan Y: XOR batch R8, Inbox, Settings, Tracker, Canvas and the shell (2.169.0, D-124), 2026-12-04

- State: built on branch `xor-foundation` (worktree `/home/pj/projects/xo-xor`), started at `0eaa19b` (the R7 merge, 2.168.0, D-123). Not yet merged into `ink-bridge-build` (the orchestrator merges after the final SUITE), not merged to `main`, not deployed (`make up` stays a PJ to-do). R8-cut is planned but not run.
- What exists: XOR at `/r` has every route the current app has: the Inbox (`#/inbox`, including share and capture), More with groups and status lines, Settings (tree, push, lists, keys, fields, data, Claude), the Tracker (`#/tracker`, `#/tracker/<REF>`, list, board, detail, reports, NOBBIE read-only), and the Canvas (`#/canvas`) with all 62 widgets, Layouts, Arrange, focus, zoom and the side pane. The shell has the side bar's collapse, resize and right-click menu, the header buttons (Capture, Messages, Look, My plan card), sign-in, the opening screen, every shortcut in `keymap.js`, the command palette (Ctrl+K) and shortcut list (`?`), the message history with mutes and snoozes, the right split pane with pinned tabs, the dock and the detail column. Undo for the Canvas, dock, Inbox and Tracker survives a reload (`xo-r-undo`). Long lists have no 300-row cap. The current app at `/` is unchanged apart from two import fixes (`keymap.js`, `tracker/model.js`).
- Commits per step:
  - R8a `446e541`: libraries (`@tanstack/react-virtual` 3.14.32), undo journal, `kv`, `VirtualList`, declarations for the shared modules.
  - R8b `f819814`: shell: screen registry, side bar, bottom bar, header buttons, look panel, keys, sign-in, session.
  - R8c `944b414`: Inbox, More, message history and mutes, capture.
  - R8d `5e04eed`: Settings: tree, general, voice, notifications, lists.
  - R8e `6cecf76`: Settings: data, cleanup, keys, fields, Claude.
  - R8f `6bc45fd`: Tracker: list, board, detail, NOBBIE banner.
  - R8g `559edc7`: Tracker: projects, reports, keys, menus.
  - R8h `f25e044`: Canvas: model, GridBoard, widget card, helm, bar, Widgets popover, phone list.
  - R8i `d3451f2`: Canvas: layouts, options, zoom, focus, Arrange, side pane, keys.
  - R8j `3deeae5`: Bridge widgets (clock, date calculator, screen widgets and more).
  - R8k `6177a7b`: remaining widgets, Tracker widgets, Widgets popover fold-all.
  - R8l `bf674c7`: command palette, shortcut list, screen keys.
  - R8m `7336bbe`: side pane, dock, detail column.
  - R8n (this commit, 2.169.0, D-124): version, decision, CLAUDE.md, ROADMAP, components, README, this section.
- Tests:
  - Baseline before R8: Plan X's final SUITE (test-api 30 passed; test-e2e 23 passed, 1 flaky; lint fails only on the two pre-existing issues, `tests/e2e_pane.py:200` E501 and the format flag on `tests/e2e.py:116`).
  - Per step, passed: each step's own browser test, run after its last change (R8a to R8m); CHECK (`make web-check`) on every step that touched `web/`; PYCHECK on every step that touched `tests/`.
  - Final SUITE (at 199a10c): API 30 passed; e2e 27 passed, 1 flaky (`e2e_r_canvas.py`: a roll right after load was lost once, passed on retry); lint only the pre-existing `tests/e2e_pane.py:200` E501 and `tests/e2e.py:116` format; wording check and `make web-check` clean.
  - Flake fix 32b1996: `useCanvas.ts` now starts every write from the newest copy (open draft, save in flight, stored, last render), so a layout pass during a roll's save no longer drops `rolled`. After it: `web-check`, `e2e_r_canvas.py`, `e2e_r_shell.py` and a 20-try roll loop passed (not reproduced before the fix).
- No escalations. One stall: R8l ended its turn while its own debug job ran; the orchestrator messaged it once and it finished.
- Next: R8-cut when PJ says so (Plan Y section 5, R8-cut), then R9 (Rules).

### Deviations

- R8b: the header Plan card button routes to `#/plan/card` (R7's PlanCard is a route dialog, not a popover); screen rename stays in Appearance (XOR's IconPicker has no rename field); NavLink adds a 550 ms long-press menu (untested); an empty hash resolves to the opening screen with `replaceState`; unused `app.r.home*` wording dropped.
- R8c: TaskForm gained `preset` and `onSaved`, AppointmentForm `onSaved`; the mute form is drawn inside the messages popover (no nested popover); deleting an Inbox row is undoable (the current app deletes silently); the Inbox uses VirtualList past 100 entries; tasks and appointments filed from the Inbox are not undoable.
- R8d: Settings text, time and number fields save on blur or Enter, not per keystroke; Settings tree groups start open.
- R8e: the cleanup list and icon picker use virtual rows (no 300 cap); `icons.showing` and `settings.cleanup.showing` wording is now unused but kept.
- R8f: Tracker bulk pick lists apply on change (as the current app); opening an item uses `location.replace` (no history entry); board keyboard drag starts on Space only; new labels ask "add to the list" ticked by default.
- R8g: Pass moves an item to `verified` (or the first closing status), Fail to `in progress` (or the first status); Close (Shift+D) has no undo; project dialogs are Dialogs with Form; the Pivot rows and columns choice is not saved.
- R8h: widget files load through `canvas/widgets/index.ts` (import cycle); GridStack uses `mode('float'|'top')` (no `float()` in the vendored build); minimum widget height 2 (rolled height); geometry drags merge into one undo step per 500 ms; Rename, New and canvas order are not undoable (as the current app); a never-saved first canvas starts empty until widgets are registered (now all are).
- R8i: leaving focus is an undo step (the current app saved silently); "Open in side tab" is always in the widget More menu; canvas keys ignore keys while any dialog or menu is open; zoom state is not saved; added wording `canvas.change.phone_move`, `phone_hide`, `phone_show`.
- R8j: widgets open forms by route link; the Tasks list widget ignores the Tasks screen's saved filters; the Bills list widget has no phone view; the Routine list widget is flat (no type chips or folds); the clock ticks per second only when seconds show.
- R8k: Timer state is kept per widget id in memory (lost on reload); fold-all remounts the tree (single-group toggles do not update its label); the Tracker board widget shows closed items (as the current app); the Widgets popover fold-all was moved here from R8i.
- R8l: the palette opens centred (Popover has no top placement); `n` on Tasks opens `#/tasks/new` (the current app focuses quick-add); fixed `tests/e2e_r_notes.py`'s More selector, broken by R8c.
- R8m: `shell/pane.ts` is named `panestore.ts` (Bun resolved `./pane` to `Pane.tsx`); the canvas side pane (`aside.xo-pane`) and the shell pane (`aside.pane`) stay separate; the dock uses a light DockCard and a 6-column GridBoard; `PlanCardBody` was extracted so the plan card opens in a pane tab; a check-in saved in a pane tab closes the tab; on first load a pane route shows Today behind; dock undo reuses `pane.dock.*` labels; dock saves are debounced 400 ms.

### Defaults worth vetoing

1. Cut-over waits for you: R8-cut is fully written but not run. Until then XOR stays at `/r` and the current app at `/`.
2. After cut-over the old app lives at `/classic/` (fixes only), `/r` redirects to `/` keeping the route, and the side bar's link reads "Open the old XO".
3. Undo is per device, kept in the browser for 14 days and 30 steps per area (Canvas, dock, Inbox, Tracker). It is not synced: Undo on the phone cannot take back a change made on the desktop.
4. Undo refuses a step when any entry in it has changed since (for example on another device) and says so; it never overwrites newer work.
5. Undo covers canvas and dock layouts, Inbox filing and binning, Tracker bulk changes and Tracker deletes. Settings, the Delete entries list and the forms of other screens are not in the journal. Tracker Close (Shift+D) and tasks or appointments filed from the Inbox have no undo either.
6. Settings text, time and number fields save on blur or Enter, not per keystroke (R8d).
7. Deleting an Inbox row is undoable in XOR; the current app deletes silently (R8c).
8. The command palette is built by hand on the current markup, not with cmdk; it opens centred because Popover has no top placement.
9. Long lists draw only the rows on screen with TanStack Virtual 3.14.32: the Delete entries list, the icon picker, the Tracker list and History, and the Inbox past 100 entries. The Tracker still keeps the newest 300 history events per item (a stored limit, unchanged).
10. Two one-line import fixes in the current app (`keymap.js`, `tracker/model.js`) let XOR use the same key registry and tracker model. Behaviour is unchanged.
11. The Canvas keeps using the vendored GridStack 14.1.0 through `/js/grid.js`, with React drawing the widget cards; no npm GridStack.
12. Screen widgets draw the XOR screen itself and open forms by route link. Choosing a note or a task inside a screen widget opens that screen, except the Tracker widget, which opens the item inside the widget as now.
13. A widget that throws shows "This widget could not be drawn" in its card; the rest of the canvas keeps working.
14. `#/home` is gone; an empty address opens Today, or the Canvas on a window 120rem or wider once a canvas exists. An unknown address shows the first screen and replaces the address.
15. XOR registers the same service worker (`/sw.js`) and writes the same `details` and `clock24` flags, so notifications behave the same from either app.
16. XOR's toasts write to the shared message history and honour mutes, so the bell shows the same list in both apps.
17. Inbox filing (Project, Note, Someday, Waiting for, Show again on, Bin) shows a toast with an Undo button; Task and Appointment open the form and file when it saves.
18. Tracker label questions ("Add to the list?") become an "Add {name} to the label list" tick beside the field, ticked by default.
19. Timer widget state is kept in memory per widget id and is lost on reload; Rename, New and canvas order are not undoable.
20. One version bump for R8a to R8n: 2.169.0, D-124. R8-cut is 2.170.0, D-125.

### Not verified by eye in a browser

- Every R8 screen at 360 px, in the dark scheme and in other themes: only Playwright at 1280 and 390 wide ran.
- The Canvas at real widths (1920, 2560, 3840, 5120) with real widgets, drag and resize by mouse and touch, and the Bridge starter.
- Touch drag on the Canvas, Board and dock; pane grip drag, minimise and maximise.
- Every widget by eye in xo and Ribbon, light and dark (the test checks only that each draws); Timer, Scratch pad and Tracker widgets with real data.
- The side pane and dock on a wide screen, pinned tabs after a reload, and the detail column at the widths where it switches.
- The NOBBIE banner and read-only detail (the test stack has no NOBBIE) and NOBBIE's read-only project against the live NOBBIE.
- Push notifications from XOR (the test cannot grant permission), subscribing on the phone, and a notification tap opening XOR.
- Notes keys and dictation; the long-press menu on side bar links.
- Undo after a reload on the real phone and desktop, and its refusal after an edit on the other device.
- The palette and keys with a screen reader; the virtual lists with a screen reader (row counts read out).
- The sign-in form on the phone with a password manager.
- After R8-cut: the installed PWA on Android picking up XOR at `/`, the share target, and the app shortcuts.

### PJ to-do

1. Deploy when ready: `cd /home/pj/projects/xo && make db-backup && make up && make health`
2. Try XOR at `https://xo.tifunction.com/r/` for a day as your main app: the Inbox, Settings, the Tracker and the Canvas, with Ctrl+K, `?` and the pane.
3. On the Canvas, change a layout, reload, and press Undo. On the phone, file an Inbox entry and use the toast's Undo.
4. Turn notifications on from XOR's Settings on the phone and check a reminder arrives.
5. Read Defaults worth vetoing above and mark anything to change, especially 1, 2, 3 and 10.
6. When you are happy, say "cut over" and start R8-cut with: `Orchestrate Plan Y step R8-cut only: /home/pj/.claude/plans/xor-r8-shell.md`. After it: `cd /home/pj/projects/xo && make db-backup && make up && make health`
7. Still open from Plan T: merging `ink-bridge-build` to `main` is yours to decide.

## Plan X: XOR batch R7, Notes, Check-ins, My plan and the workbook (2.168.0, D-123), 2026-12-04

- State: built on branch `xor-foundation` (worktree `/home/pj/projects/xo-xor`), started at `f26e72b` ("Merge XOR Diary, Duties and Bills (2.167.0, D-122)"). Merged into `ink-bridge-build` ("Merge XOR Notes, Check-ins, My plan and the workbook (2.168.0, D-123)"). Not merged to `main`, not deployed (`make up` stays a PJ to-do).
- What exists: XOR has Notes (`/r/#/notes`, folders, tags, search, pinning, autosave) with a Tiptap Markdown editor (`/` for blocks, `[[` for note links, a Markdown text view, dictation); Check-ins (`/r/#/checkin`, morning, evening and weekly as React Hook Form sittings, one question at a time on a phone) with charts of past answers at `/r/#/checkin/history`; My plan (`/r/#/plan`, `#/plan/card`, both versions, the plan card, phone layouts); and the workbook (`/r/#/workbook`, contents by part, sittings of about ten minutes, autosaved answers, skipped boxes, examples and the final check, sharing the plan boxes with My plan). The current app at `/` is unchanged.
- Commits per step:
  - R7a `524c5b8`: libraries (Tiptap 3.35.1, @floating-ui/dom 1.8.0, react-hook-form 7.92.0, recharts 3.11.3, react-is 19.3.1) and the Markdown and dictation helpers.
  - R7b `2e8dab2`: Markdown editor (the `[[` trigger worked, no round-trip losses seen).
  - R7c `2cf7fd5`: Notes (a test checks a note with a nested list and a table is unchanged after open and close).
  - R7d `9f8eec0`: check-ins as React Hook Form sittings.
  - R7e `86c3fe1`: check-in landing and charts (`Segmented` labels now accept a ReactNode).
  - R7f `b9d81fe`: My plan (the Edit view stays pinned once typing starts; phone folds fixed at mount).
  - R7g `3259585`: workbook (wide screens show every section of a sitting, phones step; the plan's workbook link sits in `Plan.tsx` after the body; `wb:` and plan writes share one queue).
  - R7h (this commit, 2.168.0, D-123): version, decision, CLAUDE.md, ROADMAP, components, README, this section.
- Tests:
  - Baseline before R7: Plan W's final SUITE (test-api 30, test-e2e 23, lint only the two pre-existing issues).
  - Per step, passed: CHECK, RN and PYCHECK on every step; R7a, R7b, R7c and R7g also R.
  - Final SUITE (at `3259585` plus docs): test-api 30 passed; test-e2e 23 passed, 1 flaky, 0 failed (`e2e.py` in the Ribbon kit failed once at `tests/e2e.py:260`, the current app's Bills row "Phone ... monthly" not found within 5 s, and passed on retry; R7 changed nothing under `static/` or `app/`, so it is a timing flake in the current app); `make web-check` passed; `check_wording.py` clean; lint fails only on the two pre-existing issues.
- Next batch: **R8** (Canvas, Tracker, Settings, shell), plan `/home/pj/.claude/plans/xor-r8-shell.md`.

### Defaults worth vetoing

1. The editor is Tiptap 3 (with `@tiptap/markdown`), not Lexical: it parses with marked, as the current app does, and handles tables and checklists. EasyMDE stays in the current app.
2. Opening a note never rewrites it. After an edit, Tiptap writes the Markdown back in its own style (for example `-` bullets and padded table cells); the words, lists, checklists, tables, links and line breaks stay. "Show the Markdown text" edits the raw text.
3. A link to another note is a normal Markdown link, `[Title](#/notes/<id>)`, made by typing `[[` and picking the note. Each note lists "Links to" and "Linked from" under the text.
4. A link inside the editor opens with Ctrl+click (Cmd+click on a Mac); the "Links to" list gives phones a tap target.
5. Typing `/` after a space or at the start of a line opens the block menu in every editor; `[[` note links work in Notes only.
6. Plan boxes, check-in text boxes, workbook answers and custom fields use the short toolbar; Notes uses the full one.
7. Dictation and Markdown display are small TypeScript ports in XOR, because `voice.js` and `markdown.js` would load the old screen code into `/r`.
8. The check-in charts live on "Answers over time" (`#/checkin/history`): dots per day for sleep, eaten or had water and warning signs, counts for body words and "Today I..." picks, a line for any number custom field. One colour, no averages or trend lines, a table under each chart.
9. Charts use Recharts 3, not visx; they reach back 4, 12 or 26 weeks by fetching older check-ins from the server.
10. The check-in follows the "one question at a time" setting (auto, always, never) through `Sitting`; the workbook uses auto.
11. The workbook is built now from the current `content/workbook.json`, ahead of Phase W's content model; a later swap changes only `workbook/model.ts`'s loader.
12. Workbook Continue skips reference chapters (setting off by default) and schedules only the plan version chosen on My plan.
13. Plan the day in XOR picks a start time from a list; dragging a task onto a time slot is not ported.
14. Left out of XOR for now: the workbook's Today block, daily reminder, sittings per day and canvas widget; Notes keyboard shortcuts (R8); dragging a note onto a folder; the Edit tags button in a note; canvas widgets for Notes, check-ins and the plan (R8).
15. The workbook has no side bar item; it is reached from More, from My plan and by its address.
16. The phone's floating plan button is a lifebuoy button in the My plan header that opens the plan card; the sheet's Sections tab is dropped.
17. Wide screens show every workbook section of a sitting at once; phones step through them.
18. My plan's Edit view stays pinned for the visit once typing starts, so a save does not switch the view.
19. Notes' folder tree only opens folders on mount, so a folder you close stays closed while you type.
20. Also: Inbox links from check-ins go to `#/tasks/inbox`; selecting a note changes the address normally (Back returns to the previous note); sitting size and "Include reference chapters" are in a Sitting settings popover (`wbSize`, `wbReference`); one version bump for the batch, 2.168.0, D-123.

### Not verified by eye in a browser

- Dictation with a real microphone and Android's speech service (the test uses a stand-in).
- How Tiptap rewrites real notes after a first edit: open a few long notes in XOR, change one word, and check them in the current app.
- The editor on a phone: the toolbar wrapping at 360 px, the `/` and `[[` menus near the keyboard, checklist taps.
- The charts by eye at 360 px and desktop width, light and dark, xo and Ribbon, with real check-in history.
- Screen reader output for the charts (the tables) and the suggestion menus.
- Whether ten minutes is about right for Medium sittings in the real workbook.
- Dark mode and other themes on every R7 screen: only Playwright at 1280 and 390 wide ran.

### PJ to-do

1. Deploy when ready: `cd /home/pj/projects/xo && make db-backup && make up && make health`
2. Open a few real notes at `https://xo.tifunction.com/r/#/notes`, change one word in each, then open them at `https://xo.tifunction.com/#/notes` and check they read the same.
3. On the phone, dictate into a note and into a check-in box.
4. Open `https://xo.tifunction.com/r/#/checkin/history` and say whether the charts show what you want to see, and nothing you do not.
5. Try one workbook sitting at `https://xo.tifunction.com/r/#/workbook` and say whether Medium (4 boxes) feels like about ten minutes.
6. Read Defaults worth vetoing above and mark anything to change, especially 2, 3, 8 and 11.
7. Still open from Plan T: merging `ink-bridge-build` to `main` is yours to decide.

## Plan W: XOR batch R6, Diary, Duties and Bills (2.167.0, D-122), 2026-12-04

- State: built on branch `xor-foundation` (worktree `/home/pj/projects/xo-xor`), started at `4ea7ff5` ("Merge XOR Tasks (2.166.0, D-121)"). Merged into `ink-bridge-build` ("Merge XOR Diary, Duties and Bills (2.167.0, D-122)"). Not merged to `main`, not deployed (`make up` stays a PJ to-do).
- What exists: XOR has Diary (`/r/#/diary`, agenda and a Monday to Sunday week by the hour with get-ready and travel drawn before each appointment, drag to move in 15-minute steps by mouse, touch and keyboard, with Undo), Bills (`/r/#/bills`, with the bill form, totals and phone layouts) and Duties (`/r/#/obligations`, conditions, records, court dates and court tasks). Appointments gain `mins` and `remind`. Today's links open these screens and Today pays a bill with the shared logic.
- Commits per step:
  - R6a `56b9cb9`: shared logic and the current-app guard (the appointment form keeps fields it does not show; `remind: false` stops an appointment's reminders; XOR Today pays bills with the shared logic, fixing `last_paid` and 30-day repeats).
  - R6b `7284523`: Diary agenda, appointment form, row menus.
  - R6c `34e21a3`: week by the hour with drag to move (mouse, touch, keyboard, Undo).
  - R6d `b34b6c7`: Diary on the phone.
  - R6e `c3d877a`: Bills.
  - R6f `a2de3cd`: Duties (`QuickAdd` gained `placeholder` and `extra`).
  - R6g (this commit, 2.167.0, D-122): version, decision, CLAUDE.md, ROADMAP, this section.
- Tests:
  - Baseline before R6: Plan V's final SUITE (test-api 30 passed; test-e2e 22 passed; lint fails only on the two pre-existing issues, `tests/e2e_pane.py:200` E501 and the format flag on `tests/e2e.py:116`).
  - Per step, passed: CHECK, RD and PYCHECK on every step; R6a also MAIN, PHONE and R; R6b also R; R6f also the R5 tasks test.
  - Final SUITE (at `21884ed`): test-api 30 passed; test-e2e 23 passed, 0 flaky, 0 failed; `make web-check` passed; `check_wording.py` clean; lint fails only on the two pre-existing issues (`tests/e2e_pane.py:200` E501, format flag on `tests/e2e.py:116`).
- Next batch: **R7** (Notes, Check-ins, My plan, workbook), plan `/home/pj/.claude/plans/xor-r7-notes.md`.

### Defaults worth vetoing

1. Appointments gain `mins`, their length (60 when missing, "How long (m)" in the form), so the week can draw them and a move keeps the length. Rows show "about 45 min" only when a length was set.
2. The current app's appointment form now keeps fields it does not show (`mins`, `remind`), and `remind: false` stops every reminder for that appointment in both apps, so XOR Today's "Remind me" switch now does what it says.
3. The week runs Monday to Sunday and shows 7 am to 10 pm, widened to fit any appointment and its get-ready time that week.
4. The week shows appointments only; court dates use the Duties colour. Routine, timed tasks and bills stay off the grid.
5. Moving: drag the whole block (mouse after 6 px; touch after a 250 ms hold; keyboard: Space, then arrows, up and down 15 minutes, left and right a day, Space to drop). It snaps to 15 minutes, stays within the week shown, keeps the length, and the toast offers Undo.
6. Enter on a block opens it; a click on an empty part of a day opens Add appointment at that day and quarter hour.
7. Agenda stays the default Diary view; the last view is kept per browser (`xo-diary-r`).
8. On a phone the week is the same seven-day grid, scrolling sideways.
9. No floating add button on the phone: Add stays in the header, and Duties gets an Add menu (Court date, Condition, Record). The Diary sheet's Copy tab is dropped; Copy to Google Calendar is in each row's menu.
10. "Move to a date" is left out of XOR row menus (drag in the week, or the form sets the date), as in R5.
11. Notes, condition details and records show as plain text (Markdown marks removed) until the Markdown work in R7.
12. A bill's repeat shows as its label in lower case ("monthly", "every 3 months") instead of the stored value.
13. A Totals button sits in the Bills header at every width (7 days, 30 days, by hand), replacing the sheet's Totals tab.
14. Today in XOR now pays a bill with the shared logic: it writes `lastPaid` and moves monthly, quarterly and yearly bills by calendar months (it wrote `last_paid` and added 30 days).
15. Today's links open the entry's form on its XOR screen; "Add a court date" and "Add a duty" open Duties.
16. Court tasks on Duties open on the XOR Tasks screen; quick add there gives them the project Court.
17. The condition form shows Day only for "Every week" and Time only when a reminder is set; hidden values are kept, not dropped.
18. The appointment form says when the reminders will come ("You will be told to get ready at ... and to leave at ...").
19. On a phone the Diary view switch is stack buttons in both kits.
20. `.bills-totals` is styled at every width in XOR.

Also parked: get-ready and travel stay number boxes (the design's preset chips and the appointment Type list wait). One version bump for the batch: 2.167.0, D-122.

### Not verified by eye in a browser

- Touch drag on a real phone: the 250 ms hold, dragging while the grid scrolls sideways, and the page not scrolling during a drag.
- The week grid by eye at 360 px and desktop width, light and dark, xo and Ribbon: band hatching, lanes for overlapping appointments, the now line. Only Playwright at 1280 and 390 wide ran; dark mode and other themes were not checked.
- Screen reader output while moving a block by keyboard.
- The phone layouts of Diary, Bills and Duties by eye against the current app.

### PJ to-do

1. Deploy when ready: `cd /home/pj/projects/xo && make db-backup && make up && make health`
2. Open `https://xo.tifunction.com/r/#/diary/week` on the phone: hold an appointment, drag it to another day and time, and check the leave reminder follows it.
3. On a computer, move an appointment with the keyboard (Tab to it, Space, arrows, Space) and try Undo.
4. Pay a bill from Bills and from Today in XOR, and check the next due date.
5. Read Defaults worth vetoing above and mark anything to change, especially 1, 2 and 5.
6. Still open from Plan T: merging `ink-bridge-build` to `main` is yours to decide.

## Plan V: XOR batch R5, Tasks (2.166.0, D-121), 2026-12-04

- State: built on branch `xor-foundation` (worktree `/home/pj/projects/xo-xor`), started at `9bca96c` (2.165.0). Merged into `ink-bridge-build` ("Merge XOR Tasks (2.166.0, D-121)"). Not merged to `main`, not deployed (`make up` stays a PJ to-do).
- What exists: the whole Tasks screen in XOR at `/r/#/tasks` (also `#/tasks/<view>`, `#/tasks/new`, `#/tasks/edit/<id>`): list (rows or cards), Board with dnd-kit (mouse, touch, keyboard, hand-picked `rank`), Table with TanStack Table 8.21.3 (column choice, resize, grouping, saved views as kind `taskview`), Projects, Inbox, Waiting for, Someday, Categories and places, quick add, the full task form, and/or rules (react-querybuilder 8.29.0, run as JsonLogic) in More filters, stack buttons for Focus and Where, phone layouts (cards in xo, C3 and Right now in Ribbon). Today's tick now runs the shared finish logic.
- Commits per step:
  - R5a `48b0379`: libraries and task logic (`web/src/tasks/actions.ts`, `model.ts`).
  - R5b `8b158c5`: Form dates, text boxes, custom fields, tabs.
  - R5c `82df6ea`: Tasks screen and task form.
  - R5d `b8c0940`: list, quick add, filters, row menus.
  - R5e `a2ef096`: Projects, Inbox, Waiting for, Someday, Categories and places.
  - Menu fix `6cd6743`: XOR menus closed on any scroll; now only on a real scroll over 8 px; the R5d and R5e test retries removed.
  - R5f `504a6fd`: Board with dnd-kit.
  - R5g `62d51a5`: TanStack table and saved views. Escalated to opus-fixer after the Sonnet agent stalled twice on a test that hung. Cause: a render loop, rows rebuilt every render made TanStack reset its page index endlessly. Fixed with `useMemo` and `autoResetPageIndex: false`. The column grip moved inside its cell because `app.css` clips the cell.
  - R5h `c327348`: and/or rules with react-querybuilder 8.29.0 (no fallback needed).
  - R5i `bbde6d1`: phone layouts. Also exported `RowFor` from `ListView.tsx`, outside the step's file list.
  - R5j (this commit, 2.166.0, D-121): version, decision, CLAUDE.md, ROADMAP, this section.
- Tests:
  - Baseline before R5 (2026-12-04): test-api 30 passed; test-e2e 21 passed; lint fails only on `tests/e2e_pane.py:200` E501 and the format flag on `tests/e2e.py:116`, both pre-existing.
  - Per step, passed: CHECK, RT and PYCHECK on every step; R on R5b and R5c.
  - Final SUITE (at `5323af5`): test-api 30 passed; test-e2e 22 passed, 0 flaky, 0 failed; `make web-check` passed; `check_wording.py` clean; lint fails only on the two pre-existing issues (`tests/e2e_pane.py:200` E501, format flag on `tests/e2e.py:116`).
- Next batch: **R6** (Diary, Duties, Bills), plan `/home/pj/.claude/plans/xor-r6-diary.md`.

### Defaults worth vetoing

1. XOR keeps its Tasks choices (view, filters, list style, table layout, rules) in its own browser key `xo-tasks-r`, copied once from `xo-tasks`; after that the two apps' filters are separate.
2. Hand-picked order is for the Board's To do and Doing columns only. Hand-placed cards come first; the rest follow by priority, due and title. List and Table keep the computed order; Done stays newest first.
3. The order is a number `rank` on the task. The current app ignores it and keeps it, so no guard step. XOR's Duplicate drops it.
4. Cards move by a grip handle: mouse drag, touch after a 150 ms hold, keyboard (Space, arrows, Space). The Move menu stays.
5. TanStack Table 8.21.3, not 9.3.1: version 9 changed the API.
6. Saved views (kind `taskview`) hold the table layout and every filter, rules included, and are chosen in the Table view only. Saving under an existing name overwrites that view.
7. Grouping is one level, by Status, Priority, Focus or Project. The table adds a Project column; Done and Task cannot be hidden. The column resize grip sits inside the header cell.
8. The and/or rules sit in a "More filters" fold, apply in every view except Inbox, and text tests are case-sensitive. A rule filter's Energy and Status values have no "Any" option.
9. Keyboard shortcuts (n, j, k, x, 1 to 7) and the command palette are not in XOR Tasks yet; they come with the shell in R8.
10. Notes in the XOR task form are a plain text box until the Markdown editor in R7; no dictation button yet.
11. A new project name shows "Add {name} to the project list", ticked by default, in place of the question.
12. "Hide until" hides while "Someday, not now" is ticked and is dropped on save.
13. Phone: the quick add stays at the top in both kits (no floating add button); Ribbon gets C3, xo gets cards. When every Do-now candidate on the phone is skipped, the first shows again.
14. Right-click and long-press menu: Edit, Mark done, Duplicate, Delete (with a confirm dialog), Copy text. "Move to a date" is left out. XOR menus stay open through scrolls under 8 px.
15. The Categories and places popover has no "Edit this list" link (the list editor is not in XOR yet).
16. Today in XOR: ticking a task runs the shared finish logic (repeats add the next task); Add a task opens `#/tasks/new`; titles in Today's three open the task.
17. The view switch is a segmented row on a computer and stack buttons with icons on a phone.
18. react-querybuilder's own controls, styled in `r.css`, not the XO kit controls; the column resize handle widens to 1.25rem on touch screens and keyboard arrows resize too.
19. A new task field is safe in the current app, so there is no guard step.
20. One version bump for the batch: 2.166.0, D-121.

### Not verified by eye in a browser

- Touch drag on a real phone (hold, drag between columns, scroll while dragging).
- Column resize by touch.
- The Tasks screen by eye at 360 px and desktop width, light and dark, xo and Ribbon, including the rules builder and the table tools on a phone.
- The drag animation and drop feel; screen reader announcements while dragging.
- The phone layouts by eye (only the 390 px test ran), dark mode and other themes.

### PJ to-do

1. Deploy when ready: `cd /home/pj/projects/xo && make db-backup && make up && make health`
2. Open `https://xo.tifunction.com/r/#/tasks` on the phone: drag a card on the Board by its grip, between columns and within To do, and check the order holds after a reload.
3. On a computer, open the Table view, hide a column, widen Task, group by Status and save a view; reload and pick it from Saved views.
4. Try More filters with two rules, switching between "All of these" and "Any of these".
5. Read Defaults worth vetoing above and mark anything to change.
6. Still open from Plan T: merging `ink-bridge-build` to `main` is yours to decide.

## Plan U: XOR batch R4, Routine, Limits and the Cue (2.165.0, D-120), 2026-12-04

- State: built on branch `xor-foundation` (worktree `/home/pj/projects/xo-xor`), started at `beff0ba` (2.164.0), and merged into `ink-bridge-build` ("Merge XOR Routine, Limits and the Cue (2.165.0, D-120)"). Not merged to `main`, not deployed (`make up` stays a PJ to-do).
- What exists: a routine item has a `rule` (`do`, `cue`, `limit`, `cutoff`). XOR has its first form (`Form`, show-if in JsonLogic) and a Routine screen at `/r/#/routine`, `#/routine/<id>` and `#/routine/new`. Today in XOR shows Cues (bell), Cut-offs ("Open until", then "Closed for today") and a Limits strip with a counter (minus, "2 of 3", plus). The current app skips the new rules.
- Commits per step:
  - R4a `aea954b`: shared logic (`ruleOf`, `countOf`/`addCount`/`dropCount`, reminders, `routine.limits`, sx kinds, `sw.js`).
  - R4b `0d7aa74`: guard in the current app.
  - R4c `3ddb96b`: XOR `Form`, json-logic-js 2.0.5.
  - R4d `714858a`: Routine screen.
  - R4e `10c6aa6`: Today: Cue, Cut-off, Limit counter.
  - R4f `0946eae` (2.165.0, D-120): version, decision, CLAUDE.md, ROADMAP, this section.
  - Lint fix `8f83c9e`: wrapped 11 long lines in the R4 browser tests (the step agents had not run lint).
- Tests:
  - Baseline before R4 (2026-12-04): test-api 29 passed; test-e2e 21 passed, 0 flaky, 0 failed; lint failed only on the pre-existing `tests/e2e_pane.py:200` E501.
  - Per step, passed: R4a API, MODS, MAIN, CHECK; R4b EXTRAS, MAIN; R4c CHECK, R; R4d CHECK, R; R4e CHECK, R.
  - Final SUITE (at `0946eae`): test-api 30 passed; test-e2e 21 passed, 0 flaky, 0 failed; lint failed on 11 new E501 lines in R4 tests, fixed in `8f83c9e`.
  - After `8f83c9e`: e2e_extras, e2e_modules and e2e_r re-run and passed; `make web-check` passed; `check_wording.py` clean; ruff check fails only on the pre-existing `tests/e2e_pane.py:200` E501; `ruff format --check` flags `tests/e2e.py:116`, untouched since before Plan U (the baseline never reached the format check).
- Next batch: **R5** (Tasks).

### Defaults worth vetoing

1. Limits sit in their own strip above the day folds on Today, not in the time line.
2. A Limit's time is optional and is its daily prompt; no time, no notification.
3. "None after" is shown on Today only; nothing blocks the plus button or notifies.
4. The plus button stays live at and over the limit; minus takes off the last tap.
5. A passed Cue and a closed Cut-off move into "Earlier today"; neither counts in "N left" or "N done".
6. `routine.limits` covers Limit and Cut-off; the Cue belongs to Routine. With Limits off, those rows and reminders stop, the form offers them only to an item that already has one, and Routine still lists them.
7. Notifications for Cue, Limit and Cut-off open XOR at `/r/#/today`; To do reminders still open XO at `/`. They have no Done button, only "In 15 min".
8. The current app lists the new rules by name on Routine, leaves them out of Today and every count, and its form keeps their rule, with a note to change it in XOR.
9. XOR's routine form does not show custom fields yet; their values are kept.
10. Hidden fields are dropped on save: changing a To do to a Cue removes its nudge settings.
11. Up next shows Cues and Cut-offs (Later and Edit), never Limits. Routine labels on XOR's Today link to their editor.
12. Glyphs: Cue a small circle with a bell, Limit a hexagon with a gauge, Cut-off a shield with a stopped clock.
13. The XOR routine form opens as a popover (a sheet on a phone); delete takes two taps. The popover anchors on the header actions box, because XOR `Button` takes no ref.
14. All part-of-day folds on the XOR Routine screen start open (the plan said first open only), so late items are visible.
15. A Limit with no `max` shows as 3; a missing type counts as `other` in the type filter.
16. The XOR Form's delete button reads "Delete", then the confirm wording on the first tap; a required checkbox is never "empty". Limits strip rows tint with their routine type colour.
17. json-logic-js 2.0.5 with a local type declaration, not an `@types` package. One version bump for the batch: 2.165.0, D-120.

### Not verified by eye in a browser

- The Routine screen and the Limits strip at 360 px and desktop width, light and dark, xo and Ribbon (the Limits strip at phone width was not checked at all).
- The routine form popover and its sheet on a real phone.
- A notification on a real phone opening `/r/#/today`; the service worker's new kinds and `navigate` path were read from source only.
- The new glyphs.

### PJ to-do

1. Deploy when ready: `cd /home/pj/projects/xo && make db-backup && make up && make health`
2. Open `https://xo.tifunction.com/r/#/routine`, add one Cue, one Limit and one Cut-off, and check Today at `/r/#/today`.
3. With notifications on, set a Cue two minutes ahead and tap the notification: it should open XOR's Today.
4. Read the Defaults worth vetoing above and mark anything to change.
5. Still open from Plan T: merging `ink-bridge-build` to `main` is yours to decide.
6. Optional lint tidy (pre-existing, not Plan U): `cd /home/pj/projects/xo && make format && make lint`, then wrap the comment at `tests/e2e_pane.py:200`.

## Plan T: XOR foundation, component library, offline retirement, routine type colour, Appearance and Today (2.159.0 to 2.164.0, D-111 to D-119), 2026-12-03

- State: built on branch `xor-foundation` (worktree `/home/pj/projects/xo-xor`) and merged into `ink-bridge-build` (merge `c6eb50d` for A to R1, `d99ea55` for R2 and R3). Not merged to `main`, not deployed (`make up` stays a PJ to-do).
- Commits per step:
  - A0: already present in HEAD `1670bca` (nine routine types and `ROUTINE_ICONS`).
  - T0 `814308c`: `make test-one` target.
  - A2a `7b010df`, A2b `b5158b8`, A3 `acf6ae7` (2.159.0, D-111), lint fix `d1d5866`: routine type colours in Settings, Lists, tinted at fixed lightness on Today and Routine.
  - H1 `ea820ef`, H2 `71e6156`, H3 `2df1fe4` (2.160.0, D-112): retired offline caching in `sw.js` and offline mode in `app.js`/`today.js`/`store.js`.
  - R0a `364ba12`, R0b `1cd7747`, R0c `546be9c`, R0d `0d65046`, R0e `eb8a671` (2.161.0, D-113 to D-116): `core.js`, `web/` Bun/TypeScript project built into `/r`, shared store/look hooks, XOR shell, Settings link and `tests/e2e_r.py`.
  - R1a `df771fa`, R1b `6ea6a79`, R1c `aa28135`, R1d `ebddba6`, R1e `9bba932`, R1f `f672160`, R1g `d7da3a9`, R1h `7959766`, R1i `caa9bf6`, R1j (this commit, 2.162.0, D-117): XOR component library, `/r/#/gallery`, stack buttons, `sx` engine, `Mixer` and `GlyphMixer`, `docs/components.md`.
  - R2 `531c055` (2.163.0, D-118): Appearance in XOR at `/r/#/appearance`, with five mixers (Colourful mode, Colours, Popovers and dialogs and Glass, Messages, Figures), `GlyphMixer`, shared pickers (font, family, icon, format builder, wordmark), search and Standard/Advanced view. Only the xo and Ribbon kits show in XOR.
  - R3 `e0462af` (2.164.0, D-119): Today in XOR at `/r/#/today`, with the Up next card (countdown ring, actions, swipe and arrow keys, 15-minute Later), day folds tinted by routine type colour, and module-coloured stack buttons. Adds `motion` 12.15.0.
- R2 and R3 tests: `make web-check` passed and `tests/e2e_r.py` printed `R OK` on lane `xo-test-xor` (2026-12-03). The full `make test-api test-e2e` and `make lint` were not run for R2 and R3.
- Next batch: **R4** (Routine, Limits and the Cue), designed in section 9 of Plan T (`.scratch/plan-t/PLAN-T-XOR.md`). It needs its own step plan first.

### Defaults worth vetoing

1. Everything after A0 was built on worktree `/home/pj/projects/xo-xor` (branch `xor-foundation`). Gemini merged it into `ink-bridge-build` itself, and PJ kept that merge.
2. Nothing is deployed: `make up` is on the PJ to-do, so XOR is not visible at `/r` until you run it.
3. XOR does not sign in; with no session it sends the reader to `/`.
4. XOR's brand text reads "XOR", not the owner's wordmark title.
5. The link to XOR sits in Settings, My data.
6. A failed tick goes back with a message; there is no advance "no connection" notice any more.
7. Routine type colours keep hue and strength; lightness is fixed per scheme.
8. Duty, task block and check-in get their own default glyphs (diamond, hollow rounded square, ring) in the sx registry; routine and appointment keep today's look.
9. "All line glyphs" (a family change) overrides each kind's built-in default.
10. Toasts in XOR do not join the notice history yet.
11. One version bump per batch (2.159.0 to 2.164.0).
12. Logic modules stay plain JavaScript, shared by both apps, until cut-over.
13. daisy and Web Awesome remain in the current app until cut-over; XOR draws them as xo.
14. Browser tests for XOR stay in the Python Playwright harness (`tests/e2e_r.py`).

### Not verified by eye in a browser

- How XOR looks at phone and desktop width, light and dark, in xo and Ribbon (tests check structure and behaviour, not appearance).
- The stack buttons against the Ribbon 2 design boards.
- Glyph effects (glow, inner shadow, halo, pulse) by eye.
- That old devices drop their offline copy after one reload.

### PJ to-do

1. Done: `xor-foundation` is merged into `ink-bridge-build`. Merging `ink-bridge-build` to `main` is still yours to decide.
2. Deploy when ready: `cd /home/pj/projects/xo && make db-backup && make up && make health`
3. Open `https://xo.tifunction.com/r/`, `/r/#/gallery`, `/r/#/appearance` and `/r/#/today`.
4. Reload XO once on each device so the new service worker clears the old offline copy.
5. Optional: clear the demo data that doubles Breakfast, Water and Lunch on Today: `make seed-demo-remove` (it also removes the demo Curfew).
6. Look at Appearance and Today in XOR by eye (phone and desktop width, light and dark, xo and Ribbon) and mark anything to change.
7. Read section 9 of Plan T and mark anything to change before R4 is planned.

## Appearance batch: fold gap, greeting default, kept place, button dials (2.157.2 to 2.158.0, D-108 to D-110), 2026-12-02

- Fold gap (2.157.2, 259609f and d8fca8a): in the Ribbon kit, folds in a row keep a gap of `calc(1.25rem * var(--d))`, 13 px at the default size.
- Greeting default (2.157.3, D-108, b7333f9 and f8080a5): "What XO calls you" defaults to Peej. Devices with a blank name take Peej once (look state version 4); after that, blank means no greeting.
- Kept place (2.157.4, D-109, c116c1b and b587456): an Appearance change keeps the scroll position and focus (`keepView()` in `static/js/ui.js`, used by pane tabs and the Appearance width watcher). Every Appearance control has a stable `data-fk` focus key. Text boxes save one task later so Tab lands first. Comboboxes are not refocused.
- Button dials (2.158.0, D-110, 5e756e6 and 2d5f5c5): Appearance, Layout, Spacing and size has Button padding, Button height and Space between buttons (look keys `btnPad`, `btnH`, `btnGap`; CSS `--bp`, `--bh`, `--bgap`, `--btn-h`). Text keeps its size. On a mouse the height can go to 1.75rem; on touch it stays at least 2.5rem.

### Tests

- Focused runs on lane xo-test-pj passed per step: xo and ribbon for each step; F3 and F4 also wa.
- One flake seen in F3: `e2e_look.py` (~l.991) `aside.look-preview` bounding box None after reload. It passed on re-run.
- Full `make test-e2e` not run yet, because another session had uncommitted files in the tree.

### Defaults worth vetoing

1. Fold gap is 1.25rem x Spacing (13 px at the default).
2. Button height range is 1.75 to 3rem; padding 40 to 150 percent; gap 25 to 200 percent.
3. The button dials are Standard, not Advanced.
4. Primary and ghost buttons keep their 0.25rem extra height over the dial (default unchanged). On a mouse they drop under 2.5rem only below a 2.25rem dial.
5. Ticks never grow above their old 2.1rem.
6. Unkeyed Appearance controls get positional focus keys.
7. Comboboxes are not refocused after a redraw.
8. The once-only move to Peej runs only on devices with a saved look.

### Not verified by eye in a browser

- Fold gap, greeting, kept place and button dials in xo, Ribbon and wa, at 1280 and 390 wide, in light and dark. Checked with Playwright only.

### PJ to-do

1. Reload XO once on each device so the new service worker clears the old copy.
2. Rule 5: the default greeting name Peej is in `static/js/boot.js`. Remove it before production.
2. Once the other session's files are committed, run the full suite: `cd /home/pj/projects/xo && make lint && make test-api && make test-e2e`.
3. In the app: change a dial, a switch and the greeting in the pane and on the phone. Check that focus and place stay.
4. Deploy when happy: `make up`, then `make health`.

## Wide screens, Lists, note tags, check-in cards (2.149.1 to 2.157.1, D-103 to D-106), 2026-12-02

- State: W1 to W9 built and committed on `ink-bridge-build`, interleaved with the Claude Phase A commits. Not deployed (Stop and ask).
- Plan: `/home/pj/.claude/plans/please-fix-the-alignment-moonlit-llama-of-6668a3ce-9680-463f-b5f1-f218cbd0fbc9.md`.
- Commits: W1 01fa29a, W2 50097dc, W3 c951aff (D-103), W4 7914a25, W5 2662226 (D-104), W6 58475f0, W7 95aafc0 (D-105), W8 1ececa3 (D-106), docs df06874 and dcaab95, fixes 3506a67. Each followed by a version bump commit.
- What it adds: edit forms in an in-page detail column on wide windows (`formAt`, `detail.js`); check-in start cards and day cards by week; owner lists as `lkp_<name>` items edited in Settings, Lists (`lkp.js`, `lkpeditor.js`), first routine types, check-in chips and the task lists; note tags from `lkp_task_tag`; side widgets in the right split when no tab is open (`dock.js`, kind `dock`); left-aligned day line; text boxes resize both ways.
- Tests at ca97b53 (lane xo-test-wide): API 28 passed; lint passed; e2e 20 passed, 0 flaky, 0 failed; shots passed (at 3506a67).
- Flaky seen during steps: `e2e.py` bills check (`.list li` Phone monthly, line ~253) failed once in W7 and once in W8, then passed twice on rerun. The D-102 "Who" options race: W5 changed that wait in `e2e_extras.py` to a Python polling loop (`wait_for_function` does not await an async predicate); D-102 may be the same cause, not yet confirmed.
- Not seen in a browser by eye: the detail column, check-in cards, Lists editor, note tag chips and filter, side widgets and their Style form, drag-resizing a text box; light and dark; phone width beyond the tests. `make shots` output is in `./.scratch/shots`.
- Uncommitted in the tree and not ours: `content/text/appearance.yaml` (greeting placeholder) and `static/kit-ribbon.css` (closed folds rule). They were built into the test images.

### Defaults worth vetoing

1. Page mode needs the main column at least 90rem (about 1170 px); narrower windows use a popover. Opening a second form closes the first without asking.
2. The side widgets are account-wide, 6 columns, shown only when no tab is open, never on phones. Closing the last tab un-maximises the split.
3. Deleting a list entry that is in use is blocked; untick In use to hide it. A hidden tag still shows on tasks and notes that hold it.
4. Projects in `lkp_task_project` are stored by name (tasks already hold the name), the other task lists by id.
5. A routine of type Other shows the repeat icon on Today and Routine, not your Routine screen icon override.
6. Check-in weeks start Monday, days after today are left out, Show more adds two weeks. The phone History view is unchanged (`weekHistory()` is separate from `historyBody()`).
7. Note tags: chips only, no typing a new tag in the note (use Edit tags). The tag filter bar hides when no note has a tag.
8. `tests/e2e_canvas.py` starts with the split minimised, because the side widgets narrow the canvas at 1400 wide.
9. Escape in a popover still needs focus inside it (the detail column now listens on the document).

### PJ to-do

1. Deploy when ready (with Phase A, PJ to-do 1 below): `cd /home/pj/projects/xo && git status --short && make db-backup && make up && make health`.
2. At 1920 wide, open a task: the form shows beside the list. Appearance, Layout, Edit forms open switches it to a popover.
3. Settings, Lists: check each list and its icons; then Routine, edit a routine, Type, Edit this list.
4. With no tab open in the right split, add a widget and try Style.

## Claude in XO, Phase A (2.153.0, D-107), 2026-12-02

- State: built and committed: engine and API (596a29f), Settings section (85c3218), Data screen kind names (1980dd8). Claude is OFF. The key is in `.env`. No Anthropic API call has been made. Not deployed: the branch is a Stop and ask item for PJ (see Current state), and the wide-screens session (W5 onwards) has uncommitted work in the tree that `make up` would ship.
- Tests on a clean checkout of 92bb54d's parent code (1980dd8): API 28 passed; lint passed; e2e 19 passed, 1 flaky (e2e_look.py, `.xo-tip.on` 300 ms tooltip wait at line 1737, passed on retry), e2e_ai passed. Settings, Claude was not viewed in a browser beyond e2e_ai (xo and ribbon kits, 1280 and 390 wide).
- Plan: `/home/pj/.claude/plans/override-product-principle-mar-vectorized-nova-of-6958ff5f-6534-4ed6-9c4f-5d68775ee147.md`. Decision D-107. Phase B design is in `docs/ROADMAP.md` section 12c.
- `/api/ai/_ping` exists only when `AI_FAKE` is set (test stack).

### PJ to-do

1. When the wide-screens work is committed and you are ready to deploy the branch: `cd /home/pj/projects/xo && git status --short && make db-backup && make up && make health`. Then, signed in, open `https://xo.tifunction.com/api/ai/status` (expect `"key": true, "on": false`) and `https://xo.tifunction.com/api/ai/prices` (expect `"source": "live"`).
2. Open Settings, Claude and check the line under the heading does not say "Claude is not set up".
3. Enter the balance shown at https://console.anthropic.com/ and today's date in "Balance in dollars" and "Balance on".
4. Look at "Cost by model and effort" and pick the model and effort for Questions and for Writing (default Opus 5.5, High).
5. Turn on "Use Claude in XO" when ready. The chat buttons arrive with B1 (Tasks).
6. Veto or keep the defaults below.

### Defaults worth vetoing

- Both uses default to Opus 5.5 at High.
- Monthly limit $50.
- Balance typed by hand (no balance endpoint for a standard key).
- Prices refetched when the copy is over 7 days old, from the public pricing page, with built-in prices as the fallback.
- The Claude leaf sits before Notifications in the Settings list (a test expects Notifications last).
- D-107 and the version are renumbered because the wide-screens session took D-103 and 2.151.0 and 2.152.0.

### Phase B order

1. B1: `talk.js` and the talk API, plus Tasks.
2. B2: Good things for Christabel.
3. B3: Life story, with the minimal `life` kind.
4. B4: Inbox, Notes and Diary.
5. W: the workbook in XO from glm, with My plan replaced by the RP section, and the GLM exchange. This waits for the GLM session's reply.
6. B5: Goals and the 11 needs.
7. Money, last.

## Current state

### Ribbon kit (2026-12-02, 2.140.0 to 2.149.0)

- Plan: `/home/pj/.claude/plans/home-pj-claude-uploads-20e70e-bubbly-lecun-of-20e70ed1-d43e-4466-87d6-a51b2b8264de.md` (and its `-agents.md`). Decisions D-97 to D-101.
- Branch `ink-bridge-build`. Not merged to `main`, not deployed. Deploy is a Stop and ask item for PJ.
- Commits per step (feature commit, then its version bump):
  - B1 efc12a0, bump 2fae14e (2.140.0): Ribbon kit shell.
  - B2 6f763c9, bump 448ddd5 (2.141.0): structure in every kit and the Ribbon layout switch.
  - B3 7cedecc, bump df4cbc6 (2.142.0): Today phone.
  - B4 c2eae72, bump 53d7b37 (2.143.0): Diary and Routine phone.
  - B5 517f6f3, bump 9bb6e9a (2.144.0): Bills and Duties phone.
  - B6 c79c162, test fix 08efc5c, bump b84766f (2.145.0): Check-ins phone and stepper.
  - B7 72f942a, bump 5c37485 (2.146.0): My plan Card view.
  - B8 6414d35, fix 304d551, bumps 0f345f8 (2.147.0) and 928a6e1 (2.147.1): More grid and phone top bar.
  - B9 4d77afc, bump 2bdbadf (2.148.0): Tasks C3 in the Ribbon kit.
  - B10 38852ce, bump 88956d7 (2.149.0): side bar rail and widget headers.
  - B11 docs: this commit, no version bump.
- Full run at B11 (2.149.0, db6f354): `make test-api` 22 passed; `make test-e2e` 18 passed, 0 flaky, 1 failed (`e2e_kits.py`: it still looked for design B's Tasks rows in the Ribbon kit). Test fixed in 9e24a51; `e2e.py` plus `e2e_kits.py` then passed (phone tasks fits for xo, daisy, wa and ribbon, KITS OK). `make lint` clean.
- Defaults worth vetoing:
  1. Structure (icons, counts, leads, More grid, My plan Card view, stepper buttons) reaches xo, daisy and wa too, on by default. Ribbon layout in other kits Off restores the old screens. The phone top bar choice is separate.
  2. Jump-chip ribbons get no selected state; only filter ribbons (Bills) show a solid chip.
  3. Diary chips stay Today, Tomorrow, This week, Later.
  4. One solid lead per phone screen in the Ribbon kit; the other kits keep soft leads.
  5. The phone top bar hides only in the Ribbon kit (auto), and a floating plan card button plus More's Plan card and Capture cards replace it.
  6. The Ribbon kit does not change Text size or Spacing.
  7. Tasks C3 only in the Ribbon kit; design B stays elsewhere.
  8. Board items with no backing feature are left out: Today's Remind me switch, Check-ins Not tonight, Workbook, Life story and Outputs cards.
  9. Widget tool buttons hide until hover or focus in the Ribbon kit.
  10. The rail starts at about 1300 px (100rem), not 60rem.
  11. The rail width is fixed in the Ribbon kit and ignores the side bar width dial.
  12. The Paid filter on Expenses is this calendar month.
  13. Duties has no To do for court chip in the Ribbon layout.
  14. My plan Card view shows only below 40rem with the Ribbon layout.
  15. The Tasks C3 lead is the first Doing task, else the first Ready one.
- Not verified in a browser:
  - daisy and wa with the new structure; dark mode.
  - Board comparison by screenshot only (not asserted by a test) for Today, Diary, Expenses, Tasks and More at 360 px, and Today at 1920 px.
- Known issues:
  1. The Capture card in Today's quick actions is a little taller than the others at 1920 px.
  2. The e2e_extras "Who" options flake still occurs.
- Owner to-do:
  1. Try Appearance, Kit: Ribbon on the phone and on the desktop.
  2. Say whether to merge `ink-bridge-build` to `main` and deploy.

### Batch 1 (2026-12-01, 2.116.1 to 2.139.1)

- Plan: `/home/pj/.claude/plans/let-s-plan-every-remaining-generic-adleman-of-5d1948b1-48b8-486d-8755-b4aa7b86a01e.md` (and its `-agents.md`). Decisions D-88 to D-96.
- Worktree: batch 1 ran in `/home/pj/projects/xo-b1` on `main`, because another session switched `/home/pj/projects/xo` to branch `ink-bridge-build`.
- Commits per step (work commit, then version bump):
  - P1 a434e9e, c990d0b (2.116.1): Layouts popover quirks.
  - P2 b8fb677, c9af213 (2.117.0): Shift+C Colourful key.
  - P3 977baf5, 5323a65 (2.118.0): tooltip delay.
  - P4 f54fd7d: shortcut icon test (no bump).
  - P5 5a9e98b, 8d081c1 (2.119.0, D-89): widget icons.
  - P6 983e983, edcda88 (2.120.0): kind icons.
  - P7 4ff973b, 6653dd9 (2.121.0): icon overrides.
  - P8 512119f, b77c45e (2.122.0): Phosphor weights.
  - P9 3bc625b, d89db3b (2.123.0, D-90): swatch strips.
  - P10 2ae327e, 0894ceb (2.124.0): category and place icons.
  - P11 ad3ca55, 5a7f099 (2.125.0): desktop card list.
  - P12 30bfe2a, 6d38a02 (2.126.0, D-91): month colours.
  - P13 f15ba06, 9f503c7 (2.127.0): identity colours.
  - P14 8801f1f, 05d1d31 (2.128.0): date lines.
  - P15 96ec922, 19226b6 (2.129.0, D-92): context menus. 16eaa18 matches Save buttons exactly in the browser tests.
  - P16 c725e6c, d4101b5 (2.130.0): wordmark points.
  - X1 7b6cb1e, X2 87620bc, 82e9b50 (2.131.0, D-93): export and import.
  - N1 36afd4e, b088d36 (2.132.0, D-94): routine re-nudge.
  - G1 425453a, 3bd4f83 (2.133.0, D-95): task GTD fields.
  - G2 52d0d06, 300634a (2.134.0): Inbox and capture.
  - G3 191607e, d35b835 (2.135.0): share target.
  - G4 84459eb, f3b5cf3, 7b9daa4 (2.136.0): GTD views and widget.
  - G5 a8ded9f, b0b269d (2.137.0): check-in plan and review.
  - K1 d0d730d, bffcb04 (2.138.0): status tiles and launcher.
  - A1 439c7d3, f0bc165 (2.139.0, D-96): Appearance in place.
  - CF 250e528, ff3509c (2.139.1): icon picker Escape and Layouts `l` fixes.
- Tests: full run: see below.
  - Full run at Z (2.139.2, eef7203): `make test-api` 22 passed; `make test-e2e` 16 passed, 1 flaky, 0 failed; `make lint` clean. The first full run at 2.139.1 found two regressions, fixed in b017642 (Escape after an icon pick in Categories and places; daisy phone Tasks header overflow).
- Flaky: `tests/e2e_tasks.py` line 690 reads `inboxList()` from the local store right after waiting for the server count; the store can lag one save behind. Passed on retry. Fix: wait on `inboxList().length` instead.
- Defaults worth vetoing (the plan's 17, then those the agents took):
  1. Identity colours start on for headings, Today blocks and widget title bars.
  2. Kind icons start on; switch in Appearance, Screens, Icons.
  3. Widget, kind and block icon overrides are per device; category, place, context and area icons sync.
  4. Month colours start on, Seasons, southern hemisphere hues.
  5. Today heading shows the month colour as an underline, not as text colour.
  6. Row menus sort by use by default; long-press is 550 ms.
  7. Nav right-click opens the new menu (Change icon is one entry), not the icon picker straight away.
  8. Capture key is `i`; header capture icon `tabler/pencil-plus`.
  9. Share target uses GET `/share`, so it saves nothing on the server until the app opens.
  10. Waiting-for chase reminders fire at 09:00 local.
  11. Inbox is a function of the Tasks module (turning Tasks off hides it).
  12. Import Replace tombstones items missing from the file (recoverable from the snapshot), it does not hard-delete.
  13. The snapshot folder is mode 0777 on the host.
  14. Launcher default: Capture, Add a task, Add an appointment, Check in, Plan card.
  15. "Check in" opens morning before 12:00, evening from 17:00, weekly on the weekly day.
  16. Day line slots are 30 minutes from the morning to the evening check-in time.
  17. Tooltip delay default stays 450 ms.
  18. The palette puts Capture after the matching commands.
  19. Categories and places opens as a popover.
  20. Switching a Phosphor weight to Tabler keeps only Fill.
  21. My swatches sits in the My looks accordion.
  22. From a theme lists built-in themes only.
  23. Today blocks kpis and launch are on by default.
  24. Appearance in place covers a whitelist of dials, colour token fields and two switches.
  25. The `waiting` reminder is not gated by the Tasks module.
- Not verified in a browser: phone width, the daisy and wa kits and dark mode for every new control; dragging a task onto the day line; the `capture=1` shortcut; the Edit points button; the Android share sheet.
- Known issues added:
  - The test image tags `xo-app:test` and `xo-app:test-run` are shared, so parallel test projects can overwrite each other's image mid-run.
  - `test_nobbie_tracker_off_by_default` failed once with 401, then passed.
  - The `waiting` reminder ignores the Tasks module switch.
- Owner to-do added (also in the Owner to-do list below): items 31 to 33.

### Check-in layout (2026-12-01, 2.116.0, D-86)

- Deployed live 2026-12-01: version 2.116.0. Commits:
  - d22f5d7: layout, pager and stepper setting.
  - df29536: version 2.116.0 and D-86.
  - c8e6829: pager keeps keyboard focus when its last or first page disables a button.
  - af1cf9f: `tests/e2e_checkin.py` added and wired into `make test-e2e`.
  - a330c93: selected check-in tab readable; pager filter has a placeholder.
- Layout: check-ins sit in `.checkin-host > .checkin`, container `ci` on the host. Columns from 60rem; chip groups and the pager take two columns from 44rem.
- Stepper: setting `checkinSteps` is `auto` (below 640 px), `always` or `never`. The tab strip shows when stepping and the width is 640 px or wider. Skipped in canvas widgets (`.xo-w-body`).
- `pager({ items, perPage, render, filter, label, filterLabel })` in `static/js/ui.js` returns `{ node, redraw }`. Wording under `common.pager`.
- Saved check-in shape unchanged; `tests/e2e_checkin.py` checks it.
- Parked:
  - reuse `pager()` for the Tasks stale review and the Close the day lists;
  - at 900 px the page layout steps (body under 640 px) and leaves space on the right;
  - in the wa kit the filter shows its label above the box and as a placeholder.
- PJ to-do:
  1. Open Settings, Evening check-in, One question at a time, and pick a mode.
  2. Open the evening check-in as a pane tab and maximise the split (the double-chevron button) to see columns.

### Known issues and flakes batch (2026-11-30, 2.115.1 to 2.115.8)

- Live on xo.tifunction.com since 2026-11-30 23:53: version 2.115.8. Backup before deploy: `backups/xo-20261130_235235.dump`. Health OK direct and through nobbie-nginx; `content/text` mount present.
- Plan: `~/.claude/plans/let-s-work-on-the-proud-goblet-of-fc9fe076-6ca2-4fb4-b773-186d9c6aae2a.md` (HANDOFF next steps 1 and 2). Service worker CACHE unchanged (`xo-v88`; app files are network first).
- Commits:
  - c745d83: `deploy/xo-stack.service` and RUNBOOK "Bring XO back after a Docker restart" (issue 6; owner installs it, root).
  - 8d23312 (2.115.1, D-84): `store.save()` queues saves per item id, so the last call wins. Closes the e2e_extras "Partner" flake.
  - 2b590de: `tests/e2e.py` checks unset keys (muted span) and Ctrl+K keycaps; the old dead `.keys-table kbd` check is gone.
  - f6cee80, 6a3635a (2.115.5): wa Settings at 360. Cause: before Web Awesome loads, an un-upgraded `wa-select` printed its options in one row (453 px). Fix: `wa-select:not(:defined)` kept to one line in `static/kit-wa.css`. The e2e_kits check (`phone settings fits: wa`) does not reproduce the shots condition; the shots run showed it fixed.
  - a096ef3 (2.115.4, D-85): side bar toggle is an `iconButton`, the shortcut list's Settings link a `plainLink`. D-48 is complete; tab strips, the sheet Cancel and the icon field button stay raw.
  - 55fee23 (2.115.2): the canvas screen awaits the old canvas's `destroy()` before mounting (issue 3).
  - e1e25c0 (2.115.3): the font catalogue re-renders only waiting Appearance roots, no `xo:look` (issue 4 and the "Night" flake).
  - 822f913, be3ae98 (2.115.6): the first, never-saved canvas is laid out again from `board.clientWidth` on its first draw (issue 2). The test runs at 1600 wide (root font 13 px makes 1400 give the same tracks either way).
  - f94e983 (2.115.7): icon picker goes right, else left, else below or above with a height cap (issue 5).
  - f19113a (2.115.8): clock lines editor and date calculator at 390 (issues 8 and 9).
- Tests: full run at 27f1b66 on `xo-test-a`: `make test-api` 18 passed; `make test-e2e` passed in full; `make lint` clean; `make shots` OK, every 360 shot is 360 wide.
- Checked by eye in screenshots: wa Settings 360, Appearance 360 (wa), canvas 1280 and 360 (xo); B5's clock popover and date calculator at 390.
- Not checked in a browser: the icon picker on a real phone; the wrapped clock colour choice (the B5 screenshot did not reach it); daisy and wa for B3 to B5; the systemd unit.
- Defaults worth vetoing:
  1. An old clock that cuts off its facts is left to the Fit tool (no automatic growth).
  2. Saves are ordered per item across the whole app, not only Settings.
  3. Tab strips, the sheet Cancel and the icon field button stay raw controls.
  4. The first canvas lays out at mount from the screen width, then again from the board width on first draw.
  5. Icon picker order: right, left, below, above.
  6. The clock colour choice wraps as a grid with one-rule gaps (daisy: a small gap), not nth-child borders.
  7. The unit file uses `BindsTo=docker.service` and `WantedBy=docker.service` so it re-runs on a daemon restart (NOBBIE's runs at boot only).
  8. Test-only steps (A2, A3) got no version bump.

### Helm follow-ups and My layouts (2026-11-30)

- Live on xo.tifunction.com since 2026-11-30 22:25: version 2.115.0, service worker CACHE `xo-v88`. Backup before deploy: `backups/xo-20261130_222447.dump`.
- Commits:
  - 8c2ab67 (2.113.0, `xo-v86`): keys `[` and `]` for the previous and next canvas; the kits test checks the helm and its chooser in xo, daisy and wa.
  - 9ff15db (2.114.0, `xo-v87`): chooser cards reorder by drag (desktop) and Alt+Left and Alt+Right; a card menu (Rename, Move left, Move right, Delete with a confirm); plans coloured by module; tab colours underline the cards. `menu()` in `ui.js` focuses its first row with `preventScroll`, as a scroll closed the menu inside a scrolling popover.
  - 357c4b1 (2.115.0, `xo-v88`, D-83): My layouts. A Layouts button on the canvas bar (key `l`) replaces the Starter layout menu. Save this layout stores the whole canvas (name, icon, look, widgets, options, phone order) as kind `layout` (`layout:<uid>`, payload `{ name, saved, canvas }`). Each saved layout has Load here (undoable), New canvas, Rename, Update with this canvas, Copy layout code and Delete. Starters: Default and Bridge (Load here is desktop only). Add from a layout code box. `cleanLayout()` in `canvas.js` cleans every load.
- Tests: full `make test-e2e` passed on all kits (E2E OK x3, LOOK, RAIL, canvas, tracker, helm ok xo/daisy/wa, KITS, tasks, extras, data x3); `make test-api` 18 passed; `make lint` clean; `make shots` OK.
- Checked by eye in screenshots: the chooser with module-coloured plans at 1280 and 360 px (xo kit, light); the Layouts popover at 1280 px light and dark and 360 px light (one-off screenshots on the test stack).
- Not checked in a browser: the card menu and drag by hand; the chooser and Layouts popover in daisy and wa; a load on a real phone; keys `[`, `]` and `l` by hand.
- Known quirks:
  1. The Layouts popover is a form popover: it closes on X or Escape, not on an outside press, so `l` does not toggle it closed.
  2. The test waits 500 ms before pressing `l` after a confirm (one unexplained failure, then it passes).
  3. The `canvas.starter` wording key is now unused.
  4. The Add from a layout code box has only a screen-reader label.
- Parked: the other three Canvas switcher sketches (deck plans, signal pennants, card fan).

### Appearance and canvas batch (2026-11-30, 2.101.1 to 2.112.0)

- Plan: `/home/pj/.claude/plans/wordmark-add-14-more-expressive-feigenbaum-of-2d891e82-e74d-4dd0-b510-79ea4cdf4e75.md` (13 items, two lanes L and C).
- Was live from 2026-11-30 21:10 (superseded by 2.115.0 above): version 2.112.0, service worker CACHE `xo-v85`. Backup before deploy: `backups/xo-20261130_210828.dump`. Health green directly and through the tunnel; `xo-app` mounts `/home/pj/projects/xo/content/text`.
- Before the deploy, `xo-app` and `xo-db` had been stopped since 20:44 (both exit 0, 2 s apart, `unless-stopped`), so the site returned 502. No test job touched them; cause unknown (same pattern as Known issue 6).
- Decisions D-79 (per-widget look in `opts.look`), D-80 (date calculator times are UTC wall-clock), D-81 (tooltips above the pointer), D-82 (named looks and wordmark shapes on the server; CLAUDE.md rule 4 narrowed). The next one is D-83.
- Commits per step (each followed by an orchestrator `Bump to ...` commit):
  - L1 80bb524, 22292bc: Appearance keeps scroll and focus (`data-keep-scroll`, `data-fk` on every rangeDial part and sortList grip).
  - L2 db484eb: side bar rows drag any distance.
  - L3a 60c710c: SVG.js 3.2.8 and svg.draw.js 3.0.3 in `static/vendor/svgjs/`, `static/js/svgdraw.js` (`loadSvgDraw()`); `.gitignore` re-includes the folder.
  - L3 c5f0b08: wordmark shape drawn in an editor (`mark.draw`, `MARK_TEMPLATES`, `markSvg`, `cleanMarkDraw` on `XOLook`). Old preset shapes reset to none.
  - L3c 861c6d5: saved wordmark shapes, kind `mark_shape`; Start from wraps.
  - L3b 70c4379: Appearance slider ranges x4 (opacity, colour and font weight kept).
  - L4 8cc6958, 10ec563: Widget and tab colours grouped, sorted and laid out; phone layout fix.
  - L5 bd21a48: popover blur, dialog opacity and blur, toast padding, shadow and glow.
  - L6 9c9e1d3: tooltips above the pointer, `prefs.tipGap`.
  - L7 721eac8: keycaps (`keyCaps()` in `ui.js`).
  - L8 cf45acb, c88a6a4: My looks on the server (kind `look`, `XOLook.snapshot()`, `applySaved()`), phone layout fix.
  - C1 b8bfc64: widget Options icon; More always lists Refresh, Reset size, Options and the widget's own tools.
  - C2 17ebdc5: Canvas settings: icon/name/both, colours, canvas background and pattern.
  - C3 58bd16d: per-widget look (`cleanWidgetLook`, `lookEditor`, `paintLook`).
  - C4 d21b8ae: clock colours from a theme family or by hand.
  - C5 d81fea0, 2ae431a: date calculator precision, year to microsecond (`GRAINS`, `parseAt`, `convertAt`, `diffAt`, `addAt` in `datecalc.js`).
  - Docs 68b8045 (README, ROADMAP, CLAUDE.md file map).
- Defaults worth vetoing (this batch):
  1. Old device-only themes and old preset wordmark shapes are dropped, not migrated (as planned).
  2. The All text Weight stepper stays -200 to 200 (treated as font weight, not quadrupled).
  3. Popover blur and the dialog opacity and blur dials are Advanced; toast Shadow, Shadow size and Shadow colour are Advanced.
  4. An unset colour field (Canvas settings, clock colours, per-widget background) shows `#808080` in its box.
  5. Saved shape thumbnails without their own colours draw grey fill and near-black stroke.
  6. svg.draw 3.0.3 draws rectangles and ellipses click-click, so the editor starts on pointer down and stops on pointer up.
  7. Imported looks are saved as pasted and cleaned when applied.
  8. Look downloads are still named `*.xo-theme.json`.
  9. More repeats Refresh, Reset size and Options even when they show in the title bar.

### The helm (2026-11-30)

- Batch: the helm, a new Canvas switcher in place of the tab row. Plan: `/home/pj/.claude/plans/canvas-tab-group-main-iterative-pebble-of-f63380db-6096-4558-b7ed-7ca4a99c4db1.md`.
- Live on xo.tifunction.com since 2026-11-30 17:37, after the backup `backups/xo-20261130_173656.dump`.
- Versions: 2.100.0 (the helm, CACHE `xo-v82`); 2.101.0 (Appearance, Layout, Canvas widgets: Canvas switcher, Helm or Tabs, look key `cvNav`, CACHE `xo-v83`).
- b7dabf5 keeps the chooser cards inside the popover at desktop width (CACHE `xo-v84`, no version bump, as 2.101.0 was not yet deployed when it was made). It is in the live build: the live service worker serves `xo-v84`.
- Commits: 480ede1 helm component (`static/js/helm.js`: `helm()`, `planSvg()`); 6fa4a80 Canvas switcher choice; df3868b docs (D-78, CLAUDE.md file map, README); b7dabf5 chooser card fix.
- Decision D-78: the Canvas switcher is the helm, with the tab row kept as a choice.
- Tests: full `make test-e2e` passed on all three kits before the one-line CSS fix (E2E OK x3, LOOK, RAIL, canvas, tracker, KITS, tasks, extras, data x3). After the fix, `e2e.py`, `e2e_canvas.py` and `e2e_kits.py` passed again. `make lint` clean.
- Checked in screenshots (`make shots`): closed helm at 1280 and 360 px (xo kit); chooser at 1280 and 360 px (xo kit, light); dark Ink canvas at 360 and 1920 px.
- Not checked in a browser: the chooser in the daisy and wa kits; the chooser in dark; Tabs mode by eye (by test only); the slide animation; touch-size dots on a real phone.
- Parked: the other three sketches (deck plans, signal pennants, card fan) as more Canvas switcher choices.
- PJ to-do: Owner to-do items 21 to 23.

- Before the helm batch, live was 2.95.0, service worker CACHE `xo-v78`, deployed 2026-11-30 with `make up` after the backup `backups/xo-20261130_034230.dump`. Health was green directly and through the tunnel.
- `main` is pushed to 75f0fe6. After it, not pushed or deployed: 377ee0a (2.95.1, the wording load retries once), 37c8c85 (2.95.2, clock facts in a full-width two-column row, default height 10), 0e21c63 (tests use the staged wording), bdb2d2a (lint clean), a96fc54 (2.95.3, CACHE `xo-v81`, tracker saves queued per item).
- Decisions are logged to D-82. The next one is D-83.
- 7699b62 (2.96.0, D-76): chips have one soft look in every kit, and check-in chips take their group's hue.
- 2026-11-30, `main` merged with `origin/design-handoff-5k` (9672e8e, docs only). Local `main` is 22 or more commits ahead of `origin/main`, not pushed. New since 2.96.0: 2.97.0 clock hands animate (d9dc835), 2.98.0 shortcuts for the side split tabs, theme and canvas layout (792b48a), 2.99.0 chip styles and Colourful chips (bb6ad5d, D-77), 2.99.1 shorter wording, Bills renamed to Expenses, tests read wording from the app. A `make up` now ships all of it.
- `origin/bridge-and-large-screens` is superseded by the Canvas screen (its day line and Web Awesome fixes are already on `main`); do not merge it. `origin/design-port` and `origin/ui-text-cleanup` are fully merged and can be deleted.
- Built since the design port (see `docs/ROADMAP.md` for the full list):
  - the design handoff items 1 to 5 (D-39 to D-53);
  - polish batch 3 (2.55.0 to 2.66.3, D-54 to D-61);
  - batch 4, Tasks and palette (2.66.4 to 2.71.2, D-62 to D-66);
  - batch 3 phase 2, side split, messages, labels, folders and projects (2.72.0 to 2.77.0, D-67 to D-70);
  - batch 5, Appearance, widgets, Shortcuts, clock and messages (up to 2.95.0, D-71 to D-75).
- The owner's wording edits (Bills renamed Expenses, shorter Today, More and canvas text) are committed in 2.99.1.

## Tests

- Last full run (2026-11-30, 2.112.0, at 3dcbf95): `make test-api` 17 passed; `make test-e2e` passed in full (E2E OK x3, LOOK, RAIL, canvas, tracker, KITS, tasks, extras, data x3); `make lint` clean. `make shots` ran with no console errors.
- Two orchestrator lanes share one working tree: one lane's uncommitted edits can break the other's run. Run a lane's test from `git worktree add` (HEAD plus its own files), as C4 and C5 did. Lanes used `-p xo-test-l` and `-p xo-test-c`; all three projects share the image tags `xo-app:test` and `xo-app:test-run` and `.scratch/test-text`.
- The test app reads `.scratch/test-text` (git's index), so unstaged wording edits never fail a test. Tests must not hard-code wording: `tests/wording.py` gives `W('key')` from `/api/text`. The canvas, look, modules and phone tests use it; the other test files still have literal wording that an edit can break.
- Sequencing: `e2e_look`, `e2e_kits`, `e2e_canvas` and `e2e_rail` need the account that `e2e.py` has just created, so no reset before them. `e2e_extras` needs `reset_db` first. JS modules are served at `/js/...`, not `/static/js/...`.
- Known flakes (each passed on rerun, cause not found):
  1. Fixed in a96fc54: the tracker checklist flake was two saves to one item racing in `updateItem` (`static/js/tracker/model.js`); saves now queue per item. The tracker file passed 12 of 12 runs; the old failure was never caught live.
  2. Reopened 2026-12-02 (D-102; the 8d23312 fix in D-84 does not cover it): `tests/e2e_extras.py` custom field select "Partner" (saves to one item raced; D-84). Came back once on 2026-12-01 (the "Who" field saved with no options), passed on rerun: the D-84 queue does not fully cover it. Seen again 2026-12-01 in the first `tests/run_e2e.sh` run (reported FLAKY, passed on retry). What is known: `wait_for_function` sees the store hold `Me,Partner`, then the next read shows `[]`, so a later save or reload writes stale definitions. Not yet found: which call does it (`fieldsEditor()` in `static/js/views/settings.js`, `store.load()` in `app.js`).
  6. Fixed in 250e528: the canvas icon picker Escape flake (Escape closed the form behind the picker) and the Layouts `l` flake (a stale popover close event).
  5. Since 2026-12-01, `make test-e2e` runs every file through `tests/run_e2e.sh`, retries a failure once and lists FLAKY files in its summary. Record each FLAKY line here.
  3. Fixed in e1e25c0: `tests/e2e_look.py` "Night" (the font list's global redraw wiped the form).
  4. `make shots` once showed "missing text" for every key. Since 377ee0a, `loadText()` retries once after 500 ms.

## Known issues

1. Clock facts (37c8c85): a clock placed before 2.95.2 keeps its old height and can cut them off. Owner to-do: press Fit on it.
2. Docker restarts left `xo-app` and `xo-db` stopped (2026-11-29 18:39 and 21:38, 2026-11-30 20:44). Cause found for 20:44 (owner's log, 2026-12-01): dockerd 29.6.0 died with a Go `fatal error: concurrent map iteration and map write` inside its built-in BuildKit (`solver.(*subBuilder).EachValue` from `llbsolver.loadProxyNetwork`), during several image builds at once; systemd restarted it (restart counter 5), and with `live-restore` off every container was stopped. Not memory: the OOM kills in the kernel log are from 2026-11-28. Fixes: install `deploy/xo-stack.service`, turn on `live-restore`, and avoid parallel image builds (see owner to-do). Done 2026-12-01 (D-87): builds run in their own BuildKit container `xo-builder` and take turns through a Makefile lock; see RUNBOOK "Builds".

## Not verified by eye in a browser

Checked only by Playwright asserts and screenshots:

- Appearance and canvas batch: drawing a wordmark by hand (tests drive the mouse), the daisy and wa kits for every new control (only L7 ran wa), dark mode for the new controls, a real phone, popover and dialog blur over real content, the per-widget look against each Appearance frame and title bar setting, the micro add mode of the date calculator, colours on copies of a widget (`bills:2`).

- Batch 5: the Pickr popup; the slider at 360 px and in dark mode; the wordmark shapes; the Appearance tree in the side pane; the message position grid and Show sample messages; the Shortcuts editor; the strftime builder and its Help; the date calculator at 360 px; derived colour tokens when an override carries alpha.
- Phase 2: the side split strip minimised and maximised; the Messages widget with its mute and snooze popovers; toast placement; the notes folder tree and dragging a note onto a folder; the tracker project tree; Notes at 360 px.
- Batch 4: the palette popover; the full-width board and table; the priority dots on Today's three and Coming up; the Web Awesome unpressed priority chip.
- Dark mode across all of the above.

## Next steps

Batch order and status: see `/home/pj/.claude/plans/let-s-plan-every-remaining-generic-adleman-of-5d1948b1-48b8-486d-8755-b4aa7b86a01e.md` (Status of every item, Batch order). Decision D-88 records the triage.

1. **Batch 1** (built, 2.116.1 to 2.139.1; see Current state). Deploy at the end of the batch.
2. **Next week, PJ picks from:** nightly backup; offline edits; the "Partner" flake; canvas undo after reload; manual board card order; tracker items and views in the tree; subtasks as full tasks; Maximal mode.
3. **Then, one plan session each, in order:** 1 Workbook (with widget); 7 People and life admin; 3 Life story (with widget); 2 Outputs (with widget; sources include Notes, Tasks summary, People list; no conditions source); 4 Register (with widget; report conversion agent-proposed, PJ approves; DB backup first); 6 Health and mood (check-in steps, risk log, Chart.js); 9 Goals and reviews; 10 Money; 11 Google Calendar (stub-tested, off); 12a; 12b.

## Next week

Not picked for batch 1 (token budget); PJ picks from these next week.

- Nightly backup (R2): pj's crontab at 02:30, prune over 30 days.
- Offline edits (S2): IndexedDB copy, queued saves, header chip.
- The "Partner" custom field flake (see Tests, Known flakes 2).
- Canvas: undo that survives a reload.
- Tasks: manual card order on the board; subtasks as full tasks.
- Tracker items and saved views as tree children.
- Maximal mode (8-column phone grid).
- Life story and Outputs canvas widgets (built with their sections).

## Parked

Do not prompt again unless PJ raises them.

- Change history (R1) and Alembic (S4); password change (S1); Google Drive copy of backups (R2b; when unparked: rclone, Drive keeps every dump).
- Section 8 Legal and sessions.
- Canvas: three more Canvas switcher sketches (deck plans, signal pennants, card fan).
- Tasks: dragging a card between board columns on a phone; task Categories through the label picker; a side tab cap.
- Messages: synced message history.
- Appearance: help icons; filter zoom and raw JSON view; Discover start page; canvas styling on the Tabs switcher; saving the date calculator's inputs.
- Out of scope by the owner's decision: local-first sync and webhooks. OS-wide hotkeys (D-29): a PWA cannot register them.
- Dropped: Effort as a slider.

## Owner to-do

1. Appearance, desktop and phone: the Sections tree, a colour with Pickr (alpha), a slider, the Wordmark, Messages positions with Show sample messages, and body text against Notepad at 5K.
2. Canvas: add the Date calculator; edit Shortcuts; edit the clock's lines; say whether the Clock card needs more height; change a look setting with two canvases open and say whether the screen jumps to another canvas.
3. Side split on a desktop: press the backtick key, then a; open Settings from the strip.
4. Messages: save a setting twice and watch the toast count go to x2; open Messages from the bell; try Snooze and "Mute messages like this" in the Messages widget.
5. In a task, type a new Project name and answer "Add to the list?". In the Tracker, add a label and use the project tree.
6. In Notes, set a note's Folder to Court/Questions, check the tree and rename the folder.
7. In Tasks, press 4 for the Projects view; on a phone compare Tasks with design B; on a desktop check Board and Table fill the width; press Ctrl+K, move with the arrow keys, press Esc.
8. Turn on the dark scheme and check the new screens and the priority colours (Appearance, Colours, Priority).
9. On the phone and desktop, tap Dictate once and allow the microphone (the tests use a fake speech engine).
10. Rename or replace the seed categories and places (Tasks, Categories and places), and decide whether to keep the evening Close the day step (Settings, Tasks).
11. To see NOBBIE's tracker in XO: create a NOBBIE reader account (`docker compose exec app python -m app.auth.cli create xo.reader@goldstartransport.com.au --role executive` in the NOBBIE folder, then set its password at first sign-in), add `NOBBIE_URL=https://nobbie.lan.tifunction.com/nobbie`, `NOBBIE_USER` and `NOBBIE_PASSWORD` to XO's `.env`, then `make up`.
12. Run `make db-backup` before every update. Nothing runs it on a schedule yet.
13. `content/workbook.json` comes from glm branch `prose-revision-2026-11-20` (fe9f0dc6). After the next glm change: `python scripts/build_workbook.py --version "WORKBOOK / glm <sha> / <date>" <docx>`, then `make db-backup` and `docker compose up -d --build app`. Decide whether `plan.yaml`, `checkin.yaml` and `defaults.yaml` should follow the glm changes to `src/rp/03` to `06`.
14. To undo the made-up data: `make seed-demo-remove`.
15. Before production: reinstate CLAUDE.md rule 5 (no personal names or details) and remove every personal detail added while it was paused (D-8).
16. Veto any default worth vetoing from earlier batches (`git show 75f0fe6:HANDOFF.md`); each is a small change.
17. Chips (2.96.0, after deploy): open the morning check-in on the phone and desktop; check the green, yellow and amber groups, and that chosen chips read clearly.
18. Canvas on desktop and phone: press the canvas name, then check the chooser and the arrows.
19. If you prefer the old tab row on a device: Appearance, Layout, Canvas widgets, Canvas switcher: Tabs.
20. Helm follow-ups and My layouts (2.113.0 to 2.115.0, live):
    1. On desktop, drag a chooser card to reorder, use a card's menu, and press `[` and `]`.
    2. Save a layout on one device, then load it on the phone (Layouts, Load here or New canvas).
21. Reload XO twice on each device so the service worker `xo-v88` takes over.
22. Old My themes and the old wordmark shape are gone (no migration). Draw a new wordmark: Appearance, Wordmark, Start from, then Save this shape. Save a look: Appearance, My looks, name it, pick the device, Save this look.
23. On the phone and desktop, try: dragging a side bar row several places; a dial in Appearance (the page should not jump); hovering a button (tooltip above the pointer); Settings, Keyboard shortcuts (keycaps).
24. Canvas: press the canvas name, then Canvas settings; a widget's Options, Look of this widget; the clock's title button, Clock colours; the Date calculator's Precision.
25. Veto any default in "Defaults worth vetoing (this batch)" above.
26. Install the XO stack unit (needs root): `sudo cp /home/pj/projects/xo/deploy/xo-stack.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable xo-stack.service`
27. Optional, keeps containers through a Docker restart: add `"live-restore": true` to `/etc/docker/daemon.json`, then `sudo systemctl reload docker`.
28. Done 2026-12-01: the restart was a BuildKit crash inside dockerd during parallel builds (Known issues 2). Optional: build on a separate BuildKit container so a crash cannot take dockerd down: `docker buildx create --name xo-builder --driver docker-container --use`.
29. On a clock placed before 2.95.2 that cuts off its facts: open its title bar tools and press Fit (or select it and press F).
30. Known issues batch (2.115.8): on the phone, open New canvas and its Icon picker; open the clock's Time and date lines and Clock colours; set the Date calculator to microseconds. Veto any default in "Known issues and flakes batch".
31. Batch 1: refresh the PWA on Android (open XO twice, or remove and add it again) so the share target and the Capture shortcut appear in the share sheet.
32. Install `deploy/xo-stack.service` if you have not (item 26).
33. Try batch 1: press `i` for the Inbox and Process an entry; right-click a task, a Diary entry and a nav link; read Today's status tiles and set their limits in Settings; Settings, My data, Download everything; Import from a file with Merge on a copy first.

## What worked

- Throwaway test stack (`xo-test`): API and browser tests cannot touch `xo-db`.
- Serving both kits locally means no request leaves the origin, so XO works offline.
- A server block in NOBBIE's nginx plus a tunnel route gave XO its own origin.
- Two parallel orchestrator lanes with disjoint files and their own test projects; reading each step's screenshots caught four phone-layout faults the asserts missed.

The `-agents.md` plan companion (section 0) prepended to every agent kept their commits and test runs consistent.

## What did not work

- Folders at mode 0700 on the build host gave 401s from `StaticFiles`; the Dockerfile now sets `chmod -R a+rX`.
- Loading Web Awesome's `webawesome.css` restyled every plain button; only the default theme file is loaded.
- A new Cloudflare hostname was negatively cached by the server's resolver; test with `curl --resolve`.
- `make up` once started `xo-app` with its wording mounted from a deleted worktree (`xo-deploy`), so `/api/text` returned `{}` and sign-in showed raw keys. Recreating the container from `/home/pj/projects/xo` fixed it. Check `docker inspect xo-app --format '{{range .Mounts}}{{.Source}} {{end}}'` after a deploy.

- Running one lane's tests in the shared working tree while the other lane had half-done edits: `e2e.py` failed before reaching the lane's code. Test from a worktree instead.
- `@container main` rules at phone width: `.main` declares `container: main` only inside a media query, so use `@media` there.

More in `.claude/COMMON_MISTAKES.md`.
