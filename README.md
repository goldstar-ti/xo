# XO

The executive officer runs the ship's day so the captain can think. This one does it for you.

A private day planner with check-ins and a relapse prevention plan, for one person.
It runs as a web app that installs on Android and desktop.

Version 1 covers:

- **Today**: one screen with the next thing to do, today's three tasks, and the day in time order
- **Diary**: appointments with get-ready and leave reminders
- **Tasks**: first small step, time guess (the app allows half again), due dates, three picks a day
- **Routine**: meals, water, sleep, medication, each with a daily reminder and a tick
- **Bills**: due dates, repeats, a Paid button that sets the next one
- **Duties**: court dates, court tasks, conditions with recurring reminders, a reporting record
- **Check-ins**: morning, evening, and a weekly review built from the five questions in Concept 17. The body, "Today I…" and sleep choices are editable lists in Settings, Lists. On a wide window the Check-ins screen opens on start cards and day cards grouped by week, with Show more
- **My plan**: the Relapse Prevention Plan, one box at a time, and a plan card one tap from every screen
- **Appearance**: Standard and Advanced views in six groups (Colour, Text, Layout, Effects, Screens, Share and reset). Standard has the common choices; Advanced adds 151 colour themes, 493 fonts, a base size with presets, a Text styles table for each kind of text, colours for every element, spacing, zoom, shape, texture, layout variants, widget and tab colours, scheduled looks and look codes. A "Look" button in the header opens the quick panel on any screen

On a wide window, Appearance and Settings open in a side pane beside the screen (`static/js/pane.js`). The canvas can start from a Bridge layout on very wide screens, and on a phone the screens share one round add button and a sheet.

You can rename any screen (the names sync to every device) and rename a canvas by double-clicking its tab. The canvas switcher is the helm (one name, arrows, dots and a chooser of plan cards); Appearance, Canvas switcher: Tabs brings the tab row back. Colourful mode, a device-only Appearance option, tints widget title bars, borders, icons, headings and backgrounds with each module's colour, each part with its own strength and opacity. Settings shows one section at a time from a tree, with Notifications last. The task form is split into icon tabs: Task, Steps, When, Effort, Links and Notes.

Ribbon is a fourth component kit (Appearance, Kit: Ribbon) styled after the Bridge design boards, and on a wide window it draws the side bar as a narrow rail. On a phone, Today, Diary, Routine, Bills, Duties, Check-ins, My plan, More and Tasks are rebuilt in the same Bridge design, with a lead card for the next thing and icons and counts on chips and folds. The other kits share that structure unless Appearance, Layout, Ribbon layout in other kits is turned off.

The command palette opens as a popover near the top with grouped commands. Task priority shows as a traffic light (high red, normal amber, low green), the task filters sit on one row with counts, and on a phone Tasks lays out as a lead card with an add sheet.

On a wide window the side split is always on screen: a narrow strip of tab icons when it is empty or minimised, and it can be maximised (`` ` `` shows or minimises it, `a` maximises it). Messages stack as toasts, are kept in a history on this device, and have a widget with clear, snooze and mute. New task projects and tracker labels ask before they join their list. Notes sit in folders shown as a tree, and Tasks has a Projects view beside a project tree in the Tracker.

Batch 5 (2.77.1 to 2.95.0) added more dials and widgets. Every numeric Appearance dial is a slider with reset, minus, plus and a number box, and colours are picked with Pickr in every kit, with opacity. Icons have a line weight (global, and per icon for Tabler). Popovers, figures and messages take their own background, text colour and opacity, and messages can sit in nine places. A wordmark designer styles the app name, and the side bar can be reordered with screens hidden. The Appearance sections are a tree, and the preview shows one section at a time under tabs, can be resized when docked, and has a live Widgets tab. The clock has an analogue face, 24-hour time, year facts and its own lines written as strftime patterns with a builder. A Date calculator widget works out gaps between dates, and the Shortcuts widget can be edited with icons per shortcut. The Widgets popover can take every widget off a canvas, and a dial sets the space between widgets. `p` switches every Markdown box between writing and preview (Tasks keeps `p` for priority). The task form's priority, category and place chips carry icons. After 2.95.0: chips have four styles and an optional colour per kind (Appearance, Chips); the clock's hands animate; `z` and `x` step through the side split's tabs, `q` closes one, `t` switches light and dark, and on the canvas `r`, `f` and `w` reset the layout, fit every widget and open the Widgets list.

Batch 6 (2.95.1 to 2.112.0) refined the look and the canvas. Appearance, My looks saves every Appearance setting, the wordmark and the side bar under a name and a device (Desktop, Mobile, Tablet or Other). Looks are kept on your account, so any device can apply, update, rename, export or delete them; the look in use still stays on the device. The wordmark designer can draw the shape behind the app name with rectangle, ellipse, polygon and line tools (SVG.js and svg.draw.js in `static/vendor/svgjs`, loaded by `static/js/svgdraw.js`), and drawn shapes are saved by name to your account. Keyboard shortcuts are drawn as keycaps in Settings, the shortcut list and tooltips, and tooltips show above the pointer, with Appearance, Effects, Space above the pointer. Messages take padding, a shadow or glow, and their own width, text size, opacity and colours; popovers take blur, and dialogs take opacity and blur. Each widget's Options has Look of this widget, which overrides the background, opacity, blur, frame, title bar, title font and screen heading. Canvas settings (the canvas name's rename popover) show the icon, the name or both, colour them, and give the canvas its own background and pattern. Appearance, Layout, Canvas widgets has the Canvas switcher choice, Helm or Tabs. The canvas bar's Layouts button (`l`) saves a canvas's layout, with its name, icon and look, to your account, and loads it onto this canvas (undoable) or as a new canvas on any device; the starter layouts and a layout code box are in the same list. The clock's Time and date lines editor sets its colours (the app's colours, a theme from a theme family, or your own), and the Date calculator has a Precision choice from year down to the microsecond. Every Appearance slider goes four times as far, and Appearance keeps its scroll position and focus when a dial changes.

Batch 1 (2.116.1 to 2.139.1) added capture, export and many dials. The Inbox (`#/inbox`, key `i`, a header button and the palette) takes a line of text from anywhere, then Process sends each entry to a task, project, appointment, note, Someday, Waiting for, a later date (tickler) or the bin. On Android, XO appears in the share sheet and a shared line lands in the Inbox; the app shortcut Capture opens the capture box. Tasks gain contexts (`+phone` in quick add), areas for projects, Someday, Waiting for with a chase reminder at 09:00, and Hide until a date, with Inbox, Waiting for and Someday views (keys 5, 6, 7) and an Inbox widget. The morning check-in plans the day, Close the day starts with open loops, and the weekly check-in opens with a four-step review. Today has status tiles (last check-in, tasks today and overdue, inbox) that turn amber or red past limits set in Settings, and quick action cards chosen in Appearance. Right-click or long-press an entry, task, tracker row or nav link for a menu ordered by use. Settings, My data downloads everything as JSON and as a page to read or print, and imports a file by merging (newer wins) or replacing, after a copy is downloaded and the server saves a snapshot. A routine can remind again if it is still unticked, and no reminder is sent once it is ticked. Each month has a colour (seasons, a theme or your own) and each screen's colour shows on its heading, Today blocks and widget title bars. Icons can be changed for widgets, entry kinds, check-ins, Today blocks, task categories and places, Phosphor icons come in six weights, and the colour picker keeps saved, recent and theme swatches. The Today heading, Diary headings, due dates and a wordmark line take strftime date formats. The desktop task list can show as Cards, Shift+C toggles Colourful mode, a dial sets the tooltip delay, a drawn wordmark shape can be edited point by point, and most Appearance dials apply without rebuilding the screen.

Wide-screen batch (2.149.1 to 2.157.0): on a wide window an edit form opens in a detail column beside the screen instead of a popover (Appearance, Layout, Edit forms open: In the page or In a popover; a phone keeps the sheet). Settings, Lists edits the owner's own lists (task tags, places, contexts, areas and projects, routine types, and the check-in body, did and sleep choices), and a select field has an Edit this list link. Notes take tags from the task tag list, with a tag filter that is remembered on the device. The side split shows a dock of widgets beside every screen when no tab is open (it syncs across devices; phones do not show it). Day line labels sit beside their tiles, and every text box and the Markdown editor resize both ways.

Body text is 13 px on a desktop and 16 px on a phone; every other size is a ratio to it. Grow text with the window is off by default. The Appearance preview shows every styleable part in five sections: Text, Buttons and fields, Rows and status, Today, and Frames and bars. Spacing (padding, margins and gaps) follows the Spacing setting, which defaults to 0.8 (presets Compact, Regular, Comfortable and Large). Three button dials under Spacing and size set Button padding, Button height and Space between buttons; text keeps its size, and on touch the button height stays at least 2.5rem.

To fill XO with made-up data so every screen has something to show, run `make seed-demo` from the project folder; `make seed-demo-remove` takes it out again. The data runs from 61 days back to 30 days ahead, and every name is made up. Demo items carry a `demo-` id or `"demo": true`. The command overwrites check-ins and the plan, so run it only on a database where that is acceptable.

Not built yet, specced in `docs/ROADMAP.md`: the workbook's Today block, daily reminder and canvas widget (the workbook itself is built in XOR at `/r/#/workbook`), outputs for named readers, the life story and the register.
`CLAUDE.md` is the guide for working on the code with Claude Code.

## Sign-in and data

You sign in with a name and a password (at least 8 characters). The server stores an argon2 hash of the password and keeps your entries as JSON in the database. Security is handled outside the app (see `CLAUDE.md`).

Two things to know:

1. **A device that is signed in can read everything.** Lock your phone and computer. Use "Sign out of this device" on any machine you stop using.
2. **Backups hold your entries in readable form.** Store dumps somewhere private.

The app stores text only. There are no photo or file uploads.

## How it is deployed

XO runs on gs-sv-008 at `https://xo.tifunction.com`, the same way as the other stacks there:

- Docker Compose project `xo`: `xo-app` (FastAPI, one uvicorn worker) and `xo-db` (PostgreSQL 16, its own database `xo_db` and role `xo_user`) on a private network.
- The app port is published only on the Docker bridge address `172.17.0.1:8010`. NOBBIE's nginx container proxies `xo.tifunction.com` to it.
- The Cloudflare tunnel on gs-sv-008 carries `xo.tifunction.com` to that nginx, and Cloudflare Access sits in front. HTTPS ends at Cloudflare.
- Settings and keys live in `.env` (never committed). Tailwind is compiled into the image at build time.

`docs/RUNBOOK.md` has the commands for start, stop, logs, update, backup and restore.
`docs/ARCHITECTURE-NOTES.md` records the server conventions this follows.

### The server must be able to send notifications

Reminders are delivered through the browser makers' push services. The server needs outbound
HTTPS (port 443) to:

- `fcm.googleapis.com` (Chrome on Android and desktop)
- `*.notify.windows.com` (Edge)
- `updates.push.services.mozilla.com` (Firefox)

If the firewall blocks outbound traffic, ask your network administrator to allow these.

### First run

1. Open `https://xo.tifunction.com` in Chrome on your computer and pass the Cloudflare Access sign-in.
2. Choose a sign-in name and a password. The first account created is the only account; registration then closes.
3. Go to Settings, turn on notifications, and press "Send a test".
4. On your Android phone, open the same address in Chrome, sign in with the same name and password, then use Chrome's menu, "Add to Home screen" or "Install app". Open it from the home screen icon, go to Settings and turn on notifications there too.
5. On Android, long-press the app icon, open App info, and check that notifications are allowed and battery use is not restricted. Restricted battery settings delay reminders.

Cloudflare Access sessions expire. When one lapses, notification actions (Done, In 15 min)
stop working until you open the app and pass the Access sign-in again, so set a long session
duration on the Access application.

## Everyday care

**Back up the database.** The dump contains your entries in readable form, so keep it somewhere private:

```bash
make db-backup        # ./backups/xo-<date>.dump
```

`docs/RUNBOOK.md` covers restore.

**Update the app** after changing code:

```bash
make test && make up
```

**Read your own data outside the app:** Settings, My data, "Download everything" (JSON and a readable page). "Import from a file" merges or replaces.

## What is deliberately missing from version 1

- No offline use. XO needs a connection to open and to save.
- No password change screen yet.
- No second account.
- If you edit the same entry on two devices at the same moment, the later save wins.
- A reminder that comes due while the server is off is skipped if more than two hours late. Repeating reminders carry on from the next occurrence.
- Appointments are not synced to Google Calendar. Each one has a "To calendar" link that opens Google Calendar with the entry filled in, if you want the phone's own alarm as a backup. Using it sends that entry's title and place to Google.

## Appearance is per device

Your look is stored in the browser on each device and is never sent to the server.
To carry a look to another device, copy its look code from Appearance and type it in there.

## The workbook data

`content/workbook.json` is built from the workbook .docx and served only to a signed-in browser:

```bash
pip install python-docx
python scripts/build_workbook.py path/to/workbook.docx
```

It contains the workbook's full text, so keep this repository private.

Claude: choose model and effort in Settings, with a cost table (needs `ANTHROPIC_API_KEY`).

## Editing text

The app's wording sits in YAML files in `content/text/` (`common.yaml`, `plan.yaml`, `checkin.yaml`,
`today.yaml`, `defaults.yaml`). Each file starts with a note on how to edit it. Save the file and
reload the page: no rebuild and no restart. A file with a mistake keeps its last good version.
`make test-api` checks that every file parses.

## Project layout

```
app/            FastAPI backend
  main.py       routes: sign-in, items, reminders, push
  models.py     tables (users, sessions, items, reminders, push_subs)
  push.py       reminder loop and Web Push delivery
static/         the app itself (plain JavaScript modules, no JavaScript build step)
  app.css       hand-written styles and the appearance tokens
  tw.css        Tailwind output, built at image build time (gitignored)
  js/store.js   save, load, and reminder times for each kind of entry
  js/boot.js    appearance engine, loaded before first paint
  js/views/     one file per screen
  sw.js         service worker: notifications
tailwind/                   Tailwind source (src/tw.css), package.json and bun.lock
scripts/gen_keys.py         secret and notification keys
scripts/build_workbook.py   workbook .docx to content/workbook.json
content/workbook.json       the workbook's chapters and prompts
static/js/core.js           dependency-free helpers shared by XO and XOR
web/                        XOR (React + TypeScript), built in the image and served at /r
docs/ROADMAP.md             specs for the next features
docs/RUNBOOK.md             running it on gs-sv-008
tests/          API tests (pytest) and browser smoke tests (Playwright)
Dockerfile, docker-compose.yml, docker-compose.test.yml, Makefile
```

## XOR

XOR is the React and TypeScript rebuild of XO, served beside the current app at `/r`. It shares the same API, session, database, look engine (`boot.js`) and logic modules, while screens move over one at a time. Every screen is now rebuilt there (2.169.0); the cut-over to `/` waits for PJ. On a desktop, Today, Diary, Tasks, Duties, Bills, Check-ins and Routine are grids of cards: Arrange (Alt+A) moves and resizes them, and the layout stays on the device.

## Running the tests

```bash
make test-api     # API tests against a throwaway database in its own compose project
make test-e2e     # every browser test file (tests/run_e2e.sh, including tests/e2e_r.py): all files run, a failure is retried once and reported as FLAKY or FAILED
make test-one CMD='python tests/e2e_r.py http://localhost:8000'
make web-check    # type-check XOR (web/src) in a Bun container
make lint         # ruff check and format check, tests/check_wording.py and make web-check
make format       # ruff format and auto-fix
```

Both build and remove their own stack (`docker-compose.test.yml`, project `xo-test`), which cannot reach the real database.
The API tests drop and recreate every table in the database they are pointed at. Never point them at the real one.

## A note on what to write

The app carries the workbook's rule: do not describe offending behaviour or a child anywhere in it.
Write about needs, feelings and decisions. If you have a matter before a court, ask your lawyer
what is safe to record in check-ins before you use the warning-signs question. It can be switched off in Settings.

This app is a personal organiser. Nobody monitors it, and it does not replace your psychologist,
your lawyer, or your reporting contact.

Typefaces: Inter Tight and Google Sans Flex are the default fonts, vendored with their licences. Atkinson Hyperlegible Next, Lexend, Fraunces, Space Grotesk and JetBrains Mono are also available, all under the SIL Open Font License (see `static/fonts`).
