"""Pane test: on a wide window Settings, Appearance and the Look panel open as tabs in the right pane.

Run after tests/e2e.py, against the same database (it signs in as that test's account).

python tests/e2e_pane.py [base_url]
"""

import os
import re
import sys

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8010"
W = wording(BASE)
errs = []


def strip_ok(loc):
    """True when the element is 3.25rem wide (the root font size varies with the window)."""
    rem = loc.page.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)")
    return abs(loc.bounding_box()["width"] - 3.25 * rem) < 2


with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get("XO_CHROME", "/usr/bin/google-chrome") or None, args=["--no-sandbox"]
    )
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, timezone_id="Australia/Perth", locale="en-AU")
    pg = ctx.new_page()
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "401" not in m.text else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE)
    pg.fill("#a-name", "tester")
    pg.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    pg.get_by_role("button", name=W("common.sign_in")).click()
    pg.wait_for_selector(".dayline", timeout=20000)
    tabs = pg.locator(".pane-tab")
    # With no tabs the split shows the dock (not the 3.25rem strip) on a wide window
    expect(pg.locator(".pane")).to_be_visible()
    expect(pg.locator(".pane-dock")).to_be_visible()
    assert not strip_ok(pg.locator(".pane"))
    # Settings and Appearance start pinned: their icons show even with no tab open
    expect(pg.locator(".pane-launchers .pane-launch")).to_have_count(2)

    # Settings opens as a tab and Today stays the main screen
    pg.goto(BASE + "/#/settings")
    expect(tabs).to_have_count(1)
    expect(pg.locator(".pane-body h1")).to_have_text(W("app.nav.settings"))
    assert pg.evaluate("document.body.dataset.view") == "today"
    assert pg.evaluate("location.hash") == "#/today"
    expect(pg.locator("#view .dayline")).to_be_visible()

    # Appearance is a second tab
    pg.goto(BASE + "/#/appearance")
    expect(tabs).to_have_count(2)
    expect(pg.locator(".pane-tab[aria-selected=true]")).to_have_text(W("app.nav.appearance"))
    expect(pg.locator(".pane-body:not([hidden]) h1")).to_have_text(W("app.nav.appearance"))
    assert pg.evaluate("document.body.dataset.view") == "today"

    # Pin and unpin: the tab's pin button toggles its icon in the head, and the choice is kept on this device
    pg.locator(".pane-tab-pin").first.click()
    expect(pg.locator(".pane-launchers .pane-launch")).to_have_count(1)
    assert pg.evaluate("JSON.parse(localStorage.getItem('xo-pane')).pinned.length") == 1
    pg.locator(".pane-tab-pin").first.click()
    expect(pg.locator(".pane-launchers .pane-launch")).to_have_count(2)

    # Escape does not close a page tab
    pg.locator(".pane-tab[aria-selected=true]").focus()
    pg.keyboard.press("Escape")
    expect(tabs).to_have_count(2)

    # The Look panel opens in the pane, not a dialog, then closes with Escape
    pg.locator(".side .look-btn").click()
    expect(tabs).to_have_count(3)
    expect(pg.locator(".pane-tab[aria-selected=true]")).to_have_text(W("app.look"))
    expect(pg.locator("dialog[open]")).to_have_count(0)
    pg.locator(".pane-tab[aria-selected=true]").focus()
    pg.keyboard.press("Escape")
    expect(tabs).to_have_count(2)

    # An add or edit form stays a popover
    pg.evaluate(
        """async () => {
          const u = await import('/js/util.js');
          u.openForm({ title: 'Pane probe', fields: [{ name: 'a', label: 'Probe field', type: 'text' }],
            onSave() {}, anchor: document.querySelector('.side .look-btn') });
        }"""
    )
    expect(pg.locator("dialog.xo-pop[open]")).to_have_count(1)
    expect(tabs).to_have_count(2)
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog.xo-pop[open]")).to_have_count(0)

    # Close one tab with its button
    pg.get_by_role("button", name=W("pane.close_tab", title=W("app.nav.appearance"))).click()
    expect(tabs).to_have_count(1)
    expect(pg.locator(".pane-tab")).to_have_text(W("app.nav.settings"))

    # Width: drag the handle left, then use the keyboard; the width is kept after a reload
    w0 = pg.locator(".pane").bounding_box()["width"]
    g = pg.locator(".pane-grip").bounding_box()
    x, y = g["x"] + g["width"] / 2, g["y"] + 200
    pg.mouse.move(x, y)
    pg.mouse.down()
    pg.mouse.move(x - 120, y, steps=6)
    pg.mouse.up()
    w1 = pg.locator(".pane").bounding_box()["width"]
    assert w1 > w0 + 100, (w0, w1)
    pg.locator(".pane-grip").focus()
    pg.keyboard.press("ArrowLeft")
    w2 = pg.locator(".pane").bounding_box()["width"]
    assert w2 > w1, (w1, w2)
    kept = pg.evaluate("JSON.parse(localStorage.getItem('xo-pane')).width")
    pg.reload()
    pg.wait_for_selector(".dayline", timeout=20000)
    pg.goto(BASE + "/#/settings")
    expect(tabs).to_have_count(1)
    w3 = pg.locator(".pane").bounding_box()["width"]
    assert abs(w3 - w2) < 2, (w2, w3)
    assert pg.evaluate("JSON.parse(localStorage.getItem('xo-pane')).width") == kept

    # Minimise and maximise at 1600 wide
    pg.set_viewport_size({"width": 1600, "height": 900})
    pane = pg.locator(".pane")
    assert pane.bounding_box()["width"] > 300
    pg.get_by_role("button", name=W("pane.min")).click()
    assert strip_ok(pane)
    expect(pg.locator(".pane-tab")).to_have_count(1)
    expect(pg.locator(".pane-body")).to_be_hidden()
    # Minimised is kept on this device across a reload; a launcher then opens a tab and restores the split
    assert pg.evaluate("JSON.parse(localStorage.getItem('xo-pane')).min") is True
    pg.reload()
    pg.wait_for_selector(".dayline", timeout=20000)
    assert strip_ok(pane)
    assert pg.evaluate("JSON.parse(localStorage.getItem('xo-pane')).min") is True
    pg.get_by_role("button", name=W("pane.open_settings")).click()
    expect(pg.locator(".pane-tab")).to_have_count(1)
    assert pane.bounding_box()["width"] > 300
    assert pg.locator(".pane-max .ico").get_attribute("data-icon") == "tabler/chevrons-left"
    pg.get_by_role("button", name=W("pane.max")).click()
    expect(pg.locator(".main")).to_be_hidden()
    assert pg.locator(".pane-max .ico").get_attribute("data-icon") == "tabler/chevrons-down"
    assert pane.bounding_box()["width"] > 1200
    pg.get_by_role("button", name=W("pane.unmax")).click()
    expect(pg.locator(".main")).to_be_visible()
    assert pg.locator(".pane-max .ico").get_attribute("data-icon") == "tabler/chevrons-left"
    # Keys: ` minimises and restores, a maximises and restores
    pg.locator("body").click(position={"x": 5, "y": 5})
    pg.keyboard.press("`")
    assert strip_ok(pane)
    pg.keyboard.press("`")
    assert pane.bounding_box()["width"] > 300
    pg.keyboard.press("a")
    expect(pg.locator(".main")).to_be_hidden()
    pg.keyboard.press("a")
    expect(pg.locator(".main")).to_be_visible()
    # Launchers show in the strip and open a tab
    pg.keyboard.press("`")
    pg.get_by_role("button", name=W("pane.open_appearance")).click()
    expect(pg.locator(".pane-tab[aria-selected=true]")).to_have_text(W("app.nav.appearance"))
    assert pane.bounding_box()["width"] > 300

    # The dock: with no tab open the split keeps the widgets the owner chose beside every screen
    pg.set_viewport_size({"width": 1600, "height": 900})
    while pg.locator(".pane-tab-close").count():
        pg.locator(".pane-tab-close").first.click()
    dock = pg.locator(".pane-dock")
    expect(dock).to_be_visible()
    rem = pg.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)")
    assert pane.bounding_box()["width"] > 15 * rem
    expect(dock.locator(".empty")).to_have_text(W("pane.dock.empty"))
    pg.get_by_role("button", name=W("pane.dock.add")).click()
    pg.get_by_role("searchbox", name=W("pane.dock.search")).fill(W("canvas.widgets.clock"))
    pg.locator("dialog [data-widget='clock']").click()
    clock = dock.locator("[data-widget='clock']")
    expect(clock).to_have_count(1)
    expect(clock.locator(".xo-w-title")).to_have_text(W("canvas.widgets.clock"))
    expect(dock.locator(".empty")).to_be_hidden()
    pg.wait_for_timeout(400)
    # It stays beside other screens
    pg.goto(BASE + "/#/tasks")
    expect(dock.locator("[data-widget='clock']")).to_be_visible()
    pg.goto(BASE + "/#/canvas")
    expect(dock.locator("[data-widget='clock']")).to_be_visible()
    # Maximise with no tabs: the dock takes the row, restore brings the screen back
    pg.get_by_role("button", name=W("pane.max")).click()
    expect(pg.locator(".main")).to_be_hidden()
    expect(dock).to_be_visible()
    pg.wait_for_function("() => document.querySelector('.pane').getBoundingClientRect().width > 1000", timeout=10000)
    pg.get_by_role("button", name=W("pane.unmax")).click()
    expect(pg.locator(".main")).to_be_visible()
    # A tab hides the dock; closing the last tab brings it back
    pg.goto(BASE + "/#/settings")
    expect(pg.locator(".pane-tab")).to_have_count(1)
    expect(dock).to_be_hidden()
    pg.locator(".pane-tab-close").first.click()
    expect(dock).to_be_visible()
    # Style: every change shows at once (no Save).
    # Colours come from one source: app, XO theme, palette family or the owner's colour.
    pg.get_by_role("button", name=W("pane.dock.style")).click()
    form = pg.locator("dialog[data-form][open]")
    board = pg.locator(".dock-board")
    form.get_by_role("radio", name=W("pane.dock.source_family")).click()
    form.get_by_role("button", name=W("pane.dock.source_family")).click()
    swatch_row = form.locator(".swatch-list [data-value='fam:raspberry-tart']")
    assert swatch_row.locator(".swatch-dot").count() == 1
    swatch_row.click()
    expect(board).to_have_class(re.compile(r"\bthemed\b"))
    form.get_by_label(W("pane.dock.pattern_label")).select_option("dots")
    expect(board).to_have_attribute("data-pattern", "dots")
    form.get_by_role("radio", name=W("pane.dock.source_custom")).click()
    expect(board).not_to_have_class(re.compile(r"\bthemed\b"))
    form.locator(".xo-hex").fill("#ffeecc")
    form.locator(".xo-hex").dispatch_event("change")
    assert pg.evaluate("document.querySelector('.dock-board').style.getPropertyValue('--dock-bg')") == "#ffeecc"
    pg.wait_for_timeout(500)
    pg.reload()
    pg.wait_for_selector(".dayline, .xo-board", timeout=20000)
    expect(dock.locator("[data-widget='clock']")).to_be_visible()
    expect(board).to_have_attribute("data-pattern", "dots")
    assert pg.evaluate("document.querySelector('.dock-board').style.getPropertyValue('--dock-bg')") == "#ffeecc"
    # Remove the clock: the empty text shows
    dock.get_by_role("button", name=W("pane.dock.remove", name=W("canvas.widgets.clock"))).click()
    expect(dock.locator("[data-widget='clock']")).to_have_count(0)
    expect(dock.locator(".empty")).to_be_visible()

    # a look change keeps the reader's place: scroll and focus survive the rebuild
    def place_check(q, scroller, label):
        top_js = f"(() => {{ const s = {scroller}; return s ? s.scrollTop : window.scrollY; }})()"
        fk_js = "document.activeElement?.closest?.('[data-fk]')?.dataset.fk || null"

        def settle():
            q.evaluate(
                "new Promise((r) => requestAnimationFrame(() =>"
                " requestAnimationFrame(() => document.fonts.ready.then(r))))"
            )
            q.wait_for_timeout(400)

        def centre(sel):
            q.locator(sel).evaluate("(e) => e.scrollIntoView({ block: 'center' })")
            q.wait_for_timeout(200)

        def held(top0, fk, what):
            settle()
            top1 = q.evaluate(top_js)
            assert abs(top1 - top0) <= 4, (label, what, "scroll", top0, top1)
            assert q.evaluate(fk_js) == fk, (label, what, "focus", q.evaluate(fk_js), fk)

        call = q.locator('[data-fk="p-call"]')
        original = call.input_value()
        centre('[data-fk="p-call"]')
        call.fill("Zed")
        call.press("Tab")
        fk = q.evaluate(fk_js)
        assert fk and fk != "p-call", (label, "tab moved focus", fk)
        top0 = q.evaluate(top_js)
        held(top0, fk, "p-call then Tab")
        q.locator('[data-fk="p-call"]').fill(original)
        q.locator('[data-fk="p-call"]').press("Tab")
        settle()
        # the first switch below p-call (its fold opened first)
        sw = q.evaluate(
            "(() => { const c = document.querySelector('[data-fk=\"p-call\"]');"
            " const all = [...document.querySelectorAll('input[role=switch], wa-switch')]"
            ".filter((e) => c.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING);"
            " const e = all[0]; const d = e.closest('details'); if (d) d.open = true;"
            " return e.dataset.fk; })()"
        )
        assert sw, (label, "a switch below p-call has a focus key")
        q.wait_for_timeout(300)
        centre(f'[data-fk="{sw}"]')
        top0 = q.evaluate(top_js)
        q.locator(f'[data-fk="{sw}"]').click()
        held(top0, sw, "switch")
        q.locator(f'[data-fk="{sw}"]').click()
        settle()
        # a Spacing preset chip in Layout (Advanced view)
        q.locator('[data-fk="view:advanced"]').click()
        settle()
        disc = q.locator("#acc-sections")
        if disc.count() and disc.get_attribute("open") is None:
            disc.locator("summary").click()
        q.locator('[data-fk="tab-layout"]').click()
        acc_sp = q.locator("#acc-spacing_size")
        if acc_sp.get_attribute("open") is None:
            acc_sp.locator("summary").click()
        q.wait_for_timeout(300)
        centre('[data-fk="d-space-preset-2"]')
        top0 = q.evaluate(top_js)
        q.locator('[data-fk="d-space-preset-2"]').click()
        held(top0, "d-space-preset-2", "spacing preset")
        q.locator('[data-fk="d-space-preset-1"]').click()
        settle()
        q.locator('[data-fk="view:standard"]').click()
        settle()
        print("place kept ok", label)

    pg.goto(BASE + "/#/appearance")
    pg.wait_for_selector('.pane-body:not([hidden]) .look-screen[data-fonts="ready"]')
    disc = pg.locator("#acc-sections")
    if disc.count() and disc.get_attribute("open") is None:
        disc.locator("summary").click()
    pg.locator('.pane-body:not([hidden]) [data-fk="tab-screens"]').click()
    place_check(pg, "document.querySelector('.pane-body:not([hidden])')", "pane")

    # A phone-width window has no pane: Settings is a full screen
    pg.set_viewport_size({"width": 412, "height": 900})
    pg.reload()
    pg.wait_for_selector(".dayline", timeout=20000)
    pg.goto(BASE + "/#/settings")
    expect(pg.locator("#view h1")).to_have_text(W("app.nav.settings"))
    assert pg.evaluate("document.body.dataset.view") == "settings"
    expect(pg.locator(".pane")).to_be_hidden()
    b.close()
print("errors:", errs or "none")
assert not errs
