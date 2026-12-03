"""Browser test for Diary, Duties and Bills in XOR (/r/#/diary, /r/#/obligations, /r/#/bills).

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r_diary.py [base_url]
"""

import json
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
  const mine = (i) => i.id.startsWith('r6-')
    || ['title', 'name', 'what'].some((k) => String((i.data || {})[k] || '').startsWith('R6 '));
  const kinds = ['appointment', 'bill', 'obligation', 'report', 'task'];
  await s.removeMany(s.all().filter((i) => kinds.includes(i.kind) && mine(i)).map((i) => i.id));
  localStorage.removeItem('xo-diary-r');
}"""
SAVE = "async ([kind, id, data]) => (await import('/js/store.js')).save(kind, id, data, { day: data.date || null })"
GET = "async (id) => (await import('/js/store.js')).get(id)?.data || null"
FIND = """async ([kind, key, value]) => {
  const i = (await import('/js/store.js')).byKind(kind).find((x) => x.data[key] === value);
  return i ? { id: i.id, ...i.data } : null;
}"""
FIND_JS = """async ([kind, key, value]) =>
  !!(await import('/js/store.js')).byKind(kind).find((x) => x.data[key] === value)"""
GONE_JS = "async (id) => !(await import('/js/store.js')).get(id)"
TIME = "(t) => import('/js/core.js').then((c) => c.fmtTime(t))"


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
    tomorrow = pg.evaluate("import('/js/core.js').then((c) => c.addDays(c.today(), 1))")
    pg.evaluate(CLEAN)

    # R6a: the current app keeps mins and remind, and remind off sends no reminders.
    guard = {"title": "R6 guard", "date": tomorrow, "time": "10:00", "travel": 0, "prep": 0}
    guard.update({"mins": 90, "remind": False})
    pg.evaluate(SAVE, ["appointment", "r6-guard", guard])
    pg.evaluate("XOLook.change((s, l) => { l.kit = 'xo'; })")
    pg.goto(BASE + "/#/diary")
    pg.wait_for_selector("[data-diary]")
    pg.locator("ul.list.timed li").filter(has_text="R6 guard").locator(".link-row").click()
    form = pg.locator("form.form:visible").last
    expect(form).to_be_visible()
    with pg.expect_request(lambda r: r.method == "PUT" and r.url.endswith("/api/items/r6-guard")) as req:
        form.locator("[type=submit]").click()
    body = json.loads(req.value.post_data)
    assert body["payload"]["mins"] == 90, body
    assert body["payload"]["remind"] is False, body
    assert body["reminders"] == [], body
    pg.evaluate("XOLook.change((s, l) => { l.kit = 'wa'; })")

    # R6a: Today in XOR pays a bill with the shared logic and links entries to their forms.
    bill = {"name": "R6 bill", "amount": 10, "due": "2026-01-31", "repeat": "monthly"}  # wording-ok
    pg.evaluate(SAVE, ["bill", "r6-bill", bill])
    appt = {"title": "R6 appt", "date": tomorrow, "time": "09:00", "travel": 15, "prep": 15}
    pg.evaluate(SAVE, ["appointment", "r6-ap", appt])
    pg.goto(BASE + "/r/#/today")
    pg.wait_for_selector(".today-screen", timeout=20000)
    expect(pg.locator('a[href="#/diary/edit/r6-ap"]').first).to_be_attached()
    row = pg.locator("ul.list.coming li").filter(has=pg.locator('a[href="#/bills/edit/r6-bill"]'))
    row.locator("label.xo-tick").click()
    until(
        pg,
        "async () => { const d = (await import('/js/store.js')).get('r6-bill')?.data;"
        " return !!d && d.due === '2026-02-28'; }",
    )
    d = pg.evaluate(GET, "r6-bill")
    assert d["lastPaid"] == day, d
    assert "last_paid" not in d, d
    pg.evaluate(CLEAN)

    # R6b: the Diary agenda, the appointment form and the row menu.
    pg.goto(BASE + "/r/#/diary/agenda")  # wording-ok
    pg.wait_for_selector(".diary-screen")
    expect(pg.locator(".diary-screen header.page-head h1")).to_be_visible()
    pg.locator('[data-fk="diary-add"]').click()
    expect(pg.locator('form[data-fk="appt-form"]')).to_be_visible()
    expect(pg.locator("#af-travel")).to_have_value("30")
    expect(pg.locator("#af-mins")).to_have_value("60")
    pg.locator('[data-fk="form-save"]').click()
    expect(pg.locator(".form-error")).to_have_text(W("forms.required", name=W("forms.appointment.labels.title")))
    pg.fill("#af-title", "R6 dentist")
    pg.fill("#af-date", "2030-01-08")
    pg.fill("#af-time", "10:00")
    pg.fill("#af-mins", "45")
    pg.fill("#af-where", "R6 street")
    ready, leave = pg.evaluate(TIME, "09:00"), pg.evaluate(TIME, "09:30")
    told = pg.locator('[data-fk="appt-told"]')
    expect(told).to_have_text(W("forms.appointment.r.told", ready=ready, leave=leave))
    pg.locator("#af-remind").uncheck()
    expect(told).to_have_text(W("forms.appointment.r.told_off"))
    pg.locator("#af-remind").check()
    pg.locator('[data-fk="form-save"]').click()
    expect(pg.locator('form[data-fk="appt-form"]')).to_have_count(0)
    until(pg, FIND_JS, ["appointment", "title", "R6 dentist"])
    a = pg.evaluate(FIND, ["appointment", "title", "R6 dentist"])
    assert a["mins"] == 45, a
    assert a["remind"] is True, a
    assert a["date"] == "2030-01-08", a
    assert a["time"] == "10:00", a
    row = pg.locator(f'li[data-appt-id="{a["id"]}"]')
    about = pg.evaluate("import('/js/core.js').then((c) => c.fmtDuration(45))")
    expect(row).to_contain_text(W("lists.diary.r.about", duration=about))
    row.click(button="right")
    pg.get_by_role("menuitem", name=W("common.menu.duplicate")).click()
    copy_title = "R6 dentist" + W("common.menu.copy_suffix")
    until(pg, FIND_JS, ["appointment", "title", copy_title])
    c = pg.evaluate(FIND, ["appointment", "title", copy_title])
    pg.locator(f'li[data-appt-id="{c["id"]}"]').click(button="right")
    pg.get_by_role("menuitem", name=W("common.menu.delete")).click()
    pg.get_by_role("dialog").get_by_role("button", name=W("common.delete")).click()
    until(pg, GONE_JS, c["id"])
    pg.goto(BASE + f"/r/#/diary/edit/{a['id']}")
    expect(pg.locator("#af-title")).to_have_value("R6 dentist")
    pg.locator('[data-fk="form-delete"]').click()
    pg.locator('[data-fk="form-delete"]').click()
    until(pg, GONE_JS, a["id"])
    pg.goto(BASE + "/r/#/diary/edit/r6-none")
    until(pg, "() => location.hash === '#/diary'")
    pg.goto(BASE + "/r/#/diary/new?date=2030-01-10&time=14:00")
    expect(pg.locator("#af-date")).to_have_value("2030-01-10")
    expect(pg.locator("#af-time")).to_have_value("14:00")
    pg.locator('[data-fk="form-cancel"]').click()
    pg.evaluate(CLEAN)

    b.close()

assert not errors, errors
assert not offsite, offsite
print("R6 OK")
