// Phosphor and Tabler icons, as in NOBBIE.
//
// An icon value is `name` (Phosphor Regular), `name:fill`, `name:thin`, `name:light`, `name:bold` or `name:duotone`
// (the other Phosphor weights), `tabler/name`
// (Tabler outline, line weight from the look) or `tabler/name:fill` (Tabler filled). The side bar's defaults
// are in icon-core.js and draw at once; any other icon loads its set's file from
// static/vendor/icons/ the first time it is needed (the service worker keeps a copy).
// scripts/build_icons.py (make icons) writes those files.
// Exports for buttons: iconButton(value, label, attrs), setIcon(button, value), setLabel(button, label).
import { CORE, TABLER_CORE } from './icon-core.js';
import { h } from './core.js';

// The default icon for each screen and for the phone's More tab.
export const DEFAULT_ICONS = {
  today: 'tabler/sun', inbox: 'tabler/inbox', diary: 'tabler/calendar-event', tasks: 'tabler/list-check', notes: 'note-pencil', obligations: 'tabler/scale',
  routine: 'arrows-clockwise', bills: 'receipt', checkin: 'heartbeat', plan: 'map-trifold', appearance: 'palette',
  settings: 'gear-six', canvas: 'squares-four', tracker: 'kanban', more: 'tabler/dots',
};

/** The icon for a screen: the owner's override in prefs.icons, else the default. */
export const screenIcon = (k) => (window.XOLook?.prefs.icons || {})[k] || DEFAULT_ICONS[k];

// The icon for each section (chip, fold or lead card) on the phone screens.
export const SECTION_ICONS = {
  day: 'tabler/timeline-event', three: 'tabler/star', coming: 'tabler/calendar-due', earlier: 'tabler/history', checkins: 'tabler/heart-rate-monitor',
  today: 'tabler/calendar-event', tomorrow: 'tabler/calendar-event', week: 'tabler/calendar-week', later: 'tabler/calendar', past: 'tabler/history',
  court: 'tabler/gavel', conditions: 'tabler/shield-check', court_tasks: 'tabler/checklist', reports: 'tabler/file-time',
  soon: 'tabler/calendar-due', paid: 'tabler/checks', overdue: 'tabler/alert-triangle', autopay: 'tabler/repeat', open: 'tabler/receipt',
  morning: 'tabler/sunrise', afternoon: 'tabler/sun', evening: 'tabler/moon', weekly: 'tabler/calendar-week', history: 'tabler/history',
  signs: 'tabler/alert-triangle', instead: 'tabler/arrows-exchange', people: 'tabler/users', services: 'tabler/phone', ready: 'tabler/progress-check',
};

/** The icon in use for a key: the owner's override in prefs.icons, else the default. */
export const iconFor = (key, def) => (window.XOLook?.prefs.icons || {})[key] || def;

// The icon for each kind of entry, Today block and check-in. The owner can override any of them as `k:<key>` in prefs.icons.
export const KIND_ICONS = {
  appointment: 'tabler/calendar-event', task: 'tabler/checkbox', bill: 'tabler/receipt', obligation: 'tabler/clipboard-check',
  routine: 'tabler/repeat', pm_item: 'tabler/layout-kanban', checkin_morning: 'tabler/sunrise', checkin_evening: 'tabler/moon',
  checkin_weekly: 'tabler/calendar-week', block_line: 'tabler/quote', block_next: 'tabler/player-play', block_three: 'tabler/star',
  block_day: 'tabler/clock-hour-4', block_coming: 'tabler/calendar-due', block_plan: 'tabler/shield-check',
};

/** The icon value for a kind key, or '' when Appearance has kind icons off. */
export const kindIconValue = (key) => (window.XOLook?.prefs.kindIcons === false ? '' : iconFor(`k:${key}`, KIND_ICONS[key]));

/** A decorative kind icon element, or null when kind icons are off. */
export const kindIcon = (key, cls = '') => { const v = kindIconValue(key); return v ? icon(v, cls) : null; };

// Icons on the side bar's own buttons.
export const CHROME = { collapse: 'caret-double-left', expand: 'caret-double-right', look: 'tabler/palette', plan_card: 'tabler/lifebuoy' };

export const VALUE_RE = /^(tabler\/)?[a-z0-9-]{1,60}(:(fill|thin|light|bold|duotone))?(@(1|1\.25|1\.5|1\.75|2|2\.25|2\.5))?$/;

export const PHOSPHOR_WEIGHTS = ['thin', 'light', 'regular', 'bold', 'fill', 'duotone'];
const SETS = ['phosphor-regular', 'phosphor-fill', 'phosphor-thin', 'phosphor-light', 'phosphor-bold', 'phosphor-duotone', 'tabler-outline', 'tabler-filled'];
const maps = {}; // set key -> { name: inner markup }
const loading = {};

// Splits a value into its set file key and icon name.
export function parseIcon(value) {
  const v = VALUE_RE.test(value || '') ? value : DEFAULT_ICONS.today;
  const [base, w] = v.split('@'); // an optional `@1.5` line weight, Tabler outline only
  const tabler = base.startsWith('tabler/');
  const [name, weight] = (tabler ? base.slice(7) : base).split(':');
  const fill = weight === 'fill';
  const stroke = tabler && !fill && w ? Number(w) : null;
  const wt = tabler ? (fill ? 'fill' : '') : (weight || ''); // Phosphor's weight; '' is Regular. Tabler has only outline and fill.
  return { tabler, name, stroke, fill, weight: wt, set: tabler ? (fill ? 'tabler-filled' : 'tabler-outline') : `phosphor-${wt || 'regular'}` };
}

// Builds a value. `weight` is a Phosphor weight name ('' for Regular), or true for 'fill' (the old call shape).
export function iconValue(tabler, name, weight, stroke = null) {
  const wt = weight === true ? 'fill' : (weight || '');
  const fill = wt === 'fill';
  return `${tabler ? 'tabler/' : ''}${name}${tabler ? (fill ? ':fill' : '') : (wt ? `:${wt}` : '')}${tabler && !fill && stroke ? `@${stroke}` : ''}`;
}

// Loads one set's file once. Resolves to its map, or an empty one when offline with no copy.
export function loadSet(set) {
  if (!SETS.includes(set)) return Promise.resolve({});
  if (maps[set]) return Promise.resolve(maps[set]);
  loading[set] ||= fetch(`/vendor/icons/${set}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((m) => {
    maps[set] = m;
    if (!Object.keys(m).length) delete loading[set]; // try again next time
    return m;
  });
  return loading[set];
}

let catalogue = null;
export function loadCatalogue() {
  catalogue ||= fetch('/vendor/icons/catalogue.json').then((r) => r.json()).catch(() => { catalogue = null; return { phosphor: { cats: [], tags: {} }, tabler: { cats: [], tags: {} } }; });
  return catalogue;
}

function svg(p, body) {
  if (!body) return '';
  const attrs = p.tabler && !p.fill
    ? `viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"${p.stroke ? ` style="stroke-width:${p.stroke}"` : ''}`
    : `viewBox="${p.tabler ? '0 0 24 24' : '0 0 256 256'}" fill="currentColor"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${attrs} aria-hidden="true" focusable="false">${body}</svg>`;
}

// The markup for a value, or '' when its set has not loaded yet.
function markup(value) {
  const p = parseIcon(value);
  const core = p.set === 'phosphor-regular' ? CORE[p.name] : p.set === 'tabler-outline' ? TABLER_CORE[p.name] : '';
  const body = core || maps[p.set]?.[p.name];
  return svg(p, body);
}

/** The svg markup for an icon value, or '' while its set has not loaded (XOR draws it). */
export const iconMarkup = (value) => markup(value);

// Draws an icon into el (a span.ico), now if its set is loaded, otherwise once it arrives.
export function paintIcon(el, value) {
  el.dataset.icon = value;
  const now = markup(value);
  if (now || maps[parseIcon(value).set]) { el.innerHTML = now; return el; }
  el.replaceChildren();
  loadSet(parseIcon(value).set).then(() => { if (el.dataset.icon === value) el.innerHTML = markup(value); });
  return el;
}

// A decorative icon: a span.ico the screen reader skips. Label it with nearby text.
export function icon(value, cls = '') {
  return paintIcon(h('span', { class: cls ? `ico ${cls}` : 'ico', 'aria-hidden': 'true' }), value);
}

// A labelled icon-only button. Raw button on purpose: canvas chrome, not a kit form control.
// attrs.tip is a line of help for the rich tooltip (static/js/tip.js).
// attrs.class adds to xo-icon-btn (pass 'xo-w-btn' for a title-bar button); other attrs go on the button.
export function iconButton(value, label, attrs = {}) {
  const { class: cls, tip, ...rest } = attrs;
  return h('button', {
    type: 'button', class: cls ? `xo-icon-btn ${cls}` : 'xo-icon-btn', 'aria-label': label, title: label, ...(tip ? { 'data-tip': tip } : {}), ...rest,
  }, icon(value));
}

// Repaints the icon inside an iconButton (Roll up, Pin).
export function setIcon(button, value) {
  const ico = button.querySelector('.ico');
  if (ico) paintIcon(ico, value); else button.append(icon(value));
  return button;
}

// Sets both the accessible name and the tooltip.
export function setLabel(button, label) {
  button.setAttribute('aria-label', label);
  if (button.hasAttribute('data-tip-title')) button.setAttribute('data-tip-title', label);
  else button.title = label;
  return button;
}
