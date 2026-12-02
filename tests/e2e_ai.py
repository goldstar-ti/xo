"""Browser test for the Claude section in Settings. Runs on an emptied database and creates its own account.

Fails on any console error or off-site request.

python tests/e2e_ai.py [base_url]
"""

import os
import sys
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8010"
ORIGIN = urlparse(BASE).netloc
W = wording(BASE)
PASS = "orbit-walnut-ferry-linen-42"
errors = []
offsite = []


def open_claude(pg):
    """Open Settings on the Claude section."""
    pg.evaluate("localStorage.setItem('xo-settings-node', 'claude')")
    pg.goto(f"{BASE}/#/settings")
    pg.reload()
    expect(pg.locator("h2", has_text=W("settings.claude.heading"))).to_be_visible(timeout=20000)
    expect(pg.locator(".ai-cost tbody tr")).to_have_count(20, timeout=20000)


with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get("XO_CHROME", "/usr/bin/google-chrome") or None, args=["--no-sandbox"]
    )
    ctx = b.new_context(
        viewport={"width": 1280, "height": 900},
        timezone_id="Australia/Perth",
        locale="en-AU",
        reduced_motion="reduce",
    )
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
    pg.wait_for_selector("#a-name", timeout=20000)
    pg.locator("#a-name").fill("tester")
    pg.locator("#a-pass").fill(PASS)
    pg.locator("#a-again").fill(PASS)
    pg.get_by_role("button", name=W("common.create_and_open")).click()
    expect(pg.locator(".dayline")).to_be_visible(timeout=20000)

    for width, balance in ((1280, "20"), (390, "30")):
        pg.set_viewport_size({"width": width, "height": 900})
        # 1. The remaining line and the table of 20 estimated rows.
        open_claude(pg)
        expect(pg.locator("p[role=status]")).to_contain_text("$", timeout=10000)
        basis = pg.locator(".ai-cost td.basis")
        assert basis.count() == 20
        for i in range(20):
            expect(basis.nth(i)).to_have_text(W("settings.claude.basis_estimate"))
        assert pg.locator(".ai-cost tr.current").count() >= 1

        # 2. The switch, and the slow warning at max effort.
        warning = pg.locator(".callout", has_text=W("settings.claude.slow_warning"))
        expect(warning).to_be_hidden()
        pg.locator("#s-aiOn").check(force=True)
        pg.locator("#s-ai-write-effort").select_option("max")  # wording-ok
        expect(warning).to_be_visible()
        expect(pg.locator(".ai-cost tr.current[data-effort=max]")).to_have_count(1)  # wording-ok
        pg.locator("#s-ai-write-effort").select_option("high")  # wording-ok
        expect(warning).to_be_hidden()
        expect(pg.locator(".ai-cost tr.current[data-effort=max]")).to_have_count(0)  # wording-ok

        # 3. The balance and the price refresh.
        pg.locator("#s-ai-balance").fill(balance)
        pg.locator("#s-ai-balance").blur()
        expect(pg.locator("p[role=status]")).to_contain_text(f"{balance}.00", timeout=10000)
        pg.get_by_role("button", name=W("settings.claude.refresh")).click()
        expect(pg.get_by_text(W("settings.claude.prices_from").split("{date}")[0])).to_be_visible(timeout=10000)

        # 4. A reload keeps the choices.
        pg.locator("#s-ai-ask-model").select_option("claude-sonnet-5-5")  # wording-ok
        pg.locator("#s-ai-ask-effort").select_option("medium")  # wording-ok
        pg.wait_for_timeout(500)
        open_claude(pg)
        expect(pg.locator("#s-ai-ask-model")).to_have_value("claude-sonnet-5-5")  # wording-ok
        expect(pg.locator("#s-ai-ask-effort")).to_have_value("medium")  # wording-ok
        expect(pg.locator("#s-ai-balance")).to_have_value(balance)
        expect(pg.locator("#s-aiOn")).to_be_checked()
        assert pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "Settings scrolls sideways"

    b.close()

assert not errors, errors
assert not offsite, offsite
print("e2e_ai: ok")
