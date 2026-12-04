"""Browser test for Notes, Check-ins, My plan and the workbook in XOR (/r/#/notes, /r/#/checkin, /r/#/plan).

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r_notes.py [base_url]
"""

import json  # noqa: F401
import os
import re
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

    # R7b: the editor in the gallery: Markdown in and out, slash commands, note links, source view, dictation.
    note = {
        "title": "R7 target",
        "body": "",
        "pinned": False,
        "folder": "",
        "tags": [],
        "custom": {},
        "created": "2026-01-01T00:00:00.000Z",
        "updated": "2026-12-01T00:00:00.000Z",
    }
    pg.evaluate(SAVE, ["note", "note:r7-target", note])
    pg.goto(BASE + "/r/#/gallery")
    ed = pg.locator('[data-gal-example="md-editor"]')
    pm = ed.locator(".ProseMirror")
    expect(pm).to_be_visible()
    expect(pm.locator("h2")).to_have_count(1)
    expect(pm.locator("strong").first).to_be_visible()
    expect(pm.locator('ul[data-type="taskList"]')).to_have_count(1)
    out = pg.locator('[data-fk="gal-md-out"]')
    pm.click()
    pg.keyboard.press("Control+End")
    pg.keyboard.press("Enter")
    pg.keyboard.type("/" + W("notes.editor.r.slash.quote")[:3])
    expect(pg.locator(".md-suggest [role=option]").first).to_be_visible()
    pg.keyboard.press("Enter")
    pg.keyboard.type("r7 quoted")
    expect(pm.locator("blockquote")).to_contain_text("r7 quoted")
    expect(out).to_contain_text("> r7 quoted")
    pg.keyboard.press("Enter")
    pg.keyboard.press("Enter")
    pg.keyboard.type("see [[R7 tar")
    expect(pg.locator(".md-suggest [role=option]", has_text="R7 target")).to_be_visible()
    pg.keyboard.press("Enter")
    expect(pm.locator('a[href="#/notes/note:r7-target"]')).to_have_text("R7 target")
    expect(out).to_contain_text("[R7 target](#/notes/note:r7-target)")
    pg.locator('[data-fk="gal-md-source"]').click()
    src = pg.locator("#gal-md-source")
    expect(src).to_be_visible()
    assert "[R7 target](#/notes/note:r7-target)" in src.input_value()
    pg.locator('[data-fk="gal-md-source"]').click()
    expect(pm).to_be_visible()
    pm.click()
    pg.keyboard.press("Control+End")
    ed.locator('[data-fk="gal-md-mic"]').click()
    expect(out).to_contain_text("r7 spoken words")
    expect(pg.locator('[data-gal-example="md-compact"] .md-tools button')).to_have_count(6)
    pg.evaluate(CLEAN)

    # R7c: Notes: Markdown round trip, links, folders, tags, pin and delete.
    fixture = (
        "# R7 heading\n\nline one\nline two\n\n- [ ] r7 task\n- [x] r7 done\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n"
        "> r7 quote\n\n**r7 bold** and [r7 link](https://example.org/r7)"
    )
    stamp = "2026-01-01T00:00:00.000Z"
    md_note = {
        "title": "R7 round trip",
        "body": fixture,
        "pinned": False,
        "folder": "R7 folder/Sub",
        "tags": [],
        "custom": {},
        "created": stamp,
        "updated": stamp,
    }
    pg.evaluate(SAVE, ["note", "note:r7-md", md_note])
    pg.goto(BASE + "/r/#/notes/note:r7-md")
    expect(pg.locator('[data-focus="note-title"]')).to_have_value("R7 round trip")
    pm = pg.locator("#note-body")
    expect(pm.locator("h1")).to_have_text("R7 heading")
    expect(pm.locator("table")).to_be_visible()
    expect(pm.locator('ul[data-type="taskList"] li')).to_have_count(2)
    pg.wait_for_timeout(1500)
    d = pg.evaluate(GET, "note:r7-md")
    assert d["body"] == fixture and d["updated"] == stamp, d

    # Opening and closing a note with a nested list and a table never saves it.
    nested = "- one\n  - nested\n    - deeper\n- two\n\n| h1 | h2 |\n| --- | --- |\n| c1 | c2 |\n\n1. first\n2. second"
    pg.evaluate(SAVE, ["note", "note:r7-nest", {**md_note, "title": "R7 nested", "body": nested, "folder": ""}])
    pg.goto(BASE + "/r/#/notes/note:r7-nest")
    expect(pg.locator("#note-body table")).to_be_visible()
    expect(pg.locator("#note-body ul ul ul")).to_have_count(1)
    pg.wait_for_timeout(1500)
    pg.goto(BASE + "/r/#/notes")
    pg.wait_for_timeout(500)
    d = pg.evaluate(GET, "note:r7-nest")
    assert d["body"] == nested and d["updated"] == stamp, d

    pg.goto(BASE + "/r/#/notes/note:r7-md")
    pm = pg.locator("#note-body")
    expect(pm).to_be_visible()
    pm.click()
    pg.keyboard.press("Control+End")
    pg.keyboard.type(" r7 end")
    expect(pg.locator("[data-note-editor] p.hint[role=status]")).to_have_text(W("notes.saved"), timeout=10000)
    body = pg.evaluate(GET, "note:r7-md")["body"]
    for part in (
        "# R7 heading",
        "line one\nline two",
        "- [ ] r7 task",
        "- [x] r7 done",
        "> r7 quote",
        "**r7 bold**",
        "[r7 link](https://example.org/r7)",
        "r7 end",
    ):
        assert part in body, (part, body)
    assert re.search(r"\|\s*a\s*\|\s*b\s*\|", body), body
    assert re.search(r"\|\s*1\s*\|\s*2\s*\|", body), body

    # The current app reads the same note.
    pg.goto(BASE + "/#/notes/note:r7-md")
    expect(pg.locator('[data-focus="note-title"]')).to_have_value("R7 round trip", timeout=20000)

    # A new note linked to the first.
    pg.goto(BASE + "/r/#/notes")
    pg.locator('[data-fk="notes-new"]').click()
    until(pg, "() => location.hash.startsWith('#/notes/note:')")
    pg.locator('[data-focus="note-title"]').fill("R7 linked")
    pg.locator("#note-folder").fill("R7 folder/Sub")
    pg.locator("#note-body").click()
    pg.keyboard.type("see [[R7 round")
    expect(pg.locator(".md-suggest [role=option]", has_text="R7 round trip")).to_be_visible()
    pg.keyboard.press("Enter")
    expect(pg.locator("[data-note-editor] p.hint[role=status]")).to_have_text(W("notes.saved"), timeout=10000)
    until(
        pg,
        """async (a) => {
          const n = (await import('/js/store.js')).byKind('note').find((x) => x.data.title === 'R7 linked');
          return !!n && n.data.body.includes('](#/notes/note:r7-md)') && n.data.folder === 'R7 folder/Sub';
        }""",
    )
    lid = pg.evaluate(FIND, ["note", "title", "R7 linked"])["id"]

    pg.goto(BASE + "/r/#/notes/note:r7-md")
    expect(pg.locator(".note-links")).to_contain_text("R7 linked")

    # The tree and the search.
    expect(pg.locator('[data-key="folder:R7 folder"]')).to_be_attached()
    search = pg.locator('[data-focus="notes-search"]')
    search.fill("r7 quote")
    expect(pg.locator('[data-key="note:r7-md"]')).to_be_visible()
    expect(pg.locator(f'[data-key="{lid}"]')).to_have_count(0)
    search.fill("")

    # Rename a folder.
    pg.locator('[data-key="folder:R7 folder"] .tree-extra button').first.click()
    pg.get_by_role("menuitem", name=W("notes.folder_rename")).click()
    pg.locator("#nf-name").fill("R7 moved")
    pg.locator('[data-fk="form-save"]').click()
    until(
        pg,
        """async () => (await import('/js/store.js')).byKind('note')
          .filter((n) => String(n.data.folder).startsWith('R7 moved/Sub')).length === 2""",
    )

    # Pin.
    pg.locator('[data-fk="note-pin"]').click()
    expect(pg.locator('[data-fk="note-pin"]')).to_have_attribute("aria-pressed", "true")
    until(pg, "async () => (await import('/js/store.js')).get('note:r7-md').data.pinned === true")

    # Delete on the second tap.
    pg.goto(BASE + f"/r/#/notes/{lid}")
    pg.locator('[data-fk="note-delete"]').click()
    pg.locator('[data-fk="note-delete"]').click()
    until(pg, "() => location.hash === '#/notes'")
    until(pg, "async (id) => !(await import('/js/store.js')).get(id)", lid)

    # A note that is not there goes back to the list.
    pg.goto(BASE + "/r/#/notes/note:r7-none")
    until(pg, "() => location.hash === '#/notes'")

    # Phone: the note replaces the list.
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.goto(BASE + "/r/#/notes/note:r7-md")
    expect(pg.locator('[data-focus="notes-search"]')).to_be_hidden()
    pg.locator('[data-fk="note-back"]').click()
    expect(pg.locator('[data-focus="notes-search"]')).to_be_visible()
    pg.set_viewport_size({"width": 1280, "height": 900})
    pg.evaluate(CLEAN)

    # R7d: a check-in as a sitting: answers, saving, one question at a time, the signs reveal.
    d20 = pg.evaluate("import('/js/core.js').then((c) => c.addDays(c.today(), -20))")
    sleep0 = pg.evaluate("import('/js/lookups.js').then((l) => l.rows('sleep')[0].text)")
    body0 = pg.evaluate("import('/js/lookups.js').then((l) => l.rows('body')[0].text)")
    fuel0 = W("checkin.fuel_chips.0")
    pg.goto(BASE + f"/r/#/checkin/morning/{d20}")
    expect(pg.locator('.checkin-host [data-sitting="ci"]')).to_be_visible()
    expect(pg.locator(".checkin-tabs")).to_have_count(0)
    assert pg.locator(".checkin-step:visible").count() >= 5
    pg.locator('[data-q="sleep"]').get_by_role("button", name=sleep0, exact=True).click()
    pg.locator('[data-q="body"]').get_by_role("button", name=body0, exact=True).click()
    pg.locator('[data-q="fuel"]').get_by_role("button", name=fuel0, exact=True).click()
    pg.locator("#ci-goodlife").click()
    pg.keyboard.type("R7 good")
    pg.locator('[data-fk="ci-save"]').click()
    until(pg, "() => location.hash === '#/today'")
    d = pg.evaluate(GET, f"checkin:morning:{d20}")
    assert d["sleep"] == sleep0, d
    assert body0 in d["body"], d
    assert d["fuel"] == fuel0, d
    assert "R7 good" in d["goodlife"], d
    assert d["type"] == "morning", d  # wording-ok
    assert d["at"], d

    # Reopen: the saved answers come back.
    pg.goto(BASE + f"/r/#/checkin/morning/{d20}")
    expect(pg.locator(".page-head p.meta")).to_contain_text(W("checkin.saved_suffix"))
    expect(pg.locator('[data-q="sleep"]').get_by_role("button", name=sleep0, exact=True)).to_have_attribute(
        "aria-pressed", "true"
    )

    # One question at a time, with the signs reveal.
    pg.evaluate(SAVE, ["settings", "settings", {**(settings0 or {}), "checkinSteps": "always"}])  # wording-ok
    plan_signs = {
        **((plan0 or {}).get("answers") or {}),
        "signs": "R7 sign",
        "instead": "R7 instead",
        "team": "R7 friend 0400 000 000",
    }
    pg.evaluate(SAVE, ["plan", "plan", {**(plan0 or {}), "variant": "online", "answers": plan_signs}])  # wording-ok
    pg.goto(BASE + f"/r/#/checkin/evening/{d20}")
    expect(pg.locator(".checkin-tabs")).to_be_visible()
    expect(pg.locator(".checkin-step:visible")).to_have_count(1)
    expect(pg.locator('[data-fk="ci-save"]')).to_have_count(0)
    pg.locator('[data-fk="ci-next"]').click()
    expect(pg.locator('.checkin-tab[aria-selected="true"]')).to_have_count(1)
    expect(pg.locator(".checkin-tab").nth(1)).to_have_attribute("aria-selected", "true")
    pg.locator(".checkin-tab", has_text=W("checkin.signs.question")).click()
    pg.locator(f'[data-fk="ci-signs:{W("checkin.signs_chips.1")}"]').click()
    expect(pg.locator('[data-q="signs"] a[href="tel:0400000000"]')).to_be_visible()
    pg.locator(".checkin-tab").last.click()
    expect(pg.locator('[data-fk="ci-save"]')).to_be_visible()
    pg.set_viewport_size({"width": 390, "height": 844})
    expect(pg.locator(".checkin-tabs")).to_be_hidden()
    expect(pg.locator(".checkin-progress")).to_be_visible()
    pg.set_viewport_size({"width": 1280, "height": 900})

    # The weekly review has its four tick boxes.
    pg.goto(BASE + f"/r/#/checkin/weekly/{d20}")
    expect(pg.locator('[data-q="review"] input[type=checkbox]')).to_have_count(4)

    # R7e: the check-in landings and the charts of past answers.
    did0 = pg.evaluate("import('/js/lookups.js').then((l) => l.rows('did')[0].text)")
    d1 = ""
    for k in (1, 2, 3):
        dk = pg.evaluate(f"import('/js/core.js').then((c) => c.addDays(c.today(), -{k}))")
        if k == 1:
            d1 = dk
        morning = {"type": "morning", "sleep": sleep0, "body": [body0], "fuel": fuel0, "r7": True, "day": dk}
        evening = {
            "type": "evening",  # wording-ok
            "did": [did0],
            "body": [body0],
            "signs": W("checkin.signs_chips.0"),
            "r7": True,
            "day": dk,
        }
        pg.evaluate(SAVE, ["checkin", f"checkin:morning:{dk}", morning])  # wording-ok
        pg.evaluate(SAVE, ["checkin", f"checkin:evening:{dk}", evening])  # wording-ok
    pg.goto(BASE + "/r/#/checkin")
    expect(pg.locator(".checkin-cards a.checkin-card")).to_have_count(3)
    expect(pg.locator(f'a[href="#/checkin/morning/{d1}"]')).to_contain_text(W("checkin.landing.done"))
    expect(pg.locator("section.checkin-week")).to_have_count(2)
    pg.locator('[data-fk="ci-show-more"]').click()
    expect(pg.locator("section.checkin-week")).to_have_count(4)

    pg.locator('[data-fk="ci-charts"]').click()
    until(pg, "() => location.hash === '#/checkin/history'")
    sleep_marks = pg.locator('[data-chart="sleep"] .recharts-symbols')
    expect(sleep_marks.first).to_be_visible()
    assert sleep_marks.count() >= 3, sleep_marks.count()
    expect(pg.locator('[data-chart="body"] .recharts-bar-rectangle').first).to_be_visible()
    pg.locator('[data-chart="sleep"] .ci-table-fold summary').click()
    rows = pg.locator('[data-chart="sleep"] table.ci-table tbody tr').filter(has_text=sleep0)
    assert rows.count() >= 3, rows.count()
    fills = pg.evaluate(
        "[...new Set([...document.querySelectorAll("
        "'.ci-chart .recharts-symbols, .ci-chart .recharts-bar-rectangle path')]"
        ".map((e) => getComputedStyle(e).fill))]"
    )
    assert len(fills) == 1, fills
    pg.locator('[data-fk="ci-range:12"]').click()  # wording-ok
    expect(pg.locator('[data-chart="sleep"]')).to_be_visible()

    # Phone, plain layout: chips, the lead, the folds.
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.evaluate("XOLook.change((s, l) => { l.layout2 = 'off'; })")
    pg.goto(BASE + "/r/#/checkin")
    expect(pg.locator("nav.ribbon")).to_be_visible()
    expect(pg.locator("section.checkin-lead")).to_be_visible()
    expect(pg.locator("details#checkin-history")).to_be_attached()

    # Phone, tiled layout: the week grid and the history view.
    pg.evaluate("XOLook.change((s, l) => { l.layout2 = 'on'; })")
    expect(pg.locator("div.checkin-week[role=group]")).to_be_visible()
    pg.locator('[data-fk="ci-view:history"]').click()  # wording-ok
    expect(pg.locator(".checkin-past")).to_be_visible()
    pg.set_viewport_size({"width": 1280, "height": 900})
    pg.evaluate(CLEAN)

    pg.evaluate(SAVE, ["settings", "settings", settings0 or {}])
    pg.evaluate(SAVE, ["plan", "plan", plan0 or {"variant": "", "answers": {}}])
    pg.evaluate(DROP, [f"checkin:morning:{d20}"])
    pg.evaluate(CLEAN)

    # R7f: My plan: choose a version, write a box, the card, the phone views.
    pg.evaluate(SAVE, ["plan", "plan", {"variant": "", "answers": {}}])
    pg.goto(BASE + "/r/#/plan")
    pg.locator('[data-fk="plan-variant:online"]').click()  # wording-ok
    expect(pg.locator("section.plan-sec")).to_have_count(13)
    expect(pg.locator("p.nudge")).to_contain_text(W("plan.sections.online.0.boxes.0.q"))
    pg.locator("#box-good_matters").click()
    pg.keyboard.type("R7 matters")
    saved_head = W("plan.status_saved").split("{time}")[0].strip()
    expect(pg.locator(".page-head [role=status]")).to_contain_text(saved_head, timeout=5000)
    until(
        pg,
        "async () => String((await import('/js/store.js')).plan().answers.good_matters || '').includes('R7 matters')",
    )
    pg.locator('[data-fk="plan-card"]').click()
    until(pg, "() => location.hash === '#/plan/card'")
    expect(pg.get_by_role("dialog")).to_contain_text("R7 matters")
    pg.keyboard.press("Escape")
    until(pg, "() => location.hash === '#/plan'")

    # Tiled phone: the card view, the numbers to call, then the edit view.
    plan_card = {"variant": "online", "answers": {"good_matters": "R7 matters", "team": "R7 friend 0400 000 000"}}
    pg.evaluate(SAVE, ["plan", "plan", plan_card])  # wording-ok
    pg.evaluate("localStorage.removeItem('xo-plan-view')")
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.goto(BASE + "/r/#/plan")
    expect(pg.locator(".plan-progress-card")).to_be_visible()
    expect(pg.locator('#plan-card-people a.plan-call[href="tel:0400000000"]')).to_be_attached()
    pg.locator('[data-fk="plan-view:edit"]').click()  # wording-ok
    expect(pg.locator("details.plan-fold")).to_have_count(13)

    # Phone, plain layout: the lead.
    pg.evaluate("XOLook.change((s, l) => { l.layout2 = 'off'; })")
    pg.goto(BASE + "/r/#/plan")
    expect(pg.locator("section.plan-lead")).to_be_visible()
    pg.evaluate("XOLook.change((s, l) => { l.layout2 = 'on'; })")
    pg.set_viewport_size({"width": 1280, "height": 900})

    # Switch the version.
    pg.goto(BASE + "/r/#/plan")
    pg.locator('[data-fk="plan-switch"]').click()
    expect(pg.locator('[data-fk="plan-variant:contact"]')).to_be_visible()  # wording-ok

    pg.evaluate(SAVE, ["plan", "plan", plan0 or {"variant": "", "answers": {}}])
    pg.evaluate("localStorage.removeItem('xo-plan-view')")
    pg.evaluate(CLEAN)

    # R7g: the workbook: sittings, autosave, skip, final check, plan sharing.
    unit = pg.evaluate(
        "async () => (await (await fetch('/api/workbook')).json()).units.find((u) => u.id === 'B13') || null"
    )
    kinds = [b["t"] for b in unit["blocks"]] if unit else []
    assert unit and kinds.count("prompt") == 4 and kinds.count("h") == 4, (
        "workbook.json changed: pick another unit for this test"
    )
    pg.evaluate(SAVE, ["settings", "settings", {**(settings0 or {}), "wbSize": "small"}])  # wording-ok
    pg.goto(BASE + "/r/#/workbook")
    expect(pg.locator('li[data-unit="B13"]')).to_be_attached()
    pg.goto(BASE + "/r/#/workbook/B13/1")
    expect(pg.locator("nav.wb-crumbs")).to_contain_text(W("workbook.crumb_sitting", n=1, total=2))
    expect(pg.locator(".wb-prompt")).to_have_count(2)
    pg.locator("#wb-0").click()
    pg.keyboard.type("R7 answer one")
    expect(pg.locator(".savebar [role=status]")).to_have_text(W("workbook.saved"), timeout=10000)
    until(
        pg,
        "async () => String((await import('/js/store.js')).get('wb:B13')?.data?.answers?.['B.13.1.1'] || '')"
        ".includes('R7 answer one')",
    )
    pg.locator(".wb-prompt").nth(1).locator('[data-fk="wb-skip"]').click()
    until(
        pg,
        "async () => ((await import('/js/store.js')).get('wb:B13')?.data?.skipped || []).includes('B.13.2.1')",
    )
    pg.locator('[data-fk="wb-next"]').click()
    until(pg, "() => location.hash === '#/workbook/B13/2'")
    expect(pg.locator(".wb-prompt")).to_have_count(2)
    expect(pg.locator(".wb-checks-final input[type=checkbox]")).to_have_count(len(unit["checks"]))
    pg.locator(".wb-checks-final label.xo-tick").first.click()
    until(pg, "async () => ((await import('/js/store.js')).get('wb:B13')?.data?.checks || []).includes(0)")
    pg.locator('[data-fk="wb-done"]').click()
    until(pg, "() => location.hash === '#/workbook'")
    expect(pg.locator('details#wb-skipped a[href="#/workbook/B13/1"]')).to_be_attached()
    pg.goto(BASE + "/r/#/workbook/B13/1")
    expect(pg.locator("#wb-0")).to_contain_text("R7 answer one")

    pg.evaluate(SAVE, ["settings", "settings", {**(settings0 or {}), "wbSize": "medium"}])  # wording-ok
    pg.goto(BASE + "/r/#/workbook/B13/1")
    expect(pg.locator("nav.wb-crumbs")).to_contain_text(W("workbook.crumb_sitting", n=1, total=1))
    expect(pg.locator(".wb-prompt")).to_have_count(4)

    pg.evaluate(SAVE, ["plan", "plan", {**(plan0 or {}), "variant": "online", "answers": {}}])  # wording-ok
    pg.goto(BASE + "/r/#/workbook/D3/1")
    pg.locator('[data-prompt="D.3.1.1"] .ProseMirror').click()
    pg.keyboard.type("R7 shared")
    until(
        pg,
        "async () => String((await import('/js/store.js')).plan().answers.good_matters || '').includes('R7 shared')",
    )
    assert "D.3.1.1" not in ((pg.evaluate(GET, "wb:D3") or {}).get("answers") or {})
    pg.goto(BASE + "/r/#/workbook")
    expect(pg.locator('[data-fk="wb-continue"]')).to_be_enabled()
    keep = "Object.keys(localStorage).filter((k) => (localStorage.getItem(k) || '').includes('B.13.1.1'))"
    assert pg.evaluate(keep) == []
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.goto(BASE + "/r/#/more")
    expect(pg.locator('.more-card[data-module="workbook"]')).to_be_visible()
    pg.set_viewport_size({"width": 1280, "height": 900})
    pg.evaluate(SAVE, ["plan", "plan", plan0 or {"variant": "", "answers": {}}])
    pg.evaluate(SAVE, ["settings", "settings", settings0 or {}])
    pg.evaluate(CLEAN)

    pg.evaluate(SAVE, ["plan", "plan", plan0 or {"variant": "", "answers": {}}])
    pg.evaluate(SAVE, ["settings", "settings", settings0 or {}])
    pg.evaluate(CLEAN)

    b.close()

assert not errors, errors
assert not offsite, offsite
print("R7 OK")
