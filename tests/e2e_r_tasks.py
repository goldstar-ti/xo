"""Browser test for Tasks in XOR (/r/#/tasks).

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r_tasks.py [base_url]
"""

import os
import sys
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
W = wording(BASE)
ORIGIN = urlparse(BASE).netloc
errors = []
offsite = []

CLEAN = """async () => {
  const s = await import('/js/store.js');
  const ids = s.all().filter((i) =>
    (i.kind === 'task' && (i.id.startsWith('r5-') || String(i.data.title || '').startsWith('R5 ')))
    || (i.kind === 'taskview' && String(i.data.name || '').startsWith('R5 '))).map((i) => i.id);
  await s.removeMany(ids);
  localStorage.removeItem('xo-tasks-r');
}"""
SAVE = "async ([id, data]) => (await import('/js/store.js')).save('task', id, data)"
TASK = "async (id) => (await import('/js/store.js')).get(id)?.data || null"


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
    pg.evaluate(CLEAN)

    # R5a: a tick on Today's three in XOR finishes a repeating task and adds the next one.
    rep = {"every": "after", "n": 2}  # wording-ok
    pg.evaluate(
        SAVE,
        ["r5-rep", {"title": "R5 repeat", "status": "todo", "today": day, "due": day, "repeat": rep, "est": 10}],
    )
    row = pg.locator("ul.list.three li").filter(has_text="R5 repeat")
    row.locator("label.xo-tick").click()
    until(
        pg,
        "async () => { const s = await import('/js/store.js'); const d = s.get('r5-rep')?.data;"
        " return !!d && d.status === 'done' && !!d.spawned && !!s.get(d.spawned); }",
    )
    spawned = pg.evaluate(TASK, "r5-rep")["spawned"]
    want = pg.evaluate("import('/js/core.js').then((c) => c.addDays(c.today(), 2))")
    assert pg.evaluate(TASK, spawned)["due"] == want, "the next repeat is two days on"
    pg.evaluate(f"import('/js/store.js').then((s) => s.remove('{spawned}'))")
    pg.evaluate(CLEAN)

    b.close()

assert not errors, errors
assert not offsite, offsite
print("R5 OK")
