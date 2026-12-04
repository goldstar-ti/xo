# XO

A private, single-user day planner with check-ins, a relapse prevention plan and a workbook.
Installs as a PWA on Android and desktop. The name: the executive officer runs the ship's day so the captain can think.

`docs/ROADMAP.md` holds the specs for what is not built yet. Read it before starting a feature.
`HANDOFF.md` has the current state and next steps. `docs/decisions.md` logs each decision with its reason (D-1, D-2, ...): add the next one when a choice is made.

## Stack

- Backend: FastAPI, SQLAlchemy 2.0 async, PostgreSQL (asyncpg), argon2, pywebpush. One uvicorn worker.
- Front end: two apps on the same origin. XO at `/` uses plain ES modules in `static/`, no framework and no JavaScript build step. XOR at `/r` uses React and TypeScript in `web/`, bundled in the Dockerfile's `web` stage with Bun. One classic script, `static/js/boot.js`, loads in `<head>` for both. CSS: hand-written `static/app.css` and `web/src/r.css`, plus Tailwind v4 compiled at image build time into `static/tw.css`.
- Claude API calls run on the server in `app/claude.py` (`anthropic` SDK), as background jobs polled by the browser; off unless `ANTHROPIC_API_KEY` is set.
- Deploy: gs-sv-008, Docker Compose project `xo` (`xo-app`, `xo-db`), app published only on `172.17.0.1:8010`, behind NOBBIE's nginx container and the gs-sv-008 Cloudflare tunnel at `https://xo.tifunction.com`. See `docs/RUNBOOK.md` and `docs/ARCHITECTURE-NOTES.md`.

## Rules

Security is the owner's responsibility, handled outside this codebase (owner's decision, 2026-11-26). Agents do not add, enforce or propose security controls (CSP, security headers, encryption, CSRF schemes) unless the owner asks. The rules below that were about security are lifted; what still applies is listed.

1. **No browser encryption (owner's decision, 2026-11-26).** Items are stored as plain JSON and sign-in is a normal password checked on the server. Do not reintroduce client-side encryption.
2. **Text only.** No image, audio or file uploads to XO, anywhere. Exception (owner's decision, 2026-11-27): voice capture uses the browser's own speech recognition, which may send the audio to the browser maker's speech service. XO saves only the recognised text.
3. **No CSP or security headers (owner's decision, 2026-11-26).** The app sends none. Still prefer local copies of libraries and fonts (`static/vendor/`, `static/fonts`) over CDNs, so nothing loads from another site; `tests/e2e_kits.py` fails on any off-site request.
4. **The active look lives on the device.** It is kept in `localStorage` under `xo-look` and is not synced. Named looks the owner saves (kind `look`) and saved wordmark shapes (kind `mark_shape`) are stored on the server (owner's decision, 2026-11-30, D-82).
5. **Paused until production: no personal names or details in the code (owner's decision, 2026-11-26).** While paused, names and details may appear in source, defaults, tests, comments and commit messages. The owner reinstates this rule before production; at that point every personal detail added while it was paused must be removed. Original wording: names of people, clinicians, places or cases never in source, defaults, tests, comments or commit messages; tests use obviously made-up data.
6. **`content/workbook.json` is unpublished material.** Keep the repository private. It is served only through `/api/workbook`, which requires a session. Do not move it into `static/`.
7. **Notification wording lives in the service worker** (`NEUTRAL` and `detailed()` in `static/sw.js`). Push payloads carry ids and a kind; the discreet-wording requirement is lifted with the other security rules.
8. **Changes carry the `X-XO: 1` header.** The middleware still rejects a non-GET `/api/` request without it; `store.api()` and the service worker add it. Keep sending it until the owner says to remove the check.

## How the data works

- One generic table, `items`: `(user_id, id, kind, day, payload, deleted)`. `payload` is a JSONB value (object, array, string or number; null for ticks).
- Kinds in use: `appointment`, `task`, `routine`, `tick`, `bill`, `obligation` (shown as Duties), `report`, `checkin`, `plan`, `settings`, `canvas`, `layout`, `project`, `pm_item`, `tracker`, `taskview`, `wb`, `taskmeta`, `fields`, `note`, `inbox`, `swatches`, `ai_log`, `ai_prices`, `lkp`, `dock`.
- Task payload fields are listed in `normaliseTask()` in `static/js/tasks.js`; every task write goes through `saveTask()` in `static/js/taskdata.js`.
- A task's `rank` (number, optional) is its hand-picked place on XOR's Board in To do and Doing; smaller first, unranked after (`byRank()`, `rankMoves()` in `web/src/tasks/model.ts`). Saved task table views are `taskview:<uid>` with payload `{ name, saved, filters, table }`.
- The tracker (`static/js/tracker/model.js` documents its shapes): `project:<uuid>` holds a project and its own pick lists, `pm:<uuid>` an item with its comments, checklist, links and history. NOBBIE's tracker joins it read-only through `app/nobbie.py` (GET only, `NOBBIE_*` in `.env`).
- A saved canvas layout is `layout:<uid>` with payload `{ name, saved, canvas }`: the whole canvas (name, icon and look included, no `order`), loaded through `cleanLayout()` in `static/js/canvas.js`.
- Singletons use fixed ids: `plan`, `settings`. Ticks use `tick:<ref>:<YYYY-MM-DD>` with a null payload. Check-ins use `checkin:<type>:<day>`.
- A routine item's `rule` is `do` (missing), `cue`, `limit` or `cutoff` (`ruleOf()` in `store.js`); a Limit's taps are ticks `tick:<id>:<YYYY-MM-DD>:<n>` (`countOf`, `addCount`, `dropCount`).
- Reminders are rows (`fire_at`, `repeat`, `kind`, `item_id`). The browser computes them in `REMINDERS` in `static/js/store.js` and sends them with the item; the server replaces that item's reminders on every save.
- A workbook unit's answers are `wb:<unitId>` (`answers`, `at`, `read`, `checks`, `skipped`); the plan units D3 and D4 write into `plan.answers` instead. Settings `wbSize` and `wbReference` set the sitting size and whether reference chapters are scheduled.
- An appointment's `mins` is its length in minutes (60 when missing) and `remind: false` stops its reminders; the current app's form keeps both.
- To add a kind: pick a name matching `^[a-z_]{1,20}$`, add a `REMINDERS` entry if it needs reminders, add wording for any new reminder kind to `NEUTRAL` and `detailed()` in `static/sw.js`.
- Tables are created with `create_all` on startup. There is no migration tool yet; adding a column to an existing table needs a manual `ALTER TABLE` or Alembic.

## Sign-in

Username and password (at least 8 characters). The server stores an argon2 hash of the password in `users.password_hash` and starts a cookie session (`sid`, 30 days). One account only; sign-in is throttled after 8 failures in 15 minutes. A password change is a single request away from being built: nothing else depends on the password.

## Front end layout

```
static/js/boot.js          appearance engine (themes, fonts, look state, undo, look codes, schedules)
static/js/app.js           shell, sign-in, router, nav
static/js/store.js         api(), save/load, ticks, reminder times, version/watch for XOR
static/js/core.js          dependency-free helpers (h, put, dates, formatters, uid) shared by both apps
static/js/util.js          h() element builder, put(), dates, toast, openDialog(), openForm(), IndexedDB flags for the service worker
static/js/ui.js             kit-aware controls: button, input, textarea, select, combo, checkbox, chip, field, notice, tag, progress, callout, linkRow, colourField, rangeDial (slider with reset, minus, plus and number box; used by every numeric dial), `openMenuAt({ x, y, items, ... })` (the menu popover at a point, used by the row menus), `leadCard({ icon, label, pill, title, meta, actions, solid, module })` (the lead card on the phone), `ribbonLayout()` (true in the Ribbon kit, or when `layout2` is not `off`), and `chip(label, { icon, count })` and `disclosure(..., { icon, count })`, which take an icon and a count
static/js/colourpicker.js  attachColourPicker(input, opts): Pickr 1.10.3 (static/vendor/pickr) in every kit, with swatches and alpha (#rrggbbaa)
static/js/clockface.js     the clock widget's analogue face, dial and hand styles, smooth second hand
static/js/datecalc.js      the Date calculator widget: gaps between dates and dates a set time away
static/js/strftime.js      strftime(3) formatter for the clock's lines, with the XO extras %Q %J %K, and `fmtWith(pattern, date, fallback)` for the Today, Diary, due date and wordmark date lines
static/js/formatbuilder.js the strftime line builder: clickable elements, live samples, help table
static/js/notices.js       notify(), history, mute, snooze, noticeList(): messages kept on this device (IndexedDB), toast stack
static/js/detail.js        detailElement(), detailFits(), openDetail({ title, body }): the in-page detail column (`aside#detail` inside `.main`, `dialog.xo-detail`, `data-detail` on `<html>` while open); the look key `formAt` (page or popover, default page, per device) chooses it
static/js/dock.js          dockBody(el): the side widgets dock shown beside every screen when no tab is open (kind `dock`); uses `widgetCard()` from canvas.js
static/js/labels.js        askAddLabel(): the "Add to the list?" question for new task projects and tracker labels
static/js/kit.js           loads Web Awesome (and static/kit-wa.css) on demand
static/js/forms.js         add/edit dialogs per kind
static/js/tasks.js         pure task logic: normalise, sort, repeats, blocking, pace, quick-add parsing
static/js/taskdata.js      store-bound task actions: taskMeta, saveTask, setStatus, pickTask, quickTask
static/js/taskfields.js    task form controls: chipSet, subtaskEditor, blockedEditor, repeatEditor, prioDot(p)
static/js/taskicons.js     tagIcon(id), placeIcon(id), focusIcon(v), ALL_ICON, TAG_ICONS, PLACE_ICONS, FOCUS_ICONS: fixed icon maps for task categories, places and focus, with tag and map-pin fallbacks
static/js/palette.js       command palette (Ctrl+K, /), shortcut list (?), setScreenKeys for screen keys
static/js/keymap.js        shortcut registry, owner's keys from settings, matchKey(); XOR imports it, so it must not import `util.js` or `ui.js` (nor may `tracker/model.js`, which XOR also imports)
static/js/customfields.js  custom field definitions and values: FIELD_KINDS, defs, formFields, readCustom, customMeta, customEditor
static/js/markdown.js      renderMarkdown(text), plainText(text): Markdown to a div.md, with marked from static/vendor/marked (raw HTML shown as text, images as links)
static/js/voice.js         micButton(target), dictateInto(el): dictation through the browser's speech recognition (Settings, Dictation)
static/js/icons.js         icon(value), paintIcon(el, value), iconButton(value, label, attrs), DEFAULT_ICONS: Phosphor and Tabler icons; sets load from static/vendor/icons/ (make icons); `iconFor(key, def)` returns the owner's override for a widget, kind or block (`w:` and `k:` keys in the look's `prefs.icons`), and `KIND_ICONS` holds the default icon per entry kind; `screenIcon(key)` returns a screen's icon (the owner's override first) and `SECTION_ICONS` holds the default icon for each screen
static/js/icon-core.js     generated by make icons: the icons the side bar draws before any set loads
static/js/lkp.js           LKP registry and entry, isOwn, rows(name, { all }), options, label, iconOf, saveRows, reset, addRow: the owner's editable lists (kind `lkp`, id `lkp_<name>`)
static/js/lkpeditor.js     lkpEditor(name), openLkpEditor(name, anchor, onClose): the list editor in Settings, Lists and the Edit this list link on select fields
static/js/iconpicker.js    openIconPicker(anchor, opts), pickScreenIcon(anchor, key): the icon popover
static/js/svgdraw.js       loadSvgDraw(): loads the vendored SVG.js and svg.draw.js (static/vendor/svgjs) for the wordmark editor; `loadSvgEdit()` adds the select and resize plugins for dragging single points
static/js/popover.js       openPopover({ title, body, anchor, form, pinKey, wide, onClose }): non-modal popover beside its button (flip and shift)
static/js/tip.js           installTips(): rich tooltips from title, data-tip-title, data-tip and aria-keyshortcuts; Appearance Tooltips: Plain turns them off
static/js/tree.js          tree({ label, nodes, selected, onSelect, checkable, onCheck }): ARIA tree with roving focus, filter and the fold adapter
static/js/helm.js          helm({ label, onSelect, onRename, onNew }), planSvg(blocks): the canvas switcher (one name, arrows, pips and a chooser of plan cards); Appearance, Canvas switcher: Tabs swaps in tabStrip() from tabs.js
static/js/names.js         screenName(k), setScreenName(k, name): screen names from settings.screenNames
static/js/mdeditor.js      mdEditor({ value, label, rows, onInput, id }), mdField(): EasyMDE editor (vendored in static/vendor/easymde) with a Tabler toolbar, preview and dictation; returns { node, read, focus, textarea }
static/js/text.js          loadText(), t(key, vars), text(key): the editable wording from /api/text
static/js/content.js       thin module: reads plan, check-in, daily-line and default data through text()
static/js/views/*.js       one module per screen; each exports render(root, ...params) and `live`
static/js/views/notes.js   the Notes screen: notes in Markdown (kind `note`), search, pinning, autosave; exports render, live, mount, allNotes, createNote
static/js/views/tasks.js   the Tasks screen: list, board, table, filters, stale review; exports render, live, taskRow, quickAdd
static/js/views/inbox.js   the Inbox screen: capture and process; exports render, live, inboxList, captureText, openCapture
static/js/ctxmenu.js       attachContextMenu(el, itemsFn, key), rowMenu(item, opts): right-click and long-press row menus, ordered by use
static/js/exporthtml.js    buildExportHtml(data), kindName(kind): the readable export page (Settings, My data)
static/sw.js               notifications: push, the notification buttons, the notice history (classic script, no imports); it caches nothing
static/app.css             all styles
static/kit-ribbon.css      Ribbon kit styles, every rule under :root[data-kit="ribbon"]
web/                       XOR (React + TypeScript) served at /r: src/xo/ (hooks and /js/* declarations), src/ui/ (components), src/screens/, src/r.css
```

Conventions:

- Build DOM with `h(tag, attrs, ...children)`. To append a mixed list (arrays, `false`, `null`), use `put(parent, ...)`, never `parent.append(...)`, which prints `false` and `[object ...]`.
- A view with `live = true` is redrawn when the store changes. Views with free-text inputs set `live = false` and save with `{ silent: true }` so typing is never interrupted.
- Routes are hash routes (`#/today`). Add a screen in three places in `app.js` (`NAV`, `VIEWS`, import) and in `SECTIONS` in `boot.js` plus `SECTION_NAMES` in `views/appearance.js` so it can sit on the bottom bar.
- Any list of the owner's values (a select, combo or chip set the code does not branch on) is a `lkp` item `lkp_<name>` with an entry in `LKP` in `static/js/lkp.js`; edit it in Settings, Lists. Lists the code branches on (repeats, priority, nudges) stay fixed in YAML.
- Edit forms open through `openForm()` in `util.js`, which picks the in-page detail column (`detail.js`), a popover or, on a phone, the sheet.
- Custom field definitions are in the `fields` item and values in `payload.custom`; `static/js/customfields.js` owns both. A new kind that takes custom fields is one entry in `FIELD_KINDS`.
- A new shortcut is one entry in `ACTIONS` in `static/js/keymap.js` plus its wording in `keys.yaml`; screens use `matchKey(scope, e)`, never a raw key test.
- Two or more collapsibles on a page get `foldAllButton(scope)` from `static/js/ui.js` in the row above them.

## Text and prose

- All user-facing wording lives in YAML files in `content/text/` (`common.yaml`, `plan.yaml`, `checkin.yaml`, `today.yaml`, `lists.yaml`, `forms.yaml`, `defaults.yaml`, `keys.yaml`, `fields.yaml`, `notes.yaml`, `voice.yaml`, `tips.yaml`, `appearance.yaml`, `app.yaml`, `canvas.yaml`, `icons.yaml`, `modules.yaml`, `palette.yaml`, `pane.yaml`, `settings.yaml`, `tracker.yaml`, `ai.yaml`, `gallery.yaml`). The top-level key of a file is its name, so `plan.yaml` holds `plan:` and keys read `plan.guard`.
- `app/text.py` loads every file with `yaml.safe_load`, caches each by modification time and keeps a file's last good version if an edit breaks it. `GET /api/text` serves the merged object, no sign-in. The folder is bind-mounted read-only into `xo-app`, so a saved edit shows on the next page load with no rebuild or restart.
- In the browser, `static/js/text.js` loads it once at boot. `t('common.save')` returns a string; `t('x.y', { name })` fills `{name}` placeholders. `text('plan.services')` returns a list or map as written. A missing key returns the key and logs `missing text: <key>` to the console once, so the browser tests fail on it.
- Rule, from now on: a user-facing string goes in YAML, never inline in a view or template. A new screen adds its keys to a file (or a new file named after its top-level key) in the same commit.
- Each file opens with a comment on how to edit it. Quote times (`'09:00'`) and any text starting with a special character.

## Styling

- Every colour derives in CSS (OKLCH) from eight numbers set by `boot.js`: `--nh --nc --ah --ac --wh --al --ad --pl`. Lightness is fixed per token so any theme stays readable. Use the tokens (`--paper --surface --ink --muted --line --leaf --leaf-ink --leaf-soft --ochre --ochre-soft --danger`); never hard-code a colour.
- Respect the dials: `--radius`, `--pill`, `--rule`, `--d` (density multiplier), `--loud`, `--font-body`, `--font-head`, `--font-num`. New components should pick them up without extra work.
- Layout variants are data attributes on `<html>`: `data-scheme`, `data-texture`, `data-hero`, `data-dayline`, `data-line`, `data-pop`.
- A new appearance option needs: a default and a `CHOICES` entry (or a clamp) in `boot.js`, a line in `cleanLook()`, CSS, and a control in `views/appearance.js` placed in one of the seven tabs (`GROUPS`: theme, text, layout, effects, modules, screens, share) and an accordion. The look code is JSON (`XO2-`), so there is no slot to add. Mark the control Advanced with `adv()` unless it belongs in Standard, and add its default so the changed dot works.
  - A new kind of text is a role in `FS_ROLES` (`boot.js`) with a label in `appearance.yaml` under `text_sizes.roles`.
  - A new colour token goes in its group in `COLOUR_GROUPS` (`boot.js`), with a label under `appearance.colours.tokens` (group labels are under `colour_groups`).
  - `make family-themes` regenerates `static/js/family-themes.js` from `static/vendor/swatches/swatch_palettes.json`.
- Tailwind (`tailwind/src/tw.css`, v4.3.1 through Bun, built in the Dockerfile's `css` stage) is for new screens. Rules:
  - Every utility carries the `tw:` prefix (`tw:flex`, `tw:bg-paper`), so no existing class name in `static/` can turn into a utility, and Tailwind's own variables are `--tw-*`.
  - The theme maps only to the variables above: colours `tw:bg-paper`, `tw:text-ink`, `tw:border-line`, `tw:bg-leaf`, `tw:text-leaf-ink`, `tw:bg-leaf-soft`, `tw:text-ochre`, `tw:bg-ochre-soft`, `tw:text-danger`, `tw:bg-surface`, `tw:text-muted`; fonts `tw:font-sans` (body), `tw:font-display` (head), `tw:font-figures` (numbers); radius `tw:rounded-xo`, `tw:rounded-pill`; `tw:border-rule`; spacing scales with `--d`. The default palette, shadows and fonts are removed, so a raw Tailwind colour does not exist. Never add one.
  - `@theme inline` keeps each utility reading the variable on its own element, so `.themed` swatches and the dark scheme work.
  - No Preflight. Utilities are unlayered and `tw.css` loads after `app.css`, so a utility beats an `app.css` rule of the same specificity.
  - Existing screens stay on `app.css` until the owner approves a conversion plan.
- Component kits: the Appearance option `kit` (`xo` default, `daisy`, `wa`, `ribbon`) sets `data-kit` on `<html>`. Build buttons, fields and chips with `static/js/ui.js`, never with raw elements, so one switch restyles every screen. Chips are the exception: `chip()` builds the XO chip in every kit (D-76); `tone: 'good' | 'mid' | 'bad'` tints it. Write every daisyUI class in full in `ui.js` (Tailwind only compiles what it finds). Web Awesome's theme is mapped to the XO tokens in `static/kit-wa.css`. New screens use `ui.js` and `t()`; existing screens move over in batches. Ribbon (`ribbon`, D-97) uses the xo DOM and restyles it from `static/kit-ribbon.css`, with every rule under `:root[data-kit="ribbon"]`. The look key `layout2` ("Ribbon layout in other kits", on by default, D-98) turns the Bridge structure (chip and fold icons and counts, lead cards, the More grid, the My plan card view) off for xo, daisy and wa; the Ribbon kit always has it. The look key `phoneTop` (`auto`, `show`, `hide`, D-100) sets the phone top bar; `auto` hides it in the Ribbon kit only.
- Tap targets at least 2.5rem; the one exception is the Button height dial on a mouse (pointer: fine), which may go to 1.75rem (D-110). Keyboard focus must stay visible. Honour `prefers-reduced-motion`.
- A frequent action with a well-known icon is an `iconButton()` with a label from YAML. A modal dialog is only for a question that needs an answer; forms and lists open with `openPopover()` or `openForm({ anchor })`.

## XOR

XOR is the React and TypeScript rebuild of XO served at `/r` (`web/`). Rules:

- Import shared logic from `/js/*` (`store.js`, `text.js`, `core.js`, `tasks.js`, `strftime.js`, `icons.js`, `taskicons.js`, `lkp.js`, `modules.js`, `names.js`, `colourpicker.js`). Never import `ui.js`, `util.js` or `views/`.
- Tasks logic for XOR is in `web/src/tasks/` (`actions.ts` ports `taskdata.js`; `model.ts` holds filters, list parts and board order).
- Diary, Duties and Bills logic for XOR is in `web/src/diary/`, `web/src/duties/` and `web/src/bills/` (`model.ts` in each; `diary/week.ts` holds the week grid geometry); rows, chips and the delete dialog they share are in `web/src/lists/shared.tsx`.
- Every box for the owner's words in XOR is `MdEditor` (`web/src/editor/`, Tiptap with Markdown in and out); multi-step sittings use `Sitting` (`web/src/sitting/Sitting.tsx`) with React Hook Form; Markdown display and dictation come from `web/src/xo/markdown.ts` and `web/src/xo/voice.ts`, never from `/js/markdown.js` or `/js/voice.js`.
- Emit the same markup and class names as the xo kit so `static/app.css` and `static/kit-ribbon.css` style it unchanged.
- Put styles for XOR-only components in `web/src/r.css` using tokens and dials only.
- Spacing and alignment follow `docs/layout.md` (L1 to L10): screens carry `screen`, spacing uses `--sp-1` to `--sp-6`, a screen's desktop body is a `ScreenGrid` of cards (`web/src/screen/`). `tests/e2e_r_layout.py` and `tests/e2e_r_grid.py` guard it.
- Read all user-facing wording through `t()` from `content/text/`.
- Forms use `Form` from `web/src/ui/Form.tsx`; a field shows by `showIf`, a JsonLogic rule over the form's values.
- The component catalogue lives in `docs/components.md` and live at `/r/#/gallery`.
- A new kind of day line entry is one entry in `SX_KINDS` in `boot.js` and its name under `appearance.sx.kinds`.
- Every route is rebuilt in XOR (R2 to R8). Long lists use `VirtualList` or `useVirtualRows` (`web/src/ui/VirtualList.tsx`), never a cap. Undo for the Canvas, dock, Inbox and Tracker goes through `web/src/xo/undo.ts` (`record`, `tracked`), kept per device in `xo-r-undo`. Screen keys use `useScreenKeys(scope, fn)` from `web/src/shell/keys.ts`; global actions use `registerGlobal`. A widget is one `registerWidget()` call in `web/src/canvas/widgets/` plus its id in `static/js/widget-meta.js`.
- The current app at `/` gets fixes only until cut-over.

## Code style

Python (ruff config in `ruff.toml`; the lint and format pass is a later step):

- Docstrings: Google style (`Args:`, `Returns:`, `Raises:`) on every public module, class and function.
- Types: Python 3.10+ (`X | Y`); `Mapped[T]` with `mapped_column()`; `collections.abc` over `typing`.
- Strings use double quotes. Imports go stdlib, third-party, first-party, alphabetical (ruff `I`).
- Comments are full, capitalised sentences. No `TODO` or `FIXME`: mark future work `# LATER:`.
- Logging uses `%s` formatting and lowercase messages. Keys in `extra={}` must not be `LogRecord` attributes (`name`, `msg`, `args`, `module`, `message`, `filename`, `created`, ...): prefix them (`item_kind`). Never put user content in a log line (rule 1): ids and kinds only.
- Exceptions: sentence case, no trailing full stop, an f-string for dynamic values.
- Naming: `snake_case`, `PascalCase`, `UPPER_SNAKE_CASE`, `_single` for private.
- Never use an em-dash (U+2014) or en-dash (U+2013) anywhere: code, comments, docs, UI copy, commit messages. Use a hyphen, comma, colon or a new sentence.

JavaScript keeps what is already there: single quotes, ES modules, `h()` and `put()` for DOM, no framework, no build step.

## Versions

`VERSION` in `app/version.py` is the one app version (passed to `FastAPI(version=...)`). Every shipped feature bumps the minor number and adds a row at the top of `docs/version-history.md`, committed with the work. A fix-only change bumps the patch number. Never bump the major number without the owner's say-so.

## Product principles

- The app comes to the user: reminders and the Today screen do the prompting.
- Small sittings. Anything long is cut into pieces that take about ten minutes.
- Concrete choices before free text. Offer chips for body, behaviour and facts; keep text boxes optional where possible.
- Time is always shown with a buffer and in order. Sequence is information.
- Configuration is welcome. The owner likes options, dense settings and pun names. Add the dial, give it a sensible default.
- The app holds the user's own words. It does not score the user. Claude may draft, polish and file, and nothing is the user's until accepted (D-107).

## Copy style for anything the user reads

Full guide: `docs/voice.md`. Read it before writing any text the user sees. The three rules to keep in mind:

- Australian English, sentence case, no emojis, no exclamation marks, no em-dash or en-dash. Buttons say what they do ("Save check-in"). Errors say what happened and what to do next.
- The app holds the user's own words. It never interprets, scores or praises them, and notifications stay neutral.
- No hype or AI-sounding words (powerful, seamless, delve, navigate, unlock, journey, crucial, vital). No "It's not X, it's Y" and no rhetorical questions.

## Running it

Everything runs in containers (the host has no Python dependencies, Node or Bun). From the project folder:

```bash
make up && sleep 15 && make health   # deploy: always run all three, at the end of every batch of work
make up            # build (Tailwind included) and start xo-app and xo-db
make logs          # follow the app
make health        # /api/health directly and through nobbie-nginx
make db-backup     # ./backups/xo-<timestamp>.dump
make icons         # rebuild static/vendor/icons and static/js/icon-core.js from NOBBIE's node_modules
make css           # local static/tw.css, only needed to run uvicorn outside Docker
make web-lock      # update web/bun.lock after editing web/package.json
make web-check     # type-check XOR (web/src) in a Bun container
make web           # build static/r locally (the image builds its own)
```

Tests, each on a throwaway compose project (`xo-test`, `docker-compose.test.yml`) that cannot reach `xo-db`:

```bash
make test-api      # pytest; it DROPS and recreates every table in its database
make test-e2e      # every browser test file (tests/run_e2e.sh, including tests/e2e_r.py): all files run, a failure is retried once and reported as FLAKY or FAILED
make test-one CMD='...' # run one browser test command on the throwaway stack
make shots         # screenshots of every screen in every kit at 1280 and 390 wide into ./.scratch/shots (not a test)
make lint          # ruff check and format check, tests/check_wording.py, and make web-check
make format        # ruff format and auto-fix, in place
```

The browser tests run in `mcr.microsoft.com/playwright/python` sharing the test app's network, so the app is `http://localhost:8000` (a secure context).
The test app reads its wording from `.scratch/test-text`, which `make test-text` (run by `make test-e2e` and `make shots`) fills from git's index: the last commit plus anything staged. The owner edits `content/text` live and leaves it unstaged, so those edits never fail a test. Stage any wording you add (`git add content/text/<file>`, never the owner's unstaged files; use `git add -p` when you share a file) before running the browser tests, or the test app will not have it.
Tests never hard-code wording: read it with `W('key')` from `tests/wording.py`. `make lint` runs `tests/check_wording.py`, which fails on a literal that matches a value in `content/text`; mark a coincidental match (an option value) with `# wording-ok`.
To run them elsewhere, `XO_CHROME` sets the browser path (empty means Playwright's own Chromium; unset means `/usr/bin/google-chrome`).
Run both browser tests after any front-end change. They catch console errors and CSP violations.

Never print or commit `.env`. The keys in it were generated once; new VAPID keys mean every device turns notifications on again.

Rebuild the workbook data after the .docx changes (in a container with `python-docx`):

```bash
python scripts/build_workbook.py path/to/workbook.docx
```

## Before calling a change done

- API tests and both browser tests pass.
- The screen works at 360 px wide and at desktop width, in light and dark, in at least two themes.
- `README.md` and `docs/ROADMAP.md` still describe what exists.
