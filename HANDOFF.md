# XO handoff

## Current state

### Batch 5 (Appearance, widgets, Shortcuts, clock, messages)

- Outcome: batch 5 is live as 2.95.0 (CACHE `xo-v78`), deployed on 2026-11-30 with `make up` after a database backup to `backups/xo-20261130_034230.dump`. Health is green directly and through the tunnel. HEAD is 278bb08 plus the handoff commit. Decisions are logged to D-75; the next is D-76.
- What changed (commit, then the change):
  - A1 `4f400c3`: popover focus padding, kit toggles, wa icon alignment, option spacing, right-aligned resets.
  - A2 `7d689cc`: task form chip icons.
  - A3 `6536389`: global `p` previews on every Markdown box.
  - A4 `753edfa`: Take every widget off, wGap.
  - A5 `dea065d`: side pane chevrons.
  - B1 `dfbabd7`: `rangeDial` slider.
  - B2 `939159a`: Pickr colour picker with alpha (D-71).
  - B3 `a328b9b`: icon line weight.
  - B4 `8001713`: popover colours and opacity.
  - B5 `c86a517`: figure options.
  - C1 `b88eaaa`: preview tabs, columns, resizable dock.
  - C2 `2b4dfe1`: live widget preview tab.
  - D1 `e304b70`: analogue clock and year facts.
  - D2 `c13b772`: date calculator widget.
  - D3 `c9ba76f`: editable Shortcuts (D-72).
  - D4 `b412b8b`: side bar order and hiding (D-73).
  - D5 `a02443d`: wordmark designer (D-74).
  - D6 `81e2a1d`: strftime clock lines (D-75).
  - D7 `34762d7`: nine message positions and message look.
  - D8 `9f18c09`: Appearance sections as a tree.
  - E1 `278bb08`: docs.
- Tests:
  - `make test-api`: 16 passed.
  - `make test-e2e`: passed in full. It covers e2e.py in xo, daisy and wa, then look, modules, pane, phone, canvas, tracker, kits, tasks, extras and data.
  - `tests/e2e_rail.py`: passed.
  - Flaky once during A3: `tests/e2e_extras.py` custom field select "Partner" (line 207). It passed on rerun; cause not found.
- Test sequencing: `e2e_look`, `e2e_kits`, `e2e_canvas` and `e2e_rail` need the account that `e2e.py` has just created, so no reset before them. `e2e_extras` needs `reset_db` first. JS modules are served at `/js/...`, not `/static/js/...`.
- Not verified by eye in a browser (Playwright asserts and a few screenshots only):
  - the Pickr popup;
  - the slider at 360 px and in dark mode;
  - the wordmark shapes;
  - the Appearance tree in the side pane;
  - the messages position grid and Show sample messages;
  - the Shortcuts editor;
  - the strftime builder and its Help;
  - the date calculator at 360 px;
  - derived colour tokens when an override carries alpha.
- Known issues:
  - the Clock card at its default height cuts off the last year fact ("weeks left") when face is Both;
  - narrow starter-layout cards at 1280 px are cramped (may be pre-existing);
  - in one test, a look change left the Canvas screen on a different, empty canvas. Not confirmed in the app.
- Parked (batch 5):
  - per-icon line weight for Phosphor icons;
  - saving the date calculator's inputs;
  - converting labelled step scales (Effort) to the slider;
  - using the strftime builder for other date displays;
  - a test that a changed shortcut icon survives reload.

### Batch 3 phase 2 (side split, messages, labels, folders, projects)

The sections below are the two batches before batch 5. They are kept for reference.


- Outcome: phase 2 of batch 3 is live as 2.77.0 (CACHE `xo-v75`). It was deployed on 2026-11-30 at 00:0x, after a database backup to `backups/xo-20261130_000143.dump`. Health is green directly and through nginx. Phase 2 ran after batch 4, so its numbers moved up from the plan: versions 2.72.0 to 2.77.0 and decisions D-67 to D-70.
- What changed:
  - Side split (2.72.0, `a97289d`): on a wide window it is always on screen. It shows as a 3.25rem strip of tab icons when empty or minimised, with launchers for Settings and Appearance. Head buttons Minimise and Maximise. Keys: `` ` `` shows or minimises the split, `a` maximises or restores it. Minimise is remembered; maximise is not.
  - Toasts and Messages (2.73.0, `d22c113`): toasts stack up to 4 with category icons and merge repeats (x2). Where they appear is set in Appearance under "Where messages appear". A history of messages is kept on this device (last 200, 30 days), and reminders join it from the service worker. A bell in the rail foot and the phone header shows an unread dot.
  - Messages widget (2.74.0, `0ba3c32`): Clear, Clear all, a category filter, Snooze (15 minutes, an hour, until tomorrow 8:00 am, always) and Mute similar (an hour, today, a week, always). Snoozing a reminder also snoozes the reminder itself.
  - Label picker (2.75.0, `75e0172`): task Project and tracker labels pick from the ones already in use. A new name asks "Add to the list?" with Add to the list, Just this once, Cancel.
  - Notes in folders (2.76.0, `1e0dab1`): a Folder field on the note; the notes list is a tree with fold-all, search, rename folder and "New note here". The picker also works in Web Awesome (2.76.1, `8c23a0e`).
  - Tasks Projects view on key 4, and a project tree in the Tracker on a desktop (2.77.0, `efa4dc4`).
  - Docs: D-67 to D-70 (`6f83086`).
- Tests:
  - `make test-api`: 16 passed.
  - `make lint`: clean.
  - `make test-e2e`: exit 0, all files, all three kits.
  - Every step was re-run by the orchestrator before the next.
  - S16 failed in the wa kit (the picker's role sat on the wa-input host) and was fixed in `8c23a0e`.
- Not verified in a browser (screenshots only, or tests only):
  - the side split strip, minimised and maximised;
  - the Messages widget, the mute and snooze popovers, and toast placement;
  - the notes folder tree and dragging a note onto a folder;
  - the tracker project tree;
  - Notes at 360 px;
  - dark mode.
  - The shots showed the bell with its unread dot, the Projects view icon on Tasks, and phone Tasks in wa intact.
- Defaults worth vetoing (most consequential first):
  1. Phase 2 numbers moved up after batch 4 (2.72.0 to 2.77.0, xo-v70 to xo-v75, D-67 to D-70), not the kickoff's 2.67.0 and xo-v63.
  2. The side split is always on screen on a wide window. Opening any tab restores it from minimised or maximised. Maximise is disabled with no tabs.
  3. Close tab has no default key.
  4. Messages stay on each device. Repeats merge into one row with a count. Reminders never merge.
  5. On a phone the bell opens a popover; on a wide window it opens a side split tab.
  6. Toasts set to the right sit left of the split strip. The offset is measured when a toast shows.
  7. The widget's filter is a popover of category buttons. Its Muted button has no count badge; the count shows in the bell history header.
  8. Mute "Today" lasts until midnight. Snooze "until tomorrow morning" is 8:00 am.
  9. Inside the task form, the "Add to the list?" question is a modal dialog, because a popover cannot sit over a modal form.
  10. The tracker labels hint now reads "Type a label and press Enter". The project lists editor has no labels editor.
  11. Note rows lost their first-line preview and Pinned badge; a pin icon marks pinned notes. There is no drag target to move a note out of a folder; use the Folder field.
  12. The Projects view lists open tasks only. Projects with no open tasks are hidden, and parents start open.
  13. The tracker tree has no saved-view children. Archived projects sit under a collapsed Archived parent. Phones and canvas widgets keep the tab strip.
- Parked: synced message history; a key for Colourful mode; tracker items as tree children; task Categories through the picker; tracker saved views as tree children.

### Batch 4 (Tasks and palette)

- Outcome: batch 4 is live as 2.71.2 (CACHE `xo-v69`), deployed 2026-11-29 22:2x after a database backup (`backups/xo-20261129_222224.dump`). Health is green directly and through nginx.
- What changed:
  - Segmented toggles draw one even 1px stroke in every kit (2.66.4, `7347a2c`).
  - The command palette (Ctrl+K) is a non-modal popover near the top, with grouped commands (Go to, Check-ins, Show tasks as, Tasks, Notes, Add a task) and a visible selected row (2.67.0, `cdc69ee`).
  - Task priority is a traffic light: a dot before the title in the list, board, table, Today's three and Coming up, plus coloured priority chips in the task form (2.68.0, `a811c64`). It has its own colours `c-prio-high`, `c-prio-normal` and `c-prio-low`, with fixed red, amber and green hues, editable under Appearance, Colours, Priority (2.71.2, `bef47f3`).
  - The task board and table use the full main width; the list keeps 44rem (2.69.0, `9451e86`).
  - The task filters are one row with icons and counts: Categories with All, Focus, Where (a single choice with Anywhere), and a Ready only switch (2.70.0, `0c7834f`). When they wrap, Categories takes the first line (2.70.1, `e71c9d4`). New file `static/js/taskicons.js`.
  - Phone Tasks follows design B: the add box on top, scrolling category chips, Focus and Where as icon toggles, then task cards with a priority dot and a star Pick button (2.71.0, `76fee74`). It stays inside the screen in every kit (2.71.1, `2c7001e`).
  - Fixes from the shot review: Web Awesome segmented icons are centred (`6fda657`), and the daisyUI stacked phone toggles are joined (`cd9ab8f`).
  - Docs: D-62 to D-66 (`2fd6243`, corrected in `7e064b3`). Test lines wrapped for ruff (`6b053b9`).
- Tests:
  - `make test-api`: 16 passed.
  - `make lint`: passed.
  - `make test-e2e`: passed with exit 0. It covers e2e.py per kit, look, modules, pane, phone, canvas, tracker, kits, tasks, extras and data.
  - Shots were read for tasks at 1280 and 360 in xo, wa and daisy, xo tasks at 1920, and the xo and wa task form.
- Not verified in a browser:
  - The palette popover: no shot shows it; it is checked only by the e2e tests.
  - The full-width board and table: no shot shows them; checked only by the e2e width assertions.
  - Dark mode, including the priority colours in dark.
  - The priority dots on Today's three and Coming up.
  - The Web Awesome unpressed priority chip dot.
- Incident: the Docker daemon restarted at 21:38 during the run. `xo-app` and `xo-db` were left "Exited (0)" although their restart policy is `unless-stopped`. The orchestrator started them again with `docker start xo-db xo-app`. The cause is unknown.
- Parked:
  - Owner-chosen icons for categories and places (Manage categories would get the icon picker).
  - Dragging a card between board columns on a phone.
  - The card style for the desktop list (design B's card grid).
- Defaults worth vetoing (most consequential first):
  1. Where is a single choice with Anywhere first when there are 5 places or fewer; more than 5 keeps multi-select chips.
  2. The phone lost the chip ribbon, the lead card, the folds and the + add sheet; adding is the add box at the top.
  3. The board and table use the whole main width. The list stays 44rem below 84rem, so at 1280 the filters wrap over three lines and only sit on one row on wide screens.
  4. Priority uses three new fixed-hue colours, not the theme accent and warm colours.
  5. Category counts are open tasks that match every other filter.
  6. The palette always opens centred near the top, even when opened from a button.
  7. Normal priority shows an amber dot on every task; the words "High priority" and "Low priority" left the meta line. In the table, the Priority column shows only the word and the dot sits in the Task cell.
  8. The task meta line now shows the first category and the first place, each with an icon.
  9. Category icons: Home home, Money coin, Health heartbeat, Admin briefcase, People users. Place icons: Home home, Out walk, Phone phone, Computer laptop. A new category gets a tag icon and a new place a pin icon.
  10. Focus icons: Any is a bolt; Low, Some and Full are batteries with 1, 2 and 4 bars.
  11. The view toggle shows icons with words on a desktop and icons only on a phone.
  12. On a phone, "Done this week (n)" toggles an inline Done section with Archived below it, and there is no fold-all button.
  13. On a phone, the board and table views also show the filters and the add box.

Polish batch 3 (2026-11-29) is built, tested and live at 2.66.3 (CACHE `xo-v62`). Plan: `~/.claude/plans/move-look-and-plan-cheeky-crayon-of-144c9b63-4113-4da8-ba6a-c02056ecda59.md`. Decisions D-54 to D-61 are in `docs/decisions.md`.

What changed, by version and commit:
- 2.55.0 `602a40d`: segmented toggles content-width with equal segments in every kit; Theme accent pill; split theme dot; Hints colour `--faint`; `foldAllButton()` in `ui.js`.
- 2.56.0 `c7c2640`: rail foot (collapse, Look, My plan card as icons, also on the phone header); rail hover takes the module colour; canvas bar tidied.
- 2.57.0 `b728624`: resizable popovers that remember their size; rich tooltips (`tip.js`, `tips.yaml`, Appearance Tooltips: Rich or Plain).
- 2.58.0 `7df47fb`: `tree.js`; the Widgets popover as a grouped, collapsible, checkable tree.
- 2.59.0 `8a0cf66`: Settings section tree, Notifications last; icon buttons for shortcut Change, Clear, Reset; "Restore all shortcuts".
- 2.60.0 `b69a10e`: subheading font (look key `sub`) and Subheadings style; section headings 1.125rem; tighter line spacing for labels, small, nav and tiny text.
- 2.61.0 `9e3de24`: Appearance clusters as a collapsed accordion with fold-all; preview icon toolbar and pop-out window.
- 2.62.0 `8e319f9`: dictation as a microphone icon; half-size editor toolbar on a mouse; Notes uses the width.
- 2.63.0 `e315c5a`: task form in icon tabs; Repeats no longer prints "false".
- 2.64.0 `8e5cd07`: flowing columns on wide screens (My plan, Tasks list, Check-in history, Bills); fold-all on pages with folds.
- 2.65.0 `18969a7`: rename any screen (synced as `settings.screenNames`, `names.js`); double-click a canvas tab to rename it.
- 2.66.0 `84c721c`: Colourful mode (device-only `colourful` and `cf`, five parts).
- Docs `66d904b`, `1c32104`: D-54 to D-61, roadmap, README, CLAUDE.md file map; the roadmap's parked list is P1 to P4.
- Fixes: 2.66.1 `fb4bb0d` and 2.66.2 `72225c6` (the icon picker took focus from the Name field when its grid loaded, so clearing a name could be lost); 2.66.3 `4f4165b` (stray "false" under Accent, a duplicate text-style label, the wa accordion, the Tasks fold button position).

Tests: `make test-api`, `make lint` and `make test-e2e` (every file, all three kits) pass on `4f4165b`. Nothing excluded. No flake hit in the final run. `make test-e2e` passed twice in a row on `72225c6` too.

Deploy: backup `backups/xo-20261129_184716.dump`, `make up`, health ok directly and through nobbie-nginx, `/api/text` 83191 bytes, app reports 2.66.3. Before the deploy, Docker restarted at 18:39 (not caused by this run) and left `xo-app` and `xo-db` stopped despite `restart: unless-stopped`; the deploy brought them back.

Seen only in screenshots (`make shots`), not by a person: Appearance, Settings, Canvas, task form, Tasks, My plan at 360, 1280 and 1920 in xo and wa. Dark mode and other themes were not checked by eye.

Parked: P1 right split modes, P2 notification centre, P3 label picker, P4 more trees (see `docs/ROADMAP.md`). The plan file gained a "Phase 2" (its S12 to S20) during this run that specifies all four; it has not been run.

Defaults worth vetoing (most consequential first):
1. Settings tree groups: Daily (times, tasks, evening), Check-ins (choices, writing reminder, daily lines), Typing and keys, Records, My data, Notifications last.
2. Task form tabs: Task, Steps, When, Effort, Links (waiting on, project, custom fields), Notes; always opens on Task; a missing required field jumps to its tab with "Fill in {name} first."
3. Section headings 0.9375 to 1.125rem; new Subheadings style 1.0625rem/600; the older `sub` style is relabelled "Group names".
4. Every Appearance cluster starts collapsed on each visit.
5. Editor toolbar buttons 1.25rem on a mouse, 2.75rem on touch.
6. Colourful mode colours only widget title bars at first; the other four parts start off.
7. Rich tooltips on by default, after 450ms of hover, replacing every native tooltip; none on touch.
8. The phone header's Look and My plan card buttons are icon-only.
9. Hints colour: 70% muted mixed into the page colour.
10. Flow columns from 84rem of main width, at least 26rem a column; Bills flows its rows, not groups.
11. Popover size remembered per popover on this device; the phone sheet never resizes.
12. Screen names sync to every device; a name saves as you type.
13. The shortcut reset confirm now reads "Tap again to restore all shortcuts".
14. Board/Focus is 2rem tall with no visible label.
15. Theme tile icon: one disc split between leaf and ochre.

PJ to-do (items to add at the top of "Owner to-do"):
1. Reload XO on each device so the service worker picks up `xo-v62`, then glance at Appearance, Settings and the task form in your usual theme, in dark mode and on the phone.
2. Veto any default above that you do not want; each is a small change.
3. Phase 2 (side split modes, Messages, label picker, note folders, Projects view): to run it, start a new chat with the plan's own kickoff prompt. Tell the orchestrator that S1 to S11 are done, that its S18 docs must add only D-62 to D-65, and that the live version is 2.66.3 with CACHE `xo-v62`, so its version and CACHE numbers start at 2.67.0 and `xo-v63`.
4. Check why Docker's restart at 18:39 on 2026-11-29 left `xo-app` and `xo-db` stopped: `docker inspect xo-app --format '{{.HostConfig.RestartPolicy.Name}}'` shows `unless-stopped`, so something stopped them first.
5. Commits in this run carry a mix of Opus and Sonnet `Co-Authored-By` lines; nothing to do unless you want them uniform (that would rewrite history).

## Next steps

1. Logging, `app/version.py` with `docs/version-history.md`, and a ruff lint and format pass (no behaviour change). Add `make lint` when ruff is in the image.
2. Screens moved onto the `ui.js` controls in the design port (B4a to B4f, D-48). Still to do: the app shell and sign-in.
3. Build from `docs/ROADMAP.md` in this order (D-12, D-17, D-18). Each section gets its own plan session before building.
   1. R Records: change history, nightly backup, export everything.
   2. Section 1 Workbook sittings.
   3. Section 2 Outputs.
   4. Section 3 Life story.
   5. Section 4 Reporting register.
   6. Section 5 GTD core.
   7. Sections 6 to 12 in the D-18 order: Health and mood (6), People and life admin (7), Legal and sessions (8), Goals and reviews (9), Money (10), Google Calendar (11), AI (12: 12a assisted writing under D-15, 12b the agent under D-23).
4. Canvas, parked: undo that survives a reload. (The side pane, D-40, and starter layouts, D-42 and D-49, are built.) Also parked: NOBBIE single-key canvas shortcuts (W Widgets, F Fit, R Reset); Appearance Iconography overrides (swap any app icon) and icons in the rest of XO; widget icons in the Widgets popover and title bars (a registry `icon` per widget); glass effect on popovers.
5. Tasks, parked: manual card order on the board; subtasks as full tasks. Out of scope by the owner's decision: local-first sync and webhooks. OS-wide hotkeys are parked (D-29): a PWA cannot register them.
6. Batch 5, parked: per-icon line weight for Phosphor icons; saving the date calculator's inputs; converting labelled step scales (Effort) to the slider; using the strftime builder for other date displays; a test that a changed shortcut icon survives reload.

## Background patterns and Motion (2.24.0, D-35)

- Branch `feat/pattern-motion`, built in the worktree `/home/pj/projects/xo-motion`; not merged, not deployed.
- Pattern: `static/js/pattern.js`, vendor `static/vendor/geopattern/` (un-ignored in `.gitignore`), look field `pattern` in `boot.js`, Appearance > Layout > Background pattern.
- Motion: look field `motion`, `data-xo-motion` on `<html>`, `motionStill()` in `util.js`, Appearance > Effects > Motion. Entrance rules sit together in `app.css` under "motion".
- Tests: `tests/e2e_look.py` (pattern and motion block near the end).

## Restyle to the design canvas and EasyMDE (2.21.1 to 2.23.0)

- Shipped and live (2026-11-27, deployed from a clean worktree of `ca9e61a`; `sw.js` cache `xo-v34`): font list "null" rows fixed; theme names inside two-column tiles; tighter shell and page rhythm; Tabler default icons; `tag`, `progress`, `callout`, `linkRow` in `ui.js`; Today restyled with offline and first-run notices; list screens restyled; full-screen phone forms with a pinned footer; check-ins, My plan, plan card, Settings, More and sign-in restyled; EasyMDE (2.21.0, vendored) in every long text box; long text shown as Markdown, one-liners through `plainText()`. Decisions D-33, D-34. Plan: `~/.claude/plans/implement-this-design-in-quirky-teacup-of-759e7242-63e4-4407-9438-bec451419a02.md`.
- Commits: A1 `4677eb7`; B1 `63f3b4a`; B2 `85769fd`; B3 `8420944`; B4 `29b25eb`; B5 `6986c1b`; B4b `bd41bcd` (tasks test after the Today change); B6 `5f92d59`; cache `e99cddf`; test fixes `cd957db`; C1 `ce1ad13`; C2 `bb76614`; C3 `4b3f135`; C4 `ca9e61a`.
- Tests on a clean worktree of `ca9e61a`: `make test-api` 15 passed, `make lint` clean, `make test-e2e` full chain passed (e2e per kit, look, rail, canvas, tracker, kits, tasks, extras, data per kit).
- Defaults worth vetoing:
  1. Default screen icons are Tabler (sun, calendar-event, list-check, scale, dots, palette, lifebuoy) where the owner has not picked one.
  2. One tile style for named themes and family themes, names inside, 2 columns on a phone.
  3. Look and My plan card are a neutral outlined pair; the plan button is no longer ink-filled.
  4. Today's three: time and "Start with" moved into the task form ("Do it at"); the list shows "allow N min" or "done".
  5. First-run notification callout shows only while permission is "default" and no ticks exist.
  6. Missed-day line needs open ticks yesterday and at least one older tick, so a new account never sees it.
  7. Desktop Today sections are placed by column class, so the Appearance block order applies within a column only.
  8. Tick and Start keep a 2.5rem hit area through an invisible overlay; in the wa kit they keep Web Awesome's button look.
  9. `notice()` stays plain text in the xo kit (the toast already draws the box); a callout in daisy and wa.
  10. Full-screen sheets apply to forms only (`openDialog({ form: true })`); other dialogs keep their look and Close button.
  11. Warning signs in the evening check-in are a segmented choice, so a tap cannot clear it.
  12. Sign-in shows "There is no password reset" as a warning callout on the create-account screen (new text).
  13. More subtitles written by the agent in `content/text/app.yaml` (`app.more_sub.*`).
  14. The editor's Write/Preview tabs are gone; Preview is a toolbar button (Alt+P still toggles).
  15. Long boxes lost their placeholder text (EasyMDE has none set).
  16. Plan card answers show as plain text, not formatted Markdown; tracker reports test steps and comments stay plain.
  17. Desktop Diary stays single column (there is no month calendar).
  18. EasyMDE is precached by the service worker.
- Not checked in a browser by a person: everything above. Screenshots (xo, daisy, wa at 390 and 1280) were checked by eye for Today, Appearance tiles and the task form; the family-theme tiles, More, evening check-in, plan card, offline and first-run states were covered only by the Playwright asserts.
- Owner to-do:
  1. Open `https://xo.tifunction.com/#/appearance`, Advanced, Theme families: check the tiles no longer look like switches.
  2. Open the font list in Appearance, Text: no "null" lines.
  3. On the phone: add an appointment (full-screen form, Save pinned at the bottom), then write notes with a list and check Preview and Dictate in the editor.
  4. Turn off Wi-Fi on the phone and open Today: the offline notice shows and Tick is greyed.
  5. Veto any default above.
  6. `make shots` failed twice (2 of 6 runs) with "missing text" for every list key, as if `/api/text` failed to load; the full suite and four later shot runs passed on the same commit. `loadText()` in `static/js/text.js` keeps the failed load and never retries. Decide whether to harden it.
  7. `tests/e2e_tracker.py` checklist flake showed again ("Checklist: 0 of 1 ticked", passed on rerun); see item 10 below.

## Icons, side bar and section spacing (2.20.0)

- Shipped: Phosphor and Tabler icons on every screen link (side bar, phone tabs, More), a picker popover (Appearance, Screens, Icons, or right-click a screen in the side bar), a side bar that collapses to icons and resizes by drag or arrow keys, spacing between lines inside sections, and a fix for Today's three rows squeezed by the time box at phone width. Decision D-31. Covered by `tests/e2e_rail.py`.
- Icon packages are pinned in `tailwind/package.json`; the image build makes `static/vendor/icons/`. To change the default icons, edit `CORE` in `scripts/build_icons.py` and `DEFAULT_ICONS` in `static/js/icons.js`, run `make icons` (reads NOBBIE's `frontend/node_modules`) to regenerate the committed `static/js/icon-core.js`, and bump `CACHE` in `static/sw.js`.
- Defaults worth vetoing: default icons per screen (`DEFAULT_ICONS` in `static/js/icons.js`); Phosphor thin, light, bold and duotone left out; side bar width 180 to 420 px, default 240; right-click on a side bar link opens the picker (Shift+right-click for the browser menu); Look and My plan card buttons show icons only when the side bar is collapsed.

## Appearance: NOBBIE options (2.19.0)

- Shipped: Standard and Advanced views, six groups, 151 family themes in 30 families, 493 catalogue fonts plus a code font, 18 text roles, 57 colour tokens in 12 groups, component kits' colours, spacing, header size, zoom, radius, glass, figure style, widget and tab colours, theme export and import as XO JSON, `XO2-` JSON look codes. Decision D-30; future options in `docs/ROADMAP.md`.
- Commits: S1 `59f83b9` fonts, S2 `0073981` engine, S3 `0739e34` Standard/Advanced, S4 `cc830cb` widget and tab colours, S3a `e3d4ff1` components, S3b `3b203ed` component colour tokens, S3b2 `149ba73` family themes and export/import, S3c `348ae01` six groups, fix `7c1513a`.
- Defaults worth vetoing:
  1. Density chips removed; Spacing dial plus Size preset replace them.
  2. Colourful style not copied; Colour strength covers it.
  3. 18 XO text roles, not NOBBIE's 23.
  4. Colour overrides are hex only (native colour input, no alpha).
  5. Radius is per device, not shared.
  6. Look codes are JSON `XO2-`; `XO1-` still decodes.
  7. Catalogue fonts are not in the offline shell; offline before first use falls back to system-ui.
  8. Glass and figure style default off, so the default look is unchanged.
  9. Widget and tab colours use NOBBIE's palettes (step 500 light, 300 dark).
  10. Family themes map each palette onto XO's colour numbers, so the fine-tune dials still work; Surprise me picks from them too.
  11. Theme files are XO's own JSON; NOBBIE's `ng-colours` export is not read; import adds to My themes without switching and renames on a clash.
  12. Advanced items show in Standard once changed, with a dot.
  13. 57 colour tokens (not NOBBIE's 98), one per XO element with its own colour.
  14. Six groups instead of NOBBIE's General and iCandy tabs; the chosen group is remembered per device. Web Awesome's colour picker in the wa kit, native input elsewhere; the font picker is a filterable list that loads fonts only on focus or choice.
- PJ to-do: (1) open Appearance at desktop and phone width and try Standard and Advanced; (2) veto any default above.

### Orchestrator final report (2026-11-27)

- Outcome: the whole plan is committed; S3a to S4 were done by a parallel run, this run did S5, S6 and two fixes.
- Live: the app serves HEAD after a page reload (no build step; `sw.js` cache `xo-v19`). Not pushed.
- Commits (this run): S5 `ef41097` docs, version 2.19.0, D-30, roadmap; `cbd4af0` lint wrap in browser tests; `6f05a93` daisyUI segmented and accordion arrow fix.
- Tests passed: `make test-api` 15; `make test-e2e` full (e2e per kit, look, canvas, tracker, kits, tasks, extras, data per kit); `make lint` clean.
- Flaky: `tests/e2e_tracker.py:104` "Checklist: 0 of 2 ticked" failed twice (load 17; once on a reverted tree), passed on rerun. Second checklist step lost; likely Enter racing the redraw. Not caused by this plan.
- Test clashes: two sessions share the `xo-test` compose project; runs collided. This run used `COMPOSE_PROJECT_NAME=xo-s6`.
- Deviations: version 2.19.0 and D-30 (plan said 2.8.0); 57 tokens, not 55; the daisyUI fix is folded into 2.19.0 with no patch bump.
- Defaults worth vetoing (new): daisyUI fix folded into 2.19.0; disclosure uses the xo chevron in all kits (dropped `tw:collapse-arrow`).
- Screenshots checked by eye: Appearance in xo, daisy and wa at 1280 and 390 px; Today at 390 px. Not checked: dark mode, Advanced view, every group tab, the family picker, export and import.
- PJ to-do:
  1. Open Appearance, switch to Advanced, walk all six groups in light and dark.
  2. Try My themes: Export, then Import from file.
  3. Decide whether to fix the tracker checklist flake (`tests/e2e_tracker.py:104`).
  4. Consider a unique `COMPOSE_PROJECT_NAME` per run in the Makefile test targets, so parallel sessions stop colliding.

## Owner to-do

1. Reload XO on each device so the new service worker (`xo-v78`) takes over.
2. Open Appearance on desktop and phone and try: the Sections tree, a colour with Pickr (alpha), a slider, the Wordmark, and Messages positions with Show sample messages.
3. On Canvas: add the Date calculator; edit Shortcuts; edit the clock's time and date lines; check whether the Clock card needs more height for its facts.
4. On Canvas: change a look setting with two canvases open and say whether the screen jumps to another canvas.
5. Commit or drop your own edits in `content/text/app.yaml` and `content/text/forms.yaml` (left uncommitted through batch 5).
6. On a desktop, try the side split. Press the backtick key, then a. Open Settings from the strip.
7. Save a setting twice and watch the toast count go to x2. Open Messages from the bell, then try Snooze and "Mute messages like this" in the Messages widget on Canvas.
8. In a task, type a new Project name and answer "Add to the list?". In the Tracker, add a label.
9. In Notes, set a note's Folder to Court/Questions and check the tree. Rename the folder.
10. In Tasks, press 4 for the Projects view. In the Tracker on a desktop, use the project tree.
11. Check the new screens in dark mode.
12. On a phone, open Tasks and compare it with design B. On a desktop, switch to Board and Table and check they fill the width.
13. Press Ctrl+K, use the arrow keys to move, and press Esc to close. Check the palette sits well near the top.
14. Turn on the dark scheme and check the priority dots and chips. Adjust them under Appearance, Colours, Priority if needed.
15. Why did `xo-app` and `xo-db` stay down after the Docker restart at 21:38 (and, earlier, at 18:39; see the item below)? To check: `docker inspect -f '{{.State.FinishedAt}} {{.HostConfig.RestartPolicy.Name}}' xo-app xo-db` and `journalctl -u docker --since '2026-11-29 21:30' --until '2026-11-29 21:45'`.
16. Veto any default in the "Current state" section that you do not want; each is a small change.
17. Check why Docker's restart at 18:39 on 2026-11-29 left `xo-app` and `xo-db` stopped: `docker inspect xo-app --format '{{.HostConfig.RestartPolicy.Name}}'` shows `unless-stopped`, so something stopped them first.
18. Commits in this run carry a mix of Opus and Sonnet `Co-Authored-By` lines; nothing to do unless you want them uniform (that would rewrite history).
19. To see NOBBIE's tracker in XO: create a NOBBIE reader account (`docker compose exec app python -m app.auth.cli create xo.reader@goldstartransport.com.au --role executive` in the NOBBIE folder, then set its password at first sign-in; executive and hseq are the roles that can open the tracker), add `NOBBIE_URL=https://nobbie.lan.tifunction.com/nobbie`, `NOBBIE_USER` and `NOBBIE_PASSWORD` to XO's `.env`, then `make up`.
20. Create the XO account straight after the first sign-in at `https://xo.tifunction.com`. The first sign-in creates the only account, and sign in with a name and a password of at least 8 characters.
21. Run `make db-backup` before every update. Nothing runs it on a schedule yet.
22. Before production: reinstate CLAUDE.md rule 5 (no personal names or details) and remove every personal detail added while it was paused (decision D-8).
23. Security is handled outside the codebase (decision D-6): the app sends no CSP or security headers.
24. `content/workbook.json` now comes from glm branch `prose-revision-2026-11-20` (fe9f0dc6), `build/docx/relapse_prevention_workbook_complete.docx`. After the next glm change, rebuild with `python scripts/build_workbook.py --version "WORKBOOK / glm <sha> / <date>" <docx>`, then `make db-backup` and `docker compose up -d --build app`.
25. Decide whether `plan.yaml`, `checkin.yaml` and `defaults.yaml` should follow the glm changes to `src/rp/03` to `06`. They were left as they were.
26. Open `https://xo.tifunction.com/#/tasks`, switch to Board, drag a card, and press Ctrl+K. Nothing here was checked on a phone or by a person in a browser, only by the Playwright tests.
27. Rename or replace the seed categories and places: Tasks, `Categories and places`.
28. Decide whether to keep the evening `Close the day` step on: Settings, Tasks.
29. `tests/e2e_tracker.py` is flaky: it fails now and then with `Checklist: 0 of 2 ticked` (the page shows "0 of 1 ticked") and passes on rerun. It failed in 3 of the 5 build steps on 2026-11-27. Fix the wait before relying on the suite as a gate. Since 6501657 the test asserts after the first step, and the failure now shows there: the first Enter in the checklist sometimes adds nothing (app race, not a test wait). It failed this way on 6501657 and 1c98cf4 on 2026-11-27.
30. Open `https://xo.tifunction.com/#/settings`, change a key under Keyboard shortcuts, then press `?` on Tasks to see it.
31. Add a custom field in Settings, Custom fields, and fill it in on a task.
32. Open `https://xo.tifunction.com/#/notes`, write a note with a list, and check Preview.
33. On your phone and desktop, tap Dictate once and allow the microphone. Nothing here was checked on a phone or with a real microphone; the tests use a fake speech engine.
34. `tests/e2e_look.py` line 116 (the banner should read "Night") failed once on 2026-11-27 and passed on rerun. Not diagnosed.
35. Another session's Settings, My data, "Review and delete entries" button (it claims 2.13.0 and D-25) was uncommitted at deploy time and is not in the deployed app. Commit it and run `make db-backup` then `docker compose up -d --build app` when that work is finished.
36. Open `https://xo.tifunction.com/#/settings` on desktop: collapse the side bar with the arrows at the top, drag its right edge, and right-click Diary to pick a new icon. Checked only in headless Chromium screenshots and `tests/e2e_rail.py`.
37. `tests/e2e_look.py` line 304 (`Reset Colours: Buttons` not found) fails whenever it runs after the Web Awesome run of `tests/e2e.py`, which is the order `make test-e2e` uses, so the chain stops there. It fails the same way on `7230835`, before 2.20.0. It passes after the XO kit run.
38. Ticking Appearance in the Widgets popover closes the popover. Cause not found; `tests/e2e_canvas.py` closes it only if still open.
39. Seen in canvas screenshots (2026-11-27, 2.21.0): the icon picker opened from the New canvas Icon field sits over the popover's Cancel and Create buttons (no room to its right, so it drops below the field), and it has no X in its title bar as the design guide asks. Escape or a pick closes it. Both belong to `static/js/iconpicker.js` placement and chrome.
40. Reload XO twice on each device (the new service worker takes over on the second load), then check body text against Notepad, the Text styles table at 5K and in the side pane, the preview, and the populated screens.
41. To undo the made-up data: `make seed-demo-remove`.

## What worked

- Throwaway test stack (`xo-test`): API and browser tests cannot touch `xo-db`.
- Serving both kits locally means no request leaves the origin, so XO works offline.
- A server block in NOBBIE's nginx plus a tunnel route gave XO its own origin.

## What did not work

- Folders at mode 0700 on the build host gave 401s from `StaticFiles`; the Dockerfile now sets `chmod -R a+rX`.
- Loading Web Awesome's `webawesome.css` restyled every plain button; only the default theme file is loaded.
- A new Cloudflare hostname was negatively cached by the server's resolver; test with `curl --resolve`.

More in `.claude/COMMON_MISTAKES.md`. Decisions are in `docs/decisions.md`.
