# Screen gaps against the boards (2026-12-01, 2.118.0)

Fresh `make shots` (xo kit, Ink, light, test data) compared with the boards in `docs/design/canvas/`, rendered at 390 and 5120. Only xo kit, light, 360 and 5120 were looked at.

## Phone (every screen)

1. Chip ribbon: grey chips without icon or count; board has white chips with icon and count, the picked one solid `--m`.
2. View switch: black segmented with words and a label ("Show the diary as"); board has icon-only segments on `--m-soft`, top right of the title. Today and Duties have none.
3. Top bar (XO, bell, look, lifebuoy) above the title; board starts with the title.
4. Lead cards are thin: Next up shows title and time only; board adds the countdown pill, place, leave time, Remind me switch and menu.
5. Fold cards: no icon or count badge in the header; rows are not white cards with a module icon chip.
6. Bottom bar: picked tab marked by a black top rule; board uses a `--m-soft` pill and a bold label.
7. Diary: no date strip; an extra full-width Add appointment button; the FAB icon is plus, not calendar-plus.
8. Tasks: design B (D-65), filters inline; board C3 has the Right now sheet, a filter summary pill and the Do this now card.
9. More: plain list; board has grouped cards (Every day, Recovery, This phone) with a status line each.
10. Duties: notice callout at the top, which the board does not have.

## Bridge at 5120

1. Rail: 240 px side bar with labels; board is an 88 px icon-over-label rail, Bridge first, Appearance and Settings at the foot.
2. Top bar: helm (Main, arrows, dots) and small icons at the far right; board has the title and date line, Board or Focus, Layout drop-down, search, Arrange switch and Add.
3. Widget header: small pale icon, about 12 px title cut short ("Routi...") and four chrome buttons; board has a solid `--m` icon chip, a 16 px title with a count, and one drag handle.
4. Text is about 13 px; the board is 15 px. Widgets read small with a lot of empty space.
5. Tasks widget: Task list plus Add a task; board has chips, Do this now, three lanes, the open New task panel and the table.
6. Diary: Diary list, Month calendar, Week strip; board has a tinted month grid, a two-column agenda and the week by the hour.
7. Some titles look like they lose their word space ("Nextup", "Theday"): check at 1:1.

## Not caused by code

The test data is thin (no court date, no Today's three), so some lead cards show empty states.
