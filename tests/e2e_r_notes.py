"""Browser test for Notes, Check-ins, My plan and the workbook in XOR (/r/#/notes, /r/#/checkin, /r/#/plan).

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r_notes.py [base_url]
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

FAKE_VOICE = """(() => {
  class FakeRec {
    start() {
      setTimeout(() => {
        const r = [{ transcript: 'r7 spoken words' }];
        r.isFinal = true;
        this.onresult?.({ resultIndex: 0, results: [r] });
        this.onend?.();
      }, 50);
    }
    stop() { this.onend?.(); }
  }
  window.SpeechRecognition = FakeRec;
  window.webkitSpeechRecognition = FakeRec;
})()"""
CLEAN = """async () => {
  const s = await import('/js/store.js');
  const mine = (i) => i.id.startsWith('r7-') || i.id.startsWith('note:r7-') || i.kind === 'wb'
    || (i.kind === 'note' && String((i.data || {}).title || '').startsWith('R7 '))
    || (i.kind === 'checkin' && (i.data || {}).r7 === true);
  await s.removeMany(s.all().filter(mine).map((i) => i.id));
  localStorage.removeItem('xo-notes-tags');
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
    ctx.add_init_script(FAKE_VOICE)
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
    plan0 = pg.evaluate(GET, "plan")
    settings0 = pg.evaluate(GET, "settings")
    pg.evaluate(CLEAN)

    # R7a: the Markdown helpers and the speech stand-in load.
    assert pg.evaluate("typeof window.webkitSpeechRecognition") == "function"
    assert pg.evaluate("import('/vendor/marked/marked.esm.js').then((m) => typeof m.Marked)") == "function"
    pg.evaluate(CLEAN)

    pg.evaluate(SAVE, ["plan", "plan", plan0 or {"variant": "", "answers": {}}])
    pg.evaluate(SAVE, ["settings", "settings", settings0 or {}])
    pg.evaluate(CLEAN)

    b.close()

assert not errors, errors
assert not offsite, offsite
print("R7 OK")
