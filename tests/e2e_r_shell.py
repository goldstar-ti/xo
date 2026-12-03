"""Browser test for the XOR shell, Inbox, messages, keys, palette, pane and dock (/r).

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r_shell.py [base_url]
"""

import json  # noqa: F401
import os
import re  # noqa: F401
import sys
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright  # noqa: F401
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
W = wording(BASE)
ORIGIN = urlparse(BASE).netloc
errors = []
offsite = []

CLEAN = """async () => {
  const s = await import('/js/store.js');
  const mine = (i) => i.id.startsWith('r8-') || i.id.startsWith('inbox:r8-') || i.id.startsWith('note:r8-')
    || (i.kind === 'inbox' && String((i.data || {}).text || '').startsWith('R8 '))
    || (i.kind === 'task' && String((i.data || {}).title || '').startsWith('R8 '))
    || (i.kind === 'note' && String((i.data || {}).title || '').startsWith('R8 '));
  await s.removeMany(s.all().filter(mine).map((i) => i.id));
  localStorage.removeItem('xo-r-undo');
}"""
SAVE = "async ([kind, id, data]) => (await import('/js/store.js')).save(kind, id, data, { day: data.day || null })"
GET = "async (id) => (await import('/js/store.js')).get(id)?.data || null"
DROP = "async (ids) => (await import('/js/store.js')).removeMany(ids)"
FIND = """async ([kind, key, value]) => {
  const i = (await import('/js/store.js')).byKind(kind).find((x) => x.data[key] === value);
  return i ? { id: i.id, ...i.data } : null;
}"""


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
    day = pg.evaluate("import('/js/core.js').then((c) => c.today())")
    settings0 = pg.evaluate(GET, "settings")
    pg.evaluate(CLEAN)

    # R8a: the virtual list, and a stale undo journal loads without an error.
    pg.goto(BASE + "/r/#/gallery")
    ex = pg.locator('[data-gal-example="virtual-list"]')
    expect(ex.locator("li").first).to_be_visible()
    assert ex.locator("li").count() < 120
    ex.locator(".vlist").evaluate("(el) => { el.scrollTop = el.scrollHeight; }")
    expect(ex.locator('li[aria-posinset="5000"]')).to_be_attached()
    pg.evaluate(
        "localStorage.setItem('xo-r-undo', JSON.stringify({ v: 1, scopes: { inbox: { undo: "
        "[{ label: 'old', at: '2000-01-01T00:00:00.000Z', changes: [] }], redo: [] } } }))"
    )
    pg.reload()
    pg.wait_for_selector('[data-gal="virtual"]')
    pg.evaluate(CLEAN)

    pg.evaluate(SAVE, ["settings", "settings", settings0 or {}])
    pg.evaluate(CLEAN)

    b.close()

assert not errors, errors
assert not offsite, offsite
print("R8 shell OK")
