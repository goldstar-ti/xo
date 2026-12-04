"""Browser test for the Canvas and its widgets in XOR (/r/#/canvas).

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r_canvas.py [base_url]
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

CLEAN = """async () => {
  const s = await import('/js/store.js');
  const mine = (i) => (i.kind === 'canvas' && String((i.data || {}).title || '').startsWith('R8 '))
    || (i.kind === 'layout' && String((i.data || {}).name || '').startsWith('R8 '));
  await s.removeMany(s.all().filter(mine).map((i) => i.id));
  localStorage.removeItem('xo-r-undo');
  localStorage.removeItem('xo-canvas');
}"""
CANVAS = {
    "title": "R8 board",
    "icon": "",
    "order": 99,
    "items": {"diary": {"x": 0, "y": 0, "w": 10, "h": 13}, "tasks": {"x": 10, "y": 0, "w": 10, "h": 16}},
    "closed": {},
    "rolled": {},
    "opts": {},
}
HAS = "async ([k, id]) => !!((await import('/js/store.js')).get('canvas:r8-a')?.data?.[k] || {})[id]"
GONE = "async ([k, id]) => !((await import('/js/store.js')).get('canvas:r8-a')?.data?.[k] || {})[id]"


def until(pg, js, arg=None, tries=60):
    """Poll a page function until it returns something true."""
    for _ in range(tries):
        if pg.evaluate(js, arg):
            return
        pg.wait_for_timeout(250)
    raise AssertionError(f"timed out waiting for: {js[:100]}")


with sync_playwright() as p:
    chrome = os.environ.get("XO_CHROME", "/usr/bin/google-chrome")
    b = p.chromium.launch(executable_path=chrome or None, args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, timezone_id="Australia/Perth", locale="en-AU")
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
    pg.evaluate(CLEAN)

    # R8h: the board, a screen widget, roll, take off, undo after a reload, the phone list.
    pg.evaluate(
        "async ([c]) => { await (await import('/js/store.js')).save('canvas', 'canvas:r8-a', c); "
        "localStorage.setItem('xo-canvas', 'canvas:r8-a'); }",
        [CANVAS],
    )
    pg.goto(BASE + "/r/#/canvas")
    tasks = pg.locator('.grid-stack-item[data-widget="tasks"]')
    expect(tasks.locator(".xo-w-title")).to_have_text(W("canvas.widgets.tasks"))
    expect(tasks.locator(".xo-w-body .page-head, .xo-w-body [data-part]").first).to_be_attached()

    # Roll up and down.
    tasks.locator(".xo-w-roll").click()
    until(pg, "async () => !!(await import('/js/store.js')).get('canvas:r8-a').data.rolled?.tasks")
    tasks.locator(".xo-w-roll").click()
    until(pg, "async () => !(await import('/js/store.js')).get('canvas:r8-a').data.rolled?.tasks")

    # Take a widget off, reload, and undo and redo from the journal.
    pg.locator('.grid-stack-item[data-widget="diary"] .xo-w-close').click()
    until(pg, GONE, ["items", "diary"])
    pg.reload()
    pg.wait_for_selector(".xo-canvas-bar")
    tools = pg.locator(".xo-canvas-tools")
    tools.get_by_role("button", name=W("canvas.undo")).click()
    until(pg, HAS, ["items", "diary"])
    tools.get_by_role("button", name=W("canvas.redo")).click()
    until(pg, GONE, ["items", "diary"])
    tools.get_by_role("button", name=W("canvas.undo")).click()
    until(pg, HAS, ["items", "diary"])
    expect(pg.locator('.grid-stack-item[data-widget="diary"]')).to_be_visible()

    # The current app reads the same canvas.
    cp = ctx.new_page()
    cp.goto(BASE + "/#/canvas")
    expect(cp.locator('.grid-stack-item[data-widget="diary"]')).to_be_visible(timeout=20000)
    cp.close()

    # The Widgets list adds a widget.
    tools.get_by_role("button", name=W("canvas.widgets_btn")).click()
    pg.get_by_role("treeitem", name=W("canvas.widgets.bills"), exact=True).click()
    until(pg, HAS, ["items", "bills"])
    pg.keyboard.press("Escape")

    # Phone: a plain list, no grid.
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.reload()
    expect(pg.locator('[data-widget="tasks"]').first).to_be_visible()
    assert pg.locator(".grid-stack").count() == 0
    pg.set_viewport_size({"width": 1280, "height": 900})

    # R8i: layouts and codes, Focus, options, side tab, keys, Arrange.
    pg.evaluate(
        "async ([c]) => { await (await import('/js/store.js')).save('canvas', 'canvas:r8-a', c); "
        "localStorage.setItem('xo-canvas', 'canvas:r8-a'); localStorage.removeItem('xo-canvas-pane'); }",
        [CANVAS],
    )
    pg.reload()
    pg.wait_for_selector(".xo-canvas-bar")
    tools = pg.locator(".xo-canvas-tools")
    expect(pg.locator('.grid-stack-item[data-widget="tasks"]')).to_be_visible()

    # Layouts: save this canvas, then make a new canvas from the layout.
    tools.locator('[data-bar="layouts"]').click()
    pg.locator('[data-fk="layout-save"]').click()
    form = pg.locator("dialog.xo-pop[data-form]")
    form.locator("#ly-name").fill("R8 layout")
    form.get_by_role("button", name=W("canvas.layout_save")).click()
    until(
        pg,
        "async () => (await import('/js/store.js')).all()"
        ".some((i) => i.kind === 'layout' && i.data.name === 'R8 layout')",
    )
    if not pg.locator(".xo-layouts").count():
        tools.locator('[data-bar="layouts"]').click()
    pg.locator(".xo-layout-row[data-layout]", has_text="R8 layout").locator('[data-fk="layout-new"]').click()
    until(
        pg,
        "async () => (await import('/js/store.js')).all()"
        ".filter((i) => i.kind === 'canvas' && String(i.data.title).startsWith('R8 ')).length === 2",
    )
    ACTIVE = "async () => (await import('/js/store.js')).get(JSON.parse(localStorage.getItem('xo-canvas')))?.data"
    tasks = pg.locator('.grid-stack-item[data-widget="tasks"]')
    expect(tasks).to_be_visible()

    # Options: the More menu always lists them.
    tasks.locator(".xo-w-more").click()
    pg.get_by_role("menuitem", name=W("canvas.m_options")).click()
    opts = pg.locator("dialog.xo-pop[data-form]")
    opts.locator("#wo-title").fill("R8 named")
    opts.get_by_role("button", name=W("canvas.opt_save")).click()
    until(pg, f"async () => ((await ({ACTIVE})())?.opts || {{}}).tasks?.title === 'R8 named'")
    expect(tasks.locator(".xo-w-title")).to_have_text("R8 named")

    # Keys: Ctrl+Z puts the title back.
    pg.evaluate("document.activeElement && document.activeElement.blur()")
    pg.keyboard.press("Control+z")
    until(pg, f"async () => ((await ({ACTIVE})())?.opts || {{}}).tasks?.title === undefined")

    # Focus mode shows one widget alone; Board brings the rest back.
    tools.get_by_role("radio", name=W("canvas.mode_focus")).click()
    until(pg, "() => JSON.parse(localStorage.getItem('xo-canvas-mode')) === 'focus'")
    expect(pg.locator(".xo-canvas.xo-zoom")).to_be_attached()
    expect(tools.locator('[data-bar="leave"]')).to_be_visible()
    tools.get_by_role("radio", name=W("canvas.mode_board")).click()
    until(pg, "() => JSON.parse(localStorage.getItem('xo-canvas-mode')) === 'board'")
    expect(pg.locator(".xo-canvas.xo-zoom")).to_have_count(0)

    # Open in a side tab and back to the canvas.
    pane_tool = tasks.locator('[data-tool="pane"]')
    if pane_tool.is_visible():
        pane_tool.click()
    else:
        tasks.locator(".xo-w-more").click()
        pg.get_by_role("menuitem", name=W("canvas.m_to_pane")).click()
    expect(pg.locator("aside.xo-pane")).to_be_visible()
    expect(pg.locator('.xo-board .grid-stack-item[data-widget="tasks"]')).to_have_count(0)
    until(pg, "() => (JSON.parse(localStorage.getItem('xo-canvas-pane') || '[]')).includes('tasks')")
    pg.locator('[data-fk="pane-back"]').click()
    expect(pg.locator("aside.xo-pane")).to_have_count(0)
    expect(pg.locator('.xo-board .grid-stack-item[data-widget="tasks"]')).to_be_visible()

    # Canvas settings carry the layout code.
    tools.locator('[data-bar="rename"]').click()
    assert pg.locator('[data-fk="layout-code"]').input_value().startswith("XC1-")
    pg.keyboard.press("Escape")

    # Arrange on a phone: hide a widget, then show it again.
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.reload()
    pg.wait_for_selector(".xo-canvas-bar")
    pg.locator('[data-bar="arrange"]').click()
    pg.locator('.xo-board [data-widget="tasks"] [data-arr="hide"]').click()
    until(pg, f"async () => ((await ({ACTIVE})())?.phone?.hidden || []).includes('tasks')")
    pg.locator('.xo-arr-row[data-hidden-widget="tasks"] button').click()
    until(pg, f"async () => !((await ({ACTIVE})())?.phone?.hidden || []).includes('tasks')")
    pg.set_viewport_size({"width": 1280, "height": 900})

    # R8j: every Bridge widget draws.
    bridge = [
        "clock", "datecalc", "week", "month", "countdown", "next", "dayline", "three", "coming", "line",
        "tasks-list", "quick", "diary-list", "routine-list", "obligations-list", "bills-list", "money",
        "checkins-week", "history", "body", "plancard", "nudge", "launcher",
    ]  # fmt: skip
    bridge_canvas = {
        "title": "R8 bridge",
        "icon": "",
        "order": 98,
        "items": {wid: {"x": (i % 4) * 6, "y": (i // 4) * 12, "w": 6, "h": 12} for i, wid in enumerate(bridge)},
        "closed": {},
        "rolled": {},
        "opts": {},
    }
    pg.evaluate(
        "async ([c]) => { await (await import('/js/store.js')).save('canvas', 'canvas:r8-b', c); "
        "localStorage.setItem('xo-canvas', 'canvas:r8-b'); }",
        [bridge_canvas],
    )
    pg.goto(BASE + "/r/#/canvas")
    pg.reload()
    pg.wait_for_selector(".xo-canvas-bar")
    for wid in bridge:
        body = pg.locator(f'.grid-stack-item[data-widget="{wid}"] .xo-w-body > *').first
        expect(body).to_be_attached()
    expect(pg.locator(".xo-w-body .empty", has_text=W("canvas.r.widget_failed"))).to_have_count(0)

    # R8k: every widget in WIDGET_META draws.
    ids = pg.evaluate("import('/js/widget-meta.js').then((m) => m.WIDGET_META.map((w) => w.id))")
    more = [wid for wid in ids if wid not in bridge]
    more_canvas = {
        "title": "R8 more",
        "icon": "",
        "order": 97,
        "items": {wid: {"x": (i % 4) * 6, "y": (i // 4) * 12, "w": 6, "h": 12} for i, wid in enumerate(more)},
        "closed": {},
        "rolled": {},
        "opts": {},
    }
    pg.evaluate(
        "async ([c]) => { await (await import('/js/store.js')).save('canvas', 'canvas:r8-c', c); "
        "localStorage.setItem('xo-canvas', 'canvas:r8-c'); }",
        [more_canvas],
    )
    pg.reload()
    pg.wait_for_selector(".xo-canvas-bar")
    for wid in more:
        body = pg.locator(f'.grid-stack-item[data-widget="{wid}"] .xo-w-body > *').first
        expect(body).to_be_attached()
    expect(pg.locator(".xo-w-body .empty", has_text=W("canvas.r.widget_failed"))).to_have_count(0)
    tools = pg.locator(".xo-canvas-tools")
    tools.get_by_role("button", name=W("canvas.widgets_btn")).click()
    rows = pg.locator('.xo-widgets [role="treeitem"]:not([data-key^="group:"])')
    expect(rows).to_have_count(len(ids))
    # The fold-all button shuts every group.
    pg.locator(".xo-widgets .xo-fold").click()
    expect(pg.locator('.xo-widgets [role="treeitem"][aria-expanded="true"]')).to_have_count(0)
    pg.keyboard.press("Escape")

    pg.evaluate(CLEAN)
    b.close()

assert not errors, errors
assert not offsite, offsite
print("R8 canvas OK")
