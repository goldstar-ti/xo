"""Browser test for XOR, the React app at /r.

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r.py [base_url]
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


def settings_node(pg, key):
    """Show one Settings node: the section list on a narrow screen, the tree beside the sections on a wide one."""
    pg.wait_for_selector(".settings-layout", timeout=20000)
    sel = pg.locator("#s-settings-node")
    if sel.count():
        sel.select_option(key)
    else:
        pg.locator(f'li[role=treeitem][data-key="{key}"] > .tree-row').click()


with sync_playwright() as p:
    chrome = os.environ.get("XO_CHROME", "/usr/bin/google-chrome")
    b = p.chromium.launch(executable_path=chrome or None, args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, timezone_id="Australia/Perth", locale="en-AU")
    ctx.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    pg = ctx.new_page()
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

    pg.goto(BASE + "/r")
    pg.wait_for_selector("#app .side nav a[data-nav='today']", timeout=20000)
    assert pg.url.startswith(BASE + "/r/")
    assert pg.evaluate("document.documentElement.dataset.app") == "r"
    loaded = pg.evaluate("performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname)")
    old_ui = [
        path for path in loaded if path in ("/js/ui.js", "/js/util.js", "/js/app.js") or path.startswith("/js/views/")
    ]
    assert not old_ui, f"/r loaded the current app's screens: {old_ui}"
    assert "/js/store.js" in loaded and "/js/boot.js" in loaded
    expect(pg.locator(".side nav a[data-nav='today'] .nav-label")).to_have_text(W("app.nav.today"))
    expect(pg.locator("[data-r-back]")).to_have_attribute("href", "/")

    # One store: a save through the shared module shows in React.
    n0 = pg.evaluate("import('/js/store.js').then((s) => s.all().length)")
    expect(pg.locator("[data-r-items]")).to_have_text(W("app.r.items", n=n0))
    pg.evaluate(
        "import('/js/store.js').then((s) => "
        "s.save('note', 'note:r-probe', { title: 'probe', body: '' }, { silent: true }))"
    )
    expect(pg.locator("[data-r-items]")).to_have_text(W("app.r.items", n=n0 + 1))
    pg.evaluate("import('/js/store.js').then((s) => s.remove('note:r-probe'))")

    # One look: a change here shows in the current app; daisy and wa fall back to xo here only.
    pg.evaluate("XOLook.change((s, l) => { l.mode = 'dark'; l.kit = 'wa'; })")
    assert pg.evaluate("[document.documentElement.dataset.scheme, document.documentElement.dataset.kit]") == [
        "dark",
        "xo",
    ]
    pg.goto(BASE + "/#/today")
    pg.wait_for_selector(".dayline")
    assert pg.evaluate("[document.documentElement.dataset.scheme, document.documentElement.dataset.kit]") == [
        "dark",
        "wa",
    ]
    pg.evaluate("XOLook.change((s, l) => { l.mode = 'auto'; l.kit = 'xo'; })")

    # A screen not rebuilt yet points back to the current app.
    pg.goto(BASE + "/r/#/tasks")
    expect(pg.locator("#view h1")).to_have_text(W("app.r.not_built_title", name=W("app.nav.tasks")))
    expect(pg.get_by_role("link", name=W("app.r.open_current", name=W("app.nav.tasks")))).to_have_attribute(
        "href", "/#/tasks"
    )
    assert pg.evaluate("document.body.dataset.view") == "tasks"

    # Phone: the bottom bar.
    pg.set_viewport_size({"width": 390, "height": 844})
    expect(pg.locator("nav.tabs")).to_be_visible()
    expect(pg.locator("aside.side")).to_be_hidden()
    pg.set_viewport_size({"width": 1280, "height": 900})

    # The current app links here.
    pg.goto(BASE + "/#/settings")
    settings_node(pg, "data")
    expect(pg.locator("[data-r-open]")).to_have_attribute("href", "/r/")

    # No session: one panel that sends the reader to sign in.
    anon = b.new_context(viewport={"width": 1280, "height": 900})
    ap = anon.new_page()
    ap.goto(BASE + "/r/")
    expect(ap.get_by_role("link", name=W("app.r.go_sign_in"))).to_have_attribute("href", "/")
    anon.close()

    b.close()

assert not errors, errors
assert not offsite, offsite
print("R OK")
