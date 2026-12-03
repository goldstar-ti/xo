"""Browser test for Tasks in XOR (/r/#/tasks).

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r_tasks.py [base_url]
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

    # R5c: the Tasks screen opens, and the task form adds, edits and deletes a task.
    pg.goto(BASE + "/r/#/tasks")
    pg.wait_for_selector(".tasks-screen", timeout=20000)
    expect(pg.locator(".tasks-screen header.page-head h1")).to_be_visible()
    pg.click('[data-fk="tasks-add"]')
    form = pg.locator('form[data-fk="task-form"]')
    expect(form).to_be_visible()
    expect(pg.locator('[data-tab="task"]')).to_have_attribute("aria-selected", "true")
    pg.click('[data-fk="form-save"]')
    expect(pg.locator(".form-error")).to_have_text(W("forms.required", name=W("forms.task.labels.title")))
    pg.fill("#tf-title", "R5 form")
    pg.click('[data-fk="tf-priority:high"]')  # wording-ok
    pg.click('[data-tab="steps"]')
    pg.click('[data-fk="tf-subtask-add"]')
    pg.locator('[data-fk="tf-subtask-title"]').first.fill("R5 sub")
    pg.click('[data-tab="when"]')
    pg.select_option("#tf-repeat-every", "after")  # wording-ok
    expect(pg.locator("#tf-repeat-n")).to_be_visible()
    pg.click('[data-tab="links"]')
    pg.fill("#tf-project", "R5 proj")
    expect(pg.locator('[data-fk="tf-add-project"]')).to_be_visible()
    pg.click('[data-tab="notes"]')
    pg.fill("#tf-notes", "R5 notes")
    pg.click('[data-fk="form-save"]')
    expect(form).to_have_count(0)
    find = (
        "async () => (await import('/js/store.js')).all()"
        ".find((i) => i.kind === 'task' && i.data.title === 'R5 form') || null"
    )
    until(pg, find)
    got = pg.evaluate(
        "async () => { const i = (await import('/js/store.js')).all()"
        ".find((x) => x.kind === 'task' && x.data.title === 'R5 form'); return { id: i.id, data: i.data }; }"
    )
    d = got["data"]
    assert d["priority"] == "high", d  # wording-ok
    assert [s["title"] for s in d["subtasks"]] == ["R5 sub"], d
    assert d["repeat"]["every"] == "after", d  # wording-ok
    assert d["due"] == day, d
    assert d["project"] == "R5 proj", d
    assert d["notes"] == "R5 notes", d
    assert d["created"] and d["touched"], d
    assert pg.evaluate(
        "import('/js/lkp.js').then((l) => l.rows('task_project', { all: true }).some((r) => r.name === 'R5 proj'))"
    ), "the project joined the list"
    pg.goto(BASE + "/r/#/tasks/edit/" + got["id"])
    expect(pg.locator("#tf-title")).to_have_value("R5 form")
    pg.click('[data-fk="form-delete"]')
    pg.click('[data-fk="form-delete"]')
    until(pg, "async (id) => !(await import('/js/store.js')).get(id)", got["id"])
    pg.goto(BASE + "/r/#/tasks/edit/r5-none")
    until(pg, "() => location.hash === '#/tasks'")
    pg.evaluate(
        "import('/js/lkp.js').then((l) => l.saveRows('task_project',"
        " l.rows('task_project', { all: true }).filter((r) => r.name !== 'R5 proj')))"
    )
    pg.evaluate(CLEAN)

    # R5d: the list, quick add, the filters and the row menu.
    tag = pg.evaluate("async () => (await import('/js/lkp.js')).rows('task_tag')[0].id")
    old = "2020-01-01T00:00:00.000Z"
    for tid, data in [
        ("r5-a", {"title": "R5 a", "status": "todo", "priority": "high", "est": 20, "tags": [tag]}),  # wording-ok
        ("r5-b", {"title": "R5 b", "status": "todo", "priority": "normal"}),
        ("r5-c", {"title": "R5 c", "status": "doing", "energy": "high"}),
        ("r5-old", {"title": "R5 old", "status": "todo", "touched": old, "created": old}),
    ]:
        pg.evaluate(SAVE, [tid, data])
    pg.goto(BASE + "/r/#/tasks/list")
    pg.wait_for_selector(".tasks-screen", timeout=20000)

    def row(i):
        return pg.locator(f'li[data-task-id="{i}"]')

    expect(row("r5-a")).to_be_visible()
    expect(pg.locator('section[data-part="doing"] li[data-task-id="r5-c"]')).to_be_visible()
    expect(pg.locator('details[data-part="stale"] li[data-task-id="r5-old"]')).to_be_attached()
    pg.fill(".tasks-screen form.quick input", "R5 quick !high 15m")  # wording-ok
    expect(pg.locator(".tasks-screen p.hint")).to_be_visible()
    pg.press(".tasks-screen form.quick input", "Enter")
    until(
        pg,
        "async () => (await import('/js/store.js')).all().some((i) => i.kind === 'task'"
        " && i.data.title === 'R5 quick' && i.data.priority === 'high' && i.data.est === 15)",  # wording-ok
    )
    row("r5-b").locator("label.xo-tick").click()
    until(pg, "async () => (await import('/js/store.js')).get('r5-b')?.data.status === 'done'")
    row("r5-a").locator('[data-fk="task-pick"]').click()
    until(pg, "async (d) => (await import('/js/store.js')).get('r5-a')?.data.today === d", day)
    pg.click('[data-fk="tf-focus:low"]')
    expect(row("r5-c")).to_have_count(0)
    expect(pg.locator('[data-fk="tasks-hidden"]')).to_be_visible()
    pg.click('[data-fk="tf-focus:"]')
    expect(row("r5-c")).to_be_visible()
    pg.locator(f'[data-fk="tf-tag:{tag}"]').click()
    expect(row("r5-c")).to_have_count(0)
    expect(row("r5-a")).to_be_visible()
    pg.click('[data-fk="tf-clear"]')
    expect(row("r5-c")).to_be_visible()
    assert pg.locator('[data-fk^="tf-where:"]').count() > 0
    row("r5-c").click(button="right")
    pg.get_by_role("menuitem", name=W("common.menu.duplicate")).click()
    copy = "R5 c" + W("common.menu.copy_suffix")
    until(
        pg,
        "async (n) => (await import('/js/store.js')).all().some((i) => i.kind === 'task' && i.data.title === n)",
        copy,
    )
    row("r5-c").click(button="right")
    pg.get_by_role("menuitem", name=W("common.menu.delete")).click()
    pg.get_by_role("dialog").get_by_role("button", name=W("common.delete")).click()
    until(pg, "async () => !(await import('/js/store.js')).get('r5-c')")
    pg.locator('details[data-part="stale"] summary').click()
    row("r5-old").locator('[data-fk="task-review"]').click()
    pg.get_by_role("menuitem", name=W("lists.tasks.archive")).click()
    until(pg, "async () => !!(await import('/js/store.js')).get('r5-old')?.data.archived")
    pg.click('[data-fk="tasks-style:cards"]')
    expect(pg.locator('article.task-card[data-task-id="r5-a"]')).to_be_visible()
    pg.click('[data-fk="tasks-style:rows"]')
    pg.evaluate(CLEAN)

    # R5e: Projects, Inbox, Waiting for, Someday, and Categories and places.
    for tid, data in [
        ("r5-p", {"title": "R5 proj task", "status": "todo", "project": "R5 P"}),
        ("r5-w", {"title": "R5 wait", "status": "todo", "waiting": {"who": "R5 Who", "since": day, "chase": day}}),
        ("r5-s", {"title": "R5 some", "status": "todo", "someday": True}),
    ]:
        pg.evaluate(SAVE, [tid, data])
    pg.goto(BASE + "/r/#/tasks/projects")
    pg.wait_for_selector("[data-tasks-projects]", timeout=20000)
    expect(pg.locator("[data-tasks-projects]")).to_be_visible()
    pg.locator('li[role="treeitem"][data-key="r5-p"] > .tree-row').click()
    expect(pg.locator('form[data-fk="task-form"]')).to_be_visible()
    pg.locator('form[data-fk="task-form"] [data-fk="form-cancel"]').click()
    pg.goto(BASE + "/r/#/tasks/waiting")
    expect(pg.locator('section[data-who="R5 Who"] li[data-task-id="r5-w"]')).to_be_visible()
    pg.goto(BASE + "/r/#/tasks/someday")
    pg.locator('li[data-task-id="r5-s"] [data-fk="task-make-active"]').click()
    until(pg, "async () => (await import('/js/store.js')).get('r5-s')?.data.someday === false")
    pg.goto(BASE + "/r/#/tasks/inbox")
    pg.wait_for_selector(".tasks-inbox", timeout=20000)
    shown = pg.locator(".tasks-inbox ul.list").count() + pg.locator(".tasks-inbox p.empty").count()
    assert shown == 1, shown
    pg.goto(BASE + "/r/#/tasks/list")
    pg.wait_for_selector(".tasks-screen", timeout=20000)
    pg.click('[data-fk="tasks-menu"]')
    pg.get_by_role("menuitem", name=W("lists.tasks.manage")).click()
    add = pg.locator('[data-fk="manage-add-places"] input')
    add.fill("R5 place")
    add.press("Enter")
    until(
        pg,
        "async () => (await import('/js/lkp.js')).rows('task_place').some((r) => r.name === 'R5 place')",
    )
    entry = pg.locator('section[data-manage="places"] li[data-name="R5 place"]')
    entry.get_by_role("button", name=W("lists.tasks.row_menu", title="R5 place")).click()
    pg.get_by_role("menuitem", name=W("lists.tasks.manage_remove")).click()
    until(
        pg,
        "async () => !(await import('/js/lkp.js')).rows('task_place').some((r) => r.name === 'R5 place')",
    )
    pg.keyboard.press("Escape")
    pg.evaluate(CLEAN)

    # R5f: the board moves cards by keyboard and by mouse, and keeps the order.
    pg.evaluate(SAVE, ["r5-a", {"title": "R5 a", "status": "todo", "priority": "high", "rank": -2000}])  # wording-ok
    pg.evaluate(SAVE, ["r5-b", {"title": "R5 b", "status": "todo", "priority": "normal", "rank": -1000}])
    pg.evaluate(SAVE, ["r5-c", {"title": "R5 c", "status": "doing"}])
    pg.goto(BASE + "/r/#/tasks/board")
    pg.wait_for_selector(".task-board", timeout=20000)
    todo = pg.locator('section[data-status="todo"] article[data-task-id]')
    expect(todo.nth(0)).to_have_attribute("data-task-id", "r5-a")
    expect(todo.nth(1)).to_have_attribute("data-task-id", "r5-b")
    pg.locator('article[data-task-id="r5-b"] [data-fk="task-drag"]').focus()
    pg.keyboard.press("Space")
    pg.wait_for_timeout(300)
    pg.keyboard.press("ArrowUp")
    pg.wait_for_timeout(300)
    pg.keyboard.press("Space")
    until(
        pg,
        "async () => { const s = await import('/js/store.js');"
        " return s.get('r5-b').data.rank < s.get('r5-a').data.rank; }",
    )
    expect(todo.nth(0)).to_have_attribute("data-task-id", "r5-b")
    handle = pg.locator('article[data-task-id="r5-a"] [data-fk="task-drag"]').bounding_box()
    target = pg.locator('article[data-task-id="r5-c"]').bounding_box()
    hx, hy = handle["x"] + handle["width"] / 2, handle["y"] + handle["height"] / 2
    pg.mouse.move(hx, hy)
    pg.mouse.down()
    pg.mouse.move(hx + 12, hy, steps=3)
    pg.mouse.move(target["x"] + target["width"] / 2, target["y"] + target["height"] / 2, steps=12)
    pg.mouse.up()
    until(
        pg,
        "async () => { const d = (await import('/js/store.js')).get('r5-a').data;"
        " return d.status === 'doing' && typeof d.rank === 'number'; }",
    )
    pg.evaluate(CLEAN)

    # R5g: the table chooses, resizes and groups columns, and saves a view.
    pg.evaluate(SAVE, ["r5-a", {"title": "R5 a", "status": "todo", "priority": "high"}])  # wording-ok
    pg.evaluate(SAVE, ["r5-c", {"title": "R5 c", "status": "doing"}])
    pg.goto(BASE + "/r/#/tasks/table")
    pg.wait_for_selector("table.task-table[data-r]", timeout=20000)
    expect(pg.locator('th[data-col="energy"]')).to_be_visible()
    pg.click('[data-fk="tt-columns"]')
    pg.locator('[data-fk="tt-col:energy"]').uncheck()
    expect(pg.locator('th[data-col="energy"]')).to_have_count(0)
    pg.keyboard.press("Escape")
    pg.click('th[data-col="title"] button')
    expect(pg.locator('th[data-col="title"]')).to_have_attribute("aria-sort", "ascending")
    pg.locator('th[data-col="title"] .col-resize').focus()
    pg.keyboard.press("ArrowRight")
    pg.keyboard.press("ArrowRight")
    until(pg, "() => JSON.parse(localStorage.getItem('xo-tasks-r')).table.sizing.title === 312")
    grip = pg.locator('th[data-col="title"] .col-resize').bounding_box()
    gx, gy = grip["x"] + grip["width"] / 2, grip["y"] + grip["height"] / 2
    hit = pg.evaluate(
        "([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.outerHTML.slice(0, 300) : 'none'; }",
        [gx, gy],
    )
    assert 'class="col-resize"' in hit, hit
    pg.mouse.move(gx, gy)
    pg.mouse.down()
    pg.mouse.move(gx + 60, gy, steps=6)
    pg.mouse.up()
    until(pg, "() => JSON.parse(localStorage.getItem('xo-tasks-r')).table.sizing.title > 312")
    pg.select_option("#tt-group", "status")  # wording-ok
    expect(pg.locator("tr.group-row").first).to_be_visible()
    assert pg.locator("tr.group-row").count() >= 2
    pg.click('[data-fk="tt-save-view"]')
    pg.fill("#tv-name", "R5 view")
    pg.click('form[data-fk="view-form"] [data-fk="form-save"]')
    until(
        pg,
        "async () => (await import('/js/store.js')).byKind('taskview').some((i) => i.data.name === 'R5 view'"
        " && i.data.table.hidden.includes('energy') && i.data.table.grouping.join() === 'status')",
    )
    pg.select_option("#tt-group", "")
    expect(pg.locator("tr.group-row")).to_have_count(0)
    pg.select_option("#tt-view", label="R5 view")
    expect(pg.locator("tr.group-row").first).to_be_visible()
    assert pg.locator("tr.group-row").count() >= 2
    pg.click('[data-fk="tt-delete-view"]')
    pg.get_by_role("dialog").get_by_role("button", name=W("common.delete")).click()
    until(pg, "async () => !(await import('/js/store.js')).byKind('taskview').some((i) => i.data.name === 'R5 view')")
    pg.evaluate(CLEAN)

    # R5h: and/or rules filter the list.
    pg.evaluate(SAVE, ["r5-a", {"title": "R5 a", "status": "todo", "priority": "high"}])  # wording-ok
    pg.evaluate(SAVE, ["r5-b", {"title": "R5 b", "status": "todo", "priority": "normal"}])  # wording-ok
    pg.goto(BASE + "/r/#/tasks/list")
    pg.wait_for_selector('li[data-task-id="r5-a"]', timeout=20000)
    pg.click("#tasks-rules > summary")
    pg.click("#tasks-rules .ruleGroup-addRule")
    rule = pg.locator("#tasks-rules .rule").first
    rule.locator(".rule-fields").select_option("priority")  # wording-ok
    rule.locator(".rule-operators").select_option("=")
    rule.locator(".rule-value").select_option("high")  # wording-ok
    expect(pg.locator('li[data-task-id="r5-a"]')).to_be_visible()
    expect(pg.locator('li[data-task-id="r5-b"]')).to_have_count(0)
    pg.click("#tasks-rules .ruleGroup-addRule")
    rule = pg.locator("#tasks-rules .rule").nth(1)
    rule.locator(".rule-fields").select_option("title")  # wording-ok
    rule.locator(".rule-operators").select_option("contains")  # wording-ok
    rule.locator(".rule-value").fill("R5 b")
    expect(pg.locator('li[data-task-id="r5-a"]')).to_have_count(0)
    expect(pg.locator('li[data-task-id="r5-b"]')).to_have_count(0)
    pg.select_option("#tasks-rules .ruleGroup-combinators", "or")  # wording-ok
    expect(pg.locator('li[data-task-id="r5-a"]')).to_be_visible()
    expect(pg.locator('li[data-task-id="r5-b"]')).to_be_visible()
    until(pg, "() => JSON.parse(localStorage.getItem('xo-tasks-r')).rule.combinator === 'or'")
    pg.click('[data-fk="rules-clear"]')
    expect(pg.locator('li[data-task-id="r5-a"]')).to_be_visible()
    expect(pg.locator('li[data-task-id="r5-b"]')).to_be_visible()
    pg.evaluate(CLEAN)

    # R5i: the phone shows cards in xo and C3 in Ribbon, with the Right now sheet.
    pg.evaluate(CLEAN)
    pg.evaluate(SAVE, ["r5-a", {"title": "R5 a", "status": "todo", "priority": "high"}])  # wording-ok
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.goto(BASE + "/r/#/tasks/list")
    expect(pg.locator('.task-card-list article.task-card[data-task-id="r5-a"]')).to_be_visible()
    expect(pg.locator('[data-fk="tasks-view:board"]')).to_be_visible()
    pg.evaluate("XOLook.change((s, l) => { l.kit = 'ribbon'; })")
    expect(pg.locator(".tasks-c3")).to_be_visible()
    expect(pg.locator(".do-now")).to_be_visible()
    pg.click('[data-fk="tf-summary"]')
    pg.click('[data-fk="rn-focus:low"]')
    pg.click('[data-fk="rn-show"]')
    until(pg, "() => JSON.parse(localStorage.getItem('xo-tasks-r')).focus === 'low'")
    pg.evaluate("XOLook.change((s, l) => { l.kit = 'wa'; })")
    pg.set_viewport_size({"width": 1280, "height": 900})
    pg.evaluate(CLEAN)

    b.close()

assert not errors, errors
assert not offsite, offsite
print("R5 OK")
