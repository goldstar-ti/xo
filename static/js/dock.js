// The dock: widgets kept in the right split beside every screen (pane.js shows it when no tab is open).
// One item, kind `dock`, id `dock`, account-wide:
//   { items: { <placedId>: { type, x, y, w, h } }, look: { theme, bg, pattern } }
// A placed id is the registry id (`clock`) for the first copy and `clock:2`, `clock:3` for more.
// The dock has its own look (colours, background, pattern), separate from the canvas: its widgets inherit it.
import * as store from './store.js';
import { loadGridStack } from './grid.js';
import { widgetCard } from './canvas.js';
import { iconButton } from './icons.js';
import { openPopover } from './popover.js';
import { t } from './text.js';
import { tree } from './tree.js';
import { colourField, searchBox, segmented, select, swatchSelect } from './ui.js';
import { h, motionStill, put } from './util.js';
import { WIDGETS, typeOf } from './widgets.js';
import { widgetOn } from './modules.js';

const ID = 'dock';
const COLUMNS = 6;
const GROUPS = ['screens', 'today', 'time', 'lists', 'money', 'checkins', 'plan', 'other'];
const PATTERNS = ['none', 'grid', 'dots', 'ruled', 'diagonal'];
const VARS = ['nh', 'nc', 'ah', 'ac', 'wh', 'al', 'ad', 'pl'];
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const PLACED = /^[a-z0-9_]{1,40}(:\d{1,3})?$/;

let familyMod = null;
const familyTheme = (id) => familyMod?.FAMILIES.flatMap((f) => f.themes).find((th) => th.id === id);

const cleanLook = (raw) => {
  const r = raw && typeof raw === 'object' ? raw : {};
  let theme = typeof r.theme === 'string' ? r.theme.slice(0, 60) : '';
  if (theme.startsWith('fam:')) { if (familyMod && !familyTheme(theme)) theme = ''; }
  else if (theme && !window.XOLook?.THEMES?.[theme]) theme = '';
  return {
    theme,
    bg: typeof r.bg === 'string' && HEX.test(r.bg) ? r.bg.toLowerCase() : '',
    pattern: PATTERNS.includes(r.pattern) ? r.pattern : 'none',
  };
};

const cleanItems = (raw) => {
  const out = {};
  for (const [id, g] of Object.entries(raw && typeof raw === 'object' ? raw : {})) {
    if (!PLACED.test(id) || !g || typeof g !== 'object' || !WIDGETS[typeOf(id)]) continue;
    const n = (v, d) => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : d);
    out[id] = { type: typeOf(id), x: n(g.x, 0), y: n(g.y, 0), w: Math.max(1, Math.min(COLUMNS, n(g.w, COLUMNS))), h: Math.max(2, n(g.h, 8)) };
  }
  return out;
};

const read = () => {
  const d = store.get(ID)?.data;
  return { items: cleanItems(d?.items), look: cleanLook(d?.look) };
};

// Sets the dock's colours, background and pattern on its surface. Widgets inside read the same tokens.
function paintDock(root, look) {
  const l = cleanLook(look);
  let th = null;
  if (l.theme.startsWith('fam:')) {
    th = familyTheme(l.theme)?.c || null;
    if (!familyMod && l.theme) import('./family-themes.js').then((m) => { familyMod = m; if (root.isConnected) paintDock(root, look); });
  } else if (l.theme) th = window.XOLook?.THEMES?.[l.theme] || null;
  root.classList.toggle('themed', !!th);
  for (const k of VARS) { if (th) root.style.setProperty(`--${k}`, String(th[k])); else root.style.removeProperty(`--${k}`); }
  if (l.bg) root.style.setProperty('--dock-bg', l.bg); else root.style.removeProperty('--dock-bg');
  root.dataset.pattern = l.pattern;
}

/**
 * Fills el with the dock: a tool row (add a widget, style) over a GridStack board of widget cards.
 * Returns a function that stops every widget and the board.
 */
export function dockBody(el) {
  let data = read();
  let grid = null;
  let gone = false;
  const stops = new Map();
  const root = h('div', { class: 'dock-board' });
  const empty = h('p', { class: 'empty' }, t('pane.dock.empty'));
  const board = h('div', { class: 'grid-stack dock-grid' });
  const addBtn = iconButton('tabler/plus', t('pane.dock.add'), { class: 'dock-add', 'aria-haspopup': 'dialog' });
  const styleBtn = iconButton('tabler/brush', t('pane.dock.style'), { class: 'dock-style', 'aria-haspopup': 'dialog' });
  put(root, h('div', { class: 'dock-tools' }, addBtn, styleBtn), empty, board);
  put(el, root);
  paintDock(root, data.look);
  import('./family-themes.js').then((m) => { familyMod = m; if (!gone) paintDock(root, data.look); }).catch(() => {});

  const save = () => store.save(ID, ID, data, { silent: true });
  const syncEmpty = () => { empty.hidden = Object.keys(data.items).length > 0; };
  const geometry = () => {
    if (!grid) return;
    for (const node of grid.engine.nodes) {
      const g = data.items[String(node.id)];
      if (g) Object.assign(g, { x: node.x, y: node.y, w: node.w, h: node.h });
    }
    save();
  };

  function drop(id) {
    stops.get(id)?.();
    stops.delete(id);
  }
  function remove(id, item) {
    drop(id);
    delete data.items[id];
    if (grid) grid.removeWidget(item, true); else item.remove();
    syncEmpty();
    save();
  }
  function make(id, g) {
    const item = h('div', { class: 'grid-stack-item', 'gs-id': id, 'data-widget': id });
    const stop = widgetCard(item, g.type, { id, onRemove: () => remove(id, item) });
    stops.set(id, stop);
    return item;
  }
  function place(id, g) {
    const item = make(id, g);
    board.append(item);
    grid.makeWidget(item, { id, x: g.x, y: g.y, w: g.w, h: g.h, minW: 2, minH: 3 });
  }
  const freeId = (type) => {
    if (!data.items[type]) return type;
    for (let n = 2; n < 100; n++) if (!data.items[`${type}:${n}`]) return `${type}:${n}`;
    return null;
  };
  function add(type) {
    const id = freeId(type);
    if (!id || !grid) return;
    const bottom = Object.values(data.items).reduce((m, g) => Math.max(m, g.y + g.h), 0);
    const g = { type, x: 0, y: bottom, w: COLUMNS, h: Math.min(WIDGETS[type].h || 8, 12) };
    data.items[id] = g;
    place(id, g);
    syncEmpty();
    geometry();
  }

  addBtn.addEventListener('click', () => {
    const none = h('p', { class: 'empty', hidden: true }, t('canvas.widgets_none'));
    const byGroup = new Map(GROUPS.map((g) => [g, []]));
    for (const w of Object.values(WIDGETS).filter((x) => widgetOn(x.id))) {
      byGroup.get(byGroup.has(w.group) ? w.group : 'other').push({ key: w.id, label: t(w.title), attrs: { 'data-widget': w.id } });
    }
    const nodes = GROUPS.filter((g) => byGroup.get(g).length).map((g) => ({ key: `group:${g}`, label: t(`canvas.groups.${g}`), children: byGroup.get(g) }));
    let pop = null;
    const tr = tree({ label: t('pane.dock.add'), nodes, onSelect: (key) => { add(key); pop?.close(); } });
    const find = searchBox({ 'aria-label': t('pane.dock.search'), placeholder: t('pane.dock.search'), oninput: (q) => { none.hidden = tr.filter(q) > 0; } });
    const body = h('div', { class: 'xo-widgets' }, h('div', { class: 'fold-row xo-find-row' }, find), none, h('div', { class: 'xo-wgroups' }, tr.el));
    pop = openPopover({ title: t('pane.dock.add'), body, anchor: addBtn, form: false });
  });

  // The Style popover changes the dock as you choose: no Save. The colours come from one source at a time: the app's own, an XO
  // theme, a palette family, or a colour of the owner's own (the dock background).
  styleBtn.addEventListener('click', async () => {
    const m = await import('./family-themes.js');
    familyMod = m;
    const themes = Object.entries(window.XOLook?.THEMES || {}).map(([id, th]) => ({ value: id, label: th.name, swatch: `oklch(${th.al} ${th.ac} ${th.ah})` }));
    const families = m.FAMILIES.flatMap((f) => f.themes.map((th) => ({ value: th.id, label: th.name, swatch: th.swatch, group: f.name })));
    const look = data.look;
    const sourceOf = (l) => (l.theme.startsWith('fam:') ? 'family' : l.theme ? 'xo' : l.bg ? 'custom' : 'app');
    const st = { source: sourceOf(look), xo: look.theme && !look.theme.startsWith('fam:') ? look.theme : themes[0]?.value || '', family: look.theme.startsWith('fam:') ? look.theme : families[0]?.value || '', bg: look.bg || '#808080', pattern: look.pattern };
    const apply = () => {
      const pick = { app: { theme: '', bg: '' }, xo: { theme: st.xo, bg: '' }, family: { theme: st.family, bg: '' }, custom: { theme: '', bg: st.bg } }[st.source];
      data.look = cleanLook({ ...pick, pattern: st.pattern });
      paintDock(root, data.look);
      save();
    };
    const area = h('div', { class: 'dock-style-area' });
    const drawArea = () => {
      if (st.source === 'xo') put(area, swatchSelect(t('pane.dock.source_xo'), themes, { value: st.xo, onchange: (v) => { st.xo = v; apply(); } }));
      else if (st.source === 'family') put(area, swatchSelect(t('pane.dock.source_family'), families, { value: st.family, onchange: (v) => { st.family = v; apply(); } }));
      else if (st.source === 'custom') put(area, colourField({ value: st.bg, label: t('pane.dock.bg_label'), onchange: (v) => { st.bg = v; apply(); } }));
      else put(area, h('p', { class: 'hint' }, t('pane.dock.source_app_hint')));
    };
    const redrawArea = () => { area.replaceChildren(); drawArea(); };
    const source = segmented(t('pane.dock.theme_label'), [['app', t('pane.dock.source_app')], ['xo', t('pane.dock.source_xo')], ['family', t('pane.dock.source_family')], ['custom', t('pane.dock.source_custom')]],
      { value: st.source, onchange: (v) => { st.source = v; apply(); redrawArea(); } });
    const pattern = select(PATTERNS.map((k) => [k, t(`canvas.patterns.${k}`)]), { 'aria-label': t('pane.dock.pattern_label') });
    pattern.value = st.pattern;
    pattern.addEventListener('change', () => { st.pattern = pattern.value; apply(); });
    drawArea();
    const body = h('div', { class: 'xo-pop-body dock-style' }, source, area, h('label', { class: 'dock-style-pattern' }, h('span', { class: 'label' }, t('pane.dock.pattern_label')), pattern));
    openPopover({ title: t('pane.dock.style'), body, anchor: styleBtn, form: true, sizeKey: 'xo-dock-style' });
  });

  // The whole look is drawn, then the saved widgets once GridStack is in.
  loadGridStack().then((GridStack) => {
    if (gone) return;
    grid = GridStack.init({
      column: COLUMNS, cellHeight: 28, margin: 6, animate: !motionStill(), handle: '.xo-w-head',
      resizable: { handles: 'se' },
    }, board);
    grid.batchUpdate();
    for (const [id, g] of Object.entries(data.items)) place(id, g);
    grid.batchUpdate(false);
    grid.on('change', geometry);
    syncEmpty();
  }).catch((err) => console.error('dock failed', err));
  syncEmpty();

  return () => {
    gone = true;
    for (const id of [...stops.keys()]) drop(id);
    if (grid) { grid.destroy(false); grid = null; }
  };
}
