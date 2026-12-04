"""Browser test for XOR, the React app at /r.

Uses the account tests/e2e.py made. Fails on any console error or off-site request.
python tests/e2e_r.py [base_url]
"""

import json
import os
import re
import sys
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
W = wording(BASE)
ORIGIN = urlparse(BASE).netloc
errors = []
offsite = []

PARITY = """async ([sel, expr]) => {
  const ui = await import('/js/ui.js');
  const icons = await import('/js/icons.js');
  const tabs = await import('/js/tabs.js');
  const tree = await import('/js/tree.js');
  const want = (new Function('ui', 'icons', 'tabs', 'tree', 'return ' + expr))(ui, icons, tabs, tree);
  const sig = (el) => [
    el.localName, [...el.classList].sort().join('.'), el.getAttribute('role'), el.getAttribute('type'),
    ['aria-pressed', 'aria-checked', 'aria-selected', 'aria-expanded'].map((a) => el.getAttribute(a)).join('|'),
    el.localName === 'svg' ? [] : [...el.children].map(sig),
  ];
  return [JSON.stringify(sig(want)), JSON.stringify(sig(document.querySelector(sel)))];
}"""


def parity(pg, example, expr):
    """Compare a gallery example's DOM signature with the matching ui.js or icons.js builder."""
    want, got = pg.evaluate(PARITY, [f'[data-gal-example="{example}"] > *', expr])
    assert want == got, f"{example}: React markup differs from ui.js\n want {want}\n got  {got}"


def settings_node(pg, key):
    """Show one Settings node: the section list on a narrow screen, the tree beside the sections on a wide one."""
    pg.wait_for_selector(".settings-layout", timeout=20000)
    sel = pg.locator("#s-settings-node")
    if sel.count():
        sel.select_option(key)
    else:
        pg.locator(f'li[role=treeitem][data-key="{key}"] > .tree-row').click()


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

    pg.goto(BASE + "/r")
    pg.wait_for_selector("#app .side nav a[data-nav='today']", timeout=20000)
    assert pg.url.startswith(BASE + "/r/")
    assert pg.evaluate("document.documentElement.dataset.app") == "r"
    loaded = pg.evaluate("performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname)")
    old_ui = [
        path for path in loaded if path in ("/js/ui.js", "/js/util.js", "/js/app.js") or path.startswith("/js/views/")
    ]
    assert not old_ui, f"/r loaded the current app's screens: {old_ui}"
    assert "/js/store.js" in loaded and "/js/boot.js" in loaded
    expect(pg.locator(".side nav a[data-nav='today'] .nav-label")).to_have_text(W("app.nav.today"))
    expect(pg.locator("[data-r-back]")).to_have_attribute("href", "/")

    # One store: a save through the shared module shows in the Inbox count.
    n0 = pg.evaluate("import('/js/store.js').then((s) => s.byKind('inbox').length)")
    pg.evaluate(
        "import('/js/store.js').then((s) => s.save('inbox', 'inbox:r-probe', "
        "{ text: 'probe', at: new Date().toISOString(), source: 'capture' }))"
    )
    expect(pg.locator(".side nav a[data-nav='inbox'] [data-inbox-count]")).to_have_text(str(n0 + 1))
    pg.evaluate("import('/js/store.js').then((s) => s.remove('inbox:r-probe'))")

    # One look: a change here shows in the current app; daisy and wa fall back to xo here only.
    pg.evaluate("XOLook.change((s, l) => { l.mode = 'dark'; l.kit = 'wa'; })")
    assert pg.evaluate("[document.documentElement.dataset.scheme, document.documentElement.dataset.kit]") == [
        "dark",
        "xo",
    ]
    pg.goto(BASE + "/#/today")
    pg.wait_for_selector(".dayline")
    assert pg.evaluate("[document.documentElement.dataset.scheme, document.documentElement.dataset.kit]") == [
        "dark",
        "wa",
    ]
    pg.evaluate("XOLook.change((s, l) => { l.mode = 'auto'; l.kit = 'xo'; })")

    # An unknown screen opens the start screen and rewrites the address.
    pg.goto(BASE + "/r/#/nowhere")
    pg.wait_for_function("() => location.hash === '#/today'")

    # Phone: the bottom bar.
    pg.set_viewport_size({"width": 390, "height": 844})
    expect(pg.locator("nav.tabs")).to_be_visible()
    expect(pg.locator("aside.side")).to_be_hidden()
    pg.set_viewport_size({"width": 1280, "height": 900})

    # The current app links here.
    pg.goto(BASE + "/#/settings")
    settings_node(pg, "data")
    expect(pg.locator("[data-r-open]")).to_have_attribute("href", "/r/")

    # No session: one panel that sends the reader to sign in.
    anon = b.new_context(viewport={"width": 1280, "height": 900})
    ap = anon.new_page()
    ap.goto(BASE + "/r/")
    expect(ap.locator("#a-name")).to_be_visible()
    expect(ap.get_by_role("button", name=W("common.sign_in"))).to_be_visible()
    anon.close()

    # R1a: gallery and first controls (buttons, chips, tags).
    pg.evaluate("XOLook.change((s, l) => { l.kit = 'xo'; })")
    pg.goto(BASE + "/r/#/gallery")
    pg.wait_for_selector('[data-gal="buttons"]', timeout=20000)
    parity(
        pg, "button-primary", f"ui.button({json.dumps(W('appearance.preview.samples.save'))}, {{ variant: 'primary' }})"
    )
    parity(
        pg, "button-ghost", f"ui.button({json.dumps(W('appearance.preview.samples.cancel'))}, {{ variant: 'ghost' }})"
    )
    parity(
        pg, "button-danger", f"ui.button({json.dumps(W('appearance.preview.samples.delete'))}, {{ variant: 'danger' }})"
    )
    parity(
        pg,
        "icon-button",
        f"icons.iconButton('tabler/settings', {json.dumps(W('appearance.preview.samples.icon_button'))})",
    )
    parity(
        pg, "plain-link", f"ui.plainLink({json.dumps(W('appearance.preview.samples.save'))}, {{ href: '#/gallery' }})"
    )
    day_js = json.dumps(W("appearance.preview.samples.day"))
    parity(pg, "chip", f"ui.chip({day_js}, {{ kind: 'filter', icon: 'tabler/star', count: 3 }})")
    parity(pg, "tag", f"ui.tag({json.dumps(W('appearance.preview.samples.tag_due'))}, 'warning')")
    parity(pg, "badge", "ui.badge('3', 'accent')")
    parity(pg, "keycaps", "ui.keyCaps('Ctrl+K')")
    parity(
        pg,
        "play-ring",
        f"ui.playRing({{ label: {json.dumps(W('appearance.preview.samples.play'))}, progress: 0.4 }})",
    )
    pg.locator('[data-gal-example="button-primary"] button').click()
    expect(pg.locator("[data-gal-clicks]")).to_have_text("1")
    chip_el = pg.locator('[data-gal-example="chip"] button')
    expect(chip_el).to_have_attribute("aria-pressed", "false")
    chip_el.click()
    expect(chip_el).to_have_attribute("aria-pressed", "true")
    rem = pg.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)")
    assert chip_el.bounding_box()["height"] >= 2.5 * rem - 0.5
    assert pg.locator('[data-gal-example="icon-button"] button').bounding_box()["height"] >= 2.5 * rem - 0.5

    # R1b: fields, inputs, select, switch, tick box, segmented, option cards, search box.
    pg.wait_for_selector('[data-gal="fields"]', timeout=20000)
    parity(
        pg, "input", f"ui.input({{ id: 'gal-in', placeholder: {json.dumps(W('appearance.preview.samples.name'))} }})"
    )
    parity(
        pg,
        "textarea",
        f"ui.textarea({{ id: 'gal-ta', rows: 2, placeholder: {json.dumps(W('appearance.preview.samples.notes'))} }})",
    )
    sel_opts = json.dumps(
        [
            ["morning", W("appearance.preview.samples.morning")],
            ["afternoon", W("appearance.preview.samples.afternoon")],
            ["evening", W("appearance.preview.samples.evening")],
        ]
    )
    parity(pg, "select", f"ui.select({sel_opts}, {{ value: 'morning' }})")
    parity(pg, "checkbox", f"ui.checkbox({{ 'aria-label': {json.dumps(W('appearance.preview.samples.check'))} }})")
    parity(
        pg,
        "field",
        f"ui.field({json.dumps(W('appearance.preview.samples.name'))}, ui.input({{ id: 'gal-field-in' }}))",
    )
    parity(pg, "toggle", f"ui.toggle({json.dumps(W('appearance.preview.samples.toggle'))}, {{ checked: false }})")
    parity(
        pg,
        "tickbox",
        f"ui.tickBox({{ label: {json.dumps(W('appearance.preview.samples.tick'))}, checked: true }})",
    )
    seg_opts = json.dumps(
        [
            ["day", W("appearance.preview.samples.day")],
            ["week", W("appearance.preview.samples.week")],
            ["month", W("appearance.preview.samples.month")],
        ]
    )
    seg_lbl = json.dumps(W("appearance.preview.samples.seg_label"))
    parity(pg, "segmented", f"ui.segmented({seg_lbl}, {seg_opts}, {{ value: 'day' }})")
    card_opts = json.dumps(
        [
            {"value": "day", "title": W("appearance.preview.samples.day")},
            {"value": "week", "title": W("appearance.preview.samples.week")},
        ]
    )
    parity(pg, "option-cards", f"ui.optionCards({seg_lbl}, {card_opts}, {{ value: 'day' }})")
    s_lbl = json.dumps(W("appearance.preview.samples.search"))
    parity(pg, "search-box", f"ui.searchBox({{ label: {s_lbl}, placeholder: {s_lbl}, value: 'abc' }})")

    seg_first = pg.locator('[data-gal-example="segmented"] button[data-value="day"]')
    seg_first.click()
    pg.keyboard.press("ArrowRight")
    expect(pg.locator('[data-gal-example="segmented"] button[data-value="week"]')).to_have_attribute(
        "aria-checked", "true"
    )
    tog_in = pg.locator('[data-gal-example="toggle"] input')
    expect(tog_in).to_have_attribute("aria-checked", "false")
    tog_in.click()
    expect(tog_in).to_have_attribute("aria-checked", "true")
    pg.locator('[data-gal-example="search-box"] .xo-search-x').click()
    expect(pg.locator('[data-gal-example="search-box"] input')).to_have_value("")

    # R1c: dials and colour fields.
    pg.wait_for_selector('[data-gal="dials"]', timeout=20000)
    sc_lbl = json.dumps(W("appearance.preview.samples.scale"))
    st_lbl = json.dumps(W("appearance.preview.samples.stepper"))
    nm_lbl = json.dumps(W("appearance.preview.samples.name"))
    parity(
        pg,
        "range-dial",
        f"ui.rangeDial({{ id: 'gal-range', label: {sc_lbl}, min: 50, max: 150, "
        "step: 5, value: 100, def: 100, unit: '%' }).node",
    )
    parity(
        pg,
        "num-step",
        f"ui.numStep({{ label: {st_lbl}, value: 400, min: 100, max: 900, step: 100, inherited: true }})",
    )
    parity(pg, "step-scale", f"ui.stepScale({{ label: {sc_lbl}, steps: 4, value: 2 }})")
    parity(pg, "colour-field", f"ui.colourField({{ value: '#336699', label: {nm_lbl} }})")

    rd = pg.locator('[data-gal-example="range-dial"]')
    rd.locator('[data-fk="gal-range-plus"]').click()
    expect(rd.locator(".xo-range-num input")).to_have_value("105")
    rd.locator(".xo-range-num input").fill("120")
    rd.locator(".xo-range-num input").blur()
    expect(rd.locator("input[type='range']")).to_have_value("120")
    rd.locator(".xo-range-num input").fill("")
    rd.locator(".xo-range-num input").blur()
    expect(rd.locator(".xo-range-num input")).to_have_value("120")
    rd.locator('[data-fk="gal-range-reset"]').click()
    expect(rd.locator("input[type='range']")).to_have_value("100")

    ns = pg.locator('[data-gal-example="num-step"]')
    ns.locator("button.xo-num-btn").last.click()
    expect(ns.locator("input.xo-num-in")).to_have_value("500")
    ns.locator("input.xo-num-in").fill("9999")
    ns.locator("input.xo-num-in").blur()
    expect(ns.locator("input.xo-num-in")).to_have_value("900")

    cf = pg.locator('[data-gal-example="colour-field"] input.xo-hex')
    cf.fill("#112233")
    cf.press("Enter")
    expect(pg.locator("[data-gal-hex]")).to_have_text("#112233")

    cot = pg.locator('[data-gal-example="colour-or-theme"]')
    expect(cot.locator("small.colour-mode")).to_be_visible()
    expect(cot.locator("button.dial-btn")).to_be_hidden()
    cot.locator("input.xo-hex").fill("#224466")
    cot.locator("input.xo-hex").press("Enter")
    expect(cot.locator("button.dial-btn")).to_be_visible()
    expect(cot.locator("small.colour-mode")).to_have_count(0)
    cot.locator("button.dial-btn").click()
    expect(cot.locator("small.colour-mode")).to_be_visible()
    expect(cot.locator("button.dial-btn")).to_be_hidden()

    # R1d: rows, cards and lists.
    pg.wait_for_selector('[data-gal="display"]', timeout=20000)
    co_txt = json.dumps(W("appearance.preview.samples.callout"))
    pr_lbl = json.dumps(W("appearance.preview.samples.progress"))
    fg_lbl = json.dumps(W("appearance.preview.samples.figure_label"))
    lt_txt = json.dumps(W("appearance.preview.samples.link_title"))
    ls_txt = json.dumps(W("appearance.preview.samples.link_sub"))
    r1_txt = json.dumps(W("appearance.preview.samples.row_one"))
    due_txt = json.dumps(W("appearance.preview.samples.tag_due"))
    sv_txt = json.dumps(W("appearance.preview.samples.save"))
    parity(pg, "callout", f"ui.callout({co_txt}, {{ kind: 'warning', icon: 'tabler/info-circle' }})")
    parity(pg, "progress", f"ui.progress(0.4, {pr_lbl})")
    parity(pg, "stat", f"ui.stat({fg_lbl}, '12')")
    parity(
        pg,
        "link-row",
        f"ui.linkRow({{ icon: 'tabler/calendar', title: {lt_txt}, sub: {ls_txt}, href: '#/gallery' }})",
    )
    parity(
        pg,
        "lead-card",
        f"ui.leadCard({{ icon: 'tabler/clock-play', label: {day_js}, pill: {due_txt}, title: {lt_txt}, "
        f"meta: [{{ icon: 'tabler/map-pin', text: {ls_txt} }}], "
        f"actions: [ui.button({sv_txt}, {{ variant: 'primary' }})], solid: true, module: 'today' }})",
    )
    parity(pg, "sort-list", f"ui.sortList(['Alpha', 'Beta', 'Gamma'], {{ label: {r1_txt} }})")
    parity(
        pg,
        "pager",
        f"ui.pager({{ items: ['One', 'Two', 'Three', 'Four', 'Five'], perPage: 2, label: {r1_txt}, "
        "render: (x) => { const li = document.createElement('li'); li.textContent = x; return li; } }).node",
    )

    sl = pg.locator('[data-gal-example="sort-list"]')
    sl.locator("li.xo-sort-row").first.locator(".xo-sort-down").click()
    expect(sl.locator("li.xo-sort-row .xo-sort-body").first).to_have_text("Beta")

    pgr = pg.locator('[data-gal-example="pager"]')
    expect(pgr.locator("li").first).to_have_text("One")
    pgr.get_by_role("button", name=W("common.pager.next")).click()
    expect(pgr.locator("li").first).to_have_text("Three")
    pgr.get_by_role("button", name=W("common.pager.prev")).click()
    expect(pgr.locator("li").first).to_have_text("One")

    assert pg.locator('[data-gal-example="link-row"] a.link-row').bounding_box()["height"] >= 2.5 * rem - 0.5

    # R1e: folds, tabs and the tree.
    pg.wait_for_selector('[data-gal="folds"]', timeout=20000)
    t1_txt = json.dumps(W("appearance.preview.samples.tab_one"))
    t2_txt = json.dumps(W("appearance.preview.samples.tab_two"))
    tl_txt = json.dumps(W("appearance.preview.samples.tabs_label"))
    nt_txt = json.dumps(W("appearance.preview.samples.notice"))
    wk_txt = json.dumps(W("appearance.preview.samples.week"))
    parity(
        pg,
        "disclosure",
        f"ui.disclosure({t1_txt}, document.createElement('p'), {{ icon: 'tabler/calendar-due', count: 4 }})",
    )
    parity(
        pg,
        "tab-strip",
        f"tabs.tabStrip({{ label: {tl_txt}, active: 'one', "
        f"items: [{{ key: 'one', label: {t1_txt} }}, {{ key: 'two', label: {t2_txt} }}] }}).el",
    )
    parity(
        pg,
        "tree",
        f"tree.tree({{ label: {tl_txt}, selected: 'a', nodes: [{{ key: 'g1', label: {t1_txt}, open: true, "
        f"children: [{{ key: 'a', label: {day_js} }}, {{ key: 'b', label: {wk_txt} }}] }}] }}).el",
    )
    _ = nt_txt

    fold_btn = pg.locator('[data-gal-example="fold-all"] button.xo-fold')
    expect(fold_btn).to_have_attribute("aria-label", W("common.expand_all"))
    fold_btn.click()
    expect(pg.locator('[data-gal="folds"] details[open]')).to_have_count(2)
    expect(fold_btn).to_have_attribute("aria-label", W("common.collapse_all"))
    fold_btn.click()
    expect(pg.locator('[data-gal="folds"] details[open]')).to_have_count(0)
    expect(fold_btn).to_have_attribute("aria-label", W("common.expand_all"))

    tab_one = pg.locator('[data-gal-example="tab-strip"] button[data-key="one"]')
    tab_one.click()
    pg.keyboard.press("ArrowRight")
    expect(pg.locator('[data-gal-example="tab-strip"] button[data-key="two"]')).to_have_attribute(
        "aria-selected", "true"
    )

    tree_root = pg.locator('[data-gal-example="tree"] li[data-key="g1"]')
    tree_root.focus()
    pg.keyboard.press("ArrowDown")
    assert pg.evaluate("document.activeElement?.dataset?.key") == "a"

    # R1f: menus, dialogs, popovers, toasts and tooltips.
    pg.wait_for_selector('[data-gal="overlays"]', timeout=20000)
    menu_btn = pg.locator('[data-gal-example="menu"] button.xo-icon-btn')
    menu_btn.click()
    expect(pg.locator("ul.xo-menu")).to_be_visible()
    assert pg.evaluate("document.activeElement?.dataset?.menuId") == "one"
    pg.keyboard.press("ArrowDown")
    assert pg.evaluate("document.activeElement?.dataset?.menuId") == "two"
    pg.keyboard.press("Enter")
    expect(pg.locator("ul.xo-menu")).to_have_count(0)
    expect(pg.locator("[data-gal-menu-ran]")).to_have_text("two")
    menu_btn.click()
    expect(pg.locator("ul.xo-menu")).to_be_visible()
    pg.keyboard.press("Escape")
    expect(pg.locator("ul.xo-menu")).to_have_count(0)
    assert pg.evaluate("document.activeElement === document.querySelector('[data-gal-example=\"menu\"] button')")
    menu_btn.click()
    expect(pg.locator("ul.xo-menu")).to_be_visible()
    pg.locator("#view h1").click()
    expect(pg.locator("ul.xo-menu")).to_have_count(0)

    pg.locator('[data-gal-example="dialog"] button').click()
    dlg = pg.locator("dialog.sheet[open]")
    expect(dlg).to_be_visible()
    assert dlg.evaluate("el => el.matches(':modal')")
    dlg.get_by_role("button", name=W("common.cancel")).click()
    expect(dlg).to_have_count(0)

    pg.locator('[data-gal-example="popover"] button').click()
    pop = pg.locator("dialog.xo-pop[open]")
    expect(pop).to_be_visible()
    assert not pop.evaluate("el => el.matches(':modal')")
    pop.get_by_role("button", name=W("common.close")).click()
    expect(pop).to_have_count(0)

    pg.locator('[data-gal-example="toast"] button').click()
    toast_el = pg.locator("#toasts .xo-toast.done").last
    expect(toast_el).to_be_visible()
    toast_el.locator(".xo-toast-close").click()
    expect(pg.locator("#toasts .xo-toast.done")).to_have_count(0)

    # R1g: stack buttons (icon above label).
    pg.wait_for_selector('[data-gal="stack"]', timeout=20000)
    rg = pg.locator('[data-gal="stack"]').get_by_role("radiogroup", name=W("gallery.samples.where"))
    expect(rg.get_by_role("radio")).to_have_count(4)
    rg.get_by_role("radio").nth(1).click()
    pg.keyboard.press("ArrowDown")
    expect(rg.get_by_role("radio").nth(3)).to_have_attribute("aria-checked", "true")
    pg.keyboard.press("ArrowLeft")
    expect(rg.get_by_role("radio").nth(2)).to_have_attribute("aria-checked", "true")
    assert pg.evaluate("document.activeElement?.dataset?.fk") == "g-where:phone"
    st_btn = rg.locator('[data-fk="g-where:phone"]')
    ico_box = st_btn.locator(".xo-stack-ico").bounding_box()
    lbl_box = st_btn.locator(".xo-stack-label").bounding_box()
    assert ico_box["y"] + ico_box["height"] <= lbl_box["y"] + 1
    assert st_btn.bounding_box()["height"] >= 2.5 * rem - 0.5
    bg_on = st_btn.evaluate("e => getComputedStyle(e).backgroundColor")
    bg_off = rg.locator('[data-fk="g-where:home"]').evaluate("e => getComputedStyle(e).backgroundColor")
    assert bg_on != bg_off
    multi_btn = pg.locator('[data-gal-example="stack-multi"] button').nth(1)
    expect(multi_btn).to_have_attribute("aria-pressed", "false")
    multi_btn.click()
    expect(multi_btn).to_have_attribute("aria-pressed", "true")
    pg.evaluate("XOLook.change((s, l) => { l.kit = 'ribbon'; })")
    r_px = st_btn.evaluate("e => parseFloat(getComputedStyle(e).borderTopLeftRadius)")
    r_rem = pg.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)")
    assert abs(r_px - 0.75 * r_rem) < 0.5, (r_px, r_rem)
    pg.evaluate("XOLook.change((s, l) => { l.kit = 'xo'; })")

    # R1h: sx engine.
    pg.goto(BASE + "/r/#/gallery")
    pg.wait_for_selector('[data-gal="sx"]', timeout=20000)
    shape = pg.locator('[data-gal="sx"] .sx[data-sx="line:routine"]:not([data-sx-state]) path.sx-shape').first
    assert shape.get_attribute("d").startswith("M12 0a12")
    assert '.sx[data-sx="line:routine"]' in pg.evaluate("document.getElementById('xo-sx').textContent")
    assert shape.evaluate("(e) => getComputedStyle(e).strokeWidth") == "2px"
    sx_set = "(sx) => XOLook.change((s, l) => { l.sx = sx; }, { quiet: true })"
    pg.evaluate(sx_set, {"line:routine": {"shape": {"kind": "star"}, "stroke": {"weight": 4}, "fx": {"kind": "inner"}}})
    expect(shape).to_have_attribute("d", re.compile(r"^M12 0\.5L15\.5"))  # a quiet change redraws
    assert shape.evaluate("(e) => getComputedStyle(e).strokeWidth") == "4px"
    inner = pg.locator('[data-gal="sx"] .sx[data-sx="line:routine"] g[clip-path] path.sx-inner').first
    assert "blur" in inner.evaluate("(e) => getComputedStyle(e).filter")
    pg.evaluate(sx_set, {"line": {"stroke": {"weight": 3}}})
    assert pg.evaluate("XOLook.sxSpec('line:appt').stroke.weight") == 3
    pg.evaluate(sx_set, {"line:routine": {"shape": {"kind": "circle"}}, "bogus": {"shape": {"kind": "star"}}})
    assert pg.evaluate("Object.keys(XOLook.active().look.sx).length") == 0
    code = (
        "XOLook.decode(XOLook.encode({ ...XOLook.defaultLook(), "
        "sx: { 'tile:task': { fill: { colour: '#AABBCC' } } } })).sx"
    )
    assert pg.evaluate(code) == {"tile:task": {"fill": {"colour": "#aabbcc"}}}
    pg.evaluate(
        "XOLook.change((s, l) => { l.sx = { 'line:routine': { fx: { kind: 'pulse' } } }; "
        "l.motion = 'full'; }, { quiet: true })"
    )
    art = pg.locator('[data-gal="sx"] .sx[data-sx="line:routine"] .sx-art').first
    assert art.evaluate("(e) => getComputedStyle(e).animationName") == "sx-pulse"
    pg.evaluate("XOLook.change((s, l) => { l.motion = 'reduce'; }, { quiet: true })")
    assert art.evaluate("(e) => getComputedStyle(e).animationName") == "none"
    pg.evaluate("XOLook.change((s, l) => { l.sx = {}; l.motion = 'system'; }, { quiet: true })")

    # R1i: mixer and GlyphMixer.
    mx = pg.locator('[data-gal="mixer"] [data-mixer="sx-day"]')
    mx.locator('[data-fk="mx-sx-day-s-line:routine"]').click()
    expect(mx.locator('[data-fk="mx-sx-day-s-line:routine"]')).to_have_attribute("aria-pressed", "true")
    expect(mx.locator(".mx-stage .mx-on")).to_have_count(1)
    expect(mx.locator(".mx-step")).to_have_count(4)
    expect(mx.locator('[data-fk^="mx-sx-day-t-"]')).to_have_count(0)
    assert mx.locator('[data-fk="mx-sx-day-p-shape"]').get_attribute("data-tip") == W("appearance.sx.part_tips.shape")
    assert mx.locator('[data-fk="mx-sx-day-s-line:routine"]').get_attribute("data-tip") == W(
        "appearance.sx.kind_tips.routine"
    )
    mx.locator('[data-fk="mx-sx-day-i1"]').click()
    expect(mx.locator(".mx-step-more")).to_have_text(W("appearance.sx.steps.target.tip"))
    mx.locator('[data-fk="mx-sx-day-i1"]').click()
    expect(mx.locator(".mx-step-more")).to_have_count(0)
    mx.locator('[data-fk="mx-sx-day-p-shape"]').click()
    mx.locator('[data-fk="mx-sx-day-a-kind"]').click()
    expect(mx.locator(".mx-now")).to_have_text(
        W(
            "common.mixer.now",
            target=W(
                "appearance.sx.pick",
                family=W("appearance.sx.groups.line"),
                kind=W("appearance.sx.kinds.routine"),
            ),
            part=W("appearance.sx.parts.shape"),
            attr=W("appearance.sx.attrs.shape.kind"),
        )
    )
    mx.locator('[data-fk="mx-sx-day-p-fill"]').hover()
    expect(pg.locator("#xo-tip.on")).to_contain_text(W("appearance.sx.part_tips.fill"))
    mx.locator('[data-fk="mx-sx-day-p-shape"]').click()
    mx.locator('[data-fk="mx-sx-day-v:star"]').click()
    pg.wait_for_function("(XOLook.active().look.sx['line:routine'] || {}).shape?.kind === 'star'")
    assert (
        mx.locator('.mx-stage .sx[data-sx="line:routine"] path.sx-shape').get_attribute("d").startswith("M12 0.5L15.5")
    )
    expect(mx.locator('[data-fk="mx-sx-day-s-line:routine"]')).to_have_class(re.compile("mx-changed"))
    mx.locator('[data-fk="mx-sx-day-p-stroke"]').click()
    mx.locator('[data-fk="mx-sx-day-a-weight"]').click()
    before = pg.evaluate("JSON.stringify(XOLook.active().look.sx)")
    box = mx.locator('div.xo-range:has([data-fk="mx-sx-day-v"]) .xo-range-num input')
    box.fill("4")
    box.blur()
    pg.wait_for_function("XOLook.active().look.sx['line:routine'].stroke.weight === 4")
    pg.evaluate("XOLook.undo()")  # one undo step
    assert pg.evaluate("JSON.stringify(XOLook.active().look.sx)") == before
    mx.locator('[data-fk="mx-sx-day-p-fill"]').click()
    mx.locator('[data-fk="mx-sx-day-v"] input.xo-hex').fill("#102030")
    mx.locator('[data-fk="mx-sx-day-v"] input.xo-hex').press("Enter")
    pg.wait_for_function("XOLook.active().look.sx['line:routine'].fill.colour === '#102030'")
    mx.locator('[data-fk="mx-sx-day-reset-target"]').click()
    pg.wait_for_function("!XOLook.active().look.sx['line:routine']")
    pg.goto(BASE + "/r/#/more")
    pg.goto(BASE + "/r/#/gallery")  # the selection survives leaving the screen
    expect(mx.locator('[data-fk="mx-sx-day-s-line:routine"]')).to_have_attribute("aria-pressed", "true")
    assert pg.evaluate(
        "[...document.querySelectorAll('[data-mixer] .mx-side button, [data-mixer] .mx-side input')]"
        ".every((e) => e.dataset.fk || e.closest('[data-fk]'))"
    )

    # R1j: gallery layout: cards, counts, search, filter chips and fold.
    pg.set_viewport_size({"width": 1280, "height": 900})
    pg.goto(BASE + "/r/#/gallery")
    pg.wait_for_selector('[data-gal="virtual"]', timeout=20000)
    ids = "buttons fields dials display folds overlays stack sx mixer form editor virtual".split()
    expect(pg.locator(".gal-card")).to_have_count(12)
    counts = pg.evaluate(
        "[...document.querySelectorAll('.gal-card')].map((c) => "
        "[c.querySelector('.gal-card-head .badge').textContent.trim(), c.querySelectorAll('.gal-spec').length])"
    )
    for badge, n in counts:
        assert badge == str(n), counts
    find = pg.get_by_role("searchbox", name=W("gallery.find"))
    find.fill("ColourField")  # wording-ok
    expect(pg.locator('[data-gal="dials"]')).to_be_visible()
    expect(pg.locator('[data-gal="buttons"]')).to_be_hidden()
    expect(pg.locator('[data-gal-spec="colour_field"]')).to_be_visible()
    expect(pg.locator('[data-gal-spec="num_step"]')).to_be_hidden()
    find.fill("")
    expect(pg.locator('[data-gal="buttons"]')).to_be_visible()
    pg.locator('[data-gal-pick="fields"]').click()
    for i in ids:
        if i == "fields":
            expect(pg.locator(f'[data-gal="{i}"]')).to_be_visible()
        else:
            expect(pg.locator(f'[data-gal="{i}"]')).to_be_hidden()
    pg.locator('[data-gal-pick="all"]').click()
    for i in ids:
        expect(pg.locator(f'[data-gal="{i}"]')).to_be_visible()
    fold_all = pg.locator("[data-gal-fold-all]")
    fold_all.click()
    expect(pg.locator(".gal-body:visible")).to_have_count(0)
    expect(fold_all).to_have_text(W("gallery.open_all"))
    fold_all.click()
    expect(pg.locator(".gal-body:visible")).to_have_count(12)
    pg.locator('[data-gal-fold="fields"]').click()
    expect(pg.locator('[data-gal="fields"] .gal-body')).to_be_hidden()
    expect(pg.locator('[data-gal-fold="fields"]')).to_have_attribute("aria-expanded", "false")
    pg.locator('[data-gal-fold="fields"]').click()
    expect(pg.locator('[data-gal="fields"] .gal-body')).to_be_visible()
    expect(pg.locator('[data-gal-fold="fields"]')).to_have_attribute("aria-expanded", "true")

    shots = ".scratch/shots"
    os.makedirs(shots, exist_ok=True)
    no_scroll = "document.documentElement.scrollWidth <= window.innerWidth + 1"

    def gal_shot(name, width):
        pg.set_viewport_size({"width": width, "height": 900})
        pg.wait_for_timeout(300)
        if width == 390:
            wide = pg.evaluate(
                "[...document.querySelectorAll('body *')]"
                ".filter((e) => !e.closest('.gal-nav') && e.getBoundingClientRect().right > innerWidth + 1)"
                ".slice(0, 8).map((e) => e.className)"
            )
            assert pg.evaluate(no_scroll), (name, wide)
        pg.screenshot(path=f"{shots}/{name}.png", full_page=True)

    gal_shot("gallery-xo-1280", 1280)
    gal_shot("gallery-xo-390", 390)
    pg.evaluate("XOLook.change((s, l) => { l.kit = 'ribbon'; })")
    pg.reload()
    pg.wait_for_selector('[data-gal="virtual"]', timeout=20000)
    gal_shot("gallery-ribbon-1280", 1280)
    gal_shot("gallery-ribbon-390", 390)
    pg.evaluate("XOLook.change((s, l) => { l.mode = 'dark'; })")
    gal_shot("gallery-ribbon-dark-1280", 1280)
    pg.evaluate("XOLook.change((s, l) => { l.kit = 'xo'; l.mode = 'auto'; })")
    pg.set_viewport_size({"width": 1280, "height": 900})

    # R2: Appearance screen in XOR (/r/#/appearance).
    pg.set_viewport_size({"width": 1280, "height": 800})
    pg.goto(BASE + "/r/#/appearance")
    pg.wait_for_selector(".look-screen", timeout=20000)
    expect(pg.locator(".look-screen h1")).to_have_text(W("appearance.heading"))
    expect(pg.locator(".look-preview")).to_be_visible()

    # Live mode change + Undo.
    pg.locator('[data-fk="mode:dark"]').click()
    pg.wait_for_function("document.documentElement.dataset.scheme === 'dark'")
    pg.locator('[data-fk="undo"]').click()
    pg.wait_for_function("XOLook.active().look.mode === 'auto'")

    # Switch to Advanced view to inspect all mixers.
    pg.locator('[data-fk="view:advanced"]').click()
    expect(pg.locator(".look-screen")).to_have_attribute("data-view", "advanced")

    # Colourful mode mixer.
    pg.locator("#acc-colourful > summary").click()
    pg.locator('[data-fk="colourful-on"]').click()
    pg.wait_for_function("XOLook.active().look.colourful === true")
    pg.locator('[data-mixer="colourful"] .mx-stage [data-mx-part="border"]').click(position={"x": 6, "y": 6})
    expect(pg.locator('[data-fk="mx-colourful-p-border"]')).to_have_attribute("aria-pressed", "true")

    # Colours mixer (part groups + clickable mock screen).
    pg.locator("#acc-colours > summary").click()
    pg.locator('[data-mixer="colours"] .mx-stage [data-mx-part="leaf"]').click()
    expect(pg.locator('[data-fk="mx-colours-p-leaf"]')).to_have_attribute("aria-pressed", "true")
    pg.locator('[data-mixer="colours"] [data-fk="mx-colours-v"] input.xo-hex').fill("#335577")
    pg.locator('[data-mixer="colours"] [data-fk="mx-colours-v"] input.xo-hex').press("Enter")
    pg.wait_for_function("XOLook.active().look.colours.light.leaf === '#335577'")
    pg.locator('[data-fk="mx-colours-reset-part"]').click()
    pg.wait_for_function("!XOLook.active().look.colours.light.leaf")

    # Effects tab: Day line glyphs, Popovers/dialogs/glass, Messages, Figures.
    pg.locator('ul.xo-tree li[data-key="effects"] > .tree-row').click()
    expect(pg.locator("#acc-sx")).to_be_visible()
    pg.locator("#acc-popovers > summary").click()
    pg.locator('[data-mixer="popglass"] .mx-stage [data-mx-target="glass"]').click()
    expect(pg.locator('[data-fk="mx-popglass-t-glass"]')).to_have_attribute("aria-pressed", "true")
    pg.locator('[data-fk="mx-popglass-v"]').click()
    pg.wait_for_function("XOLook.active().look.glassAlpha > 0")

    pg.locator("#acc-messages > summary").click()
    pg.locator('[data-mixer="messages"] .mx-stage .xo-toast.warn').click()
    expect(pg.locator('[data-fk="mx-messages-t-warn"]')).to_have_attribute("aria-pressed", "true")

    pg.locator("#acc-figures > summary").click()
    pg.locator('[data-fk="mx-figures-p-text"]').click()
    pg.locator('[data-fk="mx-figures-v:center"]').click()
    pg.wait_for_function("XOLook.active().look.fig.align === 'center'")

    # Text tab: a catalogue font shows its variation axes, kept per font slug as in XO, and reaches --fvs-body.
    pg.locator('ul.xo-tree li[data-key="text"] > .tree-row').click()
    pg.locator("#acc-fonts > summary").click()
    body_fp = pg.locator('[data-fk="font-body"]')
    body_fp.locator('[data-fk="font-cat-body:all"]').click()
    body_fp.locator("#font-q-body").fill("fraunces")  # wording-ok
    body_fp.locator('[data-fk="font-body:g:fraunces|Fraunces"]').click()  # wording-ok
    pg.wait_for_function("XOLook.active().look.body === 'g:fraunces|Fraunces'")  # wording-ok
    expect(body_fp.locator('[data-fk="axis-body-opsz"]')).to_be_visible()
    body_fp.locator('[data-fk="axis-body-opsz-plus"]').click()
    pg.wait_for_function("(XOLook.active().look.axes.fraunces || {}).opsz > 9")
    assert pg.evaluate("!XOLook.active().look.axes.body"), "axes are keyed by font slug, not by role"
    fvs = pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--fvs-body')")
    assert '"opsz"' in fvs, fvs
    body_fp.locator('[data-fk="axis-body-opsz-reset"]').click()
    pg.wait_for_function("!XOLook.active().look.axes.fraunces")
    pg.evaluate("XOLook.change((s, l) => { l.body = XOLook.defaultLook().body; })")

    # Screens tab: Kit shows only XO and Ribbon.
    pg.locator('ul.xo-tree li[data-key="screens"] > .tree-row').click()
    expect(pg.locator('[data-fk="kit:xo"]')).to_be_visible()
    expect(pg.locator('[data-fk="kit:ribbon"]')).to_be_visible()
    expect(pg.locator('[data-fk="kit:daisy"]')).to_have_count(0)
    expect(pg.locator('[data-fk="kit:wa"]')).to_have_count(0)
    pg.locator('[data-fk="kit:ribbon"]').click()
    pg.wait_for_function("document.documentElement.dataset.kit === 'ribbon'")
    pg.locator('[data-fk="kit:xo"]').click()
    pg.wait_for_function("document.documentElement.dataset.kit === 'xo'")

    # Global search filters and clears cleanly.
    pg.locator("#look-search").fill(W("appearance.acc.wordmark"))
    expect(pg.locator(".look-results")).to_be_visible()
    pg.locator("#look-search").fill("")
    expect(pg.locator(".look-results")).to_have_count(0)

    # Share tab: look code round-trip and Reset all.
    pg.locator('ul.xo-tree li[data-key="share"] > .tree-row').click()
    code_val = pg.locator('[data-fk="look-code"]').input_value()
    assert len(code_val) > 10 and pg.evaluate("(c) => !!XOLook.decode(c)", code_val)
    pg.locator('[data-fk="reset-all"]').click()
    pg.locator("dialog.sheet[open] button.danger").click()
    pg.wait_for_function("XOLook.active().look.colourful === false && XOLook.active().look.glassAlpha === 0")

    # R3: Today screen in XOR (/r/#/today).
    pg.goto(BASE + "/r/#/today")
    pg.wait_for_selector(".today-screen", timeout=20000)
    expect(pg.locator("[data-upnext]")).to_be_visible()
    assert pg.locator("[data-upnext]").evaluate("e => e.style.getPropertyValue('--up-angle')").endswith("deg")
    expect(pg.locator('[data-fk="today-actions"] .xo-stack').first).to_be_visible()
    assert pg.locator('[data-fk="today-actions"] .xo-stack').first.get_attribute("data-module")

    # Day folds render Sx glyphs and tiles; ticking moves an entry into Earlier today.
    expect(pg.locator("#fold-day-left")).to_be_visible()
    expect(pg.locator('#fold-day-left .sx[data-sx^="line:"]').first).to_be_visible()
    expect(pg.locator('#fold-day-left .sx[data-sx^="tile:"]').first).to_be_visible()

    left_before = pg.locator("#fold-day-left li.day-card").count()
    assert left_before > 0
    first_box = pg.locator('#fold-day-left li.day-card.k-tick input[type="checkbox"]').first
    first_box.click()
    expect(pg.locator("#fold-day-left li.day-card")).to_have_count(left_before - 1)
    expect(pg.locator("#fold-day-done")).to_be_visible()

    # Untick it back so state stays clean.
    pg.locator("#fold-day-done > summary").click()
    pg.locator('#fold-day-done li.day-card.k-tick input[type="checkbox"]').first.click()
    expect(pg.locator("#fold-day-left li.day-card")).to_have_count(left_before)

    # Up next keyboard navigation + Later 15-minute snooze when at least 2 items are ahead.
    if pg.locator('[data-fk="upnext-next"]').count() > 0:
        first_id = pg.locator("[data-upnext]").get_attribute("data-upnext-id")
        pg.locator("[data-upnext]").focus()
        pg.keyboard.press("ArrowRight")
        pg.wait_for_function(
            "(prev) => document.querySelector('[data-upnext]')?.dataset.upnextId !== prev",
            arg=first_id,
        )
        pg.keyboard.press("ArrowLeft")
        pg.wait_for_function(
            "(prev) => document.querySelector('[data-upnext]')?.dataset.upnextId === prev",
            arg=first_id,
        )
        if pg.locator('[data-fk="upnext-later"]').count() > 0:
            pg.locator('[data-fk="upnext-later"]').click()
            pg.wait_for_function(
                "(prev) => document.querySelector('[data-upnext]')?.dataset.upnextId !== prev",
                arg=first_id,
            )

    # R4c: Form with show-if in the gallery.
    pg.goto(BASE + "/r/#/gallery")
    pg.wait_for_selector('[data-gal-example="form-showif"]', timeout=20000)
    fx = pg.locator('[data-gal-example="form-showif"]')
    expect(fx.locator('[data-field="time"]')).to_have_count(0)
    fx.locator('[data-fk="gal-form-kind:timed"]').click()
    expect(fx.locator("#gf-time")).to_be_visible()
    fx.locator('[data-fk="gal-form-kind:plain"]').click()
    expect(fx.locator('[data-field="time"]')).to_have_count(0)

    # R5b: Form tabs, a date, a text box and a custom field in the gallery.
    ft = pg.locator('[data-gal-example="form-tabs"]')
    expect(ft.locator("#gt-panel-two")).to_be_hidden()
    ft.locator('[data-fk="form-save"]').click()
    expect(ft.locator(".form-error")).to_have_text(W("forms.required", name=W("gallery.samples.form_name")))
    expect(ft.locator('[data-tab="one"]')).to_have_attribute("aria-selected", "true")
    ft.locator("#gt-name").fill("Tab test")
    ft.locator('[data-fk="gt-where:home"]').click()
    expect(ft.locator('[data-fk="gt-where:home"]')).to_have_attribute("aria-pressed", "true")
    ft.locator('[data-tab="two"]').click()
    expect(ft.locator("#gt-date")).to_be_visible()
    ft.locator("#gt-date").fill("2026-12-25")
    ft.locator("#gt-notes").fill("Line")
    ft.locator('[data-fk="form-save"]').click()
    expect(ft.locator('[data-fk="gal-tabs-out"]')).to_contain_text("2026-12-25")

    # R4d: Routine screen and its form.
    pg.evaluate(
        "import('/js/store.js').then((s) => s.save('routine', 'r4-cue', "
        "{ label: 'R4 cue', rule: 'cue', time: '23:58', type: 'other', active: true }))"
    )
    pg.goto(BASE + "/r/#/routine")
    pg.wait_for_selector(".routine-screen", timeout=20000)
    expect(pg.locator('[data-fk="routine-types"]')).to_be_visible()
    expect(pg.locator('[data-routine-id="r4-cue"]')).to_be_visible()
    pg.locator('[data-routine-id="r4-cue"] a').click()
    rf = pg.locator('form[data-fk="routine-form"]')
    expect(rf).to_be_visible()
    expect(pg.locator('[data-fk="routine-form-rule:cue"]')).to_have_attribute("aria-checked", "true")
    expect(pg.locator('[data-field="nudge"]')).to_have_count(0)
    pg.locator('[data-fk="routine-form-rule:do"]').click()
    expect(pg.locator('[data-field="nudge"]')).to_be_visible()
    rf.locator('[data-fk="form-cancel"]').click()
    expect(rf).to_have_count(0)
    pg.locator('[data-fk="routine-add"]').click()
    pg.locator("#rf-label").fill("R4 limit")
    pg.locator('[data-fk="routine-form-rule:limit"]').click()
    pg.locator("#rf-max").fill("2")
    rf.locator('[data-fk="form-save"]').click()
    expect(rf).to_have_count(0)
    ok = pg.evaluate(
        """async () => {
          const s = await import('/js/store.js');
          const r = s.byKind('routine').find((i) => i.data.label === 'R4 limit');
          return !!r && r.data.rule === 'limit' && r.data.max === 2 && !('nudge' in r.data);
        }"""
    )
    assert ok

    # R4e: Today shows a Cue, a Cut-off and a Limit counter.
    pg.evaluate(
        """async () => {
          const s = await import('/js/store.js');
          await s.save('routine', 'r4-cutoff',
            { label: 'R4 cutoff', rule: 'cutoff', time: '23:59', soon: 15, type: 'other', active: true });
          await s.save('routine', 'r4-lim',
            { label: 'R4 lim', rule: 'limit', max: 2, time: '', type: 'other', active: true });
        }"""
    )
    pg.goto(BASE + "/r/#/today")
    pg.wait_for_selector(".today-screen", timeout=20000)
    cue = pg.locator('li.day-card[data-entry="r4-cue"]')
    expect(cue).to_be_visible()
    expect(cue.locator('.sx[data-sx="line:cue"]')).to_be_visible()
    assert cue.locator('input[type="checkbox"]').count() == 0
    expect(pg.locator('li.day-card[data-entry="r4-cutoff"]')).to_have_attribute("data-state", "open")
    lim = pg.locator('[data-limit="r4-lim"]')
    txt = lim.locator('[data-fk="limit-text"]')
    expect(txt).to_have_text(W("today.rules.count", n=0, max=2))
    lim.locator('[data-fk="limit-plus"]').click()
    expect(txt).to_have_text(W("today.rules.count", n=1, max=2))
    lim.locator('[data-fk="limit-plus"]').click()
    expect(txt).to_have_text(W("today.rules.at_limit"))
    lim.locator('[data-fk="limit-plus"]').click()
    expect(txt).to_have_text(W("today.rules.over", n=1))
    lim.locator('[data-fk="limit-minus"]').click()
    expect(txt).to_have_text(W("today.rules.at_limit"))
    assert pg.evaluate("import('/js/store.js').then((s) => s.countOf('r4-lim'))") == 2
    sw = "async (on) => (await import('/js/modules.js')).setSwitch('routine.limits', on)"
    pg.evaluate(sw, False)
    expect(pg.locator('[data-limit="r4-lim"]')).to_have_count(0)
    expect(pg.locator('[data-entry="r4-cutoff"]')).to_have_count(0)
    pg.evaluate(sw, True)
    expect(pg.locator('[data-limit="r4-lim"]')).to_have_count(1)
    pg.evaluate(
        """async () => {
          const s = await import('/js/store.js');
          const ids = s.byKind('routine')
            .filter((i) => i.id.startsWith('r4-') || String(i.data.label).startsWith('R4 '))
            .map((i) => i.id);
          const ticks = s.byKind('tick')
            .filter((i) => ids.some((id) => i.id.startsWith('tick:' + id + ':')))
            .map((i) => i.id);
          await s.removeMany([...ids, ...ticks]);
        }"""
    )

    b.close()

assert not errors, errors
assert not offsite, offsite
print("R OK")
