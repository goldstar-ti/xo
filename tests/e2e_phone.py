"""Phone test at 390 px: pattern C screens (lead card, chip ribbon, fold-ups, FAB, bottom sheet) and Tasks in design B.

Run after tests/e2e.py, against the same database (it signs in as that test's account).
Each phone screen adds a block below, built from the helpers here.

python tests/e2e_phone.py [base_url]
"""

import json
import os
import re
import sys
import urllib.request

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8010"
W = wording(BASE)
# The plan sections are a list, which W() cannot index, so read their titles from the served wording directly.
with urllib.request.urlopen(f"{BASE}/api/text") as _r:
    PLAN_SECTIONS = json.load(_r)["plan"]["sections"]["online"]
errs = []


def check_ribbon(pg, selector=".ribbon"):
    """The chip ribbon is one row: it does not wrap and does not grow taller than a chip."""
    info = pg.evaluate(
        """(sel) => {
          const r = document.querySelector(sel);
          const tops = [...r.children].map((c) => Math.round(c.getBoundingClientRect().top));
          return { tops: [...new Set(tops)], sh: r.scrollHeight, ch: r.clientHeight, n: r.children.length };
        }""",
        selector,
    )
    assert info["n"] >= 2, info
    assert len(info["tops"]) == 1, info
    assert info["sh"] <= info["ch"] + 1, info


def check_sheet(pg, tab_names, other_tab, other_marker):
    """The FAB opens the sheet; a tab switch changes the body; Esc closes it and focus returns to the FAB."""
    fab = pg.locator(".fab")
    expect(fab).to_be_visible()
    fab.click()
    sheet = pg.locator("dialog.fab-sheet")
    expect(sheet).to_be_visible()
    for name in tab_names:
        expect(sheet.get_by_role("tab", name=name)).to_be_visible()
    first = sheet.locator(".fab-body").inner_html()
    sheet.get_by_role("tab", name=other_tab).click()
    expect(sheet.locator(".fab-body").locator(other_marker).first).to_be_visible()
    assert sheet.locator(".fab-body").inner_html() != first
    pg.keyboard.press("Escape")
    expect(sheet).to_have_count(0)
    expect(fab).to_be_focused()
    # The scrim closes it too.
    fab.click()
    expect(sheet).to_be_visible()
    pg.mouse.click(190, 20)
    expect(sheet).to_have_count(0)


with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get("XO_CHROME", "/usr/bin/google-chrome") or None, args=["--no-sandbox"]
    )
    ctx = b.new_context(viewport={"width": 390, "height": 844}, timezone_id="Australia/Perth", locale="en-AU")
    ctx.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    pg = ctx.new_page()
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "401" not in m.text else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE)
    pg.fill("#a-name", "tester")
    pg.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    pg.get_by_role("button", name=W("common.sign_in")).click()
    pg.wait_for_selector(".dayline", timeout=20000)

    # --- Today: lead card, ribbon, fold-ups, FAB and sheet
    expect(pg.locator("#view > .xo-lead[data-solid='true']")).to_be_visible()
    assert pg.locator(".ribbon .chip .chip-ico").count() >= 3
    assert pg.locator("details.today-fold").count() == pg.locator("details.today-fold summary .xo-disc-count").count()
    assert pg.locator(".dayline .entry-tile").count() >= 1
    expect(pg.locator(".dayline")).to_be_visible()
    check_ribbon(pg)
    expect(pg.locator(".ribbon")).to_contain_text(W("today.phone.ribbon_day"))
    # No missing wording keys (the empty state ends "for today.").
    expect(pg.locator("#view")).not_to_contain_text(re.compile(r"\btoday\.[a-z_]"))
    folds = pg.locator("details.today-fold")
    assert folds.count() >= 2
    assert pg.locator("details.today-fold[open]").count() == 1  # only the first fold-up starts open
    pg.locator(".ribbon").get_by_text(W("today.phone.ribbon_coming")).click()  # a chip opens its fold-up
    expect(pg.locator("#today-coming")).to_have_attribute("open", "")
    check_sheet(pg, [W("today.sheet.add_tab"), W("today.sheet.checkin_tab")], W("today.sheet.checkin_tab"), ".xo-play")
    # The Add tab opens the existing form and closes the sheet.
    pg.locator(".fab").click()
    pg.locator("dialog.fab-sheet").get_by_role("button", name=W("today.sheet.add_task")).click()
    expect(pg.locator("dialog.fab-sheet")).to_have_count(0)
    form = pg.locator("dialog[open]")
    expect(form).to_be_visible()
    form.get_by_role("button", name=W("common.cancel")).click()
    expect(form).to_have_count(0)

    # A wider window has no FAB and the old layout.
    pg.set_viewport_size({"width": 1280, "height": 900})
    expect(pg.locator(".fab")).to_have_count(0)
    expect(pg.locator(".ribbon")).to_have_count(0)
    expect(pg.locator(".dayline")).to_be_visible()
    pg.set_viewport_size({"width": 390, "height": 844})
    expect(pg.locator(".fab")).to_be_visible()

    # --- Diary: view switch, ribbon, lead card, fold-ups, FAB and sheet
    pg.goto(BASE + "/#/diary")
    pg.wait_for_selector("#view > .xo-lead")
    expect(pg.locator("#view > .xo-lead")).to_be_visible()
    assert pg.locator(".diary-strip button").count() == 7
    assert pg.locator(".ribbon .chip .chip-ico").count() >= 2
    folds = pg.locator("details.diary-fold:not(#diary-past)")
    assert folds.count() == folds.locator("summary .xo-disc-count").count()
    chips = sum(int(x or 0) for x in pg.locator(".ribbon .chip-count").all_inner_texts())
    counts = folds.locator("summary .xo-disc-count").all_inner_texts()
    assert chips == sum(int(x or 0) for x in counts), (chips, counts)
    assert pg.locator(".link-row-tile").count() >= 1
    expect(pg.get_by_role("radio", name=W("lists.diary.phone.week"))).to_be_visible()
    check_ribbon(pg)
    expect(pg.locator(".ribbon")).to_contain_text(W("lists.diary.phone.chip_week"))
    expect(pg.locator("#view")).not_to_contain_text("lists.")  # no missing wording keys
    assert pg.locator("details.diary-fold[open]").count() <= 1
    pg.get_by_role("radio", name=W("lists.diary.phone.week")).click()
    expect(pg.locator("#view > .xo-lead")).to_be_visible()
    pg.get_by_role("radio", name=W("lists.diary.phone.agenda")).click()
    check_sheet(
        pg,
        [W("lists.diary.phone.new_tab"), W("lists.diary.phone.copy_tab")],
        W("lists.diary.phone.copy_tab"),
        ".diary-copy",
    )
    pg.locator(".fab").click()
    pg.locator("dialog.fab-sheet").get_by_role("button", name=W("lists.diary.add")).click()
    expect(pg.locator("dialog.fab-sheet")).to_have_count(0)
    form = pg.locator("dialog[open]")
    expect(form).to_be_visible()
    form.get_by_role("button", name=W("common.cancel")).click()
    expect(form).to_have_count(0)
    pg.set_viewport_size({"width": 1280, "height": 900})
    expect(pg.locator(".fab")).to_have_count(0)
    expect(pg.locator(".ribbon")).to_have_count(0)
    expect(pg.locator(".page-head .add-btn")).to_be_visible()
    pg.set_viewport_size({"width": 390, "height": 844})
    expect(pg.locator(".fab")).to_be_visible()
    # The view switch is icons only, beside the title; the FAB holds Add appointment.
    seg = pg.get_by_role("radio", name=W("lists.diary.phone.week")).bounding_box()
    assert seg and seg["x"] + seg["width"] <= 390, seg
    expect(pg.locator(".page-head .add-btn")).to_have_count(0)

    # Ribbon layout Off: the xo kit keeps the old Diary lead and its Add button.
    if pg.evaluate("document.documentElement.dataset.kit") == "xo":
        pg.evaluate("XOLook.change((s, lk) => { lk.layout2 = 'off'; })")
        pg.goto(BASE + "/#/diary")
        pg.wait_for_selector(".diary-lead")
        expect(pg.locator(".page-head .add-btn")).to_be_visible()
        assert pg.locator(".diary-strip").count() == 0
        pg.evaluate("XOLook.change((s, lk) => { lk.layout2 = 'on'; })")

    # --- Tasks (design B): heading and view switch, add box, filters, task cards
    pg.goto(BASE + "/#/tasks")
    pg.wait_for_selector("article.task-card")
    for name in (W("lists.tasks.views.list"), W("lists.tasks.views.board"), W("lists.tasks.views.table")):
        expect(pg.get_by_role("radio", name=name)).to_be_attached()
    expect(pg.locator("#view")).not_to_contain_text("lists.")  # no missing wording keys
    # The add box is the first control under the heading, above the filters.
    add_y = pg.locator('[data-focus="task"]').bounding_box()["y"]
    head = pg.locator(".page-head").bounding_box()
    assert add_y >= head["y"] + head["height"] - 1, (add_y, head)
    assert add_y < pg.locator(".tf-phone").bounding_box()["y"]
    # The category row scrolls sideways and starts with All and its count.
    cats = pg.locator(".tf-scroll")
    expect(cats).to_be_visible()
    assert cats.evaluate("(el) => getComputedStyle(el).overflowX") in ("auto", "scroll")
    expect(cats.get_by_role("button").first).to_contain_text(W("lists.tasks.filter.all"))
    assert cats.locator(".tf-count").count() >= 1
    assert cats.evaluate("(el) => el.scrollWidth > el.clientWidth"), "categories should overflow sideways"
    # Focus and Where are each one row of icon options.
    for label, low, high in ((W("lists.tasks.filter.focus"), 4, 4), (W("lists.tasks.filter.places"), 2, 6)):
        row = pg.locator(f'.tf-phone-row[aria-label="{label}"]')
        expect(row).to_be_visible()
        opts = row.get_by_role("radio")
        assert low <= opts.count() <= high, (label, opts.count())
        ys = [opts.nth(i).bounding_box()["y"] for i in range(opts.count())]
        assert max(ys) - min(ys) < 3, (label, ys)  # one row
        assert row.locator(".ico").count() == opts.count()
    focus_label = W("lists.tasks.filter.focus")
    row = pg.locator(f'.tf-phone-row[aria-label="{focus_label}"]')
    row.get_by_role("radio", name=W("lists.tasks.filter.focus_high")).click()  # a filter is a toggle
    expect(
        pg.locator(f'.tf-phone-row[aria-label="{focus_label}"]').get_by_role(
            "radio", name=W("lists.tasks.filter.focus_high")
        )
    ).to_be_checked()
    pg.locator(f'.tf-phone-row[aria-label="{focus_label}"]').get_by_role(
        "radio", name=W("lists.tasks.filter.focus_any")
    ).click()
    # A task is a card with a priority dot and a Pick button.
    card = pg.locator("article.task-card").first
    expect(card.locator(".prio-dot")).to_have_count(1)
    expect(card.get_by_role("button", name=W("lists.tasks.pick"), exact=False).first).to_be_visible()
    assert pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "the Tasks page scrolls sideways"
    # The old phone pieces are gone.
    for gone in (".ribbon", ".tasks-lead", ".tasks-fold", ".fab", "dialog.fab-sheet"):
        expect(pg.locator(gone)).to_have_count(0)
    # Add a task from the add box.
    pg.locator('[data-focus="task"]').fill("Phone box task")
    pg.locator('[data-focus="task"]').press("Enter")
    expect(pg.locator("article.task-card", has_text="Phone box task")).to_have_count(1)
    pg.get_by_role("radio", name=W("lists.tasks.views.board")).click(force=True)
    expect(pg.locator(".task-board")).to_be_visible()
    pg.get_by_role("radio", name=W("lists.tasks.views.table")).click(force=True)
    expect(pg.locator(".task-table")).to_be_visible()
    pg.get_by_role("radio", name=W("lists.tasks.views.list")).click(force=True)
    pg.wait_for_selector("article.task-card")
    pg.set_viewport_size({"width": 1280, "height": 900})
    expect(pg.locator(".fab")).to_have_count(0)
    expect(pg.locator("article.task-card")).to_have_count(0)
    expect(pg.locator('[data-focus="task"]')).to_be_visible()
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.wait_for_selector("article.task-card")

    # --- Duties: ribbon of sections, next court date as the lead card, fold-ups, three-tab sheet
    pg.goto(BASE + "/#/obligations")
    pg.wait_for_selector("#duties-court")
    expect(pg.locator(".ribbon")).to_contain_text(W("lists.obligations.phone.chip_court"))
    check_ribbon(pg)
    # A court date makes the lead: solid in the Ribbon kit, with the getting-ready row.
    pg.locator(".fab").click()
    pg.locator("dialog.fab-sheet").get_by_role("button", name=W("lists.obligations.court_add")).click()
    form = pg.locator("dialog[open]")
    form.locator("#f-title").fill("Phone court date")
    form.locator("#f-time").fill("23:30")
    form.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(form).to_have_count(0)
    kit = pg.evaluate("document.documentElement.dataset.kit")
    court_lead = pg.locator('#view > .xo-lead[data-module="obligations"]')
    expect(court_lead).to_be_visible()
    expect(court_lead).to_have_attribute("data-solid", "true" if kit == "ribbon" else "false")
    expect(court_lead.locator(".xo-lead-label")).to_contain_text(W("lists.obligations.phone.next_court"))
    box = pg.get_by_placeholder(W("lists.obligations.tasks_placeholder"))
    box.fill("Phone court task")
    box.press("Enter")
    expect(pg.locator(".xo-lead .lead-progress")).to_be_visible()
    expect(pg.locator(".xo-lead .lead-progress")).to_contain_text(W("lists.obligations.phone.getting_ready"))
    expect(pg.locator(".ribbon .chip .chip-ico").first).to_be_attached()
    expect(pg.locator("#view")).not_to_contain_text("lists.")  # no missing wording keys
    assert pg.locator("details.duties-fold").count() == 3
    assert pg.locator("details.duties-fold[open]").count() == 1  # only the first fold-up starts open
    pg.locator(".ribbon").get_by_text(W("lists.obligations.phone.chip_reports")).click()  # a chip opens its fold-up
    expect(pg.locator("#duties-reports")).to_have_attribute("open", "")
    expect(pg.get_by_role("radio")).to_have_count(0)  # no view switch
    check_sheet(
        pg,
        [
            W("lists.obligations.phone.court_tab"),
            W("lists.obligations.phone.condition_tab"),
            W("lists.obligations.phone.record_tab"),
        ],
        W("lists.obligations.phone.record_tab"),
        ".fab-choices",
    )
    pg.locator(".fab").click()
    pg.locator("dialog.fab-sheet").get_by_role("tab", name=W("lists.obligations.phone.condition_tab")).click()
    pg.locator("dialog.fab-sheet").get_by_role("button", name=W("lists.obligations.conditions_add")).click()
    expect(pg.locator("dialog.fab-sheet")).to_have_count(0)
    form = pg.locator("dialog[open]")
    expect(form).to_be_visible()
    form.get_by_role("button", name=W("common.cancel")).click()
    expect(form).to_have_count(0)
    pg.set_viewport_size({"width": 1280, "height": 900})
    expect(pg.locator(".fab")).to_have_count(0)
    expect(pg.locator(".ribbon")).to_have_count(0)
    expect(pg.get_by_role("heading", name=W("lists.obligations.court_heading"))).to_be_visible()
    pg.set_viewport_size({"width": 390, "height": 844})
    expect(pg.locator(".fab")).to_be_visible()

    # --- Bills: filter ribbon, lead card with the 30 day total, fold-ups, New bill and Totals sheet
    pg.goto(BASE + "/#/bills")
    pg.wait_for_selector("#view > .xo-lead, #view .empty")
    for _ in range(2):  # two bills so the lead card and a fold-up both have one
        pg.locator(".fab").click()
        pg.locator("dialog.fab-sheet").get_by_role("button", name=W("lists.bills.add")).click()
        form = pg.locator("dialog[open]")
        form.locator("#f-name").fill(f"Phone bill {_}")
        form.locator("#f-amount").fill("40")
        form.get_by_role("button", name=W("common.save"), exact=True).click()
        expect(form).to_have_count(0)
    assert pg.locator(".bill-stat").count() == 3
    bills_lead = pg.locator('#view > .xo-lead[data-module="bills"]')
    expect(bills_lead).to_be_visible()
    expect(bills_lead).to_have_attribute("data-solid", "true" if kit == "ribbon" else "false")
    expect(bills_lead).to_contain_text(W("lists.bills.phone.pay_next"))
    expect(bills_lead.locator(".lead-tick input[type=checkbox], .lead-tick .xo-tick").first).to_be_visible()
    check_ribbon(pg)
    expect(pg.locator(".ribbon")).to_contain_text(W("lists.bills.phone.autopay"))
    assert pg.locator(".link-row-tile").count() >= 1
    assert pg.locator(".amount-pill").count() >= 1
    expect(pg.locator("#view")).not_to_contain_text("lists.")  # no missing wording keys
    expect(pg.get_by_role("radio")).to_have_count(0)  # no view switch
    # Only the first fold-up starts open.
    assert pg.locator("details.bills-fold[open]").count() == 1, pg.locator("#view").inner_text()
    pg.locator(".ribbon").get_by_role(
        "button", name=W("lists.bills.phone.autopay")
    ).click()  # a filter chip is a toggle
    expect(pg.locator(".ribbon").get_by_role("button", name=W("lists.bills.phone.autopay"))).to_have_attribute(
        "aria-pressed", "true"
    )
    pg.locator(".ribbon").get_by_role("button", name=W("lists.bills.phone.autopay")).click()
    expect(pg.locator(".ribbon").get_by_role("button", name=W("lists.bills.phone.autopay"))).to_have_attribute(
        "aria-pressed", "false"
    )
    check_sheet(
        pg,
        [W("lists.bills.phone.new_tab"), W("lists.bills.phone.totals_tab")],
        W("lists.bills.phone.totals_tab"),
        ".bills-totals",
    )
    pg.set_viewport_size({"width": 1280, "height": 900})
    expect(pg.locator(".fab")).to_have_count(0)
    expect(pg.locator(".ribbon")).to_have_count(0)
    expect(pg.locator(".page-head .add-btn")).to_be_visible()
    pg.set_viewport_size({"width": 390, "height": 844})
    expect(pg.locator(".fab")).to_be_visible()

    # --- Check-ins: landing (chips, lead card, fold-ups) and one question at a time
    pg.goto(BASE + "/#/checkin")
    pg.wait_for_selector(".checkin-lead")
    check_ribbon(pg)
    expect(pg.locator("#view")).not_to_contain_text("checkin.")  # no missing wording keys
    expect(pg.locator(".ribbon .chip")).to_have_count(3)  # Morning, Evening, Weekly
    expect(pg.locator(".ribbon .chip-count").first).to_be_visible()
    expect(pg.locator(".checkin-lead.xo-lead")).to_have_attribute(
        "data-solid", "true" if pg.evaluate("document.documentElement.dataset.kit") == "ribbon" else "false"
    )
    expect(pg.locator(".checkin-lead").get_by_role("button", name=W("checkin.phone.start_now"))).to_be_visible()
    assert pg.locator(".checkin-week .week-cell").count() == 14  # morning and evening, seven days
    # The History view replaces the chips and lead with the last ten days.
    pg.get_by_role("radio", name=W("checkin.phone.history")).click()
    expect(pg.locator(".checkin-past")).to_be_visible()
    expect(pg.locator(".checkin-lead")).to_have_count(0)
    pg.get_by_role("radio", name=W("checkin.phone.today")).click()
    expect(pg.locator(".checkin-lead")).to_be_visible()
    # Ribbon layout Off: the old landing keeps its fold-ups and history chip.
    if pg.evaluate("document.documentElement.dataset.kit") == "xo":
        pg.evaluate("XOLook.change((s, lk) => { lk.layout2 = 'off'; })")
        pg.goto(BASE + "/#/checkin")
        pg.wait_for_selector(".checkin-lead .xo-play")
        assert pg.locator("details.checkin-fold").count() == 3
        pg.locator(".ribbon").get_by_text(W("checkin.phone.chip_history")).click()
        expect(pg.locator("#checkin-history")).to_have_attribute("open", "")
        pg.evaluate("XOLook.change((s, lk) => { lk.layout2 = 'on'; })")
        pg.goto(BASE + "/#/checkin")
        pg.wait_for_selector(".checkin-lead")
    expect(pg.locator(".fab")).to_have_count(0)  # no FAB on Check-ins
    pg.goto(BASE + "/#/checkin/morning")
    pg.wait_for_selector(".checkin-progress")
    expect(pg.locator(".checkin-progress .step-bar > span")).not_to_have_count(0)
    expect(pg.locator(".checkin-progress .step-bar > span.on")).to_have_count(1)
    expect(pg.locator(".fab")).to_have_count(0)
    steps = pg.locator(".checkin-step").count()
    assert steps >= 3, steps
    assert pg.locator(".checkin-step:visible").count() == 1
    expect(pg.locator(".checkin-progress")).to_contain_text(W("checkin.phone.step_of", n=1, total=steps))
    expect(pg.get_by_role("button", name=W("checkin.phone.back"))).to_be_hidden()
    expect(pg.get_by_role("button", name=W("checkin.save"))).to_be_hidden()
    pg.get_by_role("button", name=W("checkin.phone.next")).click()
    expect(pg.locator(".checkin-progress")).to_contain_text(W("checkin.phone.step_of", n=2, total=steps))
    assert pg.locator(".checkin-step:visible").count() == 1
    pg.get_by_role("button", name=W("checkin.phone.back")).click()
    expect(pg.locator(".checkin-progress")).to_contain_text(W("checkin.phone.step_of", n=1, total=steps))
    for _ in range(steps - 1):
        pg.get_by_role("button", name=W("checkin.phone.next")).click()
    expect(pg.get_by_role("button", name=W("checkin.save"))).to_be_visible()
    expect(pg.get_by_role("button", name=W("checkin.phone.next"))).to_be_hidden()
    pg.set_viewport_size({"width": 1280, "height": 900})
    expect(pg.locator(".checkin-progress")).to_be_hidden()
    assert pg.locator(".checkin-step:visible").count() == steps  # wide: every question shows at once
    expect(pg.get_by_role("button", name=W("checkin.save"))).to_be_visible()
    pg.set_viewport_size({"width": 390, "height": 844})

    # --- My plan: chips, lead card (next box), fold-ups, Plan card and Sections sheet
    pg.goto(BASE + "/#/plan")
    pg.wait_for_selector(".plan-sec, .plan-fold, .plan-progress-card, .big")
    if pg.locator(".plan-progress-card").count():
        pg.get_by_role("radio", name=W("plan.phone.edit")).click()
    if pg.locator(".plan-fold").count() == 0:
        pg.get_by_role("button", name=W("plan.variants.online")).click()
    pg.wait_for_selector(".plan-fold")
    expect(pg.locator(".plan-lead")).to_be_visible()
    expect(pg.locator(".plan-lead .xo-play")).to_be_visible()
    check_ribbon(pg)
    expect(pg.locator("#view")).not_to_contain_text("plan.")  # no missing wording keys
    assert pg.locator("details.plan-fold[open]").count() == 1  # the section with the next box starts open
    pg.locator(".ribbon").get_by_text(PLAN_SECTIONS[5]["title"]).click()
    expect(pg.locator("#sec-6")).to_have_attribute("open", "")
    check_sheet(
        pg,
        [W("plan.phone.card_tab"), W("plan.phone.sections_tab")],
        W("plan.phone.sections_tab"),
        ".plan-sections",
    )
    pg.locator(".fab").click()
    pg.locator("dialog.fab-sheet").get_by_role("tab", name=W("plan.phone.sections_tab")).click()
    pg.locator("dialog.fab-sheet").get_by_role(
        "link", name=W("plan.section_heading", n=2, title=PLAN_SECTIONS[1]["title"])
    ).click()
    expect(pg.locator("dialog.fab-sheet")).to_have_count(0)
    expect(pg.locator("#sec-2")).to_have_attribute("open", "")
    pg.set_viewport_size({"width": 1280, "height": 900})
    expect(pg.locator(".fab")).to_have_count(0)
    expect(pg.locator(".ribbon")).to_have_count(0)
    expect(pg.locator(".plan-sec")).to_have_count(13)
    pg.set_viewport_size({"width": 390, "height": 844})
    expect(pg.locator(".fab")).to_be_visible()

    # My plan Card view: two warning signs written in Edit show as two rows, and a number gets a call link.
    pg.wait_for_selector(".plan-fold")
    pg.locator("#sec-6").evaluate("(e) => { e.open = true; }")
    ed = pg.locator("#box-signs").locator("xpath=ancestor::div[contains(@class,'md-editor')]")
    expect(ed.locator(".CodeMirror")).to_be_visible()
    signs = "- Pulling away from people\nStaying up late"
    ed.locator(".CodeMirror").evaluate("(e, v) => e.CodeMirror.setValue(v)", signs)
    pg.wait_for_timeout(1300)  # the plan saves 900 ms after typing stops
    pg.get_by_role("radio", name=W("plan.phone.card")).click()
    pg.wait_for_selector(".plan-progress-card")
    expect(pg.locator("#view")).not_to_contain_text("plan.")
    assert pg.locator("#plan-card-signs .plan-row").count() == 2
    expect(pg.locator("#plan-card-signs")).to_contain_text("Pulling away from people")
    assert pg.locator("#plan-card-services .plan-call").count() >= 1
    check_ribbon(pg)
    pg.set_viewport_size({"width": 1280, "height": 900})
    expect(pg.locator(".plan-progress-card")).to_have_count(0)
    pg.set_viewport_size({"width": 390, "height": 844})

    # --- Routine: chips, lead card with its tick box, fold-ups, New routine item sheet
    pg.goto(BASE + "/#/routine")
    pg.wait_for_selector(".fab")
    for label, at in (("Phone walk", "08:00"), ("Phone tea", "15:00"), ("Phone read", "21:00")):
        pg.locator(".fab").click()
        pg.locator("dialog.fab-sheet").get_by_role("button", name=W("lists.routine.add")).click()
        form = pg.locator("dialog[open]")
        form.locator("#f-label").fill(label)
        form.locator("#f-time").fill(at)
        form.get_by_role("button", name=W("common.save"), exact=True).click()
        expect(form).to_have_count(0)
    expect(pg.locator("#view > .xo-lead")).to_be_visible()
    expect(pg.locator(".xo-lead .xo-tick, .xo-lead input[type=checkbox]").first).to_be_visible()
    rfolds = pg.locator("details.routine-fold")
    assert rfolds.count() == rfolds.locator("summary .xo-disc-count").count()
    assert pg.locator(".ribbon .chip .chip-count").count() >= 2
    check_ribbon(pg)
    expect(pg.locator(".ribbon")).to_contain_text(W("lists.routine.phone.chip_afternoon"))
    expect(pg.locator("#view")).not_to_contain_text("lists.")  # no missing wording keys
    expect(pg.get_by_role("radio")).to_have_count(0)  # no view switch
    assert pg.locator("details.routine-fold").count() == 3
    assert pg.locator("details.routine-fold[open]").count() == 1  # only the first fold-up starts open
    pg.locator(".ribbon").get_by_text(W("lists.routine.phone.chip_evening")).click()
    expect(pg.locator("#routine-evening")).to_have_attribute("open", "")
    pg.locator(".fab").click()
    sheet = pg.locator("dialog.fab-sheet")
    expect(sheet.get_by_role("tab", name=W("lists.routine.phone.new_tab"))).to_be_visible()
    pg.keyboard.press("Escape")
    expect(sheet).to_have_count(0)
    expect(pg.locator(".fab")).to_be_focused()
    pg.set_viewport_size({"width": 1280, "height": 900})
    expect(pg.locator(".fab")).to_have_count(0)
    expect(pg.locator(".ribbon")).to_have_count(0)
    expect(pg.locator(".page-head .add-btn")).to_be_visible()
    pg.set_viewport_size({"width": 390, "height": 844})

    # --- More: cards in three groups with a status line each, a search button, no FAB, no chips
    pg.goto(BASE + "/#/more")
    pg.wait_for_selector(".more-grid")
    expect(pg.locator(".fab")).to_have_count(0)
    expect(pg.locator(".ribbon")).to_have_count(0)
    assert pg.locator(".more-group").count() == 3
    for key in ("routine", "checkin", "bills", "plan", "appearance", "settings"):
        expect(pg.locator(f'.more-card[data-module="{key}"]')).to_be_visible()
    for name in (W("app.nav.routine"), W("app.nav.plan"), W("app.nav.checkin"), W("app.nav.bills")):
        expect(pg.locator(".more-grid").get_by_text(name, exact=True).first).to_be_visible()
    assert pg.locator(".more-card .more-tile .ico").count() >= 6
    expect(pg.locator('.more-card[data-module="messages"]')).to_be_visible()
    expect(pg.get_by_role("button", name=W("app.more_cards.search"), exact=True)).to_be_visible()
    expect(pg.locator("#view")).not_to_contain_text("app.")  # no missing wording keys
    # The plan card and Capture are also cards here, for when the phone top bar is hidden.
    expect(pg.locator('.more-group[data-group="recovery"] .more-card[data-module="plan-card"]')).to_contain_text(
        W("app.more_cards.plan_card")
    )
    expect(pg.locator('.more-group[data-group="this_phone"] .more-card[data-module="capture"]')).to_contain_text(
        W("app.more_cards.capture")
    )
    pg.locator('.more-card[data-module="plan-card"]').click()
    expect(pg.locator("dialog[open]")).to_be_visible()
    pg.locator("dialog[open]").get_by_role("button", name=W("common.close")).click()
    expect(pg.locator("dialog[open]")).to_have_count(0)
    # The floating plan card button shows only while the top bar is hidden (Ribbon kit, Automatic).
    if pg.evaluate("document.documentElement.dataset.kit") == "ribbon":
        expect(pg.locator(".top")).to_be_hidden()
        expect(pg.locator(".plan-float")).to_be_visible()
        fb = pg.locator(".plan-float").bounding_box()
        assert fb["width"] >= 40 and fb["height"] >= 40 and fb["y"] >= 0 and fb["x"] + fb["width"] <= 390
        pg.locator(".plan-float").click()
        expect(pg.locator("dialog[open]")).to_be_visible()
        pg.locator("dialog[open]").get_by_role("button", name=W("common.close")).click()
        expect(pg.locator("dialog[open]")).to_have_count(0)
    else:
        expect(pg.locator(".top")).to_be_visible()
        expect(pg.locator(".plan-float")).to_be_hidden()
    # In the Ribbon kit the current tab's icon is drawn inside its pill.
    if kit == "ribbon":
        pg.goto(BASE + "/#/diary")
        pg.wait_for_selector(".tabs a.on .ico svg")
        assert pg.evaluate("document.querySelector('.tabs a.on .ico svg').getBoundingClientRect().width") >= 16

    # The canvas bar's Layouts button shows on a phone; the starters there can only make a new canvas.
    pg.goto(BASE + "/#/canvas")
    pg.wait_for_selector(".xo-canvas .xo-board", timeout=20000)
    layouts = pg.get_by_role("button", name=W("canvas.layouts"), exact=True)
    expect(layouts).to_be_visible()
    layouts.click()
    expect(pg.locator("dialog.xo-pop[open] [data-starter]")).to_have_count(2)
    expect(pg.locator("dialog.xo-pop[open] [data-starter] [data-fk=layout-load]")).to_have_count(0)
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog.xo-pop[open]")).to_have_count(0)

    # A long press on a task card opens its menu; a short press does not.
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.goto(BASE + "/#/tasks")
    pg.wait_for_selector("article.task-card")
    card = pg.locator("article.task-card .row-main").first
    box = card.bounding_box()
    touch = {
        "pointerType": "touch",
        "isPrimary": True,
        "bubbles": True,
        "clientX": box["x"] + 20,
        "clientY": box["y"] + box["height"] / 2,
    }
    card.dispatch_event("pointerdown", touch)
    card.dispatch_event("pointerup", touch)
    pg.wait_for_timeout(750)
    expect(pg.locator("[role=menu]")).to_have_count(0)
    card.dispatch_event("pointerdown", touch)
    pg.wait_for_timeout(750)
    expect(pg.locator("[role=menu]")).to_be_visible()
    expect(pg.locator("[role=menu]").get_by_role("menuitem", name=W("common.menu.duplicate"))).to_be_visible()
    pg.keyboard.press("Escape")
    expect(pg.locator("[role=menu]")).to_have_count(0)

    # Leaving a screen takes the FAB with it.
    pg.goto(BASE + "/#/settings")
    expect(pg.locator(".fab")).to_have_count(0)
    b.close()
print("errors:", errs or "none")
assert not errs
