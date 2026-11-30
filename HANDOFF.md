# XO handoff

The handoff as it stood before this tidy, with the full detail of every batch and its defaults worth vetoing, is `git show 75f0fe6:HANDOFF.md`. Decisions are in `docs/decisions.md` and each version is in `docs/version-history.md`.

## Current state

### The helm (2026-11-30)

- Batch: the helm, a new Canvas switcher in place of the tab row. Plan: `/home/pj/.claude/plans/canvas-tab-group-main-iterative-pebble-of-f63380db-6096-4558-b7ed-7ca4a99c4db1.md`.
- Live on xo.tifunction.com since 2026-11-30 17:37, after the backup `backups/xo-20261130_173656.dump`.
- Versions: 2.100.0 (the helm, CACHE `xo-v82`); 2.101.0 (Appearance, Layout, Canvas widgets: Canvas switcher, Helm or Tabs, look key `cvNav`, CACHE `xo-v83`).
- b7dabf5 keeps the chooser cards inside the popover at desktop width (CACHE `xo-v84`, no version bump, as 2.101.0 was not yet deployed when it was made). Whether b7dabf5 is in the live build is not recorded here; check the served CACHE name.
- Commits: 480ede1 helm component (`static/js/helm.js`: `helm()`, `planSvg()`); 6fa4a80 Canvas switcher choice; df3868b docs (D-78, CLAUDE.md file map, README); b7dabf5 chooser card fix.
- Decision D-78: the Canvas switcher is the helm, with the tab row kept as a choice.
- Tests: full `make test-e2e` passed on all three kits before the one-line CSS fix (E2E OK x3, LOOK, RAIL, canvas, tracker, KITS, tasks, extras, data x3). After the fix, `e2e.py`, `e2e_canvas.py` and `e2e_kits.py` passed again. `make lint` clean.
- Checked in screenshots (`make shots`): closed helm at 1280 and 360 px (xo kit); chooser at 1280 and 360 px (xo kit, light); dark Ink canvas at 360 and 1920 px.
- Not checked in a browser: the chooser in the daisy and wa kits; the chooser in dark; Tabs mode by eye (by test only); the slide animation; touch-size dots on a real phone.
- Parked: keys for previous and next canvas (`[` and `]` in the canvas scope); drag chooser cards to reorder canvases; Rename and Delete from a chooser card; plans tinted by module colour, and tab colours on the cards; the helm in `tests/e2e_kits.py`; the other three sketches (deck plans, signal pennants, card fan) as more Canvas switcher choices.
- PJ to-do: Owner to-do items 21 to 23.

- Before the helm batch, live was 2.95.0, service worker CACHE `xo-v78`, deployed 2026-11-30 with `make up` after the backup `backups/xo-20261130_034230.dump`. Health was green directly and through the tunnel.
- `main` is pushed to 75f0fe6. After it, not pushed or deployed: 377ee0a (2.95.1, the wording load retries once), 37c8c85 (2.95.2, clock facts in a full-width two-column row, default height 10), 0e21c63 (tests use the staged wording), bdb2d2a (lint clean), a96fc54 (2.95.3, CACHE `xo-v81`, tracker saves queued per item).
- Decisions are logged to D-78. The next one is D-79.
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

- Last full run (2026-11-30, 2.99.1): `make test-api` 16 passed; `make lint` clean; `make test-e2e` passed in full (exit 0).
- The test app reads `.scratch/test-text` (git's index), so unstaged wording edits never fail a test. Tests must not hard-code wording: `tests/wording.py` gives `W('key')` from `/api/text`. The canvas, look, modules and phone tests use it; the other test files still have literal wording that an edit can break.
- Sequencing: `e2e_look`, `e2e_kits`, `e2e_canvas` and `e2e_rail` need the account that `e2e.py` has just created, so no reset before them. `e2e_extras` needs `reset_db` first. JS modules are served at `/js/...`, not `/static/js/...`.
- Known flakes (each passed on rerun, cause not found):
  1. Fixed in a96fc54: the tracker checklist flake was two saves to one item racing in `updateItem` (`static/js/tracker/model.js`); saves now queue per item. The tracker file passed 12 of 12 runs; the old failure was never caught live.
  2. `tests/e2e_extras.py` line 207: custom field select "Partner".
  3. `tests/e2e_look.py` line 116: the banner should read "Night".
  4. `make shots` once showed "missing text" for every key. Since 377ee0a, `loadText()` retries once after 500 ms.

## Known issues

1. Clock facts (37c8c85): a new clock fits them; a clock already placed keeps its old height and still cuts them off until resized. Not seen at desktop width in a screenshot.
2. Narrow starter-layout cards at 1280 px are cramped (may be older than batch 5).
3. In one test, a look change left the Canvas screen on a different, empty canvas. Not confirmed in the app.
4. Ticking Appearance in the Widgets popover closes the popover. `tests/e2e_canvas.py` closes it only if still open. Not rechecked since 2.21.0.
5. The icon picker opened from the New canvas Icon field can drop below the field and cover the popover's Cancel and Create buttons (`static/js/iconpicker.js` placement). Not rechecked since 2.21.0.
6. Docker restarts on 2026-11-29 (18:39 and 21:38) left `xo-app` and `xo-db` stopped although their restart policy is `unless-stopped`. Cause unknown.

## Not verified by eye in a browser

Checked only by Playwright asserts and screenshots:

- Batch 5: the Pickr popup; the slider at 360 px and in dark mode; the wordmark shapes; the Appearance tree in the side pane; the message position grid and Show sample messages; the Shortcuts editor; the strftime builder and its Help; the date calculator at 360 px; derived colour tokens when an override carries alpha.
- Phase 2: the side split strip minimised and maximised; the Messages widget with its mute and snooze popovers; toast placement; the notes folder tree and dragging a note onto a folder; the tracker project tree; Notes at 360 px.
- Batch 4: the palette popover; the full-width board and table; the priority dots on Today's three and Coming up; the Web Awesome unpressed priority chip.
- Dark mode across all of the above.

## Next steps

1. Triage and fix the known issues and flakes above (quick wins first, one commit each).
2. Move the app shell and sign-in onto the `ui.js` controls (the last of D-48).
3. Build from `docs/ROADMAP.md` in this order (D-12, D-17, D-18). Each section gets its own plan session first.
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
23. Pick which parked helm items to do next.

## What worked

- Throwaway test stack (`xo-test`): API and browser tests cannot touch `xo-db`.
- Serving both kits locally means no request leaves the origin, so XO works offline.
- A server block in NOBBIE's nginx plus a tunnel route gave XO its own origin.

## What did not work

- Folders at mode 0700 on the build host gave 401s from `StaticFiles`; the Dockerfile now sets `chmod -R a+rX`.
- Loading Web Awesome's `webawesome.css` restyled every plain button; only the default theme file is loaded.
- A new Cloudflare hostname was negatively cached by the server's resolver; test with `curl --resolve`.
- `make up` once started `xo-app` with its wording mounted from a deleted worktree (`xo-deploy`), so `/api/text` returned `{}` and sign-in showed raw keys. Recreating the container from `/home/pj/projects/xo` fixed it. Check `docker inspect xo-app --format '{{range .Mounts}}{{.Source}} {{end}}'` after a deploy.

More in `.claude/COMMON_MISTAKES.md`.
