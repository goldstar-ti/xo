"""Browser test for the task features. Runs on an emptied database and creates its own account.

Fails on any console error.

python tests/e2e_tasks.py [base_url]
"""

import os
import re
import sys
from datetime import datetime, timedelta
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8010"
ORIGIN = urlparse(BASE).netloc
W = wording(BASE)
# A default category and place, as the owner currently words them.
TAG = W("defaults.task_tags.0")
PLACE = W("defaults.task_places.2")


def stem(key):
    """Return a wording that ends in a count, such as 'Archived ({count})', without the count."""
    return W(key).split(" (")[0]


KIT = os.environ.get("XO_KIT", "xo")
PASS = "orbit-walnut-ferry-linen-42"
TOMORROW = (datetime.now(ZoneInfo("Australia/Perth")) + timedelta(days=1)).strftime("%Y-%m-%d")
errors = []
offsite = []


def set_control(el, value):
    """Fill one form control, whichever kit built it (Web Awesome controls are custom elements)."""
    tag = el.evaluate("e => e.tagName")
    if tag.startswith("WA-"):
        if tag == "WA-CHECKBOX":
            el.evaluate("(e, v) => { e.checked = v; e.dispatchEvent(new Event('change', { bubbles: true })); }", value)
        elif tag == "WA-SELECT":
            el.evaluate(
                "(e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }", str(value)
            )
        else:
            el.locator("input, textarea").fill(str(value))
    elif isinstance(value, bool):
        el.set_checked(value)
    elif tag == "SELECT":
        el.select_option(value)
    else:
        el.fill(str(value))


def fill_form(page, values, button=W("common.save")):
    """Fills the open dialog's fields by name and presses its button."""
    dlg = page.locator("dialog[open]")
    for name, value in values.items():
        box = dlg.locator(f"#f-{name}")
        # A tabbed form hides the panels that are not open: click the tab that holds the field.
        panel = box.locator("xpath=ancestor::*[@role='tabpanel'][1]")
        if panel.count() and panel.get_attribute("hidden") is not None:
            dlg.locator(f"#{panel.get_attribute('aria-labelledby')}").click()
        set_control(box, value)
    dlg.get_by_role("button", name=button, exact=True).click()
    expect(dlg).to_have_count(0)


LOGIC_JS = """
async () => {
  const m = await import('/js/tasks.js');
  const today = '2026-11-26';
  const tags = [{ id: 'court', name: 'Court' }];
  const q = (text) => m.parseQuick(text, { today, tags, places: [], contexts: [{ id: 'phone', name: 'Phone' }] });
  const task = (id, blockedBy, status = 'todo') => m.normaliseTask({ id, blockedBy, status });
  const map = new Map([['A', task('A', ['B'])], ['B', task('B', [])], ['C', task('C', [])]]);
  const done = (ratio, i) =>
    m.normaliseTask({ status: 'done', est: 10, actual: 10 * ratio, doneAt: `2026-11-0${i}T10:00` });
  const base = m.normaliseTask({ status: 'todo', touched: '2026-10-17T10:00:00' });
  return {
    gtd: q('Call bank +phone +newctx tomorrow'),
    act: [
      m.isActionable(m.normaliseTask({}), today),
      m.isActionable(m.normaliseTask({ someday: true }), today),
      m.isActionable(m.normaliseTask({ deferUntil: '2026-11-27' }), today),
      m.isActionable(m.normaliseTask({ deferUntil: today }), today),
      m.isActionable(m.normaliseTask({ status: 'done' }), today),
    ],
    quick: q('Call lawyer tomorrow !high #court 30m'),
    friday: q('x friday').due,
    monday: q('x monday').due,
    thursday: q('x thursday').due,
    nextWeek: q('x next week').due,
    inDays: q('x in 3 days').due,
    dm: q('x 1/12').due,
    dueIso: q('x due 2026-12-24'),
    hm: q('x 1h30').est,
    newTag: q('x #newthing').newTags,
    after: m.nextRepeat({ every: 'after', n: 3 }, '', '2026-11-26'),
    week: m.nextRepeat({ every: 'week', n: 1 }, '2026-11-20', '2026-11-26'),
    month: m.nextRepeat({ every: 'month' }, '2026-01-31', '2026-01-31'),
    monthNth: m.nextRepeat({ every: 'month_nth', nth: 1, weekday: 1 }, '2026-11-26', '2026-11-26'),
    quarterNth: m.nextRepeat({ every: 'quarter_nth', nth: 1, weekday: 1 }, '2026-11-26', '2026-11-26'),
    lastFri: m.nextRepeat({ every: 'month_nth', nth: -1, weekday: 5 }, '2026-11-26', '2026-11-26'),
    none: m.nextRepeat({ every: 'none' }, '', '2026-11-26'),
    cycleBA: m.wouldCycle(map, 'B', 'A'),
    cycleCA: m.wouldCycle(map, 'C', 'A'),
    blocked: m.isBlocked(map.get('A'), map),
    pace4: m.pace([1, 2, 1, 2].map((r, i) => done(r, i + 1))).ratio,
    pace5: m.pace([1, 1, 2, 2, 2].map((r, i) => done(r, i + 1))).ratio,
    stale: m.isStale(base, { today, staleDays: 30 }),
    staleToday: m.isStale({ ...base, today }, { today, staleDays: 30 }),
    staleOff: m.isStale(base, { today, staleDays: 0 }),
    staleNone: m.isStale({ ...base, touched: '' }, { today, staleDays: 30 }),
    fz: [
      m.fuzzyScore('tsk', 'Tasks') > 0,
      m.fuzzyScore('xyz', 'Tasks'),
      m.fuzzyScore('ta', 'Tasks') > m.fuzzyScore('ta', 'Start'),
    ],
    order: [m.compareTasks(m.normaliseTask({ title: 'b', priority: 'high' }), m.normaliseTask({ title: 'a' })) < 0],
  };
}
"""

with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get("XO_CHROME", "/usr/bin/google-chrome") or None, args=["--no-sandbox"]
    )
    ctx = b.new_context(
        viewport={"width": 1400, "height": 900},
        timezone_id="Australia/Perth",
        locale="en-AU",
        reduced_motion="reduce",
    )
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

    # 1. Pure logic.
    pg.goto(BASE)
    pg.wait_for_selector("#a-name", timeout=20000)
    r = pg.evaluate(LOGIC_JS)
    quick = r["quick"]
    assert quick["title"] == "Call lawyer", quick
    assert quick["due"] == "2026-11-27", quick
    assert quick["priority"] == "high", quick
    assert quick["tags"] == ["court"], quick
    assert quick["est"] == 30, quick
    assert r["gtd"]["contexts"] == ["phone"] and r["gtd"]["newContexts"] == ["newctx"], r
    assert r["gtd"]["title"] == "Call bank" and r["gtd"]["due"] == "2026-11-27", r
    assert r["act"] == [True, False, False, True, False], r
    assert r["friday"] == "2026-11-27", r
    assert r["monday"] == "2026-11-30", r
    assert r["thursday"] == "2026-12-03", r
    assert r["nextWeek"] == "2026-11-30", r
    assert r["inDays"] == "2026-11-29", r
    assert r["dm"] == "2026-12-01", r
    assert r["dueIso"]["due"] == "2026-12-24" and r["dueIso"]["title"] == "x", r
    assert r["hm"] == 90, r
    assert r["newTag"] == ["newthing"], r
    assert r["after"] == "2026-11-29", r
    assert r["week"] == "2026-11-27", r
    assert r["month"] == "2026-02-28", r
    assert r["monthNth"] == "2026-12-07", r
    assert r["quarterNth"] == "2027-01-04", r
    assert r["lastFri"] == "2026-12-25", r
    assert r["none"] is None, r
    assert r["cycleBA"] is True and r["cycleCA"] is False, r
    assert r["blocked"] is True, r
    assert r["pace4"] == 1.5 and r["pace5"] == 2, r
    assert r["stale"] is True and r["staleToday"] is False, r
    assert r["staleOff"] is False and r["staleNone"] is False, r
    assert r["fz"] == [True, 0, True], r
    assert r["order"] == [True], r

    # 2. Account and the task form.
    set_control(pg.locator("#a-name"), "tester")
    set_control(pg.locator("#a-pass"), PASS)
    set_control(pg.locator("#a-again"), PASS)
    pg.get_by_role("button", name=W("common.create_and_open")).click()
    expect(pg.locator(".dayline")).to_be_visible(timeout=20000)
    pg.goto(f"{BASE}/#/tasks")

    def quick_add(text):
        set_control(pg.locator('[data-focus="task"]'), text)
        pg.keyboard.press("Enter")

    def open_row(title):
        pg.locator(".list li", has_text=title).locator(".row-main").first.click()
        dlg = pg.locator("dialog[open]")
        expect(dlg).to_have_count(1)
        return dlg

    quick_add(f"Plan the week !high #{TAG.lower()} 45m tomorrow")
    expect(pg.locator(".list li", has_text="Plan the week")).to_have_count(1)
    dlg = open_row("Plan the week")
    expect(dlg.get_by_role("button", name=W("forms.task.priorities.high"), exact=True)).to_have_attribute(
        "aria-pressed", "true"
    )
    cats = dlg.locator("fieldset", has_text=W("forms.task.labels.tags"))
    expect(cats.get_by_role("button", name=TAG, exact=True)).to_have_attribute("aria-pressed", "true")
    expect(dlg.locator("#f-est")).to_have_value("45")
    expect(dlg.locator("#f-due")).to_have_value(TOMORROW)
    # Tabs: six of them, Repeats prints no "false", When shows Due, the Notes tab can send a bad save back to Task.
    expect(dlg.get_by_role("tab")).to_have_count(6)
    dlg.get_by_role("tab", name=W("forms.task.tabs.when")).click()
    expect(dlg.get_by_label(W("forms.task.labels.due"))).to_be_visible()
    expect(dlg.locator(".repeat")).not_to_contain_text("false")
    title_box = dlg.locator("#f-title")
    dlg.get_by_role("tab", name=W("forms.task.tabs.task")).click()
    title_was = title_box.input_value()
    title_box.fill("")
    dlg.get_by_role("tab", name=W("forms.task.tabs.notes")).click()
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(dlg.get_by_role("tab", name=W("forms.task.tabs.task"))).to_have_attribute("aria-selected", "true")
    expect(title_box).to_be_visible()
    title_box.fill(title_was)
    dlg.get_by_role("tab", name=W("forms.task.tabs.steps")).click()
    for _ in range(2):
        dlg.get_by_role("button", name=W("forms.task.subtask_add")).click()
    texts = dlg.locator('.subtasks input[type="text"]')
    texts.nth(0).fill("Make a list")
    texts.nth(1).fill("Check the diary")
    set_control(dlg.locator('.subtasks input[type="checkbox"]').first, True)
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pg.locator("dialog[open]")).to_have_count(0)

    dlg = open_row("Plan the week")
    texts = dlg.locator('.subtasks input[type="text"]')
    expect(texts).to_have_count(2)
    expect(texts.nth(0)).to_have_value("Make a list")
    expect(texts.nth(1)).to_have_value("Check the diary")
    expect(dlg.locator('.subtasks input[type="checkbox"]').nth(0)).to_be_checked()
    expect(dlg.locator('.subtasks input[type="checkbox"]').nth(1)).not_to_be_checked()
    expect(dlg.get_by_role("tab", name=W("forms.task.tabs.steps"))).to_contain_text(W("forms.tab_filled"))

    # Repeat: the next task appears when this one is done.
    dlg.get_by_role("tab", name=W("forms.task.tabs.when")).click()
    set_control(dlg.locator("#f-repeat-every"), "after")
    set_control(dlg.locator("#f-repeat-n"), 3)
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pg.locator("dialog[open]")).to_have_count(0)
    set_control(
        pg.locator(".list li", has_text="Plan the week").locator("wa-checkbox, input[type=checkbox]").first, True
    )
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(
        W("forms.task.next_added").split(". ")[1].split(" {")[0]
    )
    expect(pg.locator(".list li", has_text="Plan the week")).to_have_count(2)
    expect(pg.locator(".list li.done", has_text="Plan the week")).to_have_count(1)

    # Waiting on another task.
    quick_add("First thing")
    quick_add("Second thing")
    expect(pg.locator(".list li", has_text="Second thing")).to_have_count(1)
    dlg = open_row("Second thing")
    dlg.get_by_role("tab", name=W("forms.task.tabs.links")).click()
    dlg.locator(".blocked select").select_option(label="First thing")
    dlg.locator(".blocked").get_by_role("button", name=W("forms.task.blocked_add"), exact=True).click()
    expect(dlg.locator(".blocked li", has_text="First thing")).to_have_count(1)
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pg.locator("dialog[open]")).to_have_count(0)
    set_control(pg.locator(".list li", has_text="First thing").locator("wa-checkbox, input[type=checkbox]").first, True)
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W("forms.task.now_ready", title="Second thing"))

    # Project is a pick list: a new name asks before it joins the list.
    quick_add("Draft the affidavit")
    dlg = open_row("Draft the affidavit")
    dlg.get_by_role("tab", name=W("forms.task.tabs.links")).click()
    dlg.locator("#f-project").fill("Court")
    dlg.locator("#f-project").press("Enter")
    expect(pg.locator("dialog[open]").last).to_contain_text(
        W("common.labels.ask", name="Court", list=W("forms.task.projects_list"))
    )
    pg.get_by_role("button", name=W("common.labels.add"), exact=True).click()
    expect(dlg.locator("#f-project")).to_have_value("Court")
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pg.locator("dialog[open]")).to_have_count(0)
    quick_add("File the motion")
    dlg = open_row("File the motion")
    dlg.get_by_role("tab", name=W("forms.task.tabs.links")).click()
    dlg.locator("#f-project").click()
    expect(dlg.get_by_role("option", name="Court")).to_have_count(1)
    dlg.get_by_role("option", name="Court").click()
    expect(dlg.locator("#f-project")).to_have_value("Court")
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pg.locator("dialog[open]")).to_have_count(0)

    # Projects view: key 4, a Court parent holds the Court tasks, Enter opens one.
    pg.locator("h1").first.click()
    pg.keyboard.press("4")
    ptree = pg.get_by_role("tree", name=W("lists.tasks.views.projects"))
    expect(ptree).to_be_visible()
    court = ptree.locator("li[aria-level='1']", has_text="Court").first
    expect(court.get_by_role("treeitem", name="File the motion")).to_be_visible()
    court.get_by_role("treeitem", name="File the motion").focus()
    pg.keyboard.press("Enter")
    expect(pg.locator("dialog[open]")).to_have_count(1)
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog[open]")).to_have_count(0)
    pg.locator("h1").first.click()
    pg.keyboard.press("1")
    expect(pg.get_by_role("tree", name=W("lists.tasks.views.projects"))).to_have_count(0)

    # Priority traffic light: the high row's dot is the danger colour, a normal row's is amber.
    def colour(token):
        return pg.evaluate(
            """(tok) => { const p = document.createElement('i'); p.style.background = `var(${tok})`;
            document.body.append(p); const c = getComputedStyle(p).backgroundColor; p.remove(); return c; }""",
            token,
        )

    def bg(loc):
        return loc.evaluate("el => getComputedStyle(el).backgroundColor")

    high_dot = pg.locator(".list li", has_text="Plan the week").locator(".prio-dot[data-prio=high]").first
    expect(high_dot).to_be_visible()
    assert bg(high_dot) == colour("--c-prio-high"), (bg(high_dot), colour("--c-prio-high"))
    dlg = open_row("Plan the week")
    high_chip = dlg.get_by_role("button", name=W("forms.task.priorities.high"), exact=True)
    assert bg(high_chip) == colour("--c-prio-high"), (bg(high_chip), colour("--c-prio-high"))
    # Priority, Categories and Where chips carry icons.
    for group in (W("forms.task.labels.priority"), W("forms.task.labels.tags")):
        chips = dlg.locator("fieldset", has_text=group).locator(".chips > *")
        assert chips.count() >= 3, group
        for i in range(chips.count()):
            expect(chips.nth(i).locator(".ico:not(.chip-tick) svg")).to_have_count(1)
    dlg.get_by_role("tab", name=W("forms.task.tabs.effort")).click()
    where = dlg.locator("fieldset", has_text=W("forms.task.labels.places")).locator(".chips > *")
    assert where.count() >= 1
    for i in range(where.count()):
        expect(where.nth(i).locator(".ico:not(.chip-tick) svg")).to_have_count(1)
    focus = dlg.locator("fieldset", has_text=W("forms.task.labels.energy")).locator(".chips > *")
    assert focus.count() == 4
    for i in range(focus.count()):
        expect(focus.nth(i).locator(".ico:not(.chip-tick) svg")).to_have_count(1)
    dlg.get_by_role("tab", name=W("forms.task.tabs.task")).click()
    dlg.get_by_role("button", name=W("common.cancel")).click()
    expect(pg.locator("dialog[open]")).to_have_count(0)

    # 3. The Tasks screen: board, table, filters, review, canvas widget.
    def view(name):
        pg.get_by_role("radiogroup", name=W("lists.tasks.view_aria")).get_by_role(
            "radio", name=name, exact=True
        ).click()

    def column(status):
        return pg.locator(f"section[data-status='{status}']")

    view(W("lists.tasks.views.board"))
    expect(pg.locator("section[data-status] h2")).to_have_count(3)
    expect(column("todo").locator("article", has_text="Second thing")).to_have_count(1)
    column("todo").locator("article", has_text="Second thing").get_by_role(
        "button", name=W("lists.tasks.row_menu", title="Second thing")
    ).click()
    pg.get_by_role("menuitem", name=W("lists.tasks.move.start"), exact=True).click()
    expect(column("doing").locator("article", has_text="Second thing")).to_have_count(1)
    column("doing").locator("article", has_text="Second thing").drag_to(column("done"))
    expect(column("done").locator("article", has_text="Second thing")).to_have_count(1)

    expect(column("todo").locator("article .prio-dot").first).to_be_visible()

    # Board and table use the whole main column; the list keeps its width.
    pg.set_viewport_size({"width": 1600, "height": 900})
    pg.wait_for_timeout(300)
    assert pg.locator(".task-board").bounding_box()["width"] > 1000
    widths = [column(s).bounding_box()["width"] for s in ("todo", "doing", "done")]
    assert max(widths) - min(widths) <= 2, widths
    pg.set_viewport_size({"width": 1280, "height": 900})

    view(W("lists.tasks.views.table"))
    pg.wait_for_timeout(300)
    assert pg.locator(".task-table").bounding_box()["width"] > 900
    pg.get_by_role(
        "button", name=W("lists.tasks.table.sort", column=W("lists.tasks.table.priority")), exact=True
    ).click()
    expect(pg.locator("tbody tr").first).to_contain_text(W("forms.task.priorities.high"))
    expect(pg.locator("tbody tr").first.locator(".prio-dot")).to_have_count(1)

    view(W("lists.tasks.views.list"))
    pg.wait_for_timeout(300)
    assert pg.locator("#view").bounding_box()["width"] <= 44 * 16 + 40, pg.locator("#view").bounding_box()
    quick_add("Third thing")
    expect(pg.locator(".list li", has_text="Third thing")).to_have_count(1)
    normal_dot = pg.locator(".list li", has_text="Third thing").locator(".prio-dot[data-prio=normal]")
    expect(normal_dot).to_have_count(1)
    assert bg(normal_dot) == colour("--c-prio-normal"), (bg(normal_dot), colour("--c-prio-normal"))

    def rgb(c):
        # Computed colours come back as oklch(); a 1px canvas turns one into sRGB.
        return pg.evaluate(
            """(c) => { const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
            x.fillStyle = c; x.fillRect(0, 0, 1, 1);
            return Array.from(x.getImageData(0, 0, 1, 1).data).slice(0, 3); }""",
            c,
        )

    hr, hg, hb = rgb(bg(high_dot))
    assert hr > hg and hr > hb, bg(high_dot)
    pg.evaluate("document.body.insertAdjacentHTML('beforeend', '<i id=probe-low class=prio-dot data-prio=low></i>')")
    low = bg(pg.locator("#probe-low"))
    pg.evaluate("document.getElementById('probe-low').remove()")
    assert low == colour("--c-prio-low"), (low, colour("--c-prio-low"))
    lr, lg, lb = rgb(low)
    assert lg > lr and lg > lb, (low, lr, lg, lb)
    # The filters sit on one row, with icons and counts.
    pg.set_viewport_size({"width": 1920, "height": 900})
    pg.wait_for_timeout(300)
    cats_group = pg.get_by_role("group", name=W("lists.tasks.filter.tags"))
    tops = pg.locator(".task-filters > .tf-group").evaluate_all("e => e.map(x => x.getBoundingClientRect().top)")
    assert len(tops) == 3 and max(tops) - min(tops) <= 8, tops
    pg.set_viewport_size({"width": 1280, "height": 900})
    pg.wait_for_timeout(300)
    chip_boxes = cats_group.locator(".chips > *").evaluate_all(
        "e => e.map(x => { const r = x.getBoundingClientRect(); return [r.top, r.height]; })"
    )
    assert chip_boxes[-1][0] - chip_boxes[0][0] < 2.5 * chip_boxes[0][1], chip_boxes
    home = cats_group.get_by_role("button", name=re.compile("^" + re.escape(TAG)))
    expect(home.locator(".ico")).to_have_count(1)
    expect(home.locator(".tf-count")).to_have_text(re.compile(r"^\d+$"))
    open_home = int(home.locator(".tf-count").inner_text())
    assert open_home >= 1, open_home
    expect(
        cats_group.get_by_role("button", name=re.compile("^" + re.escape(W("lists.tasks.filter.all"))))
    ).to_have_attribute("aria-pressed", "true")
    home.click()
    expect(pg.locator(".list li:not(.done)", has_text="Plan the week")).to_have_count(1)
    expect(pg.locator(".list li", has_text="Third thing")).to_have_count(0)
    expect(pg.locator(".list li:not(.done)")).to_have_count(open_home)
    expect(pg.get_by_text(W("lists.tasks.filter.hidden", count="").strip())).to_be_visible()
    cats_group.get_by_role("button", name=re.compile("^" + re.escape(W("lists.tasks.filter.all")))).click()
    expect(pg.locator(".list li", has_text="Third thing")).to_have_count(1)
    expect(home).to_have_attribute("aria-pressed", "false")
    # Where: Phone filters, Anywhere clears.
    where = pg.get_by_role("radiogroup", name=W("lists.tasks.filter.places"))
    where.get_by_role("radio", name=PLACE, exact=True).click()
    expect(where.get_by_role("radio", name=PLACE, exact=True)).to_be_checked()
    where.get_by_role("radio", name=W("lists.tasks.filter.anywhere"), exact=True).click()
    expect(where.get_by_role("radio", name=W("lists.tasks.filter.anywhere"), exact=True)).to_be_checked()
    expect(pg.locator(".list li", has_text="Third thing")).to_have_count(1)
    # A category's own icon: pick star in Manage, and the filter chip and a tagged row show it.
    pg.get_by_role("button", name=W("lists.tasks.screen_menu")).click()
    pg.get_by_role("menuitem", name=W("lists.tasks.manage"), exact=True).evaluate("el => el.click()")
    pg.get_by_role("button", name=W("lists.tasks.manage_icon", name=TAG)).first.click()
    pg.locator(".icon-pop #ip-search").fill("star")
    pg.locator(".icon-pop .ip-grid [data-name='star']").first.click()
    pg.keyboard.press("Escape")
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog[open]")).to_have_count(0)
    expect(home.locator(".ico").first).to_have_attribute("data-icon", re.compile("star$"))
    expect(pg.locator(".list li", has_text="Plan the week").locator(".meta-ico .ico").first).to_have_attribute(
        "data-icon", re.compile("star$")
    )
    # A tag hidden through its list: gone from the category chips, still named on a task that holds it.
    hidden = W("defaults.task_tags.3")
    pg.evaluate(
        """async (id) => {
          const store = await import('/js/store.js');
          await store.save('task', 'e2e-hidden-tag', {
            title: 'Hidden tag task', est: 30, done: false, status: 'todo', tags: [id],
          });
        }""",
        hidden.lower(),
    )
    expect(pg.locator(".list li", has_text="Hidden tag task").locator(".meta-ico", has_text=hidden)).to_have_count(1)
    pg.get_by_role("button", name=W("lists.tasks.screen_menu")).click()
    pg.get_by_role("menuitem", name=W("lists.tasks.manage"), exact=True).evaluate("el => el.click()")
    pg.get_by_role("button", name=W("settings.lookups.edit_list")).first.click()
    editor = pg.locator(".lookup-table[data-lkp='task_tag']")
    expect(editor).to_have_count(1)
    editor.locator("tbody tr").nth(3).get_by_role("checkbox", name=W("settings.lookups.col_active")).uncheck()
    for _ in range(40):
        seen = pg.evaluate(
            """async () => {
              const d = await import('/js/taskdata.js');
              return [d.taskMeta().tags.length, d.taskMetaAll().tags.length];
            }"""
        )
        if seen[0] + 1 == seen[1]:
            break
        pg.wait_for_timeout(250)
    assert seen[0] + 1 == seen[1], seen
    for _ in range(4):
        if not pg.locator("dialog[open]").count():
            break
        pg.locator("dialog[open]").last.get_by_role("button", name=W("common.close"), exact=True).click()
        pg.wait_for_timeout(300)
    expect(pg.locator("dialog[open]")).to_have_count(0)
    expect(pg.locator(".list li", has_text="Hidden tag task").locator(".meta-ico", has_text=hidden)).to_have_count(1)
    assert hidden not in pg.evaluate("async () => (await import('/js/taskdata.js')).taskMeta().tags.map((x) => x.name)")
    pg.evaluate(
        """async () => {
          const store = await import('/js/store.js');
          const lkp = await import('/js/lkp.js');
          await lkp.saveRows('task_tag', lkp.rows('task_tag', { all: true }).map((r) => ({ ...r, active: true })));
          await store.remove('e2e-hidden-tag');
        }"""
    )
    # Focus: Low hides a full-focus task.
    focus = pg.get_by_role("radiogroup", name=W("lists.tasks.filter.focus"))
    focus.get_by_role("radio", name=W("lists.tasks.filter.focus_low"), exact=True).click()
    expect(pg.locator(".list li:not(.done)", has_text="Plan the week")).to_have_count(1)
    focus.get_by_role("radio", name=W("lists.tasks.filter.focus_any"), exact=True).click()
    pg.evaluate(
        """async () => {
          const store = await import('/js/store.js');
          await store.save('task', 'e2e-fullfocus', {
            title: 'Deep work block', est: 30, done: false, status: 'todo', energy: 'high',
          });
        }"""
    )
    pg.reload()
    expect(pg.locator(".list li", has_text="Deep work block")).to_have_count(1)
    pg.get_by_role("radiogroup", name=W("lists.tasks.filter.focus")).get_by_role(
        "radio", name=W("lists.tasks.filter.focus_low"), exact=True
    ).click()
    expect(pg.locator(".list li", has_text="Deep work block")).to_have_count(0)
    pg.get_by_role("radiogroup", name=W("lists.tasks.filter.focus")).get_by_role(
        "radio", name=W("lists.tasks.filter.focus_any"), exact=True
    ).click()
    expect(pg.locator(".list li", has_text="Deep work block")).to_have_count(1)
    pg.evaluate("async () => (await import('/js/store.js')).remove('e2e-fullfocus')")
    expect(pg.locator(".list li", has_text="Deep work block")).to_have_count(0)

    # A task left untouched for 40 days turns up in the review.
    pg.evaluate(
        """async () => {
          const store = await import('/js/store.js');
          const touched = new Date(Date.now() - 40 * 86400000).toISOString();
          await store.save('task', 'e2e-old', { title: 'Old idea', est: 30, done: false, status: 'todo', touched });
        }"""
    )
    pg.reload()
    pg.wait_for_selector(".dayline, .page-head", timeout=20000)
    pg.locator("summary", has_text=stem("lists.tasks.review")).click()
    row = pg.locator(".list li", has_text="Old idea")
    expect(row).to_have_count(1)
    row.get_by_role("button", name=W("lists.tasks.row_menu", title="Old idea")).click()
    pg.get_by_role("menuitem", name=W("lists.tasks.archive"), exact=True).evaluate("el => el.click()")
    pg.locator("summary", has_text=W("lists.tasks.archived", count=1)).click()
    expect(pg.locator(".list li", has_text="Old idea")).to_have_count(1)
    pg.locator(".list li", has_text="Old idea").get_by_role("button", name=W("lists.tasks.restore"), exact=True).click()
    expect(pg.locator("summary", has_text=stem("lists.tasks.archived"))).to_have_count(0)

    pg.goto(f"{BASE}/#/canvas")
    pg.wait_for_selector(".xo-canvas .xo-board", timeout=20000)
    pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
    pg.locator("dialog.xo-pop[open]").get_by_role("button", name=W("common.expand_all")).click()
    pg.locator("dialog.xo-pop[open] li[data-widget='tasks-board'] > .tree-row").click()
    pg.locator("dialog.xo-pop[open]").get_by_role("button", name=W("common.close"), exact=True).click()
    expect(
        pg.locator(".xo-board [data-widget='tasks-board'] h2", has_text=W("lists.tasks.columns.todo")).first
    ).to_be_visible()

    # 4. Time blocks, the close-the-day step and pacing.
    pg.goto(f"{BASE}/#/tasks")
    pg.wait_for_selector(".list", timeout=20000)
    plan = pg.locator(".list li:not(.done)", has_text="Plan the week")
    plan.get_by_role("button", name=W("lists.tasks.pick"), exact=True).click()
    expect(plan.get_by_role("button", name=W("lists.tasks.today"), exact=True)).to_be_visible()
    dlg = open_row("Plan the week")
    dlg.get_by_role("tab", name=W("forms.task.tabs.when")).click()
    set_control(dlg.locator("#f-at"), "23:58")
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pg.locator("dialog[open]")).to_have_count(0)
    dlg = open_row("Plan the week")
    expect(dlg.locator("#f-at")).to_have_value("23:58")
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog[open]")).to_have_count(0)
    pg.goto(f"{BASE}/#/today")
    pg.wait_for_selector(".dayline", timeout=20000)
    expect(pg.locator(".dayline li.k-task", has_text="Plan the week")).to_have_count(1)
    expect(pg.get_by_text(W("today.three.needs", duration="").strip())).to_be_visible()

    pg.goto(f"{BASE}/#/checkin/evening")
    expect(pg.get_by_role("heading", name=W("checkin.shutdown.heading"))).to_be_visible()
    pg.get_by_role("button", name=W("checkin.shutdown.carry"), exact=True).click()
    pg.goto(f"{BASE}/#/tasks")
    pg.wait_for_selector(".list", timeout=20000)
    row = pg.locator(".list li:not(.done)", has_text="Plan the week")
    expect(row.get_by_role("button", name=W("lists.tasks.tomorrow"), exact=True)).to_be_visible()

    pg.goto(f"{BASE}/#/checkin/evening")
    expect(pg.get_by_role("heading", name=W("checkin.shutdown.actual_heading"))).to_be_visible()
    actual = pg.locator(".shutdown li", has_text="First thing")
    expect(actual).to_have_count(1)
    actual.get_by_role("button").first.click()
    expect(pg.locator(".shutdown li", has_text="First thing")).to_have_count(0)
    pg.goto(f"{BASE}/#/tasks")
    pg.wait_for_selector(".list", timeout=20000)
    pg.locator("summary", has_text=stem("lists.tasks.done")).first.click()
    dlg = open_row("First thing")
    assert dlg.locator("#f-actual").evaluate("e => String(e.value || e.querySelector('input')?.value)") != "0"
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pg.locator("dialog[open]")).to_have_count(0)

    pg.goto(f"{BASE}/#/settings")
    expect(pg.get_by_text(W("settings.tasks.pace_none").split(" until")[0])).to_be_visible()

    # 5. Command palette and keyboard shortcuts.
    pg.goto(f"{BASE}/#/today")
    pg.wait_for_selector(".dayline", timeout=20000)
    pg.keyboard.press("Control+k")
    dlg = pg.locator("dialog[open]")
    expect(dlg.get_by_role("combobox")).to_be_visible()
    expect(pg.locator("dialog.xo-pop[open]")).to_have_count(1)
    expect(pg.locator("dialog:modal")).to_have_count(0)
    pg.keyboard.press("ArrowDown")
    pg.keyboard.press("ArrowDown")
    third = pg.locator("#pal-list li[role=option]").nth(2)
    expect(third).to_have_attribute("aria-selected", "true")
    assert third.evaluate("e => getComputedStyle(e).backgroundColor") not in ("rgba(0, 0, 0, 0)", "transparent")
    pg.keyboard.type("board")
    pg.keyboard.press("Enter")
    expect(pg.locator("dialog[open]")).to_have_count(0)
    expect(pg.locator("section[data-status]")).to_have_count(3)
    assert pg.evaluate("location.hash") == "#/tasks/board"

    pg.keyboard.press("Control+k")
    expect(pg.locator("dialog[open]").get_by_role("combobox")).to_be_visible()
    pg.keyboard.type("Buy stamps tomorrow")
    # Text that matches no command is offered as a capture first, then as a task.
    pg.keyboard.press("ArrowDown")
    pg.keyboard.press("Enter")
    view(W("lists.tasks.views.list"))
    expect(pg.locator(".list li", has_text="Buy stamps")).to_have_count(1)
    expect(pg.locator(".list li", has_text="Buy stamps")).to_contain_text(
        W("lists.tasks.due", when=W("common.rel.tomorrow"))
    )

    pg.locator("h1").first.click()
    pg.keyboard.press("j")
    first_id = pg.evaluate("document.activeElement.dataset.taskId")
    assert first_id, first_id
    was_done = pg.evaluate("document.activeElement.classList.contains('done')")
    pg.keyboard.press("x")
    row5 = pg.locator(f'li[data-task-id="{first_id}"]')
    if was_done:
        expect(row5).not_to_have_class(re.compile(r"\bdone\b"))
    else:
        expect(row5).to_have_class(re.compile(r"\bdone\b"))

    # Cards style: desktop List view shows a card grid, and the choice survives a reload.
    pg.set_viewport_size({"width": 1280, "height": 900})
    style = pg.get_by_role("radiogroup", name=W("lists.tasks.style"))
    style.get_by_role("radio", name=W("lists.tasks.style_cards"), exact=True).click()
    expect(pg.locator(".task-card-grid .task-card").first).to_be_visible()
    pg.reload()
    expect(pg.locator(".task-card-grid .task-card").first).to_be_visible()
    style = pg.get_by_role("radiogroup", name=W("lists.tasks.style"))
    style.get_by_role("radio", name=W("lists.tasks.style_rows"), exact=True).click()
    expect(pg.locator(".task-card-grid")).to_have_count(0)

    # Right-click a task row: the menu shows, and Duplicate adds a task.
    rows = pg.locator("li[data-task-id]")
    before = rows.count()
    rows.first.click(button="right")
    menu = pg.locator("[role=menu]")
    expect(menu).to_be_visible()
    menu.get_by_role("menuitem", name=W("common.menu.duplicate")).click()
    expect(rows).to_have_count(before + 1)
    expect(pg.locator("li[data-task-id]", has_text=W("common.menu.copy_suffix").strip()).first).to_be_visible()

    pg.locator("h1").first.click()
    pg.keyboard.press("?")
    expect(pg.get_by_role("heading", name=W("palette.shortcuts_heading"))).to_be_visible()
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog[open]")).to_have_count(0)

    # GTD fields: a context from quick-add, a hidden-until task and a chase reminder.
    pg.goto(f"{BASE}/#/tasks")
    quick_add("Call bank +phone")
    expect(pg.locator(".list li", has_text="Call bank")).to_have_count(1)
    ctxs = pg.evaluate(
        "async () => { const s = await import('/js/store.js'); "
        "return s.byKind('task').filter((i) => i.data.title === 'Call bank').map((i) => i.data.contexts); }"
    )
    assert ctxs == [["phone"]], ctxs
    puts = []
    pg.on(
        "request",
        lambda rq: puts.append(rq.post_data or "") if rq.method == "PUT" and "/api/items/" in rq.url else None,
    )
    pg.evaluate(
        "async (day) => { const d = await import('/js/taskdata.js'); const t = await import('/js/tasks.js');"
        "await d.saveTask('gtd-hidden', { ...t.normaliseTask({}), title: 'Hidden later', deferUntil: day });"
        "await d.saveTask('gtd-chase', { ...t.normaliseTask({}), title: 'Chase the plumber',"
        " waiting: { who: 'Plumber', since: day, chase: day } }); }",
        TOMORROW,
    )
    pg.goto(f"{BASE}/#/tasks")
    expect(pg.locator(".list li", has_text="Chase the plumber")).to_have_count(1)
    expect(pg.locator(".list li", has_text="Hidden later")).to_have_count(0)
    chase = [x for x in puts if "Chase the plumber" in x]
    assert chase and '"waiting"' in chase[-1] and "Plumber" in chase[-1], chase

    # Inbox: capture with the header button, with `i` and from the palette, then process one entry into a task.
    inbox_count = "async () => (await import('/js/store.js')).byKind('inbox').length"
    pg.goto(f"{BASE}/#/today")
    pg.wait_for_selector(".dayline", timeout=20000)
    pg.locator(".capture-btn:visible").first.click()
    pop = pg.locator("dialog[data-capture]")
    pop.get_by_role("textbox").fill("First thought")
    pop.get_by_role("textbox").press("Enter")
    expect(pg.locator("dialog[data-capture]")).to_have_count(0)
    pg.wait_for_function(f"({inbox_count})().then((n) => n === 1)")
    pg.locator("h1").first.click()
    pg.keyboard.press("i")
    pop = pg.locator("dialog[data-capture]")
    expect(pop).to_be_visible()
    pop.get_by_role("textbox").fill("Second thought")
    pop.get_by_role("textbox").press("Enter")
    pg.wait_for_function(f"({inbox_count})().then((n) => n === 2)")
    pg.keyboard.press("Control+k")
    expect(pg.locator("dialog[open]").get_by_role("combobox")).to_be_visible()
    pg.keyboard.type("zzqq third thought")
    pg.keyboard.press("Enter")
    pg.wait_for_function(f"({inbox_count})().then((n) => n === 3)")
    texts = pg.evaluate(
        "async () => (await import('/js/views/inbox.js')).inboxList().map((e) => e.text + '|' + e.source)"
    )
    assert "zzqq third thought|palette" in texts and "First thought|capture" in texts, texts
    pg.evaluate(
        "async () => { const s = await import('/js/store.js'); "
        "await s.removeMany(s.byKind('inbox').map((i) => i.id)); }"
    )
    pg.evaluate("async () => (await import('/js/views/inbox.js')).captureText('Ring dentist +phone', 'capture')")
    pg.goto(f"{BASE}/#/inbox")
    row = pg.locator("li[data-inbox-id]", has_text="Ring dentist")
    expect(row).to_have_count(1)
    row.get_by_role("button", name=W("inbox.process"), exact=True).click()
    pg.get_by_role("button", name=W("inbox.to.task"), exact=True).click()
    dlg = pg.locator("dialog[open]")
    expect(dlg).to_be_visible()
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pg.locator("dialog[open]")).to_have_count(0)
    pg.wait_for_function(f"({inbox_count})().then((n) => n === 0)")
    expect(pg.get_by_text(W("inbox.empty_done"))).to_be_visible()
    ctxs = pg.evaluate(
        "async () => { const s = await import('/js/store.js'); "
        "return s.byKind('task').filter((i) => i.data.title === 'Ring dentist').map((i) => i.data.contexts); }"
    )
    assert ctxs == [["phone"]], ctxs

    # GTD views: key 6 shows Waiting for (by who), key 7 Someday with Make active, the Deferred chip a hidden task.
    pg.evaluate(
        "async () => { const d = await import('/js/taskdata.js'); const u = await import('/js/util.js');"
        " const day = u.today(); const later = u.addDays(day, 5);"
        " await d.quickTask('zzgtd waiting task', { waiting: { who: 'Pat', since: day, chase: day } });"
        " await d.quickTask('zzgtd parked task', { someday: true });"
        " await d.quickTask('zzgtd deferred task', { deferUntil: later }); }"
    )
    pg.goto(f"{BASE}/#/tasks")
    pg.wait_for_selector("[data-tasks]")
    expect(pg.get_by_text("zzgtd waiting task")).to_have_count(1)
    expect(pg.get_by_text("zzgtd parked task")).to_have_count(0)
    expect(pg.get_by_text("zzgtd deferred task")).to_have_count(0)
    pg.keyboard.press("6")
    expect(pg.locator("section[data-who='Pat']")).to_be_visible()
    expect(pg.locator("section[data-who='Pat']").get_by_text("zzgtd waiting task")).to_be_visible()
    pg.keyboard.press("7")
    expect(pg.get_by_text("zzgtd parked task")).to_be_visible()
    pg.get_by_role("button", name=W("lists.tasks.make_active"), exact=True).first.click()
    expect(pg.get_by_text("zzgtd parked task")).to_have_count(0)
    pg.keyboard.press("5")
    expect(pg.get_by_text(W("inbox.empty"))).to_be_visible()
    pg.keyboard.press("1")
    expect(pg.get_by_text("zzgtd parked task")).to_be_visible()
    pg.locator("[data-filter='deferred']").first.click()
    expect(pg.get_by_text("zzgtd deferred task")).to_be_visible()
    expect(pg.get_by_text("zzgtd parked task")).to_have_count(0)
    pg.locator("[data-filter='deferred']").first.click()
    expect(pg.get_by_text("zzgtd deferred task")).to_have_count(0)

    # Today: three status tiles, an overdue task tints the Tasks tile, and the Add a task card opens the form.
    pg.evaluate(
        "async () => { const d = await import('/js/taskdata.js'); const u = await import('/js/util.js');"
        " await d.quickTask('zzkpi overdue task', { due: u.addDays(u.today(), -2) }); }"
    )
    pg.goto(f"{BASE}/#/today")
    pg.wait_for_selector(".kpi-tiles", timeout=20000)
    expect(pg.locator(".kpi")).to_have_count(3)
    expect(pg.locator(".kpi[data-kpi='tasks']")).to_have_attribute("data-tone", re.compile("mid|bad"))
    pg.locator(".launch-card[data-launch='task']").click()
    expect(pg.locator("dialog[open]")).to_be_visible()
    pg.keyboard.press("Escape")

    # Tasks on the phone: design C3 in the Ribbon kit, design B in the others.
    pg.evaluate("k => window.XOLook.change((s, look) => { look.kit = k; look.phoneTop = 'show'; })", KIT)
    assert pg.evaluate("document.documentElement.dataset.kit") == KIT
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.goto(f"{BASE}/#/tasks")
    if KIT == "ribbon":
        pg.wait_for_selector(".tf-summary", timeout=20000)
        expect(pg.locator(".tf-phone")).to_have_count(0)
        expect(pg.locator(".do-now")).to_contain_text(W("lists.tasks.phone.do_now"))
        expect(pg.locator(".three-slots li")).to_have_count(3)
        expect(pg.locator(".tasks-c3 details.xo-disc").first).to_be_visible()
        expect(pg.locator(".fab")).to_be_visible()
        pg.locator(".tf-summary").click()
        sheet = pg.locator("dialog.rn-sheet")
        expect(sheet).to_be_visible()
        expect(sheet).to_contain_text(W("lists.tasks.phone.focus_now"))
        sheet.get_by_role("radio", name=PLACE, exact=True).click()
        sheet.locator(".rn-show").click()
        expect(pg.locator("dialog.rn-sheet")).to_have_count(0)
        expect(pg.locator(".tf-summary")).to_contain_text(PLACE)
        pg.locator(".tf-summary").click()
        pg.locator("dialog.rn-sheet").get_by_role("button", name=W("lists.tasks.phone.clear"), exact=True).click()
        expect(pg.locator(".tf-summary")).not_to_contain_text(PLACE)
        assert pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Tasks scrolls sideways"
    else:
        pg.wait_for_selector(".tf-phone", timeout=20000)
        expect(pg.locator(".tf-summary")).to_have_count(0)
    pg.set_viewport_size({"width": 1280, "height": 900})

    b.close()

assert not errors, errors
assert not offsite, offsite
print("e2e_tasks: ok")
