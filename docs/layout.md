# XOR layout and spacing rules

These rules cover every XOR screen (`web/`). Styles live in `web/src/r.css`, never in `static/app.css` or `static/kit-ribbon.css`.

1. **L1: Every XOR screen root carries `screen`.** It is a flex column whose blocks are `--sp-5` apart. Nothing in XOR relies on `#view > X`: target the screen's own class. Why: one gap rule replaces per-screen margins.
2. **L2: Spacing comes from the scale.** `--sp-1` 0.25, `--sp-2` 0.5, `--sp-3` 0.75, `--sp-4` 1, `--sp-5` 1.5, `--sp-6` 2.25 (rem times `--d`). Inside a control use `--sp-1` to `--sp-2`; between controls in a row and under a heading use `--sp-3`; between blocks and between grid cards use `--sp-5`; between text columns use `--sp-6`. Raw rem only for hairlines, icon sizes and tap-target minimums. Why: the density dial then scales everything together.
3. **L3: One left edge and one right edge per card.** A box with a border, rule or background never has its own `max-width`; only plain text may cap at `--measure` (38rem). Why: boxes of different widths in one column look broken.
4. **L4: A section heading row puts the heading left and its link right.** The rule under it is the next block's top border and runs full width, so the rule and the link end together. Why: the link and the rule share one right edge.
5. **L5: A row mixing labelled controls (label above) and plain buttons aligns them on their bottom edge.** Why: the controls then sit on one line whatever their labels.
6. **L6: Content in a row or card starts at the left.** Only icon-only tiles centre. Why: a ragged left edge is harder to scan.
7. **L7: Every screen uses the full width of `.main`.** Screens made of blocks lay their blocks out as `ScreenGrid` cards (L10). Forms flow their field groups into `--form-col` (22rem) columns. Running prose caps at `--measure`. Lists inside a wide card flow into as many `--col-min` (26rem) columns as fit. The Notes editor fills the window height. Why: wide screens should not leave half the window empty.
8. **L8: Times in a list share one gutter width, including the Now row.** Why: the eye follows the times down a single column.
9. **L9: Only tokens that exist.** `tests/e2e_r_layout.py` measures these rules; run it after any layout change. Why: an unknown variable fails silently.
10. **L10: Screens are grids of cards** (`web/src/screen/ScreenGrid.tsx`): no chrome, Arrange to move and resize, heights fit content unless pinned, layout per device, phone and narrow windows stack the cards.
11. **L11: Labels never clip.** A button, chip, tab, segmented option or field label shows its whole text. It grows to fit, and its row wraps to a new line. Ellipsis is allowed only for the owner's own content in dense rows (task table cells, week-grid appointments, the Next up line, pane tabs, side bar labels), and that element carries a `title` with the full text. Why: a clipped label hides what the control does. Rows of controls wrap; they do not scroll sideways, except the allow-listed tables, grids and panes (task table, week grid, shell pane, side bar, virtual lists, editors).

## Checking by eye

Look at 412, 1920 and 5120 wide, in the xo and Ribbon kits. `make shots` writes the `r-*` files into `.scratch/shots`.
