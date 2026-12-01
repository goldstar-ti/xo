"""Browser test for the Tracker screen.

Covers projects, items, the list, details, board, reports, keys, project lists, Today and the
tracker widgets.

Run after tests/e2e.py, against the same database (it signs in to the account that test created).
Fails on any console error (a missing text key logs one) and on any request that leaves the origin.

python tests/e2e_tracker.py [base_url] [screenshot_dir]
"""

import os
import sys
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8010"
SHOTS = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/xo-shots")
SHOTS.mkdir(parents=True, exist_ok=True)
ORIGIN = urlparse(BASE).netloc
W = wording(BASE)
# Default pick list values, as the owner currently words them in tracker.yaml.
NEW, DOING, TESTING, VERIFIED = (W(f"tracker.default_lists.status.{i}.v") for i in (0, 1, 2, 5))
BLOCKS, BLOCKED_BY = W("tracker.default_lists.link.0.v"), W("tracker.default_lists.link.0.inverse")
HIGH = W("tracker.default_lists.priority.0")
errors = []
offsite = []
yesterday = (date.today() - timedelta(days=1)).isoformat()
in_three = (date.today() + timedelta(days=3)).isoformat()


def dialog(pg):
    """The open dialog."""
    return pg.locator("dialog[open]")


def new_item(pg, title, due=""):
    """Creates an item in the current project through New item."""
    pg.get_by_role("button", name=W("tracker.new_item")).click()
    dialog(pg).locator("#f-title").fill(title)
    if due:
        dialog(pg).locator("#f-due").fill(due)
    dialog(pg).get_by_role("button", name=W("tracker.item.create")).click()
    expect(dialog(pg)).to_have_count(0)


with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get("XO_CHROME", "/usr/bin/google-chrome") or None, args=["--no-sandbox"]
    )
    ctx = b.new_context(viewport={"width": 1400, "height": 900}, timezone_id="Australia/Perth", locale="en-AU")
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

    # The Tracker screen starts with no projects.
    pg.locator(".side").get_by_role("link", name=W("app.nav.tracker")).click()
    expect(pg.locator("h1")).to_have_text(W("tracker.heading"))
    expect(pg.get_by_text(W("tracker.no_projects"))).to_be_visible()

    # A project; a bad key is refused first.
    pg.get_by_role("button", name=W("tracker.new_project")).click()
    dialog(pg).locator("#f-name").fill("Home office")
    dialog(pg).locator("#f-key").fill("9X")
    dialog(pg).get_by_role("button", name=W("tracker.project.create")).click()
    expect(dialog(pg).locator(".form-error")).to_contain_text(W("tracker.project.key_bad"))
    dialog(pg).locator("#f-key").fill("HO")
    dialog(pg).get_by_role("button", name=W("tracker.project.create")).click()
    projects = pg.get_by_role("tree", name=W("tracker.tree_aria"))
    expect(projects.get_by_role("treeitem", name="Home office", exact=True)).to_have_attribute("aria-selected", "true")

    # Items: the first is overdue, the second due in three days.
    new_item(pg, "Fix the printer", yesterday)
    detail = pg.get_by_role("complementary", name=W("tracker.detail_aria"))
    expect(detail.locator("[data-focus='title']")).to_have_value("Fix the printer")
    expect(detail).to_contain_text("HO-1")
    assert pg.evaluate("location.hash") == "#/tracker/HO-1"
    new_item(pg, "Order toner", in_three)
    expect(detail).to_contain_text("HO-2")

    # Fields, labels, checklist, comment, link.
    detail.locator("[data-field='status']").select_option(DOING)
    expect(detail).to_contain_text(
        W("tracker.events.changed", field=W("tracker.fields.status"), **{"from": NEW}, to=DOING)
    )
    lab = detail.locator("#tr-f-labels")
    lab.fill("hardware")
    lab.press("Enter")
    pg.get_by_role("button", name=W("common.labels.add"), exact=True).click()
    expect(detail.get_by_role("button", name=W("common.labels.remove", name="hardware"))).to_have_count(1)
    lab.fill("Urgent")
    lab.press("Enter")
    expect(pg.locator("dialog[open]")).to_contain_text(
        W("common.labels.ask", name="urgent", list=W("tracker.detail.labels_list"))
    )
    pg.get_by_role("button", name=W("common.labels.once")).click()
    expect(detail.get_by_role("button", name=W("common.labels.remove", name="urgent"))).to_have_count(1)
    step = detail.locator("[data-focus='check']")
    step.fill("Check the cartridge model")
    step.press("Enter")
    expect(detail).to_contain_text(W("tracker.detail.checklist_n", done=0, all=1))
    step = detail.locator("[data-focus='check']")
    step.fill("Place the order")
    step.press("Enter")
    expect(detail).to_contain_text(W("tracker.detail.checklist_n", done=0, all=2))
    detail.get_by_role("checkbox", name="Check the cartridge model").check()
    expect(detail).to_contain_text(W("tracker.detail.checklist_n", done=1, all=2))
    detail.locator("[data-focus='comment']").fill("Asked for a quote.")
    detail.get_by_role("button", name=W("tracker.detail.comment_save")).click()
    expect(detail).to_contain_text("Asked for a quote.")
    detail.get_by_label(W("tracker.detail.link_type")).select_option(BLOCKS)
    detail.get_by_label(W("tracker.detail.link_target")).fill("HO-1")
    detail.get_by_role("button", name=W("tracker.detail.link_add")).click()
    expect(detail).to_contain_text("HO-1 Fix the printer")
    # The other end shows the inverse.
    detail.get_by_role("button", name="HO-1 Fix the printer").click()
    expect(detail).to_contain_text(BLOCKED_BY)
    expect(detail).to_contain_text("HO-2 Order toner")

    # List: both open items; the overdue due date is marked; search narrows it.
    detail.get_by_role("button", name=W("tracker.detail.back")).click()
    rows = pg.locator(f"table[aria-label='{W('tracker.list.table_aria')}'] tbody tr")
    expect(rows).to_have_count(2)
    expect(rows.filter(has_text="Fix the printer").locator("td.tw\\:text-danger")).to_have_count(1)
    pg.locator("[data-focus='search']").fill("toner")
    expect(rows).to_have_count(1)
    pg.locator("[data-focus='search']").fill("")
    expect(rows).to_have_count(2)
    pg.get_by_label(W("tracker.list.view")).select_option("overdue")
    expect(rows).to_have_count(1)
    pg.get_by_role("button", name=W("tracker.list.save_view")).click()
    dialog(pg).locator("#f-name").fill("Late ones")
    dialog(pg).get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pg.get_by_label(W("tracker.list.view")).locator("option", has_text="Late ones")).to_have_count(1)
    pg.get_by_role("button", name=W("tracker.list.clear")).click()
    expect(rows).to_have_count(2)

    # Bulk: tick both, set priority high.
    pg.get_by_role("checkbox", name=W("tracker.list.tick", ref="HO-1")).check()
    pg.get_by_role("checkbox", name=W("tracker.list.tick", ref="HO-2")).check()
    pg.get_by_label(W("tracker.bulk.set.priority")).select_option(HIGH)
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W("tracker.bulk.done", n=2))
    expect(rows.filter(has_text=HIGH)).to_have_count(2)

    # Keys: j opens the first row, j again the next, ? lists the keys.
    pg.locator("h1").click()
    pg.keyboard.press("j")
    expect(detail).to_be_visible()
    first = detail.locator("[data-focus='title']").input_value()
    pg.locator("h1").click()
    pg.keyboard.press("j")
    expect(detail.locator("[data-focus='title']")).not_to_have_value(first)
    pg.locator("h1").click()
    pg.keyboard.press("?")
    expect(dialog(pg)).to_contain_text(W("tracker.keys.title"))
    dialog(pg).get_by_role("button", name=W("common.close")).click()
    pg.keyboard.press("Escape")

    # Board: a column per status; dragging a card changes its status.
    pg.get_by_role("tab", name=W("tracker.tabs.board")).click()
    board = pg.get_by_role("list", name=W("tracker.board.aria"))
    expect(board.locator(f"[data-status='{TESTING}']")).to_be_visible()
    card = board.locator("[data-id]", has_text="Order toner")
    card.drag_to(board.locator(f"[data-status='{TESTING}']"))
    expect(board.locator(f"[data-status='{TESTING}'] [data-id]", has_text="Order toner")).to_have_count(1)
    pg.screenshot(path=SHOTS / "tracker-board.png")

    # Needs test: Passed moves it to verified, which closes it.
    pg.get_by_role("tab", name=W("tracker.tabs.needs-test")).click()
    expect(pg.locator("article", has_text="Order toner")).to_be_visible()
    pg.get_by_role("button", name=W("tracker.needs_test.pass")).click()
    expect(pg.get_by_text(W("tracker.needs_test.empty"))).to_be_visible()

    # Pivot: a count opens the List with that filter.
    pg.get_by_role("tab", name=W("tracker.tabs.pivot")).click()
    pivot = pg.get_by_role("table", name=W("tracker.pivot.table_aria"))
    expect(pivot).to_contain_text(VERIFIED)
    pivot.locator("tr", has_text=VERIFIED).get_by_role("button").first.click()
    expect(pg.get_by_role("tab", name=W("tracker.tabs.list"))).to_have_attribute("aria-selected", "true")
    expect(rows).to_have_count(1)
    pg.get_by_role("button", name=W("tracker.list.clear")).click()

    # History and Activity.
    pg.get_by_role("tab", name=W("tracker.tabs.history")).click()
    expect(pg.locator(".tr")).to_contain_text(
        W("tracker.events.changed", field=W("tracker.fields.status"), **{"from": TESTING}, to=VERIFIED)
    )
    pg.get_by_role("tab", name=W("tracker.tabs.activity")).click()
    expect(pg.get_by_role("table", name=W("tracker.activity.table_aria"))).to_be_visible()
    expect(pg.locator(".tr")).to_contain_text(W("tracker.activity.open_now", n=1, overdue=1))
    pg.get_by_role("tab", name=W("tracker.tabs.handover")).click()
    expect(pg.get_by_text(W("tracker.handover.empty"))).to_be_visible()

    # Project settings: rename a status; the item using it follows.
    pg.get_by_role("tab", name=W("tracker.tabs.list")).click()
    pg.get_by_role("button", name=W("tracker.project_settings")).click()
    dialog(pg).locator("summary", has_text=W("tracker.lists.names.status")).click()
    dialog(pg).get_by_label(W("tracker.lists.value", list=W("tracker.lists.names.status"), n=1)).fill("to do")
    dialog(pg).get_by_label(W("tracker.lists.value", list=W("tracker.lists.names.status"), n=1)).press("Tab")
    dialog(pg).get_by_role("button", name=W("common.save"), exact=True).click()
    expect(dialog(pg)).to_have_count(0)
    expect(rows.filter(has_text="Fix the printer")).to_contain_text("to do")

    # A second project with its own key; All projects shows both.
    pg.get_by_role("button", name=W("tracker.new_project")).click()
    dialog(pg).locator("#f-name").fill("Garden")
    dialog(pg).locator("#f-key").fill("GA")
    dialog(pg).get_by_role("button", name=W("tracker.project.create")).click()
    new_item(pg, "Prune the lemon tree")
    expect(detail).to_contain_text("GA-1")
    # The labels from the first project are not offered here.
    detail.locator("#tr-f-labels").click()
    expect(detail.locator(".combo-list li")).to_have_count(0)
    detail.locator("#tr-f-labels").press("Escape")
    detail.get_by_role("button", name=W("tracker.detail.back")).click()
    projects.get_by_role("treeitem", name=W("tracker.all_projects"), exact=True).click()
    pg.get_by_role("checkbox", name=W("tracker.list.open_only")).uncheck()
    expect(rows).to_have_count(3)
    pg.screenshot(path=SHOTS / "tracker-list.png")

    # A reference in the address opens the item.
    pg.goto(f"{BASE}/#/tracker/HO-1")
    expect(detail.locator("[data-focus='title']")).to_have_value("Fix the printer")

    # Today lists the overdue tracker item under Coming up.
    pg.locator(".side").get_by_role("link", name=W("app.nav.today")).click()
    expect(pg.locator(".list li", has_text="Fix the printer")).to_contain_text(W("today.coming.tracker", ref="HO-1"))

    # The tracker widgets render on the canvas.
    pg.locator(".side").get_by_role("link", name=W("app.nav.canvas")).click()
    pg.wait_for_selector(".xo-canvas .xo-board", timeout=20000)
    for wid in ("tracker-due", "tracker-summary", "tracker-board", "tracker"):
        pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
        pg.locator("dialog.xo-pop[open]").get_by_role("button", name=W("common.expand_all")).click()
        pg.locator(f"dialog.xo-pop[open] li[data-widget='{wid}'] > .tree-row").click()
        pg.locator("dialog.xo-pop[open]").get_by_role("button", name=W("common.close"), exact=True).click()
        expect(pg.locator(f".xo-board [data-widget='{wid}'] .xo-w-body > *").first).to_be_attached()
    expect(pg.locator(".xo-board [data-widget='tracker-due']")).to_contain_text("Fix the printer")
    expect(pg.locator(".xo-board [data-widget='tracker-summary']")).to_contain_text("Home office")
    assert pg.evaluate("location.hash") == "#/canvas"
    pg.locator(".xo-board [data-widget='tracker-due']").get_by_role("button", name="Fix the printer").click()
    expect(pg).to_have_url(f"{BASE}/#/tracker/HO-1")

    # NOBBIE's tracker, served here by a stand-in for XO's server route: a read-only project.
    nobbie_doc = {
        "enabled": True,
        "url": "https://nobbie.example/nobbie",
        "fetched_at": 1764100000,
        "vocab": {
            "status": [{"value": "new"}, {"value": "verified", "meta": {"closed": True}}],
            "kind": [{"value": "bug"}],
            "priority": [{"value": "high"}],
        },
        "items": [
            {
                "id": 7,
                "title": "Rotate the backup key",
                "status": "new",
                "kind": "bug",
                "priority": "high",
                "body": "Key is old.",
                "created_at": "2026-11-20T01:00:00+00:00",
                "updated_at": "2026-11-21T01:00:00+00:00",
            },
        ],
    }
    nobbie_item = {
        "id": 7,
        "events": [
            {
                "event_type": "comment",
                "note": "Waiting on Theiva.",
                "actor": "pj",
                "created_at": "2026-11-21T01:00:00+00:00",
            },
        ],
    }
    pg.route("**/api/tracker/nobbie", lambda route: route.fulfill(json=nobbie_doc))
    pg.route("**/api/tracker/nobbie?*", lambda route: route.fulfill(json=nobbie_doc))
    pg.route("**/api/tracker/nobbie/items/7", lambda route: route.fulfill(json=nobbie_item))
    pg.goto(f"{BASE}/#/tracker")
    pg.reload()
    projects.get_by_role("treeitem", name="NOBBIE", exact=True).click()
    expect(pg.get_by_text(W("tracker.nobbie.fetched").split("{time}")[0].strip())).to_be_visible()
    expect(rows).to_have_count(1)
    expect(rows.first.get_by_role("checkbox")).to_have_count(0)
    expect(pg.get_by_role("button", name=W("tracker.project_settings"))).to_be_hidden()
    rows.first.get_by_role("button", name="Rotate the backup key").click()
    expect(detail).to_contain_text("NOB-7")
    expect(detail).to_contain_text(W("tracker.nobbie.read_only"))
    expect(detail).to_contain_text("Waiting on Theiva.")
    expect(detail.locator("input, textarea, select")).to_have_count(0)
    expect(detail.get_by_role("link", name=W("tracker.nobbie.open"))).to_have_attribute(
        "href", "https://nobbie.example/nobbie/pm?item=7"
    )
    pg.get_by_role("tab", name=W("tracker.tabs.board")).click()
    expect(pg.get_by_role("list", name=W("tracker.board.aria")).locator("[data-id='nob:7']")).not_to_have_attribute(
        "draggable", "true"
    )

    b.close()

assert not errors, errors
assert not offsite, offsite
print("tracker ok")
