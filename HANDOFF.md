# XO handoff

The handoff as it stood before this tidy, with the full detail of every batch and its defaults worth vetoing, is `git show 75f0fe6:HANDOFF.md`. Decisions are in `docs/decisions.md` and each version is in `docs/version-history.md`.

## Current state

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
  2. Fixed in 8d23312: `tests/e2e_extras.py` custom field select "Partner" (saves to one item raced; D-84). Came back once on 2026-12-01 (the "Who" field saved with no options), passed on rerun: the D-84 queue does not fully cover it. Seen again 2026-12-01 in the first `tests/run_e2e.sh` run (reported FLAKY, passed on retry). What is known: `wait_for_function` sees the store hold `Me,Partner`, then the next read shows `[]`, so a later save or reload writes stale definitions. Not yet found: which call does it (`fieldsEditor()` in `static/js/views/settings.js`, `store.load()` in `app.js`).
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

1. Build from `docs/ROADMAP.md` in this order (D-12, D-17, D-18). Each section gets its own plan session first.
   1. R Records: change history, nightly backup, export everything.
   2. Section 1 Workbook sittings.
   3. Section 2 Outputs.
   4. Section 3 Life story.
   5. Section 4 Reporting register.
   6. Section 5 GTD core.
   7. Sections 6 to 12 in the D-18 order: Health and mood (6), People and life admin (7), Legal and sessions (8), Goals and reviews (9), Money (10), Google Calendar (11), AI (12: 12a assisted writing under D-15, 12b the agent under D-23).

## Parked

- Canvas: undo that survives a reload; NOBBIE single-key canvas shortcuts (W Widgets, F Fit, R Reset); Appearance Iconography overrides and icons in the rest of XO; widget icons in the Widgets popover and title bars; glass effect on popovers.
- Tasks: manual card order on the board; subtasks as full tasks; owner-chosen icons for categories and places; dragging a card between board columns on a phone; the card style for the desktop list. Out of scope by the owner's decision: local-first sync and webhooks. OS-wide hotkeys (D-29): a PWA cannot register them.
- Phase 2: synced message history; a key for Colourful mode; tracker items and saved views as tree children; task Categories through the label picker.
- Appearance and canvas batch: dragging single points of a drawn wordmark shape (needs svg.select.js and svg.resize.js); updating Appearance in place without a full rebuild; canvas styling on the Tabs switcher.
- Batch 5: per-icon line weight for Phosphor icons; saving the date calculator's inputs; converting labelled step scales (Effort) to the slider; the strftime builder for other date displays; a test that a changed shortcut icon survives reload.

## Owner to-do

1. Reload XO twice on each device so the service worker `xo-v78` takes over.
2. Commit or drop your wording edits in `content/text/app.yaml` and `content/text/forms.yaml`.
3. Appearance, desktop and phone: the Sections tree, a colour with Pickr (alpha), a slider, the Wordmark, Messages positions with Show sample messages, and body text against Notepad at 5K.
4. Canvas: add the Date calculator; edit Shortcuts; edit the clock's lines; say whether the Clock card needs more height; change a look setting with two canvases open and say whether the screen jumps to another canvas.
5. Side split on a desktop: press the backtick key, then a; open Settings from the strip.
6. Messages: save a setting twice and watch the toast count go to x2; open Messages from the bell; try Snooze and "Mute messages like this" in the Messages widget.
7. In a task, type a new Project name and answer "Add to the list?". In the Tracker, add a label and use the project tree.
8. In Notes, set a note's Folder to Court/Questions, check the tree and rename the folder.
9. In Tasks, press 4 for the Projects view; on a phone compare Tasks with design B; on a desktop check Board and Table fill the width; press Ctrl+K, move with the arrow keys, press Esc.
10. Turn on the dark scheme and check the new screens and the priority colours (Appearance, Colours, Priority).
11. On the phone and desktop, tap Dictate once and allow the microphone (the tests use a fake speech engine).
12. Rename or replace the seed categories and places (Tasks, Categories and places), and decide whether to keep the evening Close the day step (Settings, Tasks).
13. Find why the Docker restarts left XO stopped: `docker inspect -f '{{.State.FinishedAt}} {{.HostConfig.RestartPolicy.Name}}' xo-app xo-db` and `journalctl -u docker --since '2026-11-29 18:30' --until '2026-11-29 21:45'`.
14. To see NOBBIE's tracker in XO: create a NOBBIE reader account (`docker compose exec app python -m app.auth.cli create xo.reader@goldstartransport.com.au --role executive` in the NOBBIE folder, then set its password at first sign-in), add `NOBBIE_URL=https://nobbie.lan.tifunction.com/nobbie`, `NOBBIE_USER` and `NOBBIE_PASSWORD` to XO's `.env`, then `make up`.
15. Run `make db-backup` before every update. Nothing runs it on a schedule yet.
16. `content/workbook.json` comes from glm branch `prose-revision-2026-11-20` (fe9f0dc6). After the next glm change: `python scripts/build_workbook.py --version "WORKBOOK / glm <sha> / <date>" <docx>`, then `make db-backup` and `docker compose up -d --build app`. Decide whether `plan.yaml`, `checkin.yaml` and `defaults.yaml` should follow the glm changes to `src/rp/03` to `06`.
17. To undo the made-up data: `make seed-demo-remove`.
18. Before production: reinstate CLAUDE.md rule 5 (no personal names or details) and remove every personal detail added while it was paused (D-8).
19. Veto any default worth vetoing from earlier batches (`git show 75f0fe6:HANDOFF.md`); each is a small change.
20. Chips (2.96.0, after deploy): open the morning check-in on the phone and desktop; check the green, yellow and amber groups, and that chosen chips read clearly.
21. Canvas on desktop and phone: press the canvas name, then check the chooser and the arrows.
22. If you prefer the old tab row on a device: Appearance, Layout, Canvas widgets, Canvas switcher: Tabs.
23. Helm follow-ups and My layouts (2.113.0 to 2.115.0, live):
    1. On desktop, drag a chooser card to reorder, use a card's menu, and press `[` and `]`.
    2. Save a layout on one device, then load it on the phone (Layouts, Load here or New canvas).
    3. Say whether the Layouts popover should close on an outside press, and whether the Add from a layout code box needs a visible label.
24. Reload XO twice on each device so the service worker `xo-v88` takes over.
25. Old My themes and the old wordmark shape are gone (no migration). Draw a new wordmark: Appearance, Wordmark, Start from, then Save this shape. Save a look: Appearance, My looks, name it, pick the device, Save this look.
26. On the phone and desktop, try: dragging a side bar row several places; a dial in Appearance (the page should not jump); hovering a button (tooltip above the pointer); Settings, Keyboard shortcuts (keycaps).
27. Canvas: press the canvas name, then Canvas settings; a widget's Options, Look of this widget; the clock's title button, Clock colours; the Date calculator's Precision.
28. Veto any default in "Defaults worth vetoing (this batch)" above.
29. Find what stopped `xo-app` and `xo-db` at 20:44 on 2026-11-30: `journalctl --since '2026-11-30 20:40' --until '2026-11-30 20:50' --no-pager | grep -i docker`.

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
30. Install the XO stack unit (needs root): `sudo cp /home/pj/projects/xo/deploy/xo-stack.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable xo-stack.service`
31. Optional, keeps containers through a Docker restart: add `"live-restore": true` to `/etc/docker/daemon.json`, then `sudo systemctl reload docker`.
32. Done 2026-12-01: the restart was a BuildKit crash inside dockerd during parallel builds (Known issues 2). Optional: build on a separate BuildKit container so a crash cannot take dockerd down: `docker buildx create --name xo-builder --driver docker-container --use`.
33. On a clock placed before 2.95.2 that cuts off its facts: open its title bar tools and press Fit (or select it and press F).
34. Known issues batch (2.115.8): on the phone, open New canvas and its Icon picker; open the clock's Time and date lines and Clock colours; set the Date calculator to microseconds. Veto any default in "Known issues and flakes batch".
