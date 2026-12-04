"""Browser smoke test. Needs the app running (default http://localhost:8010) on an EMPTY database.

python tests/e2e.py [base_url] [screenshot_dir]

XO_KIT (xo, daisy, wa or ribbon; default xo) picks the component kit the whole flow runs in.
"""

import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8010"
W = wording(BASE)


def WL(key):
    """Look up wording that sits in a list, such as a chip, by a dotted key with the list position as a number."""
    with urllib.request.urlopen(f"{BASE}/api/text") as r:
        node = json.load(r)
    for part in key.split("."):
        node = node[int(part)] if isinstance(node, list) else node[part]
    return str(node)


BREAKFAST = WL("defaults.routines.0.label")
SHOTS = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/xo-shots")
SHOTS.mkdir(parents=True, exist_ok=True)
PASS = "orbit-walnut-ferry-linen-42"
TZ = "Australia/Perth"
now = datetime.now(ZoneInfo(TZ))
today = now.strftime("%Y-%m-%d")
tomorrow = (now + timedelta(days=1)).strftime("%Y-%m-%d")
soon = (now + timedelta(hours=2)).strftime("%H:%M")
KIT = os.environ.get("XO_KIT", "xo")
errors = []


def unstep(page):
    """On the phone a check-in shows one question at a time; show them all so the test can reach each control."""
    page.wait_for_selector(".checkin")
    page.evaluate("document.querySelectorAll('.checkin-step, .savebar').forEach((e) => { e.hidden = false; })")


def set_control(el, value):
    """Fill one form control, whichever kit built it (Web Awesome controls are custom elements)."""
    tag = el.evaluate("e => e.tagName")
    if el.evaluate("e => e.classList.contains('md-text')"):
        # A long text box is the Markdown editor: its real text area is hidden, so type through CodeMirror.
        ed = el.locator("xpath=ancestor::div[contains(@class,'md-editor')]")
        expect(ed.locator(".CodeMirror")).to_be_visible(timeout=15000)
        ed.locator(".CodeMirror").evaluate("(e, v) => e.CodeMirror.setValue(v)", str(value))
        return
    if tag.startswith("WA-"):
        if tag in ("WA-CHECKBOX", "WA-SWITCH"):
            el.evaluate("(e, v) => { e.checked = v; e.dispatchEvent(new Event('change', { bubbles: true })); }", value)
        elif tag == "WA-SELECT":
            el.evaluate(
                "(e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }", str(value)
            )
        else:
            el.locator("input, textarea").fill(str(value))
    elif isinstance(value, bool):
        el.set_checked(value)
    elif tag == "SELECT":
        el.select_option(value)
    else:
        el.fill(str(value))


def settings_node(pg, key):
    """Show one Settings node: the section list on a narrow screen, the tree beside the sections on a wide one."""
    pg.wait_for_selector(".settings-layout", timeout=20000)
    sel = pg.locator("#s-settings-node")
    if sel.count():
        set_control(sel, key)
    else:
        pg.locator(f'li[role=treeitem][data-key="{key}"] > .tree-row').click()


def fill_form(page, values, button=None):
    dlg = page.locator("dialog[open]")
    for name, value in values.items():
        box = dlg.locator(f"#f-{name}")
        # A tabbed form (the task form) hides the panels that are not open: click the tab that holds the field.
        panel = box.locator("xpath=ancestor::*[@role='tabpanel'][1]")
        if panel.count() and panel.get_attribute("hidden") is not None:
            dlg.locator(f"#{panel.get_attribute('aria-labelledby')}").click()
        set_control(box, value)
    dlg.get_by_role("button", name=button or W("common.save"), exact=True).click()
    expect(dlg).to_have_count(0)


with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get("XO_CHROME", "/usr/bin/google-chrome") or None, args=["--no-sandbox"]
    )
    ctx = browser.new_context(
        viewport={"width": 412, "height": 915}, device_scale_factor=2, timezone_id=TZ, locale="en-AU"
    )
    # Headless Chromium reports notifications as denied; a real first visit has not been asked yet.
    ctx.add_init_script("Object.defineProperty(Notification, 'permission', { get: () => 'default' })")
    # This test uses Settings and check-ins as full screens, so the right pane is off (see e2e_pane.py).
    ctx.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    page = ctx.new_page()
    # A refused sign-in logs a 401, and the offline tick check logs ERR_INTERNET_DISCONNECTED; both are expected below.
    page.on(
        "console",
        lambda m: (
            errors.append(m.text)
            if m.type == "error" and "401" not in m.text and "ERR_INTERNET_DISCONNECTED" not in m.text
            else None
        ),
    )
    page.on("pageerror", lambda e: errors.append(str(e)))

    # --- pick the kit before anything is drawn, then reload so it applies from the start
    page.goto(BASE)
    expect(page.locator("#a-name")).to_be_visible()  # the app has booted, so the reload below cuts nothing short
    # The flow uses the phone top bar buttons, so the Ribbon kit keeps the bar.
    page.evaluate("k => window.XOLook.change((s, look) => { look.kit = k; look.phoneTop = 'show'; })", KIT)
    page.reload()
    assert page.evaluate("document.documentElement.dataset.kit") == KIT

    # --- create the account
    set_control(page.locator("#a-name"), "tester")
    set_control(page.locator("#a-pass"), PASS)
    set_control(page.locator("#a-again"), PASS)
    page.screenshot(path=SHOTS / "00-create.png")
    page.get_by_role("button", name=W("common.create_and_open")).click()
    expect(page.locator("h1")).to_contain_text(now.strftime("%-d %B"), timeout=20000)
    # 6 routine items + 2 check-ins, plus the weekly review on the weekly day (Sunday by default)
    expect(page.locator(".dayline .entry")).to_have_count(9 if now.weekday() == 6 else 8)

    # --- first run: nothing ticked yet, so Today offers to turn notifications on
    expect(page.locator(".callout-slot")).to_contain_text(W("today.notify_body"))
    expect(page.get_by_role("button", name=W("today.notify_on"))).to_be_visible()

    # --- no connection: a tick is refused, a message says so, and the entry is not marked done
    breakfast = page.locator(".dayline .entry", has_text=BREAKFAST).get_by_role("checkbox")
    page.context.set_offline(True)
    breakfast.evaluate("el => el.click()")
    expect(page.locator("#toasts .xo-toast.bad").last).to_contain_text(W("common.not_saved_offline"))
    expect(page.locator(".dayline .entry.done", has_text=BREAKFAST)).to_have_count(0)
    page.context.set_offline(False)
    page.reload()
    page.wait_for_selector(".dayline")
    expect(page.locator(".dayline .entry.done", has_text=BREAKFAST)).to_have_count(0)

    # --- appointments
    page.goto(f"{BASE}/#/diary")
    page.locator(".fab").click()
    page.locator("dialog.fab-sheet").get_by_role("button", name=W("lists.diary.add")).click()
    late_today = now.hour >= 21
    fill_form(
        page,
        {
            "title": "GP appointment",
            "date": tomorrow if late_today else today,
            "time": "10:15" if late_today else soon,
            "where": "Medical centre",
            "travel": 25,
            "prep": 20,
        },
    )
    # Duties on the desktop layout here (the phone one is covered by tests/e2e_phone.py).
    page.set_viewport_size({"width": 1280, "height": 1400})
    page.goto(f"{BASE}/#/obligations")
    page.get_by_role("button", name=W("lists.obligations.court_add")).click()
    fill_form(
        page,
        {
            "title": "Hearing",
            "date": tomorrow,
            "time": "09:30",
            "where": "Court, level 2",
            "notes": "Photo ID\nLetter from lawyer",
        },
    )
    expect(page.locator(".tag")).to_have_text(W("lists.shared.court"))
    page.goto(f"{BASE}/#/diary")
    page.get_by_role("button", name=W("lists.diary.actions")).first.click()
    expect(page.get_by_role("menuitem", name=W("lists.diary.to_calendar"))).to_be_visible()
    page.keyboard.press("Escape")
    assert "false" not in page.locator("#view").inner_text() and "[object" not in page.locator("#view").inner_text()
    page.goto(f"{BASE}/#/obligations")

    # --- court task, condition, reporting record
    set_control(page.locator('[data-focus="court"]'), "Send documents to lawyer")
    page.keyboard.press("Enter")
    expect(page.locator(".list li", has_text="Send documents to lawyer")).to_have_count(1)
    expect(page.locator('[data-focus="court"]')).to_be_focused()
    page.get_by_role("button", name=W("lists.obligations.conditions_add")).click()
    fill_form(
        page,
        {
            "title": "Report in person",
            "detail": "Front counter",
            "contact": "Reporting officer 08 5550 0100",
            "schedule": "weekly",
            "weekday": str((now.weekday() + 1) % 7),
            "time": "10:00",
        },
    )
    page.get_by_role("button", name=W("lists.obligations.reports_add")).click()
    fill_form(page, {"what": "New phone number", "who": "Reporting officer"})
    page.screenshot(path=SHOTS / "05-obligations.png", full_page=True)

    # --- kind icons: Diary rows and Coming up rows carry an icon
    page.goto(f"{BASE}/#/diary")
    expect(page.locator(".list li", has_text="GP appointment").locator(".ico svg").first).to_be_visible()
    page.goto(f"{BASE}/#/today")
    expect(page.locator(".list.coming .link-row-ico svg").first).to_be_visible()

    # --- tasks (the desktop layout: the phone one is covered by tests/e2e_phone.py)
    page.set_viewport_size({"width": 1280, "height": 1400})
    # Forms open as dialogs, as on a phone.
    page.evaluate("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    page.goto(f"{BASE}/#/tasks")
    page.reload()
    for title in ["Reply to accountant", "Book dentist", "Renew car registration", "Tidy desk"]:
        set_control(page.locator('[data-focus="task"]'), title)
        page.keyboard.press("Enter")
        expect(page.locator(".list li", has_text=title)).to_have_count(1)
    page.locator(".list li", has_text="Reply to accountant").locator(".row-main").click()
    fill_form(page, {"step": "Open the email and read it once", "est": 20, "due": tomorrow})
    for title in ["Reply to accountant", "Book dentist", "Send documents to lawyer"]:
        page.locator(".list li", has_text=title).get_by_role("button", name=W("lists.tasks.pick")).click()
        expect(
            page.locator(".list li", has_text=title).get_by_role("button", name=W("lists.tasks.today"))
        ).to_have_count(1)
    page.locator(".list li", has_text="Tidy desk").get_by_role(
        "button", name=W("lists.tasks.pick")
    ).click()  # fourth: refused
    expect(page.locator("#toasts .xo-toast").last).to_contain_text(W("forms.task.limit").split(".")[0])
    set_control(
        page.locator(".list li", has_text="Book dentist").locator("wa-checkbox, input[type=checkbox]").first, True
    )
    expect(page.locator(".list li.done", has_text="Book dentist")).to_have_count(1)
    page.screenshot(path=SHOTS / "03-tasks.png", full_page=True)
    page.evaluate("localStorage.removeItem('xo-pane')")
    page.set_viewport_size({"width": 412, "height": 915})

    # --- bills
    # On the phone the Add bill button is in the round Add button's sheet.
    page.goto(f"{BASE}/#/bills")
    page.locator(".fab").click()
    page.locator("dialog.fab-sheet").get_by_role("button", name=W("lists.bills.add")).click()
    fill_form(page, {"name": "Phone", "amount": "45", "due": today, "repeat": "monthly"})
    page.locator(".fab").click()
    page.locator("dialog.fab-sheet").get_by_role("button", name=W("lists.bills.add")).click()
    fill_form(page, {"name": "Strata levy", "amount": "612.50", "due": tomorrow, "repeat": "quarterly"})
    # The bill due first is the lead card; ticking it pays it and it reappears in a fold-up with its next date.
    page.locator(".xo-lead .lead-tick").get_by_role("checkbox").evaluate("el => el.click()")
    expect(page.locator(".list li", has_text="Phone").filter(has_text="monthly")).to_have_count(1)
    expect(page.locator(".bill-stat")).to_have_count(3)
    page.screenshot(path=SHOTS / "04-bills.png", full_page=True)

    # --- plan: choose a version, write boxes, open the card
    page.goto(f"{BASE}/#/plan")
    page.get_by_role("button", name=W("plan.variants.online")).click()
    expect(page.locator(".plan-sec, .plan-fold")).to_have_count(13)
    # The phone folds its sections.
    page.evaluate("document.querySelectorAll('.plan-fold').forEach((d) => { d.open = true; })")
    set_control(page.locator("#box-good_matters"), "Being someone my family can rely on.")
    set_control(
        page.locator("#box-signs"), "Three nights in a row awake past 2 am.\nCancelling on a friend twice in one week."
    )
    set_control(page.locator("#box-instead"), "Message Sam the same day. Put the phone on charge in the lounge.")
    set_control(page.locator("#box-team"), "Sam 0400 000 000\nDr Lee 08 5550 0111")
    expect(page.locator(".page-head [role=status]")).to_contain_text(
        W("plan.status_saved").split("{time}")[0].strip(), timeout=5000
    )
    page.screenshot(path=SHOTS / "06-plan.png")
    page.locator(".top .plan-btn").click()
    card = page.locator("dialog[open]")
    expect(card).to_contain_text("Three nights in a row")
    expect(card.locator('a[href="tel:0400000000"]')).to_have_count(1)
    expect(card.locator('a[href="tel:131114"]')).to_have_count(1)
    page.screenshot(path=SHOTS / "07-plan-card.png")
    card.get_by_role("button", name=W("common.close")).click()

    # --- check-ins
    page.goto(f"{BASE}/#/checkin/morning")
    unstep(page)
    page.get_by_role("button", name=WL("checkin.sleep_chips.2")).click()
    page.get_by_role("button", name=WL("checkin.body_chips.neutral.4"), exact=True).click()
    page.get_by_role("button", name=WL("checkin.fuel_chips.1")).click()
    page.get_by_role("button", name=W("checkin.save")).click()
    expect(page.locator("h1")).to_contain_text(now.strftime("%-d %B"))
    page.goto(f"{BASE}/#/checkin/evening")
    unstep(page)
    if KIT == "wa":
        page.locator("wa-checkbox", has_text=WL("checkin.day_chips.positive.1")).click()
    else:
        page.get_by_role("checkbox", name=WL("checkin.day_chips.positive.1")).click()
    page.get_by_role("radio", name=WL("checkin.signs_chips.1"), exact=True).click()
    expect(page.locator(".reveal")).to_contain_text("Message Sam")
    page.screenshot(path=SHOTS / "08-evening.png", full_page=True)
    set_control(page.locator(".reveal .md-text").first, "Messaged Sam at 8 pm.")
    page.get_by_role("button", name=W("checkin.save")).click()
    expect(page.locator(".dayline .k-checkin.done")).to_have_count(2)

    # --- today: tick a routine item
    page.locator(".dayline .entry", has_text=BREAKFAST).get_by_role("checkbox").evaluate("el => el.click()")
    expect(page.locator(".dayline .entry.done", has_text=BREAKFAST)).to_have_count(1)
    expect(page.locator(".next-head, .xo-lead-title")).not_to_be_empty()
    page.screenshot(path=SHOTS / "01-today-phone.png", full_page=True)

    # --- reload: still signed in, session still valid
    page.reload()
    expect(page.locator(".dayline .entry.done", has_text=BREAKFAST)).to_have_count(1, timeout=20000)

    # --- settings render, export is readable
    page.goto(f"{BASE}/#/settings")
    expect(page.locator("h1")).to_have_text(W("app.nav.settings"))
    settings_node(page, "data")
    with page.expect_download() as dl:
        _b = page.get_by_role("button", name=W("settings.data.actions"))
        _b.scroll_into_view_if_needed()
        page.wait_for_timeout(600)  # let any smooth scroll finish: a scroll closes a menu
        _b.click()
        page.get_by_role("menuitem", name=W("settings.data.download")).evaluate("el => el.click()")
    exported = Path(dl.value.path()).read_text()
    assert "GP appointment" in exported and "Being someone my family can rely on." in exported
    page.screenshot(path=SHOTS / "09-settings.png", full_page=True)
    # every kind of control on the screen: a time, a choice, a tick box and a text box
    settings_node(page, "daily")
    set_control(page.locator("#s-morningAt"), "07:30")
    expect(page.locator("#toasts .xo-toast").last).to_contain_text(W("forms.saved"))
    set_control(page.locator("#s-weeklyDay"), "3")
    settings_node(page, "checkins")
    set_control(page.locator("#s-showGuard"), False)
    set_control(page.locator("#view textarea, #view wa-textarea").first, "A line of my own")
    page.keyboard.press("Tab")  # a text box saves when it loses focus
    expect(page.locator("#toasts .xo-toast").last).to_contain_text(W("forms.saved"))
    page.reload()
    settings_node(page, "daily")
    expect(page.locator("#s-weeklyDay")).to_have_js_property("value", "3", timeout=20000)
    expect(page.locator("#s-morningAt")).to_have_js_property("value", "07:30")
    settings_node(page, "checkins")
    expect(page.locator("#s-showGuard")).to_have_js_property("checked", False)
    expect(page.locator("#view textarea, #view wa-textarea").first).to_have_js_property("value", "A line of my own")

    # --- settings tree at desktop width: a section at a time, Notifications last, one-line keys, one-row Dictation
    page.set_viewport_size({"width": 1280, "height": 1000})
    page.goto(f"{BASE}/#/settings")
    page.wait_for_selector(".settings-cols", timeout=20000)
    # messages: the same toast twice merges to one with x2, has an icon, and the history lists it once
    page.locator(".side-foot .notices-btn").click()
    expect(page.locator(".notice-head, .notice-none").first).to_be_visible()
    if page.locator(".notice-clear-all").count():
        page.locator(".notice-clear-all").click()
    expect(page.locator(".notice-none")).to_be_visible()
    page.keyboard.press("Escape")
    settings_node(page, "daily")
    set_control(page.locator("#s-morningAt"), "07:40")
    set_control(page.locator("#s-morningAt"), "07:50")
    expect(page.locator("#toasts .xo-toast")).to_have_count(1)
    expect(page.locator("#toasts .xo-toast-n")).to_have_text("\u00d72")
    assert page.locator("#toasts .xo-toast .xo-toast-icon > *").count() >= 1
    page.locator(".side-foot .notices-btn").click()
    row = page.locator(".notice-row", has_text=W("forms.saved"))
    expect(row).to_have_count(1)
    expect(row.locator(".notice-n")).to_have_text("\u00d72")
    page.locator(".notice-clear-all").click()
    expect(page.locator(".notice-none")).to_be_visible()
    page.keyboard.press("Escape")
    tops = page.locator("[role=tree] > li[role=treeitem]")
    assert tops.last.get_attribute("data-key") == "notifications"
    expect(page.get_by_role("treeitem", name=W("settings.notifications.heading"), exact=True)).to_have_attribute(
        "aria-level", "1"
    )
    page.get_by_role("treeitem", name=W("settings.keys.heading"), exact=True).locator("> .tree-row").click()
    expect(page.locator(".keys-table")).to_be_visible()
    expect(page.get_by_role("heading", name=W("settings.times.heading"))).to_have_count(0)
    expect(page.locator(".keys-table td > span.muted", has_text=W("keys.none")).first).to_be_visible()
    expect(page.locator(".keys-table td:has(> span.muted) .xo-kbd")).to_have_count(0)
    ctrl_k = (
        page.locator(".keys-table tr")
        .filter(has=page.locator(".xo-kbd", has_text=re.compile(r"^Ctrl$")))
        .filter(has=page.locator(".xo-kbd", has_text=re.compile(r"^K$")))
        .first
    )
    expect(ctrl_k.locator(".xo-kbd")).to_have_count(2)
    expect(page.get_by_role("button", name=W("settings.keys.reset_all"))).to_be_visible()
    page.get_by_role("treeitem", name=W("settings.groups.typing"), exact=True).locator("> .tree-row").click()
    expect(page.locator("#s-voice")).to_have_count(1)
    expect(page.locator(".keys-table")).to_have_count(1)
    page.get_by_role("treeitem", name=W("settings.voice.heading"), exact=True).locator("> .tree-row").click()
    top_switch = page.locator(".voice-switch").bounding_box()["y"]
    top_lang = page.locator("#s-voiceLang").bounding_box()["y"]
    assert abs(top_switch - top_lang) < 40, (top_switch, top_lang)
    page.set_viewport_size({"width": 412, "height": 915})

    # --- check-in choices: grouped chips, then an edited list reaches the check-in, then back to the original
    def lkp_saved():
        return page.expect_response(lambda r: "/api/items/lkp_checkin_did" in r.url and r.request.method == "PUT")

    page.goto(f"{BASE}/#/checkin/evening")
    unstep(page)
    expect(page.locator(".chip-group h3", has_text=W("checkin.groups.negative")).first).to_be_visible()
    neg = (
        page.locator(".chip-group")
        .filter(has=page.locator("h3", has_text=W("checkin.groups.negative")))
        .filter(has=page.locator(".chip"))
        .first.locator(".chip")
        .first
    )
    pos = (
        page.locator(".chip-group")
        .filter(has=page.locator("h3", has_text=W("checkin.groups.positive")))
        .filter(has=page.locator(".chip"))
        .first.locator(".chip")
        .first
    )
    expect(neg).to_have_attribute("data-tone", "bad")
    expect(pos).to_have_attribute("data-tone", "good")
    bg = "e => getComputedStyle(e).backgroundColor"
    assert neg.evaluate(bg) != pos.evaluate(bg)
    page.goto(f"{BASE}/#/settings")
    settings_node(page, "checkins")
    set_control(page.locator("#s-lookup"), "checkin_did")
    rows = page.locator(".lookup-table tbody tr")
    with lkp_saved():
        rows.first.locator(".lk-remove").click()
    page.get_by_role("button", name=W("settings.lookups.add")).click()
    with lkp_saved():
        set_control(rows.last.locator("input, wa-input").first, "fed the cat")
        page.keyboard.press("Tab")
    expect(page.locator("#view")).to_contain_text(W("settings.lookups.own"))
    page.goto(f"{BASE}/#/checkin/evening")
    unstep(page)
    expect(page.get_by_role("checkbox", name="fed the cat", exact=True)).to_have_count(1)
    expect(page.get_by_role("checkbox", name=WL("checkin.day_chips.positive.0"), exact=True)).to_have_count(0)
    page.goto(f"{BASE}/#/settings")
    settings_node(page, "lookups")
    set_control(page.locator("#s-lookup"), "checkin_did")
    page.get_by_role("button", name=W("settings.lookups.reset")).click()
    page.get_by_role("button", name=W("settings.lookups.reset_confirm")).click()
    expect(page.locator("#view")).to_contain_text(W("settings.lookups.original"))

    # --- appearance: a chip, a choice, a text box, then the quick Look panel
    page.goto(f"{BASE}/#/appearance")
    expect(page.locator("h1")).to_have_text(W("app.nav.appearance"))
    page.locator('[data-fk="view:advanced"]').click()
    # a setting is found through the search box, whichever group or accordion it sits in
    set_control(page.locator("#look-search"), "next-up")
    page.locator('[data-fk="hero:banner"]').click()
    assert page.evaluate("document.documentElement.dataset.hero") == "banner"
    set_control(page.locator("#look-search"), "what xo calls you")
    set_control(page.locator("#p-call"), "Captain")
    page.locator("#p-call").blur()
    page.wait_for_timeout(400)  # the change redraws the screen; type in the new search box
    set_control(page.locator("#look-search"), "scheduled")
    set_control(page.locator("#sch-name"), "Evening")
    set_control(page.locator("#look-search"), "next-up")
    page.locator('[data-fk="hero:plain"]').click()
    assert page.evaluate("document.documentElement.dataset.hero") == "plain"
    page.screenshot(path=SHOTS / "10-appearance.png", full_page=True)
    page.locator(".top .look-btn").click()
    look = page.locator("dialog[open]")
    look.get_by_role("button", name=W("appearance.quick.surprise")).click()
    look.get_by_role("button", name=W("appearance.quick.undo"), exact=True).click()
    look.get_by_role("button", name=W("common.close")).click()
    expect(look).to_have_count(0)
    page.goto(f"{BASE}/#/settings")
    settings_node(page, "data")

    # --- sign out, wrong password, right password
    _b = page.get_by_role("button", name=W("settings.data.actions"))
    _b.scroll_into_view_if_needed()
    page.wait_for_timeout(600)  # let any smooth scroll finish: a scroll closes a menu
    _b.click()
    page.get_by_role("menuitem", name=W("settings.data.sign_out")).evaluate("el => el.click()")
    set_control(page.locator("#a-name"), "tester")
    set_control(page.locator("#a-pass"), "not the password")
    page.get_by_role("button", name=W("common.sign_in")).click()
    expect(page.locator(".form-error")).to_contain_text("do not match", timeout=20000)
    set_control(page.locator("#a-pass"), PASS)
    page.get_by_role("button", name=W("common.sign_in")).click()
    expect(page.locator(".dayline .entry.done", has_text=BREAKFAST)).to_have_count(1, timeout=20000)

    # --- phone rhythm at 390 px: slim header, 13 px tab labels, 26 px page title, no header overflow
    page.set_viewport_size({"width": 390, "height": 844})
    expect(page.locator(".top")).to_be_visible()
    rhythm = page.evaluate(
        """() => ({
            top: document.querySelector('.top').getBoundingClientRect().height,
            tab: parseFloat(getComputedStyle(document.querySelector('.tabs a')).fontSize),
            h1: parseFloat(getComputedStyle(document.querySelector('#view h1')).fontSize),
            over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        })"""
    )
    assert rhythm["top"] <= 57, rhythm
    assert 13 <= rhythm["tab"] <= 15, rhythm
    assert 25 <= rhythm["h1"] <= 29, rhythm
    assert rhythm["over"] <= 0, rhythm
    # a form is a full-screen sheet on a phone: its Save button sits at the bottom edge, above the footer padding
    page.goto(f"{BASE}/#/diary")
    page.wait_for_selector(".fab, .page-head .add-btn")
    if page.locator(".fab").count():
        page.locator(".fab").click()
        page.locator("dialog.fab-sheet").get_by_role("button", name=W("lists.diary.add")).click()
    else:
        page.get_by_role("button", name=W("lists.diary.add")).first.click()
    form = page.locator("dialog[open]")
    expect(form.get_by_role("button", name=W("common.save"), exact=True)).to_be_visible()
    page.evaluate("Promise.all(document.getAnimations().map((a) => a.finished))")  # the sheet fades in first
    sheet = page.evaluate(
        """() => {
            const d = document.querySelector('dialog[open]').getBoundingClientRect();
            const s = document.querySelector('dialog[open] .form-actions').lastElementChild.getBoundingClientRect();
            return { top: d.top, height: d.height, vh: innerHeight, below: innerHeight - s.bottom };
        }"""
    )
    assert sheet["top"] == 0 and abs(sheet["height"] - sheet["vh"]) <= 1, sheet
    assert abs(sheet["below"] - 16) <= 20, sheet
    form.get_by_role("button", name=W("common.cancel")).click()
    expect(form).to_have_count(0)
    page.set_viewport_size({"width": 412, "height": 915})

    # --- wide screens: My plan flows into columns and no section splits across them; fold-all on the Diary
    probe = """() => [...document.querySelectorAll('section.plan-sec')].map((s) => {
        const r = s.getBoundingClientRect();
        return { left: Math.round(r.left), rects: s.getClientRects().length };
    })"""
    page.set_viewport_size({"width": 1920, "height": 1200})
    page.goto(f"{BASE}/#/plan")
    expect(page.locator("section.plan-sec").first).to_be_visible()
    secs = page.evaluate(probe)
    assert len(secs) == 13 and all(x["rects"] == 1 for x in secs), secs
    assert len({x["left"] for x in secs}) >= 2, secs
    page.set_viewport_size({"width": 1280, "height": 1200})
    page.goto(f"{BASE}/#/plan")
    expect(page.locator("section.plan-sec").first).to_be_visible()
    assert len({x["left"] for x in page.evaluate(probe)}) == 1
    page.set_viewport_size({"width": 412, "height": 915})
    page.goto(f"{BASE}/#/diary")
    folds = page.locator("#view details.diary-fold, #view wa-details.diary-fold")
    expect(page.locator("#view .page-head")).to_be_visible()
    if folds.count() >= 2:
        expand = page.locator("#view .xo-fold")
        expect(expand).to_be_visible()
        expand.click()
        assert page.evaluate("[...document.querySelectorAll('#view .diary-fold')].every((d) => d.open)")
    else:
        expect(page.locator("#view .xo-fold")).to_be_hidden()

    # --- notes in folders: the list is a tree, a folder rename moves its notes, search opens the parents
    page.set_viewport_size({"width": 1280, "height": 900})
    page.goto(f"{BASE}/#/notes")
    page.wait_for_selector('[data-focus="notes-search"]', timeout=20000)
    page.get_by_role("button", name=W("notes.new"), exact=True).click()
    set_control(page.locator('[data-focus="note-title"]'), "Hearing questions")
    set_control(page.locator("#note-folder"), "Court/Questions")
    page.keyboard.press("Enter")
    expect(page.locator("p.hint[role=status]")).to_have_text(W("notes.saved"), timeout=10000)
    court = page.locator('li[data-key="folder:Court"]')
    expect(court).to_have_attribute("aria-expanded", "false")
    court.locator(":scope > .tree-row").click()
    questions = page.locator('li[data-key="folder:Court/Questions"]')
    questions.locator(":scope > .tree-row").click()
    expect(questions.locator("li[role=treeitem]", has_text="Hearing questions")).to_be_visible()
    court.locator(":scope > .tree-row .tree-extra button").click()
    page.get_by_role("menuitem", name=W("notes.folder_rename")).click()
    page.get_by_label(W("notes.folder_name")).fill("Legal")
    page.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(page.locator('li[data-key="folder:Legal/Questions"]')).to_have_count(1, timeout=10000)
    expect(page.locator('li[data-key="folder:Court"]')).to_have_count(0)
    page.wait_for_function("document.querySelector('#note-folder').value === 'Legal/Questions'")
    page.locator('li[data-key="folder:Legal"]').locator(":scope > .tree-row").click()
    expect(page.locator('li[data-key="folder:Legal"]')).to_have_attribute("aria-expanded", "false")
    set_control(page.locator('[data-focus="notes-search"]'), "hearing")
    expect(page.locator('li[data-key="folder:Legal"]')).to_have_attribute("aria-expanded", "true", timeout=5000)
    expect(page.locator("li[role=treeitem]", has_text="Hearing questions").last).to_be_visible()
    set_control(page.locator('[data-focus="notes-search"]'), "")
    page.get_by_role("button", name=W("notes.delete")).click()
    page.get_by_role("button", name=W("notes.delete_confirm")).click()
    expect(page.get_by_text(W("notes.empty").split(". ")[0] + ".")).to_be_visible()

    # --- desktop layout, light and dark
    page.set_viewport_size({"width": 1280, "height": 900})
    expect(page.locator(".side")).to_be_visible()
    page.screenshot(path=SHOTS / "02-today-desktop.png", full_page=True)
    page.emulate_media(color_scheme="dark")
    page.screenshot(path=SHOTS / "02-today-desktop-dark.png", full_page=True)

    sw = page.evaluate("navigator.serviceWorker.getRegistration().then(r => !!r)")
    sw_text = page.evaluate("fetch('/sw.js').then(r => r.text())")
    assert "addAll" not in sw_text and "addEventListener('fetch'" not in sw_text, "the service worker still caches"
    assert page.evaluate("caches.keys().then(k => k.length)") == 0
    browser.close()

print("kit:", KIT)
print("service worker registered:", sw)
print("console errors:", errors or "none")
assert not errors
print("E2E OK")
