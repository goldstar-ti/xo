"""Side bar test: icons, collapse, resize, the icon picker and section spacing, at desktop width.

Run after tests/e2e.py, against the same database (it signs in as that test's account).

python tests/e2e_rail.py [base_url]
"""

import json
import os
import sys
import urllib.request

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8010"
W = wording(BASE)
# Every screen in app.nav is on by default, so the side bar draws one link for each (the Inbox included).
with urllib.request.urlopen(f"{BASE}/api/text") as r:
    NAV_N = len(json.load(r)["app"]["nav"])
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get("XO_CHROME", "/usr/bin/google-chrome") or None, args=["--no-sandbox"]
    )
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, timezone_id="Australia/Perth", locale="en-AU")
    # This test uses Settings and check-ins as full screens, so the right pane is off (see e2e_pane.py).
    ctx.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    pg = ctx.new_page()
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "401" not in m.text else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE)
    pg.fill("#a-name", "tester")
    pg.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    pg.get_by_role("button", name=W("common.sign_in")).click()
    pg.wait_for_selector(".dayline", timeout=20000)
    pg.evaluate("XOLook.reset()")
    side = pg.locator("aside.side")
    today = side.locator('nav a[data-nav="today"]')

    # every screen in the side bar has an icon, drawn at once from the core set
    expect(side.locator("nav a .ico svg")).to_have_count(NAV_N)
    assert today.locator(".ico").get_attribute("data-icon") == "tabler/sun"

    # the rail foot holds five icon buttons (toggle, Inbox capture, notices, look, plan), no visible text, each named
    foot = side.locator(".side-foot")
    btns = foot.locator("button.xo-icon-btn")
    expect(btns).to_have_count(5)
    for i in range(5):
        assert btns.nth(i).text_content().strip() == ""
        assert btns.nth(i).get_attribute("aria-label")
    # hovering a link colours it by its module
    tasks = side.locator('nav a[data-nav="tasks"]')
    want = pg.evaluate(
        "(() => { const e = document.createElement('i'); e.style.color = 'var(--concept-tasks)';"
        " document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; })()"
    )
    tasks.hover()
    pg.wait_for_timeout(200)
    assert tasks.evaluate("e => getComputedStyle(e).color") == want

    # rich tooltips: the name in bold and a line of help show on hover, and the browser's title is gone
    look = foot.locator(".look-btn")
    look.hover()
    pg.wait_for_timeout(700)
    tip = pg.locator(".xo-tip")
    expect(tip).to_be_visible()
    expect(tip).to_contain_text(W("app.look"))
    expect(tip).to_contain_text(W("tips.look"))
    assert look.get_attribute("title") is None
    # Plain leaves the browser's own tooltips: no rich tooltip shows
    pg.mouse.move(640, 500)
    expect(tip).not_to_be_visible()
    pg.evaluate("XOLook.change((s) => { s.prefs.tips = 'plain'; }, { quiet: true })")
    look.hover()
    pg.wait_for_timeout(700)
    expect(tip).not_to_be_visible()
    pg.evaluate("XOLook.change((s) => { s.prefs.tips = 'rich'; }, { quiet: true })")
    pg.mouse.move(640, 500)

    # Settings: lines in a section are spaced apart (the push buttons are hidden here: no push service)
    pg.goto(BASE + "/#/settings")
    pg.wait_for_selector("#view .settings-body > section")

    def gap(sec, upper, lower):
        a, z = sec.locator(upper).bounding_box(), sec.locator(lower).bounding_box()
        return z["y"] - (a["y"] + a["height"])

    pg.locator('li[role=treeitem][data-key="notifications"] > .tree-row').click()
    notif = pg.locator("#view .settings-body > section").first
    # The gap is 0.75rem times the Spacing dial: 0.8 by default, so 7.8 px at the 13 px desktop root (was 8 px at 1.0).
    assert gap(notif, "> .push-status", "> .opt") >= 7

    # collapse to icons, kept after a reload, names as tooltips; then open again
    pg.locator(".side-toggle").click()
    assert pg.evaluate("document.documentElement.dataset.side") == "icons"
    pg.wait_for_function("document.querySelector('aside.side').getBoundingClientRect().width < 90")
    pg.reload()
    pg.wait_for_selector("#view .settings-body > section")
    assert pg.evaluate("XOLook.prefs.side") == "icons"
    assert today.get_attribute("title") == W("app.nav.today")
    expect(pg.locator(".side-toggle")).to_have_attribute("aria-expanded", "false")
    pg.locator(".side-toggle").click()
    pg.wait_for_function("document.querySelector('aside.side').getBoundingClientRect().width > 200")
    assert today.get_attribute("title") is None

    # resize: arrow keys, a drag, and double-click to reset
    grip = pg.locator(".side-grip")
    grip.focus()
    pg.keyboard.press("ArrowRight")
    pg.keyboard.press("ArrowRight")
    assert pg.evaluate("XOLook.prefs.sideW") == 272
    pg.wait_for_function("Math.abs(document.querySelector('aside.side').getBoundingClientRect().width - 272) < 2")
    box = grip.bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + 200
    pg.mouse.move(x, y)
    pg.mouse.down()
    pg.mouse.move(x + 60, y, steps=5)
    pg.mouse.up()
    assert 325 <= pg.evaluate("XOLook.prefs.sideW") <= 340
    grip.dblclick()
    assert pg.evaluate("XOLook.prefs.sideW") == 240

    # side bar order and hiding: Notes first, Bills hidden; kept after a reload; hidden screens still open
    pg.goto(BASE + "/#/today")
    pg.wait_for_selector(".dayline")
    pg.evaluate("XOLook.change((s) => { s.prefs.nav = { order: ['notes'], hidden: ['bills'] }; }, { quiet: true })")
    pg.evaluate("window.dispatchEvent(new CustomEvent('xo:look', { detail: { quiet: true } }))")

    def names():
        return pg.evaluate("[...document.querySelectorAll('aside.side nav a')].map(a => a.dataset.nav)")

    pg.wait_for_function("document.querySelector('aside.side nav a').dataset.nav === 'notes'")
    got = names()
    assert got[0] == "notes" and "bills" not in got and "appearance" in got, got
    pg.reload()
    pg.wait_for_selector(".dayline")
    got = names()
    assert got[0] == "notes" and "bills" not in got, got
    pg.goto(BASE + "/#/bills")
    pg.wait_for_selector("#view h1")
    assert pg.evaluate("location.hash") == "#/bills"
    pg.evaluate("XOLook.change((s) => { s.prefs.nav = { order: [], hidden: [] }; })")
    pg.goto(BASE + "/#/today")
    pg.wait_for_selector(".dayline")
    assert names()[0] == "today" and "bills" in names()

    # the picker from Appearance: Phosphor search, then Tabler, then back to the default
    pg.goto(BASE + "/#/appearance")
    pg.wait_for_selector(".look-screen")
    pg.locator('[data-key="screens"]').click()
    acc = pg.locator("#acc-icons")
    if acc.get_attribute("open") is None:
        acc.locator("summary").first.click()
    pg.locator('[data-fk="icon-today"]').click()
    pop = pg.locator(".icon-pop")
    expect(pop).to_be_visible()
    pop.get_by_role(
        "radio", name=W("icons.phosphor")
    ).click()  # the default is a Tabler icon now, so the picker opens on Tabler
    pop.locator("#ip-search").fill("rocket")
    pop.locator('.ip-cell[data-name="rocket"]').click()
    expect(today.locator(".ico")).to_have_attribute("data-icon", "rocket")
    pop.get_by_role("radio", name=W("icons.tabler")).click()
    expect(pop.locator(".ip-grid")).to_have_attribute("data-set", "tabler-outline")
    pop.locator('.ip-cell[data-name="rocket"]').click()
    expect(today.locator(".ico")).to_have_attribute("data-icon", "tabler/rocket")
    expect(today.locator(".ico svg")).to_have_count(1)
    assert pg.evaluate("XOLook.prefs.icons.today") == "tabler/rocket"
    # per-icon line weight: Tabler outline only, carried as an @ suffix
    pop.get_by_role("radio", name="2.5", exact=True).click()
    assert pg.evaluate("XOLook.prefs.icons.today") == "tabler/rocket@2.5"
    assert today.locator(".ico svg").evaluate("e => getComputedStyle(e).strokeWidth") == "2.5px"
    # the global dial changes an icon that has no weight of its own
    pg.keyboard.press("Escape")
    pg.evaluate("XOLook.change((s, l) => { l.icoStroke = 1; })")
    assert side.locator('nav a[data-nav="diary"] .ico svg').evaluate("e => getComputedStyle(e).strokeWidth") == "1px"
    assert today.locator(".ico svg").evaluate("e => getComputedStyle(e).strokeWidth") == "2.5px"
    pg.evaluate("XOLook.change((s, l) => { l.icoStroke = 1.75; })")
    pg.locator('[data-fk="icon-today"]').click()
    pop.get_by_role("radio", name=W("icons.stroke_theme"), exact=True).click()
    assert pg.evaluate("XOLook.prefs.icons.today") == "tabler/rocket"
    pg.keyboard.press("Escape")
    expect(pop).to_have_count(0)
    pg.reload()
    pg.wait_for_selector(".look-screen")
    expect(today.locator(".ico svg")).to_have_count(1)
    assert today.locator(".ico").get_attribute("data-icon") == "tabler/rocket"
    today.click(button="right")
    pg.get_by_role("menuitem", name=W("common.menu.icon")).click()
    expect(pop).to_be_visible()
    pop.get_by_role("button", name=W("icons.default")).click()
    expect(today.locator(".ico")).to_have_attribute("data-icon", "tabler/sun")
    assert pg.evaluate("XOLook.prefs.icons.today === undefined")
    pg.keyboard.press("Escape")
    expect(pop).to_have_count(0)

    # a screen can be renamed: the rail link and the page heading follow, it survives a reload, blank restores it
    tasks.click(button="right")
    pg.get_by_role("menuitem", name=W("common.menu.icon")).click()
    expect(pop).to_be_visible()
    pop.locator("#ip-name").fill("Jobs")
    expect(tasks.locator(".nav-label")).to_have_text("Jobs")
    pg.keyboard.press("Escape")
    tasks.click()
    expect(pg.locator("h1")).to_have_text("Jobs")
    pg.wait_for_timeout(600)
    pg.reload()
    pg.wait_for_selector(".page-head")
    expect(tasks.locator(".nav-label")).to_have_text("Jobs")
    expect(pg.locator("h1")).to_have_text("Jobs")
    tasks.click(button="right")
    pg.get_by_role("menuitem", name=W("common.menu.icon")).click()
    expect(pop.locator("#ip-name")).to_have_value("Jobs")
    pop.locator("#ip-name").fill("")
    expect(tasks.locator(".nav-label")).to_have_text(W("app.nav.tasks"))
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(600)

    # icons can be turned off; a collapsed bar still shows them
    pg.evaluate("XOLook.change((s) => { s.prefs.navIcons = false; })")
    assert today.locator(".ico").evaluate("e => getComputedStyle(e).display") == "none"
    pg.evaluate("XOLook.change((s) => { s.prefs.side = 'icons'; })")
    assert today.locator(".ico").evaluate("e => getComputedStyle(e).display") != "none"
    pg.evaluate("XOLook.reset()")
    b.close()
print("errors:", errs or "none")
assert not errs
print("RAIL OK")
