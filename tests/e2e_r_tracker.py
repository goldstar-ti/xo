"""Browser test for the Tracker in XOR (/r/#/tracker).

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r_tracker.py [base_url]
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
  const mine = (i) => (i.kind === 'project' && String((i.data || {}).key || '').startsWith('RE'))
    || (i.kind === 'pm_item' && String((i.data || {}).title || '').startsWith('R8 '));
  await s.removeMany(s.all().filter(mine).map((i) => i.id));
  localStorage.removeItem('xo-tracker');
  localStorage.removeItem('xo-r-undo');
}"""
MAKE = """async ([n]) => {
  const M = await import('/js/tracker/model.js');
  const id = await M.createProject({ name: 'R8 project', key: 'REE' });
  for (let i = 0; i < n; i++) await M.createItem(id, { title: `R8 item ${i}` });
  return id;
}"""
BOTH = (
    "async ([a, b, s]) => { const M = await import('/js/tracker/model.js'); "
    "return M.byRef(a).status === s && M.byRef(b).status === s; }"
)
STATUS = "async (r) => (await import('/js/tracker/model.js')).byRef(r)?.status"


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

    # R8f: the screen, a long list with no cap, the board, details and bulk undo.
    pid = pg.evaluate(MAKE, [350])
    pg.goto(BASE + "/r/#/tracker")
    pg.locator("nav.tr-side [role=treeitem]", has_text="R8 project").click()
    search = pg.locator('[data-focus="search"]')
    search.fill("R8 item 349")
    expect(pg.locator("tr[data-id]")).to_have_count(1)
    search.fill("")
    expect(pg.locator("tr[data-id]").first).to_be_attached()
    assert pg.locator("tr[data-id]").count() < 120
    pg.locator(".tr-scroll").evaluate("(el) => { el.scrollTop = el.scrollHeight; }")
    expect(
        pg.locator("tr[data-id]", has_text="R8 item 0").or_(pg.locator("tr[data-id]", has_text="R8 item 349")).first
    ).to_be_attached()

    # An item by its reference: the title, then a checklist line.
    pg.goto(BASE + "/r/#/tracker/REE-1")
    expect(pg.locator('[data-focus="title"]')).to_have_value("R8 item 0")
    pg.locator('[data-focus="check"]').fill("R8 step")
    pg.keyboard.press("Enter")
    pg.get_by_role("checkbox", name="R8 step").click()
    until(pg, "async () => (await import('/js/tracker/model.js')).byRef('REE-1').checklist[0]?.done === true")

    # Bulk change with Undo.
    closed = pg.evaluate(
        "async (pid) => (await import('/js/tracker/model.js')).lists(pid).status.find((s) => s.closed).v", pid
    )
    first = pg.evaluate(STATUS, "REE-1")
    pg.goto(BASE + "/r/#/tracker")
    pg.locator("th button", has_text=W("tracker.fields.ref")).click()
    for ref in ("REE-1", "REE-2"):
        pg.locator("tr[data-id]", has=pg.get_by_role("link", name=ref, exact=True)).get_by_role("checkbox").click()
    pg.locator('[data-fk="tr-bulk-status"]').select_option(closed)
    until(pg, BOTH, ["REE-1", "REE-2", closed])
    pg.locator(".xo-toast .xo-toast-action").click()
    until(pg, BOTH, ["REE-1", "REE-2", first])

    # Board.
    pg.get_by_role("tab", name=W("tracker.tabs.board")).click()
    expect(pg.locator(".tr-main [data-id]").first).to_be_visible()

    # Phone: the details take the place of the list.
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.goto(BASE + "/r/#/tracker/REE-2")
    pg.reload()
    expect(pg.locator('[data-focus="title"]')).to_be_visible()
    expect(pg.locator(".tr-main [data-id]").first).to_be_hidden()
    pg.set_viewport_size({"width": 1280, "height": 900})

    # R8g: reports, a new project, keys and delete with undo.
    pg.evaluate(CLEAN)
    pid = pg.evaluate(MAKE, [3])
    pg.goto(BASE + "/r/#/tracker")
    pg.locator("nav.tr-side [role=treeitem]", has_text="R8 project").click()
    pg.get_by_role("tab", name=W("tracker.tabs.history")).click()
    expect(pg.locator("[data-vlist] li").first).to_be_visible()

    # Needs test: Pass moves the item to a closed status.
    pg.evaluate(
        "async () => { const M = await import('/js/tracker/model.js'); "
        "await M.updateItem(M.byRef('REE-2').id, { status: 'needs test' }); }"
    )
    pg.get_by_role("tab", name=W("tracker.tabs.needs-test")).click()
    pg.locator('[data-fk="tr-pass"]').click()
    until(pg, "async () => (await import('/js/tracker/model.js')).byRef('REE-2').status !== 'needs test'")
    for tab in ("handover", "pivot", "activity"):
        pg.get_by_role("tab", name=W(f"tracker.tabs.{tab}")).click()
        expect(pg.locator(".tr-main .note")).to_be_visible()

    # Project settings: rename the project.
    pg.locator('[data-fk="tr-project-settings"]').click()
    dlg = pg.get_by_role("dialog")
    dlg.locator("#tr-p-name").fill("R8 renamed")
    dlg.locator('[data-fk="tr-p-save"]').click()
    until(pg, "async (n) => (await import('/js/tracker/model.js')).project(n).name === 'R8 renamed'", pid)

    # New project.
    pg.locator('[data-fk="tr-new-project"]').click()
    dlg = pg.get_by_role("dialog")
    dlg.locator("#tr-np-name").fill("R8 second")
    dlg.locator("#tr-np-key").fill("REF")
    dlg.get_by_role("button", name=W("tracker.project.create")).click()
    until(pg, "async () => (await import('/js/tracker/model.js')).projects().some((p) => p.key === 'REF')")

    # Keys: j twice opens an item, Escape goes back.
    pg.get_by_role("tab", name=W("tracker.tabs.list")).click()
    pg.locator("nav.tr-side [role=treeitem]", has_text="R8 renamed").click()
    pg.locator(".tr h1").click()
    pg.keyboard.press("j")
    pg.keyboard.press("j")
    pg.keyboard.press("Enter")
    until(pg, "() => /^#\\/tracker\\/RE[EF]-\\d+$/.test(location.hash)")
    pg.keyboard.press("Escape")
    until(pg, "() => location.hash === '#/tracker'")

    # Delete with undo.
    pg.goto(BASE + "/r/#/tracker/REE-3")
    delete = pg.locator('[data-fk="tr-delete"]')
    delete.click()
    delete.click()
    until(pg, "async () => !(await import('/js/tracker/model.js')).byRef('REE-3')")
    pg.locator(".xo-toast .xo-toast-action").click()
    until(pg, "async () => !!(await import('/js/tracker/model.js')).byRef('REE-3')")

    pg.evaluate(CLEAN)
    b.close()

assert not errors, errors
assert not offsite, offsite
print("R8 tracker OK")
