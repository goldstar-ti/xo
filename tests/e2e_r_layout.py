"""Layout guard for XOR (/r): no sideways scroll, aligned right edges, even gaps, full-width screens.

Uses the account tests/e2e.py made. Every check collects into one list, asserted once at the end.
python tests/e2e_r_layout.py [base_url]
"""

# ruff: noqa: E501
import os
import sys
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright
from wording import wording

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
W = wording(BASE)
ORIGIN = urlparse(BASE).netloc
errors = []
offsite = []
fails = []

KITS = ("xo", "ribbon")
SIZES = ((412, 915), (1920, 1080), (5120, 2160))
ROUTES = (
    "today",
    "diary",
    "tasks",
    "obligations",
    "bills",
    "routine",
    "checkin",
    "settings",
    "gallery",
    "appearance",
    "notes",
    "inbox",
    "plan",
    "workbook",
    "more",
    "tracker",
)
# Routes whose width caps a plan step has not lifted yet; they skip the screen checks. Empty since D3.
PENDING = set()
WIDE_ROUTES = ("settings", "appearance", "notes", "tracker", "plan", "more", "inbox", "workbook")

GRID_ROUTES = ("today", "diary", "tasks", "obligations", "bills", "routine", "checkin")
# The share of .main's content box the screen takes (rule L7: screens made of blocks use the full width).
FULLWIDTH = """() => {
  const m = document.querySelector('.main');
  const s = document.querySelector('.screen-grid') || document.querySelector('.screen');
  if (!m || !s) return null;
  const cs = getComputedStyle(m);
  const inner = m.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  return Math.round((s.getBoundingClientRect().width / inner) * 100) / 100;
}"""

# At 5120 a box that is wider than 1500 px must not keep its content in the left tenth. A box showing an empty state is exempt.
EMPTY = """() => {
  const s = document.querySelector('.screen');
  if (!s) return [];
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const out = [];
  for (const k of s.children) {
    if (!vis(k) || k.matches('.page-head, p, .note') || k.querySelector('.empty')) continue;
    const r = k.getBoundingClientRect();
    if (r.width <= 1500) continue;
    let right = r.left;
    for (const d of k.querySelectorAll('*')) {
      if (!vis(d) || d.matches('p, .note') || d.closest('p, .note')) continue;
      if (d.children.length && getComputedStyle(d).backgroundColor === 'rgba(0, 0, 0, 0)') continue;
      right = Math.max(right, d.getBoundingClientRect().right);
    }
    if ((right - r.left) / r.width < 0.4) out.push(`${k.tagName.toLowerCase()}.${String(k.className).slice(0, 30)} w=${Math.round(r.width)} content ends at ${Math.round(((right - r.left) / r.width) * 100)}%`);
  }
  return out;
}"""

SAVE = "async ([kind, id, data]) => (await import('/js/store.js')).save(kind, id, data, { day: data.date || data.due || null })"
CLEAN = """async () => {
  const s = await import('/js/store.js');
  await s.removeMany(s.all().filter((i) => i.id.startsWith('lay-')).map((i) => i.id));
}"""

# Each helper runs in the page and returns a list of plain failure strings.
OVERFLOW = """() => {
  const w = innerWidth;
  // Content inside a box that scrolls sideways on purpose (the phone filter chips) is not a page overflow.
  const inScroller = (e) => {
    for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
      const ox = getComputedStyle(a).overflowX;
      if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return true;
    }
    return false;
  };
  const bad = [...document.querySelectorAll('body *')].filter((e) => {
    const r = e.getBoundingClientRect();
    return !inScroller(e) && r.width > 0 && r.height > 0 && r.right > w + 1 && getComputedStyle(e).position !== 'fixed';
  }).slice(0, 8).map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 40)} right=${Math.round(e.getBoundingClientRect().right)}`);
  return { scroll: document.documentElement.scrollWidth, w, bad };
}"""

SCREEN = r"""() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const s = document.querySelector('.screen');
  if (!s) return null;
  const sr = s.getBoundingClientRect();
  const kids = [...s.children].filter(vis);
  const out = { b: [], c: [], d: [] };
  // Rule L3: plain text may cap at --measure and a content-sized row of buttons is not a box.
  const isBox = (k) => {
    if (k.matches('p, .note, .xo-stack-group, .xo-seg')) return false;
    if (k.matches('ul, ol, section, details, wa-details, .xo-disc, .empty, .nudge, .guard, .list')) return true;
    const cs = getComputedStyle(k);
    return parseFloat(cs.borderTopWidth) > 0 || !/rgba?\(.*,\s*0\)$|^transparent$/.test(cs.backgroundColor);
  };
  for (const k of kids) {
    if (!isBox(k)) continue;
    const r = k.getBoundingClientRect();
    if (Math.abs(r.right - sr.right) > 1) out.b.push(`${k.tagName.toLowerCase()}.${String(k.className).slice(0, 30)} right=${r.right.toFixed(1)} screen=${sr.right.toFixed(1)}`);
  }
  for (const h of s.querySelectorAll('.sec-head')) {
    const n = h.nextElementSibling;
    if (!vis(h) || !n || !n.matches('.empty, .list, .xo-disc') || !vis(n)) continue;
    const a = h.getBoundingClientRect().right, b = n.getBoundingClientRect().right;
    if (Math.abs(a - b) > 1) out.c.push(`sec-head right=${a.toFixed(1)} next(${n.className.slice(0, 20)}) right=${b.toFixed(1)}`);
  }
  const gaps = [];
  for (let i = 1; i < kids.length; i++) {
    if (kids[i - 1].matches('.greet')) continue;
    gaps.push([kids[i - 1].getBoundingClientRect().bottom, kids[i].getBoundingClientRect().top]);
  }
  const g = gaps.map(([a, b]) => b - a);
  if (g.length && Math.max(...g) - Math.min(...g) > 1) out.d.push(`gaps ${g.map((x) => x.toFixed(1)).join(',')}`);
  return out;
}"""

# Rule L11: a label shows its whole text. Ellipsis is allowed only for the owner's own content in dense rows.
GALLERY = """() => {
  const g = document.querySelector('.gal-grid');
  const v = document.querySelector('#view');
  const m = document.querySelector('[data-mixer]');
  if (!g || !v) return null;
  const cs = getComputedStyle(v);
  const out = { gridRight: g.getBoundingClientRect().right, viewRight: v.getBoundingClientRect().right - parseFloat(cs.paddingRight), gridW: g.getBoundingClientRect().width };
  if (m) {
    out.mixW = m.getBoundingClientRect().width;
    out.tops = [2, 3, 4].map((n) => { const e = m.querySelector(`[data-step="${n}"]`); return e ? e.getBoundingClientRect().top : null; });
    out.lefts = [1, 2, 3, 4].map((n) => { const e = m.querySelector(`[data-step="${n}"]`); return e ? e.getBoundingClientRect().left : null; });
  }
  const body = m && m.closest('.gal-body');
  const s4 = m && m.querySelector('[data-step="4"]');
  if (body && s4) { out.s4Right = s4.getBoundingClientRect().right; out.bodyRight = body.getBoundingClientRect().right; out.bodyW = body.getBoundingClientRect().width; }
  const rows = {};
  [...g.querySelectorAll(':scope > .gal-card')].forEach((c) => { const r = c.getBoundingClientRect(); const k = Math.round(r.top); rows[k] = (rows[k] || 0) + r.width; });
  out.rows = Object.values(rows);
  return out;
}"""

CLIP = """() => {
  const ALLOW = '.task-table, .wk-appt, .upnext-next-label, .pane-tab-label, .side, .xo-pane, [inert]';
  return [...document.querySelectorAll('button, [role="radio"], [role="tab"], .chip, label, .xo-ctl-label, .xo-stack-label, h1, h2, h3, h4')]
    .filter((e) => e.offsetParent && !e.closest(ALLOW) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible')
    .slice(0, 8)
    .map((e) => `${(e.textContent || '').trim().slice(0, 24)} sw=${e.scrollWidth} cw=${e.clientWidth}`);
}"""

SCROLLROW = """() => {
  const ALLOW = '.task-table, .tr-scroll, .wk-grid, .xo-pane, .pane, .pane-tabs, .side, .tf-phone-row, [data-virtual], .virtual-list, .ProseMirror, .md-rich, .grid-stack, .canvas, [inert]';
  const CTL = 'button, [role="tab"], [role="radio"], .chip, a';
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  return [...document.querySelectorAll('#view *, .side *, .pane *, .look-preview-body *')]
    .filter((e) => {
      if (!e.offsetParent || e.closest(ALLOW) || e.matches(ALLOW)) return false;
      const ox = getComputedStyle(e).overflowX;
      if (!['auto', 'scroll', 'hidden', 'clip'].includes(ox)) return false;
      if (e.scrollWidth <= e.clientWidth + 1) return false;
      return [...e.querySelectorAll(CTL)].some(vis);
    })
    .slice(0, 5)
    .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).trim().split(/\\s+/).join('.')} ${e.scrollWidth} ${e.clientWidth}`);
}"""

TODAY = """() => {
  const out = [];
  const left = (e) => e.getBoundingClientRect().left;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  for (const li of document.querySelectorAll('.dayline li.day-card')) {
    // The tile sits before the text inside .what, so measure from the tile's right edge.
    const t = li.querySelector('.entry-text'), w = li.querySelector('.what'), tile = li.querySelector('.day-card-tile');
    const from = tile ? tile.getBoundingClientRect().right : left(w);
    if (t && w && left(t) - from >= 3 * rem) out.push(`entry-text offset ${(left(t) - from).toFixed(1)}px`);
  }
  for (const li of document.querySelectorAll('.dayline li.day-card')) {
    const t = li.querySelector('.entry-text'), act = li.querySelector('.day-card-act > *');
    const lr = li.getBoundingClientRect();
    if (lr.width === 0 || !t) continue;
    const tr = t.getBoundingClientRect();
    if (act) {
      const ar = act.getBoundingClientRect();
      if (ar.width > 0 && ar.left < tr.right - 1 && ar.right > tr.left + 1 && ar.top < tr.bottom && ar.bottom > tr.top) out.push(`action overlaps text in ${(t.textContent || '').slice(0, 20)}`);
    }
    // Short names shrink their own box, so measure the room the name column leaves after the tile.
    const wh = li.querySelector('.what'), tl = li.querySelector('.day-card-tile');
    const room = wh ? wh.getBoundingClientRect().width - (tl ? tl.getBoundingClientRect().width : 0) : tr.width;
    if (window.innerWidth <= 400 && room < lr.width * 0.4) out.push(`name room ${room.toFixed(0)}px of row ${lr.width.toFixed(0)}px, want 40%`);
  }
  for (const li of document.querySelectorAll('.dayline li.now')) {
    const r = li.querySelector('.now-rule'), g = li.querySelector('.day-card-gutter');
    if (r && g && left(r) < g.getBoundingClientRect().right - 1) out.push(`now-rule left ${left(r).toFixed(1)} gutter right ${g.getBoundingClientRect().right.toFixed(1)}`);
  }
  // The time is left-aligned in its gutter, so its widths differ; the left edges line up.
  const lefts = [...document.querySelectorAll('.dayline li .t')].filter((e) => e.getBoundingClientRect().width > 0)
    .map((e) => e.getBoundingClientRect().left);
  if (lefts.length && Math.max(...lefts) - Math.min(...lefts) > 1) out.push(`time left edges ${Math.min(...lefts).toFixed(1)}..${Math.max(...lefts).toFixed(1)}`);
  return out;
}"""

DIARY = """() => {
  const lefts = [...document.querySelectorAll('.diary-day')].filter((e) => e.getBoundingClientRect().width > 0)
    .map((e) => Math.round(e.getBoundingClientRect().left));
  return { n: lefts.length, distinct: new Set(lefts).size };
}"""

CHECKIN = """() => {
  const out = [];
  const view = document.querySelector('#view');
  const cs = getComputedStyle(view);
  const vw = view.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const weeks = [...document.querySelectorAll('section.checkin-week')];
  if (!weeks.length) out.push('no section.checkin-week');
  for (const wk of weeks) {
    const h = wk.querySelector(':scope > h2'), d = wk.querySelector('.checkin-days');
    if (!h || !d) { out.push('week missing h2 or .checkin-days'); continue; }
    if (h.getBoundingClientRect().bottom > d.getBoundingClientRect().top + 0.5) out.push('week heading overlaps days');
    const dw = d.getBoundingClientRect().width;
    if (dw < 0.9 * vw) out.push(`checkin-days width ${dw.toFixed(0)} < 90% of ${vw.toFixed(0)}`);
  }
  return out;
}"""

PANE = """() => {
  const p = document.querySelector('.pane:not([hidden])');
  return p ? { right: p.getBoundingClientRect().right, w: innerWidth } : null;
}"""


def fail(route, kit, width, msg):
    fails.append(f"{route} kit={kit} w={width}: {msg}")


def watch(pg):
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


def sign_in(pg):
    pg.goto(BASE)
    pg.fill("#a-name", "tester")
    pg.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    pg.get_by_role("button", name=W("common.sign_in")).click()
    pg.wait_for_selector(".dayline", timeout=20000)


with sync_playwright() as p:
    chrome = os.environ.get("XO_CHROME", "/usr/bin/google-chrome")
    b = p.chromium.launch(executable_path=chrome or None, args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1280, "height": 900}, timezone_id="Australia/Perth", locale="en-AU")
    ctx.add_init_script("localStorage.setItem('xo-pane', JSON.stringify({ off: true }))")
    pg = ctx.new_page()
    watch(pg)
    sign_in(pg)
    pg.goto(BASE + "/r/#/today")
    pg.wait_for_selector(".today-screen", timeout=20000)
    today = pg.evaluate("import('/js/core.js').then((c) => c.today())")
    pg.evaluate(CLEAN)
    for n in (1, 3, 6):
        day = pg.evaluate("([d, n]) => import('/js/core.js').then((c) => c.addDays(d, n))", [today, n])
        appt = {"title": f"Layout appt {n}", "date": day, "time": "09:30", "travel": 10, "prep": 10}
        pg.evaluate(SAVE, ["appointment", f"lay-ap{n}", appt])
    pg.evaluate(SAVE, ["task", "lay-task", {"title": "Layout task", "status": "todo", "due": today}])

    for kit in KITS:
        pg.evaluate("(k) => window.XOLook.change((s, look) => { look.kit = k; })", kit)
        for width, height in SIZES:
            pg.set_viewport_size({"width": width, "height": height})
            for route in ROUTES:
                pg.goto(f"{BASE}/r/#/{route}")
                pg.wait_for_selector("#view > *", timeout=20000)
                pg.wait_for_timeout(300)
                o = pg.evaluate(OVERFLOW)
                if o["scroll"] > o["w"] + 1:
                    fail(route, kit, width, f"A scrollWidth {o['scroll']} > {o['w']}; past edge: {o['bad']}")
                s = pg.evaluate(SCREEN)
                if s and route not in PENDING:
                    for k, label in (("b", "B"), ("c", "C"), ("d", "D")):
                        for m in s[k]:
                            fail(route, kit, width, f"{label} {m}")
                clipped = pg.evaluate(CLIP)
                if clipped:
                    fail(route, kit, width, f"K clipped labels: {clipped}")
                rows = pg.evaluate(SCROLLROW)
                if rows:
                    fail(route, kit, width, f"S control rows scroll sideways (tag.class sw cw): {rows}")
                if width == 1920 and route in GRID_ROUTES:
                    ratio = pg.evaluate(FULLWIDTH)
                    if ratio is None or ratio < 0.9:
                        fail(route, kit, width, f"F screen is {ratio} of the content width, want at least 0.9")
                if width >= 1920 and route in WIDE_ROUTES:
                    ratio = pg.evaluate(FULLWIDTH)
                    if ratio is None or ratio < 0.9:
                        fail(route, kit, width, f"F screen is {ratio} of the content width, want at least 0.9")
                if width >= 5120 and route in WIDE_ROUTES:
                    for m in pg.evaluate(EMPTY):
                        fail(route, kit, width, f"E mostly empty: {m}")
                if route == "today":
                    for m in pg.evaluate(TODAY):
                        fail(route, kit, width, f"Today {m}")
                if route == "checkin" and width == 1920:
                    for m in pg.evaluate(CHECKIN):
                        fail(route, kit, width, f"Check-ins {m}")
            pg.goto(f"{BASE}/r/#/gallery")
            pg.wait_for_selector(".gal-grid", timeout=20000)
            pg.wait_for_timeout(400)
            gl = pg.evaluate(GALLERY)
            if not gl:
                fail("gallery", kit, width, "no .gal-grid")
            else:
                if width >= 1920 and abs(gl["gridRight"] - gl["viewRight"]) > 2:
                    fail(
                        "gallery",
                        kit,
                        width,
                        f"grid right {gl['gridRight']:.0f} vs content right {gl['viewRight']:.0f}",
                    )
                if width >= 1920:
                    for rw in gl["rows"]:
                        if rw < 0.5 * gl["gridW"]:
                            fail("gallery", kit, width, f"gallery row fills {rw:.0f} of {gl['gridW']:.0f}")
                if "tops" in gl:
                    if width >= 1920:
                        if None in gl["tops"] or max(gl["tops"]) - min(gl["tops"]) > 4:
                            fail("gallery", kit, width, f"mixer steps 2-4 not side by side: tops {gl['tops']}")
                        if "s4Right" in gl and gl["s4Right"] < gl["bodyRight"] - 0.03 * gl["bodyW"]:
                            fail(
                                "gallery",
                                kit,
                                width,
                                f"mixer step 4 right {gl['s4Right']:.0f} short of card body right {gl['bodyRight']:.0f}",
                            )
                    elif width <= 412 and None not in gl["lefts"] and max(gl["lefts"]) - min(gl["lefts"]) > 2:
                        fail("gallery", kit, width, f"mixer steps not stacked: lefts {gl['lefts']}")
            if width == 1920:
                pg.goto(f"{BASE}/r/#/diary/agenda")
                pg.wait_for_selector(".diary-day", timeout=20000)
                pg.wait_for_timeout(300)
                dd = pg.evaluate(DIARY)
                if dd["n"] < 2 or dd["distinct"] < 2:
                    fail(
                        "diary/agenda",
                        kit,
                        width,
                        f"Diary days {dd['n']}, distinct lefts {dd['distinct']}, want columns",
                    )

    pg.evaluate(CLEAN)

    # The side pane at 1920 stays inside the window.
    pctx = b.new_context(viewport={"width": 1920, "height": 1080}, timezone_id="Australia/Perth", locale="en-AU")
    pp = pctx.new_page()
    watch(pp)
    pp.goto(BASE + "/r/")
    pp.fill("#a-name", "tester")
    pp.fill("#a-pass", "orbit-walnut-ferry-linen-42")
    pp.get_by_role("button", name=W("common.sign_in")).click()
    pp.wait_for_selector(".today-screen", timeout=20000)
    pp.goto(BASE + "/r/#/appearance")
    pp.wait_for_selector(".pane:not([hidden])", timeout=20000)
    pp.wait_for_timeout(400)
    pane = pp.evaluate(PANE)
    if not pane:
        fail("appearance pane", "xo", 1920, "pane not open")
    elif pane["right"] > pane["w"] + 1:
        fail("appearance pane", "xo", 1920, f"pane right {pane['right']:.1f} > {pane['w']}")
    b.close()

print("console errors:", errors or "none")
print("off-site requests:", offsite or "none")
print("layout failures:", len(fails))
for f in fails:
    print("  FAIL", f)
assert not errors, errors
assert not offsite, offsite
assert not fails, f"{len(fails)} layout failures"
print("LAYOUT OK")
