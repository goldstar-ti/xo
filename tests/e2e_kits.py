"""Browser smoke test for the component kits, served locally.

Loads Web Awesome through static/js/kit.js, renders a button and an icon, and
checks that the daisyUI "xo" theme maps onto the XO tokens. Then builds every
static/js/ui.js control under each kit (xo, daisy, wa) and checks the value,
checked state and click events behave the same. Fails on any console error and
on any request that leaves the app's origin.

Usage: python tests/e2e_kits.py http://localhost:8000
"""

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

with sync_playwright() as p:
    chrome = os.environ.get("XO_CHROME", "/usr/bin/google-chrome")
    browser = p.chromium.launch(executable_path=chrome or None, args=["--no-sandbox"])
    page = browser.new_page()
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "401" not in m.text else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on(
        "request",
        lambda r: (
            offsite.append(r.url)
            if urlparse(r.url).netloc not in (ORIGIN, "") and not r.url.startswith("data:")
            else None
        ),
    )
    fonts_ok = {}
    page.on(
        "response",
        lambda r: (
            fonts_ok.update({r.url.rsplit("/", 1)[-1]: r.status})
            if r.url.endswith(("/fonts/google-sans-flex.woff2", "/fonts/inter-tight.woff2"))
            else None
        ),
    )
    page.goto(BASE)
    page.wait_for_load_state("load")
    page.evaluate("document.fonts.load('400 16px \"Google Sans Flex\"')")
    page.evaluate("document.fonts.load('600 16px \"Inter Tight\"')")
    page.wait_for_timeout(300)

    result = page.evaluate(
        """async () => {
          const { loadWebAwesome } = await import('/js/kit.js');
          await loadWebAwesome();
          const host = document.createElement('div');
          host.innerHTML = '<wa-button variant="brand">Save</wa-button> <wa-icon name="check"></wa-icon>'
            + ' <wa-icon name="calendar" variant="regular"></wa-icon>';
          document.body.append(host);
          await Promise.all(['wa-button', 'wa-icon'].map((t) => customElements.whenDefined(t)));
          const icons = [...host.querySelectorAll('wa-icon')];
          for (let i = 0; i < 50 && !icons.every((el) => el.shadowRoot?.querySelector('svg')); i++) {
            await new Promise((r) => setTimeout(r, 100));
          }
          const css = getComputedStyle(document.documentElement);
          return {
            button: !!host.querySelector('wa-button').shadowRoot,
            icons: icons.map((el) => !!el.shadowRoot?.querySelector('svg')),
            daisyPrimary: css.getPropertyValue('--color-primary').trim(),
            daisyBase: css.getPropertyValue('--color-base-100').trim(),
          };
        }"""
    )

    BUILD = """async (kit) => {
      window.XOLook.change((s, look) => { look.kit = kit; }, { quiet: true });
      const { loadWebAwesome } = await import('/js/kit.js');
      if (kit === 'wa') await loadWebAwesome();
      const ui = await import('/js/ui.js');
      const { loadText } = await import('/js/text.js');
      await loadText();
      const { mdEditor } = await import('/js/mdeditor.js');
      window.__clicks = 0;
      const { h } = await import('/js/util.js');
      const host = document.createElement('div');
      host.id = 'kit-host';
      const count = () => { window.__clicks += 1; };
      host.append(
        ui.button('Press', { variant: 'primary', onclick: count }),
        ui.field('Name', ui.input({ id: 'k-in', value: 'start' }), 'A hint'),
        ui.field('Notes', ui.textarea({ id: 'k-ta', rows: 2 })),
        mdEditor({ value: '', label: 'Body', rows: 4, id: 'k-md' }).node,
        ui.field('Pick one', ui.select([['a', 'Alpha'], ['b', 'Beta']], { id: 'k-sel', value: 'b' })),
        ui.field('Tick it', ui.checkbox({ id: 'k-cb', checked: true }), 'Another hint'),
        ui.chip('Chosen', { pressed: true, onclick: count }),
        ui.chip('Spare', { pressed: false }),
        ui.chip('Iconic', { icon: 'tabler/star', count: 3, onclick: count }),
        ui.disclosure('Folded', h('p', {}, 'Inside'), { icon: 'tabler/calendar-due', count: 4 }),
        ui.leadCard({
          icon: 'tabler/clock-play', label: 'Lead label', pill: 'Soon', title: 'Lead title',
          meta: [{ icon: 'tabler/map-pin', text: 'Lead meta' }],
          actions: [ui.button('Lead go', { variant: 'primary' })], solid: true, module: 'today',
        }),
        ui.tag('Due soon', 'warning'),
        ui.progress(0.4, 'Boxes written'),
        ui.callout('Read this first', { kind: 'warning', icon: 'tabler/info-circle' }),
        ui.linkRow({ icon: 'tabler/calendar', title: 'My plan', sub: 'Week at a glance', href: '/plan' }),
        ui.tickBox({ label: 'Done box', checked: true }),
        ui.playRing({ label: 'Start sitting', progress: 0.25 }),
        ui.stepScale({ label: 'Effort', steps: 4, value: 2 }),
        ui.menu({ label: 'Row actions', items: [{ label: 'Edit row', run: count }] }),
        ui.plainLink('Skip for now', { href: '#/skip' }),
        ui.numStep({ label: 'Text size', value: 13, min: 9, max: 48, step: 1, format: (v) => v + ' px' }),
      );
      document.body.append(host);
      if (kit === 'wa') {
        const tags = ['wa-button', 'wa-input', 'wa-textarea', 'wa-select', 'wa-checkbox', 'wa-tag',
          'wa-progress-bar', 'wa-callout'];
        await Promise.all(tags.map((t) => customElements.whenDefined(t)));
      }
      return document.documentElement.dataset.kit;
    }"""
    COMPONENTS = """async (kit) => {
      const { loadText } = await import('/js/text.js');
      await loadText();
      const ui = await import('/js/ui.js');
      const { tabStrip } = await import('/js/tabs.js');
      const w = window;
      w.__seg = null; w.__tog = null; w.__card = null; w.__font = null; w.__q = null; w.__moved = null;
      w.__tab = null; w.__col = null; w.__scale = null; w.__range = null; w.__ran = null; w.__tick = null; w.__play = 0;
      const host = document.createElement('div');
      host.id = 'cmp-host';
      const fonts = [
        ['Built in', [['atkinson', 'Atkinson'], ['mono', 'Mono']]],
        ['Static serif', [['g:lora|Lora', 'Lora'], ['g:lato|Lato', 'Lato']]],
      ];
      const one = (id, el) => { const d = document.createElement('div'); d.id = id; d.append(el); return d; };
      const strip = tabStrip({ label: 'Groups', vertical: true, active: 'a', onSelect: (k) => { w.__tab = k; },
        items: [{ key: 'a', label: 'Alpha', badge: 2 }, { key: 'b', label: 'Beta' }] });
      host.append(
        one('cmp-seg', ui.segmented('Pick', [['a', 'One'], ['b', 'Two'], ['c', 'Three']],
          { value: 'a', onchange: (v) => { w.__seg = v; } })),
        one('cmp-tog', ui.toggle('Glass', { checked: false, onchange: (v) => { w.__tog = v; } })),
        one('cmp-disc', ui.disclosure('Section', document.createTextNode('Inside'),
          { open: false, badge: ui.badge('3', 'accent') })),
        one('cmp-cards', ui.optionCards('Style', [
          { value: 'a', title: 'Card A', hint: 'First' }, { value: 'b', title: 'Card B', hint: 'Second' },
        ], { value: 'a', onchange: (v) => { w.__card = v; } })),
        one('cmp-search', ui.searchBox({ placeholder: 'Find', oninput: (v) => { w.__q = v; } })),
        one('cmp-font', ui.fontPicker({ value: 'atkinson', fonts, label: 'Body font',
          onchange: (v) => { w.__font = v; } })),
        one('cmp-col', ui.colourField({ value: '#336699', label: 'Ink', onchange: (v) => { w.__col = v; } })),
        one('cmp-sort', ui.sortList(['first', 'second', 'third'],
          { render: (x) => document.createTextNode(x), onmove: (a, b) => { w.__moved = [a, b]; } })),
        one('cmp-stat', ui.stat('Due', '12')),
        one('cmp-tabs', strip.el),
        one('cmp-tick', ui.tickBox({ label: 'Done', showLabel: true, onchange: (v) => { w.__tick = v; } })),
        one('cmp-play', ui.playRing({ label: 'Start', progress: 0.5, onclick: () => { w.__play += 1; } })),
        one('cmp-scale', ui.stepScale({ label: 'Size', value: 1, onchange: (v) => { w.__scale = v; },
          steps: [{ value: 1, label: 'Tiny' }, { value: 2, label: 'Small' }, { value: 3, label: 'Medium' },
            { value: 4, label: 'Large' }, { value: 5, label: 'Huge' }] })),
        one('cmp-range', ui.rangeDial({ id: 'cmp-range-in', label: 'Zoom', min: 50, max: 150,
          step: 5, value: 100, def: 100, unit: '%',
          onInput: (v) => { w.__range = v; } }).node),
        one('cmp-menu', ui.menu({ label: 'More', items: [
          { label: 'First', run: () => { w.__ran = 'first'; } },
          { label: 'Second', run: () => { w.__ran = 'second'; } },
        ] })),
        one('cmp-link', ui.plainLink('Not now', { onclick: () => { w.__ran = 'link'; } })),
        one('cmp-num', ui.numStep({ label: 'Weight', value: 400, min: 100, max: 900, step: 100, inherited: true,
          onChange: (v) => { w.__num = v; } })),
      );
      document.body.append(host);
      if (kit === 'wa') {
        const tags = ['wa-radio-group', 'wa-radio', 'wa-switch', 'wa-details', 'wa-badge', 'wa-card',
          'wa-input'];
        await Promise.all(tags.map((t) => customElements.whenDefined(t)));
      }
      return true;
    }"""
    PRIMARY_BG = "getComputedStyle(document.querySelector('#kit-host button, #kit-host wa-button')).backgroundColor"
    for kit in ("xo", "daisy", "wa", "ribbon"):
        assert page.evaluate(BUILD, kit) == kit
        host = page.locator("#kit-host")
        inner = lambda sel, kit=kit: page.locator(sel).locator("input") if kit == "wa" else page.locator(sel)  # noqa: E731
        expect(page.locator("#k-sel")).to_have_js_property("value", "b")
        page.locator("#k-sel").evaluate("(e) => { e.value = 'a'; }")
        assert page.locator("#k-sel").evaluate("(e) => e.value") == "a"
        inner("#k-in").fill("typed")
        assert page.locator("#k-in").evaluate("(e) => e.value") == "typed"
        if kit == "wa":
            page.locator("#k-ta").locator("textarea").fill("some notes")
        else:
            page.locator("#k-ta").fill("some notes")
        assert page.locator("#k-ta").evaluate("(e) => e.value") == "some notes"
        # The Markdown editor: type, select all, Bold, then Preview.
        md = host.locator(".EasyMDEContainer")
        expect(md).to_be_visible(timeout=15000)
        md.locator(".CodeMirror").click()
        page.keyboard.type("hi")
        page.keyboard.press("Control+a")
        md.get_by_role("button", name=W("notes.editor.bold")).click()
        assert page.locator("#k-md").evaluate("(e) => e.value") == "**hi**"
        md.get_by_role("button", name=W("notes.editor.preview")).click()
        expect(md.locator(".editor-preview-full strong")).to_have_text("hi")
        md.get_by_role("button", name=W("notes.editor.preview")).click()
        expect(page.locator("#k-cb")).to_have_js_property("checked", True)
        # A Web Awesome checkbox is as wide as its row, so click its box, not the middle of the row.
        page.locator("#k-cb").click(position={"x": 8, "y": 8})
        expect(page.locator("#k-cb")).to_have_js_property("checked", False)
        host.get_by_role("button", name="Press").click()
        host.get_by_role("button", name="Chosen").click()
        assert page.evaluate("window.__clicks") == 2
        expect(host.get_by_role("button", name="Chosen")).to_have_attribute("aria-pressed", "true")
        expect(host.get_by_role("button", name="Spare")).to_have_attribute("aria-pressed", "false")
        # Chips look like tags, not buttons: no border, a different fill, a tick when chosen, a full tap target.
        chosen_chip = host.get_by_role("button", name="Chosen")
        spare_chip = host.get_by_role("button", name="Spare")
        expect(chosen_chip.locator(".chip-tick")).to_have_count(1)
        expect(spare_chip.locator(".chip-tick")).to_have_count(0)
        assert spare_chip.evaluate("(e) => getComputedStyle(e).borderTopWidth") == "0px", f"{kit} chip has a border"
        press_bg = host.get_by_role("button", name="Press").evaluate("(e) => getComputedStyle(e).backgroundColor")
        assert spare_chip.evaluate("(e) => getComputedStyle(e).backgroundColor") != press_bg, (
            f"{kit} chip looks like a button"
        )
        assert (
            spare_chip.evaluate("(e) => e.getBoundingClientRect().height")
            >= 2.5 * page.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)") - 1
        ), f"{kit} chip tap target"
        expect(host.get_by_text("A hint")).to_have_count(1)
        # The Ribbon layout structure: icon and count on a chip and a fold, a lead card, in every kit.
        iconic = host.get_by_role("button", name=re.compile("^Iconic"))
        expect(iconic.locator(".chip-ico")).to_have_count(1)
        expect(iconic.locator(".chip-count")).to_have_text("3")
        assert iconic.evaluate("(e) => e.getBoundingClientRect().height") >= (
            2.5 * page.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)") - 1
        ), f"{kit} icon chip tap target"
        folded = host.locator(".xo-disc", has=page.locator(".xo-disc-title", has_text="Folded"))
        expect(folded.locator(".xo-disc-ico")).to_have_count(1)
        expect(folded.locator(".xo-disc-count")).to_have_text("4")
        lead = host.locator(".xo-lead")
        expect(lead).to_have_attribute("data-solid", "true")
        expect(lead.locator(".xo-lead-title")).to_have_text("Lead title")
        expect(lead.locator(".xo-lead-pill")).to_have_text("Soon")
        expect(lead.locator(".xo-lead-meta .ico")).to_have_count(1)
        expect(lead.get_by_role("button", name="Lead go")).to_have_count(1)
        # New controls render in every kit.
        expect(host.get_by_text("Due soon")).to_be_visible()
        expect(host.get_by_text("Read this first")).to_be_visible()
        prog = host.locator("wa-progress-bar" if kit == "wa" else "progress")
        expect(prog).to_have_attribute("value", "40")
        expect(prog).to_have_attribute("aria-label" if kit != "wa" else "label", "Boxes written")
        row = host.locator("a.link-row")
        expect(row).to_have_attribute("href", "/plan")
        expect(row).to_contain_text("Week at a glance")
        expect(row.locator(".link-row-go")).to_have_count(1)
        expect(host.get_by_role("checkbox", name="Done box")).to_be_checked()
        expect(host.get_by_role("button", name="Start sitting")).to_be_visible()
        expect(host.get_by_role("slider", name="Effort")).to_have_attribute("aria-valuenow", "2")
        expect(host.get_by_role("button", name="Row actions")).to_have_attribute("aria-haspopup", "menu")
        expect(host.get_by_role("link", name="Skip for now")).to_have_attribute("href", "#/skip")
        root_px = page.evaluate("parseFloat(getComputedStyle(document.documentElement).fontSize)")
        min_px = 2.5 * root_px - 1  # a tap target is 2.5rem, whatever the base size
        for ctl in ("[aria-label='Start sitting']", "[role=slider] .xo-step", "[aria-label='Row actions']"):
            box_h = host.locator(ctl).first.evaluate("(e) => e.getBoundingClientRect().height")
            assert box_h >= min_px, f"{ctl} tap target"
        assert row.evaluate("(e) => e.getBoundingClientRect().height") >= min_px, "link row tap target"
        if kit == "ribbon":
            chip_r = page.evaluate(
                "() => { const c = document.querySelector('#kit-host .chip');"
                " return [parseFloat(getComputedStyle(c).borderTopLeftRadius),"
                " 0.75 * parseFloat(getComputedStyle(document.documentElement).fontSize)]; }"
            )
            assert abs(chip_r[0] - chip_r[1]) <= 1, f"ribbon chip radius is not 0.75rem: {chip_r}"
        if kit == "daisy":
            assert page.evaluate(PRIMARY_BG) != "rgba(0, 0, 0, 0)", "daisyUI classes did not compile into tw.css"
        page.evaluate("document.getElementById('kit-host').remove()")

        # Appearance components (segmented, toggle, disclosure, option cards, search, font picker, colour, sort, stat).
        assert page.evaluate(COMPONENTS, kit)
        cmp = page.locator("#cmp-host")
        cmp.get_by_role("radio", name="Two").click()
        assert page.evaluate("window.__seg") == "b", "segmented click"
        page.keyboard.press("ArrowRight")
        assert page.evaluate("window.__seg") == "c", "segmented arrow key"
        seg_w = page.evaluate(
            "() => { const g = document.querySelector('#cmp-seg .xo-seg, #cmp-seg wa-radio-group');"
            " const r = [...g.querySelectorAll('[role=radio], wa-radio')].map((c) => c.getBoundingClientRect().width);"
            " return [g.getBoundingClientRect().width, g.parentElement.getBoundingClientRect().width, ...r]; }"
        )
        assert seg_w[0] <= sum(seg_w[2:]) + 8, f"{kit} segmented group is wider than its buttons: {seg_w}"
        assert max(seg_w[2:]) - min(seg_w[2:]) <= 1, f"{kit} segmented buttons differ in width: {seg_w}"
        if kit == "daisy":
            bgs = cmp.get_by_role("radio").evaluate_all("(els) => els.map((e) => getComputedStyle(e).backgroundColor)")
            assert len(set(bgs)) > 1, f"daisy chosen segment looks like the others: {bgs}"
            first = cmp.get_by_role("radio").first
            border = first.evaluate("(e) => getComputedStyle(e).borderTopWidth")
            assert border != "0px", "daisy segment has no button border"
            assert first.evaluate("(e) => e.getBoundingClientRect().height") >= min_px, "daisy segment tap target"
            left = first.evaluate("(e) => getComputedStyle(e).borderLeftWidth")
            assert left != "0px", "daisy first segment lost its left edge"
        if kit == "xo":
            stroke = page.evaluate(
                "() => { const g = document.querySelector('#cmp-seg .xo-seg');"
                " const b = [...g.querySelectorAll('button')]; const on = g.querySelector('button.on');"
                " return [getComputedStyle(g).borderTopWidth, getComputedStyle(b[1]).borderLeftWidth,"
                " getComputedStyle(on).borderLeftColor]; }"
            )
            assert stroke[0] == stroke[1] == "1px", f"xo segmented stroke is uneven: {stroke}"
            assert stroke[2] in ("rgba(0, 0, 0, 0)", "transparent"), f"selected segment keeps its divider: {stroke}"
        sw = page.locator("#cmp-tog wa-switch") if kit == "wa" else cmp.get_by_role("switch")
        box = sw.bounding_box()
        assert box and box["width"] > box["height"] * 1.4, f"{kit} toggle is not a switch shape: {box}"
        sw = page.locator("#cmp-tog wa-switch") if kit == "wa" else cmp.get_by_role("switch")
        sw.click()
        assert page.evaluate("window.__tog") is True, "toggle on"
        sw = page.locator("#cmp-tog wa-switch") if kit == "wa" else cmp.get_by_role("switch")
        sw.click()
        assert page.evaluate("window.__tog") is False, "toggle off"
        disc = page.locator("#cmp-disc > *")
        if kit != "wa":
            arrow = page.locator("#cmp-disc summary").evaluate(
                "(e) => { const a = getComputedStyle(e, '::after');"
                " return [a.content, a.display, parseFloat(a.width) || 0]; }"
            )
            assert arrow[0] != "none" and arrow[1] != "none" and arrow[2] > 0, f"{kit} disclosure has no arrow: {arrow}"
        assert not disc.evaluate("(e) => e.open")
        page.locator("#cmp-disc").get_by_text("Section").click()
        assert disc.evaluate("(e) => e.open"), "disclosure opens"
        page.locator("#cmp-disc").get_by_text("Section").click()
        page.wait_for_function("!document.querySelector('#cmp-disc > *').open")
        page.locator("#cmp-cards button", has_text="Card B").click()
        assert page.evaluate("window.__card") == "b", "option card"
        expect(page.locator("#cmp-cards button", has_text="Card B")).to_have_attribute("aria-checked", "true")
        search_in = page.locator("#cmp-search input")
        search_in.fill("abc")
        assert page.evaluate("window.__q") == "abc", "search input"
        if kit != "wa":
            page.locator("#cmp-search .xo-search-x").click()
            assert page.evaluate("window.__q") == "", "search clear"
        font_in = page.locator("#cmp-font input")
        font_in.click()
        assert "null" not in page.locator("#cmp-font .xo-fl-list").inner_text(), "font list has no null rows"
        font_in.fill("lora")
        expect(page.locator("#cmp-font [role=option]")).to_have_count(1)
        font_in.press("Enter")
        assert page.evaluate("window.__font") == "g:lora|Lora", "font picker"
        assert page.evaluate("!!document.head.querySelector('link[data-xo-font=lora]')"), "font loaded on choose"
        assert not page.evaluate("!!document.head.querySelector('link[data-xo-font=lato]')"), "unchosen font not loaded"
        hexbox = page.locator("#cmp-col input.xo-hex")
        hexbox.fill("#112233")
        hexbox.press("Enter")
        assert page.evaluate("window.__col") == "#112233", "colour hex box"
        hexbox.fill("#11223380")
        hexbox.press("Enter")
        assert page.evaluate("window.__col") == "#11223380", "colour hex box with alpha"
        page.locator("#cmp-sort li").first.get_by_label(W("common.down")).click()
        assert page.evaluate("window.__moved") == [0, 1], "sort list down"
        assert page.locator("#cmp-sort .xo-sort-body").all_inner_texts() == ["second", "first", "third"]
        expect(page.locator("#cmp-stat .figure")).to_contain_text("12")
        expect(page.locator("#cmp-tabs [role=tablist]")).to_have_attribute("aria-orientation", "vertical")
        page.locator("#cmp-tabs [role=tab]").first.focus()
        page.keyboard.press("ArrowDown")
        assert page.evaluate("window.__tab") == "b", "vertical tabs arrow down"
        # Tick box, play ring, stepped scale, three-dot menu, plain link.
        tick = cmp.get_by_role("checkbox", name="Done")
        if kit == "wa":
            page.locator("#cmp-tick wa-checkbox").click(position={"x": 8, "y": 8})
        else:
            tick.check()
        assert page.evaluate("window.__tick") is True, "tick box"
        cmp.get_by_role("button", name="Start").click()
        assert page.evaluate("window.__play") == 1, "play ring click"
        assert page.evaluate("document.querySelector('#cmp-play button').progress") == 0.5
        cmp.get_by_role("link", name="Not now").or_(cmp.get_by_role("button", name="Not now")).click()
        assert page.evaluate("window.__ran") == "link", "plain link"
        # Number stepper: plus and minus buttons, an editable value, arrow keys, grey while inherited.
        num = page.locator("#cmp-num")
        expect(num.locator(".xo-num")).to_have_class(re.compile("inherited"))
        expect(num.locator("input")).to_have_value("400")
        num.locator("[aria-label='Increase Weight']").click()
        assert page.evaluate("window.__num") == 500, "numStep plus"
        expect(num.locator(".xo-num")).not_to_have_class(re.compile("inherited"))
        num.locator("[aria-label='Decrease Weight']").click()
        num.locator("input").focus()
        page.keyboard.press("ArrowUp")
        page.keyboard.press("ArrowUp")
        assert page.evaluate("window.__num") == 600, "numStep arrow key"
        num.locator("input").fill("950")
        num.locator("input").blur()
        assert page.evaluate("window.__num") == 900, "numStep clamps a typed value"
        plus = num.locator("[aria-label='Increase Weight']")
        assert plus.evaluate("(e) => e.getBoundingClientRect().height") >= min_px, "numStep tap target"
        scale = cmp.get_by_role("slider", name="Size")
        scale.focus()
        page.keyboard.press("ArrowRight")
        assert page.evaluate("window.__scale") == 2, "scale right"
        page.keyboard.press("End")
        assert page.evaluate("window.__scale") == 5, "scale end"
        expect(scale).to_have_attribute("aria-valuenow", "5")
        expect(scale).to_have_attribute("aria-valuetext", "Huge")
        assert scale.locator(".xo-step.on").count() == 5, "scale fills up to the value"
        page.keyboard.press("Home")
        assert page.evaluate("window.__scale") == 1 and scale.locator(".xo-step.on").count() == 1
        zoom = cmp.get_by_role("slider", name="Zoom")
        expect(zoom).to_have_attribute("aria-valuetext", "100%")
        expect(cmp.locator("[aria-label='Reset to the default']")).to_be_hidden()
        cmp.get_by_role("button", name=W("common.increase", label="Zoom")).click()
        assert page.evaluate("window.__range") == 105, "rangeDial plus"
        expect(zoom).to_have_attribute("aria-valuetext", "105%")
        cmp.locator(".xo-range-num input").fill("70")
        cmp.locator(".xo-range-num input").blur()
        assert page.evaluate("window.__range") == 70, "rangeDial number box"
        expect(zoom).to_have_attribute("aria-valuetext", "70%")
        cmp.locator(".xo-range-num input").fill("")
        cmp.locator(".xo-range-num input").blur()
        expect(zoom).to_have_attribute("aria-valuetext", "70%")
        cmp.locator(".xo-range-reset").click()
        assert page.evaluate("window.__range") == 100, "rangeDial reset"
        opener = cmp.get_by_role("button", name="More")
        opener.click()
        expect(opener).to_have_attribute("aria-expanded", "true")
        items = page.get_by_role("menuitem")
        expect(items).to_have_count(2)
        expect(items.first).to_be_focused()
        page.keyboard.press("ArrowDown")
        expect(items.nth(1)).to_be_focused()
        page.keyboard.press("Enter")
        assert page.evaluate("window.__ran") == "second", "menu item runs"
        expect(page.get_by_role("menu")).to_have_count(0)
        opener.click()
        page.keyboard.press("Escape")
        expect(page.get_by_role("menu")).to_have_count(0)
        expect(opener).to_be_focused()
        opener.click()
        page.mouse.click(2, 2)
        expect(page.get_by_role("menu")).to_have_count(0)
        expect(opener).to_have_attribute("aria-expanded", "false")
        page.evaluate("document.getElementById('cmp-host').remove()")
        print("appearance components ok:", kit)
        print("ui.js controls ok:", kit)
    # --- Phone Tasks stays inside a 360 px screen in every kit (needs the account tests/e2e.py made).
    phone = browser.new_context(viewport={"width": 360, "height": 800}, timezone_id="Australia/Perth", locale="en-AU")
    phone.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    pp = phone.new_page()
    pp.on("pageerror", lambda e: errors.append(str(e)))
    pp.goto(BASE)
    pp.fill("#a-name", "tester")
    pp.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    pp.get_by_role("button", name=W("common.sign_in")).click()
    pp.wait_for_selector(".dayline", timeout=20000)
    for kit in ("xo", "daisy", "wa", "ribbon"):
        pp.evaluate("(kit) => window.XOLook.change((s, look) => { look.kit = kit; }, { quiet: true })", kit)
        pp.goto(BASE + "/#/tasks")
        pp.reload()
        pp.wait_for_selector("article.task-card", timeout=20000)
        pp.wait_for_timeout(500)
        over = pp.evaluate(
            "(() => { const out = []; const walk = (r) => r.querySelectorAll('*').forEach((e) => {"
            " const b = e.getBoundingClientRect();"
            " if (b.right > innerWidth + 1 && b.width)"
            " out.push([e.tagName, e.className, e.id, Math.round(b.right)]);"
            " if (e.shadowRoot) walk(e.shadowRoot); }); walk(document); return out; })()"
        )
        assert pp.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), (
            f"{kit}: Tasks scrolls sideways: {over}"
        )
        vw = pp.evaluate("window.innerWidth")
        if kit == "ribbon":
            # Design C3: a summary pill, and the category chip row (when there are categories) inside the screen.
            summary = pp.locator(".tf-summary")
            expect(summary).to_be_visible()
            box = summary.bounding_box()
            assert box["x"] >= 0 and box["x"] + box["width"] <= vw + 1, f"{kit}: summary pill outside the screen: {box}"
            chips = pp.locator(".tf-c3 .tf-scroll")
            if chips.count():
                cbox = chips.bounding_box()
                assert cbox["x"] + cbox["width"] <= vw + 1, f"{kit}: category chips are wider than the screen: {cbox}"
        else:
            scroller = pp.locator(".tf-scroll").element_handle()
            assert pp.evaluate("(el) => el.scrollWidth > el.clientWidth", scroller), f"{kit}: categories do not scroll"
            for label in (W("lists.tasks.filter.focus"), W("lists.tasks.filter.places")):
                box = pp.locator(f'.tf-phone-row[aria-label="{label}"] .stack').bounding_box()
                assert box["width"] >= vw - 40, f"{kit}: {label} is {box['width']}px wide"
        print("phone tasks fits:", kit)
        if kit == "wa":
            # Settings must not scroll sideways in the Web Awesome kit (an invisible element past the edge).
            pp.set_viewport_size({"width": 360, "height": 800})
            pp.goto(BASE + "/#/settings")
            pp.reload()
            pp.wait_for_selector(".settings-body", timeout=20000)
            pp.wait_for_timeout(500)
            over = pp.evaluate(
                "(() => { const out = []; const walk = (r) => r.querySelectorAll('*').forEach((e) => {"
                " const b = e.getBoundingClientRect();"
                " if (b.right > innerWidth + 1 && b.width)"
                " out.push([e.tagName, e.className, e.id, Math.round(b.right)]);"
                " if (e.shadowRoot) walk(e.shadowRoot); }); walk(document); return out; })()"
            )
            assert pp.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), (
                f"wa: Settings scrolls sideways at 360: {over}"
            )
            print("phone settings fits:", kit)
    phone.close()
    # --- The canvas helm and its chooser in every kit (the account tests/e2e.py made).
    desk = browser.new_context(viewport={"width": 1280, "height": 900}, timezone_id="Australia/Perth", locale="en-AU")
    desk.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    dp = desk.new_page()
    dp.on("pageerror", lambda e: errors.append(str(e)))
    dp.goto(BASE)
    dp.fill("#a-name", "tester")
    dp.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    dp.get_by_role("button", name=W("common.sign_in")).click()
    dp.wait_for_selector(".dayline", timeout=20000)
    for kit in ("xo", "daisy", "wa", "ribbon"):
        dp.evaluate("(kit) => window.XOLook.change((s, look) => { look.kit = kit; }, { quiet: true })", kit)
        dp.goto(BASE + "/#/canvas")
        dp.reload()
        dp.wait_for_selector(".xo-helm h1", timeout=20000)
        title = dp.locator(".xo-helm h1")
        expect(title).to_be_visible()
        assert title.evaluate("(e) => e.getBoundingClientRect().height") >= 30, f"{kit}: helm title is short"
        name_btn = dp.locator(".xo-helm-name")
        dp.mouse.move(2, 2)  # off the name, so the hover tint is not read
        dp.wait_for_timeout(300)
        assert name_btn.evaluate("(e) => getComputedStyle(e).backgroundColor") == "rgba(0, 0, 0, 0)", (
            f"{kit}: the kit paints the helm name"
        )
        name_btn.click()
        dlg = dp.locator("dialog.xo-pop[open]")
        dlg.locator(".xo-helm-cards").wait_for()
        edge = dlg.evaluate("(e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; }")
        lefts_rights = dlg.locator(".xo-helm-card").evaluate_all(
            "(els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right]; })"
        )
        assert lefts_rights, f"{kit}: no chooser cards"
        for left, right in lefts_rights:
            assert left >= edge[0] - 1 and right <= edge[1] + 1, f"{kit}: a chooser card is clipped {left, right, edge}"
        dp.keyboard.press("Escape")
        dp.locator("dialog.xo-pop[open] .xo-helm-cards").wait_for(state="detached")
        print("helm ok:", kit)
    desk.close()
    # --- Ribbon at 1920 x 1080: no gap in the rail, day line labels sit beside their time.
    wide = browser.new_context(viewport={"width": 1920, "height": 1080}, timezone_id="Australia/Perth", locale="en-AU")
    wide.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    wp = wide.new_page()
    wp.on("pageerror", lambda e: errors.append(str(e)))
    wp.goto(BASE)
    wp.fill("#a-name", "tester")
    wp.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    wp.get_by_role("button", name=W("common.sign_in")).click()
    wp.wait_for_selector(".dayline", timeout=20000)
    wp.evaluate("() => window.XOLook.change((s, look) => { look.kit = 'ribbon'; }, { quiet: true })")
    wp.goto(BASE + "/#/today")
    wp.reload()
    wp.wait_for_selector(".dayline li.has-tile", timeout=20000)
    appearance = wp.locator('.side nav a[data-nav="appearance"]').bounding_box()
    prev = wp.locator('.side nav a[data-nav="appearance"]').locator("xpath=preceding-sibling::a[1]").bounding_box()
    rail_gap = appearance["y"] - (prev["y"] + prev["height"])
    assert rail_gap < 24, f"ribbon rail has a gap before Appearance: {rail_gap}px"
    tile = wp.locator(".dayline li.has-tile").first
    time_box = tile.locator(".t").bounding_box()
    tile_box = tile.locator(".entry-tile").bounding_box()
    tile_gap = tile_box["x"] - (time_box["x"] + time_box["width"])
    assert tile_gap < 48, f"day line label is centred away from its time: {tile_gap}px"
    print("ribbon wide ok: rail gap", round(rail_gap), "tile gap", round(tile_gap))
    wp.set_viewport_size({"width": 1280, "height": 900})
    wp.goto(BASE + "/#/appearance")
    wp.wait_for_selector(".xo-accordion details.xo-disc + details.xo-disc", timeout=20000)
    fold = wp.evaluate("""() => {
        const second = document.querySelector('.xo-accordion details.xo-disc + details.xo-disc');
        const first = second.previousElementSibling;
        return {
            gap: second.getBoundingClientRect().top - first.getBoundingClientRect().bottom,
            root: parseFloat(getComputedStyle(document.documentElement).fontSize),
        };
    }""")
    assert fold["gap"] >= 0.9 * fold["root"], (
        f"ribbon folds sit too close: gap {fold['gap']}px, root font {fold['root']}px"
    )
    print("ribbon fold gap ok:", round(fold["gap"]), "px, root", fold["root"])
    wide.close()
    browser.close()

print("kits:", result)
print("offsite requests:", offsite or "none")
print("console errors:", errors or "none")
assert result["button"], "wa-button did not render"
assert all(result["icons"]), "a wa-icon did not load its local SVG"
assert result["daisyPrimary"] and result["daisyBase"], "daisyUI xo theme variables missing"
assert fonts_ok == {"google-sans-flex.woff2": 200, "inter-tight.woff2": 200}, fonts_ok
assert not offsite
assert not errors
print("KITS OK")
