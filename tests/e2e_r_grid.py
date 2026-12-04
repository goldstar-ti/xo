"""Browser test for the screen grid on Today in XOR (/r/#/today).

Covers arrange, move, resize, pin, hide, reset, undo, phone stack and fit.

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r_grid.py [base_url]

Helpers B3 to B6 can reuse: box(pg, id), centre(pg, id), drag(pg, x0, y0, x1, y1), drag_card(pg, id, dx, dy),
resize_card(pg, id, edge, dx, dy), arrange_on(pg, screen), arrange_off(pg), saved(pg, screen), clear_grid(pg),
overlap(a, b), fresh(pg, screen_class, route).
"""

import os
import sys
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
W = wording(BASE)
ORIGIN = urlparse(BASE).netloc
errors = []
offsite = []

SAVE = (
    "async ([kind, id, data]) => (await import('/js/store.js'))"
    ".save(kind, id, data, { day: data.date || data.due || null })"
)
CLEAN = """async () => {
  const s = await import('/js/store.js');
  await s.removeMany(s.all().filter((i) => i.id.startsWith('grd-')).map((i) => i.id));
  localStorage.removeItem('xo-screen-grid');
  window.XOLook.change((st) => { st.prefs.hidden = []; });
}"""
SAVED = (
    "(screen) => { const d = JSON.parse(localStorage.getItem('xo-screen-grid') || 'null'); "
    "return d && d.screens ? d.screens[screen] || null : null; }"
)


def box(pg, cid):
    """Bounding box of a card (the section[data-card])."""
    return pg.locator(f'[data-card="{cid}"]').first.bounding_box()


def centre(pg, cid):
    """Centre point of a card."""
    pg.locator(f'[data-card="{cid}"]').first.scroll_into_view_if_needed()
    b = box(pg, cid)
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def drag(pg, x0, y0, x1, y1):
    """Press at one point, move in steps, release at another."""
    pg.mouse.move(x0, y0)
    pg.mouse.down()
    pg.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, steps=8)
    pg.mouse.move(x1, y1, steps=12)
    pg.wait_for_timeout(150)
    pg.mouse.up()
    pg.wait_for_timeout(400)


def drag_card(pg, cid, dx, dy):
    """Drag a card by its middle, by dx and dy pixels."""
    x, y = centre(pg, cid)
    drag(pg, x, y, x + dx, y + dy)


def resize_card(pg, cid, edge, dx, dy):
    """Drag a card's resize handle ('e', 's', ...) by dx and dy pixels."""
    x0, y0 = centre(pg, cid)
    pg.mouse.move(x0, y0)  # The handles show on hover.
    pg.wait_for_timeout(200)
    h = pg.locator(f'.grid-stack-item:has([data-card="{cid}"]) .ui-resizable-{edge}').first
    hb = h.bounding_box()
    x, y = hb["x"] + hb["width"] / 2, hb["y"] + hb["height"] / 2
    drag(pg, x, y, x + dx, y + dy)


def arrange_on(pg, screen):
    """Switch arranging on with the page head button."""
    pg.get_by_role("button", name=W("screen.arrange")).click()
    pg.wait_for_selector(".screen-grid[data-arranging]")


def arrange_off(pg):
    """End arranging with the Done button."""
    pg.get_by_role("button", name=W("screen.done")).click()
    pg.wait_for_selector(".screen-grid:not([data-arranging])")


def saved(pg, screen):
    """The saved layout of a screen, or None."""
    return pg.evaluate(SAVED, screen)


def clear_grid(pg):
    """Remove test data and any saved layout and hidden cards."""
    pg.evaluate(CLEAN)


def overlap(a, b):
    """Whether two bounding boxes intersect."""
    return not (
        a["x"] + a["width"] <= b["x"] + 1
        or b["x"] + b["width"] <= a["x"] + 1
        or a["y"] + a["height"] <= b["y"] + 1
        or b["y"] + b["height"] <= a["y"] + 1
    )


def dom_cards(pg):
    """Card ids in the order the screen gave them (the DOM order of the grid)."""
    return pg.evaluate("[...document.querySelectorAll('.screen-grid [data-card]')].map((e) => e.dataset.card)")


def assert_default_order(pg, ids_in_default_order):
    """The cards sit in their default order and none overlap.

    A card that shares columns with an earlier one (by default order) must start below it. Cards in other columns
    may sit higher, as in any packed grid. Ids not on the page are skipped.
    """
    present = set(dom_cards(pg))
    ids = [i for i in ids_in_default_order if i in present]
    assert len(ids) >= 2, ids
    boxes = {i: box(pg, i) for i in ids}
    for n, a in enumerate(ids):
        for c in ids[n + 1 :]:
            ba, bc = boxes[a], boxes[c]
            assert not overlap(ba, bc), f"{a} overlaps {c}: {ba} {bc}"
            shared = ba["x"] < bc["x"] + bc["width"] - 2 and bc["x"] < ba["x"] + ba["width"] - 2
            assert not shared or bc["y"] >= ba["y"] + ba["height"] - 2, f"{c} should sit below {a}: {ba} {bc}"
    first = min(ids, key=lambda i: (round(boxes[i]["y"] / 2), boxes[i]["x"]))
    assert first == ids[0], f"{first} sits first, want {ids[0]}: {boxes}"


def fresh(pg, screen_class, route):
    """Open a route and wait for its screen and a settled grid."""
    pg.goto(f"{BASE}/r/#/{route}")
    pg.reload()
    pg.wait_for_selector(f".{screen_class}", timeout=20000)
    pg.wait_for_selector(".screen-grid .grid-stack-item[gs-id]", timeout=20000)
    pg.wait_for_timeout(1200)


def diary_grid(pg):
    """Diary on the grid: cards at 1920, a move survives a reload, the phone gets a stack."""
    for n in range(1, 13):
        day = pg.evaluate(f"import('/js/core.js').then((c) => c.addDays(c.today(), {n}))")
        pg.evaluate(SAVE, ["appointment", f"grd-d{n}", {"title": f"Grid diary {n}", "date": day, "time": "10:00"}])
    past = pg.evaluate("import('/js/core.js').then((c) => c.addDays(c.today(), -3))")
    pg.evaluate(SAVE, ["appointment", "grd-dp", {"title": "Grid past", "date": past, "time": "10:00"}])
    clear_layout = "localStorage.removeItem('xo-screen-grid')"
    pg.evaluate(clear_layout)
    fresh(pg, "diary-screen", "diary/agenda")
    for cid in ("upcoming", "past"):
        expect(pg.locator(f'[data-card="{cid}"]').first).to_be_visible()
    assert_default_order(pg, ["upcoming", "past"])
    expect(pg.locator(".screen-card-tools")).to_have_count(0)
    arrange_on(pg, "diary")
    u0, p0 = box(pg, "upcoming"), box(pg, "past")
    drag_card(pg, "past", 0, -(p0["y"] - u0["y"]) - 20)
    after = box(pg, "past")
    s1 = saved(pg, "diary")
    assert s1 is not None and abs(after["y"] - p0["y"]) > 10, (p0, after, s1)
    arrange_off(pg)
    pg.reload()
    pg.wait_for_selector(".screen-grid .grid-stack-item[gs-id]", timeout=20000)
    pg.wait_for_timeout(1200)
    assert saved(pg, "diary") == s1, (saved(pg, "diary"), s1)
    assert box(pg, "past")["y"] < p0["y"] - 10, (box(pg, "past"), p0)
    pg.evaluate(clear_layout)
    pg.set_viewport_size({"width": 390, "height": 800})
    pg.goto(BASE + "/r/#/diary/agenda")
    pg.reload()
    pg.wait_for_selector(".diary-screen", timeout=20000)
    expect(pg.locator(".screen-grid")).to_have_count(0)
    expect(pg.get_by_role("button", name=W("screen.arrange"))).to_have_count(0)
    pg.set_viewport_size({"width": 1920, "height": 1080})


def tasks_grid(pg):
    """Tasks on the grid: quick, filters and part cards at 1920, a move survives a reload, the phone gets a stack."""
    pg.set_viewport_size({"width": 1920, "height": 1080})
    tasks = [
        ("grd-t1", {"title": "Grid doing", "status": "doing"}),
        ("grd-t2", {"title": "Grid todo a", "status": "todo", "priority": "high"}),
        ("grd-t3", {"title": "Grid todo b", "status": "todo"}),
    ]
    for tid, d in tasks:
        pg.evaluate(SAVE, ["task", tid, d])
    clear_layout = "localStorage.removeItem('xo-screen-grid')"
    pg.evaluate(clear_layout)
    pg.evaluate("localStorage.removeItem('xo-tasks-r')")
    fresh(pg, "tasks-screen", "tasks/list")
    for cid in ("quick", "filters"):
        expect(pg.locator(f'[data-card="{cid}"]').first).to_be_visible()
    parts = pg.locator('.screen-grid [data-card^="part:"]')
    assert parts.count() >= 2, parts.count()
    assert_default_order(pg, ["quick", "filters", *[c for c in dom_cards(pg) if c.startswith("part:")]])
    second = parts.nth(1).get_attribute("data-card")
    expect(pg.locator(".screen-card-tools")).to_have_count(0)
    arrange_on(pg, "tasks")
    b0 = box(pg, second)
    drag_card(pg, second, 0, 260)
    after = box(pg, second)
    s1 = saved(pg, "tasks")
    assert s1 is not None and abs(after["y"] - b0["y"]) > 10, (b0, after, s1)
    arrange_off(pg)
    pg.reload()
    pg.wait_for_selector(".screen-grid .grid-stack-item[gs-id]", timeout=20000)
    pg.wait_for_timeout(1200)
    assert saved(pg, "tasks") == s1, (saved(pg, "tasks"), s1)
    assert abs(box(pg, second)["y"] - b0["y"]) > 10, (box(pg, second), b0)
    pg.evaluate(clear_layout)
    pg.evaluate(
        "async () => { const s = await import('/js/store.js'); await s.removeMany(['grd-t1','grd-t2','grd-t3']); }"
    )
    pg.set_viewport_size({"width": 390, "height": 800})
    pg.goto(BASE + "/r/#/tasks/list")
    pg.reload()
    pg.wait_for_selector(".tasks-screen", timeout=20000)
    expect(pg.locator(".screen-grid")).to_have_count(0)
    expect(pg.get_by_role("button", name=W("screen.arrange"))).to_have_count(0)
    pg.set_viewport_size({"width": 1920, "height": 1080})


def duties_grid(pg):
    """Duties on the grid: the note and a card per section at 1920, a move survives a reload, the phone gets a stack."""
    pg.set_viewport_size({"width": 1920, "height": 1080})
    day = pg.evaluate("import('/js/core.js').then((c) => c.addDays(c.today(), 5))")
    pg.evaluate(SAVE, ["appointment", "grd-c1", {"title": "Grid court", "date": day, "time": "10:00", "court": True}])
    pg.evaluate(SAVE, ["obligation", "grd-o1", {"title": "Grid condition"}])
    pg.evaluate(SAVE, ["report", "grd-r1", {"what": "Grid report", "date": day}])
    clear_layout = "localStorage.removeItem('xo-screen-grid')"
    pg.evaluate(clear_layout)
    fresh(pg, "duties-screen", "obligations")
    for cid in ("note", "court", "tasks", "conditions", "reports"):
        expect(pg.locator(f'[data-card="{cid}"]').first).to_be_visible()
    assert_default_order(pg, ["note", "court", "tasks", "conditions", "reports"])
    expect(pg.locator(".screen-card-tools")).to_have_count(0)
    arrange_on(pg, "duties")
    c0 = box(pg, "conditions")
    drag_card(pg, "conditions", 0, 300)
    after = box(pg, "conditions")
    s1 = saved(pg, "duties")
    assert s1 is not None and abs(after["y"] - c0["y"]) > 10, (c0, after, s1)
    arrange_off(pg)
    pg.reload()
    pg.wait_for_selector(".screen-grid .grid-stack-item[gs-id]", timeout=20000)
    pg.wait_for_timeout(1200)
    assert saved(pg, "duties") == s1, (saved(pg, "duties"), s1)
    assert abs(box(pg, "conditions")["y"] - c0["y"]) > 10, (box(pg, "conditions"), c0)
    pg.evaluate(clear_layout)
    pg.evaluate(
        "async () => { const s = await import('/js/store.js'); await s.removeMany(['grd-c1','grd-o1','grd-r1']); }"
    )
    pg.set_viewport_size({"width": 390, "height": 800})
    pg.goto(BASE + "/r/#/obligations")
    pg.reload()
    pg.wait_for_selector(".duties-screen", timeout=20000)
    expect(pg.locator(".screen-grid")).to_have_count(0)
    expect(pg.get_by_role("button", name=W("screen.arrange"))).to_have_count(0)
    pg.set_viewport_size({"width": 1920, "height": 1080})


GRID_SCREENS = [
    ("today-screen", "today"),
    ("diary-screen", "diary/agenda"),
    ("tasks-screen", "tasks/list"),
    ("duties-screen", "obligations"),
    ("bills-screen", "bills"),
    ("checkin-landing", "checkin"),
    ("routine-screen", "routine"),
]
CARD_BOXES = (
    "() => [...document.querySelectorAll('.screen-card')].map((e) => {"
    " const r = e.getBoundingClientRect(); return [e.dataset.card, r.x, r.y, r.width, r.height]; })"
)


def same_boxes(a, b):
    """Whether two lists of [id, x, y, w, h] match within 1px."""
    if len(a) != len(b):
        return False
    for p, q in zip(a, b, strict=True):
        if p[0] != q[0] or any(abs(u - v) > 1 for u, v in zip(p[1:], q[1:], strict=True)):
            return False
    return True


def still_grid(pg):
    """Every grid screen settles at 1280 and 1920, and a form opened low on a long screen stays put and in view."""
    for width, height in ((1280, 900), (1920, 1080)):
        pg.set_viewport_size({"width": width, "height": height})
        for cls, route in GRID_SCREENS:
            fresh(pg, cls, route)
            pg.wait_for_timeout(1000)
            first = pg.evaluate(CARD_BOXES)
            pg.wait_for_timeout(500)
            second = pg.evaluate(CARD_BOXES)
            assert first and same_boxes(first, second), (width, route, first, second)
    pg.set_viewport_size({"width": 1280, "height": 900})
    for n in range(8):
        pg.evaluate(SAVE, ["report", f"grd-st{n}", {"what": f"Grid still {n}", "date": "2026-01-0" + str(n + 1)}])
    fresh(pg, "duties-screen", "obligations")
    pg.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
    pg.locator('[data-fk="duty-add-report"]').click()
    save = pg.locator('form[data-fk="report-form"] button[type="submit"]')
    expect(save).to_be_visible()
    pg.wait_for_timeout(300)
    s1 = save.bounding_box()
    pg.wait_for_timeout(500)
    s2 = save.bounding_box()
    assert all(abs(s1[k] - s2[k]) <= 1 for k in ("x", "y", "width", "height")), (s1, s2)
    assert 0 <= s1["y"] and s1["y"] + s1["height"] <= 900, s1
    pg.locator('[data-fk="form-cancel"]').click()
    expect(save).to_have_count(0)
    pg.evaluate(
        "async () => { const s = await import('/js/store.js');"
        " await s.removeMany(s.all().filter((i) => i.id.startsWith('grd-st')).map((i) => i.id)); }"
    )
    pg.set_viewport_size({"width": 1920, "height": 1080})


def bills_grid(pg):
    """Bills on the grid: the figure and the list at 1920, a move survives a reload, the phone gets no grid."""
    pg.set_viewport_size({"width": 1920, "height": 1080})
    day = pg.evaluate("import('/js/core.js').then((c) => c.addDays(c.today(), 5))")
    pg.evaluate(SAVE, ["bill", "grd-b1", {"name": "Grid bill", "amount": 10, "due": day, "repeat": "monthly"}])
    clear_layout = "localStorage.removeItem('xo-screen-grid')"
    pg.evaluate(clear_layout)
    fresh(pg, "bills-screen", "bills")
    for cid in ("total", "list"):
        expect(pg.locator(f'[data-card="{cid}"]').first).to_be_visible()
    assert_default_order(pg, ["total", "list"])
    expect(pg.locator(".screen-card-tools")).to_have_count(0)
    arrange_on(pg, "bills")
    t0 = box(pg, "total")
    drag_card(pg, "total", 0, 300)
    after = box(pg, "total")
    s1 = saved(pg, "bills")
    assert s1 is not None and abs(after["y"] - t0["y"]) > 10, (t0, after, s1)
    arrange_off(pg)
    pg.reload()
    pg.wait_for_selector(".screen-grid .grid-stack-item[gs-id]", timeout=20000)
    pg.wait_for_timeout(1200)
    assert saved(pg, "bills") == s1, (saved(pg, "bills"), s1)
    assert abs(box(pg, "total")["y"] - t0["y"]) > 10, (box(pg, "total"), t0)
    pg.evaluate(clear_layout)
    pg.evaluate("async () => { const s = await import('/js/store.js'); await s.removeMany(['grd-b1']); }")
    pg.set_viewport_size({"width": 390, "height": 800})
    pg.goto(BASE + "/r/#/bills")
    pg.reload()
    pg.wait_for_selector(".bills-screen", timeout=20000)
    expect(pg.locator(".screen-grid")).to_have_count(0)
    expect(pg.get_by_role("button", name=W("screen.arrange"))).to_have_count(0)
    pg.set_viewport_size({"width": 1920, "height": 1080})


def checkin_grid(pg):
    """Check-ins on the grid.

    The start cards and the weeks at 1920, a move survives a reload, the phone gets no grid.
    """
    pg.set_viewport_size({"width": 1920, "height": 1080})

    clear_layout = "localStorage.removeItem('xo-screen-grid')"
    pg.evaluate(clear_layout)
    fresh(pg, "checkin-landing", "checkin")
    for cid in ("start", "history"):
        expect(pg.locator(f'[data-card="{cid}"]').first).to_be_visible()
    assert_default_order(pg, ["start", "history"])
    expect(pg.locator(".screen-card-tools")).to_have_count(0)
    arrange_on(pg, "checkin")
    c0 = box(pg, "history")
    drag_card(pg, "history", 0, 300)
    after = box(pg, "history")
    s1 = saved(pg, "checkin")
    assert s1 is not None and abs(after["y"] - c0["y"]) > 10, (c0, after, s1)
    arrange_off(pg)
    pg.reload()
    pg.wait_for_selector(".screen-grid .grid-stack-item[gs-id]", timeout=20000)
    pg.wait_for_timeout(1200)
    assert saved(pg, "checkin") == s1, (saved(pg, "checkin"), s1)
    assert abs(box(pg, "history")["y"] - c0["y"]) > 10, (box(pg, "history"), c0)
    pg.evaluate(clear_layout)
    pg.set_viewport_size({"width": 390, "height": 800})
    pg.goto(BASE + "/r/#/checkin")
    pg.reload()
    pg.wait_for_selector("[data-checkin-landing]", timeout=20000)
    expect(pg.locator(".screen-grid")).to_have_count(0)
    expect(pg.get_by_role("button", name=W("screen.arrange"))).to_have_count(0)
    pg.set_viewport_size({"width": 1920, "height": 1080})


def routine_grid(pg):
    """Routine on the grid: a card per part of the day at 1920, a move survives a reload, the phone gets a stack."""
    pg.set_viewport_size({"width": 1920, "height": 1080})
    pg.evaluate(SAVE, ["routine", "grd-rt1", {"label": "Grid early", "time": "07:00", "type": "other"}])
    pg.evaluate(SAVE, ["routine", "grd-rt2", {"label": "Grid anytime", "type": "other"}])
    clear_layout = "localStorage.removeItem('xo-screen-grid')"
    pg.evaluate(clear_layout)
    fresh(pg, "routine-screen", "routine")
    for cid in ("note", "routine-morning", "routine-anytime"):
        expect(pg.locator(f'[data-card="{cid}"]').first).to_be_visible()
    assert_default_order(pg, dom_cards(pg))
    expect(pg.locator(".screen-card-tools")).to_have_count(0)
    arrange_on(pg, "routine")
    c0 = box(pg, "routine-anytime")
    drag_card(pg, "routine-anytime", 0, 300)
    after = box(pg, "routine-anytime")
    s1 = saved(pg, "routine")
    assert s1 is not None and abs(after["y"] - c0["y"]) > 10, (c0, after, s1)
    arrange_off(pg)
    pg.reload()
    pg.wait_for_selector(".screen-grid .grid-stack-item[gs-id]", timeout=20000)
    pg.wait_for_timeout(1200)
    assert saved(pg, "routine") == s1, (saved(pg, "routine"), s1)
    assert abs(box(pg, "routine-anytime")["y"] - c0["y"]) > 10, (box(pg, "routine-anytime"), c0)
    pg.evaluate(clear_layout)
    pg.evaluate("async () => { const s = await import('/js/store.js'); await s.removeMany(['grd-rt1','grd-rt2']); }")
    pg.set_viewport_size({"width": 390, "height": 800})
    pg.goto(BASE + "/r/#/routine")
    pg.reload()
    pg.wait_for_selector(".routine-screen", timeout=20000)
    expect(pg.locator(".screen-grid")).to_have_count(0)
    expect(pg.get_by_role("button", name=W("screen.arrange"))).to_have_count(0)
    pg.set_viewport_size({"width": 1920, "height": 1080})


with sync_playwright() as p:
    chrome = os.environ.get("XO_CHROME", "/usr/bin/google-chrome")
    b = p.chromium.launch(executable_path=chrome or None, args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1920, "height": 1080}, timezone_id="Australia/Perth", locale="en-AU")
    ctx.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    pg = ctx.new_page()
    pg.set_default_timeout(15000)
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" and "401" not in m.text else None)
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.on(
        "request",
        lambda r: (
            offsite.append(r.url)
            if urlparse(r.url).netloc not in (ORIGIN, "") and not r.url.startswith("data:")
            else None
        ),
    )

    pg.goto(BASE)
    pg.fill("#a-name", "tester")
    pg.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    pg.get_by_role("button", name=W("common.sign_in")).click()
    pg.wait_for_selector(".dayline", timeout=20000)
    pg.goto(BASE + "/r/#/today")
    pg.wait_for_selector(".today-screen", timeout=20000)
    today = pg.evaluate("import('/js/core.js').then((c) => c.today())")
    tomorrow = pg.evaluate("import('/js/core.js').then((c) => c.addDays(c.today(), 1))")
    clear_grid(pg)
    appt = {"title": "Grid appt", "date": tomorrow, "time": "09:30", "travel": 10, "prep": 10}
    pg.evaluate(SAVE, ["appointment", "grd-ap", appt])

    # Not arranging: a card for each shown block, and a drag moves nothing.
    fresh(pg, "today-screen", "today")
    for cid in ("kpis", "next", "day", "three", "coming"):
        expect(pg.locator(f'[data-card="{cid}"]').first).to_be_visible()
    today_order = ["line", "kpis", "next", "launch", "day", "three", "coming", "plan"]
    assert_default_order(pg, today_order)
    expect(pg.locator(".screen-card-tools")).to_have_count(0)
    centre(pg, "day")  # Scrolls it into view first.
    before = box(pg, "day")
    drag_card(pg, "day", 200, 150)
    after = box(pg, "day")
    assert abs(before["x"] - after["x"]) < 2 and abs(before["y"] - after["y"]) < 2, (before, after)
    assert saved(pg, "today") is None, saved(pg, "today")

    # The grid is laid out without overlaps at rest.
    ids = pg.evaluate("[...document.querySelectorAll('.screen-grid [data-card]')].map((e) => e.dataset.card)")
    for i, a in enumerate(ids):
        for c in ids[i + 1 :]:
            assert not overlap(box(pg, a), box(pg, c)), f"{a} overlaps {c} at rest"

    # Arrange on and off with the button, then Alt+a.
    arrange_on(pg, "today")
    expect(pg.locator(".screen-card-tools").first).to_be_visible()
    arrange_off(pg)
    expect(pg.locator(".screen-card-tools")).to_have_count(0)
    pg.keyboard.press("Alt+a")
    pg.wait_for_selector(".screen-grid[data-arranging]")
    pg.keyboard.press("Escape")
    pg.wait_for_selector(".screen-grid:not([data-arranging])")

    # Move: drag Coming up to the far left below The day; it holds after a reload.
    arrange_on(pg, "today")
    centre(pg, "day")
    centre(pg, "coming")
    d = box(pg, "day")
    c = box(pg, "coming")
    drag_card(pg, "coming", d["x"] - c["x"] - 150, d["y"] + d["height"] + 40 - c["y"])
    # The drop snaps to a column; the grip's arrow keys finish the move (they also move one column).
    grip = pg.locator('[data-card="coming"] .screen-card-tools button').first
    for _ in range(4):
        if box(pg, "coming")["x"] - box(pg, "day")["x"] <= 2:
            break
        grip.focus()
        pg.keyboard.press("ArrowLeft")
        pg.wait_for_timeout(400)
    left_day, left_coming = box(pg, "day")["x"], box(pg, "coming")["x"]
    assert abs(left_day - left_coming) <= 2, (left_day, left_coming)
    arrange_off(pg)
    pg.reload()
    pg.wait_for_selector(".screen-grid .grid-stack-item[gs-id]", timeout=20000)
    pg.wait_for_timeout(1200)
    assert abs(box(pg, "day")["x"] - box(pg, "coming")["x"]) <= 2, (box(pg, "day"), box(pg, "coming"))

    # Undo reverts the last move.
    arrange_on(pg, "today")
    centre(pg, "three")
    pre = box(pg, "three")
    pre_top = pre["y"] + pg.evaluate("scrollY")
    drag_card(pg, "three", -300, 120)
    moved = box(pg, "three")
    assert abs(moved["x"] - pre["x"]) > 20 or abs(moved["y"] - pre["y"]) > 20, (pre, moved)
    pg.get_by_role("button", name=W("screen.undo"), exact=True).click()
    pg.wait_for_timeout(500)
    back = box(pg, "three")
    back_top = back["y"] + pg.evaluate("scrollY")  # Clicking Undo may scroll the page.
    assert abs(back["x"] - pre["x"]) <= 2 and abs(back_top - pre_top) <= 2, (pre, back)

    # Resize: the right edge changes the width and it survives a reload.
    w0 = box(pg, "next")["width"]
    resize_card(pg, "next", "e", -120, 0)
    w1 = box(pg, "next")["width"]
    assert w1 < w0 - 20, (w0, w1)
    arrange_off(pg)
    pg.reload()
    pg.wait_for_selector(".screen-grid .grid-stack-item[gs-id]", timeout=20000)
    pg.wait_for_timeout(1200)
    assert abs(box(pg, "next")["width"] - w1) <= 2, (box(pg, "next")["width"], w1)

    # Pin: dragging the bottom edge pins the card; Fit to content unpins it.
    arrange_on(pg, "today")
    expect(pg.locator('[data-card="kpis"][data-pinned]')).to_have_count(0)
    resize_card(pg, "kpis", "s", 0, 120)
    expect(pg.locator('[data-card="kpis"][data-pinned]')).to_have_count(1)
    menu_name = W("screen.card_menu", name=W("appearance.blocks.kpis"))
    pg.locator('[data-card="kpis"] .screen-card-tools').get_by_role("button", name=menu_name).click()
    pg.get_by_role("menuitem", name=W("screen.fit")).click()
    pg.wait_for_timeout(600)
    expect(pg.locator('[data-card="kpis"][data-pinned]')).to_have_count(0)

    # Hide Today's three: gone, listed under Hidden cards, and the Appearance list agrees; Show brings it back.
    menu_name = W("screen.card_menu", name=W("appearance.blocks.three"))
    pg.locator('[data-card="three"] .screen-card-tools').get_by_role("button", name=menu_name).click()
    pg.get_by_role("menuitem", name=W("screen.hide")).click()
    pg.wait_for_timeout(500)
    expect(pg.locator('[data-card="three"]')).to_have_count(0)
    assert "three" in pg.evaluate("window.XOLook.state.prefs.hidden")
    pg.get_by_role("button", name=W("screen.hidden")).click()
    expect(pg.get_by_role("menuitem", name=W("screen.show", name=W("appearance.blocks.three")))).to_be_visible()
    pg.get_by_role("menuitem", name=W("screen.show", name=W("appearance.blocks.three"))).click()
    pg.wait_for_timeout(500)
    expect(pg.locator('[data-card="three"]')).to_have_count(1)
    assert "three" not in pg.evaluate("window.XOLook.state.prefs.hidden")

    # Reset layout restores the defaults.
    pg.get_by_role("button", name=W("screen.reset")).click()
    pg.wait_for_timeout(900)
    assert saved(pg, "today") is None, saved(pg, "today")
    assert box(pg, "day")["x"] < box(pg, "three")["x"] - 20, (box(pg, "day"), box(pg, "three"))
    assert_default_order(pg, today_order)
    arrange_off(pg)
    expect(pg.locator(".screen-card-tools")).to_have_count(0)

    # Fit: three tasks in Today's three make the card grow, and the card below moves down rather than overlapping.
    pg.wait_for_timeout(500)
    h0 = box(pg, "three")["height"]
    for n in (1, 2, 3):
        pg.evaluate(SAVE, ["task", f"grd-t{n}", {"title": f"Grid task {n}", "status": "todo", "today": today}])
    pg.wait_for_timeout(1500)
    grown = box(pg, "three")
    assert grown["height"] > h0 + 20, (h0, grown["height"])
    assert not overlap(grown, box(pg, "coming")), (grown, box(pg, "coming"))
    assert not overlap(grown, box(pg, "launch")), (grown, box(pg, "launch"))

    # A phone gets the stack, with no Arrange button, in prefs.blocks order.
    clear_grid(pg)
    pg.set_viewport_size({"width": 390, "height": 800})
    pg.goto(BASE + "/r/#/today")
    pg.reload()
    pg.wait_for_selector(".today-screen .screen-stack", timeout=20000)
    expect(pg.locator(".screen-grid")).to_have_count(0)
    expect(pg.get_by_role("button", name=W("screen.arrange"))).to_have_count(0)
    cards = pg.evaluate("[...document.querySelectorAll('.screen-stack > [data-card]')].map((e) => e.dataset.card)")
    order = pg.evaluate("window.XOLook.state.prefs.blocks")
    want = [k for k in order if k in cards]
    assert cards == want, (cards, want)

    pg.set_viewport_size({"width": 1920, "height": 1080})
    diary_grid(pg)
    tasks_grid(pg)
    duties_grid(pg)
    bills_grid(pg)
    checkin_grid(pg)
    routine_grid(pg)
    still_grid(pg)

    clear_grid(pg)
    b.close()

print("console errors:", errors or "none")
print("off-site requests:", offsite or "none")
assert not errors, errors
assert not offsite, offsite
print("GRID OK")
