"""Browser test for Delete entries (Settings, My data). Runs on an emptied database and creates its own account.

Fails on any console error. XO_KIT (xo, daisy or wa; default xo) picks the component kit.

python tests/e2e_data.py [base_url]
"""

import json
import os
import re
import sys
import tempfile
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8010"
W = wording(BASE)
ORIGIN = urlparse(BASE).netloc
KIT = os.environ.get("XO_KIT", "xo")
PASS = "orbit-walnut-ferry-linen-42"
errors = []
offsite = []

SEED_JS = """
async () => {
  const put = (id, body) => fetch(`/api/items/${id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-XO': '1' }, body: JSON.stringify(body),
  });
  await put('e2e-t1', { kind: 'task', payload: { title: 'Keep this task' } });
  await put('e2e-t2', { kind: 'task', payload: { title: 'Scratch task one' } });
  await put('e2e-t3', { kind: 'task', payload: { title: 'Scratch task two' } });
  await put('tick:e2e:2025-01-01', { kind: 'tick', day: '2025-01-01', payload: null });
}
"""


def set_control(el, value):
    """Set one control, whichever kit built it (Web Awesome controls are custom elements)."""
    tag = el.evaluate("e => e.tagName")
    if tag == "WA-CHECKBOX":
        el.evaluate("(e, v) => { e.checked = v; e.dispatchEvent(new Event('change', { bubbles: true })); }", value)
    elif tag == "WA-SELECT":
        el.evaluate("(e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }", value)
    elif tag == "WA-INPUT":
        el.locator("input").fill(value)
    elif isinstance(value, bool):
        el.set_checked(value)
    elif tag == "SELECT":
        el.select_option(value)
    else:
        el.fill(value)


def settings_node(pg, key):
    """Show one Settings node: the section list on a narrow screen, the tree beside the sections on a wide one."""
    pg.wait_for_selector(".settings-layout", timeout=20000)
    sel = pg.locator("#s-settings-node")
    if sel.count():
        set_control(sel, key)
    else:
        pg.locator(f'li[role=treeitem][data-key="{key}"] > .tree-row').click()


def ids(pg):
    return pg.locator(".cleanup-table tbody tr[data-id]").evaluate_all("rs => rs.map(r => r.dataset.id)")


with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get("XO_CHROME", "/usr/bin/google-chrome") or None, args=["--no-sandbox"]
    )
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, locale="en-AU", reduced_motion="reduce")
    # This test uses Settings and check-ins as full screens, so the right pane is off (see e2e_pane.py).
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
    pg.wait_for_selector("#a-name", timeout=20000)
    set_control(pg.locator("#a-name"), "tester")
    set_control(pg.locator("#a-pass"), PASS)
    set_control(pg.locator("#a-again"), PASS)
    pg.get_by_role("button", name=W("common.create_and_open")).click()
    expect(pg.locator(".dayline")).to_be_visible(timeout=20000)
    pg.evaluate("k => window.XOLook.change((s, look) => { look.kit = k; })", KIT)
    pg.evaluate(SEED_JS)

    # The list shows every entry, old ticks included, and filters by kind and search.
    pg.goto(f"{BASE}/#/settings")
    settings_node(pg, "data")
    _b = pg.get_by_role("button", name=W("settings.data.actions"))
    _b.scroll_into_view_if_needed()
    pg.wait_for_timeout(600)  # let any smooth scroll finish: a scroll closes a menu
    _b.click()
    pg.get_by_role("menuitem", name=W("settings.data.review")).evaluate("el => el.click()")
    dlg = pg.locator("dialog[open]")
    expect(dlg.get_by_role("heading", name=W("settings.cleanup.heading"))).to_be_visible()
    expect(dlg.locator("tr[data-id='tick:e2e:2025-01-01']")).to_have_count(1)
    set_control(dlg.locator("#cleanup-kind"), "task")
    expect(dlg.locator(".cleanup-table tbody tr[data-id]")).to_have_count(3)
    set_control(dlg.locator("#cleanup-search"), "scratch")
    expect(dlg.locator(".cleanup-table tbody tr[data-id]")).to_have_count(2)
    assert set(ids(pg)) == {"e2e-t2", "e2e-t3"}, ids(pg)

    # Select all shown, then two taps delete them.
    delete = dlg.locator("#cleanup-delete")
    assert delete.evaluate("e => e.disabled") is True  # A property, so it works on a Web Awesome button too.
    set_control(dlg.locator("#cleanup-all"), True)
    expect(delete).to_have_text(W("settings.cleanup.delete", n=2))
    delete.click()
    expect(delete).to_have_text(W("settings.cleanup.delete_confirm", n=2))
    delete.click()
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W("settings.cleanup.deleted_many", n=2))
    expect(dlg.locator(".cleanup-table tbody tr[data-id]")).to_have_count(0)

    # The kept task is still there, on the server and on the Tasks screen.
    left = pg.evaluate("async () => (await (await fetch('/api/items?kinds=task')).json()).map(i => i.id)")
    assert left == ["e2e-t1"], left
    pg.keyboard.press("Escape")
    pg.goto(f"{BASE}/#/tasks")
    pg.reload()  # The seed went straight to the server, so load the store again.
    expect(pg.get_by_text("Keep this task").first).to_be_visible()
    expect(pg.get_by_text("Scratch task one")).to_have_count(0)

    # Download everything gives two files; the JSON flags a deleted item.
    pg.evaluate(
        """async () => {
          const h = { 'Content-Type': 'application/json', 'X-XO': '1' };
          const body = JSON.stringify({ kind: 'task', payload: { title: 'Gone task' } });
          await fetch('/api/items/e2e-gone', { method: 'PUT', headers: h, body });
          await fetch('/api/items/e2e-gone', { method: 'DELETE', headers: h });
        }"""
    )
    pg.goto(f"{BASE}/#/settings")
    pg.reload()
    settings_node(pg, "data")
    got = []
    pg.on("download", lambda d: got.append(d))

    def data_menu(label):
        btn = pg.get_by_role("button", name=W("settings.data.actions"))
        btn.scroll_into_view_if_needed()
        pg.wait_for_timeout(600)
        btn.click()
        return pg.get_by_role("menuitem", name=label)

    data_menu(W("settings.data.download")).evaluate("el => el.click()")
    for _ in range(50):
        if len(got) >= 2:
            break
        pg.wait_for_timeout(200)
    names = sorted(d.suggested_filename for d in got)
    assert len(names) == 2 and names[0].endswith(".html") and names[1].endswith(".json"), names
    jpath = tempfile.mktemp(suffix=".json")
    next(d for d in got if d.suggested_filename.endswith(".json")).save_as(jpath)
    html = open(next(d for d in got if d.suggested_filename.endswith(".html")).path()).read()
    assert "Keep this task" in html and "http://" not in html.replace("http://www.w3.org", ""), html[:200]
    exported = json.load(open(jpath))
    assert exported["app"] == "xo", exported.keys()
    flagged = [i for i in exported["items"] if i["id"] == "e2e-gone"]
    assert flagged and flagged[0]["deleted"] is True, flagged

    # Import the file with Merge: the dialog shows, Merge reports.
    with pg.expect_file_chooser() as fc:
        data_menu(W("settings.data.import")).evaluate("el => el.click()")
    fc.value.set_files(jpath)
    dlg = pg.locator("dialog[open]")
    expect(dlg.get_by_role("heading", name=W("settings.data.import_heading"))).to_be_visible()
    replace = dlg.locator("#import-replace")
    assert replace.evaluate("e => e.disabled") is True
    set_control(dlg.locator("#import-type"), "REPLAC")
    assert replace.evaluate("e => e.disabled") is True
    set_control(dlg.locator("#import-type"), "REPLACE")
    assert replace.evaluate("e => e.disabled") is False
    done = re.escape(W("settings.data.import_done", added="@@", replaced="@@", removed="@@")).replace("@@", r"\d+")
    dlg.locator("#import-merge").click()
    expect(pg.locator("#toasts .xo-toast").filter(has_text=re.compile(done))).to_have_count(1, timeout=20000)
    # A file that is not an XO export is refused.
    bad = tempfile.mktemp(suffix=".json")
    open(bad, "w").write('{"hello": 1}')
    with pg.expect_file_chooser() as fc:
        data_menu(W("settings.data.import")).evaluate("el => el.click()")
    fc.value.set_files(bad)
    bad_toast = pg.locator("#toasts .xo-toast").filter(has_text=W("settings.data.import_bad"))
    expect(bad_toast).to_have_count(1, timeout=10000)

    b.close()

assert not errors, errors
assert not offsite, offsite
print("e2e_data: ok", KIT)
