# Appearance conversion plan

Status: approved 2026-12-02 with the recommended answers (D-78). Step 0 shipped in 2.99.2, step 1 in 2.100.0, step 2 in 2.101.0, step 3 in 2.102.0, step 4 in 2.103.0 and step 5 in 2.104.0. Step 6 (docs) is done with it.

Design: the canvas "XO Appearance redesign" (three screens at 2560 wide: Text, Theme and colours, Layout).
Scope: `static/js/views/appearance.js`, three controls in `static/js/ui.js`, the Appearance rules in `static/app.css`, wording in `content/text/appearance.yaml`, and `tests/e2e_look.py`.

## The problem, in the code

The screen holds 92 registered settings in 7 groups and close to 40 accordions, 12 of them colour groups. Four things make it long and cramped on a wide display.

1. **The settings column never splits.** `.look-wide` (app.css 908) is three fixed tracks: a 12 to 13rem tree, one settings column, and a 20rem preview. Inside it `.look-acc` (896 to 897) is a two-column grid whose children all span both columns. On a 2560 wide window the settings sit in one column about 2000 px wide, and every control stretches or floats left in it.
2. **Each number costs five controls.** `rangeDial()` draws a slider, a reset icon, a minus button, a plus button and a number box. Appearance has about 20 dial call sites, plus one dial per font axis (12 for Roboto Flex).
3. **Text styles cost twelve controls a row.** `numStep()` draws minus, value, plus. Four of them a row, 20 rows, with four of the five groups folded shut.
4. **Choices and colours are stacked lists.** `optionCards()` draws one full-width card per option (18 for Pattern style). `colourRow()` draws one row per colour with a "Light" and "Dark" caption and a hex box on every row, spread over 12 "Colours: ..." accordions.

One plain bug adds to it: `axisDials()` prints each axis name twice, once in its own `<span>` and once through `rangeDial()`'s label.

## What stays

- The look model in `boot.js`, look codes, undo, scheduled looks, My themes and the quick Look panel.
- The `reg()` registry in `build()`: every setting is still built once per draw and filed under a group and a cluster. Search, Standard and Advanced, and the changed counts keep working from it.
- The preview's contents, its pop-out and its resize grip.
- Every `data-fk` on a control. The hooks that change are listed under Tests.
- All three kits. The canvas was drawn with Web Awesome; the conversion goes through `ui.js` so `xo`, `daisy` and `wa` all get it.
- Phone and side pane layout. Below 56rem the screen keeps today's single column with accordions and the fold-all button.
- Styles stay in `app.css`. Appearance is an existing screen and shares its classes with the Look panel, so it does not move to Tailwind.

## What changes

### 1. Frame

| Now | After |
|---|---|
| Sections tree in a left column | A row of seven tabs under the page title, each with its changed count |
| Title, note, bar and hint on four lines | One bar: title, search, View, Undo. The device note sits at the right of the tab row |
| Accordions in one column | Panels in columns. A panel is a cluster's title, its changed count, its Reset and its rows |
| Preview fixed at 20rem unless dragged | Preview default grows with the screen: `clamp(20rem, 24cqw, 30rem)`. The grip still overrides it |

The tabs are a `tabStrip()` from `tabs.js`, which already handles the arrow keys; the changed count is a `badge()` inside each tab. The tab buttons keep `data-fk="tab-<group>"`. `tree.js` is untouched; five other modules use it. The `xo-look-tree` key in `localStorage` is retired.

The wide and narrow switch stays where it is (`isWide()`, 56rem, with the `ResizeObserver`), because it decides between panels and `<details>` in JavaScript. Column count is CSS only: `.look-screen` becomes a named container and the panel area lays out by container width, so the side pane and a canvas widget get the right layout without measuring.

### 2. Panels in columns

As built (2.101.0): the panels flow down CSS columns at least 26rem wide (`.look-cards`), so the count follows the window with no per-cluster placement, and reading and Tab order run down each column. A cluster marked `wide` in `ACCS` (Text styles, Widget and tab colours) spans every column. The stack table below was the first idea and is kept for reference.

| Tab | Stack 1 | Stack 2 | Stack 3 | Full row |
|---|---|---|---|---|
| Theme | Mode, theme swatches, accent, Theme families, My themes | Strength and fine-tune, Colourful mode | Scheduled looks | Colours (one panel, the 12 groups in columns) |
| Text | Fonts, base size and size presets | Font axes (one panel for each chosen font that has them) | Text styles (double width, two halves) | |
| Layout | Spacing and size, Radius, Lines and texture | Background pattern, Today layout (double width) | Chips, Canvas widgets | |
| Effects | Messages | Glass, Popovers, Motion | Figures | |
| Modules | Module switches (as a two or three column list) | Module colours, tint and Today colour | | |
| Screens | Kit, clock, opening screen, title and greeting | Wordmark | Side bar, Bottom tabs | Icons, Today blocks, Widget and tab colours |
| Share | Surprise me, look code, paste, reset (one column, 40rem at most) | | | |

Settings that have no cluster today (the "always visible" ones) go into the first panel of their tab.

### 3. One row for every setting

New in `ui.js`: `settingRow(label, control, { hint, changed, onReset, stacked })`.

- Label on the left, control on the right, hint under the label. `stacked` puts a wide control (five segments, a tile grid) on its own line.
- A changed setting shows a dot before its label and a reset icon at the end of the row. An unchanged row shows neither, so the reset icon is no longer drawn 22 times.
- It carries `data-level` and `data-changed`, so `adv()` and the Standard view rule in the stylesheet keep working.

### 4. Three quieter controls

**Dial.** `rangeDial()` gains `compact`: slider and number box only. Minus and plus are removed (no test uses `-less` or `-more`); the number box already steps with the arrow keys because it is `type="number"`. Reset moves to the row and keeps its `data-fk="<id>-reset"`. The preset chips (Smaller, Standard, Larger, Largest) stay where they exist, on a second line. Appearance is the only caller of `rangeDial()`, so the old form can be deleted once every dial has moved.

**Number cell.** The Text styles cells keep `numStep()`, now the same joined 2.5rem spinner as the dials: grey when it follows the default, bold when set. Up and Down step it, Shift steps by ten, Enter commits.

**Tiles and segments.** `optionCards()` gains `compact`: tiles in `repeat(auto-fill, minmax(7.25rem, 1fr))`, the drawn sample on top, the name under it, and the description in the tooltip (`tip.js`). Used for Pattern style, Chip style, Wordmark shape and Kit. Choices with no drawn sample and five options or fewer become `segmented()` with the chosen option's description as the row hint: Next-up block, Day line, Heading loudness, Daily line, Figures.

### 5. Text styles as a table

- On a wide screen all five groups are open and the 20 rows sit in two halves side by side, each with its own Size, Weight, Line, Letter header.
- The "All text" row stays first.
- A row is the name, four compact `numStep()` spinners and the row reset when changed.
- Below 36rem (the existing container query) the row keeps today's narrow form with its summary line and `ts-open-<role>` button.

### 6. Colours as one table

- One "Colours" panel replaces the 12 "Colours: ..." accordions. Its groups flow in `repeat(auto-fit, minmax(22rem, 1fr))` columns, each group a small heading with Light and Dark column captions.
- A cell is the swatch and the hex. The hex stays an `input.xo-hex` so typing a value is still one step and the tests keep working, but it is drawn without a border until focused. A value from the theme is grey; a value set by hand is bold with the row's dot and reset.
- Reset light colours and Reset dark colours sit in the panel head. Per-group reset goes; per-colour reset stays.
- Module colours stay on the Modules tab and use the same cell.

A colour that is not set by hand is labelled with the base colour it follows ("Accent", "Lines"), from `COLOUR_FOLLOWS` in `boot.js`; one with a colour of its own shows its grey hex.

## Wording

New keys, all in `content/text/appearance.yaml`: `row.reset` ("Reset {name}"), `row.changed`, `colours.title`, `colours.set_by_hand` ("{n} set by hand"), and `text_styles.keys_hint`. `acc.colours_prefix` and `tree.*` are retired. Stage only the added lines with `git add -p`, because the owner edits this file live.

## Steps

Each step ships on its own, with a version row, and leaves the screen working.

| Step | Version | Change |
|---|---|---|
| 0 | 2.99.2 | Fix the doubled axis label in `axisDials()`. |
| 1 | 2.100.0 | `settingRow()` and the compact dial. Every dial and plain setting moves to the row. Layout unchanged. |
| 2 | 2.101.0 | Tabs replace the tree; panels in column stacks on wide screens; the one-line bar; the wider preview default. |
| 3 | 2.102.0 | Text styles table: every group open, two halves side by side, compact spinners. |
| 4 | 2.103.0 | The single Colours panel and the new colour cell. |
| 5 | 2.104.0 | Compact tiles and the segmented swaps. |
| 6 | (docs) | `README.md`, `docs/ROADMAP.md`, `HANDOFF.md`, and one entry in `docs/decisions.md` for each answer below. |

Steps 3, 4 and 5 do not depend on each other and can run in any order after step 2.

## Tests

`tests/e2e_look.py` needs these edits; nothing else in it should change.

| Hook now | Count | After |
|---|---|---|
| `[data-key="<group>"] > .tree-row .badge` | 4 | `[data-fk="tab-<group>"] .badge` |
| `.look-cols > .xo-tree` | 1 | `.look-tabs [role=tablist]` |
| `[data-fk="ts-group-<group>"]` click before a row | 1 | Removed at desktop width (groups are open); kept in the narrow test |
| `[data-fk="ts-open-<role>"]` | 3 | Unchanged: the row name stays a button |
| `#acc-<cluster>` open or closed | about 15 | At desktop width the panel is always open: drop the open step, keep the selector as the panel's id |
| `[data-fk="hero:banner"]`, `dayline:cards` and other `key:value` hooks | all | Unchanged: `fkAll()` names segments and tiles the same way |
| `[data-fk="col-<token>-<mode>"] input.xo-hex` | 4 | Unchanged |

New checks:

- At 2560 wide the Text tab has three stacks side by side and the page does not scroll sideways.
- At 1280 wide there are fewer stacks and the preview is still docked.
- At 390 wide the layout is today's: accordions, fold-all, preview in a disclosure.
- A dial row has no minus or plus button and shows its reset only when changed.
- A Text styles cell steps with the arrow keys and turns bold when set.
- `tests/e2e_kits.py`: the row, the compact dial and the number cell in all three kits.

`make shots` gains a 2560 wide pass for Appearance. Before calling any step done: API tests, both browser tests, light and dark, two themes, 360 px and desktop.

## Risks

- **Focus after a redraw.** `dial()` puts focus back by element id after `redraw()`. The row wrapper must not change those ids.
- **Side pane and canvas widget.** Both are narrow, so they take the accordion path. `tests/e2e_pane.py` and `tests/e2e_canvas.py` cover them and must stay green without edits.
- **Wide panels at middle widths.** A double-width panel beside two stacks needs about 96rem. Below that it wraps to its own row; the column check at 1280 guards this.
- **Touch.** Without minus and plus, a one-step change on a phone is a slider nudge or typing a number. See the first question.

## Not in this plan

New Appearance options, the look model, look codes, the Look panel and the Settings screen.

## Answers (owner, 2026-12-02, D-78)

1. **Number controls.** Minus, plus and reset stay, as one spinner on every number control: the dials and the Text styles cells. The spinner is 2.5rem high like the slider and the buttons, with smaller figures. Minus, plus and reset use Tabler icons.
2. **Tile descriptions.** Tooltip only.
3. **Per-group colour reset.** Removed. Reset light colours, Reset dark colours and the reset on each colour stay.
4. **Tabs for seven groups.** Accepted. Search finds a cluster.
5. **Step order.** As written: text styles, then colours, then tiles.

Target screens: a phone 1440 px across (about 412 CSS px), the Boox Air 6C at 930 and 1860, and a 5120x2160 desktop at 100% scaling (5084x2124 after the 36 px taskbar and 36 px vertical tabs). 360 px is not a target; its screenshot check is removed.
