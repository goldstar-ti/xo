"""Screenshots of every main screen in every kit, for looking at, not for asserting.

python tests/e2e_shots.py [base_url] [out_dir]

Run through `make shots` on the throwaway test stack. It signs up a made-up account, adds a
little made-up data, then for each kit (xo, daisy, wa) and each width (360x800, 1280x900, 1920x1080 and 5120x1440)
saves a full-page PNG of each screen as <out_dir>/<kit>-<screen>-<width>.png. The sign-in
screen is taken once, in the xo kit, before the account exists. It fails on a console error.
"""

import os
import sys
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
W = wording(BASE)
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "/out")
OUT.mkdir(parents=True, exist_ok=True)
PASS = "orbit-walnut-ferry-linen-42"
TZ = "Australia/Perth"
now = datetime.now(ZoneInfo(TZ))
tomorrow = (now + timedelta(days=1)).strftime("%Y-%m-%d")
SIZES = {
    "360": {"width": 360, "height": 800},
    "1280": {"width": 1280, "height": 900},
    "1920": {"width": 1920, "height": 1080},
    "5120": {"width": 5120, "height": 1440},
}
errors = []
written = []


def set_control(el, value):
    """Fill one form control, whichever kit built it (Web Awesome controls are custom elements)."""
    tag = el.evaluate("e => e.tagName")
    if tag.startswith("WA-"):
        if tag == "WA-SELECT":
            el.evaluate(
                "(e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }", str(value)
            )
        else:
            el.locator("input, textarea").fill(str(value))
    elif tag == "SELECT":
        el.select_option(value)
    else:
        el.fill(str(value))


def fill_form(page, values, button=W("common.save")):
    dlg = page.locator("dialog[open]")
    for name, value in values.items():
        set_control(dlg.locator(f"#f-{name}"), value)
    dlg.get_by_role("button", name=button, exact=True).click()
    expect(dlg).to_have_count(0)


def shot(page, kit, screen, width):
    page.evaluate("document.fonts.ready")
    path = OUT / f"{kit}-{screen}-{width}.png"
    page.screenshot(path=path, full_page=True)
    written.append(path.name)


def ready(page):
    page.locator("#view h1, form.auth h1").first.wait_for()


with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=os.environ.get("XO_CHROME", "/usr/bin/google-chrome") or None, args=["--no-sandbox"]
    )
    ctx = browser.new_context(viewport=SIZES["1280"], timezone_id=TZ, locale="en-AU", reduced_motion="reduce")
    # This test uses Settings and check-ins as full screens, so the right pane is off (see e2e_pane.py).
    ctx.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    page = ctx.new_page()
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "401" not in m.text else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    # --- sign-in, before the account exists (xo kit)
    page.goto(BASE)
    expect(page.locator("#a-name")).to_be_visible()
    for width, size in SIZES.items():
        page.set_viewport_size(size)
        shot(page, "xo", "signin", width)

    # --- one account and a little data
    page.set_viewport_size(SIZES["1280"])
    set_control(page.locator("#a-name"), "shotsuser")
    set_control(page.locator("#a-pass"), PASS)
    set_control(page.locator("#a-again"), PASS)
    page.get_by_role("button", name=W("common.create_and_open")).click()
    page.locator(".dayline").wait_for(timeout=20000)
    page.goto(f"{BASE}/#/diary")
    page.wait_for_selector(".fab, .page-head .add-btn")
    if page.locator(".fab").count():
        page.locator(".fab").click()
        page.locator("dialog.fab-sheet").get_by_role("button", name=W("lists.diary.add")).click()
    else:
        page.get_by_role("button", name=W("lists.diary.add")).first.click()
    fill_form(
        page,
        {"title": "Dentist check-up", "date": tomorrow, "time": "10:15", "where": "Clinic", "travel": 20, "prep": 15},
    )
    page.goto(f"{BASE}/#/tasks")
    for title in ["Reply to the accountant", "Tidy the desk"]:
        set_control(page.locator('[data-focus="task"]'), title)
        page.keyboard.press("Enter")
        expect(page.locator(".list li", has_text=title)).to_have_count(1)
    page.goto(f"{BASE}/#/bills")
    page.get_by_role("button", name=W("lists.bills.add")).click()
    fill_form(page, {"name": "Phone", "amount": "45", "due": tomorrow, "repeat": "monthly"})
    page.goto(f"{BASE}/#/routine")
    page.get_by_role("button", name=W("lists.routine.add")).click()
    fill_form(page, {"label": "Evening walk", "time": "18:30"})
    page.goto(f"{BASE}/#/plan")
    page.get_by_role("button", name=W("plan.variants.online")).click()
    expect(page.locator(".plan-sec, .plan-fold")).to_have_count(13)

    # --- every screen, every kit, every width
    screens = [
        ("today", "today", None),
        ("diary", "diary", None),
        ("tasks", "tasks", None),
        ("bills", "bills", None),
        ("duties", "obligations", None),
        ("routine", "routine", None),
        ("checkin", "checkin/morning", None),
        ("checkin-home", "checkin", None),
        ("more", "more", None),
        ("plan", "plan", None),
        ("settings", "settings", None),
        ("appearance", "appearance", None),
    ]
    for kit in ("xo", "daisy", "wa", "ribbon"):
        page.evaluate("k => window.XOLook.change((s, look) => { look.kit = k; })", kit)
        page.goto(BASE)
        page.reload()
        assert page.evaluate("document.documentElement.dataset.kit") == kit
        for width, size in SIZES.items():
            page.set_viewport_size(size)
            for name, route, _ in screens:
                page.goto(f"{BASE}/#/{route}")
                ready(page)
                shot(page, kit, name, width)
            page.goto(f"{BASE}/#/tasks")
            ready(page)
            page.locator("[data-task-id]", has_text="Reply to the accountant").first.locator(".row-main").first.click()
            expect(page.locator("dialog[open]")).to_have_count(1)
            shot(page, kit, "task-form", width)
            page.keyboard.press("Escape")
            expect(page.locator("dialog[open]")).to_have_count(0)

    # --- the canvas with the Bridge widgets on it, xo kit, every width
    page.evaluate("k => window.XOLook.change((s, look) => { look.kit = k; })", "xo")
    page.goto(BASE)
    page.reload()
    page.goto(f"{BASE}/#/canvas")
    page.wait_for_selector(".xo-canvas .xo-board", timeout=20000)
    page.set_viewport_size(SIZES["1920"])
    for wid in ("clock", "month", "dayline", "tasks-list", "bills-list", "plancard"):
        page.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
        page.locator("dialog.xo-pop[open]").get_by_role("button", name=W("common.expand_all")).click()
        page.locator(f"dialog.xo-pop[open] li[data-widget='{wid}'] > .tree-row").click()
        page.evaluate("document.querySelectorAll('dialog.xo-pop[open]').forEach((d) => d.close())")
    for width, size in SIZES.items():
        page.set_viewport_size(size)
        page.wait_for_timeout(400)
        shot(page, "xo", "canvas", width)

    # --- the helm's chooser with two canvases, at desktop and phone width
    page.set_viewport_size(SIZES["1280"])
    page.wait_for_timeout(400)
    page.get_by_role("button", name=W("canvas.new")).click()
    page.locator("dialog.xo-pop[open] #f-title").fill("Second")
    page.locator("dialog.xo-pop[open]").get_by_role("button", name=W("canvas.new_save")).click()
    page.locator(".xo-helm").get_by_role("button", name=W("canvas.helm_prev")).click()
    for width in ("1280", "360"):
        page.set_viewport_size(SIZES[width])
        page.wait_for_timeout(400)
        page.locator(".xo-helm-name").click()
        page.wait_for_selector(".xo-helm-cards")
        shot(page, "xo", "canvas-helm", width)
        page.keyboard.press("Escape")
        page.wait_for_selector(".xo-helm-cards", state="detached")

    # --- the Bridge starter on the canvas, xo kit, 5120 x 2160
    page.set_viewport_size({"width": 5120, "height": 2160})
    page.get_by_role("button", name=W("canvas.layouts"), exact=True).click()
    page.locator("dialog.xo-pop[open] [data-starter=bridge] [data-fk=layout-load]").click()
    page.wait_for_selector(".xo-board [data-widget='scratch']")
    page.wait_for_timeout(1500)
    shot(page, "xo", "bridge", "5120")
    page.wait_for_timeout(700)

    # --- the pane on (no xo-pane value), xo kit only, at the two widest sizes
    pane_ctx = browser.new_context(viewport=SIZES["1920"], timezone_id=TZ, locale="en-AU", reduced_motion="reduce")
    pane_page = pane_ctx.new_page()
    pane_page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "401" not in m.text else None)
    pane_page.on("pageerror", lambda e: errors.append(str(e)))
    pane_page.goto(BASE)
    set_control(pane_page.locator("#a-name"), "shotsuser")
    set_control(pane_page.locator("#a-pass"), PASS)
    pane_page.get_by_role("button", name=W("common.sign_in")).click()
    pane_page.locator(".dayline").wait_for(timeout=20000)
    for width in ("1920", "5120"):
        pane_page.set_viewport_size(SIZES[width])
        for name in ("settings", "appearance"):
            pane_page.goto(f"{BASE}/#/today")
            ready(pane_page)
            pane_page.goto(f"{BASE}/#/{name}")
            pane_page.locator(".pane").wait_for(state="visible")
            shot(pane_page, "xo-pane", name, width)
    # The Bridge with Appearance open in the side pane beside it.
    pane_page.set_viewport_size({"width": 5120, "height": 2160})
    pane_page.goto(f"{BASE}/#/canvas")
    pane_page.wait_for_selector(".xo-canvas .xo-board [data-widget='scratch']", timeout=20000)
    pane_page.goto(f"{BASE}/#/appearance")
    pane_page.locator(".pane").wait_for(state="visible")
    pane_page.wait_for_timeout(1500)
    shot(pane_page, "xo", "bridge-pane", "5120")

    # --- the theme pass: dark Ink and light Foliage, xo kit only, at 360 and 1920
    def set_look(pg, mode, theme):
        pg.evaluate(
            "([m, t]) => window.XOLook.change((s, look) => { look.mode = m; look.theme = t; })",
            [mode, theme],
        )
        pg.reload()
        pg.locator(".dayline").first.wait_for(timeout=20000)

    saved = page.evaluate("(() => { const l = XOLook.active().look; return [l.mode, l.theme]; })()")
    for label, mode, theme in (("dark-ink", "dark", "ink"), ("foliage", "light", "foliage")):
        set_look(page, mode, theme)
        set_look(pane_page, mode, theme)
        assert page.evaluate("document.documentElement.dataset.scheme") == mode
        for width in ("360", "1920"):
            page.set_viewport_size(SIZES[width])
            for name in ("today", "tasks", "canvas"):
                page.goto(f"{BASE}/#/{name}")
                if name == "canvas":
                    page.wait_for_selector(".xo-canvas .xo-board", timeout=20000)
                    page.wait_for_timeout(400)
                else:
                    ready(page)
                shot(page, "theme", f"{label}-{name}", width)
        pane_page.set_viewport_size(SIZES["1920"])
        pane_page.goto(f"{BASE}/#/today")
        ready(pane_page)
        pane_page.goto(f"{BASE}/#/appearance")
        pane_page.locator(".pane").wait_for(state="visible")
        shot(pane_page, "theme", f"{label}-appearance", "1920")
    # Put the look back so nothing after this pass is affected.
    set_look(page, *saved)
    set_look(pane_page, *saved)
    # --- XOR (/r): the main routes in the xo and ribbon kits, full page
    xor_routes = ["today", "diary", "tasks", "obligations", "bills", "routine", "checkin", "settings"]
    xor_routes.append("checkin/morning")
    xor_routes += ["gallery", "appearance"]
    # PJ's phone, laptop and 5K screen.
    xor_sizes = {
        "412": {"width": 412, "height": 915},
        "1920": SIZES["1920"],
        "5120": SIZES["5120"],
    }
    for kit in ("xo", "ribbon"):
        page.evaluate("k => window.XOLook.change((s, look) => { look.kit = k; })", kit)
        for width, size in xor_sizes.items():
            page.set_viewport_size(size)
            for route in xor_routes:
                page.goto(f"{BASE}/r/#/{route}")
                page.wait_for_selector(".page-head, #view h1", timeout=20000)
                page.wait_for_timeout(300)
                page.evaluate("document.fonts.ready")
                name = route.replace("/", "-")
                path = OUT / f"r-{kit}-{name}-{width}.png"
                page.screenshot(path=path, full_page=True)
                written.append(path.name)
    page.evaluate("k => window.XOLook.change((s, look) => { look.kit = k; })", "xo")
    browser.close()

print("files written:", len(written))
print("console errors:", errors or "none")
assert not errors
print("SHOTS OK")
