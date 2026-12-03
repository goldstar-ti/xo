"""Browser test for shortcuts, custom fields, notes and voice. Runs on an emptied database and creates its own account.

Fails on any console error or off-site request.

python tests/e2e_extras.py [base_url]
"""

import json
import os
import re
import sys
import time
from datetime import date, datetime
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


def settings_node(pg, key):
    """Show one Settings node: the section list on a narrow screen, the tree beside the sections on a wide one."""
    pg.wait_for_selector(".settings-layout", timeout=20000)
    sel = pg.locator("#s-settings-node")
    if sel.count():
        set_control(sel, key)
    else:
        pg.locator(f'li[role=treeitem][data-key="{key}"] > .tree-row').click()


def set_md(scope, value):
    """Set the Markdown editor's text through its CodeMirror (the real text area is hidden)."""
    scope.locator(".CodeMirror").evaluate("(e, v) => e.CodeMirror.setValue(v)", value)


def md_preview(scope, on):
    """Show or hide the Markdown editor's preview, whichever state it is in now."""
    shown = scope.locator(".editor-preview-active").count() > 0
    if shown != on:
        scope.get_by_role("button", name=W("notes.editor.preview"), exact=True).click()
        expect(scope.locator(".editor-preview-active")).to_have_count(1 if on else 0)


def set_control(el, value):
    """Fill one form control, whichever kit built it (Web Awesome controls are custom elements)."""
    tag = el.evaluate("e => e.tagName")
    if el.evaluate("e => e.classList.contains('md-text')"):
        # A long text box is the Markdown editor: its real text area is hidden, so type through CodeMirror.
        ed = el.locator("xpath=ancestor::div[contains(@class,'md-editor')]")
        expect(ed.locator(".CodeMirror")).to_be_visible(timeout=15000)
        ed.locator(".CodeMirror").evaluate("(e, v) => e.CodeMirror.setValue(v)", str(value))
        return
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

    # Account.
    pg.goto(BASE)
    pg.wait_for_selector("#a-name", timeout=20000)
    set_control(pg.locator("#a-name"), "tester")
    set_control(pg.locator("#a-pass"), PASS)
    set_control(pg.locator("#a-again"), PASS)
    pg.get_by_role("button", name=W("common.create_and_open")).click()
    expect(pg.locator(".dayline")).to_be_visible(timeout=20000)

    # 1. Shortcuts.
    pg.goto(f"{BASE}/#/settings")
    settings_node(pg, "keys")
    pg.wait_for_selector("#s-key-scope", timeout=20000)
    set_control(pg.locator("#s-key-scope"), "tasks")
    done_row = pg.locator("tr", has_text=W("keys.actions.tasks_done"))
    done_row.get_by_role("button", name=W("settings.keys.change")).click()
    pg.keyboard.press("d")
    expect(done_row.locator("kbd")).to_have_text("D")
    pick_row = pg.locator("tr", has_text=W("keys.actions.tasks_pick"))
    pick_row.get_by_role("button", name=W("settings.keys.change")).click()
    pg.keyboard.press("j")
    expect(pg.locator("p.note[role=status]")).to_contain_text(
        W("settings.keys.clash", key="", action=W("keys.actions.tasks_next")).split('". ')[0].strip() + '"'
    )
    pg.keyboard.press("Escape")

    pg.goto(f"{BASE}/#/tasks")
    pg.wait_for_selector('[data-focus="task"]', timeout=20000)
    set_control(pg.locator('[data-focus="task"]'), "Key test")
    pg.keyboard.press("Enter")
    row = pg.locator(".list li", has_text="Key test")
    expect(row).to_have_count(1)
    pg.locator("h1").first.click()
    pg.keyboard.press("j")
    pg.keyboard.press("d")
    expect(row).to_have_class(re.compile(r"\bdone\b"))
    pg.keyboard.press("x")
    expect(row).to_have_class(re.compile(r"\bdone\b"))
    pg.keyboard.press("?")
    dlg = pg.locator("dialog[open]")
    expect(dlg.get_by_role("heading", name=W("palette.shortcuts_heading"))).to_be_visible()
    expect(dlg.locator("kbd", has_text=re.compile(r"^D$"))).to_have_count(1)
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog[open]")).to_have_count(0)

    pg.goto(f"{BASE}/#/settings")
    settings_node(pg, "keys")
    pg.wait_for_selector("#s-key-scope", timeout=20000)
    set_control(pg.locator("#s-key-scope"), "tasks")
    pg.get_by_role("button", name=W("settings.keys.reset_all")).click()
    pg.get_by_role("button", name=W("settings.keys.reset_all_confirm")).click()
    expect(pg.locator("tr", has_text=W("keys.actions.tasks_done")).locator("kbd")).to_have_text("X")

    pg.goto(f"{BASE}/#/today")
    pg.wait_for_selector(".dayline", timeout=20000)
    pg.keyboard.press("Control+k")
    expect(pg.locator("dialog[open]").get_by_role("combobox")).to_be_visible()
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog[open]")).to_have_count(0)

    # 2. Custom fields.
    def commit(ctrl, value):
        set_control(ctrl, value)
        pg.keyboard.press("Tab")

    def add_field(kind, name, kind_type, choices=None):
        pg.goto(f"{BASE}/#/settings")
        settings_node(pg, "fields")
        pg.wait_for_selector("#s-field-kind", timeout=20000)
        pg.locator(f'#s-field-kind li[data-key="{kind}"] > .tree-row').click()
        rows = pg.locator("table.fields-table tbody tr")
        before = rows.count()
        pg.get_by_role("button", name=W("settings.fields.add")).click()
        expect(rows).to_have_count(before + 1)
        row = rows.nth(before)
        with pg.expect_response(lambda r: r.url.endswith("/api/items/fields") and r.request.method == "PUT"):
            commit(row.locator('[data-f^="name-"]'), name)
        with pg.expect_response(lambda r: r.url.endswith("/api/items/fields") and r.request.method == "PUT"):
            set_control(row.locator('[data-f^="type-"]'), kind_type)
        if choices:
            with pg.expect_response(lambda r: r.url.endswith("/api/items/fields") and r.request.method == "PUT"):
                commit(row.locator("td").nth(2).locator("> *").first, choices)

    add_field("task", "Cost", "number")
    add_field("task", "Who", "choice", "Me, Partner")
    # An async predicate is not awaited by wait_for_function, so poll until the saved copy reaches the store.
    for _ in range(50):
        if pg.evaluate(
            "async () => ((await import('/js/store.js')).get('fields').data.task || [])"
            ".some((d) => d.name === 'Who' && d.options.join() === 'Me,Partner')"
        ):
            break
        pg.wait_for_timeout(200)
    task_defs = pg.evaluate("async () => (await import('/js/store.js')).get('fields').data.task")
    assert next(d for d in task_defs if d["name"] == "Who")["options"] == ["Me", "Partner"], task_defs
    ids = {d["name"]: d["id"] for d in task_defs}
    assert set(ids) == {"Cost", "Who"}, ids

    pg.goto(f"{BASE}/#/tasks")
    pg.wait_for_selector('[data-focus="task"]', timeout=20000)
    for title in ("Field test", "Other field task"):
        set_control(pg.locator('[data-focus="task"]'), title)
        pg.keyboard.press("Enter")
        expect(pg.locator(".list li", has_text=title)).to_have_count(1)
    pg.locator(".list li", has_text="Field test").locator(".row-main").first.click()
    dlg = pg.locator("dialog[open]")
    dlg.get_by_role("tab", name=W("forms.task.tabs.links")).click()
    expect(dlg.get_by_text("Cost", exact=True).first).to_be_visible()
    expect(dlg.get_by_text("Who", exact=True).first).to_be_visible()
    set_control(dlg.locator(f"#f-cf_{ids['Cost']}"), 12)
    expect(dlg.locator(f"#f-cf_{ids['Who']} option", has_text="Partner")).to_have_count(1)
    set_control(dlg.locator(f"#f-cf_{ids['Who']}"), "Partner")
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(dlg).to_have_count(0)
    row = pg.locator(".list li", has_text="Field test")
    expect(row).to_contain_text("Cost: 12")
    expect(row).to_contain_text("Who: Partner")

    views = pg.get_by_role("radiogroup", name=W("lists.tasks.view_aria"))
    views.get_by_role("radio", name=W("lists.tasks.views.table"), exact=True).click()
    expect(pg.get_by_role("button", name=W("lists.tasks.table.sort", column="Cost"), exact=True)).to_be_visible()
    views.get_by_role("radio", name=W("lists.tasks.views.list"), exact=True).click()
    pg.get_by_role("group", name="Who").get_by_role("button", name="Partner", exact=True).click()
    expect(pg.locator(".list li", has_text="Field test")).to_have_count(1)
    expect(pg.locator(".list li", has_text="Other field task")).to_have_count(0)
    pg.get_by_role("button", name=W("lists.tasks.filter.clear")).click()
    expect(pg.locator(".list li", has_text="Other field task")).to_have_count(1)

    add_field("bill", "Shared", "yesno")
    shared = pg.evaluate("async () => (await import('/js/store.js')).get('fields').data.bill[0].id")
    pg.goto(f"{BASE}/#/bills")
    pg.get_by_role("button", name=W("lists.bills.add")).first.click()
    dlg = pg.locator("dialog[open]")
    set_control(dlg.locator("#f-name"), "Rent test")
    set_control(dlg.locator(f"#f-cf_{shared}"), True)
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(dlg).to_have_count(0)
    expect(pg.locator(".list li", has_text="Rent test")).to_contain_text("Shared")

    # 3. Custom fields on tracker items and check-ins.
    add_field("pm_item", "Sprint", "text")
    sprint = pg.evaluate("async () => (await import('/js/store.js')).get('fields').data.pm_item[0].id")
    add_field("checkin", "Weight", "number")
    weight = pg.evaluate("async () => (await import('/js/store.js')).get('fields').data.checkin[0].id")

    pg.goto(f"{BASE}/#/tracker")
    pg.get_by_role("button", name=W("tracker.new_project")).click()
    dlg = pg.locator("dialog[open]")
    dlg.locator("#f-name").fill("Field project")
    dlg.locator("#f-key").fill("FP")
    dlg.get_by_role("button", name=W("tracker.project.create")).click()
    expect(dlg).to_have_count(0)
    pg.get_by_role("button", name=W("tracker.new_item")).click()
    dlg.locator("#f-title").fill("Field item")
    dlg.get_by_role("button", name=W("tracker.item.create")).click()
    expect(dlg).to_have_count(0)
    detail = pg.get_by_role("complementary", name=W("tracker.detail_aria"))
    detail.locator(f"#cf-{sprint}").fill("S1")
    detail.locator(f"#cf-{sprint}").press("Tab")
    expect(detail).to_contain_text(W("tracker.fields.custom"))
    pg.reload()
    pg.wait_for_selector(".dayline, h1", timeout=20000)
    detail = pg.get_by_role("complementary", name=W("tracker.detail_aria"))
    expect(detail.locator(f"#cf-{sprint}")).to_have_value("S1")
    expect(detail).to_contain_text(W("tracker.fields.custom"))

    pg.goto(f"{BASE}/#/checkin/morning")
    pg.wait_for_selector(f"#cf-{weight}", timeout=20000)
    set_control(pg.locator(f"#cf-{weight}"), 80)
    pg.keyboard.press("Tab")
    pg.get_by_role("button", name=W("checkin.save")).click()
    pg.wait_for_selector(".dayline", timeout=20000)
    pg.goto(f"{BASE}/#/checkin/morning")
    pg.wait_for_selector(f"#cf-{weight}", timeout=20000)
    expect(pg.locator(f"#cf-{weight}")).to_have_value("80")

    # 3b. Long text boxes are the Markdown editor: appointment notes show in the Diary, plan answers survive a reload.
    pg.goto(f"{BASE}/#/diary")
    pg.wait_for_selector(".fab, .page-head .add-btn")
    if pg.locator(".fab").count():
        pg.locator(".fab").click()
        pg.locator("dialog.fab-sheet").get_by_role("button", name=W("lists.diary.add")).click()
    else:
        pg.get_by_role("button", name=W("lists.diary.add")).first.click()
    dlg = pg.locator("dialog[open]")
    set_control(dlg.locator("#f-title"), "Markdown visit")
    set_control(dlg.locator("#f-date"), date.today().isoformat())
    set_control(dlg.locator("#f-time"), "15:00")
    set_control(dlg.locator("#f-notes"), "- a")
    expect(dlg.locator("textarea.md-text").first).to_have_value("- a")
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(dlg).to_have_count(0)
    expect(pg.locator(".list li", has_text="Markdown visit").locator(".md li")).to_have_text("a")

    pg.goto(f"{BASE}/#/plan")
    pg.get_by_role("button", name=W("plan.variants.online")).click()
    set_control(pg.locator("#box-good_matters"), "Being someone my family can rely on.")
    expect(pg.locator(".page-head [role=status]")).to_contain_text(
        W("plan.status_saved", time="").split(". ")[-1].strip(), timeout=5000
    )
    pg.reload()
    pg.wait_for_selector("#box-good_matters", state="attached", timeout=20000)
    expect(pg.locator("#box-good_matters")).to_have_value("Being someone my family can rely on.")

    # 4. Notes.
    pg.goto(f"{BASE}/#/notes")
    pg.wait_for_selector('[data-focus="notes-search"]', timeout=20000)
    pg.get_by_role("button", name=W("notes.new"), exact=True).click()
    note_title = pg.locator('[data-focus="note-title"]')
    set_control(note_title, "Shopping")
    expect(pg.locator(".CodeMirror")).to_be_visible(timeout=15000)
    set_md(pg, "- eggs")
    pg.locator(".CodeMirror").click()
    pg.keyboard.press("Control+End")
    pg.get_by_role("button", name=W("notes.editor.bold"), exact=True).click()
    pg.keyboard.type("milk")
    md_preview(pg, True)
    expect(pg.locator(".md li")).to_contain_text("eggs")
    expect(pg.locator(".md li strong")).to_have_text("milk")
    expect(pg.locator("p.hint[role=status]")).to_have_text(W("notes.saved"))
    pg.reload()
    expect(pg.locator(".xo-tree li[role=treeitem]", has_text="Shopping")).to_have_count(1)

    search = pg.locator('[data-focus="notes-search"]')
    set_control(search, "zzz")
    expect(pg.get_by_text(W("notes.no_match"))).to_be_visible()
    set_control(search, "")
    expect(pg.locator(".xo-tree li[role=treeitem]", has_text="Shopping")).to_have_count(1)

    md_preview(pg, False)
    set_md(pg, "- eggs\n<b>x</b>")
    md_preview(pg, True)
    expect(pg.locator(".md")).to_contain_text("<b>x</b>")
    expect(pg.locator(".md b")).to_have_count(0)

    # The global P key toggles every Markdown preview; typing P in the editor only types it.
    md_preview(pg, False)
    pg.locator(".CodeMirror").click()
    pg.keyboard.press("Control+End")
    pg.keyboard.type("p")
    assert pg.locator(".CodeMirror").evaluate("e => e.CodeMirror.getValue()").endswith("p")
    expect(pg.locator(".editor-preview-active")).to_have_count(0)
    pg.evaluate("document.activeElement.blur()")
    pg.keyboard.press("p")
    expect(pg.locator(".editor-preview-active")).to_have_count(1)
    pg.keyboard.press("p")
    expect(pg.locator(".editor-preview-active")).to_have_count(0)
    set_md(pg, "- eggs")

    # Desktop: the Notes screen uses the width, and the editor toolbar is compact with an icon-only mic.
    pg.set_viewport_size({"width": 1280, "height": 900})
    assert pg.locator(".EasyMDEContainer").bounding_box()["width"] > 600
    assert pg.locator(".md-resize").first.evaluate("e => getComputedStyle(e).resize") == "both"
    plain = "() => { const t = document.body.appendChild(document.createElement('textarea')); "
    plain += "const r = getComputedStyle(t).resize; t.remove(); return r; }"
    assert pg.evaluate(plain) == "both"
    mic = pg.locator(".EasyMDEContainer .editor-toolbar .voice button")
    expect(mic).to_have_attribute("aria-label", W("voice.start"))
    assert mic.inner_text().strip() == ""
    assert pg.locator(".EasyMDEContainer .editor-toolbar button").first.bounding_box()["height"] <= 22

    pg.get_by_role("button", name=W("notes.pin")).click()
    expect(pg.locator(".xo-tree li[role=treeitem]", has_text="Shopping").locator(".tree-ico")).to_have_count(1)
    expect(pg.locator("p.hint[role=status]")).to_have_text(W("notes.saved"))

    # Note tags: the shared tag list. Tag Shopping, add an untagged note, filter by the tag.
    detail = pg.locator(f'section[aria-label="{W("notes.detail_aria")}"]')
    detail.get_by_role("button", name=W("defaults.task_tags.2"), exact=True).click()
    expect(pg.locator("p.hint[role=status]")).to_have_text(W("notes.saved"))
    pg.get_by_role("button", name=W("notes.new"), exact=True).click()
    set_control(pg.locator('[data-focus="note-title"]'), "Plain")
    expect(pg.locator("p.hint[role=status]")).to_have_text(W("notes.saved"))
    items = pg.locator(".xo-tree li[role=treeitem]")
    expect(items).to_have_count(2)
    bar = pg.get_by_role("group", name=W("notes.filter_aria"))
    bar.get_by_role("button", name=W("defaults.task_tags.2")).click()
    expect(items).to_have_count(1)
    expect(items.first).to_contain_text("Shopping")
    bar.get_by_role("button", name=W("notes.filter_all"), exact=True).click()
    expect(items).to_have_count(2)
    items.filter(has_text="Plain").locator(".tree-row").click()
    pg.get_by_role("button", name=W("notes.delete")).click()
    pg.get_by_role("button", name=W("notes.delete_confirm")).click()
    expect(items).to_have_count(1)
    items.filter(has_text="Shopping").locator(".tree-row").click()
    expect(pg.locator('[data-focus="note-title"]')).to_have_value("Shopping")

    # The list shows the first line without Markdown marks.
    md_preview(pg, False)
    set_md(pg, "# Title\n- eggs")
    expect(pg.locator('[data-focus="note-title"]')).to_have_value("Shopping")

    pg.goto(f"{BASE}/#/today")
    pg.wait_for_selector(".dayline", timeout=20000)
    pg.keyboard.press("Control+k")
    expect(pg.locator("dialog[open]").get_by_role("combobox")).to_be_visible()
    pg.keyboard.type("Shopping")
    pg.keyboard.press("Enter")
    expect(pg.locator('[data-focus="note-title"]')).to_have_value("Shopping")

    pg.goto(f"{BASE}/#/tasks")
    pg.wait_for_selector('[data-focus="task"]', timeout=20000)
    pg.locator(".list li", has_text="Field test").locator(".row-main").first.click()
    dlg = pg.locator("dialog[open]")
    dlg.get_by_role("tab", name=W("forms.task.tabs.notes")).click()
    set_md(dlg, "**bold**")
    dlg.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(dlg).to_have_count(0)
    expect(pg.locator(".list li", has_text="Field test")).to_contain_text(W("lists.tasks.has_notes"))

    pg.goto(f"{BASE}/#/notes")
    pg.wait_for_selector('[data-focus="notes-search"]', timeout=20000)
    pg.locator('li[role="treeitem"]', has_text="Shopping").locator(".tree-row").click()
    pg.get_by_role("button", name=W("notes.delete")).click()
    pg.get_by_role("button", name=W("notes.delete_confirm")).click()
    expect(pg.get_by_text(W("notes.empty").split(". ")[0] + ".")).to_be_visible()

    # 5. Voice. A fresh page with a fake speech recogniser installed before the app loads.
    vp = ctx.new_page()
    vp.on("console", lambda m: errors.append(m.text) if m.type == "error" and "401" not in m.text else None)
    vp.on("pageerror", lambda e: errors.append(str(e)))
    vp.add_init_script(
        """
        class FakeRecognition {
          start() {
            setTimeout(() => {
              const result = { 0: { transcript: 'buy milk tomorrow' }, isFinal: true, length: 1 };
              this.onresult && this.onresult({ resultIndex: 0, results: [result] });
              this.onend && this.onend();
            }, 50);
          }
          stop() {}
          abort() {}
        }
        window.SpeechRecognition = FakeRecognition;
        window.webkitSpeechRecognition = FakeRecognition;
        """
    )
    vp.goto(f"{BASE}/#/tasks")
    vp.wait_for_selector('[data-focus="task"]', timeout=20000)
    vp.get_by_role("button", name=W("voice.start")).first.click()
    expect(vp.locator('[data-focus="task"]')).to_have_value("buy milk tomorrow")
    expect(vp.locator("p.hint", has_text=W("lists.tasks.preview", parts="").rstrip(": "))).to_contain_text("omorrow")
    vp.keyboard.press("Enter")
    expect(vp.locator(".list li", has_text="buy milk")).to_have_count(1)

    vp.goto(f"{BASE}/#/notes")
    vp.wait_for_selector('[data-focus="notes-search"]', timeout=20000)
    vp.get_by_role("button", name=W("notes.new")).first.click()
    body = vp.locator(".CodeMirror")
    body.click()
    vp.get_by_role("button", name=W("voice.start")).last.click()
    expect(vp.locator("textarea.md-text")).to_have_value(re.compile("buy milk tomorrow"))
    vp.get_by_role("button", name=W("notes.delete")).click()
    vp.get_by_role("button", name=W("notes.delete_confirm")).click()

    vp.goto(f"{BASE}/#/settings")
    settings_node(vp, "voice")
    vp.wait_for_selector("#s-voice", timeout=20000)
    set_control(vp.locator("#s-voice"), False)
    expect(vp.locator("#toasts .xo-toast").last).to_contain_text(W("forms.saved"))
    vp.goto(f"{BASE}/#/tasks")
    vp.wait_for_selector('[data-focus="task"]', timeout=20000)
    expect(vp.get_by_role("button", name=W("voice.start"))).to_have_count(0)
    vp.goto(f"{BASE}/#/settings")
    settings_node(vp, "voice")
    vp.wait_for_selector("#s-voice", timeout=20000)
    set_control(vp.locator("#s-voice"), True)
    expect(vp.locator("#toasts .xo-toast").last).to_contain_text(W("forms.saved"))
    vp.close()

    # 3. A routine item with Remind again On sends a routine_nudge 20 minutes after its time.
    pg.goto(f"{BASE}/#/routine")
    pg.get_by_role("button", name=W("lists.routine.add")).first.click()
    puts = []
    pg.on("request", lambda r: puts.append(r.post_data) if r.method == "PUT" and "/api/items/" in r.url else None)
    fill_form(pg, {"label": "Nudge test", "time": "12:00", "nudge": "on", "nudgeAfter": "20"})
    deadline = time.time() + 15
    body = None
    while time.time() < deadline and body is None:
        body = next((json.loads(x) for x in puts if x and '"routine_nudge"' in x), None)
        pg.wait_for_timeout(200)
    assert body, puts
    fires = {r["kind"]: datetime.fromisoformat(r["fire_at"].replace("Z", "+00:00")) for r in body["reminders"]}
    assert (fires["routine_nudge"] - fires["routine"]).total_seconds() == 20 * 60, fires

    # 4. The routine Type list is editable from the form: add Study, pick it, and it survives a reload.
    pg.goto(f"{BASE}/#/routine")
    pg.get_by_role("button", name=W("lists.routine.add")).first.click()
    form = pg.locator("dialog[open]").first
    form.locator("#f-label").fill("Study block")
    form.locator("#f-type").select_option("__edit")
    editor = pg.locator(".lkp-editor")
    expect(editor).to_have_count(1)
    editor.get_by_role("button", name=W("settings.lookups.add")).click()
    with pg.expect_response(lambda r: r.url.endswith("/api/items/lkp_routine_type") and r.request.method == "PUT"):
        editor.locator("tbody tr").last.locator("input").first.fill("Study")
        pg.keyboard.press("Tab")
    pg.evaluate("document.querySelector('.lkp-editor').closest('dialog').close()")
    expect(form.locator("#f-type option", has_text="Study")).to_have_count(1)
    form.locator("#f-type").select_option(label="Study")
    form.get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pg.locator("dialog[open]")).to_have_count(0)
    pg.goto(f"{BASE}/#/today")
    expect(pg.locator("#view")).to_contain_text("Study block")
    pg.reload()
    pg.goto(f"{BASE}/#/routine")
    pg.get_by_text("Study block").first.click()
    expect(pg.locator("dialog[open] #f-type option:checked")).to_have_text("Study")
    pg.keyboard.press("Escape")

    # 5. A routine type takes a colour: its tile on Today and on Routine is tinted at a fixed lightness.
    def put_lkp(r):
        return r.url.endswith("/api/items/lkp_routine_type") and r.request.method == "PUT"

    pg.goto(f"{BASE}/#/settings")
    settings_node(pg, "checkins")
    first = pg.locator(".lookup-table[data-lkp='routine_type'] tbody tr").first
    with pg.expect_response(put_lkp):
        first.locator("td.lk-colour input.xo-hex").fill("#cc3355")
        first.locator("td.lk-colour input.xo-hex").press("Enter")
    pg.goto(f"{BASE}/#/today")
    tile = pg.locator(".dayline .entry", has_text=W("defaults.routines.0.label")).locator(".entry-tile")
    expect(tile).to_have_class(re.compile(r"\bxo-tint\b"))
    assert tile.evaluate("e => e.style.getPropertyValue('--m-src')") == "#cc3355"
    assert tile.evaluate("e => getComputedStyle(e).color").startswith("oklch(0.47 "), "the raw colour was drawn"
    plain = pg.locator(".dayline .entry", has_text=W("defaults.routines.1.label")).first.locator(".entry-tile")
    expect(plain).not_to_have_class(re.compile(r"\bxo-tint\b"))
    pg.goto(f"{BASE}/#/routine")
    tinted = pg.locator(".list.timed li", has_text=W("defaults.routines.0.label")).locator(".link-row-tile.xo-tint")
    expect(tinted).to_have_count(1)
    pg.goto(f"{BASE}/#/settings")
    settings_node(pg, "checkins")
    with pg.expect_response(put_lkp):
        pg.locator(".lookup-table[data-lkp='routine_type'] tbody tr").first.locator(".lk-colour-clear").click()
    pg.goto(f"{BASE}/#/today")
    expect(pg.locator(".dayline .entry-tile.xo-tint")).to_have_count(0)

    # 6. Cue and Limit routine items stay out of the day's entries, and the editor keeps their rule.
    pg.evaluate("""async () => {
        const s = await import('/js/store.js');
        await s.save('routine', 'g-cue',
            { label: 'Guard cue', rule: 'cue', time: '23:58', type: 'other', active: true });
        await s.save('routine', 'g-lim',
            { label: 'Guard limit', rule: 'limit', max: 3, time: '', type: 'other', active: true });
    }""")
    leaked = pg.evaluate("""async () => (await import('/js/views/today.js')).dayEntries()
        .filter((e) => ['g-cue', 'g-lim'].includes(e.ref)).length""")
    assert leaked == 0, leaked
    pg.goto(f"{BASE}/#/routine")
    expect(pg.locator(".page-head")).to_have_count(1)
    pg.evaluate("""async () => {
        const s = await import('/js/store.js');
        (await import('/js/forms.js')).editRoutine(s.get('g-cue'));
    }""")
    pg.locator("form.form button[type='submit']").first.click()
    expect(pg.locator("dialog[open]")).to_have_count(0)
    assert pg.evaluate("async () => (await import('/js/store.js')).get('g-cue').data.rule") == "cue"
    pg.evaluate("""async () => {
        const s = await import('/js/store.js');
        await s.remove('g-cue');
        await s.remove('g-lim');
    }""")

    b.close()

assert not errors, errors
assert not offsite, offsite
print("e2e_extras: ok")
