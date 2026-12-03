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
    pg.get_by_role("treeitem", name=W("canvas.widgets.bills")).click()
    until(pg, HAS, ["items", "bills"])
    pg.keyboard.press("Escape")

    # Phone: a plain list, no grid.
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.reload()
    expect(pg.locator('[data-widget="tasks"]').first).to_be_visible()
    assert pg.locator(".grid-stack").count() == 0
    pg.set_viewport_size({"width": 1280, "height": 900})

    pg.evaluate(CLEAN)
    b.close()

assert not errors, errors
assert not offsite, offsite
print("R8 canvas OK")
