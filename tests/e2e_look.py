"""Appearance smoke test. Run straight after tests/e2e.py, against the same database.

python tests/e2e_look.py [base_url] [screenshot_dir]
"""

import json
import os
import re
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8010"
W = wording(BASE)
SHOTS = Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/xo-shots")
SHOTS.mkdir(parents=True, exist_ok=True)
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get("XO_CHROME", "/usr/bin/google-chrome") or None, args=["--no-sandbox"]
    )
    ctx = b.new_context(
        viewport={"width": 412, "height": 880}, device_scale_factor=2, timezone_id="Australia/Perth", locale="en-AU"
    )
    # This test uses Settings and check-ins as full screens, so the right pane is off (see e2e_pane.py).
    ctx.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    pg = ctx.new_page()
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" and "401" not in m.text else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE)
    pg.fill("#a-name", "tester")
    pg.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    pg.get_by_role("button", name=W("common.sign_in")).click()
    pg.wait_for_selector(".dayline", timeout=20000)

    # a fresh look uses Google Sans Flex for the body and Inter Tight for headings, both from the app's own origin
    body_fam = pg.evaluate("getComputedStyle(document.body).fontFamily").replace("'", "").replace('"', "")
    assert body_fam.startswith("Google Sans Flex"), body_fam
    head_fam = pg.evaluate("getComputedStyle(document.querySelector('h1')).fontFamily")
    head_fam = head_fam.replace("'", "").replace('"', "")
    assert head_fam.startswith("Inter Tight"), head_fam

    # quick panel
    def tab(key):
        disc = pg.locator("#acc-sections")
        if disc.count() and disc.get_attribute("open") is None:
            disc.locator("summary").click()
        pg.locator(f'[data-fk="tab-{key}"]').click()

    def acc(key):
        """Open an accordion (xo kit) if it is closed."""
        box = pg.locator(f"#acc-{key}")
        expect(box).to_be_visible()
        if box.get_attribute("open") is None:
            box.locator("summary").first.click()

    def fresh():
        pg.goto(BASE + "/#/appearance")
        pg.wait_for_selector('.look-screen[data-fonts="ready"]')

    def step_to(sel, value):
        """Type a value into a slider row's number box (the box is shown in the units the row displays)."""
        box = pg.locator(f"div.xo-range:has({sel}) .xo-range-num input")
        box.fill(str(value))
        box.blur()

    pg.locator(".top .look-btn").click()
    d = pg.locator("dialog[open]")
    d.get_by_role("button", name="Deep Space").click()
    expect(d.locator(".swatch.on")).to_have_text("Deep Space")
    d.locator('[data-fk="mode:dark"]').click()
    assert pg.evaluate("document.documentElement.dataset.scheme") == "dark"
    pg.screenshot(path=SHOTS / "look-panel.png")
    d.get_by_role("link", name=W("appearance.quick.all_options")).click()
    expect(pg.locator("h1")).to_have_text(W("appearance.heading"))
    # opens on the Colour group in Standard; Text sizes is an Advanced accordion
    assert pg.evaluate("XOLook.prefs.view") == "standard"
    assert pg.evaluate("XOLook.prefs.lookTab") == "theme"
    # Zoom keys: . zooms in, , zooms out, m resets (global shortcuts, outside any text box).
    pg.evaluate("document.activeElement.blur()")
    z0 = pg.evaluate("XOLook.active().look.zoom")
    pg.keyboard.press(".")
    assert pg.evaluate("XOLook.active().look.zoom") == z0 + 10
    pg.keyboard.press(",")
    pg.keyboard.press(",")
    assert pg.evaluate("XOLook.active().look.zoom") == z0 - 10
    pg.keyboard.press("m")
    assert pg.evaluate("XOLook.active().look.zoom") == 100
    expect(pg.locator('[data-key="theme"]')).to_have_attribute("aria-selected", "true")
    tab("text")
    assert pg.evaluate("XOLook.prefs.lookTab") == "text"
    expect(pg.locator("#acc-type")).to_have_count(0)
    pg.locator('[data-fk="view:advanced"]').click()
    expect(pg.locator("#acc-type")).to_be_visible()
    pg.wait_for_selector('.look-screen[data-fonts="ready"]')
    # full screen: choices, fonts, dials
    tab("layout")
    acc("today_layout")
    pg.locator('[data-fk="hero:banner"]').click()
    pg.locator('[data-fk="dayline:cards"]').click()
    acc("lines_texture")
    pg.locator('[data-fk="texture:grid"]').click()
    tab("text")
    acc("fonts")
    pg.locator("#f-head").fill("Fraunces")
    pg.locator("#f-head").press("Enter")
    pg.locator("#f-num").fill("JetBrains")
    pg.locator("#f-num").press("Enter")
    tab("screens")
    pg.locator('[data-fk="clock:24"]').click()
    pg.fill("#p-call", "Captain")
    pg.locator("#p-call").blur()
    tab("layout")
    acc("spacing_size")
    step_to("#d-size", 14)
    st = pg.evaluate("JSON.parse(localStorage.getItem('xo-look'))")
    assert (
        st["base"]["hero"] == "banner"
        and st["base"]["dayline"] == "cards"
        and st["base"]["head"] == "fraunces"
        and st["base"]["num"] == "mono"
        and st["base"]["texture"] == "grid"
        and st["prefs"]["clock24"]
        and st["prefs"]["callMe"] == "Captain"
        and st["base"]["base"] == 14
    ), st
    # stepped scale: an arrow key moves one step, a preset chip sets a value, reset goes back to auto (base 14 here)
    pg.locator("#d-size").focus()
    pg.keyboard.press("ArrowLeft")
    assert pg.evaluate("JSON.parse(localStorage.getItem('xo-look'))")["base"]["base"] < 14
    pg.locator('[data-fk="d-size-preset-3"]').click()
    assert pg.evaluate("JSON.parse(localStorage.getItem('xo-look'))")["base"]["base"] == 20
    pg.locator('[data-fk="d-size-reset"]').click()
    assert pg.evaluate("JSON.parse(localStorage.getItem('xo-look'))")["base"]["base"] is None
    step_to("#d-size", 14)
    # my theme + look code round trip
    tab("theme")
    acc("fine_tune")
    pg.locator("#c-ah").focus()
    pg.keyboard.press("End")
    acc("my_themes")
    pg.fill('[data-fk="mytheme-name"]', "Tuesday Brain")
    pg.get_by_role("button", name=W("appearance.my_themes.save")).click()
    expect(pg.locator(".swatches .swatch.on")).to_have_text("Tuesday Brain")
    tab("share")
    code = pg.locator("textarea[readonly]").input_value()
    assert code.startswith("XO2-")
    pg.locator('[data-fk="undo"]').click()
    pg.locator('[data-fk="undo"]').click()
    tab("share")  # Undo restores the group that was showing then
    pg.fill('[data-fk="paste"]', code)
    pg.get_by_role("button", name=W("appearance.presets.apply")).click()
    assert pg.evaluate("JSON.parse(localStorage.getItem('xo-look')).base.c.ah") == 360
    pg.fill('[data-fk="paste"]', "XO1-nope")
    pg.get_by_role("button", name=W("appearance.presets.apply")).click()
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W("appearance.presets.bad_code"))
    # tabs: put Bills in position 2 (swaps with wherever it was)
    tab("screens")
    acc("bottom_tabs")
    pg.select_option("#tab-1", "bills")
    assert pg.locator(".tabs a").nth(1).inner_text() == W("app.nav.bills")
    # hide a Today block and move one
    acc("blocks")
    pg.locator('[data-fk="blk:coming"]').uncheck()
    pg.locator(".xo-sort-row", has_text=W("appearance.blocks.day")).locator(".xo-sort-up").click()
    pg.screenshot(path=SHOTS / "look-appearance.png", full_page=True)
    pg.goto(BASE + "/#/today")
    pg.wait_for_selector(".dayline", state="attached")
    assert pg.locator(".greet").inner_text().endswith("Captain.")
    assert pg.get_by_role("heading", name=W("today.coming.heading")).count() == 0
    # Shift+C turns Colourful mode on or off
    pg.evaluate("document.activeElement.blur()")
    c0 = pg.evaluate("document.documentElement.dataset.colourful")
    c1, c2 = ("off", "on") if c0 == "on" else ("on", "off")
    pg.keyboard.press("Shift+C")
    expect(pg.locator("html")).to_have_attribute("data-colourful", c1)
    pg.keyboard.press("Shift+C")
    expect(pg.locator("html")).to_have_attribute("data-colourful", c2)
    assert (
        ":" in pg.locator(".dayline .t").first.inner_text() and "m" not in pg.locator(".dayline .t").first.inner_text()
    )
    pg.screenshot(path=SHOTS / "look-today-space.png", full_page=False)
    # reload: applied before paint from this device's storage
    pg.reload()
    pg.wait_for_selector(".dayline", state="attached")
    assert pg.evaluate("document.documentElement.dataset.hero") == "banner"
    # a dial or list change keeps the scroll position and the focused control
    fresh()
    tab("screens")
    acc("wordmark")
    acc("side_bar")
    pg.locator("#d-marksize").scroll_into_view_if_needed()
    pg.locator('[data-fk="d-marksize-n"]').scroll_into_view_if_needed()
    pg.evaluate("window.scrollBy(0, 40)")
    keep_js = (
        "({ y: window.scrollY, "
        "inner: [...document.querySelectorAll('[data-keep-scroll]')].map((e) => [e.dataset.keepScroll, e.scrollTop]), "
        "fk: document.activeElement?.dataset?.fk || null })"
    )

    def kept(before, what, fk=None):
        pg.wait_for_timeout(300)
        after = pg.evaluate(keep_js)
        assert abs(after["y"] - before["y"]) <= 4, (what, before, after)
        for (k0, v0), (k1, v1) in zip(before["inner"], after["inner"]):
            assert k0 == k1 and abs(v0 - v1) <= 4, (what, before, after)
        if fk:
            assert after["fk"] == fk, (what, after["fk"], fk)

    before = pg.evaluate(keep_js)
    pg.locator('[data-fk="d-marksize-n"]').fill("200")
    pg.locator('[data-fk="d-marksize-n"]').press("Enter")
    kept(before, "number box")
    pg.locator("#d-marksize").focus()
    before = pg.evaluate(keep_js)
    pg.keyboard.press("ArrowRight")
    kept(before, "range arrow", "d-marksize")
    # a value dial updates in place: the panel node stays the same, the control is marked changed, no rebuild
    pg.locator('[data-fk="view:advanced"]').click()
    pg.locator("#d-markpad").scroll_into_view_if_needed()
    panel_js = "document.querySelector('[data-keep-scroll=\"look-panel\"]')"
    pad_js = "document.querySelector('#d-markpad').closest('.dial')"
    pg.evaluate(f"window.__lookPanel = {panel_js}; window.__padDial = {pad_js}")
    pg.locator("#d-markpad").focus()
    pg.keyboard.press("ArrowRight")
    pg.wait_for_function("document.querySelector('#d-markpad').closest('.dial').hasAttribute('data-changed')")
    assert pg.evaluate(f"window.__lookPanel === {panel_js} && window.__padDial === {pad_js}"), "in-place dial rebuilt"
    assert pg.evaluate("document.activeElement.id") == "d-markpad", "in-place dial lost focus"
    print("in-place dial ok")
    # a structural change (the view switch) still rebuilds: the panel node is new
    pg.locator('[data-fk="view:standard"]').click()
    assert pg.evaluate(f"window.__lookPanel !== {panel_js}"), "structural change should rebuild"
    pg.locator('[data-fk="view:advanced"]').click()
    pg.locator('[data-fk^="nav-sort-down-"]').first.scroll_into_view_if_needed()
    before = pg.evaluate(keep_js)
    pg.locator('[data-fk^="nav-sort-down-"]').first.click()
    kept(before, "side bar arrow")
    # drag the last side bar row to the top in one move
    grips = pg.locator('[data-fk^="nav-sort-grip-"]')
    last_key = grips.last.get_attribute("data-fk").removeprefix("nav-sort-grip-")
    grips.last.scroll_into_view_if_needed()
    gb = grips.last.bounding_box()
    pg.mouse.move(gb["x"] + gb["width"] / 2, gb["y"] + gb["height"] / 2)
    pg.mouse.down()
    pg.mouse.move(gb["x"] + gb["width"] / 2, 5, steps=10)
    for _ in range(80):
        if grips.first.bounding_box()["y"] > 10:
            break
        pg.mouse.move(gb["x"] + gb["width"] / 2, 4)
        pg.mouse.move(gb["x"] + gb["width"] / 2, 5)
    pg.mouse.move(gb["x"] + gb["width"] / 2, 5)
    pg.mouse.up()
    pg.wait_for_timeout(300)
    assert pg.locator('[data-fk^="nav-sort-grip-"]').first.get_attribute("data-fk") == f"nav-sort-grip-{last_key}"
    assert pg.evaluate("XOLook.prefs.nav.order[0]") == last_key
    # scheduled look covering now
    fresh()
    tab("theme")
    acc("scheduled")
    pg.fill("#sch-name", "Night")
    pg.fill("#sch-from", "00:00")
    pg.fill("#sch-to", "23:59")
    expect(pg.locator("#sch-name")).to_have_value("Night")
    pg.get_by_role("button", name=W("appearance.scheduled.add")).click()
    expect(pg.locator(".banner")).to_contain_text("Night")
    pg.locator('[data-fk="theme:wasabi"]').click()
    pg.locator('[data-fk="mode:light"]').click()
    st = pg.evaluate("JSON.parse(localStorage.getItem('xo-look'))")
    assert st["scheduled"][0]["look"]["theme"] == "wasabi" and st["base"]["theme"] != "wasabi"
    pg.goto(BASE + "/#/today")
    pg.wait_for_selector(".dayline", state="attached")
    pg.screenshot(path=SHOTS / "look-today-wasabi.png")
    # surprise and reset (through the confirm dialog)
    fresh()
    tab("share")
    pg.locator('[data-fk="surprise"]').click()
    pg.locator('[data-fk="reset-all"]').click()
    expect(pg.locator("dialog[open]")).to_contain_text(W("appearance.reset_all_confirm"))
    pg.locator('[data-fk="reset-confirm"]').click()
    expect(pg.locator("dialog[open]")).to_have_count(0)
    st = pg.evaluate("JSON.parse(localStorage.getItem('xo-look'))")
    assert (
        st["base"]["theme"] == "ink"
        and st["scheduled"] == []
        and st["prefs"]["title"] == "XO"
        and st["prefs"]["lookTab"] == "theme"
    ), st
    # engine: text-size roles, colour overrides, catalogue fonts, look code, reload
    css = "getComputedStyle(document.documentElement).getPropertyValue"
    pg.evaluate("document.body.insertAdjacentHTML('beforeend', '<section><h2 id=\"h2-probe\">x</h2></section>')")
    before = pg.evaluate("parseFloat(getComputedStyle(document.getElementById('h2-probe')).fontSize)")
    pg.evaluate("XOLook.change((s, lk) => { lk.fs.section = { size: 1.5 }; lk.mode = 'light'; })")
    assert pg.evaluate(css + "('--fs-section')") == "1.5rem"
    assert pg.evaluate("parseFloat(getComputedStyle(document.getElementById('h2-probe')).fontSize)") > before
    pg.evaluate("XOLook.change((s, lk) => { lk.colours.light.leaf = '#ff0000'; })")
    assert pg.evaluate(css + "('--leaf')").strip() == "#ff0000"
    pg.evaluate("XOLook.change((s, lk) => { lk.mode = 'dark'; })")
    assert pg.evaluate(css + "('--leaf')").strip() != "#ff0000"
    pg.evaluate("XOLook.change((s, lk) => { lk.mode = 'light'; lk.body = 'g:lora|Lora'; })")
    assert pg.locator('link[data-xo-font="lora"]').count() == 1
    assert "Lora" in pg.evaluate(css + "('--font-body')")
    pg.evaluate("XOLook.change((s, lk) => { lk.zoom = 110; lk.glassAlpha = 30; lk.figure = 'tint'; })")
    assert pg.evaluate("document.documentElement.dataset.figure") == "tint"
    assert pg.evaluate(css + "('--glass-alpha')").strip() == "0.3"
    pg.evaluate("XOLook.change((s, lk) => { lk.zoom = 100; lk.glassAlpha = 0; lk.figure = 'plain'; })")
    # popover look: a half-clear red background has alpha below 0.5
    pg.evaluate("XOLook.change((s, lk) => { lk.pop = { bg: '#ff000080', ink: '', op: 50 }; })")
    popbg = pg.evaluate(
        "(() => { const d = document.createElement('dialog'); d.className = 'xo-pop'; "
        "d.setAttribute('open', ''); document.body.append(d); const c = "
        "getComputedStyle(d).backgroundColor; d.remove(); return c; })()"
    )
    m = re.search(r"/\s*([0-9.]+)\)", popbg)
    assert m and float(m.group(1)) < 0.5, popbg
    pg.evaluate("XOLook.change((s, lk) => { lk.pop = { bg: '', ink: '', op: 100 }; })")
    # figure options: square corners and right-aligned text reach a Bills figure
    pg.evaluate("XOLook.change((s, lk) => { lk.fig.radius = 0; lk.fig.align = 'end'; lk.figure = 'tint'; })")
    pg.set_viewport_size({"width": 1280, "height": 800})  # the phone Bills screen has a lead card, not a plain figure
    pg.goto(BASE + "/#/bills")
    pg.wait_for_selector(".figure")
    figs = pg.evaluate(
        "(() => { const c = getComputedStyle(document.querySelector('.figure')); return [c.borderRadius, "
        "c.textAlign]; })()"
    )
    assert figs[0] == "0px" and figs[1] == "end", figs
    pg.evaluate(
        "XOLook.change((s, lk) => { lk.fig = { radius: null, pad: 100, bg: '', ink: '', border: 0, align: "
        "'start', label: 'below', size: 100 }; lk.figure = 'plain'; })"
    )
    # wordmark: a shape drawn with SVG.js, with fill, stroke, blur and corner radius
    pg.set_viewport_size({"width": 1280, "height": 800})
    fresh()
    tab("screens")
    acc("wordmark")
    pg.locator('[data-fk="mark-start:hexagon"]').click()
    pg.wait_for_function("document.documentElement.dataset.markShape === 'drawn'")
    assert "polygon" in pg.evaluate("document.documentElement.style.getPropertyValue('--mark-svg')")
    pg.locator('[data-fk="d-markstrokew-n"]').fill("6")
    pg.locator('[data-fk="d-markstrokew-n"]').press("Enter")
    pg.wait_for_selector(".side .brand-mark")
    pg.wait_for_selector(".mark-stage svg")
    # point editing: drag the first handle of the hexagon 20 px right, then Done
    first_x = pg.evaluate("XOLook.active().look.mark.draw.pts[0][0]")
    pg.get_by_role("button", name=W("appearance.mark.edit_points")).click()
    pg.wait_for_selector(".mark-stage .svg_select_handle_point")
    hb = pg.locator(".mark-stage .svg_select_handle_point").first.bounding_box()
    hx, hy = hb["x"] + hb["width"] / 2, hb["y"] + hb["height"] / 2
    pg.mouse.move(hx, hy)
    pg.mouse.down()
    pg.mouse.move(hx + 10, hy, steps=4)
    pg.mouse.move(hx + 20, hy, steps=4)
    pg.mouse.up()
    pg.wait_for_function(f"XOLook.active().look.mark.draw.pts[0][0] !== {first_x}")
    pg.wait_for_selector(".mark-stage .svg_select_handle_point")
    pg.get_by_role("button", name=W("appearance.mark.done_points")).click()
    pg.wait_for_function("!document.querySelector('.mark-stage .svg_select_handle_point')")
    assert pg.evaluate("XOLook.active().look.mark.draw.pts[0][0]") != first_x
    print("ok: wordmark point drag saved")
    pg.locator("#acc-wordmark").screenshot(path=SHOTS / "mark-1280.png")
    pg.set_viewport_size({"width": 390, "height": 800})
    fresh()
    tab("screens")
    acc("wordmark")
    pg.wait_for_selector(".mark-stage svg")
    sb = pg.locator('[data-fk="mark-stage"]').bounding_box()
    assert sb["x"] >= 0 and sb["x"] + sb["width"] <= 390 and abs(sb["width"] - sb["height"]) < 2, sb
    assert pg.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), (
        "horizontal scroll at 390"
    )
    pg.locator("#acc-wordmark").screenshot(path=SHOTS / "mark-390.png")
    pg.set_viewport_size({"width": 1280, "height": 800})
    fresh()
    tab("screens")
    acc("wordmark")
    pg.wait_for_selector(".mark-stage svg")

    def stage_pt(fx, fy):
        box = pg.locator('[data-fk="mark-stage"]')
        box.scroll_into_view_if_needed()
        bb = box.bounding_box()
        return bb["x"] + bb["width"] * fx, bb["y"] + bb["height"] * fy

    pg.locator('[data-fk="mark-tool:rect"]').click()
    pg.mouse.move(*stage_pt(0.2, 0.2))
    pg.mouse.down()
    pg.mouse.move(*stage_pt(0.5, 0.4), steps=5)
    pg.mouse.move(*stage_pt(0.8, 0.6), steps=5)
    pg.mouse.up()
    pg.wait_for_function("XOLook.active().look.mark.draw.kind === 'rect'")
    dr = pg.evaluate("XOLook.active().look.mark.draw")
    want = [[20, 20], [80, 60]]
    assert all(abs(dr["pts"][i][j] - want[i][j]) <= 2 for i in range(2) for j in range(2)), dr
    pg.wait_for_selector(".mark-stage svg")
    pg.locator('[data-fk="mark-tool:polygon"]').click()
    for fx, fy in [(0.2, 0.8), (0.5, 0.2)]:
        pg.mouse.click(*stage_pt(fx, fy))
    pg.mouse.click(*stage_pt(0.8, 0.8))
    pg.mouse.dblclick(*stage_pt(0.5, 0.95))
    pg.wait_for_function("XOLook.active().look.mark.draw.kind === 'polygon'")
    dr = pg.evaluate("XOLook.active().look.mark.draw")
    assert len(dr["pts"]) == 4, dr
    # the controls hold their extremes across a reload
    pg.wait_for_selector(".mark-stage svg")
    for fk, v in [
        ("d-markstrokew-n", "128"),
        ("d-markblur-n", "40"),
        ("d-markradius-n", "30"),
        ("d-marksize-n", "1200"),
    ]:
        pg.locator(f'[data-fk="{fk}"]').fill(v)
        pg.locator(f'[data-fk="{fk}"]').press("Enter")
        pg.wait_for_timeout(200)
    pg.evaluate("XOLook.change((s, lk) => { lk.mark.pad = 1000; })")
    pg.reload()
    pg.wait_for_selector(".dayline", state="attached")
    mk = pg.evaluate("XOLook.active().look.mark")
    assert mk["size"] == 1200 and mk["pad"] == 1000, mk
    assert mk["draw"]["strokeW"] == 128 and mk["draw"]["blur"] == 40 and mk["draw"]["radius"] == 30, mk
    assert mk["draw"]["kind"] == "polygon" and len(mk["draw"]["pts"]) == 4, mk
    rt = pg.evaluate("XOLook.decode(XOLook.encode(XOLook.active().look)).mark")
    assert rt == mk, (rt, mk)
    # saved wordmark shapes: save, use, rename and delete on the account
    MY = "appearance.mark.my_shapes."
    srv = "fetch('/api/items?kinds=mark_shape').then(r => r.json()).then(j => (Array.isArray(j) ? j : j.items).length)"

    def open_wordmark():
        fresh()
        tab("screens")
        acc("wordmark")
        pg.wait_for_selector(".mark-stage svg")

    def row_menu(item):
        pg.wait_for_timeout(500)  # a late redraw would close a menu opened too soon
        for _ in range(3):
            pg.locator('[data-fk^="markshape-menu:"]').first.click()
            try:
                pg.get_by_role("menuitem", name=W(MY + item), exact=True).click(timeout=3000)
                return
            except Exception:
                pg.keyboard.press("Escape")
        raise AssertionError(f"menu item {item} never opened")

    pg.evaluate(
        "XOLook.change((s, lk) => { lk.mark.size = 100; lk.mark.pad = 100; lk.mark.draw.blur = 0;"
        " lk.mark.draw.strokeW = 6; })"
    )
    open_wordmark()
    heads = pg.locator("#acc-wordmark").get_by_text(W("appearance.mark.start"), exact=True)
    assert heads.count() == 1, "Start from shown once"
    pg.locator('[data-fk="mark-start:star"]').click()
    pg.wait_for_function("XOLook.active().look.mark.draw.pts.length === 10")
    pg.locator('[data-fk="markshape-save"]').click()  # no name yet
    pg.locator('[data-fk="markshape-name"]').fill("Test star")
    pg.locator('[data-fk="markshape-save"]').click()
    pg.wait_for_selector('[data-fk^="markshape-menu:"]')
    assert pg.evaluate(srv) == 1
    pg.locator("#acc-wordmark .mark-start").screenshot(path=SHOTS / "mark-start-1280.png")
    pg.locator("#acc-wordmark .mark-shapes").screenshot(path=SHOTS / "mark-shapes-1280.png")
    pg.set_viewport_size({"width": 390, "height": 800})
    open_wordmark()
    pg.locator("#acc-wordmark .mark-start").scroll_into_view_if_needed()
    cut = pg.evaluate(
        "[...document.querySelectorAll('.mark-start-row > button')].filter(b => b.scrollWidth > b.clientWidth + 1 "
        "|| b.getBoundingClientRect().right > 390).map(b => b.textContent)"
    )
    assert not cut, cut
    assert pg.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
    pg.locator("#acc-wordmark .mark-start").screenshot(path=SHOTS / "mark-start-390.png")
    pg.locator("#acc-wordmark .mark-shapes").screenshot(path=SHOTS / "mark-shapes-390.png")
    pg.set_viewport_size({"width": 1280, "height": 800})
    open_wordmark()
    pg.locator('[data-fk="mark-start:rounded"]').click()
    pg.wait_for_function("XOLook.active().look.mark.draw.pts.length !== 10")
    row_menu("use")
    pg.wait_for_function(
        "XOLook.active().look.mark.draw.kind === 'polygon' && XOLook.active().look.mark.draw.pts.length === 10"
    )
    row_menu("rename")
    pg.locator('[data-fk="markshape-rename"]').fill("Test star 2")
    pg.locator('[data-fk="markshape-rename-ok"]').click()
    pg.wait_for_function("document.querySelector('.mark-shape-name')?.textContent === 'Test star 2'")
    pg.reload()
    pg.wait_for_selector(".dayline", state="attached")
    open_wordmark()
    expect(pg.locator(".mark-shape-name")).to_have_text("Test star 2")
    row_menu("delete")
    pg.locator('[data-fk="markshape-confirm"]').click()
    pg.wait_for_function("document.querySelectorAll('.mark-shape-row').length === 0")
    assert pg.evaluate(srv) == 0
    pg.evaluate("XOLook.change((s, lk) => { lk.mark = XOLook.defaultLook().mark; })")
    assert pg.evaluate("document.documentElement.dataset.markShape") is None
    fresh()
    same = pg.evaluate(
        "(() => { const l = XOLook.active().look;"
        " return JSON.stringify(XOLook.decode(XOLook.encode(l))) === JSON.stringify(l); })()"
    )
    assert same
    old = pg.evaluate("XOLook.encode(XOLook.defaultLook())")
    assert old.startswith("XO2-")
    # a fresh look is Ink and a stored theme is kept; Today colour round-trips and junk cleans to Module colour
    assert pg.evaluate("XOLook.defaultLook().theme") == "ink"
    roundtrip = "XOLook.decode(XOLook.encode({ ...XOLook.defaultLook(), %s })).%s"
    assert pg.evaluate(roundtrip % ("theme: 'foliage'", "theme")) == "foliage"
    assert pg.evaluate("XOLook.defaultLook().todayColour") == "module"
    assert pg.evaluate(roundtrip % ("todayColour: 'ink'", "todayColour")) == "ink"
    assert pg.evaluate(roundtrip % ("todayColour: 'junk'", "todayColour")) == "module"
    pg.evaluate("XOLook.change((s, lk) => { lk.todayColour = 'ink'; })")
    assert pg.evaluate("document.documentElement.dataset.todayColour") == "ink"
    pg.evaluate("XOLook.change((s, lk) => { lk.todayColour = 'module'; })")
    assert pg.evaluate("document.documentElement.dataset.todayColour") == "module"
    # The Ribbon layout switch: off hides the structure in xo, daisy and wa; the Ribbon kit always has it.
    assert pg.evaluate("XOLook.defaultLook().layout2") == "on"
    assert pg.evaluate(roundtrip % ("layout2: 'off'", "layout2")) == "off"
    assert pg.evaluate(roundtrip % ("layout2: 'junk'", "layout2")) == "on"
    l2_probe = """async (set) => {
      window.XOLook.change((s, lk) => { lk.kit = set.kit; lk.layout2 = set.layout2; }, { quiet: true });
      const ui = await import('/js/ui.js');
      document.getElementById('l2-probe')?.remove();
      const host = document.createElement('div');
      host.id = 'l2-probe';
      host.append(ui.chip('Probe', { icon: 'tabler/star', count: 2 }));
      document.body.append(host);
      const ico = host.querySelector('.chip-ico');
      return [document.documentElement.dataset.layout2, ui.ribbonLayout(), getComputedStyle(ico).display];
    }"""
    assert pg.evaluate(l2_probe, {"kit": "xo", "layout2": "off"}) == ["off", False, "none"]
    assert pg.evaluate(l2_probe, {"kit": "xo", "layout2": "on"})[1:] == [True, "flex"]
    assert pg.evaluate(l2_probe, {"kit": "ribbon", "layout2": "off"})[1:] == [True, "flex"]
    pg.evaluate(
        "document.getElementById('l2-probe').remove(); XOLook.change((s, lk) => { lk.kit = 'xo'; lk.layout2 = 'on'; })"
    )
    # The phone top bar choice: hide hides header.top at 390; auto hides it only in the Ribbon kit; show never.
    assert pg.evaluate("XOLook.defaultLook().phoneTop") == "auto"
    assert pg.evaluate(roundtrip % ("phoneTop: 'hide'", "phoneTop")) == "hide"
    assert pg.evaluate(roundtrip % ("phoneTop: 'junk'", "phoneTop")) == "auto"
    pg.set_viewport_size({"width": 390, "height": 844})
    top_probe = """(set) => {
      window.XOLook.change((s, lk) => { lk.kit = set.kit; lk.phoneTop = set.top; }, { quiet: true });
      const el = document.querySelector('header.top');
      return getComputedStyle(el).display === 'none';
    }"""
    assert pg.evaluate(top_probe, {"kit": "xo", "top": "hide"}) is True
    assert pg.evaluate(top_probe, {"kit": "xo", "top": "auto"}) is False
    assert pg.evaluate(top_probe, {"kit": "ribbon", "top": "auto"}) is True
    assert pg.evaluate(top_probe, {"kit": "ribbon", "top": "show"}) is False
    pg.evaluate("XOLook.change((s, lk) => { lk.kit = 'xo'; lk.phoneTop = 'auto'; })")
    pg.set_viewport_size({"width": 1280, "height": 900})
    v1 = "XO1-foliage.150.6.165.75.75.42.80.965.100.0.0.0.100.400.150.20.2.0.0.0.0.0.0.1.0.0"
    assert pg.evaluate("(c) => XOLook.decode(c)", v1)["space"] == 0.7
    assert pg.evaluate("XOLook.decode('XO2-@@@')") is None
    pg.evaluate(
        "XOLook.change((s, lk) => {"
        " lk.fs.section = { size: 1.5 }; lk.colours.light.leaf = '#ff0000'; lk.mode = 'light'; })"
    )
    pg.reload()
    pg.wait_for_selector("h1")
    assert pg.evaluate(css + "('--fs-section')") == "1.5rem"
    assert pg.evaluate(css + "('--leaf')").strip() == "#ff0000"
    pg.evaluate("XOLook.reset()")
    assert pg.evaluate(css + "('--fs-section')") == "1.125rem"
    # subheadings: a Settings h2 beats body text, disc titles read --fs-subhead, --font-sub moves alone
    pg.goto(BASE + "/#/settings")
    pg.wait_for_selector("h1")
    fsz = "parseFloat(getComputedStyle(%s).fontSize)"
    assert pg.evaluate(fsz % "document.querySelector('h2')" + " > " + fsz % "document.body"), "h2 larger than body"
    probe = "<span class=xo-disc-title id=disc-probe>x</span>"
    pg.evaluate("(h) => document.body.insertAdjacentHTML('beforeend', h)", probe)
    want = pg.evaluate(fsz % "document.documentElement" + " * parseFloat(" + css + "('--fs-subhead'))")
    got = pg.evaluate(fsz % "document.getElementById('disc-probe')")
    assert abs(got - want) < 0.01, "disc title follows --fs-subhead"
    head_before = pg.evaluate(css + "('--font-head')")
    sub_before = pg.evaluate(css + "('--font-sub')")
    pg.evaluate("XOLook.change((s, lk) => { lk.sub = 'g:lora|Lora'; })")
    assert pg.evaluate(css + "('--font-sub')") != sub_before and "Lora" in pg.evaluate(css + "('--font-sub')")
    assert pg.evaluate(css + "('--font-head')") == head_before
    pg.evaluate("document.getElementById('disc-probe').remove(); XOLook.reset()")
    # component colours: derived from the base tokens until overridden
    pg.goto(BASE + "/#/today")
    pg.wait_for_selector("h1")
    pg.evaluate("XOLook.change((s, lk) => { lk.mode = 'light'; })")
    assert pg.evaluate("XOLook.COLOUR_GROUPS.length") == 14
    assert pg.evaluate("new Set(XOLook.COLOUR_TOKENS).size") == pg.evaluate("XOLook.COLOUR_TOKENS.length") == 79
    leaf = pg.evaluate(css + "('--leaf')").strip()
    assert leaf and pg.evaluate(css + "('--c-primary-bg')").strip() == leaf
    pg.evaluate(
        "document.body.insertAdjacentHTML('beforeend',"
        ' \'<button id="c-probe" class="primary" type="button">x</button>\')'
    )
    pg.evaluate("XOLook.change((s, lk) => { lk.colours.light['c-primary-bg'] = '#123456'; })")
    assert pg.evaluate("getComputedStyle(document.getElementById('c-probe')).backgroundColor") == "rgb(18, 52, 86)"
    assert pg.evaluate(css + "('--leaf')").strip() == leaf
    pg.evaluate("document.getElementById('c-probe').remove(); XOLook.reset()")
    # screen: Standard and Advanced
    fresh()
    expect(pg.locator('[data-key="theme"]')).to_have_attribute("aria-selected", "true")
    tab("text")
    expect(pg.locator("#acc-type")).to_have_count(0)
    pg.locator('[data-fk="view:advanced"]').click()
    pg.wait_for_selector('.look-screen[data-fonts="ready"]')
    acc("type")
    pg.locator('[data-fk="ts-group-headings"]').click()

    def open_row(rid):
        """In the narrow form (side pane, phone) a row's steppers show after a tap on its name."""
        if not pg.locator(f"#ts-{rid} .ts-cell").first.is_visible():
            pg.locator(f'[data-fk="ts-open-{rid}"]').click()

    open_row("section")
    row = pg.locator("#ts-section")
    expect(row).to_be_visible()
    # Size: base is 13 px, section is 1.125 rem (14.6 px); one step up is stored as rem = px / base
    expect(row.locator(".xo-num").first).to_have_class(re.compile("inherited"))
    row.get_by_role(
        "button",
        name=W(
            "common.increase",
            label=f"{W('appearance.text_styles.roles.section')}, {W('appearance.text_styles.cols.size')}",
        ),
    ).click()
    assert pg.evaluate("XOLook.active().look.fs.section.size") > 1.125
    expect(pg.locator('[data-key="text"] > .tree-row .badge')).to_have_text("1")
    # Weight: Labels at 600, then a computed weight on a .xo-ctl-label
    open_row("label")
    pg.locator("#ts-label").get_by_role(
        "button",
        name=W(
            "common.decrease",
            label=f"{W('appearance.text_styles.roles.label')}, {W('appearance.text_styles.cols.weight')}",
        ),
    ).click()
    assert pg.evaluate("XOLook.active().look.fs.label.weight") == 500
    pg.locator("#ts-label").get_by_role(
        "button",
        name=W(
            "common.increase",
            label=f"{W('appearance.text_styles.roles.label')}, {W('appearance.text_styles.cols.weight')}",
        ),
    ).click()
    pg.locator("#ts-label").get_by_role(
        "button",
        name=W(
            "common.increase",
            label=f"{W('appearance.text_styles.roles.label')}, {W('appearance.text_styles.cols.weight')}",
        ),
    ).click()
    assert pg.evaluate("XOLook.active().look.fs.label.weight") == 700
    pg.locator("#ts-label .xo-num-in").nth(1).fill("600")
    pg.locator("#ts-label .xo-num-in").nth(1).blur()
    assert pg.evaluate("XOLook.active().look.fs.label") is None, "typing the default weight drops it"
    pg.evaluate(
        "document.body.insertAdjacentHTML('beforeend', '<span id=\"lab-probe\" class=\"xo-ctl-label\">x</span>')"
    )
    pg.evaluate("XOLook.change((s, lk) => { lk.fs.label = { weight: 600 }; })")
    assert pg.evaluate("getComputedStyle(document.getElementById('lab-probe')).fontWeight") == "600"
    pg.evaluate("XOLook.change((s, lk) => { lk.fs.label = { weight: 300 }; })")
    assert pg.evaluate("getComputedStyle(document.getElementById('lab-probe')).fontWeight") == "300"
    pg.evaluate("document.getElementById('lab-probe').remove(); XOLook.change((s, lk) => { delete lk.fs.label; })")
    # a row reset appears only on changed rows
    expect(pg.locator('[data-fk="ts-reset-label"]')).to_have_count(0)
    expect(pg.locator('[data-fk="ts-reset-section"]')).to_have_count(1)
    pg.locator('[data-fk="view:standard"]').click()
    expect(pg.locator("#ts-section")).to_be_visible()
    expect(pg.locator('[data-fk="view:advanced"]')).to_have_text(W("appearance.view.advanced_changed", n=1))
    pg.locator('[data-fk="view:advanced"]').click()
    pg.get_by_role("button", name=W("appearance.acc.reset_one", name=W("appearance.acc.type"))).click()
    assert pg.evaluate("XOLook.active().look.fs") == {}
    expect(pg.locator('[data-key="text"] > .tree-row .badge')).to_have_count(0)
    # All text: Size 15 px makes body 15 px, and a heading scales by the same ratio
    h1 = "parseFloat(getComputedStyle(document.querySelector('h1')).fontSize)"
    before_h1 = pg.evaluate(h1)
    before_body = pg.evaluate("parseFloat(getComputedStyle(document.body).fontSize)")
    b0 = pg.evaluate("XOLook.active().look.base ?? XOLook.autoBase()")
    for n in (1, 2):
        open_row("all")
        pg.locator("#ts-all").get_by_role(
            "button",
            name=W(
                "common.increase", label=f"{W('appearance.text_styles.all')}, {W('appearance.text_styles.cols.size')}"
            ),
        ).click()
        pg.wait_for_function(f"XOLook.active().look.base === {b0 + n}")
    assert pg.evaluate("getComputedStyle(document.body).fontSize") == f"{b0 + 2}px"
    ratio = pg.evaluate(h1) / before_h1
    assert abs(ratio - (b0 + 2) / before_body) < 0.02, ratio
    pg.evaluate("XOLook.change((s, lk) => { lk.base = null; })")
    # an older look: one weight, one fs number and the code size convert once
    old = pg.evaluate(
        "XOLook.decode('XO2-' + btoa(JSON.stringify({ v: 2, fs: { body: 1.0625 }, weight: 500, monoSize: 120 }))"
        ".replace(/=+$/, ''))"
    )
    assert old["fs"]["body"] == {"size": 1.0625} and old["wShift"] == 100, old
    assert old["fs"]["code"] == {"size": 1.2}, old
    assert "weight" not in old and "monoSize" not in old
    # the narrow form (side pane, phone): a summary under each name and one row open at a time
    pg.set_viewport_size({"width": 390, "height": 800})
    pg.reload()
    fresh()
    tab("text")
    acc("type")
    pg.wait_for_selector("#ts-all")
    expect(pg.locator(".ts-head")).to_be_hidden()
    expect(pg.locator("#ts-all .ts-sum")).to_be_visible()
    expect(pg.locator("#ts-all .ts-cells")).to_be_hidden()
    pg.locator('[data-fk="ts-open-all"]').click()
    expect(pg.locator("#ts-all .ts-cells")).to_be_visible()
    pg.locator('[data-fk="ts-open-body"]').click()
    expect(pg.locator("#ts-all .ts-cells")).to_be_hidden()
    expect(pg.locator("#ts-body .ts-cells")).to_be_visible()
    expect(pg.locator("#ts-body .ts-sum")).to_have_text("16 px, 400, 1.5, 0")  # auto base on a phone
    pg.set_viewport_size({"width": 1280, "height": 900})
    # size presets: Large sets three fields; moving the Text size dial makes it Custom
    pg.locator('[data-fk="size:large"]').click()
    assert pg.evaluate("XOLook.active().look.base") == 16
    expect(pg.locator('[data-fk="size:custom"]')).to_have_count(0)
    tab("layout")
    acc("spacing_size")
    step_to("#d-size", 14)
    tab("text")
    expect(pg.locator('[data-fk="size:custom"]')).to_have_attribute("aria-checked", "true")
    pg.locator('[data-fk="size:regular"]').click()
    assert pg.evaluate("XOLook.presetOf(XOLook.active().look)") == "regular"
    # a catalogue font from the font picker
    pg.locator("#f-body").fill("lora")
    pg.locator("#f-body").press("Enter")
    expect(pg.locator('link[data-xo-font="lora"]')).to_have_count(1)
    assert pg.evaluate("XOLook.active().look.body") == "g:lora|Lora"
    fam = pg.evaluate("getComputedStyle(document.body).fontFamily").replace("'", "").replace('"', "")
    assert fam.startswith("Lora"), fam
    acc("fonts")
    pg.locator("#f-mono").focus()
    expect(pg.locator("#f-mono ~ ul li[role=option]").first).to_be_visible()
    assert pg.locator("#f-mono ~ ul li[role=option]").count() > 7
    pg.locator("#f-mono").press("Escape")
    pg.evaluate("XOLook.change((s, lk) => { lk.body = 'atkinson'; })")
    # search: the Glass item is found under Effects; Clear returns to the group
    pg.locator("#look-search").fill("glass")
    expect(pg.locator(".look-panel h3", has_text=W("appearance.groups.effects"))).to_be_visible()
    expect(pg.locator('[data-fk="glass-on"]')).to_be_visible()
    expect(pg.locator('[data-key="text"]')).not_to_have_attribute("aria-selected", "true")
    pg.locator(".look-bar .xo-search-x").click()
    expect(pg.locator('[data-fk="glass-on"]')).to_have_count(0)
    expect(pg.locator('[data-key="text"]')).to_have_attribute("aria-selected", "true")
    pg.locator("#look-search").fill("zzzz")
    expect(pg.locator(".look-panel")).to_contain_text(W("appearance.search.none"))
    pg.locator("#look-search").press("Escape")
    expect(pg.locator(".look-panel")).not_to_contain_text(W("appearance.search.none"))
    # colour overrides: one token, in its own accordion; the preview follows
    tab("theme")
    pg.locator('[data-fk="mode:light"]').click()
    acc("colours-buttons")
    pg.locator('[data-fk="col-c-primary-bg-light"] input.xo-hex').fill("#aa0000")
    pg.locator('[data-fk="col-c-primary-bg-light"] input.xo-hex').press("Enter")
    assert pg.evaluate("XOLook.active().look.colours.light['c-primary-bg']") == "#aa0000"
    assert (
        pg.evaluate("getComputedStyle(document.querySelector('.look-preview-body .primary')).backgroundColor")
        == "rgb(170, 0, 0)"
    )
    expect(pg.locator('[data-key="theme"] > .tree-row .badge')).to_have_text("2")  # Mode (light) and the colour
    pg.locator('[data-fk="col-c-primary-bg-light"] input.xo-hex').fill("#11223380")
    pg.locator('[data-fk="col-c-primary-bg-light"] input.xo-hex').press("Enter")
    assert pg.evaluate("XOLook.active().look.colours.light['c-primary-bg']") == "#11223380"
    alpha = pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--c-primary-bg').trim()")
    assert alpha == "#11223380", alpha
    bg = pg.evaluate("getComputedStyle(document.querySelector('.look-preview-body .primary')).backgroundColor")
    assert bg.replace(" ", "") in ("rgba(17,34,51,0.5)", "rgba(17,34,51,0.501961)"), bg
    # saved swatches: save the field's colour, the account holds it, the picker offers it, the Theme tab lists it
    field = pg.locator('[data-fk="col-c-primary-bg-light"]')
    field.get_by_role("button", name=W("common.colour_save")).click()
    expect(pg.get_by_text(W("common.colour_saved"))).to_be_visible()
    got = pg.evaluate("fetch('/api/items/swatches').then(r => r.json())")
    assert "#11223380" in got["payload"]["colours"], got
    field.locator(".xo-colour-chip").click()
    pg.wait_for_selector(".pcr-swatches button")
    sw = pg.evaluate(
        "[...document.querySelectorAll('.pcr-swatches button')].map(b => b.style.getPropertyValue('--pcr-color'))"
    )
    assert any("17,34,51" in c.replace(" ", "") or "11223380" in c for c in sw), sw
    pg.keyboard.press("Escape")
    expect(pg.locator('[data-fk="my-swatches"]')).to_contain_text("#11223380")
    print("swatches ok")
    pg.get_by_role(
        "button",
        name=W(
            "appearance.acc.reset_one",
            name=W("appearance.acc.colours_prefix", group=W("appearance.colour_groups.buttons")),
        ),
    ).click()
    assert pg.evaluate("XOLook.active().look.colours.light") == {}
    # my looks: saved on the account with the device they were made on, then apply, update, rename, delete
    MYL = "appearance.my_themes."
    LK = "fetch('/api/items?kinds=look').then(r => r.json())"
    pg.evaluate(
        f"{LK}.then(l => Promise.all(l.map(i => fetch('/api/items/' + encodeURIComponent(i.id),"
        " { method: 'DELETE', headers: { 'X-XO': '1' } }))))"
    )
    pg.reload()  # the page's own copy of the list forgets the deleted looks
    pg.wait_for_selector(".dayline", state="attached")
    pg.evaluate(
        "XOLook.change((s, l) => { s.prefs.tipGap = 40; l.mark.shape = 'drawn';"
        " Object.assign(l.mark.draw, XOLook.MARK_TEMPLATES.star); })"
    )
    fresh()
    tab("theme")
    acc("my_themes")
    pg.fill('[data-fk="mytheme-name"]', "e2e look")
    pg.locator('[data-fk="mytheme-device:tablet"]').click()
    pg.get_by_role("button", name=W(MYL + "save"), exact=True).click()
    expect(pg.locator(".theme-list li")).to_have_count(1)
    got = pg.evaluate(LK)
    assert len(got) == 1 and got[0]["id"].startswith("look:"), got
    pay = got[0]["payload"]
    assert pay["name"] == "e2e look" and pay["device"] == "tablet" and pay["saved"], pay
    assert pay["look"]["mark"]["shape"] == "drawn" and len(pay["look"]["mark"]["draw"]["pts"]) == 10, pay["look"][
        "mark"
    ]
    assert pay["prefs"]["tipGap"] == 40 and not {"view", "lookTab", "pvW"} & set(pay["prefs"]), pay["prefs"]
    lid = got[0]["id"].replace("look:", "")
    cache = pg.evaluate("XOLook.state.myThemes")
    assert [c["id"] for c in cache] == [lid] and cache[0]["device"] == "tablet" and cache[0]["colours"] is not None, (
        cache
    )
    pg.reload()
    pg.wait_for_selector(".dayline", state="attached")
    fresh()
    tab("theme")
    acc("my_themes")
    expect(pg.locator(".theme-list li")).to_have_count(1)
    expect(pg.locator(".theme-list li")).to_contain_text(W(MYL + "devices.tablet"))
    pg.locator("#acc-my_themes").screenshot(path=SHOTS / "looks-1280.png")
    pg.set_viewport_size({"width": 390, "height": 800})
    fresh()
    tab("theme")
    acc("my_themes")
    assert pg.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")
    assert pg.locator('[data-fk="mytheme-name"]').bounding_box()["width"] >= 160
    assert not pg.evaluate(
        "[...document.querySelectorAll('[data-fk^=\"mytheme-device:\"]')].filter(b => b.scrollWidth > b.clientWidth)"
        ".map(b => b.textContent)"
    )
    for li in pg.locator(".theme-list li").all():
        assert li.locator('[data-fk^="theme-menu-"]').count() == 1
    pg.locator("#acc-my_themes").screenshot(path=SHOTS / "looks-390.png")
    pg.set_viewport_size({"width": 1280, "height": 900})
    fresh()
    tab("theme")
    acc("my_themes")

    def look_menu(item):
        pg.wait_for_timeout(500)  # a late redraw would close a menu opened too soon
        for _ in range(3):
            pg.locator('[data-fk^="theme-menu-"]').first.click()
            try:
                pg.get_by_role("menuitem", name=W(MYL + item), exact=True).click(timeout=3000)
                return
            except Exception:
                pg.keyboard.press("Escape")
        raise AssertionError(f"menu item {item} never opened")

    # a changed wordmark shape and tip gap come back with Apply
    pg.evaluate("XOLook.change((s, l) => { s.prefs.tipGap = 16; l.mark.shape = 'none'; })")
    pg.locator(f'[data-fk="apply-{lid}"]').click()
    pg.wait_for_function(
        "XOLook.active().look.mark.shape === 'drawn' && XOLook.active().look.mark.draw.pts.length === 10"
    )
    assert pg.evaluate("XOLook.prefs.tipGap") == 40
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W(MYL + "applied", name="e2e look"))
    # update with the look now, then rename and change the device
    pg.evaluate("XOLook.change((s, l) => { s.prefs.tipGap = 50; })")
    look_menu("update")
    pg.locator('[data-fk="look-confirm"]').click()
    pg.wait_for_function(f"{LK}.then(l => l[0].payload.prefs.tipGap === 50 && l[0].payload.device === 'tablet')")
    look_menu("rename")
    pg.locator(f'[data-fk="rename-{lid}"]').fill("e2e look 2")
    pg.locator(f'[data-fk="rename-device-{lid}:mobile"]').click()
    pg.locator(f'[data-fk="rename-ok-{lid}"]').click()
    pg.wait_for_function(f"{LK}.then(l => l[0].payload.name === 'e2e look 2' && l[0].payload.device === 'mobile')")
    expect(pg.locator(".theme-list li .theme-name")).to_have_text("e2e look 2")
    assert pg.evaluate("XOLook.state.myThemes.map(m => m.name)") == ["e2e look 2"]
    # export, then import it back as a second look; a bad paste is refused
    with pg.expect_download() as dl:
        look_menu("export")
    saved = Path(dl.value.path())
    assert dl.value.suggested_filename == "e2e-look-2.xo-theme.json"
    import json

    file = json.loads(saved.read_text())
    assert file["v"] == 2 and len(file["themes"]) == 1 and file["themes"][0]["name"] == "e2e look 2"
    pg.set_input_files('[data-fk="theme-file"]', str(saved))
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W(MYL + "imported", added=1, skipped=0))
    expect(pg.locator(".theme-list li")).to_have_count(2)
    pg.locator("#acc-paste-theme summary").click()
    pg.fill('[data-fk="theme-paste"]', json.dumps({"xo": "colour-themes", "version": 1, "themes": []}))
    pg.locator('[data-fk="theme-import"]').click()
    expect(pg.locator("#toasts .xo-toast").last).to_contain_text(W(MYL + "import_bad"))
    expect(pg.locator(".theme-list li")).to_have_count(2)
    # delete both, with a confirm
    for _ in range(2):
        look_menu("delete")
        pg.locator('[data-fk="look-confirm"]').click()
        pg.wait_for_timeout(300)
    expect(pg.locator(".theme-list li")).to_have_count(0)
    assert pg.evaluate(LK) == []
    assert pg.evaluate("XOLook.state.myThemes") == []
    pg.evaluate("XOLook.change((s, l) => { s.prefs.tipGap = 16; l.mark = XOLook.defaultLook().mark; })")
    # desktop width: three columns, with the preview beside the settings
    pg.set_viewport_size({"width": 1280, "height": 900})
    fresh()
    expect(pg.locator(".look-cols > .xo-tree")).to_be_visible()
    expect(pg.locator("aside.look-preview")).to_be_visible()
    cols = pg.evaluate("getComputedStyle(document.querySelector('.look-cols')).gridTemplateColumns.split(' ').length")
    assert cols == 3, cols
    # tree: a group's child opens its accordion and a changed setting badges both rows
    pg.locator('[data-fk="view:advanced"]').click()
    tab("effects")
    pg.locator('[data-key="effects/glass"]').click()
    expect(pg.locator("#acc-glass")).to_be_visible()
    assert pg.evaluate("document.querySelector('#acc-glass').open") is True
    assert pg.evaluate("XOLook.prefs.lookTab") == "effects"
    pg.evaluate("XOLook.change((s, lk) => { lk.glassAlpha = 30; })")
    fresh()
    tab("effects")
    expect(pg.locator('[data-key="effects"] > .tree-row .look-tree-n')).not_to_be_empty()
    expect(pg.locator('[data-key="effects/glass"] .look-tree-n')).not_to_be_empty()
    pg.evaluate("XOLook.change((s, lk) => { lk.glassAlpha = 0; })")
    tab("theme")
    # accordion: every cluster starts closed, and the fold button sits in the Accent row and opens them all
    pg.reload()
    pg.wait_for_selector(".look-screen")
    tab("theme")
    assert pg.evaluate("[...document.querySelectorAll('.xo-accordion > .xo-disc')].every((d) => !d.open)")
    fold = pg.locator(".look-panel .xo-fold")
    expect(fold).to_be_visible()
    fb = fold.bounding_box()
    ab = pg.locator(".look-panel .opt:has(.hues)").bounding_box()
    assert ab["y"] - 2 <= fb["y"] <= ab["y"] + ab["height"], (fb, ab)
    fold.click()
    assert pg.evaluate("[...document.querySelectorAll('.xo-accordion > .xo-disc')].every((d) => d.open)")
    fold.click()
    assert pg.evaluate("[...document.querySelectorAll('.xo-accordion > .xo-disc')].every((d) => !d.open)")
    # preview tabs: one tab per section, only the chosen section shows, the choice is remembered
    tools = pg.locator("aside.look-preview .pv-tools")
    expect(tools.locator('[role="tablist"]')).to_have_attribute("aria-label", W("appearance.preview.tabs_aria"))
    secs = tools.locator('[data-fk^="pv-tab-"]')
    assert secs.count() == 6
    for key in ("text", "controls", "rows", "today", "frames", "widgets"):
        pg.locator(f'aside.look-preview [data-fk="pv-tab-{key}"]').click()
        expect(pg.locator(f'aside.look-preview .pv-sec[data-pv="{key}"]')).to_be_visible()
        assert pg.locator("aside.look-preview .pv-sec:visible").count() == 1
        expect(pg.locator(f'aside.look-preview [data-fk="pv-tab-{key}"]')).to_have_attribute("aria-selected", "true")
    assert pg.evaluate("localStorage.getItem('xo-pv-tab')") == "widgets"
    # the Widgets tab shows a live card; Bills renders its title, and the widget frame look restyles it
    expect(pg.locator("aside.look-preview .pv-live")).to_have_count(1)
    expect(pg.locator("aside.look-preview .pv-live .xo-w-title")).to_have_text(W("canvas.widgets.clock"))
    pg.locator("aside.look-preview #pv-widget").select_option("bills")
    expect(pg.locator("aside.look-preview .pv-live .xo-w-title")).to_have_text(W("canvas.widgets.bills"))
    assert pg.evaluate("localStorage.getItem('xo-pv-widget')") == "bills"

    def stripe():
        return pg.evaluate("getComputedStyle(document.querySelector('aside.look-preview .pv-live')).borderLeftWidth")

    before = stripe()
    pg.evaluate("XOLook.change((s, l) => { l.wChrome = 'stripe'; })")
    expect(pg.locator("aside.look-preview .pv-live .xo-w-title")).to_have_text(W("canvas.widgets.bills"))
    assert stripe() != before, (before, stripe())
    pg.evaluate("XOLook.change((s, l) => { l.wChrome = 'card'; })")
    pg.locator('aside.look-preview [data-fk="pv-tab-frames"]').click()
    pg.locator('aside.look-preview [data-fk="pv-tab-frames"]').focus()
    pg.keyboard.press("ArrowRight")
    expect(pg.locator('aside.look-preview .pv-sec[data-pv="widgets"]')).to_be_visible()
    pg.keyboard.press("ArrowRight")
    expect(pg.locator('aside.look-preview .pv-sec[data-pv="text"]')).to_be_visible()
    pg.keyboard.press("ArrowLeft")
    expect(pg.locator('aside.look-preview .pv-sec[data-pv="widgets"]')).to_be_visible()
    pg.locator('aside.look-preview [data-fk="pv-tab-frames"]').click()
    pg.locator('aside.look-preview [data-fk="pv-tab-controls"]').click()
    # the docked preview resizes by its grip, and keeps the width over a reload
    grip = pg.locator("aside.look-preview .pv-grip")
    expect(grip).to_have_attribute("aria-label", W("appearance.preview.resize"))
    w0 = pg.locator("aside.look-preview").bounding_box()["width"]
    gb = grip.bounding_box()
    pg.mouse.move(gb["x"] + gb["width"] / 2, gb["y"] + 60)
    pg.mouse.down()
    pg.mouse.move(gb["x"] + gb["width"] / 2 - 100, gb["y"] + 60, steps=5)
    pg.mouse.up()
    w1 = pg.locator("aside.look-preview").bounding_box()["width"]
    assert 90 <= w1 - w0 <= 110, (w0, w1)
    assert abs(pg.evaluate("XOLook.prefs.pvW") - w1) <= 2
    pg.reload()
    pg.wait_for_selector("aside.look-preview .pv-grip")
    w2 = pg.locator("aside.look-preview").bounding_box()["width"]
    assert abs(w2 - w1) <= 2, (w1, w2)
    pg.locator("aside.look-preview .pv-grip").dblclick()
    assert pg.evaluate("XOLook.prefs.pvW") is None
    # pop out: a window holds the preview, the aside goes, an accent change repaints it, closing restores
    pg.locator('[data-fk="pv-pop-out"]').click()
    pop = pg.locator("dialog.xo-pop[open]")
    expect(pop.locator(".look-preview-body")).to_have_count(1)
    expect(pg.locator("aside.look-preview")).to_have_count(0)
    cols2 = pg.evaluate("getComputedStyle(document.querySelector('.look-cols')).gridTemplateColumns.split(' ').length")
    assert cols2 == 2, cols2
    pbtn = "document.querySelector('dialog.xo-pop .pv-sec[data-pv=controls] button')"
    before = pg.evaluate(f"getComputedStyle({pbtn}).backgroundColor")
    pg.evaluate("XOLook.change((s, l) => { l.c = { ...l.c, ah: (l.c.ah + 120) % 360 }; })")
    pg.wait_for_function(f"(b) => getComputedStyle({pbtn}).backgroundColor !== b", arg=before)
    pg.locator('dialog.xo-pop [data-fk="pv-pop-in"]').click()
    expect(pg.locator("dialog.xo-pop[open]")).to_have_count(0)
    expect(pg.locator("aside.look-preview")).to_be_visible()
    pg.evaluate("XOLook.undo()")
    pg.screenshot(path=SHOTS / "look-theme-desktop.png", full_page=True)
    # segmented toggles: one width per button, the group no wider than its buttons
    segs = pg.locator(".look-screen .xo-seg:visible")
    assert segs.count() >= 2, "Mode and Clock toggles"
    for i in range(segs.count()):
        g = segs.nth(i)
        widths = g.evaluate(
            "(e) => [e.getBoundingClientRect().width, e.parentElement.getBoundingClientRect().width,"
            " ...[...e.children].map((c) => c.getBoundingClientRect().width)]"
        )
        assert widths[0] <= sum(widths[2:]) + 8, f"segmented group is wider than its buttons: {widths}"
        assert max(widths[2:]) - min(widths[2:]) <= 1, f"segmented buttons differ in width: {widths}"
    # the Theme accent button is as tall as a colour circle's disc, and theme dots are one split disc
    saved_look = None
    if pg.locator(".hue.auto").count() == 0:  # the open look is not a built-in theme: use one for the check
        saved_look = pg.evaluate(
            "(() => { const o = {}; XOLook.change((s, l) => {"
            " o.theme = l.theme; o.c = JSON.parse(JSON.stringify(l.c)); }, { quiet: true }); return o; })()"
        )
        pg.evaluate(
            "XOLook.change((s, l) => { l.theme = Object.keys(XOLook.THEMES)"
            ".find((k) => XOLook.THEMES[k].ah !== undefined); })"
        )
        fresh()
        pg.wait_for_selector(".hue.auto")
    pill_h = pg.locator(".hue.auto").bounding_box()["height"]
    circle_h = pg.locator(".hue:not(.auto)").first.bounding_box()["height"]
    assert abs(pill_h - (circle_h - 6)) <= 2, (pill_h, circle_h)
    assert pg.locator(".swatch-dot").count() > 0
    dot_shadow = pg.locator(".swatch-dot").first.evaluate("(e) => getComputedStyle(e).boxShadow")
    assert "0.53rem" not in dot_shadow and "0px 0px 0px 1px" in dot_shadow, dot_shadow
    if saved_look:
        pg.evaluate("(o) => XOLook.change((s, l) => { l.theme = o.theme; l.c = o.c; })", saved_look)
        fresh()
    # the preview: a node for each section, built with the kit's own controls, adding nothing to the page body
    for key in ("text", "controls", "rows", "today", "frames"):
        expect(pg.locator(f'aside.look-preview [data-pv="{key}"]')).to_have_count(1)
    assert pg.locator("aside.look-preview [data-role]").count() == pg.evaluate("Object.keys(XOLook.TYPE_ROLES).length")
    for sel in (".xo-w", ".next.urgent", ".dayline", ".pv-pop", ".pv-dialog", ".pv-side", ".pv-tabs"):
        assert pg.locator(f"aside.look-preview {sel}").count() >= 1, sel
    assert pg.evaluate("getComputedStyle(document.querySelector('aside.look-preview')).overflowY") == "auto"
    body_before = pg.evaluate("document.body.children.length")
    page_y = pg.evaluate("window.scrollY")
    pg.locator('aside.look-preview [data-fk="pv-tab-frames"]').click()
    assert pg.evaluate("window.scrollY") == page_y, "the tabs do not scroll the page"
    pg.evaluate("XOLook.change((s, l) => { l.kit = 'daisy'; })")
    pg.wait_for_function("document.documentElement.dataset.kit === 'daisy'")
    pg.locator('aside.look-preview [data-fk="pv-tab-controls"]').click()
    primary = pg.locator("aside.look-preview .pv-sec[data-pv=controls] button").first
    expect(primary).to_have_class(re.compile(r"tw:btn"))
    pg.evaluate("XOLook.change((s, l) => { l.kit = 'xo'; })")
    pg.wait_for_function("document.documentElement.dataset.kit === 'xo'")
    primary = pg.locator("aside.look-preview .pv-sec[data-pv=controls] button").first
    expect(primary).to_have_class(re.compile(r"primary"))
    assert pg.evaluate("document.body.children.length") == body_before, "the preview adds nothing to body"
    # the open tab moves the preview: Text to Text, Layout to Frames
    tab("layout")
    expect(pg.locator('aside.look-preview .pv-sec[data-pv="frames"]')).to_be_visible()
    tab("text")
    expect(pg.locator('aside.look-preview .pv-sec[data-pv="text"]')).to_be_visible()
    tab("theme")
    # widget and tab colours: pick a palette for a widget on the screen, tune it, reset
    tab("screens")
    acc("ident")
    pg.locator('[data-fk="ident-w-tasks-none"]').click()
    pg.locator('[data-fk="ident-pick-raspberry-tart"]').click()
    ident = pg.evaluate("XOLook.active().look.ident.widgets.tasks")
    assert ident["swatch"] == "raspberry-tart" and ident["light"] == "#e63965" and ident["dark"] == "#f18fa8", ident
    step_to("#d-ident-w-tasks", 60)
    assert pg.evaluate("XOLook.active().look.ident.widgets.tasks.op") == 60
    pg.locator('[data-fk="ident-title-tasks"]').check()
    assert pg.evaluate("XOLook.active().look.ident.widgets.tasks.title") is True
    assert pg.locator("#xo-ident").evaluate("e => e.textContent").count("tasks") >= 2
    # the Today row: colour set and title toggle on; the label shows once and the toggle and number box do not overlap
    pg.locator('[data-fk="ident-w-today-none"]').click()
    pg.locator('[data-fk="ident-pick-raspberry-tart"]').click()
    pg.locator('[data-fk="ident-title-today"]').check()
    row = pg.locator("#acc-ident .ident-row", has=pg.locator('[data-fk="ident-title-today"]'))
    expect(row.get_by_text(W("appearance.ident.title"), exact=True)).to_have_count(1)
    tb = row.locator(".xo-toggle").bounding_box()
    nb = row.locator(".xo-range-num input").bounding_box()
    apart_y = tb and nb and (tb["y"] + tb["height"] <= nb["y"] or nb["y"] + nb["height"] <= tb["y"])
    apart_x = tb and nb and (tb["x"] + tb["width"] <= nb["x"] or nb["x"] + nb["width"] <= tb["x"])
    assert apart_y or apart_x, (tb, nb)
    heads = pg.locator("#acc-ident h4.ident-group").all_inner_texts()
    keys = ["screens", "today", "time", "lists", "money", "checkins", "plan", "other"]
    order = [W(f"canvas.groups.{g}") for g in keys]
    shown = [x for x in order if x in heads]
    assert heads == shown and len(heads) >= 3, (heads, order)
    for width, name in ((1280, "ident-1280"), (390, "ident-390")):
        pg.set_viewport_size({"width": width, "height": 900})
        row.scroll_into_view_if_needed()
        if width == 390:
            nb2 = row.locator('[data-fk$="-n"]').bounding_box()
            assert nb2 and nb2["x"] + nb2["width"] <= 390, nb2
        pg.locator("#acc-ident").screenshot(path=SHOTS / f"{name}.png")
    pg.set_viewport_size({"width": 412, "height": 880})
    pg.get_by_role("button", name=W("appearance.acc.reset_one", name=W("appearance.acc.ident"))).click()
    assert pg.evaluate("XOLook.active().look.ident") == {"widgets": {}, "tabs": {}}
    # theme families: 30 families, 151 themes, every number inside the look's ranges
    fam = pg.evaluate("""import('/js/family-themes.js').then(m => {
      const r = XOLook.COLOUR_RANGE, themes = m.FAMILIES.flatMap(f => f.themes);
      const bad = themes.filter(t => Object.keys(r).some(k => !(t.c[k] >= r[k][0] && t.c[k] <= r[k][1])));
      return { families: m.FAMILIES.length, themes: themes.length, bad: bad.length, hues: m.FAMILY_HUES };
    })""")
    assert fam == {"families": 30, "themes": 151, "bad": 0, "hues": ["Red", "Green", "Blue"]}, fam
    # choose one through the picker (it sits in the Theme families accordion)
    tab("theme")
    acc("families")
    pg.locator('[data-fk="theme:fam:raspberry-tart"]').click()
    lk = pg.evaluate("XOLook.active().look")
    assert lk["theme"] == "fam:raspberry-tart" and (0 <= lk["c"]["ah"] <= 40 or lk["c"]["ah"] >= 340), lk
    assert pg.evaluate(css + "('--ah')").strip() == str(lk["c"]["ah"])
    expect(pg.locator('[data-fk="theme:fam:raspberry-tart"]')).to_have_attribute("aria-pressed", "true")
    # family tiles carry their name inside and sit two to a row on a phone
    first = pg.locator(".family-picker .swatch").first
    assert first.inner_text().strip() == first.get_attribute("aria-label")
    pg.set_viewport_size({"width": 390, "height": 880})
    cols = pg.evaluate(
        "getComputedStyle(document.querySelector('.family-picker .swatches')).gridTemplateColumns.split(' ').length"
    )
    assert cols == 2, cols
    pg.set_viewport_size({"width": 1280, "height": 900})
    # complete colour themes: export with one override, reset, import, apply
    pg.locator('[data-fk="mode:light"]').click()
    pg.evaluate("XOLook.change((s, l) => { l.colours.light.leaf = '#aa0000'; l.strength = 1.3; })")
    snap = pg.evaluate("XOLook.snapshot()")
    assert snap["look"]["colours"]["light"] == {"leaf": "#aa0000"} and snap["look"]["strength"] == 1.3, snap["look"]
    assert (
        not {"view", "lookTab", "pvW"} & set(snap["prefs"]) and "tipGap" in snap["prefs"] and "title" in snap["prefs"]
    ), snap["prefs"]
    pg.evaluate("XOLook.change((s, l) => { l.colours = { light: {}, dark: {} }; l.strength = 1; })")
    pg.evaluate("p => XOLook.applySaved(p)", snap)
    got = pg.evaluate("XOLook.active().look")
    assert (
        got["strength"] == 1.3 and got["colours"]["light"] == {"leaf": "#aa0000"} and got["c"] == snap["look"]["c"]
    ), got
    pg.evaluate("XOLook.applySaved({ look: 5, prefs: 'x' })")  # bad parts fall back to defaults
    assert pg.evaluate("XOLook.active().look.strength") == 1
    pg.evaluate("XOLook.change((s, l) => { s.myThemes = []; l.colours = { light: {}, dark: {} }; l.strength = 1; })")
    # screenshots for a look at layout: 1280 and 412 wide, light and dark, Advanced
    for width, height in ((1280, 900), (412, 880)):
        pg.set_viewport_size({"width": width, "height": height})
        fresh()
        for mode in ("light", "dark"):
            pg.evaluate("m => XOLook.change((s, l) => { l.mode = m; })", mode)
            for key in ("theme", "text", "layout", "screens"):
                tab(key)
                pg.screenshot(path=SHOTS / f"s3c-{width}-{mode}-{key}.png", full_page=True)
    # a phone-width strip scrolls and the preview starts closed
    pg.set_viewport_size({"width": 360, "height": 800})
    fresh()
    assert pg.evaluate("document.querySelector('#acc-sections').open") is False
    tab("text")
    pg.locator("#acc-sections summary").click()
    pg.locator('[data-key="text/fonts"]').click()
    expect(pg.locator("#acc-fonts")).to_be_visible()
    assert pg.evaluate("document.querySelector('#acc-fonts').open") is True
    assert pg.evaluate("document.querySelector('#acc-sections').open") is False
    assert pg.locator("aside.look-preview").count() == 0
    assert pg.evaluate("document.querySelector('#acc-preview').open") is False
    assert pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
    pg.evaluate("XOLook.change((s, l) => { l.mode = 'auto'; })")
    # background pattern: per device, kept over a reload, cleared by None and by strength 0; look codes carry it
    pg.set_viewport_size({"width": 1280, "height": 900})
    fresh()
    pattern_var = "document.documentElement.style.getPropertyValue('--xo-pattern')"
    assert pg.evaluate(pattern_var) == "" and pg.evaluate("document.documentElement.dataset.pattern") == "off"
    tab("layout")
    acc("pattern")
    pg.locator('[data-fk="pattern:hexagons"]').click()
    pg.wait_for_function(f"{pattern_var}.startsWith('url(')")
    assert pg.evaluate("document.documentElement.dataset.pattern") == "on"
    assert pg.evaluate("XOLook.active().look.pattern.kind") == "hexagons"
    assert pg.evaluate("/^[a-z0-9]{4,32}$/.test(XOLook.active().look.pattern.seed)")
    assert pg.evaluate("getComputedStyle(document.body).backgroundImage").startswith("url(")
    uri = pg.evaluate(pattern_var)
    pg.reload()
    pg.wait_for_selector(".look-screen")
    pg.wait_for_function(f"{pattern_var}.startsWith('url(')")
    assert pg.evaluate(pattern_var) == uri  # the same seed draws the same pattern
    # a palette swatch changes the drawing; the strength dial at 0 clears it
    pg.evaluate(
        "XOLook.change((s, l) => { Object.assign(l.pattern, {"
        " swatch: 'raspberry-tart', light: '#e63965', dark: '#f18fa8' }); })"
    )
    pg.wait_for_function(f"{pattern_var}.startsWith('url(') && {pattern_var} !== {uri!r}")
    fresh()
    tab("layout")
    acc("pattern")
    step_to("#d-patpct", 0)
    pg.wait_for_function(f"{pattern_var} === ''")
    assert pg.evaluate("document.documentElement.dataset.pattern") == "off"
    pg.evaluate("XOLook.change((s, l) => { l.pattern.pct = 20; })")
    pg.wait_for_function(f"{pattern_var}.startsWith('url(')")
    pg.locator('[data-fk="pattern:none"]').click()
    pg.wait_for_function(f"{pattern_var} === ''")
    assert pg.evaluate("document.documentElement.dataset.pattern") == "off"
    # look codes round-trip the new fields; junk is cleaned to the defaults
    got = pg.evaluate(
        """() => {
          XOLook.change((s, l) => {
            l.pattern = { kind: 'plaid', swatch: 'raspberry-tart', light: '#e63965',
              dark: '#f18fa8', pct: 25, seed: 'abc12345' };
            l.motion = 'reduce';
          });
          const back = XOLook.decode(XOLook.encode(XOLook.active().look));
          return { pattern: back.pattern, motion: back.motion };
        }"""
    )
    assert got["motion"] == "reduce", got
    assert got["pattern"] == {
        "kind": "plaid",
        "swatch": "raspberry-tart",
        "light": "#e63965",
        "dark": "#f18fa8",
        "pct": 25,
        "seed": "abc12345",
    }, got
    junk = pg.evaluate(
        """() => {
          const raw = { motion: 'sideways',
            pattern: { kind: 'zigzag', swatch: 'Bad Slug', light: 'red', dark: '#12', pct: 'lots', seed: '!!' } };
          const bin = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(raw)));
          const code = 'XO2-' + btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
          const back = XOLook.decode(code);
          return { pattern: back.pattern, motion: back.motion };
        }"""
    )
    assert junk["motion"] == "system", junk
    assert junk["pattern"] == {"kind": "none", "swatch": "", "light": "", "dark": "", "pct": 12, "seed": ""}, junk
    # Motion: Reduce and Full win over the device; Follow device follows it, live
    motion = "document.documentElement.dataset.xoMotion"
    pg.emulate_media(reduced_motion="reduce")
    for choice, want in (("system", "still"), ("full", "full"), ("reduce", "still")):
        pg.evaluate("c => XOLook.change((s, l) => { l.motion = c; })", choice)
        assert pg.evaluate(motion) == want, (choice, pg.evaluate(motion))
    pg.emulate_media(reduced_motion="no-preference")
    assert pg.evaluate(motion) == "still"  # Reduce stays Reduce
    pg.evaluate("XOLook.change((s, l) => { l.motion = 'system'; })")
    assert pg.evaluate(motion) == "full"
    pg.emulate_media(reduced_motion="reduce")
    pg.wait_for_function(f"{motion} === 'still'")  # the device changed while Follow device was on
    # Fluid text: the root size grows with the window on a wide screen, and Off keeps the laptop size
    root_px = "parseFloat(getComputedStyle(document.documentElement).fontSize)"
    pg.evaluate("XOLook.change((s, l) => { l.fluid = 'on'; l.base = null; })")
    sizes = {}
    for width in (1280, 1920, 3000, 5120):
        pg.set_viewport_size({"width": width, "height": 1400})
        sizes[width] = pg.evaluate(root_px)
    print("root font size, fluid on:", sizes)
    pg.evaluate("XOLook.change((s, l) => { l.fluid = 'off'; })")
    assert pg.evaluate("document.documentElement.dataset.fluid") == "off"
    pg.set_viewport_size({"width": 3000, "height": 1400})
    off_3000 = pg.evaluate(root_px)
    pg.set_viewport_size({"width": 1280, "height": 1400})
    off_1280 = pg.evaluate(root_px)
    assert sizes[3000] > off_3000, (sizes, off_3000)
    assert off_3000 == off_1280 == 13, (off_3000, off_1280)
    assert sizes[1280] == 13 and abs(sizes[5120] - 19.5) < 0.6 and sizes[5120] > sizes[1920], sizes
    back = pg.evaluate("XOLook.decode(XOLook.encode(XOLook.active().look)).fluid")
    assert back == "off", back
    code = pg.evaluate(
        """() => {
          const bin = String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ fluid: 'sideways' })));
          const code = 'XO2-' + btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
          return XOLook.decode(code).fluid;
        }"""
    )
    assert code == "off", code
    pg.evaluate("XOLook.change((s, l) => { l.fluid = 'on'; })")
    pg.set_viewport_size({"width": 1280, "height": 900})
    # Canvas widget dials: attributes and --w-scale follow the look, survive an XO2- code, and junk cleans to defaults
    root_attr = "(n) => document.documentElement.getAttribute(n)"
    pg.evaluate(
        "XOLook.change((s, l) => { Object.assign(l, { wChrome: 'stripe', wHead: 'slim', wTitleFont: 'num',"
        " wInner: 'show', wScale: 120 }); })"
    )
    assert pg.evaluate(root_attr, "data-w-chrome") == "stripe"
    assert pg.evaluate(root_attr, "data-w-head") == "slim"
    assert pg.evaluate(root_attr, "data-w-title-font") == "num"
    assert pg.evaluate(root_attr, "data-w-inner") == "show"
    assert pg.evaluate("document.documentElement.style.getPropertyValue('--w-scale')") == "1.2"
    back = pg.evaluate(
        "() => { const b = XOLook.decode(XOLook.encode(XOLook.active().look));"
        " return [b.wChrome, b.wHead, b.wTitleFont, b.wInner, b.wScale]; }"
    )
    assert back == ["stripe", "slim", "num", "show", 120], back
    junk = pg.evaluate(
        """() => {
          const raw = { wChrome: 'neon', wHead: 7, wTitleFont: 'comic', wInner: null, wScale: 'big' };
          const bin = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(raw)));
          const code = 'XO2-' + btoa(bin).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
          const b = XOLook.decode(code);
          const hi = XOLook.decode('XO2-eyJ3U2NhbGUiOjkwMH0');
          return [b.wChrome, b.wHead, b.wTitleFont, b.wInner, b.wScale, hi.wScale];
        }"""
    )
    assert junk == ["card", "full", "head", "hide", 100, 600], junk
    # the controls in Appearance: Layout, Canvas widgets
    tab("layout")
    acc("canvas_widgets")
    pg.locator('[data-fk="wChrome:outline"]').click()
    assert pg.evaluate("XOLook.active().look.wChrome") == "outline"
    assert pg.evaluate(root_attr, "data-w-chrome") == "outline"
    pg.locator('[data-fk="cvNav:tabs"]').click()
    assert pg.evaluate("XOLook.active().look.cvNav") == "tabs"
    assert pg.evaluate("XOLook.decode('XO2-eyJjdk5hdiI6IndoZWVsIn0').cvNav") == "helm"
    pg.evaluate(
        "XOLook.change((s, l) => { Object.assign(l, { wChrome: 'card', wHead: 'full',"
        " wTitleFont: 'head', wInner: 'hide', cvNav: 'helm', wScale: 100 }); })"
    )
    # the dial ranges are four times what they were: the range input shows them, and a top value survives a reload
    tab("layout")
    acc("spacing_size")
    zr = pg.locator('[data-fk="d-zoom"]')
    assert (zr.get_attribute("min"), zr.get_attribute("max")) == ("25", "700")
    pg.locator('[data-fk="d-zoom-n"]').fill("700")
    pg.locator('[data-fk="d-zoom-n"]').press("Enter")
    pg.wait_for_function("XOLook.active().look.zoom === 700")
    acc("canvas_widgets")
    gr = pg.locator('[data-fk="d-wgap"]')
    assert (gr.get_attribute("min"), gr.get_attribute("max")) == ("0", "96")
    pg.evaluate("XOLook.change((s, lk) => { lk.zoom = 100; })")
    pg.locator('[data-fk="d-wgap-n"]').fill("96")
    pg.locator('[data-fk="d-wgap-n"]').press("Enter")
    pg.wait_for_function("XOLook.active().look.wGap === 96")
    pg.evaluate("XOLook.change((s, lk) => { lk.zoom = 700; })")
    pg.reload()
    pg.wait_for_selector(".dayline", state="attached")
    assert pg.evaluate("[XOLook.active().look.zoom, XOLook.active().look.wGap]") == [700, 96]
    pg.evaluate("XOLook.change((s, lk) => { lk.zoom = 100; lk.wGap = 8; })")
    # the letter spacing stepper of a text style: the negative minimum is four times lower, and the top is kept
    fresh()
    tab("text")
    acc("type")
    open_row("all")
    letter = pg.get_by_role(
        "textbox", name=f"{W('appearance.text_styles.all')}, {W('appearance.text_styles.cols.letter')}", exact=True
    )
    for want in (-0.12, 0.2):
        letter.fill(str(want))
        letter.blur()
        pg.wait_for_function(f"XOLook.active().look.lsShift === {want}")
    pg.reload()
    pg.wait_for_selector(".dayline", state="attached")
    assert pg.evaluate("XOLook.active().look.lsShift") == 0.2
    pg.evaluate("XOLook.change((s, lk) => { lk.lsShift = 0; })")
    # Colourful mode: the toggle sets the root attribute, the parts set their variables, and the look code carries it
    tab("theme")
    acc("colourful")
    assert pg.evaluate(root_attr, "data-colourful") == "off"
    pg.locator('[data-fk="cf-on"]').click()
    assert pg.evaluate("XOLook.active().look.colourful") is True
    assert pg.evaluate(root_attr, "data-colourful") == "on"
    assert pg.evaluate(root_attr, "data-cf-head") == "on" and pg.evaluate(root_attr, "data-cf-head-ink") == "paper"
    step_to('[data-fk="cf-head-mix"]', 40)
    assert pg.evaluate("XOLook.active().look.cf.head.mix") == 40
    assert pg.evaluate(css + "('--cf-head-mix')").strip() == "40"
    assert pg.evaluate(root_attr, "data-cf-head-ink") == "ink"
    step_to('[data-fk="cf-border-op"]', 60)
    assert pg.evaluate("XOLook.active().look.cf.border.op") == 60
    assert pg.evaluate(css + "('--cf-border-op')").strip() == "60"
    pg.locator('[data-fk="cf-border"]').click()
    assert pg.evaluate(root_attr, "data-cf-border") == "on"
    cf_code = pg.evaluate("XOLook.encode(XOLook.active().look)")
    got = pg.evaluate(
        "(c) => { const l = XOLook.decode(c); return [l.colourful, l.cf.head.mix, l.cf.border.on, l.cf.border.op]; }",
        cf_code,
    )
    assert got == [True, 40, True, 60], got
    clean = pg.evaluate(
        "XOLook.decode(XOLook.encode({ ...XOLook.defaultLook(), colourful: 'yes',"
        " cf: { head: { on: 1, mix: 999, op: 3 } } })).cf.head"
    )
    assert clean == {"on": True, "mix": 100, "op": 20}, clean
    pg.evaluate(
        "XOLook.change((s, l) => { l.colourful = false; l.cf = JSON.parse(JSON.stringify(XOLook.defaultLook().cf)); })"
    )
    assert pg.evaluate(root_attr, "data-colourful") == "off"
    # Month colours: a custom January colour reaches the root, the controls exist,
    # and the Diary draws a divider and a coloured day heading
    pg.evaluate("XOLook.change((s, l) => { l.months = { on: true, mode: 'custom', theme: '', custom: ['#ff0000'] }; })")
    fresh()
    tab("theme")
    acc("months")
    assert pg.locator('[data-fk="months-on"]').count() == 1
    assert pg.locator('[data-fk="months-mode:custom"]').count() == 1
    assert pg.locator('[data-fk="month-1"]').count() >= 1
    assert pg.evaluate(css + "('--month-1')").strip() == "#ff0000"
    assert "oklch" in pg.evaluate(css + "('--month-2')")
    pg.locator('[data-fk="months-mode:theme"]').click()
    pg.wait_for_selector('[data-fk="months-theme"]')
    assert pg.evaluate("XOLook.active().look.months.mode") == "theme"
    assert "oklch" in pg.evaluate(css + "('--month-1')")
    pg.evaluate("XOLook.change((s, l) => { l.months.on = false; })")
    assert pg.evaluate(css + "('--month-1')").strip() == ""
    pg.evaluate("XOLook.change((s, l) => { l.months = { on: true, mode: 'custom', theme: '', custom: ['#ff0000'] }; })")
    assert pg.evaluate(css + "('--month-1')").strip() == "#ff0000"
    bad = pg.evaluate(
        "XOLook.decode(XOLook.encode({ ...XOLook.defaultLook(),"
        " months: { on: 1, mode: 'x', theme: 5, custom: ['red', '#ABCDEF'] } })).months"
    )
    assert bad == {"on": True, "mode": "seasonal", "theme": "", "custom": ["", "#abcdef"]}, bad
    pg.evaluate(
        "(async () => { const t = new Date();"
        " const day = (n) => { const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + n);"
        " return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-'"
        " + String(d.getDate()).padStart(2, '0'); };"
        " let i = 0; for (const n of [1, 40, 75]) { await fetch('/api/items/e2e-month-' + (i++), { method: 'PUT',"
        " headers: { 'Content-Type': 'application/json', 'X-XO': '1' },"
        " body: JSON.stringify({ kind: 'appointment', day: day(n), payload: { title: 'Month colour check',"
        " date: day(n), time: '10:00' } }) }); } })()"
    )
    pg.goto(BASE + "/#/diary")
    pg.reload()
    pg.wait_for_selector(".month-divider", state="attached")
    assert pg.locator(".month-divider").count() >= 1
    left = pg.evaluate(
        "(() => { const el = document.querySelector("
        '\'.diary-fold[style*="--mc"] > summary, .group[style*="--mc"] > h2\');'
        " return parseFloat(getComputedStyle(el).borderLeftWidth); })()"
    )
    assert left > 0, left
    pg.evaluate(
        "Promise.all([0, 1, 2].map((i) => fetch('/api/items/e2e-month-' + i,"
        " { method: 'DELETE', headers: { 'X-XO': '1' } })))"
    )
    pg.evaluate("XOLook.change((s, l) => { l.months = { on: true, mode: 'seasonal', theme: '', custom: [] }; })")
    fresh()
    # Identity colours: a screen's heading takes a rule in its module colour; off, the rule is gone.
    border = "(() => parseFloat(getComputedStyle(document.querySelector('.page-head')).borderBottomWidth))()"
    pg.evaluate("XOLook.change((s, l) => { l.identOn = { head: true, blocks: true, widgets: true }; })")
    pg.goto(BASE + "/#/tasks")
    pg.wait_for_selector(".page-head")
    assert pg.evaluate(root_attr, "data-ident-head") == "on"
    assert pg.evaluate(border) > 0
    pg.evaluate("XOLook.change((s, l) => { l.identOn.head = false; })")
    assert pg.evaluate(root_attr, "data-ident-head") == "off"
    assert pg.evaluate(border) == 0
    fresh()
    tab("screens")
    acc("identity")
    assert pg.locator('[data-fk="ident-head"]').count() == 1
    assert pg.locator('[data-fk="ident-blocks"]').count() == 1
    assert pg.locator('[data-fk="ident-widgets"]').count() == 1
    pg.evaluate("XOLook.change((s, l) => { l.identOn = { head: true, blocks: true, widgets: true }; })")
    # Chips: their own look apart from buttons (style), and a hue per kind (colour).
    # The samples live in Appearance, Layout, Chips.
    tab("layout")
    acc("chips")
    assert pg.evaluate(root_attr, "data-chip-style") == "soft" and pg.evaluate(root_attr, "data-chip-colour") == "off"
    assert (
        pg.locator('[data-fk="chip-style:soft"]').count() == 1
        and pg.locator('[data-fk="chip-style:pill"]').count() == 1
    )
    pg.locator('[data-fk="chip-style:dot"]').click()
    assert pg.evaluate(root_attr, "data-chip-style") == "dot"
    assert pg.evaluate("XOLook.active().look.chips.style") == "dot"
    pg.locator('[data-fk="chip-colour"]').click()
    assert pg.evaluate(root_attr, "data-chip-colour") == "on"
    chips_code = pg.evaluate("XOLook.encode(XOLook.active().look)")
    assert pg.evaluate("(c) => XOLook.decode(c).chips", chips_code) == {"style": "dot", "colour": True}
    junk = pg.evaluate(
        "XOLook.decode(XOLook.encode({ ...XOLook.defaultLook(), chips: { style: 'wild', colour: 'yes' } })).chips"
    )
    assert junk == {"style": "soft", "colour": False}, junk
    pg.evaluate("XOLook.change((s, l) => { l.chips = { style: 'soft', colour: false }; })")
    CHIPS = """async () => {
      const ui = await import('/js/ui.js');
      const host = document.createElement('div');
      host.id = 'chip-host';
      const row = (id, chips) => {
        const d = document.createElement('div'); d.id = id; d.className = 'chips'; d.append(...chips); return d;
      };
      host.append(
        ui.button('Plain button', { onclick: () => {} }),
        row('r-tag', [ui.chip('Tag one', { kind: 'tag' }), ui.chip('Tag two', { kind: 'tag' })]),
        row('r-tag-on', [ui.chip('Tag chosen', { kind: 'tag', pressed: true })]),
        row('r-place-on', [ui.chip('Place chosen', { kind: 'place', pressed: true })]),
        row('r-prio', [ui.chip('High', { kind: 'prio', pressed: true, 'data-prio': 'high' })]),
      );
      document.body.append(host);
      return true;
    }"""
    HUE = """(sel) => {
      const bg = getComputedStyle(document.querySelector(sel)).backgroundColor;
      const ok = bg.match(/oklch\\(\\s*[\\d.]+%?\\s+[\\d.]+\\s+([\\d.]+)/);
      if (ok) return parseFloat(ok[1]);
      const c = document.createElement('canvas'); c.width = c.height = 1;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.fillStyle = getComputedStyle(document.querySelector(sel)).backgroundColor; x.fillRect(0, 0, 1, 1);
      const [r, g, b] = x.getImageData(0, 0, 1, 1).data.map((v) => v / 255);
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      if (!d) return -1;
      const hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return (hh * 60 + 360) % 360;
    }"""
    BG = "(sel) => getComputedStyle(document.querySelector(sel)).backgroundColor"
    assert pg.evaluate(CHIPS)
    unpressed = "#r-tag .chip:first-child"
    assert pg.evaluate("(s) => getComputedStyle(document.querySelector(s)).borderTopWidth", unpressed) == "0px"
    assert pg.evaluate(BG, unpressed) != pg.evaluate(BG, "#chip-host > button")
    assert pg.locator("#r-tag-on .chip .chip-tick").count() == 1 and pg.locator(f"{unpressed} .chip-tick").count() == 0
    pg.evaluate("XOLook.change((s, l) => { l.chips.style = 'dot'; })")
    assert pg.evaluate("(s) => getComputedStyle(document.querySelector(s)).borderTopStyle", unpressed) == "dashed"
    pg.evaluate("XOLook.change((s, l) => { l.chips.style = 'soft'; })")
    off_bgs = pg.evaluate(
        "['#r-tag .chip:first-child', '#r-tag .chip:last-child']"
        ".map((s) => getComputedStyle(document.querySelector(s)).backgroundColor)"
    )
    pg.evaluate("XOLook.change((s, l) => { l.chips.colour = true; })")
    on_bgs = pg.evaluate(
        "['#r-tag .chip:first-child', '#r-tag .chip:last-child']"
        ".map((s) => getComputedStyle(document.querySelector(s)).backgroundColor)"
    )
    assert on_bgs[0] != on_bgs[1], f"neighbouring chips share a tint: {on_bgs}"
    assert on_bgs != off_bgs
    h_tag, h_place, h_high = (pg.evaluate(HUE, f"{r} .chip") for r in ("#r-tag-on", "#r-place-on", "#r-prio"))
    gap = min(abs(h_tag - h_place), 360 - abs(h_tag - h_place))
    assert gap > 40, f"tag {h_tag} and place {h_place} hues too close"
    assert h_high <= 30 or h_high >= 340, f"High priority left the red family: {h_high}"
    pg.evaluate("document.getElementById('chip-host').remove()")
    pg.evaluate("XOLook.change((s, l) => { l.chips = { style: 'soft', colour: false }; })")
    # the opening screen pref is cleaned and set in Appearance, Screens
    assert pg.evaluate("XOLook.state.prefs.start") == "auto"
    tab("screens")
    pg.locator('[data-fk="start:canvas"]').click()
    assert pg.evaluate("XOLook.state.prefs.start") == "canvas"
    pg.evaluate("XOLook.change((s) => { s.prefs.start = 'sideways'; })")
    assert pg.evaluate("XOLook.state.prefs.start") == "auto"
    # the control in Appearance sets it
    tab("effects")
    # Where messages appear: nine places; Middle left sits on the left edge, mid-height
    acc("messages")
    assert pg.evaluate("XOLook.state.prefs.toastAt") == "bottom-center"
    pg.locator('[data-fk="p-toast-at-middle-left"]').first.click()
    assert pg.evaluate("XOLook.state.prefs.toastAt") == "middle-left"
    pg.evaluate("XOLook.change((s) => { s.prefs.toastAt = 'sideways'; })")
    assert pg.evaluate("XOLook.state.prefs.toastAt") == "bottom-center"
    pg.evaluate("XOLook.change((s) => { s.prefs.toastAt = 'top'; })")
    assert pg.evaluate("XOLook.state.prefs.toastAt") == "top-center"
    pg.evaluate("XOLook.change((s) => { s.prefs.toastAt = 'bottom'; })")
    assert pg.evaluate("XOLook.state.prefs.toastAt") == "bottom-center"
    pg.evaluate("XOLook.change((s) => { s.prefs.toastAt = 'middle-left'; })")
    pg.evaluate("import('/js/notices.js').then((m) => m.notify('Placement check', { kind: 'done', cat: 'general' }))")
    box = pg.locator("#toasts .xo-toast", has_text="Placement check").bounding_box()
    vp = pg.viewport_size
    assert box["x"] < 40 and abs(box["y"] + box["height"] / 2 - vp["height"] / 2) < 40, (box, vp)
    # a Warning background with alpha, and a different icon for Tasks
    pg.evaluate(
        "XOLook.change((s, l) => { l.toast.kinds.warn = { bg: '#00ff0080', ink: '' }; l.toast.icons.tasks "
        "= 'tabler/star'; })"
    )
    pg.evaluate(
        "import('/js/notices.js').then((m) => { m.notify('Warn check', { kind: 'warn', cat: 'general' }); "
        "m.notify('Tasks check', { kind: 'info', cat: 'tasks' }); })"
    )
    bg = pg.locator("#toasts .xo-toast.warn", has_text="Warn check").evaluate(
        "(e) => getComputedStyle(e).backgroundColor"
    )
    alpha = float(bg.split(",")[-1].strip(" )")) if bg.startswith("rgba") else 1.0
    assert abs(alpha - 0.5) < 0.02, bg
    assert (
        pg.evaluate("document.querySelector('#toasts .xo-toast[data-cat=tasks] .xo-toast-icon .ico').dataset.icon")
        == "tabler/star"
    )
    assert pg.evaluate("XOLook.active().look.toast.icons.tasks") == "tabler/star"
    # message shadow: Glow with size 24 puts a 24px blur in the box-shadow; the sample button fires a toast
    vp0 = pg.viewport_size
    pg.set_viewport_size({"width": 1280, "height": 800})
    pg.evaluate(
        "XOLook.change((s, l) => { l.toast.shadow = 'glow'; l.toast.lift = 24; s.prefs.toastAt = 'bottom-center'; })"
    )
    assert pg.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--toast-pad').trim()") == "1"
    pg.locator('[data-fk="toast-sample"]').first.click()
    glow = pg.locator("#toasts .xo-toast").last
    expect(glow).to_be_visible()
    assert "24px" in glow.evaluate("(e) => getComputedStyle(e).boxShadow")
    pg.wait_for_timeout(300)
    pg.screenshot(path=SHOTS / "toast-glow.png")
    pg.evaluate("XOLook.change((s, l) => { l.toast.shadow = 'none'; })")
    assert pg.evaluate("getComputedStyle(document.querySelector('#toasts .xo-toast')).boxShadow") == "none"
    # popover blur and dialog opacity and blur
    pg.evaluate("XOLook.change((s, l) => { l.pop.blur = 10; l.dlg.op = 60; l.dlg.blur = 14; })")
    popfilter = pg.evaluate(
        "(() => { const d = document.createElement('dialog'); d.className = 'xo-pop'; "
        "d.setAttribute('open', ''); document.body.append(d); const c = "
        "getComputedStyle(d).backdropFilter; d.remove(); return c; })()"
    )
    assert "blur(10px)" in popfilter, popfilter
    tab("share")
    pg.locator('[data-fk="reset-all"]').click()
    expect(pg.locator("dialog[open]")).to_have_count(1)
    dstyle = pg.locator("dialog[open]").evaluate(
        "(e) => { const c = getComputedStyle(e); return [c.backdropFilter, c.backgroundColor]; }"
    )
    assert "blur(14px)" in dstyle[0], dstyle
    dm = re.search(r"/\s*([0-9.]+)\)", dstyle[1])
    assert dm and float(dm.group(1)) < 1, dstyle
    pg.screenshot(path=SHOTS / "dialog-blur.png")
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog[open]")).to_have_count(0)
    pg.evaluate("XOLook.change((s, l) => { l.pop.blur = 0; l.dlg = { op: 100, blur: 0 }; })")
    pg.set_viewport_size(vp0)
    tab("effects")
    pg.evaluate(
        "XOLook.change((s, l) => { l.toast = { w: 100, fs: 100, op: 100, kinds: {}, icons: {} }; "
        "s.prefs.toastAt = 'bottom-center'; })"
    )
    pg.locator('[data-fk="motion:full"]').click()
    assert pg.evaluate("XOLook.active().look.motion") == "full" and pg.evaluate(motion) == "full"
    # a dialog fades and rises in with Full, and runs no animation at all with Reduce
    tab("share")
    pg.locator('[data-fk="reset-all"]').click()
    expect(pg.locator("dialog[open]")).to_have_count(1)
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog[open]")).to_have_count(0)
    n_full = pg.evaluate(
        "() => { document.querySelector('[data-fk=\"reset-all\"]').click();"
        " return document.querySelector('dialog[open]').getAnimations().length; }"
    )
    assert n_full >= 1, n_full
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog[open]")).to_have_count(0)
    pg.evaluate("XOLook.change((s, l) => { l.motion = 'reduce'; })")
    pg.locator('[data-fk="reset-all"]').click()
    expect(pg.locator("dialog[open]")).to_have_count(1)
    assert pg.evaluate("document.getAnimations().length") == 0, pg.evaluate(
        "document.getAnimations().map(a => a.animationName)"
    )
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog[open]")).to_have_count(0)
    pg.emulate_media(reduced_motion="no-preference")
    pg.evaluate("XOLook.change((s, l) => { l.motion = 'system'; l.pattern.kind = 'none'; })")
    # reset everything through the confirm dialog; the view goes back to Standard
    tab("share")
    pg.locator('[data-fk="reset-all"]').click()
    pg.locator('[data-fk="reset-confirm"]').click()
    expect(pg.locator("dialog[open]")).to_have_count(0)
    assert pg.evaluate("XOLook.prefs.view") == "standard"
    tab("text")
    expect(pg.locator("#acc-type")).to_have_count(0)
    # body text is 13 px on a desktop at base auto, and 16 px at phone width
    pg.set_viewport_size({"width": 1280, "height": 900})
    assert pg.evaluate("getComputedStyle(document.body).fontSize") == "13px"
    # one-time move of a saved look onto Design 2: Ink, the new fonts, fluid off, auto base; other settings are kept
    pg.evaluate(
        """() => {
          const f = XOLook.colourOf('foliage');
          localStorage.setItem('xo-look', JSON.stringify({ v: 1, base: { theme: 'foliage', c: f, body: 'atkinson',
            head: 'same', fluid: 'on', size: 100 }, prefs: { clock24: true } }));
        }"""
    )
    pg.reload()
    pg.wait_for_selector(".dayline", state="attached")
    st = pg.evaluate("JSON.parse(localStorage.getItem('xo-look'))")
    assert st["v"] == 4 and st["prefs"]["clock24"] is True and st["base"]["space"] == 0.8, st
    assert st["base"]["theme"] == "ink" and st["base"]["body"] == "gsflex" and st["base"]["head"] == "intertight", st
    assert st["base"]["fluid"] == "off" and st["base"]["base"] is None, st
    assert pg.evaluate("document.documentElement.dataset.fluid") == "off"
    # D-53: a v2 look with the old default spacing 1 moves to 0.8 once; the theme is untouched; other spacing stays
    for old, want in ((1, 0.8), (1.2, 1.2)):
        pg.evaluate(
            "(sp) => localStorage.setItem('xo-look', JSON.stringify("
            "{ v: 2, base: { theme: 'foliage', c: XOLook.colourOf('foliage'), space: sp } }))",
            old,
        )
        pg.reload()
        pg.wait_for_selector(".dayline", state="attached")
        st = pg.evaluate("JSON.parse(localStorage.getItem('xo-look'))")
        assert st["v"] == 4 and st["base"]["space"] == want and st["base"]["theme"] == "foliage", st
        assert pg.evaluate("XOLook.active().look.space") == want
    # a look code with space 1 keeps it
    assert pg.evaluate("XOLook.decode(XOLook.encode({ ...XOLook.defaultLook(), space: 1 })).space") == 1
    # picking Foliage afterwards stays Foliage through a reload (the move runs once)
    fresh()
    tab("theme")
    pg.locator('[data-fk="theme:foliage"]').click()
    pg.reload()
    pg.wait_for_selector(".look-screen")
    assert pg.evaluate("JSON.parse(localStorage.getItem('xo-look')).base.theme") == "foliage"
    # an old percent size converts to a base size, and fluid on at 5120 wide grows the root to about 19.5 px
    assert pg.evaluate("XOLook.decode(XOLook.encode({ ...XOLook.defaultLook(), size: 114 })).base") == 15
    pg.evaluate("XOLook.change((s, l) => { l.fluid = 'on'; l.base = null; })")
    pg.set_viewport_size({"width": 5120, "height": 1400})
    root_5k = pg.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)")
    assert abs(root_5k - 19.5) < 0.6, root_5k
    pg.set_viewport_size({"width": 1280, "height": 900})
    # no stray "false" text node on the Theme tab, and each preview text role is listed once
    fresh()
    tab("theme")
    stray = pg.evaluate(
        "() => { const w = document.createTreeWalker(document.querySelector('.look-screen'), NodeFilter.SHOW_TEXT);"
        " const bad = [];"
        " while (w.nextNode()) { if (w.currentNode.nodeValue.trim() === 'false') bad.push(1); }"
        " return bad.length; }"
    )
    assert stray == 0, stray
    roles = pg.evaluate("[...document.querySelectorAll('.pv-role')].map((e) => e.textContent.trim())")
    assert roles and len(roles) == len(set(roles)), roles
    # SVG.js and its draw plugin load from /vendor/svgjs/ on demand
    svg_ok = pg.evaluate(
        "async () => { const { loadSvgDraw } = await import('/js/svgdraw.js'); await loadSvgDraw();"
        " return [typeof SVG, typeof SVG().draw]; }"
    )
    assert svg_ok == ["function", "function"], svg_ok
    # a rich tooltip opens above the pointer, at least the gap clear of it
    pg.set_viewport_size({"width": 1280, "height": 900})
    fresh()
    pg.evaluate(
        "document.body.insertAdjacentHTML('beforeend', '<button id=tip-probe data-tip-title=Probe"
        ' data-tip="Probe help" style="position:fixed;left:400px;top:400px;'
        "width:80px;height:30px;z-index:50\">x</button>')"
    )
    pg.mouse.move(300, 300)
    pg.mouse.move(440, 415)
    pg.wait_for_selector(".xo-tip.on", timeout=3000)
    pg.wait_for_timeout(600)
    tipbox = pg.locator(".xo-tip.on").bounding_box()
    assert tipbox["y"] + tipbox["height"] <= 415 - 16 + 0.5, tipbox
    pg.screenshot(path=SHOTS / "tip-pointer.png")
    # the tooltip delay dial: 0 shows the tip at once
    pg.evaluate("XOLook.change((s) => { s.prefs.tipDelay = 0; })")
    pg.mouse.move(300, 300)
    pg.wait_for_selector(".xo-tip.on", state="detached", timeout=3000)
    pg.mouse.move(440, 415)
    pg.wait_for_selector(".xo-tip.on", timeout=300)
    pg.reload()
    pg.wait_for_selector(".dayline", state="attached")
    assert pg.evaluate("XOLook.prefs.tipDelay") == 0
    pg.evaluate("XOLook.change((s) => { s.prefs.tipDelay = 450; })")
    # the Tasks entry icon is changed through the picker and survives a reload
    fresh()
    tab("screens")
    acc("icons")
    task_btn = pg.locator('[data-fk="icon-k-task"]')
    task_btn.scroll_into_view_if_needed()
    task_btn.click()
    pg.locator(".icon-pop #ip-search").fill("star")
    pg.locator(".icon-pop .ip-grid [data-name='star']").first.click()
    pg.keyboard.press("Escape")
    assert pg.evaluate("XOLook.prefs.icons['k:task']").endswith("star")
    pg.reload()
    pg.wait_for_selector('.look-screen[data-fonts="ready"]')
    tab("screens")
    acc("icons")
    assert pg.evaluate("XOLook.prefs.icons['k:task']").endswith("star")
    assert pg.locator('[data-fk="icon-k-task"] .ico').first.get_attribute("data-icon").endswith("star")
    pg.evaluate("XOLook.change((s) => { const n = { ...s.prefs.icons }; delete n['k:task']; s.prefs.icons = n; })")
    # a Phosphor weight suffix draws the side bar icon, and the picker offers the six weights for a Phosphor icon
    pg.evaluate("XOLook.change((s) => { s.prefs.icons = { ...s.prefs.icons, today: 'house:bold' }; })")
    pg.reload()
    pg.wait_for_selector('[data-nav="today"] .ico svg')
    assert pg.locator('[data-nav="today"] .ico').first.get_attribute("data-icon") == "house:bold"
    fresh()
    tab("screens")
    acc("icons")
    pg.locator('[data-fk="icon-today"]').scroll_into_view_if_needed()
    pg.locator('[data-fk="icon-today"]').click()
    pg.wait_for_selector(".icon-pop .ip-grid .ip-cell")
    assert pg.locator('.icon-pop [data-fk="ip-weight"]').count() == 1
    assert pg.locator('.icon-pop [data-fk="ip-weight"]').get_by_role("radio").count() == 6
    pg.get_by_role("radio", name=W("icons.weights.thin"), exact=True).check(force=True)
    assert pg.evaluate("XOLook.prefs.icons.today") == "house:thin"
    pg.keyboard.press("Escape")
    pg.evaluate("XOLook.change((s) => { const n = { ...s.prefs.icons }; delete n.today; s.prefs.icons = n; })")
    # shortcuts are drawn as keycaps (rounded rectangles, one per key), not circles, in every kit
    for width, name in ((1280, "keys-1280"), (390, "keys-390")):
        pg.set_viewport_size({"width": width, "height": 900})
        pg.goto(BASE + "/#/settings")
        pg.reload()
        pg.wait_for_selector("h1")
        if width >= 1000:
            pg.wait_for_selector(".settings-cols", timeout=20000)
            pg.get_by_role("treeitem", name=W("settings.keys.heading"), exact=True).locator("> .tree-row").click()
        else:
            pg.locator("#s-settings-node").select_option(label=W("settings.keys.heading"))
        pg.wait_for_selector(".keys-table .xo-kbd")
        ctrl_k = pg.locator(".keys-table tr", has=pg.locator(".xo-kbd", has_text=re.compile(r"^Ctrl$"))).filter(
            has=pg.locator(".xo-kbd", has_text=re.compile(r"^K$"))
        )
        assert ctrl_k.first.locator(".xo-kbd").count() == 2, "Ctrl+K is two keycaps"
        slash = pg.locator(".keys-table .xo-kbd", has_text=re.compile(r"^/$")).first
        radius = pg.evaluate("e => parseFloat(getComputedStyle(e).borderTopLeftRadius)", slash.element_handle())
        assert radius < 8, radius
        pg.locator(".keys-table").screenshot(path=SHOTS / f"{name}.png")
    # a Today heading pattern replaces the long date; an empty one brings the built-in wording back
    pg.set_viewport_size({"width": 1280, "height": 900})
    pg.goto(BASE + "/#/today")
    pg.wait_for_selector("h1")
    pg.evaluate("XOLook.change((s) => { s.prefs.dateLines = { ...s.prefs.dateLines, today: '%Y-%m-%d' }; })")
    expect(pg.locator(".page-head h1").first).to_have_text(re.compile(r"^\d{4}-\d{2}-\d{2}$"))
    pg.evaluate("XOLook.change((s) => { s.prefs.dateLines = { today: '', diary: '', due: '', mark: '' }; })")
    expect(pg.locator(".page-head h1").first).not_to_have_text(re.compile(r"^\d{4}-\d{2}-\d{2}$"))
    print("date lines ok")
    # edit forms open in the page on a wide window, and in a popover when the look says so or the window is narrower
    probe = """async () => {
      const u = await import('/js/util.js');
      u.openForm({ title: 'Detail probe', fields: [{ name: 'a', label: 'Probe field', type: 'text' }], onSave() {} });
    }"""
    pg.set_viewport_size({"width": 1920, "height": 1080})
    pg.goto(BASE + "/#/tasks")
    pg.wait_for_selector("h1")
    pg.evaluate(probe)
    expect(pg.locator("#detail dialog.xo-detail[open]")).to_be_visible()
    expect(pg.locator("dialog.xo-pop[open]")).to_have_count(0)
    assert pg.evaluate("document.documentElement.dataset.detail !== undefined")
    pg.locator("#detail").get_by_role("button", name=W("common.cancel")).click()
    expect(pg.locator("#detail dialog")).to_have_count(0)
    assert pg.evaluate("document.documentElement.dataset.detail === undefined")
    pg.goto(BASE + "/#/appearance")
    pg.wait_for_selector('.look-screen[data-fonts="ready"]')
    tab("layout")
    pg.locator('[data-fk="formAt:popover"]').click()
    assert pg.evaluate("XOLook.active().look.formAt") == "popover"
    pg.goto(BASE + "/#/tasks")
    pg.wait_for_selector("h1")
    pg.evaluate(probe)
    expect(pg.locator("dialog.xo-pop[open]")).to_have_count(1)
    expect(pg.locator("#detail dialog")).to_have_count(0)
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog.xo-pop[open]")).to_have_count(0)
    pg.evaluate("XOLook.change((s, l) => { l.formAt = 'page'; })")
    pg.set_viewport_size({"width": 1100, "height": 900})
    pg.evaluate(probe)
    expect(pg.locator("dialog.xo-pop[open]")).to_have_count(1)
    expect(pg.locator("#detail dialog")).to_have_count(0)
    pg.keyboard.press("Escape")
    expect(pg.locator("dialog.xo-pop[open]")).to_have_count(0)
    assert pg.evaluate("XOLook.decode(XOLook.encode(XOLook.active().look)).formAt") in ("page", "popover")
    print("detail column ok")

    # greeting name: a fresh device greets by the default name; a blank saved name is filled once, then stays blank
    def signed_in(init=None, vp=(412, 880)):
        c = b.new_context(viewport={"width": vp[0], "height": vp[1]}, timezone_id="Australia/Perth", locale="en-AU")
        c.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
        if init:
            c.add_init_script(init)
        q = c.new_page()
        q.on("pageerror", lambda e: errs.append(str(e)))
        q.goto(BASE)
        q.fill("#a-name", "tester")
        q.fill("#a-pass", "orbit-walnut-ferry-linen-42")
        q.get_by_role("button", name=W("common.sign_in")).click()
        q.wait_for_selector(".dayline", timeout=20000)
        return c, q

    def screens_tab(q):
        disc = q.locator("#acc-sections")
        if disc.count() and disc.get_attribute("open") is None:
            disc.locator("summary").click()
        q.locator('[data-fk="tab-screens"]').click()

    def greeting_of(q):
        part = q.evaluate(
            "(() => { const h = new Date().getHours();"
            " return h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'; })()"
        )
        return W("today.greeting." + part, name=W("appearance.behaviour.call_me_placeholder"))

    c1, q1 = signed_in()
    expect(q1.locator("p.greet").first).to_have_text(greeting_of(q1))
    q1.goto(BASE + "/#/appearance")
    q1.wait_for_selector('.look-screen[data-fonts="ready"]')
    screens_tab(q1)
    expect(q1.locator('[data-fk="p-call"]')).to_have_value(W("appearance.behaviour.call_me_placeholder"))
    c1.close()
    seed = (
        "if (!sessionStorage.getItem('xo-seeded')) { sessionStorage.setItem('xo-seeded', '1');"
        " localStorage.setItem('xo-look', JSON.stringify({ v: 3, base: {}, prefs: { callMe: '' } })); }"
    )
    c2, q2 = signed_in(seed)
    q2.goto(BASE + "/#/appearance")
    q2.wait_for_selector('.look-screen[data-fonts="ready"]')
    screens_tab(q2)
    expect(q2.locator('[data-fk="p-call"]')).to_have_value(W("appearance.behaviour.call_me_placeholder"))
    assert q2.evaluate("JSON.parse(localStorage.getItem('xo-look')).v") == 4
    q2.locator('[data-fk="p-call"]').fill("")
    q2.locator('[data-fk="p-call"]').press("Tab")
    q2.wait_for_function("JSON.parse(localStorage.getItem('xo-look')).prefs.callMe === ''")
    q2.reload()
    q2.wait_for_selector('.look-screen[data-fonts="ready"]')
    screens_tab(q2)
    expect(q2.locator('[data-fk="p-call"]')).to_have_value("")
    c2.close()
    print("greeting default ok")

    # a look change keeps the reader's place: scroll and focus survive the rebuild
    def place_check(q, scroller, label):
        top_js = f"(() => {{ const s = {scroller}; return s ? s.scrollTop : window.scrollY; }})()"
        fk_js = "document.activeElement?.closest?.('[data-fk]')?.dataset.fk || null"

        def settle():
            q.evaluate(
                "new Promise((r) => requestAnimationFrame(() =>"
                " requestAnimationFrame(() => document.fonts.ready.then(r))))"
            )
            q.wait_for_timeout(400)

        def centre(sel):
            q.locator(sel).evaluate("(e) => e.scrollIntoView({ block: 'center' })")
            q.wait_for_timeout(200)

        def held(top0, fk, what):
            settle()
            top1 = q.evaluate(top_js)
            assert abs(top1 - top0) <= 4, (label, what, "scroll", top0, top1)
            assert q.evaluate(fk_js) == fk, (label, what, "focus", q.evaluate(fk_js), fk)

        call = q.locator('[data-fk="p-call"]')
        original = call.input_value()
        centre('[data-fk="p-call"]')
        call.fill("Zed")
        call.press("Tab")
        fk = q.evaluate(fk_js)
        assert fk and fk != "p-call", (label, "tab moved focus", fk)
        top0 = q.evaluate(top_js)
        held(top0, fk, "p-call then Tab")
        q.locator('[data-fk="p-call"]').fill(original)
        q.locator('[data-fk="p-call"]').press("Tab")
        settle()
        # the first switch below p-call (its fold opened first)
        sw = q.evaluate(
            "(() => { const c = document.querySelector('[data-fk=\"p-call\"]');"
            " const all = [...document.querySelectorAll('input[role=switch], wa-switch')]"
            ".filter((e) => c.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING);"
            " const e = all[0]; const d = e.closest('details'); if (d) d.open = true;"
            " return e.dataset.fk; })()"
        )
        assert sw, (label, "a switch below p-call has a focus key")
        q.wait_for_timeout(300)
        centre(f'[data-fk="{sw}"]')
        top0 = q.evaluate(top_js)
        q.locator(f'[data-fk="{sw}"]').click()
        held(top0, sw, "switch")
        q.locator(f'[data-fk="{sw}"]').click()
        settle()
        # a Spacing preset chip in Layout (Advanced view)
        q.locator('[data-fk="view:advanced"]').click()
        settle()
        disc = q.locator("#acc-sections")
        if disc.count() and disc.get_attribute("open") is None:
            disc.locator("summary").click()
        q.locator('[data-fk="tab-layout"]').click()
        acc_sp = q.locator("#acc-spacing_size")
        if acc_sp.get_attribute("open") is None:
            acc_sp.locator("summary").click()
        q.wait_for_timeout(300)
        centre('[data-fk="d-space-preset-2"]')
        top0 = q.evaluate(top_js)
        q.locator('[data-fk="d-space-preset-2"]').click()
        held(top0, "d-space-preset-2", "spacing preset")
        q.locator('[data-fk="d-space-preset-1"]').click()
        settle()
        q.locator('[data-fk="view:standard"]').click()
        settle()
        print("place kept ok", label)

    for vp in ((1280, 900), (390, 844)):
        cp, qp = signed_in(vp=vp)
        qp.goto(BASE + "/#/appearance")
        qp.wait_for_selector('.look-screen[data-fonts="ready"]')
        screens_tab(qp)
        place_check(qp, "null", f"page {vp[0]}")
        cp.close()
    # Button dials: height and padding change the button, not its text size; touch keeps at least 2.5rem
    probe_js = """() => {
        document.querySelectorAll('.btn-probe').forEach((e) => e.remove());
        const out = {};
        for (const cls of ['primary', 'small']) {
            const el = document.createElement('button');
            el.className = cls + ' btn-probe'; el.textContent = 'Probe';
            document.body.appendChild(el);
            const cs = getComputedStyle(el);
            out[cls] = { h: el.getBoundingClientRect().height, pad: parseFloat(cs.paddingLeft), fs: cs.fontSize };
        }
        out.root = parseFloat(getComputedStyle(document.documentElement).fontSize);
        document.querySelectorAll('.btn-probe').forEach((e) => e.remove());
        return out;
    }"""
    fresh()
    tab("layout")
    acc("spacing_size")
    before = pg.evaluate(probe_js)
    step_to("#d-btnh", 2)
    pg.wait_for_function("XOLook.active().look.btnH === 2")
    after = pg.evaluate(probe_js)
    assert abs(after["small"]["h"] - 2 * after["root"]) <= 1, after
    assert after["primary"]["h"] <= before["primary"]["h"] and after["primary"]["h"] >= 2.25 * after["root"] - 1, after
    assert after["small"]["fs"] == before["small"]["fs"] and after["primary"]["fs"] == before["primary"]["fs"]
    step_to("#d-btnpad", 50)
    pg.wait_for_function("XOLook.active().look.btnPad === 0.5")
    half = pg.evaluate(probe_js)
    assert abs(half["primary"]["pad"] - before["primary"]["pad"] / 2) <= 1, (before, half)
    assert abs(half["small"]["pad"] - before["small"]["pad"] / 2) <= 1, (before, half)
    saved_look = pg.evaluate("localStorage.getItem('xo-look')")
    tc = b.new_context(
        viewport={"width": 412, "height": 880},
        has_touch=True,
        is_mobile=True,
        timezone_id="Australia/Perth",
        locale="en-AU",
    )
    tc.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    tc.add_init_script(f"localStorage.setItem('xo-look', {json.dumps(saved_look)})")
    tp = tc.new_page()
    tp.on("pageerror", lambda e: errs.append(str(e)))
    tp.goto(BASE)
    tp.fill("#a-name", "tester")
    tp.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    tp.get_by_role("button", name=W("common.sign_in")).click()
    tp.wait_for_selector(".dayline", timeout=20000)
    assert tp.evaluate("XOLook.active().look.btnH") == 2
    touch = tp.evaluate(probe_js)
    assert touch["small"]["h"] >= 2.5 * touch["root"] - 0.5, touch
    assert touch["primary"]["h"] >= 2.5 * touch["root"] - 0.5, touch
    tc.close()
    pg.evaluate("XOLook.change((s, l) => { Object.assign(l, { btnPad: 1, btnH: 2.5, btnGap: 1 }); })")
    pg.wait_for_function("XOLook.active().look.btnH === 2.5")
    print("button dials ok")
    b.close()
print("errors:", errs or "none")
assert not errs
print("LOOK OK")
