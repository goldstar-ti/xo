// Appearance: the quick "Look" panel and the full Appearance screen.
// All of it is stored on this device only (see boot.js).
import { screenName } from '../names.js';
import { t, text } from '../text.js';
import { badge, button, callout, checkbox, chip, numStep, colourField, disclosure, field, focusControl, foldAllButton, fontPicker, input, keepView, kit, linkRow, notice, optionCards, menu, playRing, plainLink, progress, rangeDial, searchBox, segmented, select, sortList, stat, stepScale, tag, textarea, tickBox, toggle } from '../ui.js';
import { renderMarkdown } from '../markdown.js';
import { tabStrip } from '../tabs.js';
import { tree } from '../tree.js';
import * as store from '../store.js';
import { MODULES, functionsOf, isOn, setSwitch } from '../modules.js';
import { WIDGETS } from '../widgets.js';
import { DEFAULT_ICONS, KIND_ICONS, icon, iconButton, paintIcon } from '../icons.js';
import { openPopover } from '../popover.js';
import { formatBuilder } from '../formatbuilder.js';
import { openIconPicker } from '../iconpicker.js';
import { removeSavedColour, savedColours } from '../colourpicker.js';
import { CAT_ICON, notify } from '../notices.js';
import { pickScreenIcon } from '../iconpicker.js';
import { previewPattern } from '../pattern.js';
import { loadSvgDraw, loadSvgEdit } from '../svgdraw.js';
import { fmtTime, h, kvSet, openDialog, put, toast, uid } from '../util.js';

export const live = false;
const L = window.XOLook;

const look = () => L.active().look;
const setLook = (patch, opts) => L.change((s, lk) => Object.assign(lk, patch), opts);
const setPrefs = (patch, opts) => L.change((s) => Object.assign(s.prefs, patch), opts);
const redraw = () => window.dispatchEvent(new CustomEvent('xo:look', { detail: { quiet: false } }));
const inPlaceLook = () => window.dispatchEvent(new CustomEvent('xo:look-inplace'));
// Dials whose value no other control shows (no preset chips, no switch or label that depends on it): letting go updates the
// changed marks and counts in place. Every other dial still rebuilds the screen on release.
const IN_PLACE_DIALS = new Set(['d-strength', 'd-wgap', 'd-icostroke', 'd-tipgap', 'd-tipdelay', 'd-toastlift', 'd-popop', 'd-popblur', 'd-dlgop', 'd-dlgblur',
  'd-figradius', 'd-marksize', 'd-markpad', 'd-glassblur', 'd-patpct', 'd-btnpad', 'd-btnh', 'd-btngap']);
const HUES = [25, 50, 80, 110, 140, 165, 195, 225, 255, 285, 315, 345];

// The segmented and option-card components carry no data-fk of their own; this puts one on each choice.
function fkAll(el, prefix) {
  el.querySelectorAll('[data-value], wa-radio').forEach((b) => { b.dataset.fk = `${prefix}:${b.dataset.value ?? b.value ?? b.getAttribute('value')}`; });
  return el;
}
// One-of-several buttons for a look setting.
function seg(label, key, labels = text(`appearance.choices.${key}`)) {
  return fkAll(segmented(label, L.CHOICES[key].map((o) => [o, labels[o]]), { value: look()[key], onchange: (v) => setLook({ [key]: v }) }), key);
}
// Big choices with a one-line description (and a drawn sample when `sample(option)` is given).
function cards(label, key, sample = null, labels = text(`appearance.choices.${key}`)) {
  const hints = text(`appearance.hints.${key}`);
  return fkAll(optionCards(label, L.CHOICES[key].map((o) => ({ value: o, title: labels[o], hint: hints[o], sample: sample ? sample(o) : null })),
    { value: look()[key], onchange: (v) => setLook({ [key]: v }) }), key);
}

// A numeric dial: slider, reset icon, minus, plus and a number box, and where the dial has them, preset chips (Smaller, Standard, Larger).
// `scale` and `unit` turn the stored value into what the number box shows (for example 0.05 -> 5%). Dragging applies the look without
// rebuilding the screen, as one undo step; letting go, a button or a typed number rebuilds it so the changed marks and counts stay true.
function dial(label, { id, min, max, step, value, def, scale = 1, unit = '', maxLabel = '', presets = null, apply }) {
  const snap = (v) => Number(Math.min(max, Math.max(min, v)).toFixed(6));
  let dragging = false;
  const settle = () => (IN_PLACE_DIALS.has(id) || String(id).startsWith('ax-') ? inPlaceLook() : redraw()); // draw() in app.js restores scroll and refocuses by data-fk
  const range = rangeDial({
    id, label, min, max, step, value, def, factor: scale, unit,
    format: (v) => (maxLabel && v >= max ? maxLabel : `${Number((v * scale).toFixed(3))}${unit}`),
    onInput: (v) => { apply(snap(v), { quiet: true, sameStep: dragging }); dragging = true; },
    onChange: (v) => { apply(snap(v), { quiet: true, sameStep: dragging }); dragging = false; settle(); },
  });
  const chips = presets && h('div', { class: 'dial-presets' }, presets.map(([key, v], i) => chip(t(`appearance.presets_scale.${key}`), {
    pressed: Math.abs(value - v) < 1e-6, 'data-fk': `${id}-preset-${i}`, onclick: () => apply(snap(v), {}) })));
  return h('div', { class: 'dial' }, range.node, chips);
}
const colourDial = (label, key, scale, unit) => {
  const [min, max] = L.COLOUR_RANGE[key];
  const def = (L.THEMES[look().theme] || L.THEMES.foliage)[key];
  return dial(label, { id: `c-${key}`, min, max, step: max > 1 ? 1 : 0.001, value: look().c[key], def, scale, unit,
    apply: (v, opts) => L.change((s, lk) => { lk.c[key] = v; lk.theme = 'custom'; }, opts) });
};

function themeSwatch(id, name, c, extra = {}, tip = null) {
  const on = look().theme === id;
  const el = h('button', { type: 'button', title: tip, class: `swatch themed${on ? ' on' : ''}`, 'aria-pressed': String(on), 'data-fk': `theme:${id}`, onclick: () => setLook({ theme: id, c: { ...c }, ...extra }) }, h('span', { class: 'swatch-dot', 'aria-hidden': 'true' }), name);
  for (const [k, v] of Object.entries(c)) el.style.setProperty(`--${k}`, v);
  return el;
}
function themeSwatches() {
  const named = Object.entries(L.THEMES).map(([id, theme]) => themeSwatch(id, theme.name, L.colourOf(id)));
  const mine = L.state.myThemes.map((m) => themeSwatch(`my:${m.id}`, m.name, m.c, { strength: m.strength, colours: JSON.parse(JSON.stringify(m.colours)) }, t('appearance.my_themes.full_tip')));
  return h('div', { class: 'swatches' }, named, mine);
}
// ---- Theme families: every NOBBIE palette as a colour theme (static/js/family-themes.js, loaded when first needed) ----
let familiesMod = null;
function loadFamilies() {
  if (!familiesMod) {
    familiesMod = import('../family-themes.js');
    familiesMod.catch(() => { familiesMod = null; });
  }
  return familiesMod;
}
function surprise() {
  loadFamilies().then((m) => L.surprise(m.FAMILIES.flatMap((f) => f.themes.map(({ id, c }) => ({ id, c }))))).catch(() => L.surprise());
}
const famName = new Map(); // theme id to palette name, filled once the module has loaded
const themeLabel = (lk) => (lk.theme === 'custom' ? t('appearance.colour.theme_custom') : t('appearance.colour.theme') + (lk.theme.startsWith('fam:') ? `: ${famName.get(lk.theme) || lk.theme.slice(4).replace(/-/g, ' ')}` : ''));

// Hue tabs, then each family as a heading with its palettes as swatches drawn in their own colours.
// The one palette picker: the colour theme and the widget and tab colours both use it.
// onPick(theme) gets { id, name, swatch, dark, c }; fk(theme) names the data-fk hook; current is the pressed theme id.
function familyPicker({ onPick, current = null, fk = (th) => `theme:${th.id}`, label = t('appearance.families.heading') } = {}) {
  const wrap = h('div', { class: 'family-picker' });
  loadFamilies().then(({ FAMILIES, FAMILY_HUES }) => {
    FAMILIES.forEach((f) => f.themes.forEach((th) => famName.set(th.id, th.name)));
    const hues = text('appearance.families.hues');
    const own = FAMILIES.find((f) => f.themes.some((th) => th.id === current));
    let hue = own ? own.hue : FAMILY_HUES[0];
    const strip = tabStrip({ label, onSelect: (k) => { hue = k; draw(); } });
    const grid = h('div', { class: 'ident-families' });
    function draw() {
      strip.set(FAMILY_HUES.map((k) => ({ key: k, label: hues[k] || k })), hue);
      grid.replaceChildren(...FAMILIES.filter((f) => f.hue === hue).map((f) => h('div', { class: 'ident-family' },
        h('h3', {}, f.name),
        h('div', { class: 'swatches' }, f.themes.map((th) => {
          const on = th.id === current;
          const el = h('button', { type: 'button', class: `swatch themed${on ? ' on' : ''}`, 'aria-pressed': String(on), 'aria-label': th.name, 'data-fk': fk(th), onclick: () => onPick(th) }, h('span', { class: 'swatch-dot', 'aria-hidden': 'true' }), th.name);
          for (const [k, v] of Object.entries(th.c)) el.style.setProperty(`--${k}`, v);
          return el;
        })))));
    }
    draw();
    wrap.replaceChildren(strip.el, grid);
  }).catch(() => wrap.replaceChildren(h('p', { class: 'note' }, t('appearance.ident.load_failed'))));
  return wrap;
}
function accentRow() {
  const lk = look();
  const themeHue = L.THEMES[lk.theme]?.ah;
  const usingTheme = themeHue !== undefined && lk.c.ah === themeHue;
  return h('div', { class: 'hues', role: 'group', 'aria-label': t('appearance.accent.group') },
    themeHue !== undefined && h('button', { type: 'button', class: `hue auto${usingTheme ? ' on' : ''}`, 'data-fk': 'hue:theme', onclick: () => L.change((s, l2) => { l2.c.ah = themeHue; l2.c.ac = L.THEMES[l2.theme].ac; }) }, t('appearance.accent.theme')),
    HUES.map((hue) => {
      const el = h('button', { type: 'button', class: `hue${!usingTheme && Math.abs(lk.c.ah - hue) < 8 ? ' on' : ''}`, 'aria-label': t('appearance.accent.hue', { hue }), 'data-fk': `hue:${hue}`,
        onclick: () => L.change((s, l2) => { l2.c.ah = hue; l2.c.ac = Math.max(l2.c.ac, 0.12); }) });
      el.style.background = `oklch(0.56 0.15 ${hue})`;
      return el;
    }));
}
// The base size dial: whole px, with Auto (13 on a desktop, 16 on a phone) as its default. Choosing the auto figure stores null.
const sizeDial = () => {
  const auto = L.autoBase();
  return dial(t('appearance.type.size'), { id: 'd-size', min: 10, max: 96, step: 1, value: look().base ?? auto, def: auto, unit: 'px', presets: [['smaller', 12], ['standard', 13], ['larger', 16], ['largest', 20]], apply: (v, o) => setLook({ base: v === auto ? null : v }, o) });
};
const modeSeg = () => seg(t('appearance.mode'), 'mode');

// Standard and Advanced: an Advanced item is hidden in Standard unless it was changed from its default
// (the stylesheet does this from data-level and data-changed). `count` is false for whole sections.
let advChanged = 0;
function adv(el, changed, count = true) {
  if (!el) return el;
  el.dataset.level = 'advanced';
  if (changed) {
    el.dataset.changed = '';
    if (count) { advChanged += 1; el.title = t('appearance.view.changed_tip'); }
  }
  return el;
}
function advSection(heading, ...items) {
  const sec = h('section', { class: 'look-sec' }, h('h2', {}, heading), items.flat(Infinity).filter(Boolean));
  return adv(sec, sec.querySelector('[data-changed]') !== null, false);
}
const group = (...kids) => h('div', { class: 'look-group' }, kids);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Size presets: one tap sets text size, spacing and bar size together. Custom is shown when the three do not match one.
function sizePresets() {
  const cur = L.presetOf(look());
  const names = text('appearance.display');
  const opts = Object.keys(L.SIZE_PRESETS).map((k) => [k, names[k]]);
  if (cur === 'custom') opts.push(['custom', names.custom]);
  return h('div', { class: 'opt' }, fkAll(segmented(t('appearance.display.size'), opts, { value: cur, onchange: (v) => { if (v !== 'custom') setLook(L.SIZE_PRESETS[v]); } }), 'size'),
    h('p', { class: 'hint' }, t('appearance.display.size_hint')));
}

// ---- quick panel ----
export function openLookPanel() {
  const body = h('div', { class: 'panel' });
  const draw = () => {
    body.replaceChildren();
    put(body,
      modeSeg(),
      h('div', { class: 'opt' }, h('span', {}, t('appearance.colour.theme')), themeSwatches()),
      h('div', { class: 'opt' }, h('span', {}, t('appearance.colour.accent')), accentRow()),
      sizePresets(),
      h('div', { class: 'row' },
        button(t('appearance.quick.surprise'), { onclick: surprise }),
        button(t('appearance.quick.undo'), { disabled: !L.canUndo, onclick: () => L.undo() }),
        h('a', { class: 'primary', href: '#/appearance', onclick: () => dlg.close() }, t('appearance.quick.all_options'))));
  };
  const onLook = (e) => { if (!e.detail.quiet) draw(); };
  window.addEventListener('xo:look', onLook);
  const dlg = openDialog(t('app.look'), body, { wide: true, pane: true, key: 'look' });
  dlg.addEventListener('close', () => window.removeEventListener('xo:look', onLook));
  draw();
}

// ---- full screen ----
// The preview: every styleable part, built with the same ui.js builders as the screens so the Kit choice restyles it.
// Nothing here saves or opens anything: callbacks do nothing, and the popover, dialog, sheet and toast are
// static boxes with the real classes (they are never opened, so nothing is added to the page body).
const PV_SECTIONS = ['text', 'controls', 'rows', 'today', 'frames'];
const PV_FOR_TAB = { text: 'text', theme: 'controls', layout: 'frames' }; // the section that follows the open tab
const noop = () => {};
const pvs = (k, vars) => t(`appearance.preview.samples.${k}`, vars);
const pvSection = (key, ...kids) => h('section', { class: 'pv-sec', 'data-pv': key },
  h('h3', { class: 'pv-head' }, t(`appearance.preview.sections.${key}`)), kids);
const pvStatic = (el) => { el.addEventListener('click', (e) => e.preventDefault()); return el; };

function pvText() {
  const T = text('appearance.text_styles');
  const lines = [];
  L.TYPE_GROUPS.forEach(([, roles]) => roles.forEach((k) => {
    const v = k.replace(/_/g, '-');
    const mono = k === 'code' ? 'font-family:var(--font-mono);' : '';
    lines.push(h('p', { class: 'pv-role', 'data-role': k, style: `${mono}font-size:var(--fs-${v});font-weight:var(--fw-${v});line-height:var(--lh-${v});letter-spacing:var(--ls-${v})` }, T.roles[k]));
  }));
  return pvSection('text', h('div', { class: 'pv-roles' }, lines),
    h('p', { class: 'pv-code' }, h('code', {}, pvs('code'))),
    renderMarkdown(pvs('markdown')));
}

function pvControls() {
  return pvSection('controls',
    h('div', { class: 'row' }, button(pvs('save'), { variant: 'primary', onclick: noop }), button(pvs('cancel'), { onclick: noop }), button(pvs('delete'), { variant: 'danger', onclick: noop }),
      iconButton('tabler/pencil', pvs('icon_button'), { onclick: noop })),
    field(pvs('name'), input({ id: 'pv-name', value: pvs('name') })),
    field(pvs('notes'), textarea({ id: 'pv-notes', rows: 2 })),
    field(pvs('select_label'), select([['m', pvs('morning')], ['a', pvs('afternoon')], ['e', pvs('evening')]], { id: 'pv-select', value: 'a' })),
    field(pvs('check'), checkbox({ id: 'pv-check', checked: true })),
    toggle(pvs('toggle'), { checked: true, id: 'pv-toggle' }),
    segmented(pvs('seg_label'), [['d', pvs('day')], ['w', pvs('week')], ['m', pvs('month')]], { value: 'w' }),
    h('div', { class: 'row' }, chip(t('appearance.preview.chosen'), { pressed: true, kind: 'tag' }), chip(t('appearance.preview.not_chosen'), { pressed: false, kind: 'tag' }), chip(t('appearance.preview.other_choice'), { pressed: false, kind: 'place' })),
    searchBox({ placeholder: pvs('search'), id: 'pv-search' }),
    numStep({ label: pvs('stepper'), value: 13, min: 9, max: 48, step: 1, format: (v) => t('appearance.text_styles.px', { n: v }), onChange: noop }),
    stepScale({ label: pvs('scale'), value: 3, steps: [{ value: 1, label: pvs('tiny') }, { value: 2, label: pvs('small') }, { value: 3, label: pvs('medium') }, { value: 4, label: pvs('large') }, { value: 5, label: pvs('huge') }] }));
}

function pvRows() {
  const row = pvStatic(linkRow({ icon: 'tabler/calendar', title: pvs('link_title'), sub: pvs('link_sub'), href: '#/appearance' }));
  const late = pvStatic(linkRow({ title: pvs('row_late'), sub: pvs('row_late_sub'), href: '#/appearance' }));
  return pvSection('rows',
    row,
    h('ul', { class: 'list' },
      h('li', {}, tickBox({ checked: false, label: pvs('tick') }), h('span', { class: 'row-main' }, h('span', {}, pvs('row_one')))),
      h('li', { class: 'late' }, late)),
    h('div', { class: 'row' }, playRing({ label: pvs('play'), progress: 0.25, onclick: noop }), tag(pvs('tag_due'), 'warning'), tag(pvs('tag_paid')), badge('3', 'accent'), badge('1', 'bad')),
    progress(0.4, pvs('progress')),
    h('div', { class: 'pv-toast' }, notice(pvs('notice'))),
    callout(pvs('callout'), { kind: 'warning', icon: 'tabler/info-circle' }),
    h('p', { class: 'nudge' }, pvs('nudge'), ' ', plainLink(pvs('nudge_link'), { href: '#/appearance', onclick: (e) => e.preventDefault() })),
    h('p', { class: 'guard' }, pvs('guard')),
    stat(pvs('figure_label'), '12'));
}

function pvToday() {
  const nextCard = (urgent) => h('section', { class: `next${urgent ? ' urgent' : ''}`, 'data-module': 'today' },
    h('p', { class: 'next-head' }, urgent ? pvs('urgent_head') : t('appearance.preview.next_head')),
    h('p', { class: 'next-title' }, urgent ? pvs('urgent_title') : t('appearance.preview.next_title')),
    h('p', { class: 'next-sub' }, t('appearance.preview.next_sub', { time: fmtTime('14:30') })));
  const entry = (cls, time, label, action, mod = 'tasks') => h('li', { 'data-module': mod, class: `entry ${cls}` },
    h('span', { class: 't' }, fmtTime(time)), h('span', { class: 'what' }, label), action);
  return pvSection('today',
    nextCard(false), nextCard(true),
    h('ol', { class: 'dayline' },
      entry('k-tick done past', '08:30', t('appearance.preview.breakfast'), tickBox({ checked: true, label: t('appearance.preview.breakfast') }), 'routine'),
      h('li', { class: 'now' }, h('span', { class: 't' }, fmtTime('11:05')), h('span', { class: 'now-rule' }, t('appearance.preview.now'))),
      entry('k-task past missed', '10:00', pvs('row_one'), tickBox({ checked: false, label: pvs('row_one') })),
      entry('k-appt', '14:30', pvs('appt_title'), plainLink(pvs('appt_edit'), { onclick: noop }), 'diary')));
}

function pvFrames() {
  const NAV = text('app.nav');
  const mods = Object.keys(NAV).filter((k) => k !== 'more' && DEFAULT_ICONS[k]);
  const navItem = (k, on) => pvStatic(h('a', { href: '#/appearance', class: on ? 'on' : null, 'data-nav': k, style: `--concept: var(--concept-${k})` },
    icon(DEFAULT_ICONS[k]), h('span', { class: 'nav-label' }, NAV[k]), on && h('span', { class: 'nav-dot', 'aria-hidden': 'true' })));
  const items = [{ key: 'a', label: pvs('tab_one') }, { key: 'b', label: pvs('tab_two') }];
  const strip = tabStrip({ label: pvs('tabs_label'), onSelect: (k) => strip.set(items, k) });
  strip.set(items, 'a');
  return pvSection('frames',
    h('section', { class: 'xo-w look-w', 'data-module': 'today', 'aria-label': pvs('widget') },
      h('div', { class: 'xo-w-head' }, h('span', { class: 'xo-w-ico', 'aria-hidden': 'true' }, icon(DEFAULT_ICONS.today)), h('h2', { class: 'xo-w-title' }, pvs('widget')),
        h('span', { class: 'xo-w-actions' }, menu({ label: pvs('widget_menu'), items: [{ label: pvs('appt_edit'), run: noop }] }))),
      h('div', { class: 'xo-w-body' }, pvs('widget_body'))),
    strip.el,
    h('div', { class: 'pv-box pv-pop' }, h('div', { class: 'xo-pop-head' }, h('h2', {}, pvs('popover_title'))), h('p', {}, pvs('popover_body'))),
    h('div', { class: 'pv-box pv-dialog' }, h('div', { class: 'sheet-head' }, h('h2', {}, pvs('dialog_title'))), h('p', {}, pvs('dialog_body'))),
    h('div', { class: 'pv-box pv-dialog pv-sheet' }, h('div', { class: 'sheet-head' }, h('h2', {}, pvs('sheet_title'))), h('p', {}, pvs('sheet_body'))),
    h('div', { class: 'pv-side' }, h('nav', {}, navItem('tasks', false), navItem('today', true))),
    h('nav', { class: 'pv-tabs' }, navItem('diary', false), navItem('today', true)),
    h('div', { class: 'pv-modules' }, mods.map((k) => h('div', { class: 'pv-module', 'data-module': k }, icon(DEFAULT_ICONS[k]), h('span', {}, NAV[k])))));
}

// The live widget tab: one real widget, drawn by previewWidget (canvas.js, loaded when the tab is first built so
// appearance.js does not import it at load: canvas.js reaches this module through widgets.js).
function pvWidgets() {
  const store_ = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* storage may be blocked */ } return null; };
  const ids = Object.keys(WIDGETS);
  let pick = store_('xo-pv-widget');
  if (!ids.includes(pick)) pick = ids.includes('clock') ? 'clock' : ids[0];
  const host = h('div', { class: 'pv-live-host' });
  let stop = () => {};
  let preview = null;
  const draw = async () => {
    stop();
    stop = () => {};
    if (!host.isConnected) return;
    try {
      preview ||= (await import('../canvas.js')).previewWidget;
      stop = preview(host, pick);
    } catch (err) { console.error('widget preview failed', err); }
  };
  const sel = select(ids.map((id) => [id, t(WIDGETS[id].title)]), { id: 'pv-widget', 'data-fk': 'pv-widget', 'aria-label': t('appearance.preview.pick_widget') });
  sel.value = pick;
  sel.addEventListener('change', (e) => { pick = e.target.value; store_('xo-pv-widget', pick); draw(); });
  const onLook = () => { if (!host.isConnected) { window.removeEventListener('xo:look', onLook); stop(); return; } draw(); };
  window.addEventListener('xo:look', onLook);
  // Draw once the section is in the page; a later look change redraws it.
  queueMicrotask(() => setTimeout(draw, 0));
  return pvSection('widgets', field(t('appearance.preview.pick_widget'), sel), host);
}

function preview() {
  return h('div', { class: 'preview', 'aria-label': t('appearance.preview.aria') }, pvText(), pvControls(), pvRows(), pvToday(), pvFrames(), pvWidgets());
}

// The font catalogue is fetched once, the first time Advanced is open, and kept here.
let catalogue = null;
let loadingCatalogue = false;
const waitingRoots = new Set(); // roots drawn before the catalogue arrived, redrawn locally when it does
let axisInfo = {}; // slug -> { tag: [min, default, max] } for the fonts that have axes besides weight
function loadCatalogue() {
  if (catalogue || loadingCatalogue) return;
  loadingCatalogue = true;
  // The axis ranges load first, so the one local redraw after the catalogue arrives already has them.
  const axes = fetch('/vendor/fonts/axes.json').then((r) => (r.ok ? r.json() : {})).then((a) => { axisInfo = a && typeof a === 'object' ? a : {}; }).catch(() => {});
  axes.then(() => fetch('/vendor/fonts/catalogue.json')).then((r) => (r.ok ? r.json() : [])).then((list) => { catalogue = Array.isArray(list) ? list : []; for (const r of waitingRoots) if (r.isConnected) keepView(r.closest('.pane-body') || document.scrollingElement, () => { r.replaceChildren(); render(r); }); waitingRoots.clear(); }).catch(() => { catalogue = []; });
}
const FONT_OK = (f) => /^[a-z0-9-]{1,60}$/.test(f.slug) && /^[A-Za-z0-9 ]{1,60}$/.test(f.family);
// NOBBIE's weight hint: the variable range, or the static weights the font has (the slider uses the nearest).
function weightHint(current) {
  const slug = typeof current === 'string' && current.startsWith('g:') ? current.slice(2).split('|')[0] : '';
  const e = (catalogue || []).find((f) => f.slug === slug);
  if (!e) return null;
  if (e.variable && e.wght) return t('appearance.type.hint_variable', { min: e.wght[0], max: e.wght[1] });
  return t('appearance.type.hint_static', { weights: e.weights && e.weights.length ? e.weights.join(', ') : '400' });
}

// One slider per variation axis (width, optical size, slant and the font's own) of the font chosen for a role.
function axisDials(key, current, lk) {
  const slug = typeof current === 'string' && current.startsWith('g:') ? current.slice(2).split('|')[0] : '';
  const info = axisInfo[slug];
  if (!info) return null;
  const names = text('appearance.type.axes');
  const set = (tag, v, def, op) => L.change((s, l) => {
    const cur = { ...(l.axes[slug] || {}) };
    if (Math.abs(v - def) < 1e-9) delete cur[tag]; else cur[tag] = v;
    l.axes = { ...l.axes };
    if (Object.keys(cur).length) l.axes[slug] = cur; else delete l.axes[slug];
  }, op);
  return h('div', { class: 'axes', 'data-axes': slug }, Object.keys(info).sort().map((tag) => {
    const [min, def, max] = info[tag];
    const label = names[tag] || tag;
    const value = (lk.axes[slug] || {})[tag] ?? def;
    const step = max - min > 20 ? 1 : 0.1;
    return h('div', { class: 'opt' }, h('span', {}, label),
      dial(label, { id: `ax-${key}-${tag}`, min, max, step, value, def, apply: (v, op) => set(tag, v, def, op) }));
  }));
}
// Built-in fonts first, then the catalogue by group. Code takes only monospaced fonts; the others only the rest.
function fontOptions(key, allowSame, current) {
  const opts = [];
  if (allowSame) opts.push(['same', t('appearance.type.same')]);
  opts.push([t('appearance.type.built_in'), Object.entries(L.FONTS).map(([k, f]) => [k, f.name])]);
  const groups = new Map();
  (catalogue || []).filter((f) => f.mono === (key === 'mono') && FONT_OK(f)).forEach((f) => {
    if (!groups.has(f.group)) groups.set(f.group, []);
    groups.get(f.group).push([`g:${f.slug}|${f.family}`, f.family]);
  });
  [...groups.keys()].sort().forEach((g) => opts.push([g, groups.get(g)]));
  const has = opts.some((o) => (Array.isArray(o[1]) ? o[1].some(([v]) => v === current) : o[0] === current));
  if (!has && typeof current === 'string' && current.startsWith('g:')) opts.push([current, current.split('|')[1]]); // catalogue still loading
  return opts;
}

// ---- the screen: six groups, each a few always-visible settings and some accordions ----
// build() makes every setting once per draw and files it under a group (and an accordion); the frame then shows one
// group, or the settings that match the search, by moving those nodes around.
const GROUPS = ['theme', 'text', 'layout', 'effects', 'modules', 'screens', 'share'];
let query = '';
const accOpen = new Map(); // accordion key -> open, kept across redraws
let items = [];
let ACCS = {};
let probing = false; // build() run only to read the changed marks, with no side effects

const download = (name, obj) => {
  const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const fileName = (name) => `${name.replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, '-') || 'theme'}.xo-theme.json`;

// ---- My looks: whole looks saved on the account as `look` items; the theme grid reads a device cache of their colours ----
const MY = 'appearance.my_themes';
const DEVICE_NAMES = () => text(`${MY}.devices`);
const lookItems = () => store.byKind('look').filter((i) => i.data && i.data.look && typeof i.data.name === 'string').sort((x, y) => String(y.data.saved).localeCompare(String(x.data.saved)));
const lookOffline = () => toast(t(`${MY}.offline`), 'bad');
let lookFilter = 'all';
const guessDevice = () => {
  const touch = matchMedia('(pointer: coarse)').matches;
  return touch && innerWidth < 600 ? 'mobile' : touch && innerWidth < 1100 ? 'tablet' : 'desktop';
};
const shortDate = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }); };
const deviceControl = (value, onchange, fk) => h('div', { class: 'look-device' }, fkAll(segmented(t(`${MY}.device`), Object.entries(DEVICE_NAMES()), { value, onchange, size: 'sm' }), fk));
// Copies the saved looks' colours to the device cache. Returns true when the cache changed.
function syncLooks(extra) {
  const before = JSON.stringify(L.state.myThemes);
  const list = lookItems().map((i) => ({ id: i.id.replace(/^look:/, ''), name: i.data.name, device: i.data.device, c: i.data.look.c, strength: i.data.look.strength, colours: i.data.look.colours }));
  L.change((s, lk) => { s.myThemes = list; if (extra) extra(lk); }, { quiet: true, sameStep: true });
  return before !== JSON.stringify(L.state.myThemes);
}
const writeLook = (id, data, msg, extra) => store.save('look', id, data).then(() => { syncLooks(extra); if (msg) toast(msg); redraw(); }, lookOffline);
function askConfirm(msg, label, variant, run) {
  let dlg = null;
  dlg = openDialog(label, h('div', { class: 'panel' }, h('p', {}, msg),
    h('div', { class: 'row' }, button(label, { variant, 'data-fk': 'look-confirm', onclick: () => { dlg.close(); run(); } }), button(t('common.cancel'), { onclick: () => dlg.close() }))));
}

function saveRow() {
  const name = input({ type: 'text', placeholder: t(`${MY}.placeholder`), 'aria-label': t(`${MY}.placeholder`), maxlength: 40, 'data-fk': 'mytheme-name' });
  let device = guessDevice();
  const saveIt = () => {
    const n = name.value.trim().slice(0, 40);
    if (!n) { toast(t(`${MY}.need_name`), 'bad'); focusControl(name, { preventScroll: false }); return; }
    const id = uid().slice(0, 8);
    writeLook(`look:${id}`, { name: n, device, saved: new Date().toISOString(), ...L.snapshot() }, t(`${MY}.saved`, { name: n }), (lk) => { lk.theme = `my:${id}`; });
  };
  return h('div', { class: 'opt' }, h('span', {}, t(`${MY}.save`)),
    h('form', { class: 'quick look-save', onsubmit: (e) => { e.preventDefault(); saveIt(); } }, name, deviceControl(device, (v) => { device = v; }, 'mytheme-device'), button(t(`${MY}.save`), { type: 'submit' })),
    h('p', { class: 'hint' }, t(`${MY}.save_hint`)));
}

function themeRow(it) {
  const m = { id: it.id.replace(/^look:/, ''), name: it.data.name, c: it.data.look.c || {} };
  const dot = h('span', { class: 'themed theme-dot', role: 'img', 'aria-label': t(`${MY}.swatch`, { name: m.name }) });
  for (const [k, v] of Object.entries(m.c)) dot.style.setProperty(`--${k}`, v);
  const li = h('li', { 'data-device': it.data.device }, dot, h('span', { class: 'theme-name' }, m.name), tag(DEVICE_NAMES()[it.data.device] || DEVICE_NAMES().other, 'neutral'), h('span', { class: 'theme-date' }, shortDate(it.data.saved)));
  const apply = () => { L.applySaved(it.data); toast(t(`${MY}.applied`, { name: m.name })); };
  const rename = (anchor) => {
    const box = input({ type: 'text', maxlength: 40, value: m.name, 'aria-label': t(`${MY}.name_aria`, { name: m.name }), 'data-fk': `rename-${m.id}` });
    let device = DEVICE_NAMES()[it.data.device] ? it.data.device : 'other';
    let pop = null;
    const go = () => {
      const n = box.value.trim().slice(0, 40);
      if (!n) { box.focus(); return; }
      pop.close();
      writeLook(it.id, { ...it.data, name: n, device });
    };
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    pop = openPopover({ title: t(`${MY}.rename`), anchor, body: h('div', { class: 'panel' }, box, deviceControl(device, (v) => { device = v; }, `rename-device-${m.id}`),
      h('div', { class: 'row' }, button(t(`${MY}.rename`), { variant: 'primary', 'data-fk': `rename-ok-${m.id}`, onclick: go }), button(t('common.cancel'), { onclick: () => pop.close() }))) });
    box.focus();
  };
  const mn = menu({ label: t(`${MY}.actions`, { name: m.name }), 'data-fk': `theme-menu-${m.id}`, items: [
    { label: t(`${MY}.update`), icon: 'tabler/refresh', run: () => askConfirm(t(`${MY}.update_confirm`, { name: m.name }), t(`${MY}.update`), 'primary', () => writeLook(it.id, { ...it.data, saved: new Date().toISOString(), ...L.snapshot() }, t(`${MY}.updated`, { name: m.name }))) },
    { label: t(`${MY}.rename`), icon: 'tabler/pencil', run: () => rename(mn) },
    { label: t(`${MY}.export`), icon: 'tabler/download', run: () => download(fileName(m.name), { v: 2, themes: [it.data] }) },
    { label: t(`${MY}.delete`), icon: 'tabler/trash', run: () => askConfirm(t(`${MY}.delete_confirm`, { name: m.name }), t(`${MY}.delete`), 'danger', () => store.remove(it.id).then(() => { syncLooks(); redraw(); }, lookOffline)) }] });
  li.append(button(t(`${MY}.apply`), { class: 'small', 'data-fk': `apply-${m.id}`, onclick: apply }), mn);
  return li;
}

function themeTools() {
  const items = lookItems();
  const used = new Set(items.map((i) => i.data.device));
  if (used.size < 2) lookFilter = 'all';
  const shown = items.filter((i) => lookFilter === 'all' || i.data.device === lookFilter);
  const result = async (obj) => {
    const list = obj && typeof obj === 'object' && obj.v === 2 && Array.isArray(obj.themes) && obj.themes.length <= 100 ? obj.themes : null;
    if (!list) { toast(t(`${MY}.import_bad`), 'bad'); return; }
    const names = new Set(items.map((i) => i.data.name));
    let added = 0, skipped = 0;
    for (const x of list) {
      if (!x || typeof x !== 'object' || typeof x.name !== 'string' || !x.name.trim() || !x.look || typeof x.look !== 'object' || !x.prefs || typeof x.prefs !== 'object') { skipped += 1; continue; }
      let base = x.name.trim().slice(0, 40), n = base, k = 2;
      while (names.has(n)) { n = `${base.slice(0, 40 - ` (${k})`.length)} (${k})`; k += 1; }
      names.add(n);
      try {
        await store.save('look', `look:${uid().slice(0, 8)}`, { name: n, device: DEVICE_NAMES()[x.device] ? x.device : 'other', saved: typeof x.saved === 'string' ? x.saved : new Date().toISOString(), look: x.look, prefs: x.prefs });
        added += 1;
      } catch { lookOffline(); break; }
    }
    syncLooks();
    toast(t(`${MY}.imported`, { added, skipped }));
    redraw();
  };
  const parse = (txt) => { try { return JSON.parse(txt); } catch { return null; } };
  const all = () => ({ v: 2, themes: items.map((i) => i.data) });
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-fk': 'theme-file', 'aria-label': t(`${MY}.import_file`),
    onchange: () => { const f = file.files[0]; file.value = ''; if (f) f.text().then((txt) => result(parse(txt)), () => result(null)); } });
  const paste = textarea({ rows: 4, class: 'code', 'aria-label': t(`${MY}.paste_label`), 'data-fk': 'theme-paste' });
  const chips = used.size > 1 && h('div', { class: 'row', role: 'group', 'aria-label': t(`${MY}.device`) },
    [['all', t(`${MY}.all`)], ...Object.entries(DEVICE_NAMES()).filter(([k]) => used.has(k))].map(([k, label]) =>
      chip(label, { pressed: lookFilter === k, 'data-fk': `look-filter:${k}`, onclick: () => { lookFilter = k; redraw(); } })));
  return h('div', { class: 'look-tools' },
    chips,
    shown.length > 0
      ? h('ul', { class: 'blocks theme-list' }, shown.map(themeRow))
      : h('p', { class: 'note' }, t(`${MY}.none`)),
    h('div', { class: 'row' },
      menu({ label: t(`${MY}.tools`), 'data-fk': 'theme-tools', items: [
        { label: t(`${MY}.export_all`), icon: 'tabler/download', run: () => download('xo-looks.json', all()) },
        { label: t(`${MY}.copy_text`), icon: 'tabler/copy', run: () => navigator.clipboard.writeText(JSON.stringify(all())).then(() => toast(t(`${MY}.copied`)), () => toast(t(`${MY}.copy_failed`), 'bad')) },
        { label: t(`${MY}.import_file`), icon: 'tabler/upload', run: () => file.click() }] }), file),
    disclosure(t(`${MY}.paste_heading`), [paste, h('div', { class: 'row' }, button(t(`${MY}.import`), { 'data-fk': 'theme-import', onclick: () => result(parse(paste.value)) }))], { id: 'acc-paste-theme', open: accOpen.get('paste-theme') === true, onToggle: (o) => accOpen.set('paste-theme', o) }));
}

// The colour a token has now in each mode, as #rrggbb, read by painting one pixel. The scheme is flipped
// for the instant it takes to read, and nothing is drawn in between.
function themeColours() {
  const root = document.documentElement;
  const keep = root.dataset.scheme;
  const probe = h('div', { style: 'position:absolute;width:0;height:0;pointer-events:none' });
  const ctx = h('canvas', { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const out = { light: {}, dark: {} };
  root.append(probe);
  ['light', 'dark'].forEach((m) => {
    root.dataset.scheme = m;
    L.COLOUR_TOKENS.forEach((k) => {
      probe.style.background = `var(--${k})`;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = getComputedStyle(probe).backgroundColor;
      ctx.fillRect(0, 0, 1, 1);
      const px = ctx.getImageData(0, 0, 1, 1).data;
      out[m][k] = `#${[px[0], px[1], px[2]].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
    });
  });
  root.dataset.scheme = keep;
  probe.remove();
  return out;
}

function colourRow(token, lk, now, names) {
  const cell = (m) => {
    const set = lk.colours[m][token];
    const label = `${names[token]}, ${t(`appearance.colours.${m}`)}`;
    let reset = null;
    const pick = colourField({ value: set || now[m][token], label, onchange: (v) => { L.change((s, l) => { l.colours[m][token] = v; }, { inPlace: true }); reset.hidden = false; } });
    pick.dataset.fk = `col-${token}-${m}`;
    reset = iconButton('arrow-counter-clockwise', `${t('appearance.colours.reset_one')}: ${label}`, { class: 'dial-btn', 'data-fk': `col-${token}-${m}-reset`,
      onclick: () => L.change((s, l) => { delete l.colours[m][token]; }) });
    reset.hidden = !set;
    return h('span', { class: 'colour-cell' }, h('small', { class: 'colour-mode' }, t(`appearance.colours.${m}`)), pick, reset);
  };
  return h('div', { class: 'colour-row' }, h('span', { class: 'colour-name' }, names[token]), cell('light'), cell('dark'));
}

function scheduled() {
  const a = L.active();
  const name = input({ id: 'sch-name', type: 'text', placeholder: t('appearance.scheduled.placeholder'), maxlength: 30 });
  const from = input({ id: 'sch-from', type: 'time', value: '21:00' });
  const to = input({ id: 'sch-to', type: 'time', value: '06:00' });
  const add = () => {
    if (!from.value || !to.value || from.value === to.value) { toast(t('appearance.scheduled.need_times'), 'bad'); return; }
    const id = uid().slice(0, 8);
    L.change((s, lk) => { s.scheduled.push({ id, name: name.value.trim() || t('appearance.scheduled.default_name'), from: from.value, to: to.value, look: JSON.parse(JSON.stringify(lk)) }); });
    L.setEditing(id);
    toast(t('appearance.scheduled.added'));
  };
  return h('div', { class: 'look-tools' },
    h('p', { class: 'note' }, t('appearance.scheduled.note')),
    L.state.scheduled.length > 0 && h('ul', { class: 'blocks' }, L.state.scheduled.map((s) => h('li', {},
      h('span', {}, t('appearance.scheduled.line', { name: s.name, from: fmtTime(s.from), to: fmtTime(s.to) }), a.item?.id === s.id && h('small', {}, ' ', t('appearance.scheduled.showing'))),
      a.item?.id !== s.id && button(t('appearance.scheduled.edit'), { class: 'small', onclick: () => L.setEditing(s.id) }),
      button(t('appearance.scheduled.remove'), { class: 'small', onclick: () => { if (L.editing === s.id) L.setEditing(null); L.change((st) => { st.scheduled = st.scheduled.filter((x) => x.id !== s.id); }); } })))),
    h('div', { class: 'fields' },
      field(t('appearance.scheduled.name'), name),
      field(t('appearance.scheduled.from'), from, null, { half: true }),
      field(t('appearance.scheduled.until'), to, null, { half: true })),
    button(t('appearance.scheduled.add'), { onclick: add }));
}

// ---- Widget and tab colours ----
// A palette is chosen with familyPicker. The look keeps the palette's step 500 (light mode) and step 300 (dark mode), so it paints before the list loads.
function openPalettePicker(name, current, onPick, noneLabel = t('appearance.ident.none')) {
  let dlg = null;
  const pick = (value) => { onPick(value); dlg.close(); };
  const body = h('div', { class: 'ident-pick' },
    familyPicker({ current: current ? `fam:${current}` : null, label: t('appearance.ident.pick', { name }), fk: (th) => `ident-pick-${th.id.slice(4)}`,
      onPick: (th) => pick({ swatch: th.id.slice(4), light: th.swatch, dark: th.dark }) }),
    button(noneLabel, { 'data-fk': 'ident-pick-none', onclick: () => pick(null) }));
  dlg = openDialog(t('appearance.ident.pick_title', { name }), body, { wide: true });
}

function identRow(kind, id, name, lk) {
  const key = kind === 'widgets' ? 'w' : 't';
  const e = lk.ident[kind][id];
  const set = (fn, opts) => L.change((s, l) => { fn(l.ident[kind]); }, opts);
  const swatch = h('button', { type: 'button', class: 'ident-swatch', 'data-fk': `ident-${key}-${id}-${e ? e.swatch : 'none'}`, 'aria-label': t('appearance.ident.pick', { name }),
    title: e ? e.swatch.replace(/-/g, ' ') : t('appearance.ident.none'),
    onclick: () => openPalettePicker(name, e && e.swatch, (v) => set((m) => {
      if (!v) delete m[id];
      else m[id] = { ...(m[id] || { op: 100, title: false }), ...v };
    })) }, e ? '' : '-');
  if (e) swatch.style.setProperty('--swatch', e.light);
  const op = e
    ? dial(t('appearance.ident.opacity'), { id: `d-ident-${key}-${id}`, min: 20, max: 100, step: 5, value: e.op, def: 100, unit: '%', apply: (v, o) => set((m) => { m[id].op = v; }, o) })
    : null;
  const title = kind === 'widgets' && e
    ? toggle(t('appearance.ident.title'), { checked: e.title, 'data-fk': `ident-title-${id}`, 'aria-label': t('appearance.ident.title_for', { name }), onchange: (on) => set((m) => { m[id].title = on; }) })
    : null;
  return h('div', { class: 'ident-row' },
    h('span', { class: 'ident-name' }, name), swatch, op && h('div', { class: 'ident-dial' }, op), title && h('div', { class: 'ident-title' }, title));
}

// Group order for the widget list; a widget with no group (or one not listed) goes under 'other'.
const IDENT_GROUPS = ['screens', 'today', 'time', 'lists', 'money', 'checkins', 'plan', 'other'];

function identBody(lk) {
  const section = (rows, head) => h('section', { class: 'ident-list' }, h('h3', { class: 'ident-head' }, head), rows);
  const groupOf = (k) => { const g = WIDGETS[k].group || 'other'; return IDENT_GROUPS.includes(g) ? g : 'other'; };
  const groups = IDENT_GROUPS.map((g) => {
    const ids = Object.keys(WIDGETS).filter((k) => groupOf(k) === g)
      .map((k) => ({ k, name: t(WIDGETS[k].title) })).sort((a, b) => a.name.localeCompare(b.name));
    return ids.length ? h('div', { class: 'ident-grp' }, h('h4', { class: 'ident-group' }, t(`canvas.groups.${g}`)), ids.map(({ k, name }) => identRow('widgets', k, name, lk))) : null;
  });
  const canvases = store.byKind('canvas').slice().sort((a, b) => (a.data?.order ?? 0) - (b.data?.order ?? 0));
  const tabs = canvases.map((c) => identRow('tabs', c.id, c.data?.title || t('canvas.untitled'), lk));
  return h('div', { class: 'look-tools' },
    h('p', { class: 'hint' }, t('appearance.ident.hint')),
    section(groups, t('appearance.ident.widgets')),
    tabs.length ? section(tabs, t('appearance.ident.tabs')) : h('p', { class: 'note' }, t('appearance.ident.no_tabs')));
}

// Corner radii the Corners choice gives: card, button and chip (40 reads as Round), dialog. Keep in step with CORNERS in boot.js.
const CORNER_PX = { square: [0, 0, 0], soft: [6, 8, 10], round: [10, 40, 14], pill: [20, 40, 20] };
const drawn = (cls, o, text2 = '') => h('span', { class: `${cls} ${cls}-${o}` }, text2);
const cornerSample = (o) => { const el = drawn('corner-sample', o); el.style.borderRadius = `${CORNER_PX[o][0] * 1.5}px`; return el; };

// ---- Text styles: one table, a row for each kind of text, four steppers each ----
const typeGroupOpen = new Map([['body', true]]); // group -> open, kept across redraws
let typeRowOpen = null; // the row open in the narrow form (one at a time)
const r2 = (n) => Number(n.toFixed(2));
const signed = (n, dp = 0) => (n === 0 ? '0' : n > 0 ? `+${n.toFixed(dp)}` : n.toFixed(dp));
function typeStyles(lk, d) {
  const T = text('appearance.text_styles');
  const R = L.TYPE_RANGE;
  const base = lk.base ?? L.autoBase();
  const px = (rem) => Math.round(rem * base);
  const fmtPx = (n) => t('appearance.text_styles.px', { n });
  const fmtLh = (n) => String(r2(n));
  const fmtLs = (n) => String(r2(n));
  const cell = (colName, stepper) => h('div', { class: 'ts-cell' }, h('span', { class: 'ts-col', 'aria-hidden': 'true' }, colName), stepper);
  const rowEl = (id, label, styleRole, cells, summary, changed, onReset) => {
    const roleVar = styleRole.replace(/_/g, '-');
    const nameBtn = h('button', { type: 'button', class: 'ts-name', 'aria-expanded': String(typeRowOpen === id), 'data-fk': `ts-open-${id}`,
      onclick: () => { typeRowOpen = typeRowOpen === id ? null : id; root.querySelectorAll('.ts-row').forEach((r) => { const on = r.dataset.row === typeRowOpen; r.classList.toggle('open', on); r.querySelector('.ts-name').setAttribute('aria-expanded', String(on)); }); } },
      h('span', { class: 'ts-name-text', style: `font-size:var(--fs-${roleVar});font-weight:var(--fw-${roleVar});line-height:var(--lh-${roleVar});letter-spacing:var(--ls-${roleVar})` }, label, changed && h('span', { class: 'ts-dot', 'aria-hidden': 'true' })),
      h('span', { class: 'ts-sum' }, summary));
    const reset = changed && onReset ? iconButton('tabler/arrow-back-up', T.row_reset, { 'data-fk': `ts-reset-${id}`, onclick: onReset }) : h('span');
    return h('div', { class: `ts-row${typeRowOpen === id ? ' open' : ''}`, id: `ts-${id}`, 'data-row': id, 'data-changed': changed ? '' : null },
      nameBtn, h('div', { class: 'ts-cells' }, cells), reset);
  };
  const root = h('div', { class: 'type-styles' });
  // All text: the base size, then the three shifts that apply to every kind.
  const allSum = t('appearance.text_styles.summary', { size: base, weight: signed(lk.wShift), line: `x${r2(lk.lhMul)}`, letter: signed(lk.lsShift, 2) });
  const allRow = rowEl('all', T.all, 'body', [
    cell(T.cols.size, numStep({ value: base, min: 10, max: 96, step: 1, format: fmtPx, inherited: lk.base === null, label: `${T.all}, ${T.cols.size}`, onChange: (v) => setLook({ base: v === L.autoBase() ? null : v }) })),
    cell(T.cols.weight, numStep({ value: lk.wShift, min: R.wShift[0], max: R.wShift[1], step: R.wShift[2], format: (v) => signed(v), inherited: lk.wShift === d.wShift, label: `${T.all}, ${T.cols.weight}`, onChange: (v) => setLook({ wShift: v }) })),
    cell(T.cols.line, numStep({ value: lk.lhMul, min: R.lhMul[0], max: R.lhMul[1], step: R.lhMul[2], format: (v) => `x${r2(v)}`, inherited: lk.lhMul === d.lhMul, label: `${T.all}, ${T.cols.line}`, onChange: (v) => setLook({ lhMul: v }) })),
    cell(T.cols.letter, numStep({ value: lk.lsShift, min: R.lsShift[0], max: R.lsShift[1], step: R.lsShift[2], format: (v) => signed(v, 2), inherited: lk.lsShift === d.lsShift, label: `${T.all}, ${T.cols.letter}`, onChange: (v) => setLook({ lsShift: v }) })),
  ], allSum, lk.base !== null || lk.wShift !== d.wShift || lk.lhMul !== d.lhMul || lk.lsShift !== d.lsShift,
  () => L.change((s, l) => { l.wShift = d.wShift; l.lhMul = d.lhMul; l.lsShift = d.lsShift; }));
  const kindRow = (k) => {
    const def = L.TYPE_ROLES[k], o = lk.fs[k] || {};
    const eff = { size: o.size ?? def.size, weight: o.weight ?? def.weight, lh: o.lh ?? def.lh, ls: o.ls ?? def.ls };
    const name = T.roles[k];
    const part = (key, col, fmt, o2) => cell(T.cols[col], numStep({ value: o2.value, min: o2.min, max: o2.max, step: o2.step, format: fmt, inherited: o[key] === undefined, label: `${name}, ${T.cols[col]}`,
      onChange: (v) => L.change((s, l) => { const cur = { ...(l.fs[k] || {}) }; cur[key] = o2.toStore(v); l.fs[k] = cur; }) }));
    const cells = [
      part('size', 'size', fmtPx, { value: px(eff.size), min: 9, max: 192, step: 1, toStore: (v) => Number((v / base).toFixed(4)) }),
      part('weight', 'weight', String, { value: eff.weight, min: R.weight[0], max: R.weight[1], step: R.weight[2], toStore: (v) => v }),
      part('lh', 'line', fmtLh, { value: eff.lh, min: R.lh[0], max: R.lh[1], step: R.lh[2], toStore: (v) => v }),
      part('ls', 'letter', fmtLs, { value: eff.ls, min: R.ls[0], max: R.ls[1], step: R.ls[2], toStore: (v) => v }),
    ];
    const summary = t('appearance.text_styles.summary', { size: px(eff.size), weight: eff.weight, line: fmtLh(eff.lh), letter: fmtLs(eff.ls) });
    return rowEl(k, name, k, cells, summary, !!lk.fs[k], () => L.change((s, l) => { delete l.fs[k]; }));
  };
  const head = h('div', { class: 'ts-head', 'aria-hidden': 'true' }, ['size', 'weight', 'line', 'letter'].map((c) => h('span', {}, T.cols[c])), h('span'));
  put(root, head, allRow);
  L.TYPE_GROUPS.forEach(([g, roles]) => {
    const open = typeGroupOpen.get(g) === true;
    const body = h('div', { class: 'ts-group-body', hidden: open ? null : '' }, roles.map(kindRow));
    const n = roles.filter((k) => lk.fs[k]).length;
    const btn = h('button', { type: 'button', class: 'ts-group-btn', 'aria-expanded': String(open), 'data-fk': `ts-group-${g}`,
      onclick: () => { const now = typeGroupOpen.get(g) !== true; typeGroupOpen.set(g, now); btn.setAttribute('aria-expanded', String(now)); body.hidden = !now; } }, T.groups[g], n > 0 && ` (${n})`);
    root.append(h('div', { class: 'ts-group' }, btn, body));
  });
  return h('div', { class: 'opt' }, h('p', { class: 'hint' }, T.hint), root);
}

function build(lk, d) {
  items = [];
  ACCS = {};
  advChanged = 0;
  const groupNames = text('appearance.groups');
  const names = text('appearance.colours.tokens');
  const colourGroups = text('appearance.colour_groups');
  const p = L.prefs;
  const defAcc = (key, group, title, o = {}) => { ACCS[key] = { group, title, ...o }; };
  const reg = (group, acc, label, node, o = {}) => {
    if (o.adv) adv(node, o.changed);
    node.dataset.search = `${label} ${groupNames[group]} ${acc ? ACCS[acc].title : ''}`.toLowerCase();
    items.push({ group, acc, label, node, adv: !!o.adv, changed: !!o.changed, sub: o.sub || null });
  };
  const A = (key) => text('appearance.acc')[key];
  const dl = (label, id, key, o) => dial(label, { id, value: lk[key], def: d[key], apply: (v, op) => setLook({ [key]: v }, op), ...o });
  const PRESETS = { zoom: [['smaller', 75], ['standard', 100], ['larger', 125], ['largest', 150]], space: [['smaller', 0.8], ['standard', 1], ['larger', 1.2], ['largest', 1.4]], chrome: [['smaller', 0.8], ['standard', 1], ['larger', 1.2], ['largest', 1.4]] };
  const pct = (label, id, key, min, max, step) => dl(label, id, key, { min, max, step, scale: key === 'zoom' ? 1 : 100, unit: '%', presets: PRESETS[key] || null });
  const chg = (key) => lk[key] !== d[key];
  const fontItem = (label, key, allowSame, hint = null) => {
    const current = lk[key];
    const picker = fontPicker({ value: current, fonts: fontOptions(key, allowSame, current), mono: key === 'mono', label, id: `f-${key}`, onchange: (v) => setLook({ [key]: v }) });
    return h('div', { class: 'opt' }, kit() === 'wa' ? null : h('span', {}, label), picker, hint && h('p', { class: 'hint' }, hint), weightHint(current) && h('p', { class: 'hint' }, weightHint(current)), axisDials(key, current, lk));
  };

  // 1. Colour
  const theme = L.THEMES[lk.theme] || L.THEMES.foliage;
  const fineChanged = lk.theme === 'custom' || ['nh', 'nc', 'wh'].some((k) => lk.c[k] !== theme[k]);
  reg('theme', null, t('appearance.mode'), seg(t('appearance.mode'), 'mode'), { changed: chg('mode') });
  reg('theme', null, t('appearance.colour.theme'), h('div', { class: 'opt' }, h('span', {}, themeLabel(lk)), themeSwatches()), { changed: lk.theme !== d.theme });
  reg('theme', null, t('appearance.colour.accent'), h('div', { class: 'opt' }, h('span', {}, t('appearance.colour.accent')), accentRow()), { changed: lk.c.ah !== d.c.ah });
  defAcc('families', 'theme', A('families'), { open: lk.theme.startsWith('fam:') });
  reg('theme', 'families', A('families'), h('div', { class: 'opt' }, h('p', { class: 'hint' }, t('appearance.families.hint')),
    familyPicker({ current: lk.theme, onPick: (th) => L.change((s, l) => { l.theme = th.id; l.c = { ...th.c }; }) })), { changed: lk.theme.startsWith('fam:') });
  defAcc('fine_tune', 'theme', A('fine_tune'), { reset: () => L.change((s, l) => { l.strength = d.strength; l.c = { ...l.c, nh: theme.nh, nc: theme.nc, ah: theme.ah, ac: theme.ac, wh: theme.wh }; }) });
  reg('theme', 'fine_tune', t('appearance.colour.strength'), dial(t('appearance.colour.strength'), { id: 'd-strength', min: 0.3, max: 1.7, step: 0.05, value: lk.strength, def: d.strength, scale: 100, unit: '%', apply: (v, o) => setLook({ strength: v }, o) }), { adv: true, changed: chg('strength') });
  [['paper_hue', 'nh', 1, '°'], ['paper_amount', 'nc', 1 / 0.05 * 100, '%'], ['accent_hue', 'ah', 1, '°'], ['accent_vivid', 'ac', 100 / 0.22, '%'], ['attention_hue', 'wh', 1, '°']].forEach(([k, key, scale, unit]) => {
    reg('theme', 'fine_tune', t(`appearance.colour.${k}`), colourDial(t(`appearance.colour.${k}`), key, scale, unit), { adv: true, changed: lk.theme === 'custom' || lk.c[key] !== theme[key] });
  });
  if (store.all().length > 0 && !probing && syncLooks()) queueMicrotask(redraw);
  defAcc('my_themes', 'theme', A('my_themes'));
  reg('theme', 'my_themes', t('appearance.swatches.heading'), h('div', { class: 'opt', 'data-fk': 'my-swatches' }, h('span', {}, t('appearance.swatches.heading')),
    savedColours().length ? h('div', { class: 'swatches' }, savedColours().map((c) => h('span', { class: 'my-swatch' },
      h('span', { class: 'xo-colour-chip', style: `--chip:${c}` }), h('code', {}, c),
      iconButton('tabler/trash', t('appearance.swatches.remove', { colour: c }), { onclick: () => removeSavedColour(c).then(redraw, lookOffline) })))) : h('p', { class: 'hint' }, t('appearance.swatches.none'))));
  reg('theme', 'my_themes', t('appearance.my_themes.save'), saveRow());
  reg('theme', 'my_themes', t('appearance.my_themes.heading'), themeTools());
  const now = themeColours();
  L.COLOUR_GROUPS.filter(([g]) => g !== 'modules').forEach(([g, tokens]) => {
    const key = `colours:${g}`;
    const title = text('appearance.acc').colours_prefix.replace('{group}', colourGroups[g]);
    defAcc(key, 'theme', title, { reset: () => L.change((s, l) => { tokens.forEach((k) => { delete l.colours.light[k]; delete l.colours.dark[k]; }); }), resetName: title });
    tokens.forEach((k) => reg('theme', key, names[k], colourRow(k, lk, now, names), { adv: true, changed: !!(lk.colours.light[k] || lk.colours.dark[k]) }));
  });
  defAcc('scheduled', 'theme', A('scheduled'));
  reg('theme', 'scheduled', A('scheduled'), scheduled(), { adv: true, changed: L.state.scheduled.length > 0 });

  // 2. Text
  reg('text', null, t('appearance.display.size'), sizePresets(), { changed: L.presetOf(lk) !== 'regular' });
  reg('text', null, t('appearance.fluid.label'), h('div', { class: 'opt' }, seg(t('appearance.fluid.label'), 'fluid'), h('p', { class: 'hint' }, t('appearance.fluid.hint'))), { changed: chg('fluid') });
  reg('text', null, t('appearance.type.body'), fontItem(t('appearance.type.body'), 'body', false), { changed: chg('body') });
  defAcc('fonts', 'text', A('fonts'), { reset: () => L.change((s, l) => { ['head', 'sub', 'num', 'mono'].forEach((k) => { l[k] = d[k]; }); }) });
  [['headings', 'head', true], ['subheadings', 'sub', true], ['numerals', 'num', true], ['code', 'mono', false]].forEach(([k, key, allow]) => {
    reg('text', 'fonts', t(`appearance.type.${k}`), fontItem(t(`appearance.type.${k}`), key, allow, key === 'sub' ? t('appearance.type.subheadings_hint') : null), { adv: true, changed: chg(key) });
  });
  const typeChanged = Object.keys(lk.fs).length > 0 || lk.wShift !== d.wShift || lk.lhMul !== d.lhMul || lk.lsShift !== d.lsShift;
  defAcc('type', 'text', A('type'), { reset: () => L.change((s, l) => { l.fs = {}; l.wShift = d.wShift; l.lhMul = d.lhMul; l.lsShift = d.lsShift; }) });
  reg('text', 'type', t('appearance.text_styles.heading'), typeStyles(lk, d), { adv: true, changed: typeChanged });

  // Date lines: a strftime pattern for the Today heading, Diary day headings, task due dates and the line under the wordmark.
  defAcc('dates', 'text', t('appearance.dates.heading'), { reset: () => L.change((s) => { s.prefs.dateLines = { today: '', diary: '', due: '', mark: '' }; }) });
  for (const [k, start] of [['today', '%A %-d %B'], ['diary', '%A %-d %B'], ['due', ''], ['mark', '']]) {
    const saved = p.dateLines[k];
    const builder = formatBuilder({ rows: [saved || start], max: 1, onChange: (rows) => setPrefs({ dateLines: { ...L.prefs.dateLines, [k]: rows[0] || '' } }) });
    builder.dataset.fk = `dates-${k}`;
    const resetBtn = button(t('appearance.dates.reset'), { variant: 'row', class: 'link', 'data-fk': `dates-${k}-reset`, onclick: () => setPrefs({ dateLines: { ...L.prefs.dateLines, [k]: '' } }) });
    reg('text', 'dates', t(`appearance.dates.${k}`), h('div', { class: 'opt' }, h('p', { class: 'label' }, t(`appearance.dates.${k}`)), builder, k === 'due' || k === 'mark' ? h('p', { class: 'hint' }, t('appearance.dates.empty_hint')) : null, saved ? resetBtn : null), { changed: !!saved });
  }

  // 3. Layout
  reg('layout', null, t('appearance.form_at.label'), h('div', { class: 'opt' }, seg(t('appearance.form_at.label'), 'formAt'), h('p', { class: 'hint' }, t('appearance.form_at.hint'))), { changed: chg('formAt') });
  reg('layout', null, t('appearance.phone_top.label'), h('div', { class: 'opt' }, cards(t('appearance.phone_top.label'), 'phoneTop', null, { auto: t('appearance.phone_top.auto'), show: t('appearance.phone_top.show'), hide: t('appearance.phone_top.hide') }), h('p', { class: 'hint' }, t('appearance.phone_top.hint'))), { changed: chg('phoneTop') });
  reg('layout', null, t('appearance.shape.corners'), cards(t('appearance.shape.corners'), 'corners', cornerSample), { changed: chg('corners') });
  defAcc('spacing_size', 'layout', A('spacing_size'), { reset: () => L.change((s, l) => { ['space', 'chrome', 'zoom', 'base', 'btnPad', 'btnH', 'btnGap'].forEach((k) => { l[k] = d[k]; }); }) });
  reg('layout', 'spacing_size', t('appearance.display.spacing'), pct(t('appearance.display.spacing'), 'd-space', 'space', 0.5, 6.4, 0.05), { adv: true, changed: chg('space') });
  reg('layout', 'spacing_size', t('appearance.buttons.heading'), h('p', { class: 'label' }, t('appearance.buttons.heading')));
  reg('layout', 'spacing_size', t('appearance.buttons.pad'), pct(t('appearance.buttons.pad'), 'd-btnpad', 'btnPad', 0.4, 1.5, 0.05), { changed: chg('btnPad') });
  reg('layout', 'spacing_size', t('appearance.buttons.height'), dl(t('appearance.buttons.height'), 'd-btnh', 'btnH', { min: 1.75, max: 3, step: 0.125, unit: 'rem' }), { changed: chg('btnH') });
  reg('layout', 'spacing_size', t('appearance.buttons.gap'), pct(t('appearance.buttons.gap'), 'd-btngap', 'btnGap', 0.25, 2, 0.05), { changed: chg('btnGap') });
  reg('layout', 'spacing_size', t('appearance.buttons.hint'), h('p', { class: 'hint' }, t('appearance.buttons.hint')));
  reg('layout', 'spacing_size', t('appearance.display.chrome'), pct(t('appearance.display.chrome'), 'd-chrome', 'chrome', 0.5, 6, 0.05), { adv: true, changed: chg('chrome') });
  reg('layout', 'spacing_size', t('appearance.display.zoom'), pct(t('appearance.display.zoom'), 'd-zoom', 'zoom', 25, 700, 5), { adv: true, changed: chg('zoom') });
  reg('layout', 'spacing_size', t('appearance.type.size'), sizeDial(), { adv: true, changed: chg('base') });
  defAcc('radius', 'layout', A('radius'), { reset: () => L.change((s, l) => { Object.assign(l, { rCard: null, rPill: null, rDialog: null }); }) });
  const radius = (label, id, key, max, i, maxLabel) => {
    const def = CORNER_PX[lk.corners][i];
    reg('layout', 'radius', label, dial(label, { id, min: 0, max, step: 1, value: lk[key] ?? def, def, unit: 'px', maxLabel, apply: (v, o) => setLook({ [key]: v === def ? null : v }, o) }), { adv: true, changed: lk[key] !== null });
  };
  radius(t('appearance.shape.card_radius'), 'd-rcard', 'rCard', 128, 0, '');
  radius(t('appearance.shape.pill_radius'), 'd-rpill', 'rPill', 160, 1, t('appearance.shape.round'));
  radius(t('appearance.shape.dialog_radius'), 'd-rdialog', 'rDialog', 128, 2, '');
  defAcc('lines_texture', 'layout', A('lines_texture'), { reset: () => L.change((s, l) => { l.rule = d.rule; l.texture = d.texture; }) });
  reg('layout', 'lines_texture', t('appearance.shape.rule'), seg(t('appearance.shape.rule'), 'rule'), { adv: true, changed: chg('rule') });
  reg('layout', 'lines_texture', t('appearance.shape.texture'), cards(t('appearance.shape.texture'), 'texture', (o) => drawn('tex-sample', o)), { adv: true, changed: chg('texture') });
  // Background pattern: per device, in the look. The seed is made when a kind is first chosen, so the drawing stays the same.
  const pat = lk.pattern;
  const setPattern = (patch, opts) => L.change((s, l) => { l.pattern = { ...l.pattern, ...patch }; }, opts);
  const newSeed = () => uid().replace(/[^a-z0-9]/gi, '').toLowerCase().padEnd(8, '0').slice(0, 12);
  const kindLabels = text('appearance.pattern.kinds');
  const patSample = (o) => { const el = drawn('pat-sample', o === 'none' ? 'none' : 'on'); previewPattern(el, o); return el; };
  defAcc('pattern', 'layout', A('pattern'), { reset: () => L.change((s, l) => { l.pattern = { ...d.pattern }; }) });
  reg('layout', 'pattern', t('appearance.pattern.kind'), h('div', { class: 'opt' },
    fkAll(optionCards(t('appearance.pattern.kind'), L.PATTERN_KINDS.map((o) => ({ value: o, title: kindLabels[o], sample: patSample(o) })),
      { value: pat.kind, onchange: (v) => setPattern({ kind: v, seed: pat.seed || newSeed() }) }), 'pattern'),
    h('p', { class: 'hint' }, t('appearance.pattern.hint'))), { changed: pat.kind !== 'none' });
  if (pat.kind !== 'none') {
    const sw = h('button', { type: 'button', class: 'ident-swatch', 'data-fk': `pattern-swatch-${pat.swatch || 'accent'}`, 'aria-label': t('appearance.pattern.pick'),
      title: pat.swatch ? pat.swatch.replace(/-/g, ' ') : t('appearance.pattern.accent'),
      onclick: () => openPalettePicker(t('appearance.pattern.swatch'), pat.swatch, (v) => setPattern(v ? { swatch: v.swatch, light: v.light, dark: v.dark } : { swatch: '', light: '', dark: '' }), t('appearance.pattern.accent')) }, pat.swatch ? '' : 'A');
    if (pat.swatch) sw.style.setProperty('--swatch', pat.light);
    reg('layout', 'pattern', t('appearance.pattern.swatch'), h('div', { class: 'opt' }, h('span', {}, t('appearance.pattern.swatch')), sw), { adv: true, changed: !!pat.swatch });
    reg('layout', 'pattern', t('appearance.pattern.strength'), dial(t('appearance.pattern.strength'), { id: 'd-patpct', min: 0, max: 40, step: 1, value: pat.pct, def: d.pattern.pct, unit: '%', apply: (v, o) => setPattern({ pct: v }, o) }), { adv: true, changed: pat.pct !== d.pattern.pct });
    reg('layout', 'pattern', t('appearance.pattern.shuffle'), h('div', { class: 'row' }, button(t('appearance.pattern.shuffle'), { 'data-fk': 'pattern-shuffle', onclick: () => setPattern({ seed: newSeed() }) })), { adv: true, changed: false });
  }
  // Chips: the style of every choice chip, and whether each kind of chip has its own colour (html data-chip-style and data-chip-colour).
  defAcc('chips', 'layout', A('chips'), { reset: () => L.change((s, l) => { l.chips = { ...d.chips }; }) });
  const chipSample = (style) => h('span', { class: 'chip-sample', 'aria-hidden': 'true' },
    [['tag', true], ['place', false], ['focus', false]].map(([kind, on]) => h('span', { class: `chip${on ? ' on' : ''}`, 'data-cs': style, 'data-chip-kind': kind, 'aria-pressed': String(on) },
      on && icon('tabler/check', 'chip-tick'), t(`appearance.chips.sample_${kind}`))));
  const chipCards = fkAll(optionCards(t('appearance.chips.style'), L.CHIP_STYLES.map((o) => ({ value: o, title: t(`appearance.chips.style_${o}`), hint: t(`appearance.chips.hint_${o}`), sample: chipSample(o) })),
    { value: lk.chips.style, onchange: (v) => setLook({ chips: { ...look().chips, style: v } }) }), 'chip-style');
  reg('layout', 'chips', t('appearance.chips.style'), h('div', { class: 'fig-opts' }, chipCards), { changed: lk.chips.style !== d.chips.style });
  reg('layout', 'chips', t('appearance.chips.colour'), h('div', { class: 'opt' },
    toggle(t('appearance.chips.colour'), { checked: lk.chips.colour, 'data-fk': 'chip-colour', onchange: (on) => setLook({ chips: { ...look().chips, colour: on } }) }),
    h('p', { class: 'hint' }, t('appearance.chips.colour_hint'))), { changed: lk.chips.colour !== d.chips.colour });

  defAcc('today_layout', 'layout', A('today_layout'), { reset: () => L.change((s, l) => { ['hero', 'dayline', 'loud', 'line'].forEach((k) => { l[k] = d[k]; }); }) });
  ['hero', 'dayline', 'loud', 'line'].forEach((k) => reg('layout', 'today_layout', t(`appearance.layout.${k}`), cards(t(`appearance.layout.${k}`), k), { adv: true, changed: chg(k) }));

  // Canvas widgets: how a widget on the Canvas screen looks. Per device, in the look.
  defAcc('canvas_widgets', 'layout', A('canvas_widgets'), { reset: () => L.change((s, l) => { ['wChrome', 'wHead', 'wTitleFont', 'wInner', 'wScale', 'wGap', 'cvNav'].forEach((k) => { l[k] = d[k]; }); }) });
  reg('layout', 'canvas_widgets', t('appearance.widgets_look.chrome'), seg(t('appearance.widgets_look.chrome'), 'wChrome'), { changed: chg('wChrome') });
  reg('layout', 'canvas_widgets', t('appearance.widgets_look.nav'), h('div', { class: 'opt' }, seg(t('appearance.widgets_look.nav'), 'cvNav'), h('p', { class: 'hint' }, t('appearance.widgets_look.nav_hint'))), { changed: chg('cvNav') });
  reg('layout', 'canvas_widgets', t('appearance.widgets_look.head'), seg(t('appearance.widgets_look.head'), 'wHead'), { adv: true, changed: chg('wHead') });
  reg('layout', 'canvas_widgets', t('appearance.widgets_look.title_font'), seg(t('appearance.widgets_look.title_font'), 'wTitleFont'), { adv: true, changed: chg('wTitleFont') });
  reg('layout', 'canvas_widgets', t('appearance.widgets_look.inner'), h('div', { class: 'opt' }, seg(t('appearance.widgets_look.inner'), 'wInner'), h('p', { class: 'hint' }, t('appearance.widgets_look.inner_hint'))), { adv: true, changed: chg('wInner') });
  reg('layout', 'canvas_widgets', t('appearance.widgets_look.scale'), dl(t('appearance.widgets_look.scale'), 'd-wscale', 'wScale', { min: 60, max: 600, step: 5, unit: '%', presets: [['smaller', 80], ['standard', 100], ['larger', 125], ['largest', 150]] }), { adv: true, changed: chg('wScale') });
  reg('layout', 'canvas_widgets', t('appearance.widgets_look.gap'), dl(t('appearance.widgets_look.gap'), 'd-wgap', 'wGap', { min: 0, max: 96, step: 1, unit: 'px' }), { adv: true, changed: chg('wGap') });

  // Colourful mode: parts of the screen take their module's colour. Per device, in the look.
  defAcc('colourful', 'theme', A('colourful'), { reset: () => L.change((s, l) => { l.colourful = d.colourful; l.cf = JSON.parse(JSON.stringify(d.cf)); }) });
  const cfChg = lk.colourful !== d.colourful || !same(lk.cf, d.cf);
  reg('theme', 'colourful', t('appearance.colourful.on'), h('div', { class: 'opt' }, toggle(t('appearance.colourful.on'), { checked: lk.colourful, 'data-fk': 'cf-on', onchange: (on) => setLook({ colourful: on }) }), h('p', { class: 'hint' }, t('appearance.colourful.hint'))), { changed: cfChg });
  const cfNames = text('appearance.colourful.parts');
  Object.keys(lk.cf).forEach((k) => {
    const c = lk.cf[k], dc = d.cf[k], off = !lk.colourful || null;
    const setCf = (patch) => L.change((s, l) => { l.cf[k] = { ...l.cf[k], ...patch }; });
    reg('theme', 'colourful', cfNames[k], h('div', { class: 'opt cf-part' },
      toggle(cfNames[k], { checked: c.on, disabled: off, 'data-fk': `cf-${k}`, onchange: (on) => setCf({ on }) }),
      rangeDial({ label: `${cfNames[k]}: ${t('appearance.colourful.strength')}`, min: 0, max: 100, step: 10, value: c.mix, def: dc.mix, unit: '%', 'data-fk': `cf-${k}-mix`, 'aria-disabled': off ? 'true' : null, onChange: (v) => lk.colourful && setCf({ mix: v }) }).node,
      rangeDial({ label: `${cfNames[k]}: ${t('appearance.colourful.opacity')}`, min: 20, max: 100, step: 10, value: c.op, def: dc.op, unit: '%', 'data-fk': `cf-${k}-op`, 'aria-disabled': off ? 'true' : null, onChange: (v) => lk.colourful && setCf({ op: v }) }).node),
      { adv: true, changed: !same(c, dc) });
  });

  // Month colours: a colour for each month, from the seasons, a theme or twelve chosen by hand. Per device, in the look.
  defAcc('months', 'theme', t('appearance.months.heading'), { reset: () => L.change((s, l) => { l.months = JSON.parse(JSON.stringify(d.months)); }) });
  const mo = lk.months, moChg = !same(mo, d.months);
  const setMonths = (patch) => L.change((s, l) => { l.months = { ...l.months, ...patch }; });
  reg('theme', 'months', t('appearance.months.show'), toggle(t('appearance.months.show'), { checked: mo.on, 'data-fk': 'months-on', onchange: (on) => setMonths({ on }) }), { changed: moChg });
  reg('theme', 'months', t('appearance.months.mode'), fkAll(segmented(t('appearance.months.mode'), L.CHOICES.monthMode.map((o) => [o, t(`appearance.months.${o}`)]), { value: mo.mode, onchange: (v) => setMonths({ mode: v }) }), 'months-mode'));
  if (mo.mode === 'theme') {
    reg('theme', 'months', t('appearance.months.theme_pick'), field(t('appearance.months.theme_pick'),
      select([['', t('appearance.months.active')], ...Object.keys(L.THEMES).map((k) => [k, L.THEMES[k].name])], { id: 'months-theme', 'data-fk': 'months-theme', value: mo.theme, onchange: (e) => setMonths({ theme: e.target.value }) })));
  }
  if (mo.mode === 'custom') {
    const monthName = new Intl.DateTimeFormat('en-AU', { month: 'long' });
    for (let i = 0; i < 12; i++) {
      const label = monthName.format(new Date(2026, i, 1));
      const pick = colourField({ value: mo.custom[i] || getComputedStyle(document.documentElement).getPropertyValue(`--month-${i + 1}`).trim() || '#808080', label, 'data-fk': `month-${i + 1}`,
        onchange: (v) => L.change((s, l) => { const c = l.months.custom.slice(); while (c.length < 12) c.push(''); c[i] = v; l.months = { ...l.months, custom: c }; }) });
      reg('theme', 'months', label, field(label, pick), { adv: true, changed: !!mo.custom[i] });
    }
  }

  // 4. Effects
  reg('effects', null, t('appearance.behaviour.pop'), toggle(t('appearance.behaviour.pop'), { checked: p.pop, 'data-fk': 'p-pop', onchange: (on) => setPrefs({ pop: on }, { inPlace: true }) }), { changed: !p.pop });
  reg('effects', null, t('appearance.motion.label'), h('div', { class: 'opt' }, seg(t('appearance.motion.label'), 'motion'), h('p', { class: 'hint' }, t('appearance.motion.hint'))), { changed: chg('motion') });
  // Messages: nine places, size, colours, opacity and an icon for each kind of message.
  const tk = lk.toast;
  const setToast = (fn, o) => L.change((s, l) => { fn(l.toast); }, o);
  defAcc('messages', 'effects', A('messages'), { reset: () => L.change((s, l) => { s.prefs.toastAt = 'bottom-center'; l.toast = JSON.parse(JSON.stringify(d.toast)); }) });
  const placeGrid = () => {
    const cells = L.TOAST_AT.map((o) => h('button', { type: 'button', role: 'radio', class: 'toast-grid-cell', 'aria-checked': String(p.toastAt === o), 'aria-label': t(`appearance.toast_at.${o}`),
      title: t(`appearance.toast_at.${o}`), tabindex: p.toastAt === o ? '0' : '-1', 'data-fk': `p-toast-at-${o}`, onclick: () => setPrefs({ toastAt: o }) }));
    const grid = h('div', { class: 'toast-grid', role: 'radiogroup', 'aria-label': t('appearance.toast_at.label') }, ...cells);
    grid.addEventListener('keydown', (e) => {
      const i = cells.indexOf(document.activeElement);
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 }[e.key];
      if (i < 0 || !step) return;
      const n = i + step;
      if (n < 0 || n > 8 || (Math.abs(step) === 1 && Math.floor(n / 3) !== Math.floor(i / 3))) return;
      e.preventDefault();
      setPrefs({ toastAt: L.TOAST_AT[n] });
      requestAnimationFrame(() => document.querySelector(`[data-fk="p-toast-at-${L.TOAST_AT[n]}"]`)?.focus());
    });
    return h('div', { class: 'opt' }, grid);
  };
  reg('effects', 'messages', t('appearance.toast_at.label'), placeGrid(), { changed: p.toastAt !== 'bottom-center' });
  const sample = button(t('appearance.messages.sample'), { variant: 'ghost', 'data-fk': 'toast-sample', onclick: () => {
    L.TOAST_KINDS.forEach((k) => notify(t('appearance.messages.sample_text', { kind: t(`appearance.messages.kinds.${k}`) }), { kind: k, cat: 'general' }));
  } });
  reg('effects', 'messages', t('appearance.messages.sample'), h('div', { class: 'opt' }, sample), { changed: false });
  [['w', 60, 800, 10, 'd-toast-w'], ['fs', 80, 640, 5, 'd-toast-fs'], ['op', 40, 100, 5, 'd-toast-op'], ['pad', 50, 1200, 5, 'd-toastpad']].forEach(([key, min, max, step, id]) => {
    const label = t(`appearance.messages.${key}`);
    reg('effects', 'messages', label, dial(label, { id, min, max, step, value: tk[key], def: d.toast[key], unit: '%', apply: (v, o) => setToast((x) => { x[key] = v; }, o) }), { changed: tk[key] !== d.toast[key] });
  });
  const toastShadows = text('appearance.messages.shadows');
  reg('effects', 'messages', t('appearance.messages.shadow'), fkAll(segmented(t('appearance.messages.shadow'), L.TOAST_SHADOWS.map((o) => [o, toastShadows[o]]), { value: tk.shadow, onchange: (v) => setToast((x) => { x.shadow = v; }) }), 'toast-shadow'), { adv: true, changed: tk.shadow !== d.toast.shadow });
  if (tk.shadow !== 'none') {
    const liftLabel = t('appearance.messages.lift');
    reg('effects', 'messages', liftLabel, dial(liftLabel, { id: 'd-toastlift', min: 0, max: 192, step: 1, value: tk.lift, def: d.toast.lift, unit: 'px', apply: (v, o) => setToast((x) => { x.lift = v; }, o) }), { adv: true, changed: tk.lift !== d.toast.lift });
    const scLabel = t('appearance.messages.shadow_colour');
    const scPick = colourField({ value: tk.shadowColour || now.light.ink || '#808080', label: scLabel, onchange: (v) => setToast((x) => { x.shadowColour = v; }) });
    scPick.dataset.fk = 'toast-shadowColour';
    const scClear = iconButton('arrow-counter-clockwise', `${t('appearance.messages.clear')}: ${scLabel}`, { class: 'dial-btn', 'data-fk': 'toast-shadowColour-reset', onclick: () => setToast((x) => { x.shadowColour = ''; }) });
    scClear.hidden = !tk.shadowColour;
    reg('effects', 'messages', scLabel, h('div', { class: 'colour-row' }, h('span', { class: 'colour-name' }, scLabel), h('span', { class: 'colour-cell' }, scPick, scClear),
      !tk.shadowColour && h('small', { class: 'colour-mode' }, t('appearance.messages.theme'))), { adv: true, changed: !!tk.shadowColour });
  }
  L.TOAST_KINDS.forEach((kind) => ['bg', 'ink'].forEach((part) => {
    const kindName = t(`appearance.messages.kinds.${kind}`);
    const label = t(`appearance.messages.${part}`, { kind: kindName });
    const cur = tk.kinds[kind] && tk.kinds[kind][part];
    const pick = colourField({ value: cur || now.light[part === 'bg' ? 'ink' : 'paper'] || '#808080', label, onchange: (v) => setToast((x) => { x.kinds[kind] = { ...(x.kinds[kind] || {}), [part]: v }; }) });
    pick.dataset.fk = `toast-${kind}-${part}`;
    const clear = iconButton('arrow-counter-clockwise', `${t('appearance.messages.clear')}: ${label}`, { class: 'dial-btn', 'data-fk': `toast-${kind}-${part}-reset`,
      onclick: () => setToast((x) => { if (x.kinds[kind]) { x.kinds[kind] = { ...x.kinds[kind], [part]: '' }; if (!x.kinds[kind].bg && !x.kinds[kind].ink) delete x.kinds[kind]; } }) });
    clear.hidden = !cur;
    reg('effects', 'messages', label, h('div', { class: 'colour-row' }, h('span', { class: 'colour-name' }, label), h('span', { class: 'colour-cell' }, pick, clear),
      !cur && h('small', { class: 'colour-mode' }, t('appearance.messages.theme'))), { changed: !!cur });
  }));
  L.TOAST_ICONS.forEach((cat) => {
    const label = t('appearance.messages.icon', { cat: t(`appearance.messages.cats.${cat}`) });
    const def = cat === 'bad' ? 'tabler/alert-triangle' : CAT_ICON[cat];
    const btn = iconButton(tk.icons[cat] || def, label, { 'data-fk': `toast-icon-${cat}`, class: 'toast-icon-btn' });
    btn.addEventListener('click', () => openIconPicker(btn, { value: tk.icons[cat] || def, def, title: label,
      onpick: (v) => setToast((x) => { if (v) x.icons[cat] = v; else delete x.icons[cat]; }) }));
    reg('effects', 'messages', label, h('div', { class: 'toast-icon-row' }, h('span', {}, label), btn), { adv: true, changed: !!tk.icons[cat] });
  });
  reg('effects', null, t('appearance.tips.label'), h('div', { class: 'opt' },
    fkAll(segmented(t('appearance.tips.label'), [['rich', t('appearance.tips.rich')], ['plain', t('appearance.tips.plain')]],
      { value: p.tips, onchange: (v) => setPrefs({ tips: v }) }), 'p-tips'),
    h('p', { class: 'hint' }, t('appearance.tips.hint'))), { adv: true, changed: p.tips !== 'rich' });
  reg('effects', null, t('appearance.tips.gap'), h('div', { class: 'opt' },
    dial(t('appearance.tips.gap'), { id: 'd-tipgap', min: 0, max: 384, step: 2, unit: 'px', value: p.tipGap, def: 16, apply: (v) => setPrefs({ tipGap: v }) }),
    h('p', { class: 'hint' }, t('appearance.tips.gap_hint'))), { changed: p.tipGap !== 16 });
  reg('effects', null, t('appearance.tips.delay'), h('div', { class: 'opt' },
    dial(t('appearance.tips.delay'), { id: 'd-tipdelay', min: 0, max: 3000, step: 50, unit: 'ms', value: p.tipDelay, def: 450, apply: (v) => setPrefs({ tipDelay: v }) })), { adv: true, changed: p.tipDelay !== 450 });
  reg('effects', null, t('appearance.menu_by_use'), h('div', { class: 'opt' },
    toggle(t('appearance.menu_by_use'), { checked: p.menuByUse, 'data-fk': 'p-menubyuse', onchange: (on) => setPrefs({ menuByUse: on }, { inPlace: true }) })), { adv: true, changed: !p.menuByUse });
  defAcc('glass', 'effects', A('glass'), { reset: () => L.change((s, l) => { l.glassAlpha = d.glassAlpha; l.glassBlur = d.glassBlur; }) });
  const glassOn = lk.glassAlpha > 0;
  reg('effects', 'glass', t('appearance.glass_toggle'), h('div', { class: 'opt' }, toggle(t('appearance.glass_toggle'), { checked: glassOn, 'data-fk': 'glass-on', onchange: (on) => setLook({ glassAlpha: on ? 18 : 0 }) }), h('p', { class: 'hint' }, t('appearance.glass.hint'))), { adv: true, changed: glassOn || lk.glassBlur !== d.glassBlur });
  if (glassOn) {
    reg('effects', 'glass', t('appearance.glass.alpha'), dial(t('appearance.glass.alpha'), { id: 'd-glassalpha', min: 0, max: 60, step: 5, value: lk.glassAlpha, def: d.glassAlpha, unit: '%', apply: (v, o) => setLook({ glassAlpha: v }, o) }), { adv: true, changed: false });
    reg('effects', 'glass', t('appearance.glass.blur'), dial(t('appearance.glass.blur'), { id: 'd-glassblur', min: 0, max: 120, step: 1, value: lk.glassBlur, def: d.glassBlur, unit: 'px', apply: (v, o) => setLook({ glassBlur: v }, o) }), { adv: true, changed: false });
  }
  defAcc('popovers', 'effects', A('popovers'), { reset: () => L.change((s, l) => { l.pop = { ...d.pop }; l.dlg = { ...d.dlg }; }) });
  const popColour = (key, token) => {
    const label = t(`appearance.pop.${key}`);
    const pick = colourField({ value: lk.pop[key] || now.light[token] || '#808080', label, onchange: (v) => L.change((s, l) => { l.pop[key] = v; }) });
    pick.dataset.fk = `pop-${key}`;
    const clear = iconButton('arrow-counter-clockwise', `${t('appearance.pop.clear')}: ${label}`, { class: 'dial-btn', 'data-fk': `pop-${key}-reset`,
      onclick: () => L.change((s, l) => { l.pop[key] = ''; }) });
    clear.hidden = !lk.pop[key];
    return h('div', { class: 'colour-row' }, h('span', { class: 'colour-name' }, label), h('span', { class: 'colour-cell' }, pick, clear),
      !lk.pop[key] && h('small', { class: 'colour-mode' }, t('appearance.pop.theme')));
  };
  reg('effects', 'popovers', t('appearance.pop.bg'), popColour('bg', 'paper'), { adv: true, changed: !!lk.pop.bg });
  reg('effects', 'popovers', t('appearance.pop.ink'), popColour('ink', 'ink'), { adv: true, changed: !!lk.pop.ink });
  reg('effects', 'popovers', t('appearance.pop.op'), dial(t('appearance.pop.op'), { id: 'd-popop', min: 40, max: 100, step: 5, value: lk.pop.op, def: d.pop.op, unit: '%', apply: (v, o) => L.change((s, l) => { l.pop.op = v; }, o) }), { adv: true, changed: lk.pop.op !== d.pop.op });
  reg('effects', 'popovers', t('appearance.pop.blur'), h('div', { class: 'opt' }, dial(t('appearance.pop.blur'), { id: 'd-popblur', min: 0, max: 120, step: 1, value: lk.pop.blur, def: d.pop.blur, unit: 'px', apply: (v, o) => L.change((s, l) => { l.pop.blur = v; }, o) }), h('p', { class: 'hint' }, t('appearance.pop.blur_hint'))), { adv: true, changed: lk.pop.blur !== d.pop.blur });
  reg('effects', 'popovers', t('appearance.dlg.op'), dial(t('appearance.dlg.op'), { id: 'd-dlgop', min: 40, max: 100, step: 5, value: lk.dlg.op, def: d.dlg.op, unit: '%', apply: (v, o) => L.change((s, l) => { l.dlg.op = v; }, o) }), { adv: true, changed: lk.dlg.op !== d.dlg.op });
  reg('effects', 'popovers', t('appearance.dlg.blur'), dial(t('appearance.dlg.blur'), { id: 'd-dlgblur', min: 0, max: 120, step: 1, value: lk.dlg.blur, def: d.dlg.blur, unit: 'px', apply: (v, o) => L.change((s, l) => { l.dlg.blur = v; }, o) }), { adv: true, changed: lk.dlg.blur !== d.dlg.blur });
  defAcc('figures', 'effects', A('figures'), { reset: () => L.change((s, l) => { l.figure = d.figure; l.fig = { ...d.fig }; }) });
  reg('effects', 'figures', t('appearance.figure.label'), h('div', { class: 'fig-opts' }, cards(t('appearance.figure.label'), 'figure', (o) => drawn('fig-sample', o, '12'))), { adv: true, changed: chg('figure') });
  const fg = lk.fig;
  const figSet = (patch, o) => L.change((s, l) => { Object.assign(l.fig, patch); }, o);
  const figDial = (key, id, min, max, step, unit, extra = {}) => {
    const label = t(`appearance.figure.${key}`);
    reg('effects', 'figures', label, dial(label, { id, min, max, step, value: fg[extra.field || key], def: d.fig[extra.field || key], unit, ...extra.dial,
      apply: (v, o) => figSet({ [extra.field || key]: v }, o) }), { adv: true, changed: fg[extra.field || key] !== d.fig[extra.field || key] });
  };
  figDial('size', 'd-figsize', 60, 800, 5, '%');
  const themeR = CORNER_PX[lk.corners][0];
  reg('effects', 'figures', t('appearance.figure.corners'), dial(t('appearance.figure.corners'), { id: 'd-figradius', min: 0, max: 128, step: 1, value: fg.radius ?? themeR, def: themeR, unit: 'px',
    presets: [['theme', themeR]], apply: (v, o) => figSet({ radius: v === themeR ? null : v }, o) }), { adv: true, changed: fg.radius !== null });
  figDial('pad', 'd-figpad', 0, 800, 5, '%');
  figDial('border', 'd-figborder', 0, 16, 0.5, 'px');
  const figColour = (key, token) => {
    const label = t(`appearance.figure.${key}`);
    const pick = colourField({ value: fg[key] || now.light[token] || '#808080', label, onchange: (v) => figSet({ [key]: v }) });
    pick.dataset.fk = `fig-${key}`;
    const clear = iconButton('arrow-counter-clockwise', `${t('appearance.figure.clear')}: ${label}`, { class: 'dial-btn', 'data-fk': `fig-${key}-reset`,
      onclick: () => figSet({ [key]: '' }) });
    clear.hidden = !fg[key];
    return h('div', { class: 'colour-row' }, h('span', { class: 'colour-name' }, label), h('span', { class: 'colour-cell' }, pick, clear),
      !fg[key] && h('small', { class: 'colour-mode' }, t('appearance.figure.theme')));
  };
  reg('effects', 'figures', t('appearance.figure.bg'), figColour('bg', 'surface'), { adv: true, changed: !!fg.bg });
  reg('effects', 'figures', t('appearance.figure.ink'), figColour('ink', 'ink'), { adv: true, changed: !!fg.ink });
  const figSeg = (key, options) => {
    const label = t(`appearance.figure.${key}`);
    const el = segmented(label, options.map((o) => [o, text('appearance.figure.options')[key][o]]), { value: fg[key], onchange: (v) => figSet({ [key]: v }) });
    return fkAll(el, `fig-${key}`);
  };
  reg('effects', 'figures', t('appearance.figure.align'), figSeg('align', ['start', 'center', 'end']), { adv: true, changed: fg.align !== d.fig.align });
  reg('effects', 'figures', t('appearance.figure.label_pos'), figSeg('label', ['below', 'above']), { adv: true, changed: fg.label !== d.fig.label });

  // 5. Modules: each screen switched on or off for every device, and its colour on this device
  const moduleNames = text('app.nav');
  const moreSub = text('app.more_sub');
  const conceptTokens = MODULES.map((m) => `concept-${m.id}`);
  reg('modules', null, t('appearance.modules.hint'), h('p', { class: 'hint' }, t('appearance.modules.hint')));
  MODULES.forEach((m) => {
    const sw = toggle(moduleNames[m.id], { checked: isOn(m.id), disabled: m.core || null, 'data-fk': `mod:${m.id}`,
      onchange: (on) => setSwitch(m.id, on).then(redraw, (err) => { toast(err.message, 'bad'); redraw(); }) });
    // The module's functions: each its own switch, dimmed while the module is off.
    const fnNames = text('appearance.modules.functions');
    const fns = functionsOf(m.id).map((id) => h('li', {}, toggle(fnNames[id].name, { checked: isOn(id), disabled: !isOn(m.id) || null, 'data-fk': `mod:${id}`,
      onchange: (on) => setSwitch(id, on).then(redraw, (err) => { toast(err.message, 'bad'); redraw(); }) }), h('p', { class: 'hint' }, fnNames[id].hint)));
    reg('modules', null, moduleNames[m.id], h('div', { class: 'opt' }, sw, h('p', { class: 'hint' }, m.core ? t('appearance.modules.core') : moreSub[m.id]), fns.length > 0 && h('ul', { class: 'mod-fns' }, fns)),
      { changed: !isOn(m.id) || functionsOf(m.id).some((id) => !isOn(id)) });
  });
  reg('modules', null, t('appearance.modules.tint'), h('div', { class: 'opt' }, toggle(t('appearance.modules.tint'), { checked: p.conceptNav, 'data-fk': 'p-conceptnav', onchange: (on) => setPrefs({ conceptNav: on }) }),
    h('p', { class: 'hint' }, t('appearance.modules.tint_hint'))), { changed: !p.conceptNav });
  reg('modules', null, t('appearance.modules.today_colour'), h('div', { class: 'opt' }, seg(t('appearance.modules.today_colour'), 'todayColour'),
    h('p', { class: 'hint' }, t('appearance.modules.today_colour_hint'))), { changed: chg('todayColour') });
  defAcc('concepts', 'modules', A('concepts'), { reset: () => L.change((s, l) => { conceptTokens.forEach((k) => { delete l.colours.light[k]; delete l.colours.dark[k]; }); }) });
  MODULES.forEach((m) => reg('modules', 'concepts', `${t('appearance.modules.colour')}: ${moduleNames[m.id]}`, colourRow(`concept-${m.id}`, lk, now, names), { adv: true, changed: !!(lk.colours.light[`concept-${m.id}`] || lk.colours.dark[`concept-${m.id}`]) }));

  // 6. Screens
  const kitLabels = { xo: t('appearance.kit.xo'), daisy: t('appearance.kit.daisy'), wa: t('appearance.kit.wa'), ribbon: t('appearance.kit.ribbon') };
  reg('screens', null, t('appearance.kit.label'), h('div', { class: 'opt' }, cards(t('appearance.kit.label'), 'kit', null, kitLabels), h('p', { class: 'hint' }, t('appearance.kit.hint'))), { changed: chg('kit') });
  reg('screens', null, t('appearance.layout2.label'), h('div', { class: 'opt' }, cards(t('appearance.layout2.label'), 'layout2', null, { on: t('appearance.layout2.on'), off: t('appearance.layout2.off') }), h('p', { class: 'hint' }, t('appearance.layout2.hint'))), { changed: chg('layout2') });
  reg('screens', null, t('appearance.behaviour.clock'), fkAll(segmented(t('appearance.behaviour.clock'), [['12', t('appearance.behaviour.clock_12')], ['24', t('appearance.behaviour.clock_24')]],
    { value: p.clock24 ? '24' : '12', onchange: (v) => { setPrefs({ clock24: v === '24' }); kvSet('clock24', v === '24').catch(() => {}); } }), 'clock'), { changed: p.clock24 });
  reg('screens', null, t('appearance.behaviour.start'), h('div', { class: 'opt' }, fkAll(segmented(t('appearance.behaviour.start'), L.START_CHOICES.map((o) => [o, text('appearance.behaviour.start_choices')[o]]),
    { value: p.start, onchange: (v) => setPrefs({ start: v }) }), 'start'), h('p', { class: 'hint' }, t('appearance.behaviour.start_hint'))), { changed: p.start !== 'auto' });
  reg('screens', null, t('appearance.behaviour.header_title'), field(t('appearance.behaviour.header_title'), input({ id: 'p-title', type: 'text', maxlength: 24, value: p.title, 'data-fk': 'p-title', onchange: later((v) => setPrefs({ title: v })) }), null, { half: true }), { changed: p.title !== 'XO' });
  reg('screens', null, t('appearance.behaviour.call_me'), field(t('appearance.behaviour.call_me'), input({ id: 'p-call', type: 'text', maxlength: 30, value: p.callMe, placeholder: t('appearance.behaviour.call_me_placeholder'), 'data-fk': 'p-call', onchange: later((v) => setPrefs({ callMe: v })) }), t('appearance.behaviour.call_me_hint'), { half: true }), { changed: p.callMe !== 'Peej' });
  // Wordmark designer: the app name drawn in a shape. Font and weight stay in Text, App name.
  defAcc('wordmark', 'screens', A('wordmark'), { reset: () => L.change((s, l) => { l.mark = JSON.parse(JSON.stringify(d.mark)); }) });
  const mk = lk.mark;
  const markSet = (patch, o) => L.change((s, l) => { Object.assign(l.mark, patch); }, o);
  const drawSet = (patch, o) => L.change((s, l) => { Object.assign(l.mark.draw, patch); }, o);
  const isTpl = (tpl) => mk.shape === 'drawn' && mk.draw.kind === tpl.kind && JSON.stringify(mk.draw.pts) === JSON.stringify(tpl.pts);
  const tplName = Object.keys(L.MARK_TEMPLATES).find((k) => isTpl(L.MARK_TEMPLATES[k])) || '';
  const tplLabels = text('appearance.mark.templates');
  const tplOpts = ['none', ...Object.keys(L.MARK_TEMPLATES)].map((k) => [k, tplLabels[k]]);
  // Saved shapes live on the account as `mark_shape` items, newest first.
  const myShapes = () => store.byKind('mark_shape').filter((i) => i.data && i.data.draw).sort((x, y) => String(y.data.saved).localeCompare(String(x.data.saved)));
  const offline = () => toast(t('appearance.mark.my_shapes.offline'), 'bad');
  const useShape = (it) => markSet({ shape: 'drawn', draw: L.cleanMarkDraw(it.data.draw) });
  const writeShape = (id, data, msg) => store.save('mark_shape', id, data).then(() => { if (msg) toast(msg); redraw(); }, offline);
  const startRow = (key, label, on, run) => button(label, { variant: on ? 'primary' : 'ghost', 'aria-pressed': String(on), 'data-fk': `mark-start:${key}`, onclick: run });
  // The "Start from" row: a wrapping row of pressed buttons, so every name shows in full. Saved shapes follow the templates (a list when there are many).
  const markStart = () => {
    const saved = myShapes();
    const many = saved.length > 8;
    const cur = mk.shape === 'none' ? 'none' : tplName;
    const row = h('div', { class: 'mark-start-row', role: 'group', 'aria-label': t('appearance.mark.start') },
      tplOpts.map(([k, label]) => startRow(k, label, k === cur, () => {
        if (k === 'none') markSet({ shape: 'none' });
        else L.change((s, l) => { l.mark.shape = 'drawn'; Object.assign(l.mark.draw, JSON.parse(JSON.stringify(L.MARK_TEMPLATES[k]))); });
      })),
      !many && saved.map((it) => startRow(`saved:${it.id}`, it.data.name, false, () => useShape(it))));
    const pick = many && field(t('appearance.mark.my_shapes.pick'),
      select([['', t('appearance.mark.my_shapes.pick')], ...saved.map((it) => [it.id, it.data.name])], { id: 'mark-pick', 'data-fk': 'markshape-pick', value: '',
        onchange: (e) => { const it = saved.find((x) => x.id === e.target.value); if (it) useShape(it); } }), null, { half: true });
    return h('div', { class: 'opt mark-start' }, h('span', {}, t('appearance.mark.start')), row, pick);
  };
  // The My shapes box: a name field with Save, then the list with a menu on each row.
  const markShapesBox = () => {
    const my = 'appearance.mark.my_shapes';
    const name = input({ id: 'mark-shape-name', type: 'text', maxlength: 40, placeholder: t(`${my}.placeholder`), 'aria-label': t(`${my}.heading`), 'data-fk': 'markshape-name' });
    const save = button(t(`${my}.save`), { variant: 'primary', disabled: mk.shape === 'none' || null, 'data-fk': 'markshape-save', onclick: () => {
      const nm = (name.value || '').trim().slice(0, 40);
      if (!nm) { toast(t(`${my}.need_name`)); name.focus(); return; }
      writeShape(`mark_shape:${uid().slice(0, 8)}`, { name: nm, saved: new Date().toISOString(), draw: L.cleanMarkDraw(mk.draw) }, t(`${my}.saved`, { name: nm }));
    } });
    const rename = (it, anchor) => {
      const box = input({ type: 'text', maxlength: 40, value: it.data.name, 'aria-label': t(`${my}.rename`), 'data-fk': 'markshape-rename' });
      let pop = null;
      const go = () => {
        const nm = (box.value || '').trim().slice(0, 40);
        if (!nm) { box.focus(); return; }
        pop.close();
        writeShape(it.id, { ...it.data, name: nm });
      };
      box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      pop = openPopover({ title: t(`${my}.rename`), anchor, body: h('div', { class: 'panel' }, box,
        h('div', { class: 'row' }, button(t(`${my}.rename`), { variant: 'primary', 'data-fk': 'markshape-rename-ok', onclick: go }), button(t('common.cancel'), { onclick: () => pop.close() }))) });
      box.focus();
    };
    const confirm = (text, label, variant, run) => {
      let dlg = null;
      dlg = openDialog(label, h('div', { class: 'panel' }, h('p', {}, text),
        h('div', { class: 'row' }, button(label, { variant, 'data-fk': 'markshape-confirm', onclick: () => { dlg.close(); run(); } }), button(t('common.cancel'), { onclick: () => dlg.close() }))));
    };
    const rows = myShapes().map((it) => {
      const nm = it.data.name;
      const dr = L.cleanMarkDraw(it.data.draw);
      const src = `data:image/svg+xml;utf8,${encodeURIComponent(L.markSvg(dr, { fill: dr.fill || '#808080', stroke: dr.stroke || '#1a1a1a', inner: '' }))}`;
      const mn = menu({ label: t(`${my}.actions`, { name: nm }), 'data-fk': `markshape-menu:${it.id}`, items: [
        { label: t(`${my}.use`), run: () => useShape(it) },
        { label: t(`${my}.update`), disabled: mk.shape === 'none', run: () => confirm(t(`${my}.update_confirm`, { name: nm }), t(`${my}.update`), 'primary', () => writeShape(it.id, { ...it.data, saved: new Date().toISOString(), draw: L.cleanMarkDraw(mk.draw) })) },
        { label: t(`${my}.rename`), run: () => rename(it, mn) },
        { label: t(`${my}.delete`), run: () => confirm(t(`${my}.delete_confirm`, { name: nm }), t(`${my}.delete`), 'danger', () => store.remove(it.id).then(redraw, offline)) },
      ] });
      return h('li', { class: 'mark-shape-row' }, h('img', { class: 'mark-shape-thumb', src, alt: nm, width: 40, height: 40 }), h('span', { class: 'mark-shape-name' }, nm), mn);
    });
    return h('div', { class: 'opt mark-shapes' }, h('span', {}, t(`${my}.heading`)),
      h('div', { class: 'mark-shape-save' }, name, save),
      rows.length ? h('ul', { class: 'mark-shape-list' }, rows) : h('p', { class: 'hint' }, t(`${my}.none`)));
  };
  reg('screens', 'wordmark', t('appearance.mark.sample'), h('div', { class: 'mark-sample' }, h('p', { class: 'brand' }, h('span', { class: 'brand-mark' }, h('span', { class: 'brand-text' }, p.title)))), {});
  reg('screens', 'wordmark', t('appearance.mark.editor'), h('div', { class: 'mark-editor' },
    h('p', { class: 'hint' }, t('appearance.mark.editor_hint')),
    markToolbar(() => L.change((s, l) => { l.mark.shape = 'none'; l.mark.draw = JSON.parse(JSON.stringify(d.mark.draw)); }), mk.shape === 'drawn'),
    markStage(mk, (kind, pts) => L.change((s, l) => { l.mark.shape = 'drawn'; Object.assign(l.mark.draw, { kind, pts }); })),
    markStart(),
    markShapesBox()), { changed: mk.shape !== d.mark.shape });
  reg('screens', 'wordmark', t('appearance.mark.size'), dial(t('appearance.mark.size'), { id: 'd-marksize', min: 60, max: 1200, step: 5, value: mk.size, def: d.mark.size, unit: '%', apply: (v, o) => markSet({ size: v }, o) }), { changed: mk.size !== d.mark.size });
  reg('screens', 'wordmark', t('appearance.mark.pad'), dial(t('appearance.mark.pad'), { id: 'd-markpad', min: 0, max: 1000, step: 5, value: mk.pad, def: d.mark.pad, unit: '%', apply: (v, o) => markSet({ pad: v }, o) }), { adv: true, changed: mk.pad !== d.mark.pad });
  const drawDial = (key, id, label, max, unit) => reg('screens', 'wordmark', label, dial(label, { id, min: 0, max, step: 1, value: mk.draw[key], def: d.mark.draw[key], unit, apply: (v, o) => drawSet({ [key]: v }, o) }), { changed: mk.draw[key] !== d.mark.draw[key] });
  const markColour = (key, token, label = t(`appearance.mark.${key}`), get = () => mk[key], save = (v) => markSet({ [key]: v })) => {
    const pick = colourField({ value: get() || now.light[token] || '#808080', label, onchange: save });
    pick.dataset.fk = `mark-${key}`;
    const clear = iconButton('arrow-counter-clockwise', `${t('appearance.mark.clear')}: ${label}`, { class: 'dial-btn', 'data-fk': `mark-${key}-reset`,
      onclick: () => save('') });
    clear.hidden = !get();
    return h('div', { class: 'colour-row' }, h('span', { class: 'colour-name' }, label), h('span', { class: 'colour-cell' }, pick, clear),
      !get() && h('small', { class: 'colour-mode' }, t('appearance.mark.theme')));
  };
  const drawColour = (key, token) => markColour(`draw-${key}`, token, t(`appearance.mark.${key}`), () => mk.draw[key], (v) => drawSet({ [key]: v }));
  reg('screens', 'wordmark', t('appearance.mark.fill'), drawColour('fill', 'leaf'), { changed: !!mk.draw.fill });
  drawDial('fillOp', 'd-markfillop', t('appearance.mark.fill_op'), 100, '%');
  reg('screens', 'wordmark', t('appearance.mark.stroke'), drawColour('stroke', 'ink'), { changed: !!mk.draw.stroke });
  drawDial('strokeW', 'd-markstrokew', t('appearance.mark.stroke_w'), 128, 'px');
  drawDial('strokeOp', 'd-markstrokeop', t('appearance.mark.stroke_op'), 100, '%');
  drawDial('blur', 'd-markblur', t('appearance.mark.blur'), 120, 'px');
  drawDial('radius', 'd-markradius', t('appearance.mark.radius'), 50, '%');
  reg('screens', 'wordmark', t('appearance.mark.square'), toggle(t('appearance.mark.square'), { checked: mk.draw.square, 'data-fk': 'mark-square', onchange: (on) => drawSet({ square: on }) }), { changed: mk.draw.square !== d.mark.draw.square });
  reg('screens', 'wordmark', t('appearance.mark.bg'), markColour('bg', 'leaf'), { adv: true, changed: !!mk.bg });
  reg('screens', 'wordmark', t('appearance.mark.ink'), markColour('ink', 'ink'), { adv: true, changed: !!mk.ink });
  reg('screens', 'wordmark', t('appearance.mark.shadowColour'), markColour('shadowColour', 'ink'), { adv: true, changed: !!mk.shadowColour });
  const shadowOpts = text('appearance.mark.shadows');
  reg('screens', 'wordmark', t('appearance.mark.shadow'), fkAll(segmented(t('appearance.mark.shadow'), L.MARK_SHADOWS.map((o) => [o, shadowOpts[o]]), { value: mk.shadow, onchange: (v) => markSet({ shadow: v }) }), 'mark-shadow'), { adv: true, changed: mk.shadow !== d.mark.shadow });
  reg('screens', 'wordmark', t('appearance.mark.inner'), toggle(t('appearance.mark.inner'), { checked: mk.inner, 'data-fk': 'mark-inner', onchange: (on) => markSet({ inner: on }) }), { adv: true, changed: mk.inner !== d.mark.inner });
  reg('screens', 'wordmark', t('appearance.mark.hint'), h('p', { class: 'hint' }, t('appearance.mark.hint')), {});
  const sections = text('app.nav');
  const defTabs = ['today', 'diary', 'tasks', 'obligations'];
  const swapTab = (i, value) => L.change((s) => {
    const tabs = s.prefs.tabs.slice();
    const j = tabs.indexOf(value);
    if (j >= 0) tabs[j] = tabs[i]; // already on the bar: swap places
    tabs[i] = value;
    s.prefs.tabs = tabs;
  });
  defAcc('bottom_tabs', 'screens', A('bottom_tabs'), { reset: () => L.change((s) => { s.prefs.tabs = defTabs.slice(); }) });
  p.tabs.forEach((tab, i) => reg('screens', 'bottom_tabs', t('appearance.behaviour.position', { n: i + 1 }), field(t('appearance.behaviour.position', { n: i + 1 }),
    select(L.SECTIONS.map((sec) => [sec, sections[sec]]), { id: `tab-${i}`, 'data-fk': `tab-${i}`, value: tab, onchange: (e) => swapTab(i, e.target.value) }), null, { half: true }), { adv: true, changed: tab !== defTabs[i] }));
  const navKeys = Object.keys(sections).filter((k) => L.SECTIONS.includes(k) && isOn(k));
  const navList = p.nav.order.filter((k) => navKeys.includes(k));
  navKeys.forEach((k) => { if (!navList.includes(k)) navList.push(k); });
  defAcc('side_bar', 'screens', A('side_bar'), { reset: () => L.change((s) => { s.prefs.nav = { order: [], hidden: [] }; }) });
  reg('screens', 'side_bar', A('side_bar'), h('div', { class: 'look-tools' }, h('p', { class: 'hint' }, t('appearance.side_bar.hint')),
    sortList(navList, { label: A('side_bar'), fk: 'nav-sort',
      render: (k) => h('div', { class: 'nav-row' }, icon(p.icons[k] || DEFAULT_ICONS[k]),
        toggle(sections[k], { checked: !p.nav.hidden.includes(k), disabled: k === 'appearance' || null, 'aria-label': t('appearance.side_bar.show', { name: sections[k] }), 'data-fk': `nav:${k}`,
          onchange: (on) => L.change((s) => { s.prefs.nav.hidden = on ? s.prefs.nav.hidden.filter((x) => x !== k) : [...s.prefs.nav.hidden, k]; }) })),
      onmove: (from, to, list) => L.change((s) => { s.prefs.nav.order = list.concat(s.prefs.nav.order.filter((k) => !list.includes(k))); }) })),
  { changed: p.nav.order.length > 0 || p.nav.hidden.length > 0 });
  defAcc('icons', 'screens', A('icons'), { reset: () => L.change((s, l) => { s.prefs.icons = {}; s.prefs.navIcons = true; s.prefs.kindIcons = true; l.icoStroke = d.icoStroke; }) });
  reg('screens', 'icons', t('appearance.icons.show'), h('div', { class: 'opt' }, toggle(t('appearance.icons.show'), { checked: p.navIcons, 'data-fk': 'p-navicons', onchange: (on) => setPrefs({ navIcons: on }) }),
    h('p', { class: 'hint' }, t('appearance.icons.hint'))), { changed: !p.navIcons });
  reg('screens', 'icons', t('appearance.icons.kinds_show'), h('div', { class: 'opt' }, toggle(t('appearance.icons.kinds_show'), { checked: p.kindIcons, 'data-fk': 'p-kindicons', onchange: (on) => setPrefs({ kindIcons: on }) })), { changed: !p.kindIcons });
  reg('screens', 'icons', t('appearance.icons.stroke'), dl(t('appearance.icons.stroke'), 'd-icostroke', 'icoStroke', { min: 1, max: 10, step: 0.25 }), { changed: chg('icoStroke') });
  reg('screens', 'icons', A('icons'), h('ul', { class: 'icon-list' }, [...L.SECTIONS, 'more'].map((k) => {
    const ico = icon(p.icons[k] || DEFAULT_ICONS[k]);
    const name = k === 'more' ? t('app.more') : sections[k];
    const btn = button([ico, h('span', {}, name)], { class: 'icon-pick', 'data-fk': `icon-${k}`, 'aria-label': t('appearance.icons.change', { name }),
      onclick: (e) => pickScreenIcon(e.currentTarget, k, (v) => paintIcon(ico, v)) });
    return h('li', {}, btn);
  })), { changed: Object.keys(p.icons).some((k) => !k.includes(':')) });
  // Widgets, entries and check-ins, and Today blocks: the same picker, stored as w: and k: keys.
  const blockNames = text('appearance.blocks');
  const kindNames = text('appearance.icons.kind_names');
  const ownList = (label, rows) => h('div', { class: 'opt' }, h('h4', {}, label), h('ul', { class: 'icon-list' }, rows.map(({ key, name, def }) => {
    const ico = icon(p.icons[key] || def);
    const btn = button([ico, h('span', {}, name)], { class: 'icon-pick', 'data-fk': `icon-${key.replace(':', '-')}`, 'aria-label': t('appearance.icons.change', { name }),
      onclick: (e) => pickScreenIcon(e.currentTarget, key, (v) => paintIcon(ico, v), { title: name, def }) });
    return h('li', {}, btn);
  })));
  const kindKeys = Object.keys(KIND_ICONS);
  [['widgets', Object.keys(WIDGETS).map((id) => ({ key: `w:${id}`, name: t(WIDGETS[id].title), def: WIDGETS[id].icon })), 'w:'],
    ['kinds', kindKeys.filter((k) => !k.startsWith('block_')).map((k) => ({ key: `k:${k}`, name: kindNames[k], def: KIND_ICONS[k] })), 'k:'],
    ['blocks', kindKeys.filter((k) => k.startsWith('block_')).map((k) => ({ key: `k:${k}`, name: blockNames[k.slice(6)], def: KIND_ICONS[k] })), 'k:block_'],
  ].forEach(([acc, rows, pre]) => {
    const isBlock = acc === 'blocks';
    reg('screens', 'icons', t(`appearance.icons.${acc}`), ownList(t(`appearance.icons.${acc}`), rows),
      { changed: Object.keys(p.icons).some((k) => (isBlock ? k.startsWith('k:block_') : acc === 'kinds' ? k.startsWith('k:') && !k.startsWith('k:block_') : k.startsWith(pre))) });
  });
  defAcc('blocks', 'screens', A('blocks'), { reset: () => L.change((s) => { s.prefs.blocks = L.BLOCKS.slice(); s.prefs.hidden = []; s.prefs.launch = L.LAUNCH_DEFAULT.slice(); }) });
  reg('screens', 'blocks', A('blocks'), h('div', { class: 'look-tools' }, h('p', { class: 'hint' }, t('appearance.behaviour.blocks_hint')),
    sortList(p.blocks, { label: A('blocks'),
      render: (k) => (k === 'line'
        ? toggle(blockNames[k], { checked: look().line !== 'hidden', disabled: true, 'aria-label': t('appearance.behaviour.line_aria') })
        : toggle(blockNames[k], { checked: isOn(`today.${k}`) && !p.hidden.includes(k), disabled: !isOn(`today.${k}`) || null, 'data-fk': `blk:${k}`, onchange: (on) => L.change((s) => { s.prefs.hidden = on ? s.prefs.hidden.filter((x) => x !== k) : [...s.prefs.hidden, k]; }) })),
      onmove: (from, to, list) => L.change((s) => { s.prefs.blocks = list; }) })),
  { adv: true, changed: !same(p.blocks, L.BLOCKS) || p.hidden.length > 0 || !same(p.launch, L.LAUNCH_DEFAULT) });
  // Quick actions on Today: ticks choose the actions, the order is kept for the ticked ones.
  let launchOrder = p.launch.concat(L.LAUNCH.filter((k) => !p.launch.includes(k)));
  const launchNames = text('today.launch');
  const saveLaunch = () => L.change((s) => { s.prefs.launch = launchOrder.filter((k) => s.prefs.launch.includes(k)); });
  reg('screens', 'blocks', t('appearance.launch.heading'), h('div', { class: 'look-tools' }, h('p', { class: 'hint' }, t('appearance.launch.hint')),
    sortList(launchOrder, { label: t('appearance.launch.heading'), fk: 'launch-sort',
      render: (k) => toggle(launchNames[k], { checked: p.launch.includes(k), 'data-fk': `launch:${k}`, onchange: (on) => L.change((s) => { const keep = on ? [...s.prefs.launch, k] : s.prefs.launch.filter((x) => x !== k); s.prefs.launch = launchOrder.filter((x) => keep.includes(x)); }) }),
      onmove: (from, to, list) => { launchOrder = list; saveLaunch(); } })),
  { adv: true, changed: !same(p.launch, L.LAUNCH_DEFAULT) });
  defAcc('ident', 'screens', A('ident'), { reset: () => L.change((s, l) => { l.ident = { widgets: {}, tabs: {} }; }) });
  reg('screens', 'ident', A('ident'), identBody(lk), { adv: true, changed: Object.keys(lk.ident.widgets).length + Object.keys(lk.ident.tabs).length > 0 });

  defAcc('identity', 'screens', t('appearance.identity.heading'), { reset: () => L.change((s, l) => { l.identOn = { ...d.identOn }; }) });
  const setIdent = (patch) => L.change((s, l) => { l.identOn = { ...l.identOn, ...patch }; });
  ['head', 'blocks', 'widgets'].forEach((k) => reg('screens', 'identity', t(`appearance.identity.${k}`), toggle(t(`appearance.identity.${k}`), { checked: lk.identOn[k], 'data-fk': `ident-${k}`, onchange: (on) => setIdent({ [k]: on }) }), { changed: lk.identOn[k] !== d.identOn[k] }));
  reg('screens', 'identity', t('appearance.identity.hint'), h('p', { class: 'hint' }, t('appearance.identity.hint')));

  // 7. Share and reset
  const code = L.encode(lk);
  const paste = input({ type: 'text', placeholder: t('appearance.presets.paste'), 'aria-label': t('appearance.presets.paste'), 'data-fk': 'paste' });
  const applyCode = () => {
    const parsed = L.decode(paste.value);
    if (!parsed) { toast(t('appearance.presets.bad_code'), 'bad'); return; }
    L.change((s, l) => { Object.assign(l, parsed); });
    toast(t('appearance.presets.applied'));
  };
  reg('share', null, t('appearance.quick.surprise'), h('div', { class: 'opt' }, h('div', { class: 'row' },
    button(t('appearance.quick.surprise'), { variant: 'primary', 'data-fk': 'surprise', onclick: surprise }),
    button(t('appearance.quick.undo'), { disabled: !L.canUndo, 'data-fk': 'undo-share', onclick: () => L.undo() })),
  h('p', { class: 'hint' }, t('appearance.presets.hint'))));
  reg('share', null, t('appearance.presets.code_heading'), h('div', { class: 'opt' }, h('span', {}, t('appearance.presets.code_heading')),
    h('p', { class: 'hint' }, t('appearance.presets.code_hint')),
    textarea({ class: 'code', readonly: true, rows: 2, 'aria-label': t('appearance.presets.code_aria'), value: code }),
    h('div', { class: 'row' }, button(t('appearance.presets.copy'), { onclick: () => navigator.clipboard.writeText(code).then(() => toast(t('appearance.presets.copied')), () => toast(t('appearance.presets.copy_failed'), 'bad')) }))), { adv: true });
  reg('share', null, t('appearance.presets.paste'), h('form', { class: 'quick', onsubmit: (e) => { e.preventDefault(); applyCode(); } }, paste, button(t('appearance.presets.apply'), { type: 'submit' })), { adv: true });
  reg('share', null, t('appearance.presets.reset'), h('div', { class: 'row' }, button(t('appearance.presets.reset'), { variant: 'danger', 'data-fk': 'reset-all', onclick: confirmReset })));
}

function confirmReset() {
  let dlg = null;
  const go = () => { L.reset(); kvSet('clock24', false).catch(() => {}); toast(t('appearance.presets.reset_done')); dlg.close(); };
  dlg = openDialog(t('appearance.presets.reset'), h('div', { class: 'panel' }, h('p', {}, t('appearance.reset_all_confirm')),
    h('div', { class: 'row' }, button(t('appearance.presets.reset'), { variant: 'danger', 'data-fk': 'reset-confirm', onclick: go }), button(t('common.cancel'), { onclick: () => dlg.close() }))));
}

// A group's settings: the always-visible ones, then one accordion for each cluster. Advanced ones show only in Advanced.
// The accordions of a group that show in this view, in on-screen order.
function accKeys(g, view) {
  const shown = (i) => view === 'advanced' || !i.adv || i.changed;
  return [...new Set(items.filter((i) => i.group === g && shown(i) && i.acc).map((i) => i.acc))];
}

function groupBody(g, view) {
  const shown = (i) => view === 'advanced' || !i.adv || i.changed;
  const mine = items.filter((i) => i.group === g && shown(i));
  const keys = accKeys(g, view);
  const accs = keys.map((k) => {
    const def = ACCS[k];
    const n = items.filter((i) => i.acc === k && i.changed).length;
    const body = [];
    let sub = null;
    mine.filter((i) => i.acc === k).forEach((i) => {
      if (i.sub && i.sub !== sub) { sub = i.sub; body.push(h('h3', { class: 'look-sub' }, i.sub)); }
      body.push(i.node);
    });
    if (def.reset) body.push(h('div', { class: 'look-reset acc-reset' }, button(t('appearance.acc.reset_one', { name: def.title }), { class: 'small', 'data-fk': `reset-${k}`, onclick: def.reset })));
    return disclosure(def.title, h('div', { class: 'look-acc' }, body), { id: `acc-${k.replace(':', '-')}`, open: accOpen.get(k) === true,
      badge: n ? badge(t('appearance.acc.changed', { n }), 'accent') : null, onToggle: (o) => accOpen.set(k, o) });
  });
  const always = mine.filter((i) => !i.acc).map((i) => i.node);
  if (accs.length < 2) return [h('div', { class: 'look-acc' }, always), accs];
  const accordion = h('div', { class: 'xo-accordion' }, accs);
  const fold = foldAllButton(accordion);
  fold.dataset.fk = `fold-all:${g}`;
  if (always.length) always.push(h('div', { class: 'fold-row' }, always.pop(), fold));
  return [h('div', { class: 'look-acc' }, always), !always.length && h('div', { class: 'fold-row' }, fold), accordion];
}

function resultsBody(q) {
  const names = text('appearance.groups');
  const hits = items.filter((i) => i.node.dataset.search.includes(q));
  if (!hits.length) return h('p', { class: 'note' }, t('appearance.search.none'));
  return [h('h2', { class: 'look-results' }, t('appearance.search.results')),
    GROUPS.filter((g) => hits.some((i) => i.group === g)).map((g) => h('section', {}, h('h3', { class: 'look-sub' }, names[g]),
      h('div', { class: 'look-acc' }, hits.filter((i) => i.group === g).map((i) => i.node))))];
}

// The preview's tabs, in order. A later step adds an entry here; each needs a section in preview() and a label under appearance.preview.sections.
const PV_TABS = [
  { key: 'text', icon: 'tabler/typography' },
  { key: 'controls', icon: 'tabler/forms' },
  { key: 'rows', icon: 'tabler/list-details' },
  { key: 'today', icon: 'tabler/sun' },
  { key: 'frames', icon: 'tabler/layout-dashboard' },
  { key: 'widgets', icon: 'tabler/squares-four' },
];
let pvDialog = null; // the popped-out preview, while it is open
let pvTab = (() => { try { return localStorage.getItem('xo-pv-tab'); } catch { return null; } })();
if (!PV_TABS.some((x) => x.key === pvTab)) pvTab = PV_TABS[0].key;

// Shows one section of the preview and marks its tab; the rest are hidden.
function pvSelect(body, key, focus = false) {
  if (!PV_TABS.some((x) => x.key === key)) return;
  pvTab = key;
  try { localStorage.setItem('xo-pv-tab', key); } catch { /* storage may be blocked */ }
  body.querySelectorAll('.pv-sec').forEach((sec) => { sec.hidden = sec.dataset.pv !== key; });
  body.querySelectorAll('.pv-sections [role=tab]').forEach((tab) => {
    const on = tab.dataset.pvKey === key;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    if (on && focus) tab.focus();
  });
}

function pvTabs(body) {
  const list = h('div', { class: 'pv-sections', role: 'tablist', 'aria-label': t('appearance.preview.tabs_aria') },
    PV_TABS.map(({ key, icon: ic }) => {
      const label = t(`appearance.preview.sections.${key}`);
      return h('button', { type: 'button', role: 'tab', class: 'pv-tab', 'data-pv-key': key, 'data-fk': `pv-tab-${key}`, title: label, 'aria-selected': 'false', tabindex: '-1',
        onclick: () => pvSelect(body, key) }, icon(ic), h('span', { class: 'pv-tab-label' }, label));
    }));
  list.addEventListener('keydown', (e) => {
    const i = PV_TABS.findIndex((x) => x.key === pvTab);
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: PV_TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    pvSelect(body, PV_TABS[(to + PV_TABS.length) % PV_TABS.length].key, true);
  });
  return list;
}

// The preview with its tab row. `box` finds the column; `popped` marks the copy inside the pop-out window.
function previewBody(box = null, popped = false, root = null) {
  const body = h('div', { class: 'look-preview-body' });
  if (box) {
    const tools = h('div', { class: 'pv-tools' }, pvTabs(body));
    const out = iconButton(popped ? 'tabler/arrow-back-up' : 'tabler/picture-in-picture', t(popped ? 'appearance.preview.pop_in' : 'appearance.preview.pop_out'),
      { class: 'pv-out-btn', 'data-fk': popped ? 'pv-pop-in' : 'pv-pop-out', onclick: () => (popped ? pvDialog?.close() : popOut(out, root)) });
    tools.append(out);
    body.append(tools);
  }
  body.append(preview());
  pvSelect(body, pvTab);
  return body;
}

// The handle on the docked preview's left edge: drag, or focus it and use the arrow keys. Double-click resets to automatic.
function pvGrip() {
  const clampW = (w) => Math.round(Math.min(1200, Math.max(240, w)));
  const commit = (w) => L.change((s) => { s.prefs.pvW = w === null ? null : clampW(w); }, { quiet: true });
  const aside = () => document.querySelector('aside.look-preview');
  const grip = h('div', { class: 'pv-grip', role: 'separator', tabindex: '0', 'aria-orientation': 'vertical',
    'aria-label': t('appearance.preview.resize'), title: t('appearance.preview.resize'), 'aria-valuemin': '240', 'aria-valuemax': '1200' });
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    const el = aside();
    const right = el.getBoundingClientRect().right;
    const zoom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;
    let w = L.prefs.pvW || el.getBoundingClientRect().width / zoom;
    document.documentElement.classList.add('pv-dragging');
    const move = (ev) => { w = clampW((right - ev.clientX) / zoom); document.documentElement.style.setProperty('--pv-w', `${w}px`); };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      document.documentElement.classList.remove('pv-dragging');
      commit(w);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up, { once: true });
    grip.addEventListener('pointercancel', up, { once: true });
  });
  grip.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: 16, ArrowRight: -16 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const cur = L.prefs.pvW || aside().getBoundingClientRect().width;
    commit(cur + step);
  });
  grip.addEventListener('dblclick', () => commit(null));
  return grip;
}

function popOut(btn, root) {
  if (pvDialog) return;
  const box = () => pvDialog?.querySelector('.look-preview-body');
  const redrawPop = () => { const b = box(); if (b) b.replaceChildren(...previewBody(box, true).childNodes); };
  const dlg = openPopover({ title: t('appearance.preview_label'), body: previewBody(box, true), anchor: btn, form: false, wide: true, pinKey: 'xo-look-preview-pinned',
    onClose: () => {
      window.removeEventListener('xo:look', redrawPop);
      pvDialog = null;
      if (root?.isConnected) { root.replaceChildren(); render(root); }
    } });
  pvDialog = dlg;
  window.addEventListener('xo:look', redrawPop);
  if (root?.isConnected) { root.replaceChildren(); render(root); }
}

// The three-part layout (group nav, controls, preview) follows the width of the screen's own box, not the
// window, because Appearance also opens in the side pane. At 56rem and wider all three sit side by side;
// narrower, the nav is a row of tabs and the preview is a collapsible section above the controls.
const WIDE_REM = 56;
const isWide = (root) => {
  // 16px to the rem, as a media query counts it, so a larger Text size does not move the switch.
  // The parent is measured, not #view, because #view only widens once this screen is in it.
  return ((root.parentElement || root).clientWidth || window.innerWidth) >= WIDE_REM * 16;
};

// ---- Wordmark editor: the shape is drawn on a square stage with SVG.js and svg.draw.js, saved as points 0-100 in look.mark.draw ----
let svgLib = null; // window.SVG once loaded, kept so a redraw of the screen does not flash "Loading"
let markTool = null; // the chosen drawing tool, kept across redraws
let markStop = null; // ends a drawing in progress (removes its key listener)
let markEdit = false; // point editing is on, kept across redraws
let markRefresh = null; // repaints the stage after the Edit points button is pressed
let markEditOff = null; // removes the point editor's window listeners
const MARK_TOOLS = [['rect', 'tabler/square'], ['ellipse', 'tabler/circle'], ['polygon', 'tabler/polygon'], ['polyline', 'tabler/line']];

// Whole numbers 0-100, with a point that repeats the one before it (a double click adds two) dropped.
function tidyPoints(raw, kind) {
  const out = [];
  raw.forEach(([x, y]) => {
    const q = [Math.round(Math.min(100, Math.max(0, x))), Math.round(Math.min(100, Math.max(0, y)))];
    const last = out[out.length - 1];
    if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) >= 2) out.push(q);
  });
  if (kind === 'polygon' && out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 2) out.pop();
  return out;
}

// The stage: a 10% grid, the saved shape and (while a tool is picked) the shape being drawn. `save(kind, pts)` stores a finished drawing.
function markStage(mk, save) {
  const box = h('div', { class: 'mark-stage', 'data-fk': 'mark-stage', role: 'img', 'aria-label': t('appearance.mark.editor') });
  const note = h('p', { class: 'hint mark-stage-note' }, t('appearance.mark.loading'));
  const wrap = h('div', {}, box, note);
  markStop?.();
  markStop = null;
  markEditOff?.();
  markEditOff = null;
  markRefresh = null;
  const build = (SVG) => {
    note.hidden = true;
    const draw = SVG().addTo(box).viewbox(0, 0, 100, 100).attr('preserveAspectRatio', 'none');
    for (let i = 1; i < 10; i += 1) { draw.line(i * 10, 0, i * 10, 100).addClass('mark-grid'); draw.line(0, i * 10, 100, i * 10).addClass('mark-grid'); }
    const dr = mk.draw;
    let shapeGroup = null;
    if (mk.shape !== 'none') {
      const g = draw.group();
      shapeGroup = g;
      g.node.innerHTML = L.markShapes(dr, { fill: dr.fill || mk.bg || 'var(--leaf)', stroke: dr.stroke || 'var(--ink)', inner: '' });
    }
    // Point editing: the saved shape is swapped for a live copy with a handle per point (polygon, line) or per side (rectangle, ellipse).
    // One save when the pointer is released after a drag.
    const editable = mk.shape === 'drawn' && ['rect', 'ellipse', 'polygon', 'polyline'].includes(dr.kind);
    let ed = null;
    let moved = false;
    const edRead = () => {
      if (dr.kind === 'polygon' || dr.kind === 'polyline') {
        const pts = tidyPoints(ed.array().valueOf(), dr.kind);
        return pts.length >= (dr.kind === 'polygon' ? 3 : 2) ? pts : null;
      }
      const b = ed.bbox();
      const pts = [[b.x, b.y], [b.x2, b.y2]].map(([x, y]) => [Math.round(Math.min(100, Math.max(0, x))), Math.round(Math.min(100, Math.max(0, y)))]);
      return Math.abs(pts[1][0] - pts[0][0]) < 2 || Math.abs(pts[1][1] - pts[0][1]) < 2 ? null : pts;
    };
    const edUp = () => {
      if (!ed || !moved) return;
      moved = false;
      const pts = edRead();
      if (pts) save(dr.kind, pts);
    };
    const edStop = () => {
      window.removeEventListener('mouseup', edUp);
      window.removeEventListener('touchend', edUp);
      if (ed) {
        ed.resize(false);
        if (dr.kind === 'polygon' || dr.kind === 'polyline') ed.pointSelect(false); else ed.select(false);
        ed.remove();
      }
      ed = null;
    };
    const edStart = () => {
      const [a, b] = dr.pts;
      if (dr.kind === 'rect') ed = draw.rect(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])).move(Math.min(a[0], b[0]), Math.min(a[1], b[1]));
      else if (dr.kind === 'ellipse') ed = draw.ellipse(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])).center((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      else ed = dr.kind === 'polygon' ? draw.polygon(dr.pts) : draw.polyline(dr.pts);
      ed.addClass('mark-live').attr('data-fk', 'mark-edit-shape');
      if (dr.kind === 'polygon' || dr.kind === 'polyline') ed.pointSelect({ createHandle: (g) => g.circle(4) });
      else ed.select({ handles: ['lt', 't', 'rt', 'r', 'rb', 'b', 'lb', 'l'] });
      ed.resize();
      ed.on('resize', () => { moved = true; });
      window.addEventListener('mouseup', edUp);
      window.addEventListener('touchend', edUp);
    };
    markEditOff = edStop;
    const repaint = () => {
      edStop();
      const on = markEdit && editable && !markTool;
      if (shapeGroup) shapeGroup.node.style.display = on ? 'none' : '';
      if (on) loadSvgEdit().then(() => { if (markEdit && !ed) edStart(); }).catch(() => { note.hidden = false; note.textContent = t('appearance.mark.load_failed'); });
    };
    markRefresh = repaint;
    if (markEdit) repaint();
    let el = null;
    const end = () => { document.removeEventListener('keydown', onKey); window.removeEventListener('pointerup', onUp); el = null; markStop = null; };
    const finish = (kind, pts) => { end(); if (pts.length >= 2) { markTool = null; save(kind, pts); } };
    const handler = () => el.remember('_paintHandler');
    function onKey(e) {
      if (!el) return;
      if (e.key === 'Escape') { e.preventDefault(); handler().cancel(); end(); }
      if (e.key === 'Enter' && (markTool === 'polygon' || markTool === 'polyline')) { e.preventDefault(); done(); }
    }
    function done() {
      const kind = markTool;
      handler().done();
      const pts = tidyPoints(el.array().valueOf(), kind);
      el.remove();
      finish(kind, pts);
    }
    function onUp(e) {
      if (!el || (markTool !== 'rect' && markTool !== 'ellipse')) return;
      const kind = markTool;
      handler().stop(e);
      let pts;
      if (kind === 'rect') { const x = el.attr('x'), y = el.attr('y'); pts = [[x, y], [x + el.attr('width'), y + el.attr('height')]]; } else {
        const cx = el.attr('cx'), cy = el.attr('cy'), rx = el.attr('rx'), ry = el.attr('ry');
        pts = [[cx - rx, cy - ry], [cx + rx, cy + ry]];
      }
      el.remove();
      const tidy = pts.map(([x, y]) => [Math.round(Math.min(100, Math.max(0, x))), Math.round(Math.min(100, Math.max(0, y)))]);
      if (Math.abs(tidy[1][0] - tidy[0][0]) < 2 || Math.abs(tidy[1][1] - tidy[0][1]) < 2) { end(); return; }
      finish(kind, tidy);
    }
    box.addEventListener('pointerdown', (e) => {
      if (!markTool || el || e.button !== 0 || (markTool !== 'rect' && markTool !== 'ellipse')) return;
      e.preventDefault();
      el = markTool === 'rect' ? draw.rect(0, 0) : draw.ellipse(0, 0);
      el.addClass('mark-live').draw(e, { drawCircles: false });
      document.addEventListener('keydown', onKey);
      window.addEventListener('pointerup', onUp);
      markStop = () => { handler()?.cancel(); end(); };
    });
    box.addEventListener('click', (e) => {
      if (markTool !== 'polygon' && markTool !== 'polyline') return;
      if (!el) {
        el = markTool === 'polygon' ? draw.polygon([[0, 0]]) : draw.polyline([[0, 0]]);
        el.addClass('mark-live').draw(e, { drawCircles: false });
        document.addEventListener('keydown', onKey);
        markStop = () => { handler()?.cancel(); end(); };
      } else {
        handler().update(e);
        el.draw('point', e);
      }
    });
    box.addEventListener('dblclick', () => { if (el && (markTool === 'polygon' || markTool === 'polyline')) done(); });
  };
  if (svgLib) build(svgLib);
  else loadSvgDraw().then((SVG) => { svgLib = SVG; build(SVG); }).catch(() => { note.textContent = t('appearance.mark.load_failed'); });
  return wrap;
}

// The toolbar: one button per drawing tool and Clear. Choosing a tool needs no redraw of the screen, so the buttons repaint themselves.
function markToolbar(clear, canEdit) {
  const bar = h('div', { class: 'mark-tools', role: 'group', 'aria-label': t('appearance.mark.editor') });
  const labels = text('appearance.mark.tools');
  const paint = () => {
    bar.querySelectorAll('[data-tool]').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.tool === markTool)); });
    const eb = bar.querySelector('[data-fk="mark-edit"]');
    if (eb) { eb.setAttribute('aria-pressed', String(markEdit)); eb.textContent = t(markEdit ? 'appearance.mark.done_points' : 'appearance.mark.edit_points'); }
  };
  MARK_TOOLS.forEach(([k, ic]) => bar.append(iconButton(ic, labels[k], { 'data-tool': k, 'data-fk': `mark-tool:${k}`, 'aria-pressed': String(markTool === k),
    onclick: () => { markStop?.(); markTool = markTool === k ? null : k; if (markTool) markEdit = false; paint(); markRefresh?.(); } })));
  bar.append(iconButton('tabler/eraser', labels.clear, { 'data-fk': 'mark-tool:clear', onclick: () => { markStop?.(); markTool = null; markEdit = false; paint(); clear(); } }));
  bar.append(button(t(markEdit ? 'appearance.mark.done_points' : 'appearance.mark.edit_points'), { variant: 'ghost', 'data-fk': 'mark-edit', 'aria-pressed': String(markEdit), disabled: canEdit ? null : true,
    onclick: () => { markStop?.(); markTool = null; markEdit = !markEdit; paint(); markRefresh?.(); } }));
  return bar;
}

// A text field's change event fires as focus leaves it, before the next control has it: save on the next task so the rebuild can keep focus.
const later = (fn) => (e) => { const v = e.target.value; setTimeout(() => fn(v), 0); };

// Gives each control without a data-fk a stable one (auto:<nearest id above it>:<index under that id>), so focus can come back after a rebuild.
const KEY_SEL = 'button, summary, a[href], input, select, textarea, [tabindex], wa-switch, wa-checkbox, wa-select, wa-input, wa-radio';
function keyControls(scope) {
  const seen = new Map();
  scope.querySelectorAll(KEY_SEL).forEach((el) => {
    if (el.dataset.fk && !el.dataset.fk.startsWith('auto:')) return;
    if (el.getAttribute('role') === 'combobox') return; // focusing a combobox opens its list, so it is left unkeyed
    const id = el.parentElement?.closest('[id]')?.id || 'root';
    const n = seen.get(id) || 0;
    seen.set(id, n + 1);
    el.dataset.fk = `auto:${id}:${n}`;
  });
}

export function render(root) {
  const a = L.active();
  const lk = a.look;
  const d = L.defaultLook();
  const view = L.prefs.view;
  const wide = isWide(root);
  if (root.xoWatch) root.xoWatch.disconnect();
  if (!root.closest('.xo-w-body') && typeof ResizeObserver === 'function') {
    root.xoWatch = new ResizeObserver(() => {
      if (!root.isConnected || !root.querySelector('.look-screen')) { root.xoWatch.disconnect(); return; }
      if (isWide(root) !== wide) { root.xoWatch.disconnect(); keepView(root.closest('.pane-body') || document.scrollingElement, () => { root.replaceChildren(); render(root); }); }
    });
    root.xoWatch.observe(root.parentElement || root);
  }
  if (!catalogue) waitingRoots.add(root);
  loadCatalogue();
  build(lk, d);
  const myItems = items;
  root.dataset.view = view;
  const names = text('appearance.groups');
  const changedIn = (g) => myItems.filter((i) => i.group === g && i.changed).length;
  let panel = null;
  const accChanged = (k) => myItems.filter((i) => i.acc === k && i.changed).length;
  const readOpen = () => { try { const v = JSON.parse(localStorage.getItem('xo-look-tree')); return Array.isArray(v) ? v : null; } catch { return null; } };
  const saveOpen = (keys) => { try { localStorage.setItem('xo-look-tree', JSON.stringify(keys)); } catch { /* storage unavailable */ } };
  const openAtStart = readOpen() || [L.prefs.lookTab];
  const nodeBadge = () => h('span', { class: 'look-tree-n' });
  const nodes = GROUPS.map((g) => {
    const kids = accKeys(g, view).map((k) => ({ key: `${g}/${k}`, label: ACCS[k].title, extra: nodeBadge() }));
    return { key: g, label: names[g], extra: nodeBadge(), open: openAtStart.includes(g), children: kids.length ? kids : undefined };
  });
  const sectionsBody = h('div', {});
  const narrowDisc = wide ? null : disclosure(t('appearance.tree.sections'), sectionsBody, { id: 'acc-sections' });
  function pick(key) {
    const [g, k] = key.split('/');
    if (!k && g === L.prefs.lookTab && !query.trim() && sections.openKeys().includes(g)) { sections.expand(g, false); return; }
    sections.expand(g, true);
    if (k) accOpen.set(k, true);
    L.change((s) => { s.prefs.lookTab = g; }, { quiet: true, sameStep: true });
    query = '';
    search.value = '';
    paint();
    if (wide && PV_FOR_TAB[g]) { const pb = root.querySelector('.look-preview .look-preview-body'); if (pb) pvSelect(pb, PV_FOR_TAB[g]); }
    if (k) {
      const el = panel.querySelector(`#acc-${k.replace(':', '-')}`);
      if (el) { el.scrollIntoView({ block: 'nearest' }); (el.querySelector('summary') || el).focus?.(); }
    }
    if (narrowDisc) narrowDisc.open = false;
  }
  const sections = tree({ label: t('appearance.tree.label'), nodes, selected: null, selectParents: true, onSelect: pick });
  sections.onChange(() => saveOpen(sections.openKeys()));
  for (const g of GROUPS) sections.el.querySelector(`li[data-key="${g}"] > .tree-row`)?.setAttribute('data-fk', `tab-${g}`);
  sectionsBody.append(sections.el);
  const search = searchBox({ placeholder: t('appearance.search.placeholder'), label: t('appearance.search.label'), value: query, id: 'look-search',
    oninput: (v) => { query = v; paint(); } });
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape' && query) { e.preventDefault(); query = ''; search.value = ''; paint(); } });
  const setN = (li, n) => {
    const slot = li?.querySelector(':scope > .tree-row .look-tree-n');
    if (!slot) return;
    slot.replaceChildren(...(n ? [badge(String(n), 'accent')] : []));
    slot.title = n ? t('appearance.acc.changed', { n }) : '';
  };
  function badges() {
    for (const g of GROUPS) {
      const li = sections.el.querySelector(`li[data-key="${g}"]`);
      setN(li, changedIn(g));
      for (const k of accKeys(g, view)) setN(sections.el.querySelector(`li[data-key="${g}/${k}"]`), accChanged(k));
    }
  }
  function paint() {
    const q = query.trim().toLowerCase();
    const cur = L.prefs.lookTab;
    for (const g of GROUPS) sections.el.querySelector(`li[data-key="${g}"]`)?.setAttribute('aria-selected', String(!q && g === cur));
    badges();
    if (q) {
      sections.filter((node) => {
        const [g, k] = node.key.split('/');
        return items.some((i) => i.group === g && (!k || i.acc === k) && i.node.dataset.search.includes(q));
      });
    } else sections.filter('');
    panel.replaceChildren(...[q ? resultsBody(q) : groupBody(cur, view)].flat(Infinity).filter(Boolean));
    if (panel.isConnected) keyControls(panel);
  }
  panel = h('div', { class: 'look-panel', id: 'look-panel', 'data-keep-scroll': 'look-panel', role: 'region', 'aria-label': t('appearance.heading') });
  const views = [['standard', t('appearance.view.standard')], ['advanced', advChanged > 0 ? t('appearance.view.advanced_changed', { n: advChanged }) : t('appearance.view.advanced')]];
  const viewSeg = fkAll(segmented(t('appearance.view.label'), views, { value: view, onchange: (v) => setPrefs({ view: v }) }), 'view');
  const undo = iconButton('tabler/arrow-back-up', t('appearance.quick.undo'), { disabled: !L.canUndo, 'data-fk': 'undo', onclick: () => L.undo() });
  paint();
  // A value changed in one of its own controls: refresh the changed marks, counts and Undo without rebuilding the screen.
  // The marks are read from a build whose nodes are thrown away; if the controls no longer match, rebuild instead.
  function syncInPlace() {
    if (!root.isConnected || root.xoSync !== syncInPlace) { window.removeEventListener('xo:look-inplace', syncInPlace); return; }
    const kept = [items, ACCS, advChanged];
    let fresh = null;
    let freshAdv = 0;
    probing = true;
    try { build(L.active().look, L.defaultLook()); fresh = items; freshAdv = advChanged; } finally { probing = false; [items, ACCS, advChanged] = kept; }
    if (fresh.length !== myItems.length || fresh.some((f, i) => f.label !== myItems[i].label)) { redraw(); return; }
    myItems.forEach((it, i) => {
      it.changed = fresh[i].changed;
      if (!it.adv) return;
      if (it.changed) { it.node.dataset.changed = ''; it.node.title = t('appearance.view.changed_tip'); } else {
        delete it.node.dataset.changed;
        if (it.node.title === t('appearance.view.changed_tip')) it.node.removeAttribute('title');
      }
    });
    panel.querySelectorAll('section.look-sec[data-level="advanced"]').forEach((sec) => { if (sec.querySelector('[data-changed]')) sec.dataset.changed = ''; else delete sec.dataset.changed; });
    const advBtn = root.querySelector('[data-fk="view:advanced"]');
    if (advBtn) advBtn.textContent = freshAdv > 0 ? t('appearance.view.advanced_changed', { n: freshAdv }) : t('appearance.view.advanced');
    undo.disabled = !L.canUndo;
    badges();
  }
  if (root.xoSync) window.removeEventListener('xo:look-inplace', root.xoSync);
  root.xoSync = syncInPlace;
  window.addEventListener('xo:look-inplace', syncInPlace);
  const previewKey = 'preview';
  const previewDisc = wide ? null : pvDialog ? h('p', { class: 'hint' }, t('appearance.preview.popped')) : disclosure(t('appearance.preview_label'), previewBody(), { id: 'acc-preview', open: accOpen.get(previewKey) === true, onToggle: (o) => accOpen.set(previewKey, o) });
  put(root, h('div', { class: 'look-screen', 'data-fonts': catalogue ? 'ready' : 'loading' },
    h('header', { class: 'page-head' }, h('h1', {}, screenName('appearance'))),
    a.item && h('div', { class: 'banner' },
      h('span', {}, t('appearance.banner', { name: a.item.name, from: fmtTime(a.item.from), to: fmtTime(a.item.to) })),
      L.editing && button(t('appearance.stop_editing'), { class: 'small', onclick: () => L.setEditing(null) })),
    h('p', { class: 'note' }, t('appearance.device_only')),
    h('div', { class: 'look-bar' }, viewSeg, search, undo),
    h('p', { class: 'hint' }, t('appearance.view.hint')),
    previewDisc,
    h('div', { class: wide ? `look-cols look-wide${pvDialog ? ' pv-out' : ''}` : 'look-cols' }, wide ? sections.el : narrowDisc, panel, wide && !pvDialog && h('aside', { class: 'look-preview', 'data-keep-scroll': 'look-preview', 'aria-label': t('appearance.preview_label') }, pvGrip(), h('h2', {}, t('appearance.preview_label')), previewBody(() => root.querySelector('.look-preview'), false, root)))));
  keyControls(root);
}
