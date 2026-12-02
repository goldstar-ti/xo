"""Browser test for the Canvas screen: canvas tabs, widgets, widget management and side tabs.

Run after tests/e2e.py, against the same database (it signs in to the account that test created).
Covers adding, rolling, keyboard move and resize, the More menu (fit, zoom, focus, reset size,
move to another canvas, side tab), undo, canvases, reload, every registered widget, phone width
and the generic tab set. Fails on any console error and on any request that leaves the origin.

python tests/e2e_canvas.py [base_url] [screenshot_dir]
"""

import os
import re
import sys
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8010"
W = wording(BASE)
SHOTS = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/xo-shots")
SHOTS.mkdir(parents=True, exist_ok=True)
ORIGIN = urlparse(BASE).netloc
errors = []
offsite = []


def node(pg, wid):
    """GridStack geometry of one widget on the board."""
    return pg.evaluate(
        "id => { const n = document.querySelector(`.xo-board [data-widget='${id}']`).gridstackNode;"
        " return { x: n.x, y: n.y, w: n.w, h: n.h }; }",
        wid,
    )


def board_ids(pg):
    """The placed ids on the board, sorted."""
    return pg.evaluate("[...document.querySelectorAll('.xo-board [data-widget]')].map((e) => e.dataset.widget).sort()")


def widget(pg, wid):
    """The widget on the board (not its tick in the Widgets popover)."""
    return pg.locator(f".xo-board [data-widget='{wid}']")


def tool(pg, wid, name):
    """Runs a title bar tool: its icon button when the bar shows it, else the same item in More."""
    w = widget(pg, wid)
    w.hover()
    btn = w.locator(".xo-w-tools").get_by_role("button", name=name, exact=True)
    if btn.count() and btn.is_visible():
        btn.click()
        return
    w.locator(".xo-w-more").click()
    pg.get_by_role("menu").get_by_role("menuitem", name=name, exact=True).click()


def more(pg, wid, item):
    """Picks an item that only lives in the More menu (Move to canvas)."""
    widget(pg, wid).locator(".xo-w-more").click()
    pg.get_by_role("menu").get_by_role("menuitem", name=item, exact=True).click()


def pop(pg):
    """The open popover."""
    return pg.locator("dialog.xo-pop[open], dialog.xo-detail[open]")


def leaf(pg, name):
    """A widget's row in the open Widgets tree (opens every group first)."""
    w = pop(pg)
    if w.get_by_role("button", name=W("common.expand_all")).count():
        w.get_by_role("button", name=W("common.expand_all")).click()
    return w.get_by_role("treeitem", name=name, exact=True)


def add(pg, name):
    """Puts a widget on the canvas by ticking it in the Widgets popover."""
    pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
    leaf(pg, name).locator("> .tree-row").click()
    pop(pg).get_by_role("button", name=W("common.close"), exact=True).click()
    expect(pop(pg)).to_have_count(0)


def open_canvas(pg):
    """Goes to the Canvas screen and waits for the board."""
    pg.locator(".side").get_by_role("link", name=W("app.nav.canvas")).click()
    pg.wait_for_selector(".xo-canvas .xo-board", timeout=20000)


def starter(pg, name):
    """Loads a starter layout onto this canvas from the Layouts popover."""
    pg.get_by_role("button", name=W("canvas.layouts"), exact=True).click()
    pop(pg).locator(f"[data-starter={name}] [data-fk=layout-load]").click()
    expect(pop(pg)).to_have_count(0)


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
    # The side split starts minimised: with no tab open it would show the dock (see e2e_pane.py).
    ctx.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ min: true }))")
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

    # The Canvas screen: a brand-new first canvas called Main starts from the starter layout.
    # At 1600 wide the window is 123 rem and the board about 99 rem, so the two pick different track counts.
    vp0 = pg.viewport_size
    pg.set_viewport_size({"width": 1600, "height": 900})
    open_canvas(pg)
    # The never-saved first canvas is sized from the board's width, as the Starter layout button does.
    want = pg.evaluate(
        "async () => { const m = await import('/js/canvas.js'); const b = document.querySelector('.xo-board');"
        " const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;"
        " const s = m.starter(b.clientWidth / rem, 'default', b.clientWidth);"
        ' const el = document.querySelector(`.xo-board .grid-stack-item[data-widget="${s[0].id}"]`);'
        " return { w: s[0].w, got: el ? Number(el.getAttribute('gs-w')) : null, id: s[0].id }; }"
    )
    assert want["w"] == want["got"], f"first canvas width differs from the board-sized starter: {want}"
    pg.set_viewport_size(vp0)
    # the canvas bar: no visible label on the mode toggle, one row centred
    expect(pg.locator(".xo-canvas-tools .xo-ctl-label")).to_have_count(0)
    seg = pg.locator(".xo-canvas-tools .xo-seg, .xo-canvas-tools wa-radio-group").first.bounding_box()
    wb = pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).bounding_box()
    assert seg["height"] <= 2.5 * 13 + 1, seg
    assert abs((seg["y"] + seg["height"] / 2) - (wb["y"] + wb["height"] / 2)) <= 2, (seg, wb)
    # The helm: one canvas shows its name alone; the arrows and pips wait for a second canvas.
    helm = pg.locator(".xo-canvas-bar .xo-helm")
    helm_name = helm.locator(".xo-helm-name")
    expect(helm.locator("h1")).to_have_text(W("canvas.first_title"))
    expect(helm_name).to_have_attribute("aria-expanded", "false")
    tabs = pg.get_by_role("tablist", name=W("canvas.tabs_aria"))
    expect(tabs).to_be_hidden()
    expect(helm.get_by_role("button", name=W("canvas.helm_next"))).to_be_hidden()
    expect(pg.locator(".xo-board [data-widget]").first).to_be_attached()
    starter_ids = board_ids(pg)
    assert len(starter_ids) >= 8 and "clock" in starter_ids and "tasks-list" in starter_ids, starter_ids
    expect(pg.locator(".xo-canvas-empty")).to_be_hidden()
    pg.screenshot(path=SHOTS / "canvas-starter.png")

    # The side bar's dot: Appearance and Settings open in the side pane at this width.
    # The link's name stays the same.
    for name in (W("app.nav.appearance"), W("app.nav.settings")):
        link = pg.locator(".side").get_by_role("link", name=name, exact=True)
        expect(link.locator(".nav-dot")).to_be_visible()
        expect(link).to_have_attribute("title", re.compile(re.escape(W("canvas.rail_pane"))))
    expect(
        pg.locator(".side").get_by_role("link", name=W("app.nav.today"), exact=True).locator(".nav-dot")
    ).to_have_count(0)

    def clear_board():
        """Takes every widget off the board with its own close button."""
        while pg.locator(".xo-board [data-widget]").count():
            pg.locator(".xo-board [data-widget] .xo-w-close").first.click()

    # Empty it and reload so the empty canvas is the saved one; Starter layout brings the widgets back, Undo reverts.
    clear_board()
    expect(pg.locator(".xo-canvas-empty")).to_be_visible()
    with pg.expect_response(lambda r: r.request.method == "PUT" and "/api/items/canvas" in r.url):
        pg.locator(".side").get_by_role("link", name=W("app.nav.today")).click()
    pg.wait_for_selector(".dayline")
    pg.reload()
    pg.wait_for_selector(".dayline", timeout=20000)
    open_canvas(pg)
    expect(pg.locator(".xo-canvas-empty")).to_be_visible()
    expect(pg.get_by_role("button", name=W("canvas.undo"))).to_be_disabled()
    starter(pg, "default")
    expect(pg.locator(".xo-board [data-widget]").first).to_be_attached()
    back_ids = board_ids(pg)
    assert back_ids == starter_ids, (back_ids, starter_ids)
    pg.get_by_role("button", name=W("canvas.undo"), exact=True).click()
    expect(pg.locator(".xo-board [data-widget]")).to_have_count(0)
    expect(pg.locator(".xo-canvas-empty")).to_be_visible()
    expect(pg.get_by_role("button", name=W("canvas.undo"))).to_be_disabled()

    # Add two screens as widgets.
    # The screen heading uses the screen name (app.nav), the Widgets list uses the widget name (canvas.widgets).
    for name, wid, heading in (
        (W("canvas.widgets.tasks"), "tasks", W("app.nav.tasks")),
        (W("canvas.widgets.bills"), "bills", W("app.nav.bills")),
    ):
        add(pg, name)
        expect(widget(pg, wid).locator(".xo-w-body .page-head h1")).to_have_text(heading)
    expect(pg.locator(".xo-canvas-empty")).to_be_hidden()
    assert node(pg, "tasks")["w"] == 8
    # A screen heading that repeats the widget name is hidden by default
    # (Appearance, Canvas widgets) and shows on request.
    expect(widget(pg, "tasks").locator(".xo-w-body .page-head h1")).to_be_hidden()
    pg.evaluate("XOLook.change((s, l) => { l.wInner = 'show'; }, { quiet: true })")
    expect(widget(pg, "tasks").locator(".xo-w-body .page-head h1")).to_be_visible()

    # Widget and tab colours: a chosen palette tints the frame and the helm's underline; reset clears it.
    frame = "document.querySelector('[data-widget=\"tasks\"] > .xo-w')"
    top = f"getComputedStyle({frame}).borderTopColor"
    plain = pg.evaluate(top)
    plain_underline = helm.locator(".xo-helm-title").evaluate("e => getComputedStyle(e).borderBottomColor")
    tab_id = helm_name.get_attribute("data-tid")
    pg.evaluate(
        "(tid) => XOLook.change((s, lk) => {"
        " lk.ident.widgets.tasks = {"
        " swatch: 'raspberry-tart', light: '#e63965', dark: '#f18fa8', op: 100, title: true };"
        " lk.ident.tabs[tid] = {"
        " swatch: 'raspberry-tart', light: '#e63965', dark: '#f18fa8', op: 100, title: false }; }, { quiet: true })",
        tab_id,
    )
    pg.wait_for_function(f"{frame} && {top} != {plain!r}")
    assert pg.evaluate(f"getComputedStyle({frame}.querySelector('.xo-w-title')).color") == "rgb(230, 57, 101)"
    underline = helm.locator(".xo-helm-title").evaluate("e => getComputedStyle(e).borderBottomColor")
    assert underline != plain_underline
    # The same tab colour underlines the canvas's card in the chooser.
    helm_name.click()
    card_wrap = pop(pg).locator(f".xo-helm-cardwrap[data-wrap='{tab_id}']")
    assert card_wrap.evaluate("e => getComputedStyle(e).borderBottomColor") not in ("rgba(0, 0, 0, 0)", "transparent")
    helm_name.click()
    expect(pop(pg)).to_have_count(0)
    pg.evaluate("XOLook.change((s, lk) => { lk.ident = { widgets: {}, tabs: {} }; }, { quiet: true })")
    pg.wait_for_function(f"{frame} && {top} == {plain!r}")

    # Colourful mode: with the title bar part on (mix 100, opacity 100), the head takes the module colour
    # and the title the paper colour.
    px = """(args) => {
      const [sel, prop, probeVar] = args;
      const el = document.querySelector(sel);
      const probe = document.createElement('span');
      probe.style[prop === 'color' ? 'color' : 'background'] = `var(${probeVar})`;
      el.append(probe);
      const pixel = (v) => {
        const c = document.createElement('canvas').getContext('2d');
        c.fillStyle = v; c.fillRect(0, 0, 1, 1);
        return [...c.getImageData(0, 0, 1, 1).data];
      };
      const want = pixel(getComputedStyle(probe)[prop === 'color' ? 'color' : 'backgroundColor']);
      probe.remove();
      return { got: pixel(getComputedStyle(el)[prop === 'color' ? 'color' : 'backgroundColor']), want };
    }"""
    head = ".xo-board [data-widget='tasks'] .xo-w-head"
    title = ".xo-board [data-widget='tasks'] .xo-w-title"
    plain_head = pg.evaluate(f'getComputedStyle(document.querySelector("{head}")).backgroundColor')
    pg.evaluate("XOLook.change((s, lk) => { lk.colourful = true; }, { quiet: true })")
    pg.wait_for_function(f'getComputedStyle(document.querySelector("{head}")).backgroundColor != {plain_head!r}')
    r = pg.evaluate(px, [head, "background", "--concept-tasks"])
    assert all(abs(a - b) <= 2 for a, b in zip(r["got"], r["want"])), r
    r = pg.evaluate(px, [title, "color", "--paper"])
    assert all(abs(a - b) <= 2 for a, b in zip(r["got"], r["want"])), r
    pg.evaluate("XOLook.change((s, lk) => { lk.cf.head.on = false; }, { quiet: true })")
    pg.wait_for_function(f'getComputedStyle(document.querySelector("{head}")).backgroundColor == {plain_head!r}')
    pg.evaluate("XOLook.change((s, lk) => { lk.colourful = false; lk.cf.head.on = true; }, { quiet: true })")

    # Roll Tasks up: two rows high, body hidden.
    widget(pg, "tasks").get_by_role("button", name=W("canvas.w_roll")).click()
    expect(widget(pg, "tasks").locator(".xo-w-body")).to_be_hidden()
    assert node(pg, "tasks")["h"] == 2

    # Keyboard: Alt+Shift+Right widens Bills from its grip, Alt+Down moves it down.
    grip = widget(pg, "bills").locator(".xo-w-grip")
    grip.focus()
    before = node(pg, "bills")
    pg.keyboard.press("Alt+Shift+ArrowRight")
    pg.keyboard.press("Alt+ArrowDown")
    after = node(pg, "bills")
    assert after["w"] == before["w"] + 1, (before, after)
    expect(grip).to_be_focused()

    # Fit to content: the whole body shows without a scroll bar. Ctrl+Z puts the old height back.
    tall = node(pg, "bills")["h"]
    tool(pg, "bills", W("canvas.m_fit"))
    pg.wait_for_function(
        "() => { const b = document.querySelector(\".xo-board [data-widget='bills'] .xo-w-body\");"
        " return b.scrollHeight <= b.clientHeight + 1; }"
    )
    assert node(pg, "bills")["h"] != tall
    pg.keyboard.press("Control+z")
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W("canvas.undone", what=W("canvas.change.fit")))
    assert node(pg, "bills")["h"] == tall

    # Zoom: Bills alone until Esc.
    tool(pg, "bills", W("canvas.m_zoom"))
    expect(widget(pg, "tasks")).to_be_hidden()
    expect(pg.locator(".xo-canvas-tools").get_by_role("button", name=W("canvas.leave_zoom"))).to_be_visible()
    pg.keyboard.press("Escape")
    expect(widget(pg, "tasks")).to_be_visible()
    expect(pg.locator(".xo-canvas-tools").get_by_role("button", name=W("canvas.leave_zoom"))).to_be_hidden()

    # Focus on Tasks: it rolls down and Bills rolls up; Leave focus rolls Bills down again.
    tool(pg, "tasks", W("canvas.m_focus"))
    expect(widget(pg, "tasks").locator(".xo-w-body")).to_be_visible()
    expect(widget(pg, "bills")).to_have_class(re.compile(r"\bxo-w-rolled\b"))
    pg.locator(".xo-canvas-tools").get_by_role("button", name=W("canvas.leave_focus")).click()
    expect(widget(pg, "bills")).not_to_have_class(re.compile(r"\bxo-w-rolled\b"))

    # Reset size: back to the registry's default.
    tool(pg, "bills", W("canvas.m_reset_size"))
    assert node(pg, "bills")["w"] == 8 and node(pg, "bills")["h"] == 16, node(pg, "bills")
    pg.screenshot(path=SHOTS / "canvas-desktop.png")

    # Icons: the canvas bar's buttons hold an svg once the icon sets have loaded.
    expect(pg.get_by_role("button", name=W("canvas.fit_all")).locator("svg")).to_have_count(1)

    # Redo: Undo puts the height back, Redo (Ctrl+Shift+Z) takes it forward again.
    assert node(pg, "bills")["h"] == 16
    tool(pg, "bills", W("canvas.m_fit"))
    fitted = node(pg, "bills")["h"]
    assert fitted != 16
    expect(pg.get_by_role("button", name=W("canvas.redo"))).to_be_disabled()
    pg.get_by_role("button", name=W("canvas.undo")).click()
    assert node(pg, "bills")["h"] == 16
    expect(pg.get_by_role("button", name=W("canvas.redo"))).to_be_enabled()
    pg.keyboard.press("Control+Shift+Z")
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W("canvas.redone", what=W("canvas.change.fit")))
    assert node(pg, "bills")["h"] == fitted
    pg.keyboard.press("Control+z")
    assert node(pg, "bills")["h"] == 16

    # The Widgets popover: unticking takes a widget off but leaves its row; search filters the rows.
    pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
    w = pop(pg)
    expect(w.get_by_role("searchbox", name=W("canvas.widgets_search"))).to_be_focused()
    # dragging the bottom-right corner resizes it, and the size is kept when it is closed and opened again
    box = w.bounding_box()
    pg.mouse.move(box["x"] + box["width"] - 4, box["y"] + box["height"] - 4)
    pg.mouse.down()
    pg.mouse.move(box["x"] + box["width"] + 76, box["y"] + box["height"] + 76, steps=8)
    pg.mouse.up()
    grown = w.bounding_box()
    assert grown["width"] >= box["width"] + 60, (box, grown)
    pg.wait_for_timeout(400)
    pg.keyboard.press("Escape")
    expect(pop(pg)).to_have_count(0)
    pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
    again = pop(pg).bounding_box()
    assert abs(again["width"] - grown["width"]) <= 2, (grown, again)
    w = pop(pg)
    # Every group starts collapsed; the fold button opens them all.
    groups = w.locator("[role=treeitem][aria-expanded]")
    n_groups = groups.count()
    assert n_groups >= 6, n_groups
    expect(w.locator("[role=treeitem][aria-expanded='false']")).to_have_count(n_groups)
    w.get_by_role("button", name=W("common.expand_all")).click()
    expect(w.locator("[role=treeitem][aria-expanded='true']")).to_have_count(n_groups)
    bills = w.get_by_role("treeitem", name=W("canvas.widgets.bills"), exact=True)
    expect(bills).to_have_attribute("aria-checked", "true")
    bills.locator("> .tree-row .tree-label").click()
    expect(widget(pg, "bills")).to_have_count(0)
    expect(bills).to_have_attribute("aria-checked", "false")
    bills.focus()
    pg.keyboard.press("Space")
    expect(widget(pg, "bills")).to_have_count(1)
    expect(bills).to_have_attribute("aria-checked", "true")
    assert (
        w.get_by_role("searchbox", name=W("canvas.widgets_search")).evaluate("e => getComputedStyle(e).borderTopWidth")
        != "0px"
    )
    w.get_by_role("searchbox", name=W("canvas.widgets_search")).fill("zzzz")
    expect(w.get_by_text(W("canvas.widgets_none"))).to_be_visible()
    expect(w.locator("[role=treeitem]:visible")).to_have_count(0)
    w.get_by_role("searchbox", name=W("canvas.widgets_search")).fill(W("canvas.widgets.bills").lower())
    assert w.locator("li[data-widget]:visible").count() >= 2
    for i in range(w.locator("li[data-widget]:visible").count()):
        assert (
            W("canvas.widgets.bills").lower()
            in w.locator("li[data-widget]:visible").nth(i).get_attribute("aria-label").lower()
        )
    pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
    expect(pop(pg)).to_have_count(0)
    assert node(pg, "bills")["h"] == 16

    # A form popover (New canvas) stays open through a click on the board and closes on Escape.
    pg.get_by_role("button", name=W("canvas.new")).click()
    expect(pop(pg)).to_have_count(1)
    pg.locator(".xo-board").click(position={"x": 4, "y": 4})
    expect(pop(pg)).to_have_count(1)
    pop(pg).locator("#f-title").focus()
    pg.keyboard.press("Escape")
    expect(pop(pg)).to_have_count(0)

    # B4: the icon picker never covers the New canvas form's submit button.
    vp0 = pg.viewport_size
    for vw, vh in ((1280, 900), (390, 844)):
        pg.set_viewport_size({"width": vw, "height": vh})
        pg.get_by_role("button", name=W("canvas.new")).click()
        form = pg.locator("dialog.xo-pop[open], dialog.xo-detail[open], dialog.form-sheet[open]")
        expect(form).to_have_count(1)
        form.get_by_role(
            "button",
            name=re.compile(
                "^" + re.escape(W("canvas.icon_button", label=W("canvas.icon_label"), name=W("canvas.icon_none")))
            ),
        ).click()
        expect(pg.locator(".icon-pop:popover-open")).to_be_visible()
        pk = pg.locator(".icon-pop:popover-open").bounding_box()
        sb = form.get_by_role("button", name=W("canvas.new_save")).bounding_box()
        apart = (
            pk["x"] + pk["width"] <= sb["x"]
            or sb["x"] + sb["width"] <= pk["x"]
            or pk["y"] + pk["height"] <= sb["y"]
            or sb["y"] + sb["height"] <= pk["y"]
        )
        assert apart, f"icon picker {pk} covers the submit button {sb} at {vw}x{vh}"
        pg.keyboard.press("Escape")
        expect(pg.locator(".icon-pop")).to_be_hidden()
        expect(form).to_have_count(1)
        form.locator("#f-title").focus()
        pg.keyboard.press("Escape")
        expect(form).to_have_count(0)
    pg.set_viewport_size(vp0)

    # A second canvas: created with an icon from the picker, selected and empty; the arrow keys switch back.
    pg.get_by_role("button", name=W("canvas.new")).click()
    pop(pg).get_by_role(
        "button",
        name=re.compile(
            "^" + re.escape(W("canvas.icon_button", label=W("canvas.icon_label"), name=W("canvas.icon_none")))
        ),
    ).click()
    pg.locator("#ip-search").fill("house")
    pg.locator('.icon-pop [data-name="house"]').first.click()
    pg.keyboard.press("Escape")
    expect(pg.locator(".icon-pop")).to_be_hidden()
    expect(pop(pg)).to_have_count(1)
    pop(pg).locator("#f-title").fill("Second")
    pop(pg).get_by_role("button", name=W("canvas.new_save")).click()
    expect(tabs.get_by_role("tab", name="Second").locator("svg")).to_have_count(1)
    expect(tabs.get_by_role("tab")).to_have_count(2)
    expect(tabs.get_by_role("tab", name="Second")).to_have_attribute("aria-selected", "true")
    expect(helm.locator("h1")).to_have_text("Second")
    expect(helm_name.locator(".xo-helm-ico svg")).to_have_count(1)

    # C2: Canvas settings. With Icon and name the icon and text sit apart; Icon only hides the name from sight
    # but keeps it as the accessible name; the name colours, background and pattern reach the helm and the board.
    gap = pg.evaluate(
        "() => { const a = document.querySelector('.xo-helm-ico').getBoundingClientRect();"
        " const b = document.querySelector('.xo-helm-text').getBoundingClientRect(); return b.left - a.right; }"
    )
    assert gap >= 6, f"helm icon and name gap {gap}"
    pg.get_by_role("button", name=W("canvas.rename")).click()
    expect(pop(pg).get_by_role("heading", name=W("canvas.rename_title"))).to_be_visible()
    pop(pg).locator("#f-show").select_option("icon")
    for label, hexv in ((W("canvas.name_ink"), "#aa0000"), (W("canvas.bg_label"), "#eeeeff")):
        box = pop(pg).get_by_label(f"{label} (hex)")
        box.fill(hexv)
        box.dispatch_event("change")
    pop(pg).locator("#f-pattern").select_option("dots")
    pop(pg).get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pop(pg)).to_have_count(0)
    expect(helm_name).to_have_attribute("data-show", "icon")
    expect(helm_name).to_have_accessible_name(re.compile("Second"))
    hidden_box = helm.locator(".xo-helm-text").bounding_box()
    assert hidden_box["width"] <= 2, f"icon-only name still visible {hidden_box}"
    expect(helm.locator(".xo-helm-text")).to_have_text("Second")
    expect(pg.locator(".xo-board")).to_have_attribute("data-pattern", "dots")
    assert pg.locator(".xo-board").evaluate("e => getComputedStyle(e).backgroundColor") == "rgb(238, 238, 255)"
    assert helm.locator(".xo-helm-text").evaluate("e => getComputedStyle(e).color") == "rgb(170, 0, 0)"
    # Back to Icon and name for the screenshots, so the styled helm shows its text.
    pg.get_by_role("button", name=W("canvas.rename")).click()
    pop(pg).locator("#f-show").select_option("both")  # wording-ok: an option value
    pop(pg).get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pop(pg)).to_have_count(0)
    pg.screenshot(path=SHOTS / "helm-1280.png")
    vp = pg.viewport_size
    pg.set_viewport_size({"width": 390, "height": 860})
    pg.screenshot(path=SHOTS / "helm-390.png")
    pg.set_viewport_size(vp)
    expect(pg.locator(".xo-canvas-empty")).to_be_visible()
    tabs.get_by_role("tab", name="Second").focus()
    pg.keyboard.press("ArrowLeft")
    expect(tabs.get_by_role("tab", name=W("canvas.first_title"))).to_be_focused()
    expect(widget(pg, "tasks")).to_have_count(1)

    # The helm's arrows step through the canvases and wrap; the name opens the chooser of plan cards.
    helm.get_by_role("button", name=W("canvas.helm_next")).click()
    expect(helm.locator("h1")).to_have_text("Second")
    helm.get_by_role("button", name=W("canvas.helm_next")).click()
    expect(helm.locator("h1")).to_have_text(W("canvas.first_title"))
    helm.get_by_role("button", name=W("canvas.helm_prev")).click()
    expect(tabs.get_by_role("tab", name="Second")).to_have_attribute("aria-selected", "true")
    # [ and ] do the same from the keyboard, and wrap.
    pg.evaluate("document.activeElement.blur()")
    pg.keyboard.press("[")
    expect(helm.locator("h1")).to_have_text(W("canvas.first_title"))
    pg.keyboard.press("[")
    expect(helm.locator("h1")).to_have_text("Second")
    pg.keyboard.press("]")
    expect(helm.locator("h1")).to_have_text(W("canvas.first_title"))
    pg.keyboard.press("]")
    expect(helm.locator("h1")).to_have_text("Second")
    helm_name.click()
    expect(helm_name).to_have_attribute("aria-expanded", "true")
    cards = pop(pg).locator(".xo-helm-cards")
    expect(cards.locator(".xo-helm-card[data-key]")).to_have_count(2)
    expect(cards.locator(".xo-helm-card.on")).to_contain_text("Second")
    expect(cards.locator(".xo-helm-card.on")).to_contain_text(W("canvas.helm_count_none"))
    main_card = cards.locator(".xo-helm-card", has_text=W("canvas.first_title"))
    assert main_card.locator("svg.xo-plan rect").count() >= 1
    pg.screenshot(path=SHOTS / "canvas-helm-chooser.png")
    main_card.click()
    expect(pop(pg)).to_have_count(0)
    expect(helm.locator("h1")).to_have_text(W("canvas.first_title"))
    expect(widget(pg, "tasks")).to_have_count(1)
    # New canvas in the chooser opens the same form as the bar's button.
    helm_name.click()
    pop(pg).locator(".xo-helm-new").click()
    expect(pop(pg).locator("#f-title")).to_be_visible()
    pop(pg).get_by_role("button", name=W("common.cancel")).click()
    expect(pop(pg)).to_have_count(0)

    # Chooser cards: module colours, the card menu, keys and drag to reorder, rename and delete from a card.
    def open_chooser():
        helm_name.click()
        expect(pop(pg).locator(".xo-helm-cards")).to_be_visible()
        return pop(pg).locator(".xo-helm-cards")

    def close_chooser():
        helm_name.click()
        expect(pop(pg)).to_have_count(0)

    def names(c):
        return [n.strip() for n in c.locator(".xo-helm-card[data-key] .xo-helm-card-name").all_inner_texts()]

    def pips():
        return helm.get_by_role("tab").evaluate_all("els => els.map((e) => e.getAttribute('aria-label'))")

    def card_menu(c, name, item):
        c.get_by_role("button", name=W("canvas.card_menu", name=name)).click()
        pg.get_by_role("menu").get_by_role("menuitem", name=item, exact=True).click()

    main_name = W("canvas.first_title")
    cards = open_chooser()
    assert cards.locator(".xo-helm-card", has_text=main_name).locator("svg.xo-plan rect[data-module]").count() >= 1
    assert names(cards) == [main_name, "Second"], names(cards)
    # Menu: Move right puts Second first, in the chooser and in the pips, and survives a reload.
    with pg.expect_response(lambda r: r.request.method == "PUT" and "/api/items/canvas" in r.url):
        card_menu(cards, main_name, W("canvas.card_right"))
        expect(cards.locator(".xo-helm-card[data-key]").first).to_contain_text("Second")
    pg.wait_for_timeout(600)
    assert names(cards) == ["Second", main_name], names(cards)
    close_chooser()
    assert pips() == ["Second", main_name], pips()
    pg.reload()
    pg.wait_for_selector(".xo-helm h1")
    expect(helm.locator("h1")).to_have_text(main_name)
    expect(widget(pg, "tasks")).to_have_count(1)
    pg.wait_for_load_state("networkidle")
    assert pips() == ["Second", main_name], pips()
    cards = open_chooser()
    assert names(cards) == ["Second", main_name], names(cards)
    # The edge cards offer only the moves that exist.
    edge = cards.get_by_role("button", name=W("canvas.card_menu", name=main_name))
    edge.click()
    expect(pg.get_by_role("menu").get_by_role("menuitem", name=W("canvas.card_right"), exact=True)).to_have_count(0)
    edge.click()
    expect(pg.get_by_role("menu")).to_have_count(0)
    card_menu(cards, main_name, W("canvas.card_left"))
    expect(cards.locator(".xo-helm-card[data-key]").first).to_contain_text(main_name)
    assert names(cards) == [main_name, "Second"], names(cards)
    # Keys: Alt+Right and Alt+Left on a focused card move it and keep the focus there.
    main_card = cards.locator(".xo-helm-card", has_text=main_name)
    main_card.focus()
    pg.keyboard.press("Alt+ArrowRight")
    assert names(cards) == ["Second", main_name], names(cards)
    expect(main_card).to_be_focused()
    pg.keyboard.press("Alt+ArrowLeft")
    assert names(cards) == [main_name, "Second"], names(cards)
    expect(main_card).to_be_focused()
    # Drag: Main dropped on the right half of Second goes after it; the menu puts it back.
    second_card = cards.locator(".xo-helm-card", has_text="Second")
    box = second_card.bounding_box()
    main_card.drag_to(second_card, target_position={"x": box["width"] * 0.8, "y": box["height"] / 2})
    expect(cards.locator(".xo-helm-card[data-key]").first).to_contain_text("Second")
    assert names(cards) == ["Second", main_name], names(cards)
    card_menu(cards, main_name, W("canvas.card_left"))
    assert names(cards) == [main_name, "Second"], names(cards)
    # Rename from a card switches to that canvas and opens its form.
    card_menu(cards, "Second", W("canvas.card_rename"))
    expect(pop(pg).locator("#f-title")).to_have_value("Second")
    expect(helm.locator("h1")).to_have_text("Second")
    pop(pg).get_by_role("button", name=W("common.cancel")).click()
    expect(pop(pg)).to_have_count(0)
    helm.get_by_role("button", name=W("canvas.helm_next")).click()
    expect(helm.locator("h1")).to_have_text(main_name)
    # Delete from a card asks first. Second stays for the Rename test later, so make a spare one to delete.
    cards = open_chooser()
    pop(pg).locator(".xo-helm-new").click()
    pop(pg).locator("#f-title").fill("Spare")
    pop(pg).get_by_role("button", name=W("canvas.new_save")).click()
    expect(helm.locator("h1")).to_have_text("Spare")
    cards = open_chooser()
    assert names(cards) == [main_name, "Second", "Spare"], names(cards)
    card_menu(cards, "Spare", W("canvas.card_delete"))
    pg.get_by_role("button", name=W("common.cancel"), exact=True).click()
    expect(helm.locator("h1")).to_have_text("Spare")
    cards = open_chooser()
    card_menu(cards, "Spare", W("canvas.card_delete"))
    pg.get_by_role("button", name=W("canvas.card_delete"), exact=True).click()
    expect(helm.locator("h1")).to_have_text(main_name)
    cards = open_chooser()
    assert names(cards) == [main_name, "Second"], names(cards)
    close_chooser()
    expect(helm.locator("h1")).to_have_text(main_name)

    # Layouts: save this layout, load it here (undoable) or as a new canvas, rename, copy a code, add one, delete.
    def open_layouts():
        pg.get_by_role("button", name=W("canvas.layouts"), exact=True).click()
        expect(pop(pg).locator(".xo-layouts")).to_be_visible()
        return pop(pg).locator(".xo-layouts")

    def close_layouts():
        pg.keyboard.press("Escape")
        expect(pop(pg)).to_have_count(0)

    def layout_form():
        return pg.locator("dialog.xo-pop[open], dialog.xo-detail[open]", has=pg.locator("#f-name"))

    def layout_menu(lay, name, item):
        lay.get_by_role("button", name=W("canvas.layout_menu", name=name)).click()
        pg.get_by_role("menu").get_by_role("menuitem", name=item, exact=True).click()

    main_ids = board_ids(pg)
    lay = open_layouts()
    expect(lay.get_by_text(W("canvas.layouts_none"))).to_be_visible()
    expect(lay.locator("[data-starter]")).to_have_count(2)
    lay.get_by_role("button", name=W("canvas.layout_save"), exact=True).click()
    expect(layout_form().locator("#f-name")).to_have_value(main_name)
    layout_form().locator("#f-name").fill("Week plan")
    layout_form().get_by_role("button", name=W("canvas.layout_save"), exact=True).click()
    expect(lay.locator("[data-layout]")).to_have_count(1)
    expect(lay.locator("[data-layout]")).to_contain_text("Week plan")
    assert lay.locator("[data-layout] svg.xo-plan rect").count() >= 1
    close_layouts()
    # Load here on the empty Second canvas: the same widgets and the saved name, and Ctrl+Z puts Second back.
    helm.get_by_role("button", name=W("canvas.helm_next")).click()
    expect(helm.locator("h1")).to_have_text("Second")
    expect(pg.locator(".xo-canvas-empty")).to_be_visible()
    lay = open_layouts()
    lay.locator("[data-layout] [data-fk=layout-load]").click()
    expect(pop(pg)).to_have_count(0)
    expect(pg.locator(".xo-board [data-widget]").first).to_be_attached()
    assert board_ids(pg) == main_ids, (board_ids(pg), main_ids)
    expect(helm.locator("h1")).to_have_text(main_name)
    pg.keyboard.press("Control+z")
    expect(helm.locator("h1")).to_have_text("Second")
    expect(pg.locator(".xo-board [data-widget]")).to_have_count(0)
    expect(pg.locator(".xo-canvas-empty")).to_be_visible()
    # New canvas from the layout makes a third canvas with the same widgets; delete it again.
    lay = open_layouts()
    lay.locator("[data-layout] [data-fk=layout-new]").click()
    expect(pop(pg)).to_have_count(0)
    expect(helm.locator("h1")).to_have_text(main_name)
    assert len(pips()) == 3, pips()
    expect(pg.locator(".xo-board [data-widget]").first).to_be_attached()
    assert board_ids(pg) == main_ids, (board_ids(pg), main_ids)
    cards = open_chooser()
    assert names(cards) == [main_name, "Second", main_name], names(cards)
    cards.locator(".xo-helm-cardwrap").nth(2).get_by_role("button", name=W("canvas.card_menu", name=main_name)).click()
    pg.get_by_role("menu").get_by_role("menuitem", name=W("canvas.card_delete"), exact=True).click()
    pg.get_by_role("button", name=W("canvas.card_delete"), exact=True).click()
    expect(helm.locator("h1")).to_have_text(main_name)
    expect(helm.get_by_role("tab")).to_have_count(2)
    # The row menu: rename, copy the code and add it back as a second layout, delete both.
    lay = open_layouts()
    layout_menu(lay, "Week plan", W("canvas.layout_rename"))
    layout_form().locator("#f-name").fill("Week plan 2")
    layout_form().get_by_role("button", name=W("canvas.layout_rename"), exact=True).click()
    expect(lay.locator("[data-layout]")).to_contain_text("Week plan 2")
    ctx.grant_permissions(["clipboard-read", "clipboard-write"])
    layout_menu(lay, "Week plan 2", W("canvas.layout_copy"))
    code_in = lay.locator("[data-fk=layout-code-in]")
    pg.wait_for_timeout(300)
    code = code_in.input_value()
    if not code.startswith("XC1-"):
        code = pg.evaluate("navigator.clipboard.readText()")
    assert code.startswith("XC1-"), code
    code_in.fill(code)
    lay.get_by_role("button", name=W("canvas.layout_code_add"), exact=True).click()
    expect(lay.locator("[data-layout]")).to_have_count(2)
    layout_menu(lay, main_name, W("canvas.layout_delete"))
    pg.get_by_role("button", name=W("canvas.layout_delete"), exact=True).click()
    expect(lay.locator("[data-layout]")).to_have_count(1)
    layout_menu(lay, "Week plan 2", W("canvas.layout_delete"))
    pg.get_by_role("button", name=W("canvas.layout_delete"), exact=True).click()
    expect(lay.get_by_text(W("canvas.layouts_none"))).to_be_visible()
    close_layouts()
    # The l key opens the list from the board; Escape closes it.
    pg.evaluate("document.activeElement && document.activeElement.blur()")
    expect(pg.locator("dialog[open]")).to_have_count(0)
    pg.keyboard.press("l")
    expect(pop(pg).locator(".xo-layouts")).to_be_visible()
    expect(pop(pg).get_by_label(W("canvas.layout_code_label"))).to_be_visible()
    # A second l closes it.
    pg.evaluate("document.activeElement && document.activeElement.blur()")
    pg.keyboard.press("l")
    expect(pop(pg)).to_have_count(0)
    # A press on the board's top-left corner closes it.
    pg.evaluate("document.activeElement && document.activeElement.blur()")
    pg.keyboard.press("l")
    expect(pop(pg).locator(".xo-layouts")).to_be_visible()
    pg.locator(".xo-board").click(position={"x": 2, "y": 2}, force=True)
    expect(pop(pg)).to_have_count(0)
    pg.keyboard.press("l")
    expect(pop(pg).locator(".xo-layouts")).to_be_visible()
    close_layouts()
    expect(helm.locator("h1")).to_have_text(main_name)
    assert board_ids(pg) == main_ids, (board_ids(pg), main_ids)

    # Appearance, Canvas switcher: Tabs swaps the helm for the tab row while the canvas is open; Helm swaps back.
    pg.evaluate("XOLook.change((s, lk) => { lk.cvNav = 'tabs'; }, { quiet: true })")
    strip = pg.locator(".xo-canvas-bar .xo-tabs")
    expect(pg.locator(".xo-canvas-bar .xo-helm")).to_have_count(0)
    expect(strip.get_by_role("tab")).to_have_count(2)
    expect(strip.get_by_role("tab", name=W("canvas.first_title"))).to_have_attribute("aria-selected", "true")
    strip.get_by_role("tab", name="Second").click()
    expect(strip.get_by_role("tab", name="Second")).to_have_attribute("aria-selected", "true")
    strip.get_by_role("tab", name=W("canvas.first_title")).click()
    expect(widget(pg, "tasks")).to_have_count(1)
    pg.evaluate("XOLook.change((s, lk) => { lk.cvNav = 'helm'; }, { quiet: true })")
    expect(pg.locator(".xo-canvas-bar .xo-tabs")).to_have_count(0)
    expect(helm.locator("h1")).to_have_text(W("canvas.first_title"))

    # Move Bills to Second, check it arrived, then undo the move.
    more(pg, "bills", "Second")
    expect(widget(pg, "bills")).to_have_count(0)
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(
        W("canvas.w_moved", name=W("canvas.widgets.bills"), canvas="Second")
    )
    tabs.get_by_role("tab", name="Second").click()
    expect(widget(pg, "bills")).to_have_count(1)
    pg.get_by_role("button", name=W("canvas.undo")).click()
    expect(widget(pg, "bills")).to_have_count(0)
    tabs.get_by_role("tab", name=W("canvas.first_title")).click()
    expect(widget(pg, "bills")).to_have_count(1)

    # Side tab: Tasks leaves the board for the side pane, and comes back.
    side = pg.get_by_role("complementary", name=W("canvas.pane_aria"))
    tool(pg, "tasks", W("canvas.m_to_pane"))
    expect(side).to_be_visible()
    expect(side.get_by_role("tab", name=W("canvas.widgets.tasks"))).to_have_attribute("aria-selected", "true")
    expect(side.locator(".page-head h1")).to_have_text(W("app.nav.tasks"))
    expect(widget(pg, "tasks")).to_have_count(0)
    side.get_by_role("button", name=W("canvas.m_move_to")).click()
    expect(widget(pg, "tasks")).to_have_count(1)
    expect(side).to_be_hidden()

    # Side tabs survive leaving the screen; the close button shuts one.
    tool(pg, "bills", W("canvas.m_to_pane"))
    pg.locator(".side").get_by_role("link", name=W("app.nav.today")).click()
    pg.wait_for_selector(".dayline")
    open_canvas(pg)
    expect(side.get_by_role("tab", name=W("canvas.widgets.bills"))).to_be_visible()
    side.get_by_role("button", name=W("canvas.tab_close", name=W("canvas.widgets.bills"))).click()
    expect(side).to_be_hidden()
    add(pg, W("canvas.widgets.bills"))

    # Rename shows the chosen icon; No icon clears it.
    tabs.get_by_role("tab", name="Second").click()
    pg.get_by_role("button", name=W("canvas.rename")).click()
    expect(
        pop(pg).get_by_role(
            "button",
            name=re.compile("^" + re.escape(W("canvas.icon_button", label=W("canvas.icon_label"), name="house"))),
        )
    ).to_be_visible()
    pop(pg).get_by_role("button", name=W("canvas.icon_none"), exact=True).click()
    pop(pg).get_by_role("button", name=W("common.save"), exact=True).click()
    expect(tabs.get_by_role("tab", name="Second").locator("svg")).to_have_count(0)
    tabs.get_by_role("tab", name=W("canvas.first_title")).click()

    # Double-clicking a tab opens the rename form for that canvas.
    tabs.get_by_role("tab", name=W("canvas.first_title")).dblclick()
    expect(pop(pg).locator("#f-title")).to_have_value(W("canvas.first_title"))
    pop(pg).get_by_role("button", name=W("common.cancel")).click()

    # Rename Main, reload: both canvases and the layout come back from the server.
    pg.get_by_role("button", name=W("canvas.rename")).click()
    pop(pg).locator("#f-title").fill("Home base")
    pop(pg).get_by_role("button", name=W("common.save"), exact=True).click()
    expect(tabs.get_by_role("tab", name="Home base")).to_be_visible()
    widget(pg, "bills").get_by_role("button", name=W("canvas.w_roll")).click()
    # Leaving the screen saves straight away; wait for that save before reloading.
    with pg.expect_response(lambda r: r.request.method == "PUT" and "/api/items/canvas" in r.url):
        pg.locator(".side").get_by_role("link", name=W("app.nav.today")).click()
    pg.wait_for_selector(".dayline")
    pg.reload()
    pg.wait_for_selector(".dayline", timeout=20000)
    open_canvas(pg)
    expect(tabs.get_by_role("tab")).to_have_count(2)
    expect(tabs.get_by_role("tab", name="Home base")).to_have_attribute("aria-selected", "true")
    expect(widget(pg, "bills")).to_have_class(re.compile(r"\bxo-w-rolled\b"))
    assert node(pg, "bills")["h"] == 2
    widget(pg, "bills").get_by_role("button", name=W("canvas.w_unroll")).click()
    assert node(pg, "bills")["h"] == 16

    # Copies, names and options: Add another puts a second Bills beside the first; the Options tool renames it
    # and hides its page heading; Undo takes both back; after a reload both copies keep their names.
    pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
    row = leaf(pg, W("canvas.widgets.bills"))
    expect(row.locator(".xo-wcount")).to_be_hidden()
    row.get_by_role("button", name=W("canvas.add_another_for", name=W("canvas.widgets.bills"))).click()
    expect(widget(pg, "bills:2")).to_have_count(1)
    expect(row.locator(".xo-wcount")).to_have_text(W("canvas.copies", n=2))
    pop(pg).get_by_role("button", name=W("common.close"), exact=True).click()
    expect(widget(pg, "bills:2").locator(".xo-w-title")).to_have_text(W("canvas.widgets.bills"))
    expect(widget(pg, "bills:2").locator(".page-head h1")).to_be_visible()
    tool(pg, "bills:2", W("canvas.m_options"))
    pop(pg).locator("#f-title").fill("  Rent  ")
    pop(pg).locator("#f-heading").uncheck()
    pop(pg).get_by_role("button", name=W("canvas.opt_save")).click()
    expect(widget(pg, "bills:2").locator(".xo-w-title")).to_have_text("Rent")
    expect(widget(pg, "bills:2").locator(".page-head h1")).to_be_hidden()
    expect(widget(pg, "bills")).to_have_count(1)
    expect(widget(pg, "bills").locator(".xo-w-title")).to_have_text(W("canvas.widgets.bills"))
    pg.get_by_role("button", name=W("canvas.undo")).click()
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W("canvas.undone", what=W("canvas.change.options")))
    expect(widget(pg, "bills:2").locator(".xo-w-title")).to_have_text(W("canvas.widgets.bills"))
    expect(widget(pg, "bills:2").locator(".page-head h1")).to_be_visible()
    pg.get_by_role("button", name=W("canvas.redo")).click()
    expect(widget(pg, "bills:2").locator(".xo-w-title")).to_have_text("Rent")
    tool(pg, "bills", W("canvas.m_options"))
    pop(pg).locator("#f-title").fill("Household")
    # Look of this widget: Outline frame, Slim bar, a 50% background and blur 8 on this widget only.
    pop(pg).locator("[data-fk='wlook-chrome']").select_option("outline")
    pop(pg).locator("[data-fk='wlook-head']").select_option("slim")
    bgbox = pop(pg).locator("[data-fk='wlook-bg'] input.xo-hex")
    bgbox.fill("#ffeecc")
    bgbox.dispatch_event("change")
    for fk, val in (("wlook-op-n", "50"), ("wlook-blur-n", "8")):
        box = pop(pg).locator(f"[data-fk='{fk}']")
        box.fill(val)
        box.dispatch_event("change")
    pop(pg).get_by_role("button", name=W("canvas.opt_save")).click()
    expect(widget(pg, "bills").locator(".xo-w-title")).to_have_text("Household")
    own = widget(pg, "bills").locator(".xo-w")
    expect(own).to_have_attribute("data-own-chrome", "outline")
    expect(own).to_have_attribute("data-own-head", "slim")
    assert "blur(8px)" in own.evaluate("e => getComputedStyle(e).backdropFilter")
    assert "--own-bg" in (own.get_attribute("style") or "")
    expect(widget(pg, "bills:2").locator(".xo-w")).not_to_have_attribute("data-own-chrome", re.compile("."))
    assert "blur" not in widget(pg, "bills:2").locator(".xo-w").evaluate("e => getComputedStyle(e).backdropFilter")
    with pg.expect_response(lambda r: r.request.method == "PUT" and "/api/items/canvas" in r.url):
        pg.locator(".side").get_by_role("link", name=W("app.nav.today")).click()
    pg.wait_for_selector(".dayline")
    pg.reload()
    pg.wait_for_selector(".dayline", timeout=20000)
    open_canvas(pg)
    expect(widget(pg, "bills")).to_have_count(1)
    expect(widget(pg, "bills:2")).to_have_count(1)
    expect(widget(pg, "bills").locator(".xo-w-title")).to_have_text("Household")
    expect(widget(pg, "bills:2").locator(".xo-w-title")).to_have_text("Rent")
    expect(widget(pg, "bills").locator(".xo-w")).to_have_attribute("data-own-chrome", "outline")
    tool(pg, "bills", W("canvas.m_options"))
    expect(pop(pg).locator("[data-fk='wlook-chrome']")).to_have_value("outline")
    expect(pop(pg).locator("[data-fk='wlook-head']")).to_have_value("slim")
    expect(pop(pg).locator("[data-fk='wlook-blur-n']")).to_have_value("8")
    expect(pop(pg).locator("[data-fk='wlook-op-n']")).to_have_value("50")
    expect(pop(pg).locator("[data-fk='wlook-bg'] input.xo-hex")).to_have_value("#ffeecc")
    pop(pg).get_by_role("button", name=W("canvas.opt_save")).click()
    expect(widget(pg, "bills:2").locator(".page-head h1")).to_be_hidden()
    expect(widget(pg, "bills").locator(".page-head h1")).to_be_visible()
    # Unticking Bills in Widgets takes both copies off, and one Undo brings both back with their names.
    pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
    leaf(pg, W("canvas.widgets.bills")).locator("> .tree-row .tree-label").click()
    expect(widget(pg, "bills")).to_have_count(0)
    expect(widget(pg, "bills:2")).to_have_count(0)
    pop(pg).get_by_role("button", name=W("common.close"), exact=True).click()
    pg.get_by_role("button", name=W("canvas.undo")).click()
    expect(widget(pg, "bills:2").locator(".xo-w-title")).to_have_text("Rent")
    expect(widget(pg, "bills").locator(".xo-w-title")).to_have_text("Household")
    helpers = pg.evaluate("""async () => {
      const { cleanOpts, typeOf } = await import('/js/widgets.js');
      return {
        type: typeOf('bills:2'), plain: typeOf('bills'),
        kept: cleanOpts('bills', { title: '  Name  ', heading: false, bogus: 1 }),
        dropped: cleanOpts('bills', { heading: 'yes', title: 7 }),
        long: cleanOpts('bills', { title: 'x'.repeat(100) }).title.length,
      };
    }""")
    want = {"type": "bills", "plain": "bills", "kept": {"title": "Name", "heading": False}, "dropped": {}, "long": 60}
    assert helpers == want, helpers

    # Delete the second canvas through Rename: two presses on Delete.
    tabs.get_by_role("tab", name="Second").click()
    pg.get_by_role("button", name=W("canvas.rename")).click()
    dlg = pop(pg)
    dlg.get_by_role("button", name=W("common.delete")).click()
    dlg.get_by_role("button", name=W("common.delete_confirm")).click()
    expect(tabs).to_be_hidden()
    expect(helm.locator("h1")).to_have_text("Home base")

    # Every widget in the registry renders on one canvas without an error; Fit all and Reset layout run.
    pg.get_by_role("button", name=W("canvas.new")).click()
    pop(pg).locator("#f-title").fill("Everything")
    pop(pg).get_by_role("button", name=W("canvas.new_save")).click()
    ids = pg.evaluate("async () => Object.keys((await import('/js/widgets.js')).WIDGETS)")
    assert len(ids) >= 35, ids
    bridge = [
        "clock",
        "next",
        "dayline",
        "three",
        "coming",
        "line",
        "nudge",
        "week",
        "month",
        "tasks-list",
        "quick",
        "diary-list",
        "routine-list",
        "bills-list",
        "money",
        "obligations-list",
        "checkins-week",
        "history",
        "plancard",
        "launcher",
        "body",
        "countdown",
        "datecalc",
    ]
    assert len(bridge) == 23 and all(b in ids for b in bridge), ids
    for wid in ids:
        pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
        pop(pg).get_by_role("button", name=W("common.expand_all")).click()
        pop(pg).locator(f"li[data-widget='{wid}'] > .tree-row").click()
        expect(pg.locator(f".xo-board [data-widget='{wid}'] .xo-w-body > *").first).to_be_attached()
        expect(pop(pg)).to_be_visible()
        pop(pg).get_by_role("button", name=W("common.close"), exact=True).click()
    expect(pg.locator(".xo-w-body .empty", has_text=W("canvas.w_failed"))).to_have_count(0)
    pg.get_by_role("button", name=W("canvas.fit_all")).click()
    pg.get_by_role("button", name=W("canvas.reset_layout")).click()
    assert node(pg, "today")["w"] == 12 and node(pg, "today")["h"] == 24
    pg.screenshot(path=SHOTS / "canvas-everything.png", full_page=True)

    # The Bridge widgets: the clock shows seconds when asked, the month moves, the countdown follows its option.
    expect(widget(pg, "clock").locator(".cw-time")).to_be_visible()
    # Every widget has its own icon: the placed clock's title bar and every row of the Widgets list.
    expect(widget(pg, "clock").locator(".xo-w-head .xo-w-ico svg")).to_have_count(1)
    pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
    leaf(pg, W("canvas.widgets.clock"))
    rows = pop(pg).locator("[data-widget]")
    assert rows.count() >= 40, rows.count()
    bare = pg.evaluate(
        "() => [...document.querySelectorAll('dialog.xo-pop[open] [data-widget]')]"
        ".filter((e) => !e.querySelector('.tree-ico')).map((e) => e.dataset.widget)"
    )
    assert not bare, f"widgets without an icon in the list: {bare}"
    pg.keyboard.press("Escape")
    expect(pop(pg)).to_have_count(0)
    expect(widget(pg, "clock").locator("svg.xo-clock")).to_have_count(1)
    facts = pg.evaluate(
        """async () => {
          const m = await import('/js/datecalc.js');
          const f = m.yearFacts(new Date(2026, 10, 30));
          const e = m.addPeriod(new Date(2026, 0, 31), { months: 1 });
          return { f, e: [e.getFullYear(), e.getMonth(), e.getDate()] };
        }"""
    )
    assert facts["f"] == {"quarter": 4, "week": 49, "daysDone": 334, "weeksDone": 47, "daysLeft": 31, "weeksLeft": 4}, (
        facts
    )
    assert facts["e"] == [2026, 1, 28], facts
    prec = pg.evaluate(
        """async () => {
          const m = await import('/js/datecalc.js');
          const P = m.parseAt;
          return {
            y: m.diffAt('year', P('year', '2020'), P('year', '2026')).years,
            mo: m.diffAt('month', P('month', '2025-11'), P('month', '2026-02')).totalMonths,
            s: m.diffAt('second', P('second', '2026-01-01T00:00:00'), P('second', '2026-01-02T01:01:01')).totalSeconds,
            us: m.diffAt(
              'micro', P('micro', '2026-01-01T00:00:05.000001'), P('micro', '2026-01-01T00:00:05.000011'),
            ).totalMicros,
            c: m.convertAt('day', 'year', '2026-03-15'),
            p: m.convertAt('day', 'micro', '2026-03-15'),
            a: m.addAt('micro', '2026-03-15T09:30:05.999999', 1, 'micros'),
          };
        }"""
    )
    assert prec == {
        "y": 6,
        "mo": 3,
        "s": 90061,
        "us": "10",
        "c": "2026",
        "p": "2026-03-15T00:00:00.000000",
        "a": "2026-03-15T09:30:06.000000",
    }, prec
    expect(widget(pg, "clock").locator(".cw-sec")).to_have_count(0)
    tool(pg, "clock", W("canvas.m_options"))
    pop(pg).locator("#f-seconds").check()
    pop(pg).get_by_role("button", name=W("canvas.opt_save")).click()
    expect(widget(pg, "clock").locator(".cw-sec")).to_have_text(re.compile(r"^\d\d$"))
    # The clock hands move on their own: smooth second hand by default, same svg kept across the one-second redraw.
    hand_js = (
        "() => { const e = document.querySelector('.cw-clock .xo-clock-hand-s');"
        " const r = e.getBoundingClientRect();"
        " return e.style.transform + ' ' + [r.x, r.y, r.width, r.height].join(','); }"
    )
    pg.emulate_media(reduced_motion="no-preference")
    pg.wait_for_timeout(1200)
    first = pg.evaluate(hand_js)
    pg.wait_for_timeout(1200)
    again = pg.evaluate(hand_js)
    assert first != again, f"the second hand did not move: {first} {again}"
    pg.evaluate("() => { window.__hand = document.querySelector('.cw-clock .xo-clock-hand-s'); }")
    pg.wait_for_timeout(1300)
    assert pg.evaluate(
        "() => window.__hand === document.querySelector('.cw-clock .xo-clock-hand-s') && window.__hand.isConnected"
    ), "the clock face was rebuilt"
    tool(pg, "clock", W("canvas.m_options"))
    pop(pg).locator("#f-sweep").uncheck()
    pop(pg).locator("#f-animate").uncheck()
    pop(pg).get_by_role("button", name=W("canvas.opt_save")).click()
    expect(widget(pg, "clock").locator("svg.xo-clock")).not_to_have_class(re.compile("is-anim"))
    pg.evaluate("() => { window.__hand = document.querySelector('.cw-clock .xo-clock-hand-s'); }")
    t0 = pg.evaluate(hand_js)
    pg.wait_for_timeout(1500)
    assert pg.evaluate("() => window.__hand === document.querySelector('.cw-clock .xo-clock-hand-s')"), (
        "face rebuilt, animate off"
    )
    assert t0 != pg.evaluate(hand_js), "the second hand did not tick with animate off"
    tool(pg, "clock", W("canvas.m_options"))
    pop(pg).locator("#f-sweep").check()
    pop(pg).locator("#f-animate").check()
    pop(pg).get_by_role("button", name=W("canvas.opt_save")).click()
    # strftime: the conversions, checked on a fixed date.
    sf = pg.evaluate(
        """async () => {
          const { strftime } = await import('/js/strftime.js');
          const d = new Date(2026, 10, 30, 13, 5, 9);
          return ['%A %-d %B %Y', '%I:%M %p', '%-I:%M %P', '%V', '%j', '%^a', '%Q', '%F %T', '%%',
            '%q'].map((p) => strftime(p, d));
        }"""
    )
    assert sf == [
        "Monday 30 November 2026",
        "01:05 PM",
        "1:05 pm",
        "49",
        "334",
        "MON",
        "4",
        "2026-11-30 13:05:09",
        "%",
        "%q",
    ], sf
    # Options icon is drawn, and More always lists Refresh, Reset size, Options and the widget's own tools.
    expect(widget(pg, "clock").locator(".xo-w-tools [data-tool='options'] .ico svg")).to_have_count(1)
    widget(pg, "clock").hover()
    widget(pg, "clock").locator(".xo-w-more").click()
    mn = pg.get_by_role("menu")
    for key in ("canvas.m_refresh", "canvas.m_reset_size", "canvas.m_options", "canvas.cw.clock.format"):
        expect(mn.get_by_role("menuitem", name=W(key), exact=True)).to_have_count(1)
    widget(pg, "clock").locator(".xo-w-more").click()
    # The line builder: an old clock starts on the two default lines, add a third from chips, reload keeps three.
    tool(pg, "clock", W("canvas.cw.clock.format"))
    pb = pop(pg)
    expect(pb.locator(".cw-fmt-pat")).to_have_count(2)
    expect(pb.locator(".cw-fmt-pat").nth(0)).to_have_value("%-I:%M %p")
    pb.get_by_role("button", name=W("canvas.fmt.add"), exact=True).click()
    expect(pb.locator(".cw-fmt-pat")).to_have_count(3)
    pb.locator("[data-pat='%A']").click()
    pb.locator("[data-pat=' ']").click()
    pb.locator("[data-pat='%Y']").click()
    expect(pb.locator(".cw-fmt-pat").nth(2)).to_have_value("%A %Y")
    pb.get_by_role("button", name=W("canvas.fmt.help"), exact=True).click()
    expect(pg.get_by_text("Offset from UTC")).to_be_visible()
    pg.keyboard.press("Escape")
    want = pg.evaluate("async () => (await import('/js/strftime.js')).strftime('%A %Y', new Date())")
    expect(widget(pg, "clock").locator(".cw-digital .cw-row").nth(2)).to_have_text(want)
    pg.wait_for_timeout(1200)  # the canvas saves half a second after a change
    pg.reload()
    open_canvas(pg)
    tool(pg, "clock", W("canvas.cw.clock.format"))
    expect(pop(pg).locator(".cw-fmt-pat")).to_have_count(3)
    expect(pop(pg).locator(".cw-fmt-pat").nth(2)).to_have_value("%A %Y")
    pg.keyboard.press("Escape")
    # Clock colours: own, then a theme family, then back to the app.
    tool(pg, "clock", W("canvas.cw.clock.format"))
    pc = pop(pg)
    pc.get_by_role("radio", name=W("canvas.clockc.from_own"), exact=True).click()
    sec = pc.locator("[data-fk='clock-col-sec'] .xo-hex")
    sec.fill("#0000ff")
    sec.press("Enter")
    sec.blur()
    expect(widget(pg, "clock").locator(".xo-clock-hand-s")).to_have_css("stroke", "rgb(0, 0, 255)")
    pg.screenshot(path=SHOTS / "clock-popover-1280.png")
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.wait_for_timeout(400)
    pg.screenshot(path=SHOTS / "clock-popover-390.png")
    fit = pop(pg).locator(".cw-fmt-edit").evaluate("el => [el.scrollWidth, el.clientWidth]")
    assert fit[0] <= fit[1] + 1, f"the lines editor overflows its popover at 390: {fit}"
    pg.set_viewport_size({"width": 1280, "height": 900})
    pg.wait_for_timeout(400)
    pc = pop(pg)
    pc.get_by_role("radio", name=W("canvas.clockc.from_family"), exact=True).click()
    theme = pc.locator("[data-fk='clock-theme']")
    expect(theme.locator("option")).not_to_have_count(1)
    theme.select_option(index=1)
    expect(widget(pg, "clock").locator(".cw-clock")).to_have_class(re.compile(r"\bthemed\b"))
    assert pg.evaluate(
        "() => document.querySelector('.xo-board [data-widget=clock] .cw-clock').style.getPropertyValue('--nh')"
    ), "no theme numbers on the clock"
    widget(pg, "clock").screenshot(path=SHOTS / "clock-family.png")
    pc.get_by_role("radio", name=W("canvas.clockc.from_own"), exact=True).click()
    widget(pg, "clock").screenshot(path=SHOTS / "clock-own.png")
    pc.get_by_role("radio", name=W("canvas.clockc.from_app"), exact=True).click()
    expect(widget(pg, "clock").locator(".cw-clock")).not_to_have_class(re.compile(r"\bthemed\b"))
    assert not pg.evaluate(
        "() => document.querySelector('.xo-board [data-widget=clock] .cw-clock').getAttribute('style') || ''"
    ).strip(), "colours left on the clock"
    pg.keyboard.press("Escape")
    pg.set_viewport_size({"width": 1400, "height": 900})
    # The date calculator: between two dates, then add a month.
    dc = widget(pg, "datecalc")
    dc.get_by_label(W("canvas.cw.datecalc.from"), exact=True).fill("2026-01-01")
    dc.get_by_label(W("canvas.cw.datecalc.to"), exact=True).fill("2029-03-15")
    expect(dc).to_contain_text("3y 2m 14d")
    expect(dc).to_contain_text("1169 days")
    dc.get_by_text(W("canvas.cw.datecalc.addmode"), exact=True).first.click()
    dc.get_by_label(W("canvas.cw.datecalc.start"), exact=True).fill("2026-01-31")
    dc.get_by_label(W("canvas.cw.datecalc.n_months"), exact=True).fill("1")
    expect(dc).to_contain_text("Sat 28 Feb 2026")
    # Precision: Year turns both inputs into number boxes and gives the gap in years.
    dc.get_by_role("radio", name=W("canvas.cw.datecalc.between"), exact=True).click()
    dc.get_by_label(W("canvas.cw.datecalc.grain"), exact=True).select_option("year")
    for key in ("from", "to"):
        assert dc.get_by_label(W(f"canvas.cw.datecalc.{key}"), exact=True).get_attribute("type") == "number"
    dc.get_by_label(W("canvas.cw.datecalc.from"), exact=True).fill("2020")
    dc.get_by_label(W("canvas.cw.datecalc.to"), exact=True).fill("2026")
    expect(dc.locator(".cw-dc-row", has_text=W("canvas.cw.datecalc.r_years"))).to_contain_text("6")
    for vw, tag in ((1280, "1280"), (390, "390")):
        pg.set_viewport_size({"width": vw, "height": 900})
        dc.scroll_into_view_if_needed()
        dc.screenshot(path=SHOTS / f"datecalc-year-{tag}.png")
    pg.set_viewport_size({"width": 1400, "height": 900})
    # Precision to the microsecond: a date and time box with a microseconds box beside it.
    dc.get_by_label(W("canvas.cw.datecalc.grain"), exact=True).select_option("micro")
    dc.get_by_label(W("canvas.cw.datecalc.from"), exact=True).fill("2026-01-01T00:00:05")
    dc.get_by_label(W("canvas.cw.datecalc.to"), exact=True).fill("2026-01-01T00:00:05")
    us = dc.get_by_label(W("canvas.cw.datecalc.micros"), exact=True)
    us.nth(0).fill("1")
    us.nth(1).fill("11")
    expect(dc.locator(".cw-dc-row", has_text=W("canvas.cw.datecalc.r_micros"))).to_contain_text("10 ")
    for vw, tag in ((1280, "1280"), (390, "390")):
        pg.set_viewport_size({"width": vw, "height": 900})
        dc.scroll_into_view_if_needed()
        dc.screenshot(path=SHOTS / f"datecalc-micro-{tag}.png")
        if vw == 390:
            mw = dc.locator(".cw-dc-main").first.evaluate("el => el.getBoundingClientRect().width")
            assert mw >= 200, f"the From input is only {mw}px wide at 390"
    pg.set_viewport_size({"width": 1400, "height": 900})
    dc.get_by_label(W("canvas.cw.datecalc.grain"), exact=True).select_option("day")
    title = widget(pg, "month").locator(".cw-month-title")
    first = title.inner_text()
    tool(pg, "month", W("canvas.cw.month.next"))
    expect(title).not_to_have_text(first)
    tool(pg, "month", W("canvas.cw.month.previous"))
    expect(title).to_have_text(first)
    expect(widget(pg, "countdown").locator(".cw-body, .xo-w-body").first).not_to_contain_text("Countdown test bill")
    pg.evaluate(
        """async () => {
          const store = await import('/js/store.js');
          const u = await import('/js/util.js');
          const due = u.addDays(u.today(), 3);
          const data = { name: 'Countdown test bill', amount: 10, due, repeat: 'monthly', finished: false, custom: {} };
          await store.save('bill', u.uid(), data);
        }"""
    )
    tool(pg, "countdown", W("canvas.m_options"))
    pop(pg).locator("#f-what").select_option("bills")
    pop(pg).get_by_role("button", name=W("canvas.opt_save")).click()
    expect(widget(pg, "countdown").locator(".cw-count")).to_contain_text("Countdown test bill")
    expect(
        widget(pg, "countdown").locator(".cw-count li", has_text="Countdown test bill").locator("strong")
    ).to_have_text("3")

    # A check-in saved inside its widget stays on the canvas.
    widget(pg, "checkin-weekly").get_by_role("button", name=W("checkin.save")).click()
    expect(pg.locator("#toasts .xo-toast").last).to_be_visible()
    assert pg.evaluate("location.hash") == "#/canvas"
    tabs.get_by_role("tab", name="Home base").click()
    expect(tabs.get_by_role("tab", name="Home base")).to_have_attribute("aria-selected", "true")
    expect(widget(pg, "bills:2")).to_be_attached()

    # Phone width: a plain list, nothing to drag, no Widgets button and no side pane.
    pg.set_viewport_size({"width": 390, "height": 860})
    expect(pg.locator(".xo-board")).to_have_class(re.compile(r"\bxo-board-list\b"))
    expect(widget(pg, "tasks").locator(".xo-w-body .page-head h1")).to_have_text(W("app.nav.tasks"))
    expect(pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True)).to_be_hidden()
    expect(widget(pg, "tasks").locator(".xo-w-grip")).to_have_count(0)
    expect(helm_name).to_be_visible()
    pg.screenshot(path=SHOTS / "canvas-phone.png")

    # Phone order and hide: Arrange, Hide Tasks, the choice survives a reload, Down changes the order.
    def phone_ids():
        return pg.evaluate(
            "[...document.querySelectorAll('.xo-board-list > [data-widget]')].map((e) => e.dataset.widget)"
        )

    start = phone_ids()
    assert len(start) >= 2, start
    first, second = start[0], start[1]

    def arr(wid, which):
        return pg.locator(f".xo-board-list > [data-widget='{wid}'] [data-arr='{which}']")

    pg.get_by_role("button", name=W("canvas.arrange"), exact=True).click()
    arr(first, "hide").click()
    assert phone_ids() == start[1:], phone_ids()
    expect(pg.locator(f".xo-arr-hidden [data-hidden-widget='{first}']")).to_be_visible()
    pg.wait_for_timeout(1200)  # the canvas saves half a second after a change
    pg.set_viewport_size({"width": 1400, "height": 900})
    pg.reload()
    pg.wait_for_selector(".xo-canvas .xo-board", timeout=20000)
    pg.set_viewport_size({"width": 390, "height": 860})
    expect(pg.locator(".xo-board-list")).to_be_attached()
    assert phone_ids() == start[1:], phone_ids()
    pg.get_by_role("button", name=W("canvas.arrange"), exact=True).click()
    pg.locator(f".xo-arr-hidden [data-hidden-widget='{first}'] button").dispatch_event("click")
    assert phone_ids() == start, phone_ids()
    arr(first, "down").click()
    assert phone_ids()[:2] == [second, first], phone_ids()
    arr(first, "up").click()
    assert phone_ids() == start, phone_ids()
    arr(second, "up").click()
    assert phone_ids()[:2] == [second, first], phone_ids()
    pg.get_by_role("button", name=W("canvas.arrange_done"), exact=True).click()
    expect(pg.locator(".xo-arr")).to_have_count(0)
    pg.screenshot(path=SHOTS / "canvas-phone-arranged.png")
    pg.set_viewport_size({"width": 1400, "height": 900})
    expect(pg.locator(".xo-board.grid-stack")).to_have_count(1)

    # Layout code: copy the code, clear the board, paste it back; the same widgets return. Junk is refused.
    before = board_ids(pg)
    assert len(before) >= 2, before
    pg.get_by_role("button", name=W("canvas.rename")).click()
    code = pop(pg).locator("#f-code").input_value()
    assert code.startswith("XC1-"), code
    pg.keyboard.press("Escape")
    expect(pop(pg)).to_have_count(0)
    clear_board()
    pg.get_by_role("button", name=W("canvas.rename")).click()
    pop(pg).locator("#f-code").fill("XC1-not-a-layout")
    pop(pg).get_by_role("button", name=W("canvas.code_paste")).click()
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W("canvas.code_bad"))
    expect(pg.locator(".xo-board [data-widget]")).to_have_count(0)
    pop(pg).locator("#f-code").fill(code)
    pop(pg).get_by_role("button", name=W("canvas.code_paste")).click()
    expect(pg.locator(".xo-board [data-widget]")).to_have_count(len(before))
    after = board_ids(pg)
    assert after == before, (after, before)
    # float: the Rename toggle turns GridStack float on for this canvas and it is saved
    pop(pg).locator("#f-float").check()
    pop(pg).get_by_role("button", name=W("common.save"), exact=True).click()
    expect(pop(pg)).to_have_count(0)
    assert pg.evaluate("document.querySelector('.xo-board').gridstack.opts.mode") == "float"
    pg.get_by_role("button", name=W("canvas.undo"), exact=True).click()
    expect(pg.locator(".xo-board [data-widget]")).to_have_count(0)
    pg.get_by_role("button", name=W("canvas.redo"), exact=True).click()
    expect(pg.locator(".xo-board [data-widget]")).to_have_count(len(before))

    # The Bridge starter at 5120 x 2160: a new canvas, Starter layout > Bridge places nine columns of widgets,
    # none of them showing an error. Timer, Scratch pad and the Board and Focus control are tried on it.
    pg.set_viewport_size({"width": 5120, "height": 2160})
    pg.get_by_role("button", name=W("canvas.new")).click()
    pop(pg).locator("#f-title").fill("Bridge")
    pop(pg).get_by_role("button", name=W("canvas.new_save")).click()
    expect(pg.locator(".xo-canvas-empty")).to_be_visible()
    starter(pg, "bridge")
    expect(pg.locator(".xo-board [data-widget]").first).to_be_attached()
    bridge_ids = board_ids(pg)
    columns = [
        ["now", "next", "line", "dayline", "three", "coming"],
        ["tasks-list", "quick"],
        ["diary-list", "month", "week"],
        ["routine-list", "routine-week"],
        ["next-court", "obligations-list", "reports"],
        ["money", "next-30", "by-bill", "bills-list", "add-bill"],
        ["checkins-week", "yesterday-evening", "weekly-checkin", "four-weeks", "last-28"],
        ["plancard", "write-next-box", "boxes-to-write", "in-my-own-words", "who-to-call", "nudge"],
        ["scratch", "timer", "notes"],
    ]
    assert sorted(w for col in columns for w in col) == bridge_ids, bridge_ids
    xs = sorted({node(pg, col[0])["x"] for col in columns})
    info = pg.evaluate(
        "({ bw: document.querySelector('.xo-board').clientWidth, iw: innerWidth,"
        " fs: getComputedStyle(document.documentElement).fontSize })"
    )
    assert len(xs) == 9, (xs, info, {w: node(pg, w) for w in bridge_ids})
    for col in columns:
        assert {node(pg, w)["x"] for w in col} == {node(pg, col[0])["x"]}, col
    assert node(pg, "tasks-list")["w"] == 4 and node(pg, "diary-list")["w"] == 4 and node(pg, "now")["w"] == 2
    pg.wait_for_timeout(800)
    expect(pg.locator(".xo-w-body .empty", has_text=W("canvas.w_failed"))).to_have_count(0)
    expect(pg.locator(".xo-w-body", has_text=W("canvas.w_failed"))).to_have_count(0)
    # The duplicated heading inside Today's three is marked (curly or straight apostrophe); the Appearance option
    # that hides it may have been changed earlier in this run.
    expect(widget(pg, "three").locator(".sec-head h2")).to_have_class(re.compile(r"xo-dup-head"))
    pg.screenshot(path=SHOTS / "canvas-bridge.png")

    # Timer: Start, wait, Pause. The reading is not zero and not the full time, and it holds while paused.
    timer = widget(pg, "timer")
    expect(timer.locator(".cw-timer-time")).to_have_text("10:00")
    timer.get_by_role("button", name=W("canvas.cw.timer.start"), exact=True).click()
    pg.wait_for_timeout(2300)
    timer.get_by_role("button", name=W("canvas.cw.timer.pause"), exact=True).click()
    reading = timer.locator(".cw-timer-time").inner_text()
    assert re.fullmatch(r"\d\d:\d\d", reading) and reading not in ("00:00", "10:00"), reading
    pg.wait_for_timeout(1500)
    assert timer.locator(".cw-timer-time").inner_text() == reading
    timer.get_by_role("button", name=W("canvas.cw.timer.reset"), exact=True).click()
    expect(timer.locator(".cw-timer-time")).to_have_text("10:00")

    # Scratch pad: typed text is saved as a note and survives a reload.
    area = widget(pg, "scratch").locator("textarea")
    with pg.expect_response(lambda r: r.request.method == "PUT" and "scratch" in r.url):
        area.fill("Remember the milk")

    # Inbox widget: capture through it, the count follows, and a task due for chasing is listed.
    pg.evaluate(
        "async () => { const d = await import('/js/taskdata.js'); const u = await import('/js/util.js');"
        " await d.quickTask('zzchase task', { waiting: { who: 'Lee', since: u.today(), chase: u.today() } }); }"
    )
    pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
    pop(pg).get_by_role("button", name=W("common.expand_all")).click()
    pop(pg).locator("li[data-widget='inbox'] > .tree-row").click()
    pop(pg).get_by_role("button", name=W("common.close"), exact=True).click()
    expect(pop(pg)).to_have_count(0)
    ib = widget(pg, "inbox")
    ib.get_by_label(W("canvas.cw.inbox.label")).fill("zzwidget capture")
    ib.get_by_role("button", name=W("canvas.cw.inbox.add"), exact=True).click()
    expect(ib.get_by_text(W("canvas.cw.inbox.count").replace("{n}", "1"))).to_be_visible()
    expect(ib.get_by_text("zzchase task")).to_be_visible()
    pg.evaluate(
        "async () => { const s = await import('/js/store.js');"
        " await s.removeMany(s.byKind('inbox').map((i) => i.id)); }"
    )
    # Take the Inbox widget off again so the Bridge layout is as it was.
    pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
    pop(pg).get_by_role("button", name=W("common.expand_all")).click()
    pop(pg).locator("li[data-widget='inbox'] > .tree-row").click()
    pop(pg).get_by_role("button", name=W("common.close"), exact=True).click()
    expect(pop(pg)).to_have_count(0)
    expect(widget(pg, "inbox")).to_have_count(0)

    # Board and Focus: Focus shows the widget last clicked alone; Board brings the grid back.
    # The choice is kept per device.
    def shown():
        return pg.evaluate(
            "[...document.querySelectorAll('.xo-board [data-widget]')]"
            ".filter((e) => e.offsetParent !== null).map((e) => e.dataset.widget)"
        )

    assert len(shown()) == len(bridge_ids), shown()
    pg.locator(".xo-board [data-widget='month'] .xo-w-title").click()
    pg.get_by_role("radio", name=W("canvas.mode_focus"), exact=True).click()
    assert shown() == ["month"], shown()
    assert pg.evaluate("localStorage.getItem('xo-canvas-mode')") == '"focus"'
    pg.get_by_role("radio", name=W("canvas.mode_board"), exact=True).click()
    assert len(shown()) == len(bridge_ids), shown()
    assert pg.evaluate("localStorage.getItem('xo-canvas-mode')") == '"board"'
    pg.get_by_role("radio", name=W("canvas.mode_focus"), exact=True).click()
    assert shown() == ["month"], shown()
    pg.keyboard.press("Escape")
    assert len(shown()) == len(bridge_ids), shown()
    expect(pg.get_by_role("radio", name=W("canvas.mode_board"), exact=True)).to_have_attribute("aria-checked", "true")

    # The layout and the scratch text come back after a reload.
    pg.wait_for_timeout(900)
    pg.reload()
    pg.wait_for_selector(".xo-canvas .xo-board [data-widget='scratch']", timeout=20000)
    expect(widget(pg, "scratch").locator("textarea")).to_have_value("Remember the milk")
    assert board_ids(pg) == bridge_ids
    pg.set_viewport_size({"width": 1400, "height": 900})

    # tabSet on its own: panels built on first show and kept; Delete closes the focused tab.
    result = pg.evaluate("""async () => {
      const { tabSet } = await import('/js/tabs.js');
      const host = document.createElement('div');
      host.id = 'pane-host';
      document.body.append(host);
      const built = [];
      const pane = tabSet(host, { label: 'Open things' });
      const make = (k) => (body) => {
        built.push(k);
        body.append(Object.assign(document.createElement('input'), { id: 'in-' + k }));
      };
      pane.open('a', 'Alpha', make('a'));
      document.getElementById('in-a').value = 'kept';
      pane.open('b', 'Beta', make('b'));
      pane.select('a');
      return { built, kept: document.getElementById('in-a').value, active: pane.active() };
    }""")
    assert result == {"built": ["a", "b"], "kept": "kept", "active": "a"}, result
    pane = pg.get_by_role("tablist", name="Open things")
    pane.get_by_role("tab", name="Alpha").focus()
    pg.keyboard.press("Delete")
    expect(pane.get_by_role("tab")).to_have_count(1)
    expect(pane.get_by_role("tab", name="Beta")).to_have_attribute("aria-selected", "true")
    expect(pg.locator("#in-b")).to_be_visible()
    pg.get_by_role("button", name=W("pane.close_tab", title="Beta")).click()
    expect(pg.locator("#pane-host .xo-tabs-empty")).to_be_visible()

    # The Messages widget: rows, mute similar, unmute, clear all.
    open_canvas(pg)
    add(pg, W("canvas.widgets.notices"))
    msgs = widget(pg, "notices")
    expect(msgs).to_be_visible()
    pg.evaluate(
        "async () => { const n = await import('/js/notices.js'); await n.clearAll();"
        " n.notify('Saved the probe.', { cat: 'saved' }); }"
    )
    expect(msgs.locator(".notice-row")).to_have_count(1)
    expect(msgs.locator(".notice-row")).to_contain_text("Saved the probe.")
    msgs.locator(".notice-mute").click()
    pop(pg).get_by_role("button", name=W("notices.mute_similar")).click()
    expect(pop(pg)).to_have_count(0)
    pg.evaluate("async () => { (await import('/js/notices.js')).notify('Saved the probe.', { cat: 'saved' }); }")
    expect(msgs.locator(".notice-row.muted")).to_contain_text(W("notices.muted"))
    expect(pg.locator("#toasts .xo-toast", has_text="Saved the probe.")).to_have_count(0)
    msgs.locator(".xo-w-tools [data-tool='muted']").evaluate("e => e.click()")
    expect(pop(pg).locator(".notice-muted-list li")).to_have_count(1)
    pop(pg).get_by_role("button", name=W("notices.unmute")).click()
    expect(pop(pg).locator(".notice-muted-list li")).to_have_count(0)
    pop(pg).get_by_role("button", name=W("common.close"), exact=True).click()
    msgs.locator(".xo-w-tools [data-tool='clear-all']").evaluate("e => e.click()")
    expect(msgs.locator(".notice-row")).to_have_count(0)

    # Shortcuts widget: rename and re-icon the first shortcut, add Notes, move it to the top, reload, undo.
    if not widget(pg, "launcher").count():
        add(pg, W("canvas.widgets.launcher"))
    expect(widget(pg, "launcher")).to_have_count(1)
    tool(pg, "launcher", W("canvas.cw.launcher.edit"))
    sc = pop(pg)
    expect(sc.locator(".cw-sc-row")).to_have_count(11)
    sc.locator(".cw-sc-label").first.fill("Book visit")
    sc.locator(".cw-sc-label").first.blur()
    sc.locator(".cw-sc-ico").first.click()
    pg.locator(".icon-pop #ip-search").fill("star")
    pg.locator(".icon-pop .ip-grid [data-name='star']").first.click()
    pg.keyboard.press("Escape")
    sc.get_by_role("button", name=W("canvas.cw.launcher.add"), exact=True).click()
    expect(sc.locator(".cw-sc-row")).to_have_count(12)
    sc.locator(".cw-sc-act").last.select_option("go:notes")
    for _ in range(11):
        sc.get_by_role("button", name=W("canvas.cw.launcher.up")).nth(11 - _).click()
    expect(sc.locator(".cw-sc-act").first).to_have_value("go:notes")
    pg.wait_for_timeout(1500)
    pg.reload()
    pg.wait_for_selector(".xo-canvas .xo-board", timeout=20000)
    first = widget(pg, "launcher").locator(".cw-sc").first
    expect(first).to_have_attribute("aria-label", W("app.nav.notes"))
    expect(widget(pg, "launcher").locator(".cw-sc").nth(1)).to_have_attribute("aria-label", "Book visit")
    # The chosen icon survives the reload: the drawn span.ico carries the picked name.
    star = widget(pg, "launcher").locator(".cw-sc").nth(1).locator(".ico")
    expect(star).to_have_attribute("data-icon", re.compile(r"^(tabler/)?star(:fill)?(@[\d.]+)?$"))
    first.click()
    pg.wait_for_function("() => location.hash === '#/notes'")
    open_canvas(pg)
    tool(pg, "launcher", W("canvas.cw.launcher.edit"))
    pop(pg).get_by_role("button", name=W("canvas.cw.launcher.remove")).last.click()
    expect(widget(pg, "launcher").locator(".cw-sc")).to_have_count(11)
    pop(pg).get_by_role("button", name=W("common.close"), exact=True).click()
    pg.get_by_role("button", name=W("canvas.undo")).click()
    expect(widget(pg, "launcher").locator(".cw-sc")).to_have_count(12)

    # Take every widget off: one undo step, and the button disables when nothing is placed.
    placed_before = board_ids(pg)
    assert len(placed_before) > 1, placed_before
    pg.get_by_role("button", name=W("canvas.widgets_btn"), exact=True).click()
    pop(pg).get_by_role("button", name=W("canvas.widgets_none_all")).click()
    expect(pg.locator(".xo-board [data-widget]")).to_have_count(0)
    expect(pop(pg).get_by_role("button", name=W("canvas.widgets_none_all"))).to_be_disabled()
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W("canvas.widgets_none_done"))
    pop(pg).get_by_role("button", name=W("common.close"), exact=True).click()
    expect(pop(pg)).to_have_count(0)
    pg.keyboard.press("Control+z")
    pg.wait_for_function(f"() => document.querySelectorAll('.xo-board [data-widget]').length === {len(placed_before)}")
    assert board_ids(pg) == placed_before

    # Space between widgets: with 16px, side-by-side cards sit at least 14px apart.
    expect(pg.locator(".xo-board [data-widget]").first).to_be_visible()
    active_key = pg.locator(".xo-helm-pip[aria-selected='true']").first.get_attribute("data-key")
    assert pg.evaluate("JSON.parse(localStorage.getItem('xo-canvas'))") == active_key, active_key
    # The canvas on screen is the Bridge from above, whose nine columns have no side-by-side pairs at 1400 wide.
    starter(pg, "default")
    expect(pg.locator(".xo-board [data-widget]").first).to_be_attached()
    pg.evaluate("XOLook.change((s, lk) => { lk.wGap = 16; })")
    pg.wait_for_function(
        "() => getComputedStyle(document.documentElement).getPropertyValue('--w-gap').trim() === '16px'"
    )
    pg.wait_for_timeout(500)
    gaps = pg.evaluate(
        "() => { const r = [...document.querySelectorAll('.xo-board > .grid-stack-item > .grid-stack-item-content')]"
        ".map((e) => e.getBoundingClientRect()); const g = [];"
        " for (const a of r) for (const b of r) if (a !== b && a.top < b.bottom - 4 && b.top < a.bottom - "
        "4 && b.left >= a.right - 1) g.push(b.left - a.right);"
        " return g; }"
    )
    assert gaps and min(gaps) >= 14, (
        gaps,
        pg.evaluate("() => document.querySelector('.xo-canvas')?.outerHTML.slice(0, 1500)"),
    )
    pg.evaluate("XOLook.change((s, lk) => { lk.wGap = 8; })")

    # Bridge at 5K: title spaces survive in every kit; in the Ribbon kit the rail is narrow and tools show on focus.
    kit = pg.evaluate("document.documentElement.dataset.kit")
    spaced = pg.evaluate(
        """() => {
          const t = [...document.querySelectorAll('.xo-board .xo-w-title')].find((e) => /\\S \\S/.test(e.textContent));
          if (!t) return null;
          const cs = getComputedStyle(t), c = document.createElement('canvas').getContext('2d');
          c.font = cs.font; c.letterSpacing = cs.letterSpacing; c.wordSpacing = cs.wordSpacing;
          const text = t.textContent;
          return { text, with: c.measureText(text).width, without: c.measureText(text.replace(/ /g, '')).width };
        }"""
    )
    assert spaced and spaced["with"] > spaced["without"], spaced
    if kit == "ribbon":
        pg.set_viewport_size({"width": 5120, "height": 1400})
        pg.wait_for_timeout(300)
        rail = pg.evaluate("document.querySelector('.side').getBoundingClientRect().width")
        assert rail <= 90, rail
        w0 = pg.locator(".xo-board [data-widget]").first
        w0.scroll_into_view_if_needed()
        pg.mouse.move(2, 2)
        tools = w0.locator(".xo-w-head .xo-w-btn:not(.xo-w-grip)").first
        assert float(tools.evaluate("e => getComputedStyle(e).opacity")) == 0
        tools.focus()
        assert float(tools.evaluate("e => getComputedStyle(e).opacity")) == 1
        pg.set_viewport_size({"width": 1400, "height": 900})

    b.close()

assert not errors, errors
assert not offsite, offsite
print("canvas ok")
