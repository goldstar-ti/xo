# Tableau: the desktop layer of Ribbon 2

Plan written 2026-12-04 against `main` at `5adefa5` (2.173.0, last decision D-129). Read it with `CLAUDE.md`, `docs/layout.md`, `docs/components.md` and `HANDOFF.md`.

Design boards: the "react components" page of the XO Appearance redesign canvas, board **Tableau, components** (`Tableau.dc.html`), at https://claude.ai/artifact/J2iLB3ihrfAR9WKHreftAr. It is interactive: press Play and drag the density dials. The Ribbon gallery board (`GalleryRibbon.dc.html`) beside it is the phone and tablet baseline.

## 1. What Tableau is

The name runs desk, desktop, table, tableau. Tableau is a desktop layer of the existing Ribbon 2 kit (`static/kit-ribbon.css`, the Bridge boards), not a fourth kit. Ribbon keeps its shapes, colours, module tints, folds, stack buttons and lead cards. Where the owner sits at a desk with a mouse and keyboard, Tableau relaxes three XO rules and adds a density panel:

1. **Tap targets are not a floor on desktop.** The 2.5rem minimum (CLAUDE.md, Styling) still holds on touch. Under Tableau, a control is as tall as the density dials say, down to 24 px. The keyboard focus ring stays visible at every size.
2. **Shadows and CSS effects are allowed.** Elevation, hover lifts, sheens, glows, frosted bars, backdrop blur and small animations. They still come from the colour tokens only, and `prefers-reduced-motion` plus the Appearance Motion choice still stop movement.
3. **Keyboard first.** Shortcut hints sit on the controls they trigger (buttons, menu rows, tabs, the pager, the palette), not only in the `?` list.

Nothing about the phone changes. Nothing about the xo, daisy or wa kits changes.

## 2. When it applies

`boot.js` sets `data-desk="tableau"` on `<html>` when all of these hold:

- the kit is `ribbon` (in XOR and in the current app),
- the new look choice `desk` is `auto` (default) or `on`,
- for `auto`: `matchMedia('(min-width: 60rem) and (pointer: fine) and (hover: hover)')` matches. `on` forces it at any width with a fine pointer; `off` never sets it.

`boot.js` already re-applies on a `(min-width: 40rem) and (pointer: fine)` change listener; add the Tableau query beside it so resizing or docking a laptop switches live.

Every Tableau rule is scoped `:root[data-kit="ribbon"][data-desk="tableau"]`. The 5K rail block (`@media (min-width: 100rem)`) stays as it is and gains the Tableau sizes when both apply.

## 3. Density

### 3.1 Dials

Thirteen dials, in three groups, as on the board. All lengths are px so the owner can read them against the Measured list; they render through CSS custom properties so `--zoom` still scales the whole page.

| Group | Dial | Look key | CSS variable | Range, step | Regular |
|---|---|---|---|---|---|
| Controls | Control height | `tb.h` | `--tb-h` | 24 to 40, 2 | 32 |
| | Padding, left and right | `tb.px` | `--tb-px` | 6 to 16, 1 | 12 |
| | Icon to label | `tb.ig` | `--tb-ig` | 2 to 10, 1 | 8 |
| | Text size | `tb.fs` | `--tb-fs` | 12 to 15, 0.5 | 13 |
| | Tag height, share of a control | `tb.tagk` | `--tb-tagk` | 0.5 to 1, 0.02 | 0.62 |
| Gaps | Between buttons | `tb.gap` | `--tb-gap` | 2 to 12, 1 | 6 |
| | Between chips | `tb.cgap` | `--tb-cgap` | 2 to 10, 1 | 4 |
| | Label to field | `tb.lg` | `--tb-lg` | 0 to 10, 1 | 6 |
| | Between cards and columns | `tb.cardgap` | `--tb-cardgap` | 8 to 28, 2 | 16 |
| Rows, cards and bars | Row height | `tb.row` | `--tb-row` | 26 to 48, 2 | 40 |
| | Card padding | `tb.pad` | `--tb-pad` | 6 to 20, 1 | 10 |
| | Top bar height | `tb.bar` | `--tb-bar` | 40 to 64, 2 | 52 |
| | Corners | `tb.r` | `--tb-r` | 0 to 16, 1 | 8 |

Derived in CSS, not dials: `--tb-h-sm: calc(var(--tb-h) - 4px)` (small buttons, chips, icon buttons, menu rows), `--tb-r-lg: calc(var(--tb-r) + 4px)` (cards, lead cards, widget cards), card head `calc(var(--tb-h) + 12px)`, tag `calc(var(--tb-h) * var(--tb-tagk))`, segmented thumb `calc(var(--tb-h-sm) - 4px)`.

### 3.2 Presets

| Preset | h | px | ig | fs | tagk | gap | cgap | lg | cardgap | row | pad | bar | r |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Roomy | 40 | 16 | 8 | 14 | 0.6 | 10 | 8 | 8 | 24 | 48 | 16 | 64 | 10 |
| Regular | 32 | 12 | 8 | 13 | 0.62 | 6 | 4 | 6 | 16 | 40 | 10 | 52 | 8 |
| Compact | 28 | 10 | 6 | 13 | 0.64 | 4 | 4 | 4 | 12 | 32 | 8 | 44 | 7 |
| Dense | 24 | 8 | 4 | 12 | 0.7 | 3 | 3 | 2 | 8 | 26 | 6 | 40 | 6 |

A preset button shows pressed while every dial matches it. Moving one dial leaves no preset pressed; the dials keep the owner's values.

### 3.3 How it relates to the existing dials

The look already has `space` (`--d`), `chrome`, `zoom`, `btnH` (`--bh`), `btnPad` (`--bp`) and `btnGap`. Those stay global and keep working in every kit and on the phone. Tableau's dials are a separate `tb` object that only paints under `data-desk="tableau"`, so a desktop setting never shrinks the phone. Where a Tableau rule replaces a size that today reads `--d` or `--bh`, it uses the Tableau variable instead. `zoom` still scales everything.

### 3.4 Keys

| Action | Default key | id | Scope |
|---|---|---|---|
| Tighter (next preset down: Roomy, Regular, Compact, Dense) | Alt+- | `global.denser` | global |
| Looser (next preset up) | Alt+= | `global.looser` | global |

- One `ACTIONS` entry each in `static/js/keymap.js`, wording in `content/text/keys.yaml`. Both apps read the same registry; XOR registers the runs in `web/src/shell/keys.ts` with `registerGlobal`.
- Match on `e.code` (`Minus`, `Equal`, plus `NumpadSubtract`, `NumpadAdd`), not `e.key`: on a Mac, Option+- types an en dash and Option+= types a not-equal sign. Extend the `altCode` path in `matchKey()` (today it only maps `Key[A-Z]` and `Digit\d`) to cover `Minus` and `Equal`.
- Do not use Ctrl+- or Ctrl+=: the browser zooms on those.
- From a custom position (no preset pressed), Tighter goes to the nearest preset with a smaller control height, Looser to the nearest larger one.
- Each step shows a neutral toast through `notify()`: "Density: Compact." with Undo. Outside Tableau (phone, or another kit) the keys do nothing and say so once: "Density dials work in the Ribbon kit on a desktop."
- The gallery keeps its own screen-scope keys from the board: J and K for sections, F to fold, `/` to find, D for the Density tab. Do not use I for the Inspector tab: `i` is `global.capture`. Use Shift+I or leave the tab on click only.

### 3.5 Where the owner sets it

- **Appearance**, Layout tab, a new accordion "Desktop (Tableau)", marked Advanced except the preset row. Contents: the `desk` choice (Automatic, On, Off), the preset row, the thirteen dials as `rangeDial()` / `RangeDial` rows grouped as above with a changed dot per dial, the Effects choice (3.6), and a Measured list (button, small button, tag, row, card head, top bar) computed from the dials. The accordion shows a note when Tableau is not active on this device ("Shown on a desktop with a mouse in the Ribbon kit").
- **The gallery side panel** (section 5) holds the same controls, bound to the same look, so changes there apply to the whole app.
- The look stays on the device under `xo-look` (rule 4). The `XO2-` look code carries `tb`, `desk` and `deskFx` like any other key.

### 3.6 Effects

Look choice `deskFx`: `full` (default) or `flat`. Flat sets every elevation variable to a 1px line ring, removes sheens and glows, and stops Tableau's own transitions. Motion: Tableau animations also stop under `data-xo-motion` reduce or `prefers-reduced-motion`, whatever `deskFx` says.

## 4. The visual layer

All under `:root[data-kit="ribbon"][data-desk="tableau"]`, in a new file `static/kit-tableau.css` loaded after `kit-ribbon.css` in both apps (add it to `SHELL` in `static/sw.js` and bump `CACHE`). XOR-only components add their Tableau rules to `web/src/r.css` in a marked block.

### 4.1 Effect tokens

Defined on `:root[data-kit="ribbon"][data-desk="tableau"]`, from colour tokens only:

```css
--tb-shade: var(--ink);                        /* black in dark schemes: set in the dark block */
--tb-e1: 0 0 0 1px color-mix(in oklab, var(--tb-shade) 7%, transparent), 0 1px 2px color-mix(in oklab, var(--tb-shade) 8%, transparent);
--tb-e2: 0 0 0 1px color-mix(in oklab, var(--tb-shade) 7%, transparent), 0 2px 4px color-mix(in oklab, var(--tb-shade) 6%, transparent), 0 8px 20px color-mix(in oklab, var(--tb-shade) 9%, transparent);
--tb-e3: 0 0 0 1px color-mix(in oklab, var(--tb-shade) 9%, transparent), 0 4px 8px color-mix(in oklab, var(--tb-shade) 8%, transparent), 0 16px 40px color-mix(in oklab, var(--tb-shade) 16%, transparent);
--tb-sheen: linear-gradient(180deg, color-mix(in oklab, var(--leaf-ink) 16%, transparent), transparent 60%);
--tb-hi: inset 0 1px 0 color-mix(in oklab, var(--leaf-ink) 22%, transparent);
--tb-glow: 0 2px 10px color-mix(in oklab, var(--m, var(--leaf)) 35%, transparent);
--tb-focus: 0 0 0 2px var(--paper), 0 0 0 4px var(--ochre);
--tb-ease: cubic-bezier(.2, .7, .2, 1);
```

The dark scheme sets `--tb-shade` to black (a dark theme's `--ink` is light, so its shadows would glow). Use the existing dark selector in `boot.js` / `app.css`, not a theme list. `deskFx="flat"` sets `--tb-e1`, `--tb-e2`, `--tb-e3` to `0 0 0 1px var(--line)` and `--tb-sheen`, `--tb-hi`, `--tb-glow` to none.

Ochre stays attention-only. The focus ring is the only new use of `--ochre`, as it is today.

### 4.2 Component by component

Ribbon class names first; XOR uses the same DOM (`tests/e2e_r.py` parity), so one rule covers both apps.

| Component | Tableau treatment |
|---|---|
| Buttons (`.primary`, `.ghost`, `button.primary`) | Height `--tb-h`, padding `--tb-px`, gap `--tb-ig`, text `--tb-fs`. Primary: `--tb-sheen` over `--m`, `--tb-hi`, `--tb-e1`; hover lifts 1px to `--tb-e2` plus `--tb-glow`; active scales to 0.98. Ghost: surface fill with `--tb-e1`, hover `--tb-e2`. Danger keeps its own colour. |
| Small buttons, icon buttons (`.xo-icon-btn`) | `--tb-h-sm` square; hover tint as today. A "solid" icon button (pager, inspector) adds `--tb-e1`. |
| Chips (`.chip`) | `--tb-h-sm` tall (was 2.5rem), padding `--tb-px` minus 2px, gap `--tb-cgap` in a chip row. Off: surface with `--tb-e1`, hover `--tb-e2`. On: `--tb-sheen` over `--m`, `--tb-hi`, `--tb-glow`. Toned chips keep their tints. |
| Tags, badges, count pills | Height from `--tb-tagk`. |
| Fields (`input`, `select`, `textarea`) | Height `--tb-h` (textarea keeps its own height), inset shadow plus a 1px line ring; hover ring in `--muted`; focus ring in `--leaf` with a 4px soft halo. Label to field and field to hint `--tb-lg`. On wide forms, labels sit beside fields (a two-column field grid) where the form is wider than 40rem. |
| Segmented (`.xo-seg`) | Inset track, raised thumb (`--tb-e1`), thumb height `--tb-h-sm` minus 4px. |
| Folds (`details.xo-disc`) | Summary height `--tb-h` plus 2px (was 2.875rem); a soft gradient head from `--m-soft`; count pill as in Ribbon; F key hint on the head. |
| Rows (`.link-row`, rows in folds, `.task-card`) | `--tb-row` tall (was 3.5rem min), one line with the sub-line inline after the title, `--tb-e1`, hover `--tb-e2`, the chevron nudges 2px right on hover. |
| Lead card (`.xo-lead`) | Gradient from `--m` towards ink, a radial highlight, `--tb-hi`, `--tb-e2` plus a coloured drop shadow; tags on it get a light frosted fill. |
| Cards and widgets (`.xo-w`, `.gal-card`, `.more-card`, check-in cards) | `--tb-r-lg`, `--tb-e1`, padding `--tb-pad`; head height `calc(var(--tb-h) + 12px)`; head icon tile gets `--tb-sheen` and `--tb-hi`. Widget tools still show on hover or focus. |
| Grid gaps (ScreenGrid, `.gal-grid`, columns) | `--tb-cardgap`. |
| Top bar and app bar | Height `--tb-bar`, frosted: `color-mix(in oklab, var(--paper) 78%, transparent)` with `backdrop-filter: blur(14px) saturate(1.2)`, a hairline under it. Sticky. |
| 5K rail | Unchanged shape; active item gets `--tb-e1`. |
| Menus, popovers, palette | Frosted surface (92% surface, blur 12px), `--tb-e3`, menu rows `--tb-h-sm` with key caps right-aligned. The command palette groups rows under small headings and shows each row's key. |
| Dialogs | Backdrop dims with `color-mix(in oklab, var(--tb-shade) 35%, transparent)` and blurs 4px; the dialog sits on `--tb-e3`. Cancel shows Esc, the confirm button shows Enter. |
| Tooltips (`static/js/tip.js`, `web/src/ui/Tips.tsx`) | Ink background, `--tb-e3`, fade in after 400 ms, key caps inline. |
| Toasts | Frosted, `--tb-e3`, a 2px timer line along the bottom that shrinks over the toast's life; Undo as a plain link. |
| Progress | A soft sheen runs along the bar every 2.4s (stopped under reduced motion). |
| Sort lists (`SortList`, helm cards, canvas drag) | The dragged row lifts to `--tb-e3` and tilts -0.6deg; a 2px `--leaf` drop line marks the target; Alt+Up and Alt+Down hints on the focused row. |
| Tabs (`.tabs`, `TabStrip`) | 2px `--m` underline that slides between tabs (transition on a pseudo-element); number key hints when a screen binds them. |
| Stack buttons (`.xo-stack`) | 64 by 52 px tiles, `--tb-e1`, hover lift; selected uses sheen and glow. The small stack group becomes a segmented row. |
| Links (`.xo-link`) | Lift and go styles from the gallery brief (underline lift on hover; go adds the wipe and arrow nudge). Unchanged by Tableau except text size `--tb-fs`. |
| Key caps (`KeyCaps`, `.kbd`) | 18px caps with a bottom inset edge; on a filled button they take a translucent `--leaf-ink` fill. |

### 4.3 Shortcut hints on controls

Add an optional `keys` prop (React) / option (`ui.js`) to Button, IconButton, menu items and TabStrip. It sets `aria-keyshortcuts` (already read by `tip.js`) and, under Tableau only, renders a `KeyCaps` after the label. The caps read the owner's binding through `keyFor(id)` so a rebound key shows the new one. On touch and in other kits the caps are not drawn (CSS `display: none` outside Tableau), so phone layouts do not change. Start with: Save (Ctrl+S where a form binds it), the palette button, New task (N), Fold all (Shift+F where bound), dialog Cancel and Confirm, menu rows that have actions in `ACTIONS`.

## 5. The gallery under Tableau

`/r/#/gallery` (`web/src/gallery/`, D-125) becomes a three-column desk layout when Tableau is active, as on the board:

1. **Left, sticky:** page title, one-line intro, the section list (icon, name, count; current section highlighted from scroll position) and a Keys card (J and K, `/`, F, Tab, D, Alt+- and Alt+=). Replaces the chip ribbon nav at this width.
2. **Centre:** the existing section cards. Each spec tile becomes selectable: click or Enter selects it (2px `--leaf` ring plus `--tb-e2`), hover lifts it.
3. **Right, sticky:** a panel with two tabs.
   - **Density** (default): the controls from 3.5, bound to the live look.
   - **Inspector**: the selected component's name, a large preview on a dotted ground, a State switch (Rest, Hover, Focus, Press, Off) that pins the state with a class the sample CSS reads, its props as controls where the gallery already has them, the tokens it reads, a usage snippet and the source path (`web/src/ui/<Name>.tsx`). Props and tokens come from a small table in `web/src/gallery/meta.ts`, one entry per spec; specs without an entry show name, preview and path only.

Below Tableau's width or with another kit the gallery stays exactly as D-125 left it. The `[data-gal-example]` wrappers and their contents must not change: `tests/e2e_r.py` compares them with `ui.js`.

## 6. Rule and documentation changes

- `CLAUDE.md`, Styling: change "Tap targets at least 2.5rem" to "Tap targets at least 2.5rem on touch. The Tableau layer (Ribbon kit, desktop pointer) sizes controls from its density dials instead; keyboard focus stays visible at every size." Add one line under Styling for `static/kit-tableau.css` and the `--tb-*` variables, and one for the effect tokens ("shadows and effects only through `--tb-e1` to `--tb-e3`, `--tb-sheen`, `--tb-hi`, `--tb-glow`, and only under Tableau").
- `CLAUDE.md`, Front end layout: add `static/kit-tableau.css`.
- `docs/layout.md`: add L12, "Tableau density": desktop sizes come from `--tb-*`, never from fixed px or rem in a Tableau rule; L11 (labels never clip) holds at Dense.
- `docs/components.md`: a Tableau column or note per component (what changes, the `keys` prop).
- `docs/decisions.md`: D-130 (Tableau is a desktop layer of Ribbon 2, with when it applies and why not a fourth kit), D-131 (the tap-target and no-shadow rules are relaxed on desktop under Tableau; effect tokens), D-132 (density dials, presets, Alt+- and Alt+=, `e.code` matching, separate from `space` and `btnH`), D-133 (gallery desk layout with Density and Inspector panel). Renumber if `main` has moved on.
- `docs/version-history.md` and `app/version.py`: one minor bump per shipped phase below.
- `README.md` and `docs/ROADMAP.md`: describe Tableau where they describe the kits.
- `content/text/appearance.yaml` (accordion, dial labels and hints, presets, effects, measured rows, the inactive note), `content/text/keys.yaml` (two actions), `content/text/gallery.yaml` (panel tabs, inspector labels, keys card). No inline strings.

## 7. Phases

Each phase ends with its tests green, a version bump, a `docs/version-history.md` row and the decision it introduces. Commit per phase.

| Phase | Scope | Version | Decision |
|---|---|---|---|
| T1 | `desk`, `deskFx` and `tb` in `boot.js` (`DEFAULT_LOOK`, `CHOICES`, clamps in `cleanLook()`, `apply()` sets `data-desk`, `data-desk-fx` and the thirteen `--tb-*` variables, media listener), `web/src/xo/look.ts` types, look code round trip. No visual change yet. | 2.174.0 | D-130 |
| T2 | `static/kit-tableau.css` with sizes only (4.2, sizes column): buttons, icon buttons, chips, tags, fields, segmented, folds, rows, cards, grid gaps, top bar, menus. Load it in both apps, `SHELL` and `CACHE` in `sw.js`. CLAUDE.md tap-target wording. | 2.175.0 | D-131 (sizes part) |
| T3 | Effects: tokens (4.1), elevation, hover lifts, sheens, glows, frosted bars and overlays, dialog backdrop, toast timer, progress sheen, drag lift, sliding tab underline; `deskFx` flat; reduced motion. | 2.176.0 | D-131 (effects part) |
| T4 | Appearance accordion "Desktop (Tableau)" in both apps (`views/appearance.js` with `adv()` and defaults for changed dots; `web/src/appearance/registry.ts` and `tabs.tsx`), Measured list, the two keys with `e.code` matching and the toast with Undo. | 2.177.0 | D-132 |
| T5 | Key caps on controls: `keys` option in `ui.js` and prop in `Button`, `IconButton`, `Menu`, `TabStrip`; `keyFor()` lookup; drawn only under Tableau. | 2.178.0 | in D-132 |
| T6 | Gallery desk layout (section 5): left list and keys card, selectable specs, Density tab, Inspector tab with `meta.ts`. | 2.179.0 | D-133 |
| T7 | Docs pass (section 6), screenshots via `make shots`, handoff. | patch | none |

## 8. Tests

- **New `tests/e2e_tableau.py`** (both apps where the screen exists), run in `make test-e2e`:
  1. At 1440 wide with a fine pointer and kit `ribbon`: `html[data-desk="tableau"]` is set; at 390 with `has_touch`/coarse pointer it is not; with kit `xo` it is not; `desk: off` clears it; `desk: on` sets it at 1000 wide.
  2. Regular: a primary button measures 32 px, a chip 28 px, a link row 40 px, the top bar 52 px. Dense: 24, 20, 26, 40. Measure with `getBoundingClientRect`.
  3. Alt+- from Regular gives Compact, again gives Dense, again stays Dense with no error; Alt+= walks back. Send the keys with `code` set (`Minus`, `Equal`) and with the Mac characters in `key` (en dash, not-equal) to prove `e.code` matching. Ctrl+- is not intercepted.
  4. A dial change in the gallery Density tab changes the same variable on `<html>`, and survives a reload (the look is in `localStorage`).
  5. `deskFx: flat`: a primary button's computed `box-shadow` has no blur radius above 0; with `full` it does. Under `reducedMotion: 'reduce'` no Tableau element has a running animation (`document.getAnimations()` filtered to Tableau classes is empty).
  6. Focus: Tab to a 24 px button at Dense; its computed `box-shadow` or outline includes the ochre ring.
  7. L11 at Dense and Roomy on Today, Tasks, Settings, Appearance and the gallery at 1280 and 1920: no label with `scrollWidth > clientWidth` (reuse the helper from `tests/e2e_r_layout.py`).
  8. The look code round trip keeps `tb`, `desk` and `deskFx`.
- **Existing suites stay green:** `tests/e2e_r.py` parity (no DOM change in `[data-gal-example]`), `tests/e2e_look.py`, `tests/e2e_kits.py` (no off-site requests; the new CSS is local), `tests/e2e_r_layout.py`, `tests/e2e_phone.py` (nothing changes under 60rem or on touch).
- `make test-api`, `make lint`. Stage new wording before the browser tests (`git add content/text/<file>`, `git add -p` on shared files; never the owner's unstaged edits).
- Run one test lane at a time on the `xo-test` compose project (HANDOFF, Plan Z2).

## 9. Done when

- Every phase's tests pass, plus the full `make test-e2e`.
- Checked at 1280, 1440, 1920 and 5120 wide, light and dark, in at least two themes (foliage and space-dark, say), at Roomy, Regular and Dense, with Effects full and flat.
- The phone at 390 and a touch tablet look exactly as before (compare `make shots` output with the last run).
- `README.md`, `docs/ROADMAP.md`, `docs/components.md`, `docs/layout.md`, `CLAUDE.md`, `HANDOFF.md`, the decisions and the version history describe what exists.

## 10. Defaults worth vetoing

1. Tableau turns on by itself (`desk: auto`) for a fine pointer from 60rem wide in the Ribbon kit.
2. Regular is 32 px controls, 40 px rows, a 52 px top bar.
3. Effects default to full.
4. Tableau dials are separate from Spacing (`space`) and Button height (`btnH`), so the phone never changes.
5. Key caps show on controls under Tableau only.
6. The gallery side panel opens on Density, not the Inspector.
7. No key for the Inspector tab (I is Capture).

## 11. Out of scope

- A Tableau look for the xo, daisy or wa kits.
- Converting existing screens to Tailwind (needs the owner's approval of a conversion plan).
- Any security header or control (owner's rule).
- Removing the `X-XO: 1` header check.
