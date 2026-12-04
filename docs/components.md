# XOR components

The live catalogue is the gallery at `/r/#/gallery`. Every component follows the active look (`xo` and `ribbon` kits, light and dark).

The gallery groups examples into cards, one per section; each example sits in a tile captioned with its component name (`gallery.specs` in `content/text/gallery.yaml`). A new example is a `Spec` in its section file plus its caption there.

## Rules

- Emit the same DOM and class names as the `xo` kit so `static/app.css` and `static/kit-ribbon.css` style each control unchanged.
- Put styles for XOR-only components in `web/src/r.css` using theme tokens and dials only.
- Read all user-facing wording through `t()` from `content/text/`.
- Pass extra props through to the root element (`data-fk`, `id`, `className` merged) so focus keys and layout hooks keep working.

## Catalogue

| Component | File | Use it when |
|---|---|---|
| `Icon` | `web/src/ui/Icon.tsx` | Drawing any Phosphor or Tabler icon by value |
| `Button` | `web/src/ui/Button.tsx` | Primary, ghost, danger or full-row button actions |
| `IconButton` | `web/src/ui/IconButton.tsx` | A frequent action with a well-known icon and accessible label |
| `PlainLink` | `web/src/ui/PlainLink.tsx` | A minor text-styled link or button action |
| `Chip` | `web/src/ui/Chip.tsx` | Toggleable filter, tag, category or check-in choices |
| `Tag` | `web/src/ui/Tag.tsx` | Status pills (accent, neutral, warning, danger, success) |
| `Badge` | `web/src/ui/Badge.tsx` | Small counts or short status markers |
| `KeyCaps` | `web/src/ui/KeyCaps.tsx` | Displaying keyboard shortcuts such as `Ctrl+K` |
| `PlayRing` | `web/src/ui/PlayRing.tsx` | Starting a timed sitting or check-in with progress ring |
| `Input` | `web/src/ui/Input.tsx` | One-line text, number, date, time or password entry |
| `Textarea` | `web/src/ui/Textarea.tsx` | Plain multi-line text entry |
| `Select` | `web/src/ui/Select.tsx` | Choosing one option from a flat or grouped list |
| `Checkbox` | `web/src/ui/Checkbox.tsx` | A raw tick box wrapped in `Field` or carrying `aria-label` |
| `Field` | `web/src/ui/Field.tsx` | Pairing a form control with its label and optional hint |
| `Toggle` | `web/src/ui/Toggle.tsx` | Switching an on/off setting with a visible label |
| `TickBox` | `web/src/ui/TickBox.tsx` | Round done/not-done checkbox on day line or task rows |
| `Segmented` | `web/src/ui/Segmented.tsx` | Short mutually exclusive choices in one joined row |
| | | A row too narrow for its options wraps them onto more lines (sets `data-wrap`, corners become `--radius`) and never clips a label (L11). |
| `OptionCards` | `web/src/ui/OptionCards.tsx` | Visual choices with title, hint and optional drawn sample |
| `SearchBox` | `web/src/ui/SearchBox.tsx` | One-line search input with a clear button |
| `RangeDial` | `web/src/ui/RangeDial.tsx` | Numeric sliders with reset, step buttons and number box |
| `NumStep` | `web/src/ui/NumStep.tsx` | Stepping a number with minus/plus buttons and editable value |
| `StepScale` | `web/src/ui/StepScale.tsx` | Filled stepped slider scale for discrete levels |
| `ColourField` | `web/src/ui/ColourField.tsx` | Picking a `#rrggbb` or `#rrggbbaa` colour with Pickr and swatches |
| `ColourOrTheme` | `web/src/ui/ColourOrTheme.tsx` | An optional colour override that falls back to the theme when cleared |
| `Callout` | `web/src/ui/Callout.tsx` | Highlighted note or warning banner with optional icon |
| `Progress` | `web/src/ui/Progress.tsx` | Showing a 0 to 1 completion fraction |
| `Stat` | `web/src/ui/Stat.tsx` | Labelled figure that follows Appearance's Figure style |
| `LinkRow` | `web/src/ui/LinkRow.tsx` | Whole-row navigation link with icon or tile, title, subline and chevron |
| `LeadCard` | `web/src/ui/LeadCard.tsx` | Top highlight card on phone screens with meta lines and actions |
| `SortList` | `web/src/ui/SortList.tsx` | Reordering rows by drag handle or Up/Down buttons |
| `Pager` | `web/src/ui/Pager.tsx` | Paging a long list with optional search filter and arrow keys |
| `Disclosure` | `web/src/ui/Disclosure.tsx` | Collapsible section with optional icon, badge and count |
| `FoldAllButton` | `web/src/ui/FoldAllButton.tsx` | Expanding or collapsing two or more disclosures in one scope |
| `TabStrip` | `web/src/ui/TabStrip.tsx` | Horizontal or vertical ARIA tablist with keyboard navigation |
| `Tree` | `web/src/ui/Tree.tsx` | Keyboard-accessible ARIA tree with optional checkable leaves |
| `Menu`, `MenuList` | `web/src/ui/Menu.tsx` | Secondary row or header actions in a positioned ARIA menu |
| `Dialog` | `web/src/ui/Dialog.tsx` | Modal sheet for questions, warnings or phone forms |
| `ConfirmDialog` | `web/src/ui/ConfirmDialog.tsx` | Asking for confirmation before a destructive or major action |
| `Popover` | `web/src/ui/Popover.tsx` | Non-modal floating panel beside a trigger (modal sheet on a phone) |
| `Toasts`, `notify` | `web/src/ui/Toasts.tsx` | Transient status and error messages stacked in `#toasts` |
| `Tips` | `web/src/ui/Tips.tsx` | Rich tooltips driven by `title`, `data-tip-title`, `data-tip` and `aria-keyshortcuts` |
| `StackButton`, `StackGroup` | `web/src/ui/Stack.tsx` | Ribbon 2 icon-above-label buttons, standalone or as single/multi groups |
| `Sx` | `web/src/sx/Sx.tsx` | Small graphics drawn from a `look.sx` style spec (`line:*`, `tile:*`) |
| `Mixer` | `web/src/ui/Mixer.tsx` | Pick target, pick part, pick attribute and edit one value beside a live stage. `guide` turns on numbered steps, hints, info buttons and the changed legend; `tip` on targets, parts and attrs adds rich tooltips |
| `GlyphMixer` | `web/src/sx/GlyphMixer.tsx` | Editing day line glyphs and icon tiles through `Mixer` and `look.sx`, as four numbered steps with rich tooltips |
| `Form` | `web/src/ui/Form.tsx` | An add or edit form. Fields show or hide by a JsonLogic rule over the values (`showIf`); `formOutput` drops hidden fields on save. Types text, time, number, date, textarea, select, checkbox, stack and custom (a render function); optional tabs with the current app's tab markup. |
| `MdEditor` | `web/src/editor/MdEditor.tsx` | Any box for the owner's own words. Tiptap with Markdown in and out (single newlines kept), a full or compact toolbar, a Markdown text view, / for blocks, [[ for note links, dictation. |
| `Markdown`, `PhoneText` | `web/src/editor/Markdown.tsx` | Showing saved Markdown as formatted text (marked, the current app's settings), or text with tel: links. |
| `MicButton` | `web/src/editor/MicButton.tsx` | A Dictate button for any text control; hidden when dictation is off or unsupported. |
| `Sitting` | `web/src/sitting/Sitting.tsx` | A multi-step sitting: all steps at once, or one at a time with Back, Next, progress and tabs (check-ins, workbook). |
| `CustomFields` | `web/src/lists/CustomFields.tsx` | The owner's custom fields for a kind, on screens that do not use Form. |
| `Check-in charts` | `web/src/checkin/Charts.tsx` | Past answers drawn plainly with Recharts: one token colour, a table under each. |
| `GridBoard` | `web/src/canvas/GridBoard.tsx` | The Canvas grid: React draws the items, the vendored GridStack positions them. |
| `WidgetCard` | `web/src/canvas/WidgetCard.tsx` | One widget's card on the Canvas: title bar, roll up, More menu, close, and a fallback if it throws. |
| `ScreenGrid` | `web/src/screen/ScreenGrid.tsx` | A screen as a grid of cards: `ScreenGrid({ screen, cards, hidden?, onHide?, onShow? })` with `CardDef { id, label, node, geo: { x, y, w } }`. A GridStack grid on a wide desktop (heights fit content unless pinned, layouts in `xo-screen-grid`), a plain stack on a phone, in a canvas widget and when the main area is under 64rem. `useGridMode()` says which. |
| `ArrangeButton` | `web/src/screen/ScreenGrid.tsx` | The Arrange button (Alt+A) for a grid screen's page head: `ArrangeButton({ screen })`. Renders nothing when the screen is stacked. |
| `Helm` | `web/src/canvas/Helm.tsx` | The canvas switcher: one name, arrows, pips and a chooser of plan cards (`PlanSvg`). |
| `NoticeList` | `web/src/shell/Notices.tsx` | The message history with category filter, mutes and snoozes. |
| `Palette` | `web/src/shell/Palette.tsx` | The command palette (Ctrl+K, /), built on the current markup. |
| `Pane` | `web/src/shell/Pane.tsx` | The right split pane with its pinned tabs (state in `panestore.ts`). |
| `Dock` | `web/src/shell/Dock.tsx` | The side widgets dock shown beside every screen when no tab is open. |
| `LkpEditor` | `web/src/settings/LkpEditor.tsx` | The editor for one of the owner's lists (Settings, Lists). |
| `Cleanup` | `web/src/settings/Cleanup.tsx` | The Delete entries list, drawn with virtual rows. |

## Flows

- **Confirm an action:** open `ConfirmDialog` with the question title, body, action verb (`variant="danger"` or `"primary"`) and `onConfirm`.
- **Secondary actions menu:** render `Menu` with an `items` list; keyboard focus, Escape and outside press are handled automatically.
- **Anchored panel:** render `Popover` with `anchorRef` and `open` state; it positions beside the button on desktop and opens as a modal sheet on phones.
- **Style a graphic or component:** pass a live stage with `data-mx-target` / `data-mx-part` hooks into `Mixer`, backed by `useLook()` and `L.change()` (as `GlyphMixer` does for `look.sx`).
| `VirtualList` | `web/src/ui/VirtualList.tsx` | A long list that draws only the rows near the view (TanStack Virtual); `useVirtualRows` does the same for a table. |
| `Undo journal` | `web/src/xo/undo.ts` | Undo and Redo per scope, kept on the device for 14 days, so they work after a reload. |
