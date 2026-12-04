# Decisions

A numbered log. Add the next `D-n` for anything that was chosen over an alternative, with the date and the reason.

## D-1 (2026-11-26): CSP relaxed for inline styles

`style-src 'self' 'unsafe-inline'`, because Web Awesome and daisyUI components set inline styles. Scripts stay `'self'` only: no inline scripts, no `eval`. The Web Awesome and Font Awesome hosts are permitted only when a local copy is not possible. `frame-ancestors 'none'`, `base-uri 'none'` and `form-action 'self'` stay. Why: the owner wants both kits, and neither works without inline styles. Rule 3 in `CLAUDE.md` holds the wording.

## D-2 (2026-11-26): Both component kits served locally, switchable later

daisyUI 5 comes through Tailwind with the `tw:` prefix. Web Awesome 3 loads through `static/js/kit.js`. Both are copied into the image at build time, so no request leaves the origin. A later step adds a Kit appearance option (XO, daisyUI, Web Awesome) and moves screens over one by one. Why: the owner wants to compare them in use before choosing, and local copies keep the CSP tight.

## D-3 (2026-11-25): App port published only on 172.17.0.1:8010

The app is reachable only on the docker0 address, and NOBBIE's nginx container proxies `xo.tifunction.com` to it through `host.docker.internal`. Why: no LAN address exposes XO, and nginx can still start when XO is down.

## D-4 (2026-11-26): Cloudflare Access allows only the owner's email

The Access application for `xo.tifunction.com` has one policy: the owner's email. Why: the first sign-in creates the only account, so anyone who reached the sign-in page first could take it.

## D-5 (2026-11-26): NOBBIE's front-end stack and settings table not adopted

XO does not take NOBBIE's htmx, Alpine, Jinja or Vite stack, or its `app_settings` table. Why: XO's rule 3 (local assets, tight CSP), plain ES modules with no build step, and settings that are encrypted items or browser-side (`xo-look`) rather than a plaintext table. Only the code style, voice guide, Claude tooling and decisions habit were carried over.

## D-6 (2026-11-26): Security handled outside the codebase

The owner handles security separately and takes responsibility for it. The app sends no CSP or other security headers (`X-Content-Type-Options`, `Referrer-Policy` removed), and the CLAUDE.md rules about security are lifted. Kept: the `X-XO: 1` check on changes (it works and costs nothing), Cloudflare Access in front of the hostname, HSTS from nginx, and local copies of libraries and fonts (for offline use, not security). This supersedes D-1.

## D-7 (2026-11-26): Browser encryption removed

Items are stored as plain JSON and sign-in becomes a normal password checked on the server. Why: the owner put browser encryption out of scope. The database had no accounts, so the tables are recreated rather than migrated.

## D-8 (2026-11-26): Rule 5 (no personal details) paused until production

Personal names and details may appear in code, defaults, tests and commits while the rule is paused. The owner reinstates it before production, and every detail added meanwhile must be removed then. The repository stays private (rule 6).

## D-9 (2026-11-26): NOBBIE's widget canvas and tabs

XO takes NOBBIE's canvas model: tabs of canvases, each a GridStack board of widgets from one registry (`static/js/widgets.js`), with roll up, take off and Add widget, plus a generic tab set for a pane of open things (`static/js/tabs.js`). GridStack 14.1.0 is served from `static/vendor/gridstack` (its one-file browser build, since its ES modules need a bundler). Each canvas is an item of kind `canvas`, so layouts sync between devices; a phone shows the widgets as a list and never saves geometry. It lives on its own Canvas screen (2.4.0). Why: the owner wants the screens composable side by side, as in NOBBIE. Every screen is registered as a widget (`viewWidget()`), on a 24-column grid of 28px rows, the density the owner asked for. NOBBIE's widget management came with it: Refresh, Zoom, Focus, Fit to content, Reset size, Fit all, Reset layout, Move to another canvas, Open in side tab and Undo (this visit only). Not adopted: per-role layouts, wide-screen layouts, layout presets, title-bar overflow (XO puts the rarer tools in a More menu instead) and a resizable side pane.

## D-10 (2026-11-26): The tracker lives in XO's items table, with NOBBIE's tracker read-only beside it

The owner chose: XO's generic `items` table (kinds `project`, `pm_item`, `tracker`), every NOBBIE tracker view and function except attachments and commits (rule 2: text only), plus due dates on Today, checklists, per-project pick lists and tracker widgets, and a live read-only view of NOBBIE's tracker. Each project carries its own lists; an item carries its comments, checklist, links and history, so it syncs and works offline like any other item. NOBBIE is read by the server: it signs in as a reader account (`NOBBIE_URL`, `NOBBIE_USER`, `NOBBIE_PASSWORD`) and only sends GET requests after the sign-in post, with a two-minute cache. Why: no schema change or migration in XO, no change to NOBBIE, and NOBBIE stays the team's tracker while XO is the owner's own view across projects.

## D-11 (2026-11-27): Check-in choices are an editable lookup, kept in the settings item

The body, "Today I…" and sleep chips start from `content/text/checkin.yaml`, now grouped as positive, neutral and negative (the owner's list from a Gemini session, merged with the existing chips so saved check-ins still match). The owner edits them in Settings, Check-in choices; an edited list is stored as `[{ text, group }]` rows under `lookups.<key>` in the `settings` item, so it syncs and needs no new kind. Lists are registered once in `LOOKUPS` (`static/js/lookups.js`). A saved answer that is later removed from the list still shows on that check-in under "Chosen before". Why: the owner asked to customise the lists without editing YAML, and the YAML stays the starting point and the reset target.

## D-12 (2026-11-27): Reporting register built after roadmap 1 to 3

The owner chose to build Workbook sittings, Outputs and Life story first, then the Reporting register, then GTD core. The register stores the password itself for each login reported, as plain JSON like every item (D-7). The 3-day rule is counted by a daily prompt in the evening check-in. Deadlines live in `content/rules/ro.yaml`, not in code, so a rule change is a file edit. Why: the owner reports to the Registry and wants the deadlines and receipts in one place, and the FAQ wording may change.

## D-13 (2026-11-27): One `person` kind

People, Life story, the plan card team and the register's child-contact reports all read one `person` kind, with the alias and the private "who" held on it. Why: a person entered once should appear everywhere, and Life story's aliases-only rule then applies the same way to every output.

## D-14 (2026-11-27): Google Calendar two-way for every entry with a time

XO's server holds the OAuth refresh token. Writing to Google stays off until the owner switches it on in Settings. Pulled edits and new events go into the Diary, and the last edit wins. Why: the owner wants one calendar across phone and XO, and nothing should leave XO until the owner says so.

## D-15 (2026-11-27): Claude API for capture, SMART coaching and review summaries

Each use has its own switch in Settings, off by default, and the text to be sent is shown in a dialog before sending. Why: the owner wants help with parsing and summaries but wants to see and control what leaves XO. Rule-based dates cover GTD capture first, so nothing depends on the API.

## D-16 (2026-11-27): Reminder wording chosen per reminder kind

Settings holds a choice of discreet or detailed wording for each reminder kind. Discreet stays the default (voice guide rule 4). Why: some reminders are safe to detail on the owner's own phone and others are not, and the owner knows which.

## D-17 (2026-11-27): Records built first

Change history on entries, a nightly backup and export everything come before the register. Why: the register may be used as evidence, so its history, backups and exports have to exist before the first entry.

## D-18 (2026-11-27): Group order after GTD core

After GTD core the order is: Health and mood; People and life admin; Legal and sessions; Goals and reviews; Money; Google Calendar; AI. This is a default and the owner may reorder it. Why: the earlier groups feed the later ones (people feed legal, goals feed reviews), and the two external services come last.

## D-19 (2026-11-27): Task status, priority, categories and subtasks

A task has a status (to do, doing, done) and a priority, and `done` stays in step with the status so Today, check-ins and reminders keep working. Subtasks are a checklist inside the task, not separate items, so Today's three and reminders stay one level deep. Categories and places live in one `taskmeta` item, seeded from `defaults.yaml` until first saved. Why: the owner wanted real task management (priority, categories, repeats, waiting on another task) without a second kind of item or a change to how Today picks work.

## D-20 (2026-11-27): Tasks board and views

The Tasks screen shows tasks as a list, a To do, Doing, Done board or a table. Cards have no manual order: they sort by priority, due date and title, so a drag changes status only. The chosen view and the filters are kept per browser, and the board and table are also canvas widgets. Why: a manual order would be a second thing to maintain beside Today's three, and the filters decide what is worth looking at, not where it sits.

## D-21 (2026-11-27): Time blocks, pacing and closing the day

Actual time is asked for in the evening check-in, not on each tick, so finishing a task never interrupts. The time XO allows on top of a guess is the median of actual over guess for the last 20 finished tasks, clamped to 0.5 to 4, and stays 1.5 until five tasks have an actual time. Overload on Today compares the unfinished picks with the time left before the evening check-in. Why: the owner wanted allowances from their own pace without being asked mid-task.

## D-22 (2026-11-27): Command palette and shortcuts

The palette builds its command list each time it opens, from the screens, check-ins, task views and open tasks, so nothing is listed twice. Single-key shortcuts work only on the Tasks page, never in widgets and never while typing. Ctrl+K works on every screen, but the Tracker screen keeps its own `/` and `?` keys, so the palette leaves those two to it there. Why: one place to reach anything by keyboard without a second shortcut list to maintain, and no clash with keys already in use.

## D-23 (2026-11-27): A Claude agent with memory, a daily review and nudges

One switch in Settings, off by default, turns the agent on. Its daily review and chat may read every kind, so there is no dialog before each call. Instead, Settings shows the exact text the next review would send and a log of every call with its time, tokens and the kinds it read. A monthly token cap stops all calls once reached. The agent's own words appear only on the Insights and Chat screens and in nudges, labelled as Claude's, so the rule that the app does not interpret answers still holds everywhere else. D-15 still governs capture, SMART coaching and review drafts. AI stays last in the D-18 order. Why: the owner wants the agent to learn and notice patterns across everything, and a review that runs on its own cannot wait for a dialog.

## D-24 (2026-11-27): Every keyboard shortcut is configurable

All shortcuts are entries in one registry, `ACTIONS` in `static/js/keymap.js`, and a screen asks `matchKey(scope, event)` for an action id instead of testing keys. The owner's changes live in the settings item as `settings.keys`, so they follow the owner across devices, unlike the look. A key without Ctrl or Alt never fires while typing, and a combo already used in the same scope, or in the global scope against any scope, is refused. OS-wide hotkeys are parked: a PWA cannot register them. Why: the owner wants to choose every key, and one registry keeps the shortcut list, the Tracker keys table and Settings from drifting apart.

## D-25 (2026-11-27): Delete entries in bulk

Settings, My data has a Review and delete entries dialog. It lists every saved entry straight from the server (old done marks and check-ins included), narrows by kind and search, and deletes the ticked ones through `POST /api/items/bulk-delete` after a second tap. A bulk delete is the same soft delete as deleting one entry: the row stays as an empty tombstone and its reminders go. Nothing deletes linked entries (a tracker project's items, a task's done marks). Why: the owner is still testing and wants to clear out entries they no longer need without deleting them one screen at a time.

## D-26 (2026-11-27): Custom fields on every record

The owner defines extra fields per kind of record in Settings, Custom fields. The definitions are one item (`fields`, kind `fields`) and the values sit on each record as `payload.custom`, keyed by the field's id. Removing a field hides its values and leaves them saved. Form fields go in the main part of the form, after the built-in ones. `static/js/customfields.js` owns both, and a new kind that takes custom fields is one entry in `FIELD_KINDS`. Why: the owner wants to track things XO has no field for, without a code change for each one.

## D-27 (2026-11-27): Notes in Markdown

Notes are items of kind `note` (`{ title, body, pinned, custom, created, updated }`), written in Markdown and stored as plain text. The editor (`static/js/mdeditor.js`) is a toolbar over a text area with Write and Preview tabs, and the same editor is the Notes field on a task. `marked` is vendored from npm into `static/vendor/marked` at image build, so there is no CDN (rule 3) and notes render offline. Raw HTML is shown as text and images are shown as links, because XO stores text only (rule 2). Why: the owner wants longer notes with lists and headings, kept next to the tasks, without a second place to keep them.

## D-28 (2026-11-27): Voice capture through the browser's speech service

Dictation uses the browser's own speech recognition (`static/js/voice.js`), which may send the audio to the browser maker's speech service. The owner allowed that; XO saves only the recognised text and never the audio, so rule 2 (text only) now carries that one exception. The microphone button shows only when the browser supports recognition and Settings, Dictation is on. Why: the owner wants to capture thoughts by speaking, and a local model would add a large download for a small gain.

## D-29 (2026-11-27): OS-wide hotkeys parked

A PWA cannot register a hotkey that works while another app has focus, so dictation has no system-wide key. Its in-app key (`global.voice`, Alt+V by default) is configurable like every other shortcut (D-24). Why: nothing in a browser can do better, and a separate desktop helper is not worth building yet.

## D-30 (2026-11-27): NOBBIE's Appearance options in XO

Appearance takes every NOBBIE option XO has an element for, behind a Standard and an Advanced view. Advanced items are hidden in Standard until changed, and then show with a dot (`adv()` in `static/js/views/appearance.js`). What was taken: 151 colour themes in 30 families, a font catalogue of 493 fonts plus a code font, sizes for text roles, light and dark colours per element, spacing, header size, zoom, radius, glass, figure style, and widget and tab colours. What was mapped: NOBBIE's Colourful style is XO's colour strength, NOBBIE's 98 `--nb-*` tokens become 57 XO colour tokens in 12 groups (`COLOUR_GROUPS` in `static/js/boot.js`, one per XO element with its own colour), and NOBBIE's 23 text roles become 18 (`FS_ROLES`, those with no XO text were left out). The screen has six groups: Colour, Text, Layout, Effects, Screens, Share and reset. The look stays on the device (rule 4), so radius is per device, unlike NOBBIE's shared radius. Fonts load on demand and are cached after first use, so a catalogue font chosen offline before first use falls back to system-ui. Look codes are JSON and start `XO2-`; `XO1-` still decodes. Themes export and import as XO's own JSON, and NOBBIE's `ng-colours` export is not read. Options XO has no element for yet are listed by name in `docs/ROADMAP.md`, Future Appearance options. Why: the owner asked for every NOBBIE option, with a Standard and an Advanced view so the common choices stay easy to find.

## D-31 (2026-11-27): Icons from Phosphor and Tabler, and a collapsible side bar

Each screen has an icon from Phosphor (Regular or Fill) or Tabler (outline or filled), as in NOBBIE, with the same value format (`name`, `name:fill`, `tabler/name`, `tabler/name:fill`). The packages are pinned in `tailwind/package.json` (Phosphor 2.1.1, Tabler 3.50.0, both MIT) like the other vendored libraries, and the image build turns them into JSON maps in `static/vendor/icons/` (about 3.8 MB, 0.85 MB gzipped) with `scripts/build_icons.py`. XO has no build step, so the 18 icons the side bar needs at first paint are generated into `static/js/icon-core.js`; any other set loads on first use and the service worker keeps it. Phosphor's thin, light, bold and duotone weights were left out to keep the download small. Choices live in the look's prefs (`icons`, `navIcons`, `sideW`, `side`), so they stay on the device (rule 4). The picker is a native popover (`static/js/iconpicker.js`), opened from Appearance, Screens, Icons, or by right-clicking a screen in the side bar (Shift+right-click keeps the browser's menu). The side bar collapses to icons only and resizes from 180 to 420 px by dragging its edge or with the arrow keys. Why: the owner asked for NOBBIE's icons with a popover to customise them, and a resizable, collapsible side bar.

## D-32 (2026-11-27): Popovers and icon buttons on the canvas

Canvas tools are icon buttons with a label from the text files, and the Widgets list, New canvas and Rename canvas open as popovers beside their button (`openPopover()` in `static/js/popover.js`). The popover rule follows NOBBIE's design guide: a modal dialog is only for a question that needs an answer; a form popover ignores outside clicks; on a phone every popover is modal. Icon buttons are raw chrome outside the Kit choice, so they look the same under every kit. A canvas icon reuses D-31's icon sets and picker (`openIconPicker`). Obligations shows as Duties; the stored kind `obligation` and the route `#/obligations` are unchanged, so saved data and links keep working. Why: one icon language with NOBBIE, and fewer modal interruptions on the canvas.

## D-33 (2026-11-27): Restyle to the design canvas

The screens follow the design canvas: two-column theme tiles with the theme name inside, a tighter shell and vertical rhythm (26 px page titles, 14 px tab labels, spacing scaled by `var(--d)`), and four new controls in `static/js/ui.js`: `tag`, `progress`, `callout` and `linkRow`, each drawn by all three kits. Today shows an offline notice and a first-run notice. The lists, check-ins, My plan, Settings, More and sign-in use the new controls: check-in "What I do instead" and Weekly's guard are callouts, warning signs are a segmented choice, "Today I..." is a list of tick boxes, the check-in list shows done and missed tags over 10 days, My plan has a progress bar and a Go to section choice, the plan card tucks Services into a disclosure, and More has a line under each name. Forms are full-screen sheets on a phone (Cancel on the left, the title centred, Save pinned to the bottom) and a centred modal from 40rem with the same pinned footer; popover forms and non-form dialogs are unchanged. Why: the owner asked to match the design canvas's style, iconography, layout and spacing; features that exist only on the canvas are out of scope. Default icons, used only where the user has not picked their own: Today `tabler/sun`, Diary `tabler/calendar-event`, Tasks `tabler/list-check`, Duties `tabler/scale`, More `tabler/dots`, Look `tabler/palette`, Plan card `tabler/lifebuoy`.

## D-34 (2026-11-27): EasyMDE for every long text box

Every long text box (task notes, appointment notes, plan answers, check-in answers, notes, custom long fields, tracker body and test steps) is an EasyMDE editor with a Tabler toolbar, preview and dictation, and long text shows formatted through `renderMarkdown()`. EasyMDE 2.21.0 is vendored locally like marked: pinned in `tailwind/package.json`, copied by the Dockerfile to `/vendor/easymde` (served as `static/vendor/easymde`), and precached in the `SHELL` list in `static/sw.js`, so it works offline. Three kinds of box stay plain: look codes and theme paste, the daily lines, and the tracker comment and fail-note boxes. TinyMCE was considered and dropped because XO stores no HTML: values stay Markdown strings, so there is no migration, and one-line displays (list rows, search, Today, check-ins, the plan card, custom field rows) use `plainText()` from `static/js/markdown.js` to hide the marks. Why: the owner asked for rich editing in every long box without storing anything but text.

## D-35 (2026-11-28): Background patterns and the Motion setting

Both are ported from NOBBIE and both are per-device look fields in `xo-look` (rule 4), not stored on the canvas item. `look.pattern` is `{ kind, swatch, light, dark, pct, seed }`: `kind` is `none`, `auto` or one of 16 GeoPattern generators; `swatch` is a palette slug (with its step 500 and step 300 copied in, as for widget colours, so it paints before the palette list loads) or empty for the accent; `pct` is 0 to 40 and is applied as group opacity in the SVG; `seed` is made when a kind is first chosen so the drawing is stable. `static/js/pattern.js` lazy-loads GeoPattern 1.2.3 (bundled to one ES module in `static/vendor/geopattern/`), draws a data URI and sets `--xo-pattern` on `<html>`; `app.css` paints it on `body` (the page and the canvas surface), fixed. The last drawing is cached in `localStorage` (`xo-pattern`, keyed on everything it depends on) so a reload paints it before the first frame. A pattern wins over the older background texture; the hint says so, and the texture setting is unchanged.

`look.motion` is `system` (Follow device, the default), `reduce` or `full`. `boot.js` sets `data-xo-motion="still"` or `"full"` on `<html>` and follows the device setting live. Every `prefers-reduced-motion` rule in the CSS is now a `:root[data-xo-motion="still"]` rule, and scripts call `motionStill()` in `util.js`. New entrance motion (dialogs and popovers fade and rise, the screen fades in on a route change, buttons press to 0.97, canvas widgets fade in 40 ms apart, capped at the eighth) uses only `opacity` and `translate`/`transform`, 120 to 240 ms, and is declared under `:root[data-xo-motion="full"]` so nothing runs when still.

## D-36 (2026-11-28): Modules that can be switched on and off

NOBBIE's release control (`feature_gates.py`) is the model: a registry of gateable things and one check before anything renders. In XO each screen is a module, and its id is its route key (`today`, `diary`, `tasks`, `notes`, `obligations`, `routine`, `bills`, `checkin`, `plan`, `tracker`, `canvas`, `appearance`, `settings`), so the nav, palette, shortcuts and routes need no second list. The registry is `static/js/modules.js`; `isOn(id)` is the one gate. State is one item, kind `modules` id `modules`, payload `{ off: [ids] }`, stored on the server so a switch applies on every device (unlike the look, which stays on the device, rule 4). A module that is off leaves the side bar, bottom bar, More, the command palette and its shortcut, Today's blocks and day line, and the canvas Widgets list (a widget already placed is kept in the canvas data and not drawn). Its route lands on Today, or on the first screen left when Today is off. Its reminders stop: `store.save` filters reminder kinds through the gate, and switching a module re-saves its items (`resyncReminders`) so the server's reminders match. The data is kept, and switching the module on again restores everything. Appearance and Settings are core and cannot be switched off. The owner's choices: state on the server, keep data and stop reminders, Bills (not Money) is the module name, and every existing module starts on. Why: the owner wants NOBBIE's module concept, so unfinished or unwanted areas can be hidden without losing data. The Modules tab in Appearance (2.26.0) has one switch per module (a core module's switch is disabled) and a colour per module. Module colours are ordinary colour tokens (`concept-<id>`, group `modules` in `COLOUR_GROUPS`, defaults in `app.css`), so they are per device in `xo-look`, have light and dark values, reset and travel in look codes like any colour; the group is edited on the Modules tab and left out of the Colours accordions. Screen icons in the side bar and bottom bar take the module's colour unless the pref `conceptNav` is off; the screen showing keeps the accent. Not yet built: per-function switches, and module colours on Today blocks and widget titles.

## D-37 (2026-11-28): Function switches inside a module

A module can list functions in `MODULES` (`static/js/modules.js`), each with a full id `<module>.<function>` (`tasks.board`). `isOn('tasks.board')` is false when the function or its module is off, so one check covers both. The `off` list in the `modules` item holds module and function ids together. A function can name reminder kinds (`remind`) and canvas widgets (`widgets`): `tasks.timeblocks` owns `task_block`, `tasks.board` owns the Task board widget, `tasks.table` the Task table widget, and switching one resyncs the module's reminders like a module switch. Tasks has nine: Today's three, Board view, Table view, Subtasks, Repeating tasks, Blocked by, Time blocks, Stale review and Close the day. A function that is off hides its controls and its effect, and keeps its data: a task keeps its subtasks, repeat rule, `blockedBy` list and `at` time, and they return when the function is switched on. Specifics: with Repeating tasks off, finishing a repeating task adds no next one; with Blocked by off, no task counts as waiting and the ready-only filter is hidden; with Stale review off, stale tasks sit in the normal sections; with Close the day off the evening check-in has no shutdown step (the Settings option is unchanged); with Today's three off the Today block, the Pick chip, the list section and the check-in's tomorrow step go. If the chosen view is off the screen shows the list. On the Modules tab a module's functions are an indented list of switches, dimmed while the module is off. Other modules get functions in later commits. Why: the owner wants every part of a module to be switchable, starting with Tasks.

## D-38 (2026-11-28): Today block switches

Each block on Today (`BLOCKS` in `static/js/boot.js`) is a function of the Today module: `today.line`, `today.next`, `today.three`, `today.day`, `today.coming` and `today.plan`. A switch here is for every device (server) and is separate from the per-device show and hide toggles in Appearance, Screens, Today blocks, which stay. A block shows only when its function is on and the per-device toggle allows it; in the Today blocks list a block whose function is off shows as a disabled, unticked switch and keeps its place in the order. `today.three` also needs `tasks.three`, and `today.plan` also needs the Plan module, so the same block can be removed from either side. The blocks' data is untouched. Why: the owner wants every part of a module switchable, and Today is built from these blocks.


## D-39 (2026-11-28): Fluid desktop text

Above 60rem wide, the root font size grows with the viewport: `clamp(1.0625rem, 0.6875rem + 0.3vw, 1.75rem)` times the Text size dial, so 17 px up to about 1920 wide and at most 28 px, and every rem in the app follows. This re-records the Bridge branch's D-9. The Text size dial now sets `--size` (a multiplier) in `boot.js` instead of an inline `font-size`, so the CSS can combine it with the window. A per-device look option `fluid` (`on` default, `off`) sets `data-fluid` on `<html>`; with it off the root stays at 106.25% times the dial, the same as before. The control is "Grow text with the window" in Appearance, Text, Standard. Why: a large monitor at 100% scaling made the app read small, and the owner wants it to look like a laptop on any screen, with a way to opt out.

## D-40 (2026-11-28): Right-split pane

At 60rem wide and up, Settings, Appearance, a check-in (`#/checkin/<type>`), the Look panel and the plan card open as tabs in a pane on the right of the main screen (`static/js/pane.js`). This re-records the Bridge branch's D-10 with a smaller scope: add and edit forms stay popovers (D-32), and the other dialogs (palette, shortcuts, cleanup, manage, tracker, icon picker, reset confirm) are unchanged. `openDialog(title, body, { pane: true, key })` opens a tab instead of a dialog when the pane is in use; only callers that pass `pane` change. A route to Settings, Appearance or a check-in is opened as a tab (keys `page:settings`, `page:appearance`, `page:checkin:<type>`) and the address bar is put back to the main screen's hash, so the main screen is never redrawn or left. The same link again brings its tab forward. Esc does not close a page tab (it would lose a check-in being typed); a form tab (Look, plan card) closes on Esc. Saving a check-in closes its tab. The pane's width is kept on the device in `localStorage` `xo-pane` (rem, 18 to 90) and, like the side bar handle, the drag divides by the Zoom dial. `xo-pane` `{ "off": true }` keeps full screens on a device; the older browser tests set it. Under 60rem there is no pane and every screen is full width as before. Settings in the pane redraws on data changes unless a field in it has focus; check-ins do not, so unsaved answers stay. Why: on a wide window the owner wants to keep Today in view while changing a setting or answering a check-in.

## D-43 (2026-11-28): Diary in columns on wide screens

`.main` is a size container (`container: main / inline-size`, at 60rem and up). When it is 84rem or wider, the Diary (`body[data-view="diary"] #view`) flows its day groups into three columns of at least 26rem, read top to bottom then across; the heading, note and empty message span all columns and a day group does not break across columns. Today and Duties keep their own grids and are not changed. Why: on a very wide window the Diary was one narrow column with most of the screen empty.

## D-41 (2026-11-28): The canvas takes the Bridge board's features

The Canvas gets the features the Bridge branch's board had, and there is no `#/bridge` route and no `board.js`. This re-records the Bridge branch's D-11. A widget can be placed more than once: the first copy keeps the registry id (`bills`) and more are `bills:2`, `bills:3`; `typeOf(id)` in `static/js/widgets.js` gives the registry id and every registry lookup goes through it. A canvas item gains `opts: { <placedId>: { title, ...options } }`, cleaned by `cleanOpts(type, raw)`; options are never stored in `items`, which are overwritten with bare geometry. A registry entry may declare `opts` (bool or choice), `group`, `tools(ctx)` and `tick`; each title bar has an Options tool (a Name field plus one control per option, undoable) and a widget with a custom name shows it. `liveWidget(draw, { tick, root })` redraws on store changes, on a minute or second timer and at midnight, waits while a dialog is open or focus is in a field inside the widget, and pauses while the widget is off screen. The Widgets popover groups rows by `group`, shows a copy count and an Add another button. Taking a widget off keeps its options in `closed`, so ticking it back restores its name. Unticking a widget in Widgets takes every copy off as one undo step. The Bridge's widgets arrive on the Canvas in the next step. Why: the owner wants one place for widgets, with the board's copies, names, options and live ticking.

## D-44 (2026-11-28): Bridge widgets on the canvas

The Bridge branch's 22 content widgets are canvas widgets (`static/js/bridgewidgets.js`, registered in `static/js/widgets.js`). Six Bridge ids collided with a screen widget on main and are renamed: `tasks-list`, `diary-list`, `routine-list`, `bills-list`, `obligations-list` and `checkins-week`. The other 16 keep their Bridge ids (`clock`, `next`, `dayline`, `three`, `coming`, `line`, `nudge`, `week`, `month`, `quick`, `money`, `history`, `plancard`, `launcher`, `body`, `countdown`). A widget draws from the screen's own part (`todayBlocks`, `lineForToday`, `diaryPart`, `routinePart`, `billsPart`, `obligationParts`, `taskSections`, `planCardBody`) and never copies a screen's logic, so a screen change shows in its widget. Each is wrapped in `liveWidget`, so it redraws on store changes, a minute or second timer (the clock only ticks each second with Show seconds on) and at midnight. Module gates: `line`, `next`, `three`, `dayline`, `coming` follow the `today.*` functions (`dayline` is `today.day`); `tasks-list` and `quick` follow tasks; `diary-list` diary; `routine-list` routine; `bills-list` and `money` bills; `obligations-list` obligations; `checkins-week`, `history` and `body` check-ins; `plancard` and `nudge` plan; `clock`, `week`, `month`, `launcher` and `countdown` have no module and are always on. Groups in Widgets: Today (`today`), Time and dates (`time`), Lists (`lists`), Money (`money`), Check-ins (`checkins`), Plan and shortcuts (`plan`), headings under `canvas.groups`. Names stay under `canvas.widgets.<id>` as plain strings like the screen widgets; descriptions are `canvas.about.<id>`, option labels `canvas.opts.<id>.<k>` and widget text `canvas.cw.<id>.*`. Styles are `.cw-*` in `static/canvas.css`. The Bridge's Tasks section toggles (Today's three, Due this week, Everything else) are not kept: `taskSections()` returns one list, so Task list has Add box and Review lists options only. Why: the owner wants the Bridge's widgets on the one canvas, with the screens as their single source.

## D-42 (2026-11-28): Canvas widget styles and layouts

This re-records the Bridge branch's D-12. The look of a widget is per device, in the look (`xo-look`), so it never syncs (rule 4): `wChrome` card, outline, flat or stripe; `wHead` full, slim or none; `wTitleFont` head, body or num; `wInner` hide or show; `wScale` 60 to 150 percent. They are data attributes on `<html>` (`data-w-chrome`, `data-w-head`, `data-w-title-font`, `data-w-inner`) and `--w-scale` (applied as `zoom` on the widget body), styled in `static/canvas.css`, and set in Appearance, Layout, Canvas widgets (only the frame is Standard). `wInner` hides a heading in a widget body that repeats the widget's name (a MutationObserver in `canvas.js` marks it `xo-dup-head`). Per canvas, the saved item gains `float` (GridStack float on, so widgets do not pack upward; a checkbox in Rename) and `phone: { order, hidden }` (placed ids; on a phone the list follows `order`, then reading order, and skips `hidden`; Arrange in the canvas bar shows Up, Down and Hide on each widget and lists hidden ones with Show). Starter layouts live in `STARTERS` in `static/js/canvas.js` and `starter(widthRem, name)` places one in two to six tracks to suit the width; a brand-new first canvas starts from the `default` one and the Starter layout button replaces the current canvas's widgets with it under one undo step. A layout code is `XC1-` and the canvas item as base64url JSON; Rename copies the current canvas's code and pastes one (unknown widget types dropped, geometry clamped, one undo step), keeping the canvas's name, icon and place. `prefs.start` (auto, canvas, today; Appearance, Screens, Opening screen) picks the screen when the address has none: automatic is Today on a phone and the Canvas on a window 120rem or wider once a canvas exists. Why: the owner wants the Bridge board's widget dials, starter set, phone order and sharing on the canvas, per device.

## D-45 (2026-11-28): Ink default and module colours

Ink is the default theme for new looks only: `DEFAULT_LOOK.theme` is `ink`, and `cleanLook` keeps any stored theme, so existing devices do not change. A look code made before this that left the theme out (because it was Foliage) now decodes as Ink. Module hues are the design handoff's (section 3), kept in the existing `--concept-<id>` tokens (dark: same hue, L 0.78, chroma x 0.75), so a hex override on the Modules tab still wins. `--m` is `var(--concept-<id>)` and `--m-soft` is a 16% tint over paper, set on `body[data-view]` and on any `[data-module]` element (canvas widgets, Today day line entries, by their home module; `moduleOfWidget()` in `modules.js`). They apply only while "A colour for each module" is on (`data-concept-nav="on"`); off, everything uses the accent. Only the Next up card is solid; the widget icon chip, chips and the day line times are soft or outline, and overdue stays ochre. `todayColour` (`module` or `ink`, `data-today-colour` on the root) maps Today's and the Canvas's `--m` to the ink. Font weights are `--fw-light/regular/medium/semibold/bold` tokens, plus `--fw-detail` (350) for detail lines so a font change in the type step can set it once. Page title is 28 px, small text 12.75 px.

## D-46 (2026-11-28): Inter Tight and Google Sans Flex as default fonts

New looks use Inter Tight for headings (`head: 'intertight'`) and Google Sans Flex for body text (`body: 'gsflex'`), per the design handoff. Both are SIL Open Font License and are served from `static/fonts/` (`inter-tight.woff2`, `google-sans-flex.woff2`, licences beside them), so XO works offline and rule 3 holds. Google Sans Flex is the Latin subset of the variable font from the Google Fonts CDN, downloaded once at build time (wght 100 to 1000), so the 300 weight exists and `--fw-detail` stays 350. Atkinson Hyperlegible Next stays in the font list and in the service worker shell. Stored looks keep their fonts; only `DEFAULT_LOOK` and the `:root` fallbacks change. Why: the handoff design is set in these two typefaces.

## D-47 (2026-11-28): New controls from the design handoff

Five `ui.js` controls, each drawn for xo, daisy and wa, taking the module colour `--m` (and `--m-soft`) when inside a module and the accent otherwise. `tickBox({ checked, label, showLabel, onchange })` is a round checkbox (done or not done: task, routine and bill rows, check-in items). `playRing({ label, progress, onclick })` is a round play button with a progress ring, `.progress` 0 to 1 (start a timed sitting: Today's Next up and task rows). `stepScale({ label, steps, value, onchange })` is a filled stepped scale in one `role="slider"` stop with Left, Right, Home and End keys, replacing sliders (Appearance sizes and dials). `menu({ label, items })` is a three-dot button opening a small list with roving focus, Escape returning focus to the button (several secondary actions on a row, card or widget). `plainLink(label, { href, onclick })` is a text link or button (minor actions such as Skip or Not now). `optionCards` take a `sample` as a node or a function returning one, so Appearance can draw the corner of the look inside a picture option. Why: the handoff's section 5 picks one control per job, and a `ui.js` control keeps the kit switch restyling every screen. Switch, segmented control, drop-down, progress bar and row-with-chevron already exist and are reused.

## D-48 (2026-11-28): Screens use the new controls

Each screen moves onto the D-47 controls by the design handoff's section 5 mapping, in batches B4a to B4f: done or not done is a `tickBox`, starting a timed sitting is a `playRing`, opening something is a whole-row `linkRow`, several secondary actions are one `menu`, minor actions are a `plainLink`, and a place with nothing to press is an auto-save line. A worded button stays only for the single main action on a card. Wording stays in YAML and every `isOn` gate and `*Part()` function keeps its signature, so canvas widgets follow their screen. Why: one control per job, restyled by the kit switch. B4a: Today. On Coming up a bill's tick box marks it paid (it is the row's done state) and the row beside it opens the bill; a done check-in keeps its Done tag as a link. B4b: Diary and Routine. Routine rows have no done state on that screen (the dots show the last seven days), so only the row link applies; an appointment's calendar link moves into a menu. B4c: Tasks. Pick stays a small worded button on list rows and board cards because it is the row's one main action; the other row actions go into one menu. B4d: Duties and Bills. A bill's tick box marks it paid; bills, conditions and reporting records open their form from the whole row. No row there has a second action, so none gets a menu. B4e: Check-ins and My plan. A play ring starts each check-in and past check-ins are link rows; the check-in questions have no slider, so no stepped scale; the "what I did" choices are tick boxes; plan boxes autosave, so the plan shows the auto-save line, and Switch plan version and Edit my plan are plain links. B4f: Settings and Appearance. Every slider is a stepped scale with a Back to default link and, for size, zoom, spacing, chrome and widget scale, preset chips; a stored value between two steps shows the nearest step and its exact figure and is never rewritten. On and off settings are switches, Settings shows the auto-save line, and the data actions, a saved theme's actions and the theme export and import tools are three-dot menus. Colour overrides stay native colour inputs.

## D-49 (2026-11-28): The Bridge as a canvas starter layout

The Bridge (design handoff section 6) is a Starter layout, not a screen. `STARTERS.bridge` in `static/js/canvas.js` places nine columns left to right: Today, Tasks (two tracks wide), Diary (two wide), Routine, Duties, Bills, Check-ins, My plan, and a last column of Scratch pad, Timer and Notes (two wide). The 24 grid columns are twelve tracks of two, so a single column is about one phone wide at 5K and column bottoms stay ragged on purpose. Below 3200 px (a board width in pixels, so the text size does not move it) the Bridge flows like the default starter, so a chosen Bridge never squeezes columns narrower than a phone. The Starter layout button is a menu (Default, Bridge (very wide screens)), both under the `reset_layout` undo step; a brand-new first canvas on a window 3840 px or wider starts on the Bridge. Workbook, Life story and Outputs are parked (O12): XO has no data for them yet, so the last column holds Scratch pad, Timer and Notes. The catalogue adds 17 widgets in `static/js/morewidgets.js`, each drawn from a screen part or the store. Scratch pad is the note `note:scratch` (kind `note`), saved silently as you type. Board and Focus is a segmented control on the canvas bar, kept per device in `xo-canvas-mode`; Focus uses the existing Zoom (the widget last clicked, or the first). Appearance and Settings show a dot in the side bar while the pane is available (`paneOn()`), with a title that says they open in the side pane. Why: the handoff puts the Bridge on one 5K window made of the same widgets, so it needs no second layout engine.

## D-50 (2026-11-28): Phone screens in pattern C

Below 40rem each screen follows the design handoff's section 7 (pattern C), built in batches B6a onward: a view switch top right where the screen has more than one view, a single scrolling row of chips under the header, one lead card (solid `--m` only for Today's Next up, `--m-soft` elsewhere), the other sections as `disclosure` cards (closed except the first), and a round Add button (FAB) that opens a bottom sheet with tabs. `fabSheet({ label, icon, tabs: [{ key, label, body: ({ close }) => node }] })` in `static/js/sheet.js` builds the FAB and sheet once for every screen: the FAB goes into `document.body` (so a transformed `#view` cannot move it), is shown only below 40rem, and the sheet is a modal dialog (97% opaque `--surface` with blur, Esc, scrim, Close button and a drag-down handle close it; focus moves in and returns to the FAB). A screen exports `leave = dropFab` so the FAB goes with it. The layout lives in each view's `render` (Today re-renders when the window crosses 40rem); the `*Part()` functions and `todayBlocks()` keep their signatures and desktop output, so canvas widgets are unchanged. Today: the day stays open as the main list, Today's three, Coming up and the plan nudge fold up (the first present one open, state kept while the screen redraws), the chips scroll to a section and open it, and the sheet tabs are Add (new task, appointment, bill, routine item, through the existing forms) and Check in (a play ring for morning, evening and weekly). Why: one phone layout for every screen, and one helper so the FAB and sheet behave the same everywhere. Diary: Agenda or Week switch (Week is the next seven days), chips jump to the first day in Today, Tomorrow, This week or Later (greyed when empty), the next appointment from now is the lead card in `--m-soft`, other days fold up (first open), Past folds up at the end, and the sheet tabs are New appointment (a button that opens the existing appointment form) and Copy (Copy to Google Calendar for the lead appointment). Tasks: List, Board or Table switch (Table keeps its sideways scroll), one filter ribbon (Categories, Focus I have now, Where I am, custom filters, Ready only; each chip a toggle, group names as small separators), Do this now as the lead card (first open task of Today's three, else the doing or top ready task, with Start or Pick), the list sections and the Board lanes as fold-ups (first open), and the quick add moved into the sheet, whose Category and Right now tabs share one draft and add through `quickTask()` (chosen chips are merged with what the line itself names). Duties: no view switch; chips jump to Court dates, To do for court, Conditions and Reporting record (opening the fold); the next court date is the lead card (date, time, where, notes as what to bring, later court dates listed under it, the existing empty wording when none); the other three sections fold up with the first open; the sheet tabs are Court date, Condition and Record, each a button that opens its existing form. Bills: no view switch; the chips are single-select filters (Due this week, Due this month, Paid by hand, Automatic) that narrow the fold-ups, because the open bills carry a due date and an autopay flag; the lead card shows the next 30 days total and the next bill with its tick box; Due soon (overdue to 6 days), Later and Paid recently (paid in the last 30 days, from `lastPaid`) fold up with the first open; the sheet tabs are New bill and Totals (7 day, 30 day and by-hand totals as plain text). Diary: the Add appointment button sits on its own row below the Agenda or Week switch on the phone. Check-ins, My plan, Routine and More: Check-ins landing has chips (Morning, Evening, Weekly, History), the check-in due now (morning before noon, evening after) as the lead card with a play ring, and the other check-ins and the last ten days folded up (first open); inside a check-in below 40rem the form's `.question` and `.shutdown` blocks become steps (one visible at a time, a progress bar, Back and Next plain links, Save check-in only on the last), toggled by `hidden` on the same DOM so every answer stays in one form state, with no FAB, and only on the Check-ins screen itself (canvas widgets keep the full form). My plan: a chip per section jumps to and opens its fold-up, the lead card is the next box to write (its play ring opens the section and focuses the editor), the sections fold up with the next box's section open, and the sheet tabs are Plan card (`planCardBody()`) and Sections. Routine: Morning (before noon), Afternoon (noon to 5 pm) and Evening chips jump to their fold-ups, the lead card is the next active item not yet ticked today (the first still to do if all are past) with its tick box, and the sheet has New routine item. More: each row's icon takes its module colour. `watchPhone`, `jump` and `PHONE` are now exported from `lists.js`.

## D-51 (2026-11-29): Every device moves onto design 2 once

The owner asked for every device to show the new design. Looks live only in `localStorage` (rule 4), so the server cannot move them. A one-time migration in `boot.js` `cleanState` moves each saved look with a state version below 2 onto the new design: Ink theme, Google Sans Flex for body text, Inter Tight for headings, base size auto and Grow text off. Schedules, my themes and preferences are kept. This supersedes "existing devices do not change" in D-45, and the font rule in D-46 for stored looks. Body text is 13 px on a desktop (a fine pointer and 40rem or wider) and 16 px otherwise; every size is a rem ratio to it. Grow text is off by default and, when on, grows to 1.5 times the base at 5120 px wide. Why: the handoff design is set in these typefaces and sizes, and one device should not look different from the rest.

## D-52 (2026-11-29): One Text styles table

Each kind of text has its own size, weight, line spacing and letter spacing. The 19 roles are in `TYPE_ROLES` in `static/js/boot.js` and listed in `docs/design/type-roles.md`. Sizes are ratios to the base. The All text row shifts weight and letter spacing and multiplies line spacing for every kind. The table has one row per kind and the four controls as column headers, instead of four controls per kind. Under 36rem the table becomes a summary per row that opens on tap. Why: one place to compare every kind of text, and fewer controls on screen.

## D-53 (2026-11-29): A more compact layout

The owner asked for less padding and margin. Padding, margins and gaps follow the Spacing setting (`--d`). The default is 0.8 and the presets are Compact 0.65, Regular 0.8, Comfortable 1 and Large 1.2. A one-time migration (state version 3) moves saved looks with spacing exactly 1 to 0.8; other spacing values are kept. Tap targets stay 2.5rem, which is 32.5 px at the 13 px desktop base and 40 px on phones. The browser tests compare tap targets with the live root size. Why: denser screens, with tap targets still meeting the 2.5rem rule.

## D-54 (2026-11-29): Segmented toggles are content-width with equal segments

A segmented control sizes to its labels and gives every segment the same width, in the xo, daisy and wa kits alike. Why: stretched toggles looked different in each kit and made short choices such as Board and Focus fill the row.

## D-55 (2026-11-29): Rich tooltips replace native titles

`static/js/tip.js` draws a tooltip from `title`, `data-tip-title`, `data-tip` and `aria-keyshortcuts`, with wording in `content/text/tips.yaml`. Appearance, Tooltips: Plain turns them off and leaves the browser's own. Why: native titles are slow, cannot show a shortcut beside the name, and cannot be styled with the tokens.

## D-56 (2026-11-29): Settings shows one tree node at a time

Settings is a tree of sections (Daily, Check-ins, Typing and keys, Records, My data) shown one at a time, with Notifications last, and a drop-down when the pane is narrow. Why: one long page was hard to scan, and the tree helper (`static/js/tree.js`) already gave keyboard and filter behaviour for free.

## D-57 (2026-11-29): A third font for subheadings and tighter small text

Subheadings get their own font (look key `sub`) and a Subheadings text style. Section headings grow to 1.125rem so they read larger than body text, and label, small, nav and tiny text get tighter line spacing. Why: headings and body text were too close in size, and small text wasted height at the compact spacing.

## D-58 (2026-11-29): The task form is in icon tabs

The task form splits into Task, Steps, When, Effort, Links and Notes tabs, and More options is gone from it. Why: one long form hid the fields people look for, and a tab per job keeps each sitting short.

## D-59 (2026-11-29): Colourful mode is a device-only look value with five parts

`colourful` and `cf` live in the look in `localStorage` (rule 4), so they never sync. The five parts are widget title bars, borders, icons and lines, headings, and backgrounds, each with a strength and an opacity. Why: module colours are a matter of taste per device, and separate parts let the owner colour only what helps.

## D-60 (2026-11-29): Screen names live in the synced settings item

A renamed screen is stored as `screenNames` in the `settings` item and read through `static/js/names.js`. Canvas names already sync with the canvas. Why: a name is content, not appearance, so rule 4 does not apply and every device should show the same one.

## D-61 (2026-11-29): Popovers remember their size per popover on this device

A resizable popover stores its size under its own key in the browser, never synced, and the phone sheet is never resizable. Why: a wide Widgets list and a narrow Look panel want different sizes, and a size is a preference for one screen.

## D-62 (2026-11-29): Segmented toggles draw one 1px stroke, the group clips the ends

A segmented toggle draws a single 1px stroke around the group, and the group clips the end segments to its rounded corners, instead of each segment drawing its own border. Why: adjacent borders doubled up to 2px between segments and the corners showed gaps in some kits. Phase 2 of batch 3 renumbers its decisions from D-67.

## D-63 (2026-11-29): The command palette is a non-modal popover, and modal dialogs are only for questions, warnings and errors

The palette opens centred near the top (`place: 'top'` in `openPopover`) and groups its commands: Go to, Check-ins, Show tasks as, Tasks, Notes, Add a task. A modal dialog is kept for a question that needs an answer, a warning or an error. Why: a modal palette hid the screen it was about to change, and a popover keeps the page in view. Phase 2 of batch 3 renumbers its decisions from D-67.

## D-64 (2026-11-29): Task priority is a traffic light on every task

Priority shows as a coloured dot on every task: high red, normal amber, low green. Why: a colour is read faster than the word, and the same three colours on the list, board and table make the order consistent. Phase 2 of batch 3 renumbers its decisions from D-67.

## D-65 (2026-11-29): Task filters are one row, and the phone follows design B

The filters sit on one row: Categories with counts, Focus, and Where as a single choice with Anywhere first. With more than 5 places, Where keeps multi-select chips. A category count is the open tasks that match every other filter. On a phone, Tasks follows design B: the chip ribbon, the lead card, the folds and the add sheet are gone; adding is the add box at the top. Why: one row saves height and the counts show where the tasks are, and the phone needs the first task and the add box without scrolling. Phase 2 of batch 3 renumbers its decisions from D-67.

## D-66 (2026-11-29): The task board and table use the full main width, the list keeps 44rem

The board and the table fill the main width, and the list stays at 44rem. Why: columns and table cells need the room, while a list line reads best at a narrower measure. Phase 2 of batch 3 renumbers its decisions from D-67.

## D-67 (2026-11-29): The side split is always on screen on wide windows

On a wide window the side split is always shown. When it is empty or minimised it is a 3.25rem strip of tab icons, plus launchers for Settings and Appearance. Minimise is saved; maximise is not. `` ` `` shows or minimises it and `a` maximises or restores it. Why: a split that vanishes has to be found again, and a strip keeps the tabs one click away. A maximised split saved across a reload would hide the screen the owner came to use.

## D-68 (2026-11-29): Messages and mute rules live on this device only

Messages and mute rules are kept in IndexedDB (`xo`, `kv`): the last 200 messages for 30 days. Reminders join the history from the service worker. Snooze is a timed mute (15 minutes, an hour, until tomorrow 8:00 am, always), and for a reminder it also snoozes the reminder itself. Toasts stack up to 4, merge repeats and sit where the owner chooses (Appearance, "Where messages appear"). Why: a message is about this device at this moment, so syncing it would add a new item kind and a retention rule for little gain. Snoozing a reminder as well as muting it means the snooze does what it says.

## D-69 (2026-11-29): New task projects and tracker labels ask before joining their list

A new task project or tracker label asks first, with Add to the list, Just this once and Cancel. Task categories stay chips. Why: a typo should not become a permanent entry in a pick list. Categories are a small fixed set edited in Settings, so a question there would only slow the owner down.

## D-70 (2026-11-29): Note folders are a path string on the note

A note's folder is a path string on the note (`Court/Questions`), and notes are shown as a tree. A new folder needs no question. Why: a path on the note needs no extra item kind, and a folder with no notes simply does not exist. Unlike a project label, a folder is cheap to rename and carries no meaning beyond the grouping.

## D-71 (2026-11-30): Colours are picked with Pickr in every kit

Colours are picked with Pickr 1.10.3 (MIT, vendored) in every kit and may carry alpha (#rrggbbaa). Why: one picker with alpha and swatches everywhere, the same one NOBBIE uses.

## D-72 (2026-11-30): Shortcuts are stored per widget copy on the canvas

Shortcuts are stored per widget copy on the canvas. Why: copies can hold different sets, and canvases already sync.

## D-73 (2026-11-30): Side bar order and hidden items are kept per device

Side bar order and hidden items are kept per device with the look. Why: a phone and a desktop want different side bars.

## D-74 (2026-11-30): The wordmark travels in look codes

The wordmark is part of the look, so it travels in look codes. Why: it is appearance, and appearance never leaves the device.

## D-75 (2026-11-30): Clock lines use strftime(3) patterns with three XO extras

Clock lines use strftime(3) patterns with three XO extras (%Q, %J, %K). Why: the owner asked for strftime, and the extras cover the year facts.

## D-76 (2026-11-30): Chips have one look in every kit, tinted by check-in group

`chip()` builds the XO chip in every kit, a soft fill with no outline, and chips from a grouped check-in list take their group's hue: green positive, yellow neutral, amber negative. Why: the kit chips looked like buttons, and the owner asked for hue by group. Ungrouped lists stay plain so the app does not judge an answer.

## D-77 (2026-11-30): Chip style and colour are Appearance options

`look.chips` holds `style` (soft, dot, underline, pill; default soft, the D-76 look) and `colour` (off by default). The style sets `data-chip-style` and the colour sets `data-chip-colour` on `<html>`. `chip()` takes a `kind` (prio, tag, place, focus, status, label, filter, other) and with Colourful chips on each kind takes its own hue, offset from the accent hue, with four tints so neighbours differ. Check-in group tones and priority colours keep their own hues. Why: the owner likes dials, and one chip look did not suit every theme. The preference stays on the device with the rest of the look.

## D-78 (2026-11-30): The Canvas switcher is the helm, with the tab row kept as a choice

The owner asked for something other than a tab row for the canvases and chose the helm from four sketches (deck plans, helm title, signal pennants, card fan). One name with arrows and dots keeps the bar the same length however many canvases there are, and the chooser shows each canvas as a plan of its widgets, so a canvas is recognised by its shape. The dots are the ARIA tablist, so the keys and the screen reader behaviour of the tab row carry over, and the tab colours reach the helm through the same `.xo-tab` hook. The tab row stays as Appearance, Canvas switcher: Tabs (`cvNav`), per device like the rest of the look.

## D-79 (2026-11-30): A widget's own look lives in its options

Per-widget overrides of background, opacity, blur, frame, title bar, title font and screen heading are stored in `opts.look` on the placed widget (cleaned by `cleanWidgetLook()` in `static/js/widgets.js`) and painted as `data-own-*` attributes and `--own-bg`/`--own-blur` on `.xo-w`. Unset keys follow Appearance. Why: the owner wanted each widget to override Appearance, and the canvas already saves per-widget options with the canvas, so the override travels with the layout. Each Appearance rule skips a widget that has its own value, and a twin rule applies the widget's value.

## D-80 (2026-11-30): The date calculator treats times as UTC wall-clock

At precisions finer than a date, the Date calculator reads From and To as wall-clock times with no time zone, and does its arithmetic in UTC, so a daylight saving change never adds or removes an hour. Microseconds are kept as a remainder beside epoch milliseconds, and the total is a BigInt string. Why: the owner asked for precision down to microseconds, and a gap between two clock readings is what people expect to see; time zones would make the same two readings give different answers on different devices.

## D-81 (2026-11-30): Tooltips sit above the pointer

A tooltip opened by the mouse or pen is placed with its bottom edge a set gap above the pointer, centred on it, and drops below only when there is no room at the top. A tooltip opened by keyboard focus sits above its control. The gap is `prefs.tipGap` (0 to 384 px, default 16). Why: the owner found the pointer covering tooltips placed below the control; above the pointer keeps the text in view wherever the control is.

## D-82 (2026-11-30): Named looks and wordmark shapes are saved on the server

The active look still lives on the device in `localStorage` (`xo-look`) and is not synced. A look the owner saves by name is an item of kind `look` (`look:<uid>`, payload `{ name, device, saved, look, prefs }`), and a saved wordmark shape is kind `mark_shape`. `state.myThemes` is only a cache of the saved looks for the theme grid, refreshed from the store. Nothing is migrated: old device-only themes and old preset wordmark shapes are dropped. CLAUDE.md rule 4 is narrowed to match. Why: the owner wants to make a look on one device and use it on another, and to pick Desktop, Mobile, Tablet or Other when saving. The live look stays per device so a phone and a desktop can differ.

## D-83 (2026-11-30): Canvas layouts are saved on the server as kind layout

A layout the owner saves from the canvas bar's Layouts button is an item of kind `layout` (`layout:<uid>`, payload `{ name, saved, canvas }`), where `canvas` is the whole canvas (widgets, places, sizes, names and options, closed and rolled widgets, the phone order and hidden list, float, and the canvas name, icon and look) without its `order`. The owner asked to save and load layouts and to carry the name and icon, and saved layouts sync to every device like named looks (D-82). Load here replaces the open canvas and is one undo step; New canvas never overwrites anything. The starter layouts moved into the Layouts popover and the Starter layout menu is gone. Every load, from an item or a layout code, passes `cleanLayout()` in `static/js/canvas.js`, so a bad item cannot put a bad value on the board.

## D-84 (2026-11-30): Saves to one item go one after another

`save()` in `static/js/store.js` keeps the last save promise per item id and starts the next save to that id only when it has settled, for every kind in the app. Several quick whole-item saves (the Settings fields editor sends up to four in a few milliseconds) could reach the server out of order, so an older payload won and a custom field lost its options. The tracker already queued its saves per id (`updateItem` in `static/js/tracker/model.js`); this moves the same rule into the store. A failed save still rejects to its caller and does not block the next one.

## D-85 (2026-11-30): D-48 is complete

The app shell and sign-in now build their buttons, fields and links with `static/js/ui.js`. Three kinds of control stay as their own elements: tab strips (`role=tab` buttons in `pane.js`, `sheet.js`, `tabs.js`, `helm.js` and the `.form-tab` strip in `util.js`), the sheet Cancel button (`.sheet-cancel`) and the icon field button (`.xo-iconfield-btn`). `ui.js` has no tab control, and these look the same in every kit, so moving them would add a control without changing what the owner sees.

## D-86 (2026-12-01): Check-in layout follows the check-in's own width (container queries); stepper is a setting

Check-ins open as pane tabs and canvas widgets, so the window width says nothing about the space they have. The layout reads the width of the check-in itself (container `ci` on `.checkin-host`; a container cannot query itself, so the query sits on a wrapper). The one-question-at-a-time stepper was phone only; it is now Settings `checkinSteps`: `auto` (below 640 px, the old behaviour and the default), `always`, `never`. A missing value reads as `auto`, so no data changes. The new `pager()` in `ui.js` is generic so other long lists can reuse it.

## D-87 (2026-12-01): Image builds run in their own BuildKit container and take turns

dockerd 29.6.0 crashed on 2026-11-30 inside its built-in BuildKit while several image builds ran at once, and took every container down with it. Builds now run in a `docker-container` buildx builder, `xo-builder`, pinned in the Makefile through `BUILDX_BUILDER` and also set as the host default, so a build-engine crash kills only that container. Every build target also takes `flock /tmp/xo-build.lock` (30 minute wait), so parallel test lanes and worktrees build one at a time while their tests still run side by side. Cost: the new builder started with an empty cache, and compose now loads each built image into the daemon, which adds a few seconds per build.

## D-88 (2026-12-01): Build order and scope after the triage

The owner stepped through every item in HANDOFF and the roadmap and set the order. Batch 1: polish (small items first), export and import, the routine re-nudge, GTD core (section 5), KPI tiles and the launcher, and Appearance updating in place last, with a deploy at the end. Next week the owner picks from nightly backup, offline edits, the "Partner" flake, canvas undo after a reload, manual board card order, tracker items and views in the tree, subtasks as full tasks and Maximal mode. After that, one plan session each, in order: 1 Workbook, 7 People and life admin, 3 Life story, 2 Outputs, 4 Register, 6 Health and mood, 9 Goals and reviews, 10 Money, 11 Google Calendar, 12a, 12b. Parked, not to be prompted again: change history, Alembic, password change, the Google Drive copy of backups, section 8 Legal and sessions, help icons, filter zoom and JSON size, the Discover page, the record tabs limit, three more Canvas switcher sketches, board drag on a phone, task Categories through the label picker, synced message history, saving the date calculator's inputs. Effort as a slider is dropped. Why: the token budget for the week is nearly spent, so low-priority items wait; GTD comes early because capture feeds every later section (Life story, Register, Goals all start from something captured); the later sections keep the order of D-18 with People and life admin ahead of Life story because Life story reads `person`.

## D-89 (2026-12-01): Icon overrides: per device for widgets and kinds, synced for task labels

Widget, entry-kind, check-in and Today block icon overrides live in the look's `prefs.icons` under `w:<widget>` and `k:<kind or block>` keys, per device like the screen icons. Category, place, context and area icons live in `taskmeta` and sync, because they belong to the data. Why: icons that dress the screen are a look choice; icons on labels the owner defines travel with the labels.

## D-90 (2026-12-01): Saved colour swatches sync to the account

Swatches saved from a colour field are kept as the item `swatches` (kind `swatches`, newest first, at most 24), so every device shows them. Recent colours (the last 8) stay on the device. Why: the owner chose this (2026-12-01); it follows D-82, which put named looks and wordmark shapes on the server.

## D-91 (2026-12-01): Month colours, per device, seasons by default

Each month has a colour (`--month-1` to `--month-12`) from one of three sources: Seasons (southern hemisphere hues, the default), a theme's accent hue stepped 30 degrees a month, or twelve colours chosen by hand. It lives in the look (`look.months`), so it stays on the device. Lightness is fixed per scheme so text stays readable. Why: the owner asked for all three sources with Seasons first (2026-12-01).

## D-92 (2026-12-01): Row menus order by use, nav right-click opens a menu

Right-click, a 550 ms long-press, Shift+F10 or the menu key opens a row menu on tasks, Diary, Routine, Expenses, Duties, Coming up and tracker rows, and on nav links. Items are ordered by how often they were used on this device (`xo-menu-use`), switchable in Appearance, Effects. On a nav link the menu replaces the old right-click icon picker (Change icon is one entry). Why: the owner asked for order by use by default (2026-12-01); one menu on every row is easier to learn than a second gesture.

## D-93 (2026-12-01): Import keeps two copies first and never hard-deletes

Before an import writes anything, the browser downloads the current data as JSON and the server writes every current item, deleted ones included, to a snapshot file in `./backups/snapshots` (mounted at `/srv/xo/backups`); if the snapshot cannot be written, nothing changes. Merge adds missing items and replaces one only when the file's copy is newer. Replace tombstones items missing from the file instead of deleting them, and needs REPLACE typed. Reminders are rebuilt by re-saving each reminder kind. Why: the owner asked for both copies (2026-12-01); a mistaken replace must be recoverable.

## D-94 (2026-12-01): Routine reminders skip once ticked; re-nudge per routine

The scheduler does not send a `routine` or `routine_nudge` reminder when the routine already has a tick for the reminder's own local day; the repeat still moves on. A routine can send a second reminder (`routine_nudge`) some minutes after its time: Settings holds the default (off, 20 minutes) and each routine can follow it, turn it on or turn it off, with its own minutes (5 to 180). Why: the owner asked for a per-item re-nudge with a Settings default, and a reminder for something already done is noise (2026-12-01).

## D-95 (2026-12-01): GTD contexts are their own field; areas are an editable list

Contexts (+word in quick add) are a separate list from places (@word), seeded Phone, Home, Computer, Out, Work, Errands, Anywhere. Areas are an editable list seeded Work, Health, Home, People, Learning, and each project can belong to one (`taskmeta.projectAreas`); goals slot in between with section 9. Tasks marked Someday or hidden until a later date drop out of every open-task list. A Waiting for task with a chase date reminds at 09:00 that day. Why: the owner chose a separate field and an editable seeded list (2026-12-01); places are where you are, contexts are what you need.

## D-96 (2026-12-01): Appearance updates in place for value controls, rebuilds for the rest

Value controls in Appearance (most dials on release, the colour token fields, and the popover and menu-order switches) change the look without rebuilding the screen: only the changed marks, counts and Undo refresh. Controls with dependants (preset chips, segmented choices, most switches, theme and family swatches, My looks, scheduled looks, the wordmark editor) still rebuild. A probe build checks the changed marks and falls back to a full rebuild if the controls no longer match. Why: the owner asked for dials, colours and switches first, with the rest allowed to rebuild (2026-12-01); a small whitelist avoids missing a dependency.

## D-97 (2026-12-01): Ribbon is a fourth kit

Ribbon is a fourth kit, styled after the Bridge design boards. It builds the xo DOM and restyles it from `static/kit-ribbon.css`, scoped to `:root[data-kit="ribbon"]`. It is appended to `CHOICES.kit` so old XO1 codes still decode. Toned chips keep their tone (the kit's chip fill skips `[data-tone]`).

## D-98 (2026-12-01): Bridge structure in every kit, with a switch

Structure from the Bridge design is in every kit: chips and folds carry an icon and a count, fold rows an icon tile, and each phone screen a `leadCard()`. The kit decides how it looks. A per-device choice, Ribbon layout in other kits (`layout2`, on by default), turns the structure off for xo, daisy and wa; the Ribbon kit always has it.

## D-99 (2026-12-02): My plan has a phone Card view

My plan on the phone has a Card view: the owner's own answers, one per line, grouped as on the plan card, with call buttons for numbers. It shows the words as written (list markers and blank lines dropped, nothing reworded). It applies with the Ribbon layout below 40rem; the choice between Card and Edit is kept on the device.

## D-100 (2026-12-02): More is a card grid; the phone top bar is a look choice

More is a card grid with a live status line per screen in every kit, grouped Every day, Recovery and This phone. The phone top bar is a look choice (`phoneTop`: auto, show, hide); Automatic hides it in the Ribbon kit only. Because hiding the top bar also hides its plan card, capture, messages and look buttons, the More page keeps a way to each of them.

## D-101 (2026-12-02): Tasks C3 in the Ribbon kit only

In the Ribbon kit, Tasks on the phone follows design C3 (a Right now filter sheet with a summary pill, a Do this now lead, three slots for today). The other kits keep design B (D-65). The lead is the first Doing task, else the first Ready one.

## D-102 (2026-12-02): D-84 is reopened: the "Who"/"Partner" flake is not fixed

D-84 queued saves per item, and the e2e_extras custom field check passed after it. The same check still failed on 2026-12-01 in two runs: the "Who" field saved with no options. The store held `Me,Partner` after `wait_for_function`, and the next read showed `[]`, so a later save or reload writes stale definitions. The per-item queue does not cover that path. D-84 is reopened until the stale write is found: check `fieldsEditor()` in `static/js/views/settings.js` and `store.load()` in `static/js/app.js`. The test stays as it is; the fix is a code change with its own decision entry.

## D-103 (2026-12-02): Edit forms open in the page on wide windows

On a desktop window whose main column is at least 90rem wide, an edit form opens in a detail column inside the page (`aside#detail`, `static/js/detail.js`), beside the screen, instead of a popover over it. A per-device look choice, Edit forms open (`formAt`: `page`, `popover`; default `page`), turns it off. A narrower window falls back to the popover, and phones keep the `openDialog` sheet. Opening a second form in the page closes the first without asking. Why: the owner asked for forms in the empty space before the right split on 1080p and wider screens (2026-12-02), with an option to keep the popover.

## D-107 (2026-12-02): Claude in XO, with model, effort and cost chosen by the owner

The owner overrides the principle that the app does not write the owner's words, for Claude's drafts and polish only: nothing is the owner's until accepted, and the record that it began as a draft is kept. Calls run on the server with the key in `.env`, as background jobs, so the roughly 100-second proxy limits never cut a reply. Settings holds the model and effort for questions and for writing (Opus 5.5 at high by default), a monthly limit ($50), the Console balance and its date, and a cost table per model and effort. The table is estimated until three calls at a setting are logged, then measured. Prices are fetched from the Anthropic pricing page when the copy is over 7 days old, with built-in prices as the fallback. Every call is logged in `ai_log:<YYYY-MM>`. Phase B adds a chat to each module, which files results and off-topic notes as marked drafts. The Relapse Prevention Plan moves to the GLM app, and XO's My plan will be replaced by its RP section (Phase W).

Why: the owner wants Claude's help across XO and wants to choose the model and effort with the cost in view.

Commits 596a29f and the Phase A plan say D-103 for this decision; D-103 is the wide-window edit form entry, and those references mean this entry.

## D-104 (2026-12-02): The owner's lists are lookup items

Any list of the owner's values that the code does not branch on (a select, combo or chip set) is one item of kind `lkp`, id `lkp_<name>`, payload `{ rows: [{ id, name, icon, group, active }] }` in screen order, with an entry in `LKP` in `static/js/lkp.js`. Settings, Lists edits every list in one place (`lkpEditor()` in `static/js/lkpeditor.js`), and a select field with `lkp: '<name>'` offers Edit this list. The first lists are routine types and the three check-in chip lists; the YAML lists stay as the seed and older `settings.lookups` rows as a read fallback. An entry in use cannot be deleted; unticking In use hides it and saved entries keep their name. Lists the code branches on (repeats, priority, energy, nudges, schedules) stay fixed in YAML. Routine rows take their icon from the routine type. Why: the owner asked for every combobox or list to live in an editable lookup table, starting with `lkp_routine_type` (2026-12-02).

## D-105 (2026-12-02): Notes share the task tag list

Notes carry `tags: []`, ids from the same `lkp_task_tag` list the tasks use, so there is one tagging system. The note editor shows the tags as chips like the task form, with Edit tags opening the list editor; there is no typing a new tag in the note. The Notes list filters by tag (any match, kept on the device in `xo-notes-tags`), and search matches tag names. Why: the owner asked for note tags and for one tagging system (2026-12-02).

## D-106 (2026-12-02): Side widgets live in the right split when no tab is open

The right split shows the owner's side widgets (`static/js/dock.js`) whenever no tab is open: any canvas widget, placed on a 6-column grid, beside every screen and canvas. Opening a tab hides them; closing the last tab brings them back. With no tabs the split can be maximised to take the whole row; minimised it is the icon strip as before. The layout is one account-wide item (kind `dock`, id `dock`), so it syncs. The side widgets have their own look, separate from canvas widgets: a colour set (the app's, any theme or family theme), a background colour and a pattern; the colour set recolours only the widgets inside the split. Phones do not show them. Why: the owner asked for the blank right strip to become a modified canvas, beside every screen when no tabs are open, expandable, and styled on its own (2026-12-02).


## D-108 (2026-12-02): The greeting name defaults to Peej

The greeting name defaults to Peej. Devices with a blank name move to Peej once (look state version 4); after that, blank means no greeting. Why: the owner asked for Peej as the default and the example (2026-12-02). A personal name in code while rule 5 is paused: remove it before production.

## D-109 (2026-12-02): A redraw keeps the reader's place

A redraw keeps the reader's place: the pane, the page and inner scrollers keep their scroll, and focus returns to the same control without scrolling (`keepView()` in `static/js/ui.js`). Appearance gives every control a stable focus key, and its text boxes save one task later so Tab has moved focus before the rebuild. Comboboxes are not refocused, since focusing one opens its list. Why: the owner reported that an Appearance change sent focus and the view to the top of the page (2026-12-02).

## D-110 (2026-12-02): Buttons have their own padding, height and gap dials

Buttons have their own padding, height and gap dials (`btnPad`, `btnH`, `btnGap`; Appearance, Layout, Spacing and size), separate from Spacing. Text keeps its size. On a mouse (`pointer: fine`) the height may go to 1.75rem; on touch it stays at least 2.5rem, the one exception to the tap-target rule. Why: the owner wanted buttons to shrink without shrinking their text or the rest of the layout (2026-12-02).

## D-111 (2026-12-03): Routine type colours keep a fixed lightness

`lkp_routine_type` rows take `colour`; `tint()` sets `--m-src`; `app.css` derives `--m` at L 0.47 light and 0.78 dark with chroma capped at 0.16. Why: any colour the owner picks stays readable in any theme.

## D-112 (2026-12-03): XO no longer works offline

The service worker keeps push, the notification buttons and the notice history, and deletes every cache on activate; a failed save says so. Why: the owner's decision (2026-12-02); it removes the cache list every new file had to join, and lets large parts load on demand.

## D-113 (2026-12-03): XOR: React at /r, built beside the current app (supersedes D-5)

Same origin, API, session and database; `boot.js` and the logic modules are shared, never the screens; a link each way; cut-over at parity; the current app gets fixes only. Why: the owner's decision (2026-12-02); the current app stays usable throughout.

## D-114 (2026-12-03): TypeScript and Bun

`web/`, pinned versions, `bun.lock` made by `make web-lock`, the `web` image stage type-checks and bundles; no dev server. Why: keeps the single-command `make up` build and catches type errors in the image stage.

## D-115 (2026-12-03): Kits in XOR

The xo markup only, styled for xo and Ribbon (built to the Ribbon 2 boards); daisy and wa fall back to xo there (`data-app="r"` in `boot.js`). Why: avoids maintaining four kits in the React rebuild while keeping the current app untouched.

## D-116 (2026-12-03): One store, one look

`store.version` and `store.watch`; `useStore`, `useLook`; XOR does not sign in. Why: both apps read and write the same items and look engine with no drift.

## D-117 (2026-12-03): The sx engine and the mixer

`look.sx` holds style overrides for small graphics registered in `SX_FAMILIES` and `SX_KINDS` in `boot.js`. Resolution runs base, family default, kind default, family override, then kind override; `cleanSx()` prunes any value that matches what it inherits, and `sxStyle()` writes `--sx-*` custom properties into `#xo-sx`. `<Sx>` draws the SVG shape, icon and effects, and `<Mixer>` provides a clickable live stage with target/part/attribute chips and one value editor (starting with `GlyphMixer`, and replacing Colourful mode, Popovers/dialogs/Glass, Messages, Figures and the Colours accordions in R2). Why: one description of a small graphic, edited by one control and drawn anywhere.

## D-118 (2026-12-03): Appearance in XOR (Batch R2)

Appearance is the first rebuilt screen in XOR (`/r/#/appearance`). It shares `window.XOLook` and the stored look shape verbatim with XO, updates in place through `useLook()`, shows only the `xo` and `ribbon` kits (D-115), extends `<Mixer>` with an optional part-group chip row for the 66 colour tokens, extracts pure `static/js/widget-meta.js` so XOR reads widget ids and default icons without importing vanilla views, and uses a styled mock widget card in the Preview `Widgets` tab until canvas widgets move over in R6. Why: keeps both apps compatible on one look format while replacing five verbose control clusters with interactive clickable mixers.

## D-119 (2026-12-03): Today in XOR to the Ribbon 2 boards (Batch R3)

Today (`/r/#/today`) uses `motion` (`motion/react` wrapped in `MotionConfig` under `look.motion`) for the Up next card slide and swipe, a theme-token gradient whose angle turns through the day, a device-only 15-minute "Later" snooze in `localStorage` (`xo-later`), day entries as cards in two folds ("The day, N left" and "Earlier today, N done") with `<Sx>` glyphs and tiles tinted by routine type colour, and module-coloured `<StackButton>` quick actions with live counts. Why: brings the Ribbon 2 Today layout into XOR while staying on the shared store and look engine.

## D-120 (2026-12-04): Routine rules, Limits and the Cue (Batch R4)

A routine item gains `rule`: `do` (or missing), `cue`, `limit` or `cutoff`. Each rule keeps the shared fields (`label`, `type`, `active`, `custom`) and adds its own:

| Rule | Extra fields | Reminders (daily) |
|---|---|---|
| `do` | `time`, `nudge`, `nudgeAfter` | `routine`, `routine_nudge` |
| `cue` | `time` | `cue` |
| `limit` | `time` (optional daily prompt), `max` (1 to 99), `noneAfter` | `limit` when `time` is set |
| `cutoff` | `time`, `soon` (heads-up minutes, 0 to 180) | `cutoff`, and `cutoff_soon` when `soon` is above 0 |

A Limit's taps are count ticks `tick:<id>:<YYYY-MM-DD>:<n>` (payload null): adding takes the highest `n` plus 1, taking one off deletes the highest (`countOf`, `addCount`, `dropCount` in `store.js`). The new function `routine.limits` ("Limits") covers Limit and Cut-off; the routine module's `remind` gains `cue`. With Limits off, those rows and reminders stop, the form offers them only to an item that already has one, and Routine still lists them. Notifications for the new kinds open `/r/#/today` (a `navigate` path in `sw.js`) and have no Done button, only "In 15 min". The XOR Form (`web/src/ui/Form.tsx`) shows a field by `showIf`, a JsonLogic rule over the form's values (json-logic-js 2.0.5, local type declaration); hidden fields are dropped on save. The current app skips the new rules on Today and in counts, lists them by name on Routine, and its form keeps their rule. Why: Plan T section 9 and Plan T PJ decisions 4 to 7; one `rule` field keeps one routine kind and one table.

## D-121 (2026-12-04): Tasks in XOR (Batch R5)

XOR has the whole Tasks screen at `/r/#/tasks` (routes `#/tasks`, `#/tasks/<view>`, `#/tasks/new`, `#/tasks/edit/<id>`): list in rows or cards, Board, Table, Projects, Inbox, Waiting for, Someday, filters, the stale review, quick add and the full task form. Libraries, bundled by Bun: dnd-kit (`@dnd-kit/core` 6.3.1, `@dnd-kit/sortable` 10.0.0, `@dnd-kit/utilities` 3.2.2) for the Board; TanStack Table 8.21.3, not 9.x, whose API changed; react-querybuilder 8.29.0 for and/or rules, evaluated with json-logic-js.

- **Task `rank`:** a number, optional, the hand-picked place on the Board in To do and Doing. Smaller comes first; ranked cards come before unranked ones, which keep `compareTasks` order. Ranks are spaced 1024 apart and halved on insert (`rankMoves()` in `web/src/tasks/model.ts`). Done ignores it (newest first). XOR's Duplicate drops it. No guard step: `normaliseTask()` keeps unknown keys and every write spreads the payload, so the current app keeps `rank`.
- **Saved views:** kind `taskview`, id `taskview:<uid>`, payload `{ name, saved, filters, table }`. `filters` holds tags, focus, places, readyOnly, deferred, custom and the rule; `table` holds hidden columns, sizing, sorting and grouping.
- **XOR prefs:** `localStorage` `xo-tasks-r`, seeded once from `xo-tasks`; the current app rewrites only its own keys, so the two stay separate.
- **Rules:** a react-querybuilder query, run as JsonLogic over the normalised task.
- **Port of `taskdata.js`:** `web/src/tasks/actions.ts` in TypeScript, since `taskdata.js` imports `util.js`. Today's tick uses it, so a repeat adds the next task. `web/src/xo/js/tasks.d.ts` was corrected to match `tasks.js`.
- **Form:** types `date`, `textarea` and `custom` and tabs, with custom fields read from the `fields` item.
- **Left for R8:** keyboard shortcuts and the command palette. The Markdown editor and dictation wait for R7.

Why: Plan T section 9 (R5 row and the parked stack buttons item) and the orchestrator's R5 scope.

## D-122 (2026-12-04): Diary, Duties and Bills in XOR (Batch R6)

XOR has the Diary, Duties and Bills screens. Routes:

- Diary: `#/diary`, `#/diary/agenda`, `#/diary/week`, `#/diary/week/<YYYY-MM-DD>` (any day; the grid shows its Monday to Sunday), `#/diary/new` (query `date`, `time`, `court=1`), `#/diary/edit/<id>`.
- Bills: `#/bills`, `#/bills/new`, `#/bills/edit/<id>`.
- Duties: `#/obligations`, `#/obligations/new/court`, `#/obligations/new/condition`, `#/obligations/new/report`, `#/obligations/edit/<id>` (opens the form for the item's kind: `appointment`, `obligation` or `report`; a `task` id goes to `#/tasks/edit/<id>`).

- **Appointment fields:** `mins` is the length in minutes (5 to 720; 60 when missing) and `remind: false` stops the appointment's reminders in both apps, so XOR Today's "Remind me" switch now does what it says. The current app's appointment form keeps every payload key it does not show (guard in R6a), so neither field is lost on an edit at `/`.
- **Week grid:** Monday to Sunday, 7 am to 10 pm, widened to fit any appointment and its get-ready time that week. Each block spans from get-ready start to end, with get-ready and travel drawn before it; overlaps share the column in lanes. Appointments only; court dates use the Duties colour.
- **Drag:** dnd-kit core 6.3.1 (`useDraggable`, a snap modifier, a keyboard coordinate getter). Mouse after 6 px, touch after a 250 ms hold. Keyboard: Space picks up and drops, up and down move 15 minutes, left and right a day, Enter opens. A move snaps to 15 minutes, keeps the length, recomputes reminders through `store.save`, and the toast offers Undo.
- **XOR prefs:** `localStorage` `xo-diary-r`, `{ view: 'agenda' | 'week' }`, default `agenda`.
- **Today:** its links open these screens, and paying a bill uses the shared logic: it writes `lastPaid` and moves monthly, quarterly and yearly bills by calendar months (it wrote `last_paid` and added 30 days).
- **Left out:** Markdown is shown as plain text until R7; "Move to a date" is not in the XOR row menus.

Why: Plan T section 9 (R6 row) and the orchestrator's R6 scope.

## D-123 (2026-12-04): Notes, Check-ins, My plan and the workbook in XOR (Batch R7)

XOR has Notes, Check-ins, My plan and the workbook. Routes:

- Notes: `#/notes`, `#/notes/<noteId>`.
- Check-ins: `#/checkin`, `#/checkin/<type>`, `#/checkin/<type>/<YYYY-MM-DD>`, `#/checkin/history` (the charts).
- My plan: `#/plan`, `#/plan/card`.
- Workbook: `#/workbook`, `#/workbook/<unitId>` (opens its first unfinished sitting), `#/workbook/<unitId>/<n>`.

- **Libraries:** Tiptap 3.35.1 with `@tiptap/markdown`, chosen over Lexical because its Markdown parser is marked, the same parser the current app renders with, and it handles GFM tables and task lists. React Hook Form 7.92.0. Recharts 3.11.3 with react-is 19.3.1, chosen over visx because it shares react-redux 9 with react-querybuilder and needs no hand-built axes. Also @floating-ui/dom 1.8.0 for the suggestion menus.
- **Markdown round trip:** no write on open; single newlines kept; a link to another note is `[Title](#/notes/<id>)`, made by typing `[[`; Ctrl or Cmd click opens a link; a Markdown text view edits the raw text for anything the editor cannot show. A test checks that a note with a nested list and a table is unchanged after open and close.
- **Helpers:** dictation and Markdown display are TypeScript ports (`web/src/xo/voice.ts`, `web/src/xo/markdown.ts`) because `voice.js` and `markdown.js` load `util.js`. `/js/lookups.js` and `/js/content.js` are importable.
- **Sittings:** the `Sitting` frame (`web/src/sitting/Sitting.tsx`) shows every step at once or one at a time, following the `checkinSteps` setting for check-ins. The workbook shows every section of a sitting on a wide screen and steps on a phone.
- **Charts:** plain, one colour from the module token, a table under each, no score, no trend. Check-ins older than 35 days are fetched with `GET /api/items?kinds=checkin&from_day=`.
- **Workbook:** kind `wb`, id `wb:<unitId>`, payload `{ answers, at, read, checks, skipped }`; settings `wbSize` (`small`, `medium`, `large`; default `medium`) and `wbReference` (default off); sittings split at each heading, Small 2, Medium 4, Large 8 prompts, readings about 600 words. The plan units D3 and D4 write into `plan.answers` by order, so My plan and the workbook show one copy. The workbook text is held in memory only (rule 6).
- **No guard step:** the current app keeps unknown settings keys and ignores the new kind.
- **Left out:** the workbook's Today block, daily reminder, sittings per day and canvas widget; Notes keyboard shortcuts (R8); dragging a note onto a folder (the folder box moves it); the Edit tags button in a note; the canvas widgets that embed Notes, check-ins or the plan (R8); dragging a task onto a time slot in Plan the day.

Why: Plan T section 9 (R7 row), ROADMAP section 1, and the orchestrator's R7 scope.

## D-124 (2026-12-04): XOR parity: Inbox, Settings, Tracker, Canvas and the shell (Batch R8)

XOR has every route the current app has. Routes:

| Route | Moved in batch |
|---|---|
| `#/appearance` | R2 (2.163.0) |
| `#/today` | R3 (2.164.0) |
| `#/routine` | R4 (2.165.0) |
| `#/tasks` (list, board, table, projects, inbox, waiting, someday, new, edit) | R5 (2.166.0) |
| `#/diary`, `#/obligations`, `#/bills` | R6 (2.167.0) |
| `#/notes`, `#/checkin`, `#/plan`, `#/workbook` (new) | R7 (2.168.0) |
| `#/inbox` (incl. `?share=` and `?capture=1`) | R8c |
| `#/more` (groups, status lines, plan card, capture, messages) | R8c |
| `#/settings` | R8d, R8e |
| `#/tracker`, `#/tracker/<REF>` | R8f, R8g |
| `#/canvas` and the 62 widgets in `WIDGET_META` | R8h to R8k |
| `#/gallery` | R1 (XOR only, kept) |
| `#/home` | R0; removed in R8b (an empty hash opens the start screen, as in the current app) |
| Pane pages (`page:settings`, `page:appearance`, `page:checkin:<type>`, `notices`), the dock, the detail column | R8m |

- **Long lists:** `@tanstack/react-virtual` 3.14.32 draws only the rows on screen: the cleanup list, the icon picker, the Tracker list and History, and the Inbox past 100 entries. No 300-row cap remains. The Tracker still keeps the newest 300 history events per item (a stored limit, unchanged).
- **Undo journal:** per device, never synced, in `localStorage` `xo-r-undo` with scopes `canvas`, `dock`, `inbox` and `tracker`. 30 steps per scope; steps older than 14 days are dropped when the journal is read; past 1,000,000 characters the oldest steps go first; a new step empties that scope's Redo list. Undo writes every `before` and Redo every `after` only when every item in the step still equals the other side (compared with sorted keys, because the database reorders JSON keys); otherwise the step is dropped and the toast says so. Signing out removes the key. The look keeps its own in-memory undo in `boot.js`.
- **GridStack:** the vendored 14.1.0 through `/js/grid.js` under React: React draws the items, GridStack positions them.
- **Current-app changes:** two behaviour-neutral import fixes (`static/js/keymap.js`, `static/js/tracker/model.js`) so XOR imports one copy of the key registry and the tracker model.
- **Ports in TypeScript:** `notices.js` storage, `kv`, `exporthtml.js`, `lkpeditor.js`, `cleanup.js`, `palette.js`, `pane.js`, `dock.js`, `detail.js`, `helm.js`, the canvas model and every widget.
- **Palette:** built by hand, not cmdk, to keep the current markup.
- **Screen widgets:** render the XOR screen with `EmbedContext`.
- **No new kind, server field or settings key.**
- **Deviations:** the pane store from R8m is `web/src/shell/panestore.ts`, not `pane.ts` (Bun resolved `./pane` to `Pane.tsx`). The canvas side pane (`aside.xo-pane`) and the shell pane (`aside.pane`) stay separate components.

Why: Plan T section 9 (R8 row) and section 5, and the orchestrator's R8 scope.

## D-125 (2026-12-04): XOR gallery as cards of captioned tiles

XOR gallery follows the Components gallery, Ribbon artboard. Section folding is a button with `hidden`, not `<details>`, so the FoldAllButton sample and its test count only the sample's own disclosures. Search, chips and folding are not saved.

## D-126 (2026-12-04): Guided mixer steps

`Mixer` takes an optional `guide` (intro, four steps with a hint and an info tip, a changed legend) and `tip` on targets, parts and attributes. GlyphMixer uses it, drops its target chip rows because the sample picks the same targets, and renames the Shape setting to Form. Why: the mixer read as unlabelled chip rows with the same target picker twice; the steps give it a reading order and the tooltips say what each layer and setting does. The other five mixers can opt in later.

## D-127 (2026-12-04): XOR layout rules and spacing scale

The old app's `#view > X` rules never fire in XOR, which wraps each screen in one element, so screens lost their widths, gaps and splits (the Diary split, narrow Check-ins week cards, wrapped quick action labels). The fix: `docs/layout.md` holds ten layout rules (L1 to L10) and a spacing scale `--sp-1` to `--sp-6`; `web/src/r.css` has a screen layer (`.screen`, `.screen-fit`, one root class per screen); `tests/e2e_r_layout.py` checks the rules in the browser, and `make shots` now includes XOR. Why: one written source of layout truth, so a screen cannot drift from the others.

## D-128 (2026-12-04): Screens as grids of cards

Today, Diary, Tasks, Duties, Bills, Check-ins and Routine in XOR are grids of cards (`ScreenGrid`, `web/src/screen/`). PJ's choices:

- An Arrange button by the page title, and Alt+A, starts and ends arranging.
- A card's height fits its content; dragging the bottom edge pins it.
- Layouts are kept per device in `localStorage` (`xo-screen-grid`), not synced.
- A phone, or a window whose main area is under 64rem, stacks the cards; so do canvas widgets.
- Undo covers one arrange session and lives in memory, because `undo.ts` only covers store items.
- Page heads stay above the grid.
- 24 columns of 28 px rows, as on the canvas.
- A default layout closes its own gaps; a saved layout keeps the owner's gaps (Close the gaps does it on request).
- Extras: Reset layout and Hidden cards.

Parked: Settings, Plan, Notes, Inbox, Workbook, More, Appearance and Tracker on the grid; arranging on a phone; syncing layouts.

## D-129 (2026-12-04): XOR labels never clip; every screen uses the full width

Cause: `.xo-seg` used `1fr` columns with ellipsis, so long options were cut, and `#view` carried width caps of 44, 64 and 90rem from `app.css`, which left wide windows mostly empty.

- L11: a label never clips. The ellipsis allow list is the task table cells, week-grid appointments, the Next up line, pane tabs and side bar labels, each with a `title`.
- Segmented wraps its options onto more lines when the row is too narrow (`data-wrap`) and switches to `--radius` corners.
- Screens use the full width. Forms flow into columns of 22rem (`--form-col`); running prose is capped at `--measure`.
- The Notes editor fills the window height.
- Test sizes are 412, 1920 and 5120 wide, to match the owner's phone, laptop and 5K screen.
