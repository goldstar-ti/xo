"""Browser test for the XOR shell, Inbox, messages, keys, palette, pane and dock (/r).

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r_shell.py [base_url]
"""

import json  # noqa: F401
import os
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


HAS = "async ([k, key, v]) => !!(await import('/js/store.js')).byKind(k).find((x) => x.data[key] === v)"
GONE = "async ([k, key, v]) => !(await import('/js/store.js')).byKind(k).find((x) => x.data[key] === v)"
SOMEDAY = (
    "async ([k, key, v]) => !!(await import('/js/store.js')).byKind(k).find((x) => x.data[key] === v && x.data.someday)"
)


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

    # R8b: shell, opening screen, side bar and global keys.
    pg.goto(BASE + "/r/")
    until(pg, "() => location.hash === '#/today'")
    pg.goto(BASE + "/r/#/nowhere")
    until(pg, "() => location.hash === '#/today'")
    pg.wait_for_selector(".today-screen", timeout=20000)

    pg.locator(".side .side-toggle").click()
    until(pg, "() => XOLook.prefs.side === 'icons'")
    pg.locator(".side .side-toggle").click()
    until(pg, "() => XOLook.prefs.side === 'open'")

    w0 = pg.evaluate("XOLook.prefs.sideW")
    pg.locator(".side-grip").focus()
    pg.keyboard.press("ArrowRight")
    until(pg, f"() => XOLook.prefs.sideW === Math.min(420, {w0} + 16)")
    pg.evaluate(f"XOLook.change((s) => {{ s.prefs.sideW = {w0}; }}, {{ quiet: true }})")

    pg.locator(".side nav a[data-nav='bills']").click(button="right")
    pg.get_by_role("menuitem", name=W("common.menu.hide")).click()
    expect(pg.locator(".side nav a[data-nav='bills']")).to_have_count(0)
    pg.evaluate("XOLook.change((s) => { s.prefs.nav.hidden = s.prefs.nav.hidden.filter((k) => k !== 'bills'); })")
    expect(pg.locator(".side nav a[data-nav='bills']")).to_have_count(1)

    pg.locator("body").click()
    mode0 = pg.evaluate("document.documentElement.dataset.scheme")
    pg.keyboard.press("t")
    until(pg, f"() => document.documentElement.dataset.scheme !== '{mode0}'")
    pg.keyboard.press("t")
    until(pg, f"() => document.documentElement.dataset.scheme === '{mode0}'")

    pg.locator(".look-btn:visible").click()
    expect(pg.locator("dialog.xo-pop a[href='#/appearance']")).to_be_visible()
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog.xo-pop")).to_have_count(0)

    expect(pg.locator(".top .brand-text")).to_have_text(pg.evaluate("XOLook.prefs.title"))

    # R8c: capture, the Inbox, filing with undo after a reload, messages and More.
    pg.goto(BASE + "/r/#/today")
    pg.wait_for_selector(".today-screen", timeout=20000)
    pg.locator(".capture-btn:visible").click()
    pg.locator("[data-capture-box]").fill("R8 captured")
    pg.locator("[data-capture-box]").press("Enter")
    until(pg, HAS, ["inbox", "text", "R8 captured"])
    expect(pg.locator(".side nav a[data-nav='inbox'] [data-inbox-count]")).to_be_visible()

    pg.goto(BASE + "/r/#/inbox?share=R8%20shared")
    until(pg, "() => location.hash === '#/inbox'")
    expect(pg.locator("li[data-inbox-id]", has_text="R8 shared")).to_be_visible()

    def file_as(text, to):
        pg.locator("li[data-inbox-id]", has_text=text).locator('[data-act="process"]').click()
        pg.locator(f'button[data-to="{to}"]').click()

    file_as("R8 shared", "someday")
    until(pg, SOMEDAY, ["task", "title", "R8 shared"])
    until(pg, GONE, ["inbox", "text", "R8 shared"])

    pg.reload()
    pg.goto(BASE + "/r/#/inbox")
    pg.wait_for_selector("li[data-inbox-id]")
    assert '"inbox"' in (pg.evaluate("localStorage.getItem('xo-r-undo')") or "")
    file_as("R8 captured", "bin")
    until(pg, GONE, ["inbox", "text", "R8 captured"])
    pg.locator(".xo-toast .xo-toast-action").click()
    until(pg, HAS, ["inbox", "text", "R8 captured"])

    pg.evaluate(
        "localStorage.setItem('xo-r-undo', JSON.stringify({ v: 1, scopes: { inbox: { undo: [{ label: 'old', "
        "at: '2000-01-01T00:00:00.000Z', changes: [{ id: 'x', kind: 'inbox', day: null, before: null, "
        "after: { text: 'x' } }] }], redo: [] } } }))"
    )
    pg.reload()
    pg.goto(BASE + "/r/#/inbox")
    pg.wait_for_selector("li[data-inbox-id]")
    file_as("R8 captured", "bin")
    until(pg, GONE, ["inbox", "text", "R8 captured"])
    assert "2000-01-01" not in (pg.evaluate("localStorage.getItem('xo-r-undo')") or "")

    pg.locator(".notices-btn:visible").click()
    expect(pg.locator(".notice-pop .notice-row").first).to_be_visible()
    pg.keyboard.press("Escape")
    expect(pg.locator(".notices-btn:visible")).not_to_have_attribute("data-unread", "")

    pg.set_viewport_size({"width": 390, "height": 844})
    pg.goto(BASE + "/r/#/more")
    expect(pg.locator(".more-group[data-group='every_day'] .more-card").first).to_be_visible()
    expect(pg.locator(".more-card[data-module='capture']")).to_be_visible()
    pg.set_viewport_size({"width": 1280, "height": 900})
    pg.evaluate(CLEAN)

    # R8l: palette, capture from the palette, the shortcut list and task keys.
    pg.goto(BASE + "/r/#/today")
    pg.wait_for_selector(".today-screen", timeout=20000)
    pg.locator("body").click()
    pg.keyboard.press("Control+k")
    expect(pg.locator("#pal-list")).to_be_visible()
    pg.keyboard.type("R8 palette thought")
    head = pg.locator("#pal-list li.pal-group", has_text=W("palette.groups.capture"))
    head.locator("xpath=following-sibling::li[@role='option'][1]").click()
    until(pg, FIND, ["inbox", "text", "R8 palette thought"])

    pg.locator("body").click()
    pg.keyboard.press("Control+k")
    expect(pg.locator("#pal-list")).to_be_visible()
    pg.keyboard.type(pg.evaluate("import('/js/names.js').then((n) => n.screenName('bills'))"))
    pg.keyboard.press("Enter")
    until(pg, "() => location.hash === '#/bills'")

    pg.locator("body").click()
    pg.keyboard.press("?")
    expect(pg.get_by_role("dialog")).to_contain_text(W("palette.shortcuts_heading"))
    pg.keyboard.press("Escape")
    expect(pg.get_by_role("dialog")).to_have_count(0)

    pg.goto(BASE + "/r/#/more")
    pg.locator(".page-head .actions button").first.click()
    expect(pg.locator("#pal-list")).to_be_visible()
    pg.keyboard.press("Escape")
    expect(pg.locator("#pal-list")).to_have_count(0)

    pg.evaluate(SAVE, ["task", "r8-key-1", {"title": "R8 key 1", "status": "todo"}])
    pg.evaluate(SAVE, ["task", "r8-key-2", {"title": "R8 key 2", "status": "todo"}])
    pg.goto(BASE + "/r/#/tasks")
    pg.wait_for_selector("[data-task-id]")
    pg.locator(".page-head h1").click()
    pg.keyboard.press("j")
    until(pg, "() => !!document.activeElement?.closest('[data-task-id]')")
    pg.keyboard.press("n")
    until(pg, "() => location.hash.startsWith('#/tasks/new')")
    pg.keyboard.press("Escape")
    pg.evaluate(CLEAN)

    pg.evaluate(SAVE, ["settings", "settings", settings0 or {}])
    pg.evaluate(CLEAN)

    # R8b: sign out and sign in again in XOR.
    pg.goto(BASE + "/r/#/today")
    pg.wait_for_selector(".today-screen", timeout=20000)
    pg.evaluate("window.dispatchEvent(new Event('xo:sign-out'))")
    expect(pg.locator("#a-name")).to_be_visible(timeout=20000)
    assert pg.evaluate("localStorage.getItem('xo-r-undo')") is None
    pg.fill("#a-name", "tester")
    pg.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    pg.get_by_role("button", name=W("common.sign_in")).click()
    pg.wait_for_selector(".today-screen", timeout=20000)

    b.close()

assert not errors, errors
assert not offsite, offsite
print("R8 shell OK")
