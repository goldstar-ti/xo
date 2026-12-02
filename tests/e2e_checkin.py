"""Check-in layout test: columns in a wide tab, the paged Tomorrow list, the stepper modes and the saved shape.

Runs on an emptied database and creates its own account. Fails on any console error.

Covers the evening check-in in a maximised pane tab at 1400 wide (columns, the paged "Tomorrow's three",
the stepper modes never, auto and always, with the tab strip), on a 390 wide phone (one question at a time,
Back and Next), that the saved check-in has the same keys in every mode and never holds the setting, and that a
check-in saved before the stepper existed reopens filled in.

python tests/e2e_checkin.py [base_url]
"""

import os
import re
import sys

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8010"
W = wording(BASE)
PASS = "orbit-walnut-ferry-linen-42"
ALLOWED = {"did", "body", "signs", "signsAction", "ok", "first", "custom", "type", "at"}
WORDS = [
    "alpha",
    "bravo",
    "charlie",
    "delta",
    "echo",
    "foxtrot",
    "golf",
    "hotel",
    "india",
    "juliet",
    "kilo",
    "lima",
    "mike",
    "november",
]
errors = []

JS_MODE = """async (mode) => {
  const s = await import('/js/store.js');
  const d = { ...(s.get('settings')?.data || {}) };
  if (mode === null) delete d.checkinSteps; else d.checkinSteps = mode;
  await s.save('settings', 'settings', d);
}"""
JS_TASKS = """async (titles) => {
  const t = await import('/js/taskdata.js');
  for (const title of titles) await t.quickTask(title);
}"""
JS_DAYS = """async () => {
  const u = await import('/js/util.js');
  return { today: u.today(), yesterday: u.addDays(u.today(), -1) };
}"""
JS_FIRST_DID = """async () => (await import('/js/lookups.js')).rows('did')[0].text"""
JS_SAVE_OLD = """async ({ day, did, ok, first }) => {
  const s = await import('/js/store.js');
  const data = { did: [did], ok, first, type: 'evening', at: new Date().toISOString() };
  await s.save('checkin', `checkin:evening:${day}`, data, { day });
}"""
JS_REMOVE = """async () => {
  const s = await import('/js/store.js');
  const u = await import('/js/util.js');
  if (s.get(`checkin:evening:${u.today()}`)) await s.remove(`checkin:evening:${u.today()}`);
}"""
JS_SAVED = """async () => {
  const u = await import('/js/util.js');
  const s = await import('/js/store.js');
  const rows = await (await fetch(`/api/items?from_day=${u.addDays(u.today(), -2)}`)).json();
  const row = rows.find((r) => r.id === `checkin:evening:${u.today()}`);
  return { payload: row ? row.payload : null, settings: s.get('settings')?.data || {} };
}"""


def set_mode(pg, mode):
    """Save the check-in steps setting through the store, then reload so every view reads it afresh."""
    pg.evaluate(JS_MODE, mode)
    pg.reload()
    pg.wait_for_selector(".dayline", timeout=20000)


def open_checkin(pg, hash_):
    """Open a check-in from Today, as a pane tab on a wide window or the page on a narrow one.

    Args:
        pg: The Playwright page.
        hash_: The route, such as "#/checkin/evening".

    Returns:
        The locator for the area holding the check-in.
    """
    pg.goto(f"{BASE}/#/today")
    pg.wait_for_selector(".dayline", timeout=20000)
    pg.evaluate("h => { location.hash = h; }", hash_)
    wide = pg.viewport_size["width"] >= 1000
    scope = pg.locator(".pane-body:not([hidden])" if wide else "#view")
    expect(scope.locator(".checkin")).to_be_visible(timeout=20000)
    return scope


def maximise(pg):
    """Maximise the pane when it is not already, so the check-in body is wide."""
    btn = pg.get_by_role("button", name=W("pane.max"))
    if btn.count():
        btn.click()
    expect(pg.locator(".main")).to_be_hidden()
    pg.wait_for_function("() => document.querySelector('.pane').getBoundingClientRect().width > 900", timeout=10000)
    pg.wait_for_timeout(300)


def tick_and_note(scope, text):
    """Tick the first did item and type into the ok box, whichever step is showing."""
    scope.locator(".checks input[type=checkbox]").first.evaluate("e => e.click()")
    ok = scope.locator(".question").filter(
        has=scope.page.locator("h2").filter(has_text=re.compile("^" + re.escape(W("checkin.evening.ok")) + "$"))
    )
    ok.locator(".CodeMirror").evaluate("(e, v) => e.CodeMirror.setValue(v)", text)


def save_checkin(pg, scope):
    """Step to the last question when stepping, then press the save button."""
    save = scope.get_by_role("button", name=W("checkin.save"))
    nxt = scope.locator(".checkin-nav").get_by_text(W("checkin.phone.next"), exact=True)
    for _ in range(12):
        if save.count() and save.is_visible():
            break
        nxt.click()
    save.click()
    expect(pg.locator(".toast, [role=status]").first).to_be_visible(timeout=10000)


def steps_visible(scope):
    """Return the visible check-in steps."""
    return scope.locator(".checkin-step:not([hidden])")


with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get("XO_CHROME", "/usr/bin/google-chrome") or None, args=["--no-sandbox"]
    )
    ctx = b.new_context(viewport={"width": 1400, "height": 900}, timezone_id="Australia/Perth", locale="en-AU")
    pg = ctx.new_page()
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" and "401" not in m.text else None)
    pg.on("pageerror", lambda e: errors.append(str(e)))

    # Account, then 14 open tasks with no day, so Tomorrow's three has three pages.
    pg.goto(BASE)
    pg.wait_for_selector("#a-name", timeout=20000)
    pg.fill("#a-name", "tester")
    pg.fill("#a-pass", PASS)
    pg.fill("#a-again", PASS)
    pg.get_by_role("button", name=W("common.create_and_open")).click()
    pg.wait_for_selector(".dayline", timeout=20000)
    days = pg.evaluate(JS_DAYS)
    titles = [f"Pagerjob {w}" for w in WORDS]
    pg.evaluate(JS_TASKS, titles)

    # 1. Columns in a wide tab, with the stepper off ("never") and on its default ("auto").
    for mode in ("never", None):
        set_mode(pg, mode)
        scope = open_checkin(pg, "#/checkin/evening")
        maximise(pg)
        body = scope.locator(".checkin")
        rem = pg.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)")
        assert body.bounding_box()["width"] >= 60 * rem, (mode, body.bounding_box(), rem)
        expect(scope.locator(".checkin-tabs:visible")).to_have_count(0)
        expect(scope.locator(".checkin-tab:visible")).to_have_count(0)
        expect(scope.locator(".checkin-step[hidden]")).to_have_count(0)
        expect(scope.locator(".checkin.stepping")).to_have_count(0)
        ticks = scope.locator(".checks > *")
        assert ticks.count() >= 4, ticks.count()
        lefts = {round(x) for x in ticks.evaluate_all("els => els.map(e => e.getBoundingClientRect().left)")}
        assert len(lefts) >= 2, ("did ticks sit in one column", mode, lefts)
        step_lefts = {
            round(x)
            for x in scope.locator(".checkin-step").evaluate_all("els => els.map(e => e.getBoundingClientRect().left)")
        }
        assert len(step_lefts) >= 2, ("questions sit in one column", mode, step_lefts)

    # 2. The Tomorrow's three pager, in "never" mode so every step shows.
    set_mode(pg, "never")
    scope = open_checkin(pg, "#/checkin/evening")
    maximise(pg)
    pager = scope.locator(".xo-pager")
    rows = pager.locator(".xo-pager-list li")
    where = pager.locator(".xo-pager-bar .meta")
    nxt = pager.get_by_role("button", name=W("common.pager.next"))
    prv = pager.get_by_role("button", name=W("common.pager.prev"))
    assert 1 <= rows.count() <= 6, rows.count()
    expect(where).to_have_text(W("common.pager.page_of", n=1, total=3))
    first1 = rows.first.inner_text()
    nxt.click()
    expect(where).to_have_text(W("common.pager.page_of", n=2, total=3))
    assert rows.first.inner_text() != first1
    nxt.focus()
    pg.keyboard.press("ArrowRight")
    expect(where).to_have_text(W("common.pager.page_of", n=3, total=3))
    # Focus must stay inside the pager at the last page, so ArrowLeft still turns the page back.
    assert pg.evaluate("() => !!document.activeElement.closest('.xo-pager')"), "focus left the pager at the last page"
    pg.keyboard.press("ArrowLeft")
    expect(where).to_have_text(W("common.pager.page_of", n=2, total=3))
    # Picking on page 2 keeps page 2, and the picked task is then first on page 1.
    pick_label = W("checkin.shutdown.pick")
    picked_title = rows.first.locator(".row-main").inner_text()
    rows.first.get_by_role("button", name=pick_label, exact=True).click()
    expect(where).to_have_text(W("common.pager.page_of", n=2, total=3))
    expect(rows.first.locator(".row-main")).not_to_have_text(picked_title)
    prv.click()
    expect(where).to_have_text(W("common.pager.page_of", n=1, total=3))
    expect(rows.first.locator(".row-main")).to_have_text(picked_title)
    expect(rows.first.get_by_role("button", name=W("checkin.shutdown.picked"), exact=True)).to_be_visible()
    # The filter narrows the list, and a filter that matches nothing says so.
    box = pager.locator(".xo-pager-bar input")
    box.fill("kilo")
    expect(rows).to_have_count(1)
    expect(rows.first).to_contain_text("kilo")
    box.fill("zzqqxx")
    expect(pager.locator("p.note")).to_have_text(W("common.pager.none"))
    expect(rows).to_have_count(0)
    box.fill("")
    expect(rows.first).to_be_visible()

    # 3. "Always" through the real Settings control: one question at a time at 1400, with the tab strip.
    pg.goto(f"{BASE}/#/today")
    pg.evaluate("h => { location.hash = h; }", "#/settings")
    sc = pg.locator(".pane-body:not([hidden])")
    sc.locator(".settings-layout").wait_for(timeout=20000)
    sel = sc.locator("#s-settings-node")
    if sel.count():
        sel.select_option("evening")
    else:
        sc.locator('li[role=treeitem][data-key="evening"] > .tree-row').click()
    group = sc.get_by_role("radiogroup", name=W("settings.checkin_steps.label"))
    group.get_by_role("radio", name=W("settings.checkin_steps.always"), exact=True).click()
    expect(group.get_by_role("radio", name=W("settings.checkin_steps.always"), exact=True)).to_have_attribute(
        "aria-checked", "true"
    )
    pg.wait_for_function("async () => (await import('/js/store.js')).get('settings')?.data?.checkinSteps === 'always'")
    pg.reload()
    pg.wait_for_selector(".dayline", timeout=20000)
    scope = open_checkin(pg, "#/checkin/evening")
    maximise(pg)
    n = scope.locator(".checkin-step").count()
    assert n >= 3, n
    expect(steps_visible(scope)).to_have_count(1)
    tabs = scope.locator(".checkin-tabs[role=tablist]")
    expect(tabs).to_be_visible()
    expect(tabs.get_by_role("tab")).to_have_count(n)
    expect(scope.locator(".checkin .savebar")).to_be_hidden()
    third = tabs.get_by_role("tab").nth(2)
    third.click()
    expect(third).to_have_attribute("aria-selected", "true")
    expect(tabs.get_by_role("tab").nth(0)).to_have_attribute("aria-selected", "false")
    expect(steps_visible(scope)).to_have_count(1)
    expect(scope.locator(f"#{third.get_attribute('aria-controls')}")).to_be_visible()
    nxt = scope.locator(".checkin-nav").get_by_text(W("checkin.phone.next"), exact=True)
    for _ in range(n):
        if scope.locator(".checkin .savebar").is_visible():
            break
        nxt.click()
    expect(scope.locator(".checkin .savebar")).to_be_visible()
    expect(scope.get_by_role("button", name=W("checkin.save"))).to_be_visible()
    expect(tabs.get_by_role("tab").nth(n - 1)).to_have_attribute("aria-selected", "true")

    # 4 and 5. Saved shape: the same keys in every mode, and the setting never lands in the check-in.
    shapes = {}
    for mode, width in (("never", 1400), ("always", 1400), (None, 390)):
        pg.set_viewport_size({"width": width, "height": 844 if width == 390 else 900})
        set_mode(pg, mode)
        pg.evaluate(JS_REMOVE)
        scope = open_checkin(pg, "#/checkin/evening")
        if width == 1400:
            maximise(pg)
        else:
            # 4. Phone: one question at a time, no tab strip, Back and Next.
            expect(scope.locator(".checkin.stepping")).to_have_count(1)
            n = scope.locator(".checkin-step").count()
            expect(steps_visible(scope)).to_have_count(1)
            expect(scope.locator(".checkin-tabs:visible")).to_have_count(0)
            expect(scope.locator(".checkin-progress .meta")).to_have_text(W("checkin.phone.step_of", n=1, total=n))
            nav = scope.locator(".checkin-nav")
            expect(scope.locator(".checkin-progress .step-bar > span")).to_have_count(n)
            expect(scope.locator(".checkin-progress .step-bar > span.on")).to_have_count(1)
            expect(nav.get_by_role("button", name=W("checkin.phone.next"), exact=True)).to_be_visible()
            expect(nav.get_by_text(W("checkin.phone.back"), exact=True)).to_be_hidden()
            nav.get_by_text(W("checkin.phone.next"), exact=True).click()
            expect(scope.locator(".checkin-progress .meta")).to_have_text(W("checkin.phone.step_of", n=2, total=n))
            expect(scope.locator(".checkin-progress .step-bar > span.on")).to_have_count(2)
            expect(steps_visible(scope)).to_have_count(1)
            nav.get_by_text(W("checkin.phone.back"), exact=True).click()
            expect(scope.locator(".checkin-progress .meta")).to_have_text(W("checkin.phone.step_of", n=1, total=n))
            expect(scope.locator(".checkin .savebar")).to_be_hidden()
        tick_and_note(scope, f"made-up note {mode}")
        save_checkin(pg, scope)
        got = pg.evaluate(JS_SAVED)
        payload = got["payload"]
        assert payload is not None, mode
        keys = set(payload.keys())
        assert keys <= ALLOWED, (mode, keys - ALLOWED)
        assert {"type", "at", "did", "ok"} <= keys, (mode, keys)
        assert "checkinSteps" not in payload, mode
        assert payload["ok"] == f"made-up note {mode}", payload
        assert len(payload["did"]) == 1, payload
        shapes[mode] = keys
        if mode == "always":
            assert got["settings"].get("checkinSteps") == "always", got["settings"]
    assert shapes["never"] == shapes["always"] == shapes[None], shapes
    pg.set_viewport_size({"width": 1400, "height": 900})

    # 6. A check-in saved before the stepper reopens filled in, in "always" and "never".
    did = pg.evaluate(JS_FIRST_DID)
    pg.evaluate(
        JS_SAVE_OLD, {"day": days["yesterday"], "did": did, "ok": "made-up old note", "first": "made-up old first"}
    )
    for mode in ("always", "never"):
        set_mode(pg, mode)
        scope = open_checkin(pg, f"#/checkin/evening/{days['yesterday']}")
        maximise(pg)
        tick = scope.locator(".checks label").filter(has_text=did).locator("input[type=checkbox]")
        assert tick.count() == 1, (mode, tick.count())
        assert tick.evaluate("e => e.checked") is True, mode
        ok = scope.locator(".question").filter(
            has=pg.locator("h2").filter(has_text=re.compile("^" + re.escape(W("checkin.evening.ok")) + "$"))
        )
        assert ok.locator(".CodeMirror").evaluate("e => e.CodeMirror.getValue()") == "made-up old note", mode
        assert pg.evaluate("() => document.querySelectorAll('.CodeMirror').length") >= 2, mode

    # 7. The morning check-in plans the day: a start time saves the task's `at`.
    set_mode(pg, "never")
    scope = open_checkin(pg, "#/checkin/morning")
    maximise(pg)
    expect(scope.locator(".question h2").filter(has_text=W("checkin.plan_day.heading"))).to_be_visible()
    first_chip = scope.locator(".plan-day .chips .chip").first
    expect(first_chip).to_be_visible()
    title = first_chip.inner_text().strip()
    first_chip.click()
    sel = scope.get_by_label(W("checkin.plan_day.slot_label", title=title))
    expect(sel).to_be_visible()
    sel.select_option("10:00")
    pg.wait_for_function(
        """async (title) => {
          const s = await import('/js/store.js');
          return s.byKind('task').some((i) => i.data.title === title && i.data.at === '10:00');
        }""",
        arg=title,
        timeout=10000,
    )
    save_checkin(pg, scope)

    # 8. The weekly review's tick boxes save as `review` in the weekly check-in.
    scope = open_checkin(pg, "#/checkin/weekly")
    maximise(pg)
    scope.locator(".review-row").filter(has_text=W("checkin.review.inbox")).locator("input[type=checkbox]").evaluate(
        "e => e.click()"
    )
    save_checkin(pg, scope)
    review = pg.evaluate(
        """async () => {
          const u = await import('/js/util.js');
          const rows = await (await fetch(`/api/items?from_day=${u.addDays(u.today(), -2)}`)).json();
          const row = rows.find((r) => r.id === `checkin:weekly:${u.today()}`);
          return row ? row.payload.review : null;
        }"""
    )
    assert review and review["inbox"] is True, review

    # 9. The desktop landing: three start cards, day cards by week, Show more adds two weeks.
    pg.set_viewport_size({"width": 1400, "height": 900})
    pg.goto(f"{BASE}/#/checkin")
    expect(pg.locator(".checkin-card")).to_have_count(3)
    expect(pg.get_by_role("heading", name=W("checkin.landing.this_week"))).to_be_visible()
    expect(pg.get_by_role("heading", name=W("checkin.landing.last_week"))).to_be_visible()
    before = pg.locator(".checkin-daycard").count()
    pg.get_by_role("button", name=W("checkin.landing.show_more")).click()
    expect(pg.locator(".checkin-daycard")).to_have_count(before + 14)

    # 10. No console errors.
    assert not errors, errors
    b.close()

print("e2e_checkin: ok")
