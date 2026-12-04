# Roadmap

What exists: Today, Diary, Tasks (as a list, board or table, with filters and a review of stale tasks), Routine, Bills, Duties, Check-ins, My plan and plan card,
Settings, Canvas, Tracker, Notes (in Markdown), and the full Appearance system (quick Look panel plus the Appearance screen).

What follows are the next features, in the order set by the 2026-12-01 triage (D-88):

1. **Batch 1 (built, 2.116.1 to 2.139.1):** polish (small items first), export and import, routine re-nudge, GTD core (section 5), KPI tiles and launcher, Appearance updates in place.
2. **Next week, the owner picks from:** nightly backup, the "Partner" flake, canvas undo after reload, manual board card order, tracker items and views in the tree, subtasks as full tasks, Maximal mode.
3. **Then, one plan session each, in order:** 1 Workbook, 7 People and life admin, 3 Life story, 2 Outputs, 4 Register, 6 Health and mood, 9 Goals and reviews, 10 Money, 11 Google Calendar, 12a, 12b. Section 8 is parked.

Each is specced from decisions already made. Build one at a time, with tests, and keep each first version small. Each section gets its own plan session before building.

## Built from the design port (2.29.0 to 2.54.1, D-39 to D-53)

- **Fluid desktop text** (D-39): the text size scales with the window width. Grow text is off by default (2.51.0, D-51); when on, it grows to 1.5 times the base at 5120 px wide.
- **Base size and Text styles** (D-51, D-52): body text is 13 px on a desktop and 16 px on a phone, with size presets. Appearance, Text has one Text styles table: a row per kind of text (19 roles) with its own size, weight, line spacing and letter spacing, and All text shifts them together. Under 36rem each row is a summary that opens on tap.
- **Appearance preview** (2.53.0): every styleable part in five sections (Text, Buttons and fields, Rows and status, Today, Frames and bars), built with the screen controls so the Kit choice restyles it.
- **Compact spacing** (D-53): padding, margins and gaps follow the Spacing setting (default 0.8; Compact 0.65, Regular 0.8, Comfortable 1, Large 1.2). Tap targets stay 2.5rem.
- **Made-up demo data** (`scripts/seed_demo.py`): `make seed-demo` fills XO from 61 days back to 30 days ahead, and `make seed-demo-remove` takes it out. It overwrites check-ins and the plan.
- **Right-split pane** (D-40): Appearance and Settings open beside the screen; `static/js/pane.js`.
- **Bridge widgets and starter layout** (D-44, D-49): 22 Bridge widgets in `static/js/bridgewidgets.js`, and a canvas starter layout of 17 widgets.
- **Design handoff items 1 to 5** (`docs/design/xo-design-handoff.md`, section 8):
  1. Tokens and dials: Ink default, module colours, weight and size tokens, Inter Tight and Google Sans Flex (D-45, D-46).
  2. Controls in `static/js/ui.js`: tick box, play ring, stepped scale, menu and plain link (D-47).
  3. Screens moved onto the controls in batches (D-48).
  4. Bridge canvas layout (D-49).
  5. Phone screens in pattern C (D-50).

## Built in polish batch 3 (2.55.0 to 2.77.0, D-54 to D-70)

- **2.55.0**: segmented toggles are content-width with equal segments in every kit; Theme accent pill and dot; Hints colour (`--faint`); `foldAllButton()`.
- **2.56.0**: rail foot (collapse, Look, My plan card as icons); rail hover takes the module colour; tidier canvas bar.
- **2.57.0**: resizable popovers that remember their size; rich tooltips (`static/js/tip.js`, `tips.yaml`).
- **2.58.0**: `static/js/tree.js`; the Widgets popover as a grouped, collapsible, checkable tree.
- **2.59.0**: Settings one tree node at a time, Notifications last; icon buttons for shortcuts; Restore all shortcuts.
- **2.60.0**: subheading font and Subheadings style; larger section headings; tighter small text.
- **2.61.0**: Appearance clusters as a collapsed accordion with fold-all; preview toolbar and pop-out window; Undo as an icon.
- **2.62.0**: dictation as a microphone icon; half-size editor toolbar on a mouse; Notes uses the width.
- **2.63.0**: task form in icon tabs; Repeats no longer prints "false".
- **2.64.0**: flowing columns on wide screens; fold-all on pages with folds.
- **2.65.0**: rename any screen (synced) and rename a canvas by double-clicking its tab.
- **2.66.0**: Colourful mode, five parts, each with strength and opacity.
- **2.66.4** (D-62): segmented toggles draw one 1px stroke; the group clips the ends.
- **2.67.0** (D-63): the command palette is a non-modal popover with grouped commands.
- **2.68.0** (D-64): task priority as a traffic light (high red, normal amber, low green).
- **2.69.0** (D-66): the task board and table use the full main width.
- **2.70.0 and 2.70.1** (D-65): one filter row with icons and counts; Categories takes the first line when the filters wrap.
- **2.71.0 and 2.71.1** (D-65): phone Tasks as design B, kept inside the screen in every kit.
- **2.72.0** (D-67, a97289d): side split minimise, maximise, the tab strip and the keys `` ` `` and `a`.
- **2.73.0** (D-68, d22c113): toast stack and the Messages history.
- **2.74.0** (D-68, 0ba3c32): Messages widget with clear, snooze and mute similar.
- **2.75.0** (D-69, 75e0172): label picker for task projects and tracker labels.
- **2.76.0** (D-70, 1e0dab1): notes in folders, shown as a tree.
- **2.76.1** (8c23a0e): the label picker works in Web Awesome.
- **2.77.0** (efa4dc4): Tasks Projects view and the Tracker project tree.

## Built in polish batch 5 (2.77.1 to 2.95.0, D-71 to D-75)

- **2.77.1**: popover focus rings uncropped, kit toggle fixes, Web Awesome icon alignment, option spacing, right-aligned resets.
- **2.78.0**: icons on the task form's priority, category and place chips.
- **2.79.0**: global `p` toggles preview in every Markdown box.
- **2.80.0 and 2.80.1**: Take every widget off a canvas; Space between widgets; side pane chevrons.
- **2.81.0**: `rangeDial()` for every numeric dial.
- **2.82.0** (D-71): Pickr colour picker with alpha in every kit.
- **2.83.0**: icon line weight, global and per icon.
- **2.84.0 and 2.85.0**: popover and figure styling.
- **2.86.0 and 2.87.0**: preview tabs, columns, resizable dock and live Widgets tab.
- **2.88.0 and 2.89.0**: analogue clock, year facts, Date calculator widget.
- **2.90.0** (D-72): editable Shortcuts widget.
- **2.91.0** (D-73): side bar order and hiding.
- **2.92.0** (D-74): wordmark designer.
- **2.93.0** (D-75): strftime line builder for the clock.
- **2.94.0**: message positions, size, opacity, colours and icons.
- **2.95.0**: Appearance sections as a tree.

## Built in polish batch 6 (2.95.1 to 2.112.0, D-76 to D-82)

- **2.96.0 to 2.99.0** (D-76, D-77): soft chips, chip styles and Colourful chips; Z, X, Q, T keys and canvas R, F, W keys.
- **2.100.0 to 2.101.0** (D-78): the helm canvas switcher, with Tabs kept as a choice.
- **2.102.0**: canvas settings: icon, name, colours, own background and pattern.
- **2.103.0** (D-79): Look of this widget in each widget's Options.
- **2.104.0**: drawn wordmark shapes with SVG.js and svg.draw.js (`static/js/svgdraw.js`).
- **2.105.0 and 2.106.0** (D-80): clock colours, and the Date calculator's Precision.
- **2.107.0 and 2.112.0** (D-82): My shapes and My looks saved to the account.
- **2.108.0 to 2.111.0** (D-81): longer sliders, message and popover styling, tooltips above the pointer, keycaps.

## Built in batch 1 (2.116.1 to 2.139.1, D-88 to D-96)

- **2.116.1**: Layouts popover closes on an outside press or a second `l`.
- **2.117.0**: Shift+C toggles Colourful mode.
- **2.118.0**: tooltip delay dial.
- **2.119.0 to 2.121.0** (D-89): widget icons, kind icons, and icon overrides for widgets, kinds, check-ins and Today blocks.
- **2.122.0**: Phosphor weights (Thin, Light, Regular, Bold, Fill, Duotone).
- **2.123.0** (D-90): saved, recent and theme family swatches in the colour picker.
- **2.124.0**: icons for task categories and places.
- **2.125.0**: Rows or Cards on the desktop task list.
- **2.126.0** (D-91): month colours (seasons, a theme or hand-picked).
- **2.127.0**: identity colours on headings, Today blocks and widget title bars.
- **2.128.0**: strftime date lines for the Today and Diary headings, due dates and the wordmark.
- **2.129.0** (D-92): row context menus and the nav right-click menu.
- **2.130.0**: drag single points of a drawn wordmark shape.
- **2.131.0** (D-93): export (JSON and a readable page) and import (merge or replace) with a snapshot first.
- **2.132.0** (D-94): routine re-nudge and no reminder once ticked.
- **2.133.0** (D-95): GTD fields on tasks: contexts, areas, Someday, Waiting for, Hide until.
- **2.134.0**: the Inbox screen, capture and Process.
- **2.135.0**: share target and the Capture app shortcut.
- **2.136.0**: Inbox, Waiting for and Someday views, a Deferred filter and an Inbox widget.
- **2.137.0**: Plan the day, open loops and the weekly review in the check-ins.
- **2.138.0**: Today status tiles and quick action cards.
- **2.139.0** (D-96): Appearance updates in place for dials, colour token fields and two switches.
- **2.139.1**: icon picker Escape and Layouts `l` fixes.

## Built: Ribbon kit (2.140.0 to 2.149.0, D-97 to D-101)

- **B1, 2.140.0** (D-97): Ribbon, a fourth kit styled after the Bridge design boards.
- **B2, 2.141.0** (D-98): chips, folds, rows and lead cards carry icons and counts in every kit; Ribbon layout in other kits turns this off.
- **B3, 2.142.0**: Today on the phone opens with a Next up lead card.
- **B4, 2.143.0**: Diary and Routine on the phone, with a day strip, tiled rows and a lead card.
- **B5, 2.144.0**: Bills and Duties on the phone, with lead cards and tiled rows.
- **B6, 2.145.0**: Check-ins on the phone, with a week grid, a Start now lead and step buttons in the one-question stepper.
- **B7, 2.146.0** (D-99): My plan has a Card view on the phone.
- **B8, 2.147.0 and 2.147.1** (D-100): More is a card grid; the phone top bar is a look choice, and a plan card button stays when it is hidden.
- **B9, 2.148.0** (D-101): Tasks on the phone follows design C3 in the Ribbon kit.
- **B10, 2.149.0**: the side bar is a rail and widget title bars carry an icon tile in the Ribbon kit on wide screens.

## Built: wide-screen batch (2.149.1 to 2.157.0, D-103 to D-106)

- Day line labels left-aligned beside tiles; the Ribbon rail gap closed (2.149.1).
- Text boxes and the Markdown editor resize both ways; spacing floors on forms.
- Edit forms open in an in-page detail column (`static/js/detail.js`), a popover or the phone sheet (look key `formAt`, D-103).
- Check-ins desktop landing: start cards and day cards by week with Show more.
- Editable lists (`static/js/lkp.js`, kind `lkp`, Settings, Lists): routine types, check-in choices, then task tags, places, contexts, areas and projects (D-104, D-105).
- Note tags from the task tag list, with a remembered filter.
- Side widgets dock beside every screen when no tab is open (`static/js/dock.js`, kind `dock`, D-106).

## Parked from the wide-screen batch

- Wider layouts for Diary, Routine, Duties and the Check-ins history, using the detail column.
- Tag counts in the Notes folder tree, and a tags widget.

## Parked from batch 6

- Dragging single points of a drawn wordmark shape. Built (2.130.0).
- Converting Appearance to update in place without a full rebuild. Built (2.139.0, D-96): dials, colours and two switches; structural changes still rebuild.

## Parked from batch 5

- Per-icon line weight for Phosphor icons (today only Tabler outline icons take it). Built (2.122.0).
- Saving the Date calculator's inputs. Parked.
- Converting labelled step scales (Effort) to the slider. Dropped (2026-12-01).
- Using the strftime builder for other date displays. Built (2.128.0).

## Parked from this batch

- Category and place icons chosen by the owner (Tasks, Manage categories); built (2.124.0); `static/js/taskicons.js` holds the defaults.
- Drag a card between board columns on a phone. Parked.
- The card style for the desktop list (design B's card grid). Built (2.125.0).

## Parked from the design handoff

- Maximal mode (handoff section 8 item 6): an 8-column phone grid with text that resizes to fit. Next week.
- Workbook, Life story and Outputs widgets: sections 1 to 3 below are not built, so there is no data for them. Each is built with its section.
- Swatch strips for colour overrides: the native hex inputs stay. Built (2.123.0).

## Parked from phase 2

- Synced message history across devices: D-68 keeps it per device; syncing would need a new item kind and a retention rule. Parked.
- A key to toggle Colourful mode (NOBBIE uses `C`). Built (2.117.0): Shift+C, global.
- Tracker items as tree children of their project: the tree covers projects only, and items stay in the list. Next week.
- Category lists for task Categories through the picker: they keep chips, edited in Settings. Parked.
- Tracker saved views as tree children: the tracker's views are not per project. Next week.

## 1. Workbook in daily sittings

**Goal.** Complete the whole workbook inside the app, a small piece each day.

**Note.** The workbook will be built from the glm content model (Phase W), not the .docx.

**Already done**

- `scripts/build_workbook.py` converts the .docx into `content/workbook.json`.
  The v5 document gives 68 chapters and 512 answer boxes.
- `GET /api/workbook` serves it to a signed-in browser.
- Built in XOR (2.168.0, D-123): contents by part, sittings, autosaved answers, skipped prompts, worked examples, the final check, plan sharing for D3 and D4, sitting size and reference chapters in the workbook's settings. Still to build: the Today block, the daily reminder (`workbook`), sittings per day and the canvas widget.

**Data shape** (`content/workbook.json`)

```
{ version, units: [ {
    id,            // "B13" for a worksheet (from its prompt numbers), "r-concept-13-19-..." for a reading
    part,          // Before you begin | Understanding My Past | Planning My Future |
                   // Relapse Prevention Plan | A Clinician's Framework
    number, title, // "Concept 13•19, worksheet", "Warning Signs and the Safety Plan Card"
    kind,          // reading | worksheet
    reference,     // true for glossary, facilitator and clinician chapters: readable, not scheduled
    blocks: [      // in reading order
      { t: "lead" | "h" | "sub" | "p" | "li" | "cap" | "stem" | "warn" | "check", x },
      { t: "call", tone: "do" | "trap" | "warn" | "note", head, x },
      { t: "prompt", id: "B.13.1.1", x } ],
    checks: [text],          // the unit's "Final check" list
    examples: [ { t: "eg", good, label, x, why } | call | ... ]   // "Worked examples"
} ] }
```

**Storage**

- One item per unit: id `wb:<unitId>`, kind `wb`, payload
  `{ answers: { "<promptId>": text }, at: { "<promptId>": ISO time of last edit }, read: [blockIndex of each section heading read], checks: [index], skipped: [promptId] }`.
- Track progress at block level, never by sitting number, so changing the sitting size keeps progress intact.
- **The plan boxes are shared.** Units `D3` and `D4` are the two versions of "My Plan", and the My plan screen already stores those answers in the `plan` item under named keys.
  Read and write D.3.x and D.4.x through the `plan` item so there is one copy. Mapping:
  - D.3: 1.1 `good_matters`, 1.2 `good_ways`, 2.1 `strengths`, 2.2 `lean`, 3.1 `around`, 3.2 `feeling`, 3.3 `online_part`, 4.1 `risk`, 5.1 `device_plan`, 6.1 `signs`, 7.1 `instead`, 8.1 `harm`, 9.1 `team`, 10.1 `conditions`, 11.1 `slip`, 12.1 to 12.7 `online_before`, `online_now`, `online_gave`, `online_avoid`, `online_filled`, `online_unfilled`, `online_add`, 13.1 `signed`.
  - D.4: 1.1, 1.2, 2.1, 2.2, 3.1, 3.2 as above, 4.1 `risk`, 5.1 `safety_plan`, 6.1 `signs`, 7.1 `instead`, 8.1 `harm`, 9.1 `team`, 10.1 `conditions`, 11.1 `slip`, 12.1 `signed`.
  - Schedule only the version chosen on the My plan screen. If none is chosen, ask at that point.

**Sittings**

- Computed in the browser from the units, in document order, skipping `reference` units unless a setting includes them.
- A reading unit is one sitting up to about 600 words; longer ones split at `h` blocks.
- A worksheet unit splits at `h` blocks, grouped until the sitting holds the chosen number of prompts.
- Setting, sitting size: Small (2 prompts), Medium (4), Large (8). Setting, sittings per day: 1 to 3.
- A sitting is finished when its sections are marked read and each prompt is answered or skipped. Skipped prompts come back in a "Skipped" list.
- The unit's worked examples sit behind a "Worked examples" disclosure on every sitting of that unit. The final check list shows on the unit's last sitting.

**Screens**

- `#/workbook`: contents by part, each unit with boxes answered out of total, and a "Continue" button for the next sitting. Any unit can be opened directly.
- `#/workbook/<unitId>/<n>`: one sitting. Breadcrumb (part, number, title, "sitting 2 of 3"), the blocks, autosaving text boxes, then "Done for today" and "Next sitting".
- Today: a "Workbook" block showing the next sitting and its size, and a day-line entry at the workbook reminder time. Add `workbook` to `BLOCKS` in `boot.js` so it can be hidden and reordered.
- Reminder: daily at a time set in Settings (suggest 4:30 pm). Reminder kind `workbook`, neutral wording "Today's sitting is ready". Completing a sitting sets `tick:workbook:<day>`.
- The writing reminder (`settings().showGuard`) shows once at the top of a worksheet sitting when switched on.

**Decisions (2026-12-01).** Defaults: Medium (4 prompts), 1 sitting a day, reminder 4:30 pm, reference chapters readable but not scheduled. A Workbook canvas widget shows the next sitting with Continue, progress bars by part, the skipped count with a link, and the first line and date of the last answer. Planned first of sections 1 to 12 after batch 1.

**Tests.** A unit test for the sitting splitter (pure function). Browser test: open the first sitting, answer, finish, reload, confirm the answer and progress survived and the payload is stored as JSON.

---

## 2. Outputs for named readers

**Goal.** Produce a document for a particular reader from what is in the app. The app builds it; the user saves and sends it. Nothing is transmitted by the app.

**Readers**

- Stored in an item (`outputs`, kind `outputs`): `{ readers: [ { id, name, role, title, note, include: {...} } ] }`.
- Seed four on first open with generic names: "Me", "My lawyer", "Psychologist 1", "Psychologist 2". The user renames them. Real names stay out of the code.
- Readers can be added, renamed, duplicated and removed.

**What a reader's output can include** (each saved per reader)

| Source | Choices |
| --- | --- |
| Workbook, per part and per unit | Full answers / Progress only / Leave out |
| My plan | Full / Leave out |
| Life story | All / chosen tags / Leave out; aliases only, or real names |
| Check-ins | Summary for a date range / Leave out |
| Conditions and reporting record | Include / Leave out |
| Cover note | Free text at the top |

- "Progress only" lists each unit with boxes answered out of total and the first and last edit dates. It shows no answers.
- "Full answers" prints each prompt followed by the answer. Unanswered prompts print as "Not answered yet" or are left out (a per-reader switch).

**Defaults**

- Me: everything, full, real names.
- Psychologist 1 and 2: workbook and plan in full for ticked parts (all ticked to start), check-in summary on, life story on with aliases, conditions off.
- My lawyer: workbook progress only, everything else off until ticked. Header line: "Prepared for my lawyer, for the purpose of obtaining legal advice. Please talk to me before passing this on."

**Building the document**

- All in the browser, from the loaded items.
- `#/outputs`: the reader list. `#/outputs/<readerId>`: that reader's choices with a live count ("14 units, 96 answers").
- "Build" renders a clean print view (`#/print/<readerId>`) with its own print stylesheet: title, reader, date, contents, then sections. Buttons: "Print or save as PDF" (`window.print()`), "Download as HTML" (self-contained file, styles in a `<style>` tag inside the downloaded file only), "Download as text" (Markdown).
- Every page footer: the date built and "Built by the owner from their own notes".
- A built output is not stored. Building again reflects the current answers.

**Decisions (2026-12-01).** Built after Life story so every source exists at first build. Added sources, chosen per reader: Notes (ticked folders), Tasks summary (date range, by project) and People list (alias and relation). No conditions source while section 8 is parked, so drop that row until then. An Outputs canvas widget comes with the section.

**Tests.** Browser test: answer two prompts, build a "progress only" output and confirm no answer text appears in it; build a "full" output and confirm both answers appear.

---

## 3. Life story

**Goal.** A timeline of the owner's life in their own words: dates, places, people under aliases, events, including hard ones.

**Data**

- One item per entry: kind `life`, payload
  `{ title, body, year, month, age, whenText, place, people: [aliasId], tags: [tag], updated }`.
  `year`, `month`, `age` and `whenText` are all optional. Sort by `year` (+ `month`); if only `age` is given, use `birthYear + age`; entries with neither go under "Undated".
- One singleton `lifemeta`: `{ birthYear, tags: [custom tag] }`. People come from the `person` kind (section 7), not from `lifemeta`.
  A person's `who` is the private real identity. `alias` and `relation` are what other readers see.
- Starting tags: family, home and moves, school, work, friends, health, good times, loss, trauma. The user can add tags.

**Screens**

- `#/life`: the timeline, grouped by year (decade headers when long), each entry showing when, place, title and tags. Filter chips by tag and by person. A plain "Add entry" button.
- Entry editor (a dialog or its own route; the body needs room): when fields, place, people as chips chosen from the alias list with "add a new person" inline, tags as chips, title, body.
- `#/life/people`: the alias list, read from the `person` kind. Each row: alias, relation, and the private "who" field.
- Optional setting, off unless the user turns it on: after saving an entry tagged trauma or loss, show a short pause note with a button to the plan card.

**Outputs.** Life story feeds the Outputs screen (see above). With "aliases only", print `alias (relation)` and never `who`.

**Reminders.** None. This section is never pushed at the user.

**Decisions (2026-12-01).** Built after section 7, reading `person`. The editor is its own route, `#/life/<id>`, in Markdown through `mdEditor` with dictation, autosaving. The pause note is kept and is off by default. A Life story canvas widget comes with the section.

**Tests.** Browser test: add two people, add three entries (one with a year, one with only an age, one undated), confirm order; build an aliases-only output and confirm the `who` text is absent.

---

## 4. Reporting register

**Goal.** Track every detail reported to the Registry, what is due next, and each monthly reporting visit. The owner's notes from the public FAQ drive the deadlines (`content/rules/ro.yaml`); the Act, the Registry and the owner's lawyer are the authority (D-12).

**Data**

- `rdetail`: one per reported detail. `category`, `fields{}`, `status` (current or ended), `since`, `until`, `password`, `notes`, `held` (the last accepted values). The password is stored as reported, as plain JSON like every item (D-7).
- `rchange`: `category`, `detailId`, `change` (add, update or end), `happened`, `due` (worked out from `ro.yaml`), `reported`, `method` (portal, in person or phone), `receipt` (`APP...`), `status` (to report, reported, accepted or queried), `notes`.
- `rday`: id `rday:<subject>:<date>`; the subject is a vehicle rego, an address or a workplace. Used for the 3-day count.
- `visit`: monthly visit. `date`, `time`, `place`, `officer`, `prep[]`, `topics[]`, `actions[]` (each with owner and due date), `feeling` 1 to 5, `minutes`, `confirmed[]` (rdetail ids).
- `trip`: dates, each address, outside WA or outside Australia, and whether approval was needed and got.

**Screens**

- `#/register`: "Due now" (overdue first, with a countdown), "What police hold" by category, and "History" (every `rchange`, newest first, with receipt numbers). Old `report` rows show as "Earlier notes" in History.
- Quick actions: "I changed a password", "Contact with a child" (the 24-hour form), "New vehicle, address or workplace", "Plan a trip".
- `#/visits`: schedule (monthly repeat), prep list, after-visit form, and actions carried to the next visit.
- The 3-day prompt is a daily question in the evening check-in: "Any other vehicle, address or workplace today?" Each yes adds an `rday`. The second day in 12 months warns; the third creates an `rchange` due in 3 days.
- Cross-links: the People child flag opens the 24-hour form. Life admin vehicle, ID and subscription (internet account) entries offer "Add to register". Trips feed the Diary.
- Today: a `register` block in `BLOCKS` (due items and the next visit).

**Reminders.** When a change is created, 1 day before it is due, and on the morning it is due. Wording follows the per-kind setting (D-16).

**Outputs.** A reader "Reporting visit": the details currently held, and the changes since the last visit.

**Decisions (2026-12-01).** Built after Outputs (D-12). A Register canvas widget shows Due now countdowns and the next visit. The 12 live `report` items are converted to `rchange`: an agent proposes each row's category, PJ approves, then a one-off script converts (database backup first; a "stop and ask" step).

**Tests.** Unit test for the due-date maths from `ro.yaml`. Browser test: log a password change, mark it reported with a receipt, then confirm the history shows it and it has left "Due now".

---

## 5. GTD core

**Goal.** Capture anything in a few seconds, then sort it later into the right place. Covers inbox and capture, contexts and energy, waiting for, someday, tickler, and areas > goals > projects.

**Built in batch 1 (2.133.0 to 2.138.0, D-95).** The spec below is kept as written; the register change target in Process waits for section 4.

**Decisions (2026-12-01).** Built in batch 1, before the register, because capture feeds every later section. In short:

- Contexts are a separate `context` field with its own chip set (places stay places). Quick-add marker `+` (for example `+phone`). Seeds: phone, home, computer, out, work, errands, anywhere.
- An Inbox screen, `#/inbox`, in the nav with Process, plus Inbox, Waiting and Someday as Tasks views (keys 5, 6, 7), and an Inbox canvas widget (capture box, count, Process, chase today).
- Capture through the palette (unmatched text offers "Capture to inbox" first), a capture button in the header and on the phone bar, and key `i`. Share target: GET `/share` saves an inbox row (no form parsing in the image), plus a manifest Capture shortcut. A share while signed out is held (`/#/inbox?share=<text>`) and saved after sign-in.
- Process sends a line to a task, project, appointment, note (chosen folder), someday, waiting for (who, since, chase date), tickler (defer date) or the bin. Tickler tasks stay hidden until their date; a Deferred filter chip shows them.
- A waiting-for chase date pushes at 09:00 (reminder kind `waiting`) and shows a "Chase today" line on Today.
- The daily plan is a morning check-in step (inbox count, pick 3, drag onto a day line); shutdown extends Close the day (open loops, tomorrow's first step); the weekly check-in gains a review checklist (empty the inbox, projects without a next action, waiting for and someday, next 7 days).
- Areas are an editable list in Tasks, Manage categories, seeded Work, Health, Home, People, Learning, with My plan's good-life text shown beside it. Projects link to areas; goals slot in with section 9.

**Data**

- `inbox`: a captured line of text, saved with its time.
- Tasks gain `context` (own chip set, seeds above), `energy` (low, medium, high; already present), `waiting` (who, since, chase date), `someday`, and `deferUntil` (the tickler).
- Areas come from My plan's good-life goals plus Work. Work tasks live in XO as a Work area with its own projects, contexts and next actions. The chain is area > goal > project > task.

**Screens**

- A capture box in the header of every screen. Ways in: the `Ctrl+K` or `/` shortcut, an Android share target (`share_target` in the manifest, a POST to `/share` that saves an inbox row), and manifest `shortcuts` (Capture, Log mood, Register, Today).
- Rule-based natural-language dates: today, tomorrow, weekday names, "12 Dec", "3pm". No AI is needed here (section 12 adds it later).
- Process view: one entry at a time, sent to a task, appointment, project, note, someday, waiting for, register change or the bin.
- Daily plan (morning): inbox count, pick 3, time-block them onto the day line. Shutdown (evening): close open loops and set tomorrow's first step.
- Weekly review: folded into the weekly check-in as a checklist. It flags projects with no next action.

**Reminders.** Daily plan and shutdown at times set in Settings. A tickler task appears on its `deferUntil` date.

**Tests.** Unit test for the date parser. Browser test: capture a line, process it into a task with a context, and confirm it shows under that context.

---

## 6. Health and mood

**Goal.** A daily record of mood, sleep and urges, and a log of high-risk situations, kept in the owner's own words.

**Data**

- `mood`, one per day: mood and energy 1 to 5, activity tags, sleep (bed, wake, quality), exercise (kind, minutes), optional weight and steps, and urges (0 to 10, trigger, what I did instead).
- `risk`, the high-risk situation log: when, where, who, feeling, warning sign (chosen from My plan `signs`), what I did (from `instead`), outcome.

**Screens**

- A daily mood form, one tap from Today.
- Charts: mood by activity, sleep against mood, urges by time of day.
- The plan card is one tap away from the mood form and the risk log.

**Reminders.** A daily mood prompt at a time set in Settings.

**Decisions (2026-12-01).** Mood, sleep and urges become optional check-in steps, with one `mood` record per day. The risk log is its own screen. Charts use Chart.js vendored locally in `static/vendor/chartjs/`, themed from XO tokens.

**Tests.** Browser test: log a mood entry and a risk entry, then confirm both appear and the warning sign list matches My plan.

---

## 7. People and life admin

**Goal.** One list of people, and the ID, vehicle, subscription and home paperwork that has dates attached.

**Data**

- `person`: name, alias, private "who", relation, role tags (support team, lawyer, psychologist, work, family), phone, has-child flag and exemption note, birthday and dates, keep-in-touch interval, catch-up notes. People, Life story, the plan card team and the register's child-contact reports all read this one kind (D-13).
- Life admin `asset` kinds: ID or licence (expiry), vehicle (rego, insurance, service by date or km), subscription (cost, renewal, cancel-by; feeds spending), and home (lease end, inspections, bond, utilities, jobs).

**Screens**

- A People list with keep-in-touch and birthdays.
- A Life admin list by asset kind, each with its dates.
- Register links as in section 4.

**Reminders.** Each dated field reminds ahead of its date. Keep-in-touch reminds when the interval has passed.

**Decisions (2026-12-01).** Built in full before Life story. All four asset kinds (ID and licences, vehicles, subscriptions, home). Two screens, `#/people` and `#/admin`, each with a canvas widget (upcoming birthdays and catch-ups; next expiries and renewals). Reminder lead times by field type, each entry able to change its own: birthdays 7 days and on the day; expiries and renewals 30 and 7 days; inspections 3 days.

**Tests.** Browser test: add a person with a birthday and an ID with an expiry date, then confirm both reminders are scheduled.

---

## 8. Legal and sessions

**Parked (2026-12-01).** Do not build or prompt again until the owner unparks it.

**Goal.** Keep a legal matter, each psychologist's sessions and the owner's compliance evidence in one place.

**Data**

- `matter`: timeline (hearings, outcomes, orders, conditions linked to Duties), an "ask my lawyer" list, costs and payments, and a documents list (what, where kept, date).
- `session`, one per psychologist visit: prep list ("raise at session"), notes, homework as tasks, fees.
- `compliance`, the evidence log: condition, date, time, place, who saw it. It feeds Outputs.

**Screens**

- A matter page with its timeline and lists.
- A session page with prep, notes and homework.
- A compliance log filtered by condition.

**Reminders.** Hearing dates and session times remind ahead of the day.

**Tests.** Browser test: add a matter with a hearing, a session with homework and a compliance entry, then confirm the homework appears as a task.

---

## 9. Goals and reviews

**Goal.** Set goals in the style that suits, and look back each month and year.

**Data**

- `goal` with a style: SMART (five prompts), free (a rule-based SMART check lists what is missing), or OKR (2 to 4 key results scored 0 to 100). Each has an area, measure, target, date and linked projects.
- Reviews: a daily plan and shutdown (section 5), the GTD weekly review (section 5), a monthly review (goals, spending, mood trends, register health, visit actions) and a year in review (highlights and stats, which feed Life story).

**Screens**

- A goals list by area, with the style shown on each.
- A monthly review form that pulls in the figures. A year in review page.

**Reminders.** Monthly review on the first of the month. Year in review in December.

**Decisions (2026-12-01).** Build as specced. Goals slot into the GTD chain (area > goal > project > task) built in section 5.

**Tests.** Unit test for the SMART check. Browser test: add one goal in each style and complete a monthly review.

---

## 10. Money

**Goal.** A simple spending log, nothing more for now.

**Data.** `spend`: amount, category, note, date. Subscriptions and fees from section 7 feed it.

**Screens.** A log with weekly and monthly totals, and an entry form.

**Reminders.** None by default.

**Decisions (2026-12-01).** The `spend` log sits beside Expenses; subscriptions (section 7) and paid Expenses feed it.

**Tests.** Browser test: add two spends and confirm the weekly total.

---

## 11. Google Calendar two-way

**Goal.** Every entry with a time appears in Google Calendar, and edits there come back to the Diary (D-14).

**Data.** The server holds the OAuth refresh token in `.env`. XO keeps one calendar in Google. Each timed entry stores its Google event id.

**Screens.** A Google Calendar section in Settings with the on and off switch for writing to Google. It is off until the owner switches it on.

**Behaviour.** Push every timed entry. Pull edits and new events into the Diary. The last edit wins, and the change shows in the entry's history.

**Reminders.** None of its own.

**Decisions (2026-12-01).** Built and stub-tested, left off. The owner does the OAuth step and switches it on.

**Tests.** Unit test for the last-edit-wins merge. Browser test with a stubbed Google API: push an appointment and pull an edit back.

---

## 12. AI

### 12a. Assisted writing (D-15)

**Goal.** Help with capture parsing, SMART coaching and review drafts, only when the owner turns each use on (D-15).

**Data.** The Claude API (`claude-sonnet-5-5`), with the key in `.env`. One switch per use in Settings, all off by default.

**Screens.** Before anything is sent, a dialog shows the exact text. The owner sends or cancels.

**Reminders.** None.

**Tests.** Unit test that nothing is sent while a switch is off. Browser test with a stubbed API: the dialog shows the text and cancel sends nothing.

Built (2.153.0): Claude engine and settings (D-107).

### 12b. Agent (D-23)

**Goal.** A Claude agent that keeps notes about the owner, finds patterns across XO and prompts the owner, once the owner switches it on (D-23).

**Data.**

- Claude API through the official `anthropic` Python SDK (`AsyncAnthropic`), model `claude-sonnet-5-5`. `ANTHROPIC_API_KEY` goes in `.env` and is read in `app/config.py` next to the `NOBBIE_*` keys.
- New module `app/claude.py`, built like `app/nobbie.py`: an `enabled()` check, a lazy client, a `ClaudeError` that routes turn into a 502, and an injectable client for tests.
- The settings singleton gains `ai: { enabled: false, reviewAt: "21:00", nudgesPerDay: 2, monthlyTokenCap: 2000000 }`.
- New kinds (no migration, the items table is generic):
  - `ai_memory` (`ai_memory:<uuid>`): `{ text, source: "agent" | "owner", updated }`. Notes about the owner, which the owner can read, edit and delete.
  - `ai_insight` (`ai_insight:<day>:<n>`, `day` set): `{ title, body, evidence: [item ids], type: "pattern" | "question" }`.
  - `ai_nudge` (`ai_nudge:<day>:<n>`): `{ text, at }`, with one one-off reminder of kind `ai_nudge`.
  - `ai_chat` (`ai_chat:<uuid>`): `{ title, messages: [{ role, text, at }] }`.
  - `ai_log` (`ai_log:<YYYY-MM>`): `{ calls: [{ at, use: "review" | "chat", input, output, cache_read, kinds, stop }] }`. The cap reads this.
- Daily review: `scheduler_loop` in `app/push.py` calls `ai_review_due()` on each tick. The review runs once per local day, after `reviewAt` in the user's `tz`, when the agent is on and under the cap.
  - One request. The system prompt and the memory notes come first, behind a `cache_control` breakpoint.
  - Then the last 14 days of every kind as compact JSON, plus `plan`, `settings` (without `ai`) and open tracker items.
  - Structured output (`output_config.format`) with the JSON schema `{ memory: [{ op: add | update | remove, id?, text? }], insights: [...], nudges: [{ time: "HH:MM", text }] }`, at effort `medium`.
  - The server applies the result as item writes and writes nudge reminders straight into `reminders`. Nudges must fall later the same day, at most `nudgesPerDay` of them.
- Chat: `POST /api/ai/chat { chat, text }` runs a tool loop of at most 8 rounds at effort `low`. Tools, all with strict schemas: `find_items(kinds, from_day, to_day, text)`, `get_item(id)`, `save_memory(text, id?)`, `forget_memory(id)`. The reply is stored on the `ai_chat` item.
- `GET /api/ai/preview` returns the exact request body the next review would send. `GET /api/ai/log` returns this month's calls and the total against the cap.
- Every request sends `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`) and checks `stop_reason` before reading content. A refusal is logged and skipped, never retried in a loop.
- Every new route goes through `current_user`. Calls are made only from the server, so the browser makes no off-site requests (`tests/e2e_kits.py`).

**Screens.**

- Insights `#/insights`: recent insights, each linking to its evidence items, and an "About you" list of memory notes with Edit and Delete.
- Chat `#/chat`: one conversation per `ai_chat` item, and a New chat button.
- Settings, Claude agent section:
  - the on and off switch;
  - review time, nudges per day and monthly cap;
  - "Show what the next review sends" (a dialog with the preview);
  - "This month" (the log and the total against the cap).
- Text in `content/text/ai.yaml`. Both screens are registered in `NAV` (`app.yaml`), `VIEWS` (`app.js`) and `SECTIONS` (`boot.js`).
- The agent's prompt applies `docs/voice.md` to what it writes:
  - Australian English, no praise and no verdicts;
  - patterns are reported as what the entries show, with dates;
  - it asks rather than tells.

**Reminders.** Kind `ai_nudge`. Discreet wording is "A note from XO" with the body "Tap to read.", and it opens `#/insights`. Detailed wording is the nudge text. Discreet is the default (D-16).

**Tests.**

- Unit tests with a fake client:
  - nothing is sent while the switch is off, or once the cap is reached;
  - a review writes memory, insights and nudge reminders, and drops nudges already in the past;
  - the chat tool loop stops after 8 rounds;
  - a refusal is logged and writes nothing.
- Browser test with the fake client, switched on by `AI_FAKE=true` in `docker-compose.test.yml`:
  - turn the agent on and open the preview;
  - run a review through `POST /api/ai/review`, which exists only while `AI_FAKE` is set;
  - see an insight, edit a memory note and send a chat message.

**Cost.** Sonnet 5.5 is $2 per million input tokens and $10 per million output, with cache reads at $0.10.

- A review of about 25,000 tokens in and 3,000 out costs about 8 cents, so about $2.50 a month.
- A chat message costs about 1 to 3 cents.
- The default cap of 2,000,000 tokens is roughly $5 to $8 a month.

**Defaults worth vetoing.**

1. The Messages API, with XO running the loop, rather than Managed Agents. The data stays in XO's database, and the loop is small.
2. Effort `medium` for the review and `low` for chat.
3. 14 days of history per review. The memory notes carry the longer view.
4. Review at 21:00, at most 2 nudges a day, and a cap of 2,000,000 tokens a month.
5. Agent text appears only on Insights, Chat and in nudges, never on Today or the check-ins.

---

### 12c. Chat in every module

**One component for every screen.** `static/js/talk.js` exports `talkButton(module, contextFn)`, an `iconButton('tabler/message-chatbot', t('talk.button'))` in each screen's header. It opens `openPopover` (a sheet on a phone) with the conversation. The server side is `POST /api/ai/talk { talk, module, text }`, run as a job like Phase A.

**A Claude turn** returns structured JSON:
```
{ reply,          // one clarifying question, or a short summary when done
  ready,          // enough to file
  urgent,
  filings: [ { module, op: "create" | "append" | "update", target, fields, reason } ] }
```
The server checks each filing against the module's allowed targets and fields, then writes it as a **marked draft**:
- A new item, or a change held beside an existing one, carries `draft: { by: "claude", talk, at }`. It shows the tag "Drafted with help" with Accept and Remove.
- Accept clears `draft` and sets `origin: "claude"`. An edit after accepting sets `origin: "claude-edited"`.
- A drafted task fires no reminder and is left out of exports and outputs until accepted.

**Off-topic.** Every module's instructions list the other modules' targets, so a stray mention files where it belongs, for example a task mentioned while working on the life story.

**Conversations** are stored as `talk:<uuid>`: `{ module, title, messages: [{ role, text, at }], filings: [ids] }`, and can be reopened.

**Voice samples** are PJ's own text and replies only, never unedited accepted drafts, plus the "How I write" note.

| Module | PJ does | Claude does | Files into |
|---|---|---|---|
| **Tasks (first)** | Lists everything on their mind, roughly. Says what feels too much. | Asks GTD clarifying questions one at a time: is it actionable, what done looks like, the next physical action, where, energy, by when, who it waits on. Then proposes an organised plan: projects, next actions, waiting for, someday, and today's three. In "Overwhelmed" mode it narrows to the next three actions only. Weekly review chat. | Tasks (title, project, contexts, places, energy, due, someday, waiting, subtasks), projects in `taskMeta`, Today's three |
| **Good things this year** (for Christabel) | Talks month by month, December 2025 to November 2026. | Asks what happened each month, then polishes it into a list of good and positive things in PJ's voice, in PJ's words. Adds only what PJ said or what XO records (tasks done, routines kept, check-ins since XO began in late November 2026). | A `note` titled "Good things this year", marked draft. Off-topic items go to life story or tasks. Exported by PJ through the existing print and export. |
| **Life story** | Rough memories, any order. | Asks about time, place and the people involved, then polishes each into a timeline entry. | `life` entries (roadmap section 3). People are free text until section 7 People exists. |
| **Inbox** | Nothing new. | Clarifies each item, GTD style. | Tasks, notes, diary appointments |
| **Notes** | Rough note. | Polishes it and splits out stray parts. | The note, plus tasks and life story |
| **Diary** | "Dentist Tuesday after lunch". | Asks for missing time, place and buffer. | Appointments |
| **Goals and the 11 needs** | Talks about a need or a goal. | Questions drawn from Planning My Future. | Goals (roadmap section 9) and workbook prompts, after Phase W |
| **Check-ins** | Writes the check-in as now. | Optional follow-up questions after saving. It never rewrites the answers. | Notes and tasks only |
| **Duties, Bills** | Later | Later | Their own kinds |
| **Money** | Lowest priority: PJ does not use expenses yet. | Not planned. | none |
| **Workbook and RP** | In the GLM app. XO's copy after Phase W. | The GLM app's assistant | GLM sync exchange |

**Order after Phase A**, each with its own planning session:
1. B1: `talk.js` and the talk API, plus Tasks.
2. B2: Good things for Christabel.
3. B3: Life story, with the minimal `life` kind.
4. B4: Inbox, Notes and Diary.
5. W: the workbook in XO from glm, with My plan replaced by the RP section, and the GLM exchange. This waits for the GLM session's reply.
6. B5: Goals and the 11 needs.
7. Money, last.

## Smaller items

- **Change history**: Parked (2026-12-01). A table `item_versions (user_id, item_id, kind, payload, saved_at)`; decided scope was every kind except `tick`, every version kept, a History popover with Restore. Do not prompt again.
- **Nightly backup**: Next week. The owner's user crontab at 02:30 runs `make db-backup`, pruning dumps over 30 days.
- **Google Drive copy of backups**: Parked. When unparked: rclone, copy only, Drive keeps every dump.
- **Export and import (built in batch 1, 2.131.0)**: Settings, My data. Export is a JSON file of every item (deleted ones flagged) plus a readable HTML file laid out by kind, Markdown rendered, deleted items in a last section. Import reads that JSON; the dialog offers Merge (newer wins) or Replace everything (the word REPLACE must be typed). Before an import the browser downloads a full export and the server writes a JSON snapshot to `./backups/snapshots` (mode 0777, mounted at `/srv/xo/backups`).
- **Routine re-nudge (built in batch 1, 2.132.0)**: set per routine item (on or off, own delay), with a default in Settings (off, 20 minutes). The nudge is skipped when the item has been ticked.
- Password change (one request that replaces the password hash): Parked (2026-12-01).
- Offline edits with a queue: dropped (D-112).
- Alembic, before the first schema change: Parked (2026-12-01). Decided scope: a baseline of today's tables, `alembic upgrade head` on start, `create_all` removed.
- More themes, typefaces and layout variants as wanted. See "Styling" in `CLAUDE.md` for what a new dial needs.

## Future Appearance options

NOBBIE's Appearance options that XO has no element for yet. Each needs the element built first; the last column says where XO would use it. Status is from the 2026-12-01 triage.

| NOBBIE option | Element XO would need | Suggested use in XO | Status |
|---|---|---|---|
| Help icons (show, style, size, click or hover) | `?` help popovers | Explain check-in, plan and tracker fields | Parked |
| Tooltip delay, rich tooltips and popovers | A tooltip component | Hover detail on tracker items and dayline entries | Built (2.118.0) |
| Right-click menu, item order by use | A context menu | Quick actions on entries, tasks and tracker rows | Built |
| KPI tile status tone | KPI tiles with a status | Last check-in, tasks today and overdue, inbox count on Today | Built |
| Task button colour | Launcher action cards | A Today launcher for frequent actions | Built |
| Open-in-tab, object type and label icons | Icons on those elements (the icon set exists: `static/js/icons.js`, D-31) | Side-tab links and icons beside list kinds | Built |
| Record tabs limit | A tab cap in `tabs.js` | Limit open side tabs | Parked |
| Filter zoom, JSON size | Filter bars, JSON views | Tracker filters; a raw item view | Parked |
| Month palette | Month colours | Diary and calendar months | Built |
| Discover page | A home page of widgets | A start screen | Parked |
| Iconography | Icon overrides beyond the screen icons | Screen icons are built (D-31); next, icons on widgets and list kinds | Built |
| Identity colours for tiles and pages | Tiles; per-page colours | Nav items and Today blocks | Built |

## XOR (React rebuild)

XOR is built beside XO at `/r` (D-113 to D-116) and moves screens over in batches until cut-over:

1. **R0 (built):** Foundation, Bun/TypeScript build, shared store/look hooks, shell and `/r` tests.
2. **R1:** Component library, gallery at `/r/#/gallery`, stack buttons, sx glyph engine and mixer.
3. **R2:** Appearance in XOR (first screen), using the mixer for Colourful mode, Popovers/dialogs/Glass, Messages, Figures, Colours and Day line glyphs.
4. **R3:** Today in XOR to the Ribbon 2 boards (animated interactive Up next card, day folds with `Sx` glyphs/tiles, stack action buttons).
5. **R4 (built, 2.165.0, D-120):** Routine, Limits and the Cue (`rule`: do, cue, limit, cutoff; form with show-if).
6. **R5 (built, 2.166.0, D-121):** Tasks (touch drag on board, TanStack Table, and/or filters).
7. **R6 (built, 2.167.0, D-122):** Diary, Duties, Bills (hour-grid week, drag to move appointment).
8. **R7 (built, 2.168.0, D-123):** Notes, Check-ins, My plan, workbook (Markdown editor, multi-step sittings, charts).
9. **R8 (built, 2.169.0, D-124):** Inbox, Settings, Tracker, Canvas with every widget, and the shell (keyboard shortcuts, command palette, message history, side pane, dock, undo that survives a reload, no 300-row caps). Cut-over (R8-cut) is planned in Plan Y and waits for PJ.
9a. **Screen grids (built, 2.172.0, D-127, D-128):** XOR layout rules and spacing scale; Today, Diary, Tasks, Duties, Bills, Check-ins and Routine as arrangeable grids of cards. Parked: the other screens on the grid, arranging on a phone, syncing layouts.
10. **R9:** Rules (if this, then that).
