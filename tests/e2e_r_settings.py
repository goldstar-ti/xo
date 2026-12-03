"""Browser test for Settings in XOR (/r/#/settings).

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r_settings.py [base_url]
"""

import os
import re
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
  await s.removeMany(s.all().filter((i) => i.id.startsWith('r8-') || i.id.startsWith('note:r8-')).map((i) => i.id));
  localStorage.removeItem('xo-settings-node');
}"""
SAVE = "async ([kind, id, data]) => (await import('/js/store.js')).save(kind, id, data, { day: data.day || null })"
GET = "async (id) => (await import('/js/store.js')).get(id)?.data || null"


def until(pg, js, arg=None, tries=60):
    """Poll a page function until it returns something true."""
    for _ in range(tries):
        if pg.evaluate(js, arg):
            return
        pg.wait_for_timeout(250)
    raise AssertionError(f"timed out waiting for: {js[:100]}")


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
    settings0 = pg.evaluate(GET, "settings")
    pg.evaluate(CLEAN)

    # R8d: the Settings frame, times, lists and dictation.
    pg.goto(BASE + "/r/#/settings")
    settings_node(pg, "times")
    pg.locator("#s-morningAt").fill("06:45")
    pg.locator("#s-morningAt").blur()
    until(pg, "async () => (await import('/js/store.js')).settings().morningAt === '06:45'")
    expect(pg.locator(".page-head [role=status]")).not_to_have_text(W("settings.status_idle"))

    # Notifications: the markup and the status only. The test never subscribes.
    settings_node(pg, "notifications")
    expect(pg.locator(".push-status")).to_be_visible()
    expect(pg.locator("#s-details")).to_be_attached()

    # Narrow: a list of sections in place of the tree.
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.reload()
    expect(pg.locator("#s-settings-node")).to_be_visible()
    pg.locator("#s-settings-node").select_option("voice")
    expect(pg.locator("#s-voice")).to_be_attached()
    pg.set_viewport_size({"width": 1280, "height": 900})

    # Lists: the editor for the first list.
    pg.goto(BASE + "/r/#/settings")
    settings_node(pg, "lookups")
    pg.locator("#s-lookup").select_option(index=0)
    expect(pg.locator("table.lookup-table")).to_be_visible()

    # R8e: keys, fields, the cleanup list with no cap, and the icon picker.
    pg.goto(BASE + "/r/#/settings")
    settings_node(pg, "keys")
    pg.locator("#s-key-scope").select_option("global")  # wording-ok
    row = pg.locator("table.keys-table tr", has=pg.locator('.kb-change[data-action="global.theme"]'))
    row.locator(".kb-change").click()
    pg.keyboard.press("Shift+t")
    until(pg, "async () => ((await import('/js/store.js')).settings().keys || {})['global.theme'] === 'Shift+t'")
    row.locator(".kb-reset").click()
    until(pg, "async () => !((await import('/js/store.js')).settings().keys || {})['global.theme']")

    settings_node(pg, "fields")
    expect(pg.locator("table.fields-table")).to_be_visible()

    pg.evaluate(
        """async () => {
          const s = await import('/js/store.js');
          for (let i = 0; i < 400; i++) {
            await s.save('note', `note:r8-c${i}`, { title: `R8 c${i}`, body: '' }, { silent: true });
          }
        }"""
    )
    settings_node(pg, "data")
    pg.get_by_role("button", name=W("settings.data.actions")).click()
    pg.get_by_role("menuitem", name=W("settings.data.review")).click()
    pg.locator("#cleanup-search").fill("R8 c")
    expect(pg.get_by_text(W("settings.r.cleanup_count", n=400))).to_be_visible()
    assert pg.locator(".cleanup-table tbody tr[data-id]").count() < 120
    pg.locator(".cleanup-scroll").evaluate("(el) => { el.scrollTop = el.scrollHeight; }")
    expect(pg.locator('.cleanup-table tr[data-id^="note:r8-c"]').last).to_be_attached()
    pg.locator("#cleanup-all").check()
    expect(pg.locator("#cleanup-delete")).to_contain_text("400")
    pg.keyboard.press("Escape")

    settings_node(pg, "lookups")
    pg.locator("table.lookup-table .lk-icon").first.click()
    count_tail = W("icons.r.count", n=1).split(" ", 1)[1]
    expect(pg.get_by_text(re.compile(r"^[\d,]+ " + re.escape(count_tail) + "$"))).to_be_visible()
    pg.keyboard.press("Escape")

    pg.evaluate(SAVE, ["settings", "settings", settings0 or {}])
    pg.evaluate(CLEAN)
    b.close()

assert not errors, errors
assert not offsite, offsite
print("R8 settings OK")
