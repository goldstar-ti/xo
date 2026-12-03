// Kit-aware controls. Every screen builds its buttons, fields and chips here, so the Kit
// choice in Appearance (xo, daisy or wa) changes them all at once. Whichever kit is active,
// each control has the usual .value / .checked and fires the usual input / change / click
// events, so callers never need to know which one they got.
//
// Tailwind compiles only the classes it finds written out in full under static/, so every
// daisyUI class below is a complete literal string. Never build one from pieces.
import { t } from './text.js';
import { icon, iconButton, setIcon, setLabel } from './icons.js';
import { h, put, toast } from './util.js';

export const kit = () => document.documentElement.dataset.kit || 'xo';

// True when screens draw the Ribbon layout: always in the Ribbon kit, and in the other kits unless Appearance, Ribbon layout in other kits is Off.
export const ribbonLayout = () => kit() === 'ribbon' || document.documentElement.dataset.layout2 !== 'off';

const join = (...parts) => parts.filter(Boolean).join(' ');

// variant: 'primary' | 'ghost' (default) | 'danger' | 'row'. attrs: type (default 'button'), onclick, class, anything else.
// 'row' is a whole list row that acts as a button: no button look in XO or daisyUI (app.css styles .row-main),
// a plain Web Awesome button in wa. label may be a node or a list of nodes.
export function button(label, { variant = 'ghost', type = 'button', ...attrs } = {}) {
  const k = kit();
  if (variant === 'row') {
    if (k === 'wa') return h('wa-button', { ...attrs, type, variant: 'neutral', appearance: 'plain' }, label);
    return h('button', { ...attrs, type }, label);
  }
  if (k === 'wa') {
    const wa = { primary: ['brand', 'accent'], ghost: ['neutral', 'outlined'], danger: ['danger', 'outlined'] }[variant];
    return h('wa-button', { ...attrs, type, variant: wa[0], appearance: wa[1] }, label);
  }
  if (k === 'daisy') {
    const cls = {
      primary: 'tw:btn tw:btn-primary',
      ghost: 'tw:btn tw:btn-outline',
      danger: 'tw:btn tw:btn-outline tw:btn-error',
    }[variant];
    return h('button', { ...attrs, type, class: join(cls, attrs.class) }, label);
  }
  const cls = { primary: 'primary', ghost: 'ghost', danger: 'ghost danger' }[variant];
  return h('button', { ...attrs, type, class: join(cls, attrs.class) }, label);
}

// A one-line text, number, date, time or password input.
export function input(attrs = {}) {
  const k = kit();
  if (k === 'wa') return h('wa-input', attrs);
  if (k === 'daisy') return h('input', { ...attrs, class: join('tw:input tw:w-full', attrs.class) });
  return h('input', attrs);
}

export function textarea(attrs = {}) {
  const k = kit();
  if (k === 'wa') return h('wa-textarea', attrs);
  if (k === 'daisy') return h('textarea', { ...attrs, class: join('tw:textarea tw:w-full', attrs.class) });
  return h('textarea', attrs);
}

// options: [[value, label], ...]. Set the starting choice with attrs.value.
// An entry may also be a group: [groupLabel, [[value, label], ...]]. A native or daisyUI select
// draws a real group; Web Awesome's select cannot, so there each option reads "Label (Group)".
export function select(options, attrs = {}) {
  const k = kit();
  const isGroup = (o) => Array.isArray(o[1]);
  if (k === 'wa') {
    const flat = options.flatMap((o) => (isGroup(o) ? o[1].map(([value, label]) => [value, `${label} (${o[0]})`]) : [o]));
    return h('wa-select', attrs, flat.map(([value, label]) => h('wa-option', { value }, label)));
  }
  const one = ([value, label]) => h('option', { value }, label);
  const opts = options.map((o) => (isGroup(o) ? h('optgroup', { label: o[0] }, o[1].map(one)) : one(o)));
  if (k === 'daisy') return h('select', { ...attrs, class: join('tw:select tw:w-full', attrs.class) }, opts);
  return h('select', attrs, opts);
}

// A choice list where every option shows a colour swatch: a button with the chosen swatch and name that opens a grouped list.
// options: [{ value, label, swatch (any CSS colour), group (a heading, optional) }]. The list opens in the flow under the button, so a
// popover or form never clips it. Arrow keys, Enter and Escape work as in a listbox.
export function swatchSelect(label, options, { value = '', onchange, id } = {}) {
  let cur = value;
  const dot = (c) => h('span', { class: 'swatch-dot', 'aria-hidden': 'true', style: c ? `--sw: ${c}` : null });
  const btn = h('button', { type: 'button', id, class: 'swatch-select-btn', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-label': label });
  const list = h('ul', { class: 'swatch-list', role: 'listbox', 'aria-label': label, tabindex: '-1', hidden: true });
  const node = h('div', { class: 'swatch-select' }, btn, list);
  const paintBtn = () => {
    const o = options.find((x) => x.value === cur) || options[0];
    btn.replaceChildren(dot(o?.swatch), h('span', { class: 'swatch-name' }, o?.label || ''), h('span', { class: 'swatch-caret', 'aria-hidden': 'true' }, '\u25be'));
  };
  const items = [];
  let group = null;
  for (const o of options) {
    if (o.group && o.group !== group) { group = o.group; list.append(h('li', { role: 'presentation', class: 'swatch-group' }, group)); }
    const li = h('li', { role: 'option', 'aria-selected': String(o.value === cur), tabindex: '-1', 'data-value': o.value }, dot(o.swatch), h('span', { class: 'swatch-name' }, o.label));
    li.addEventListener('click', () => take(o.value));
    items.push(li);
    list.append(li);
  }
  function setOpen(on) {
    list.hidden = !on;
    btn.setAttribute('aria-expanded', String(on));
    if (on) {
      const at = items.find((li) => li.dataset.value === cur) || items[0];
      at?.scrollIntoView({ block: 'nearest' });
      at?.focus();
    }
  }
  function take(v) {
    const changed = v !== cur;
    cur = v;
    items.forEach((li) => li.setAttribute('aria-selected', String(li.dataset.value === cur)));
    paintBtn();
    setOpen(false);
    btn.focus();
    if (changed) onchange?.(v);
  }
  btn.addEventListener('click', () => setOpen(list.hidden));
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); } });
  list.addEventListener('keydown', (e) => {
    const at = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[Math.min(items.length - 1, at + 1)]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[Math.max(0, at - 1)]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); items[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1]?.focus(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (at >= 0) take(items[at].dataset.value); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); btn.focus(); }
  });
  paintBtn();
  return withValue(node, { get: () => cur, set: (v) => { cur = v; items.forEach((li) => li.setAttribute('aria-selected', String(li.dataset.value === cur))); paintBtn(); } });
}

// A colour picker. Always the browser's own: Web Awesome's text input cannot pick a colour.
export function colour(attrs = {}) {
  return h('input', { ...attrs, type: 'color', class: join('colour-input', attrs.class) });
}

// A tick box with no label of its own: wrap it in field() or pass aria-label.
export function checkbox(attrs = {}) {
  const k = kit();
  if (k === 'wa') return h('wa-checkbox', attrs);
  if (k === 'daisy') return h('input', { ...attrs, type: 'checkbox', class: join('tw:checkbox', attrs.class) });
  return h('input', { ...attrs, type: 'checkbox' });
}

// A choice chip that is either pressed or not. The caller redraws when it changes. One look in every kit (D-76).
// kind names what the chip chooses (prio, tag, place, focus, status, label, filter, other): with Appearance, Chips, Colourful chips on, each kind has its own hue.
// tone: 'good', 'mid' or 'bad' tints it green, yellow or amber (check-in groups); omit for the plain chip.
// A pressed chip starts with a tick unless tick is false (a chip that removes itself when pressed).
// icon: an icon value drawn before the label. count: a number or short text drawn after it. Same DOM in every kit.
export function chip(label, { pressed = false, onclick, tone, kind = 'other', tick = true, icon: ic = null, count = null, ...attrs } = {}) {
  return h('button', { ...attrs, 'aria-pressed': String(!!pressed), onclick, 'data-tone': tone || null, 'data-chip-kind': kind, type: 'button', class: join('chip', pressed && 'on', attrs.class) },
    pressed && tick ? icon('tabler/check', 'chip-tick') : null, ic ? icon(ic, 'chip-ico') : null, label,
    count != null ? h('span', { class: 'chip-count' }, String(count)) : null);
}

// A text box with a list of matching options under it. Not a native datalist, so every kit looks the same.
//   label: the accessible name. options: a list of strings, or a function returning one (read at each use).
//   value: a string (single) or a list of strings (multi). multi shows the chosen values as removable chips.
//   onchange(value): fires when a value is chosen or removed. id: the text box's id. placeholder: its hint.
//   onNew(text): called on Enter or blur with text that matches no option. It returns a promise of true (keep
//   the text), a string (keep that name instead) or false (drop the text and restore the previous value).
// Returns { node, read, focus, input }. read() gives the string, or the list in multi.
let comboCount = 0;
export function combo(label, { id, value, options = [], multi = false, onchange, placeholder, onNew } = {}) {
  const listId = `combo-list-${++comboCount}`;
  const lower = (s) => String(s).toLowerCase();
  const all = () => {
    const seen = new Set();
    return (typeof options === 'function' ? options() : options).filter((o) => o && !seen.has(lower(o)) && seen.add(lower(o)));
  };
  let chosen = multi ? [...(value || [])] : String(value || '');
  let shown = [];
  let active = -1;
  let asking = false;
  const ctl = input({ id, autocomplete: 'off', placeholder, value: multi ? '' : chosen });
  // The role and aria attributes belong on the real input: in Web Awesome that sits inside the host's shadow root, which
  // is not there until the host has rendered, so they are kept and applied then.
  const aria = { role: 'combobox', 'aria-label': label, 'aria-expanded': 'false', 'aria-controls': listId, 'aria-autocomplete': 'list' };
  const paint = () => {
    if (ctl.localName === 'wa-input' && !ctl.shadowRoot?.querySelector('input')) return;
    const nf = nativeField(ctl);
    for (const [k, v] of Object.entries(aria)) { if (v == null) nf.removeAttribute(k); else nf.setAttribute(k, v); }
  };
  const setAria = (k, v) => { aria[k] = v; paint(); };
  if (ctl.updateComplete) ctl.updateComplete.then(paint);
  else paint();
  const list = h('ul', { id: listId, role: 'listbox', class: 'combo-list', 'aria-label': label, hidden: true });
  const chips = multi ? h('div', { class: 'combo-chips' }) : null;
  const node = h('div', { class: 'combo' }, chips, ctl, list);

  const drawChips = () => {
    if (!chips) return;
    chips.textContent = '';
    put(chips, chosen.map((c) => chip(`${c} ×`, { pressed: true, tick: false, kind: 'label', 'aria-label': t('common.labels.remove', { name: c }), onclick: () => { chosen = chosen.filter((x) => x !== c); drawChips(); onchange?.([...chosen]); } })));
  };
  const setOpen = (on) => {
    list.hidden = !on;
    setAria('aria-expanded', String(on));
    if (!on || active < 0) setAria('aria-activedescendant', null);
  };
  const draw = () => {
    const q = lower(ctl.value.trim());
    shown = all().filter((o) => !(multi && chosen.some((c) => lower(c) === lower(o))) && lower(o).includes(q)).slice(0, 50);
    if (active >= shown.length) active = shown.length - 1;
    list.textContent = '';
    put(list, shown.map((o, i) => {
      const li = h('li', { id: `${listId}-${i}`, role: 'option', 'aria-selected': String(i === active), class: i === active ? 'on' : null }, o);
      li.addEventListener('mousedown', (e) => e.preventDefault());
      li.addEventListener('click', () => take(o));
      return li;
    }));
    if (!shown.length && q && onNew) put(list, h('li', { role: 'presentation', class: 'combo-none' }, t('common.labels.none')));
    if (active >= 0) setAria('aria-activedescendant', `${listId}-${active}`);
    setOpen(shown.length > 0 || (!!q && !!onNew));
  };
  function take(o) {
    if (multi) {
      if (!chosen.some((c) => lower(c) === lower(o))) { chosen = [...chosen, o]; drawChips(); onchange?.([...chosen]); }
      ctl.value = '';
    } else {
      ctl.value = o;
      if (chosen !== o) { chosen = o; onchange?.(o); }
    }
    active = -1;
    setOpen(false);
  }
  async function commit() {
    const text = ctl.value.trim();
    if (!text) {
      if (!multi && chosen) { chosen = ''; onchange?.(''); }
      return;
    }
    if (!multi && lower(text) === lower(chosen)) return;
    const hit = all().find((o) => lower(o) === lower(text));
    if (hit || !onNew) { take(hit || text); return; }
    if (asking) return;
    asking = true;
    let res = false;
    try { res = await onNew(text); } finally { asking = false; }
    if (res) take(typeof res === 'string' ? res : text);
    else { ctl.value = multi ? '' : chosen; setOpen(false); }
  }
  ctl.addEventListener('input', () => { active = -1; draw(); });
  ctl.addEventListener('focus', draw);
  ctl.addEventListener('click', draw);
  ctl.addEventListener('focusout', (e) => {
    if (node.contains(e.relatedTarget) || asking || !node.isConnected) return;
    setOpen(false);
    commit();
  });
  ctl.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) draw();
      if (!shown.length) return;
      active = e.key === 'ArrowDown' ? (active + 1) % shown.length : (active - 1 + shown.length) % shown.length;
      draw();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (!list.hidden && active >= 0 && shown[active]) take(shown[active]);
      else commit();
    } else if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === 'Backspace' && multi && !ctl.value && chosen.length) {
      chosen = chosen.slice(0, -1);
      drawChips();
      onchange?.([...chosen]);
    }
  });
  drawChips();
  return { node, read: () => (multi ? [...chosen] : ctl.value.trim()), focus: () => ctl.focus(), input: ctl };
}

// A shortcut as keycaps: "Ctrl+K" becomes two keys joined by a plus; a lone "+" key stays one part.
export function keyCaps(label) {
  const parts = String(label).split(/\+(?=.)/);
  const nodes = [];
  parts.forEach((p, i) => {
    if (i) nodes.push(h('span', { class: 'xo-keys-plus', 'aria-hidden': 'true' }, '+'));
    nodes.push(h('kbd', { class: 'xo-kbd' }, p));
  });
  return h('span', { class: 'xo-keys' }, ...nodes);
}

// A labelled control with an optional hint. opts.half puts it in half a row of a .fields grid.
// The control's own id (set it in its attrs) ties the label to it.
export function field(label, control, hint, { half = false } = {}) {
  const k = kit();
  const isCheck = control.type === 'checkbox' || control.localName === 'wa-checkbox';
  const cls = join('field', half && 'half', isCheck && 'check', k === 'daisy' && 'tw:fieldset');
  if (k === 'wa') {
    if (isCheck) control.append(label);
    else control.setAttribute('label', label);
    if (hint) control.setAttribute('hint', hint);
    return h('div', { class: cls }, control);
  }
  const small = hint && h('small', { class: k === 'daisy' ? 'tw:label' : null }, hint);
  if (isCheck) return h('label', { class: cls }, control, h('span', {}, label), small);
  return h('div', { class: cls }, h('label', { for: control.id || null, class: k === 'daisy' ? 'tw:label' : null }, label), control, small);
}

// A highlighted note with an optional icon. kind: 'brand' (default) | 'warning' | 'neutral' | 'danger'.
// body is a string or nodes; ic is an icon value for icon(), e.g. 'tabler/info-circle'.
const CALLOUT = {
  brand: { wa: 'brand', daisy: 'tw:alert tw:alert-info' },
  warning: { wa: 'warning', daisy: 'tw:alert tw:alert-warning' },
  neutral: { wa: 'neutral', daisy: 'tw:alert' },
  danger: { wa: 'danger', daisy: 'tw:alert tw:alert-error' },
};
export function callout(body, { kind = 'brand', icon: ic = null } = {}) {
  const k = kit();
  const m = CALLOUT[kind] || CALLOUT.brand;
  const nodes = Array.isArray(body) ? body : [body];
  if (k === 'wa') return h('wa-callout', { variant: m.wa }, ic ? h('span', { slot: 'icon' }, icon(ic)) : null, ...nodes);
  const text = h('div', { class: 'callout-body' }, ...nodes);
  if (k === 'daisy') return h('div', { role: 'alert', class: join('callout', kind, m.daisy) }, ic ? icon(ic) : null, text);
  return h('div', { class: join('callout', kind) }, ic ? icon(ic) : null, text);
}

// The message inside the toast. kind is '' or 'bad'. XO keeps plain text in its own box, so
// only Web Awesome and daisyUI wrap it in a callout.
export function notice(text, kind = '') {
  if (['xo', 'ribbon'].includes(kit())) return document.createTextNode(text);
  return callout(text, { kind: kind === 'bad' ? 'danger' : 'brand' });
}

// A status pill. kind: 'accent' (default) | 'neutral' | 'warning' | 'danger' | 'success'.
const TAG = {
  accent: { wa: 'brand', daisy: 'tw:badge tw:badge-soft tw:badge-primary' },
  neutral: { wa: 'neutral', daisy: 'tw:badge tw:badge-soft' },
  warning: { wa: 'warning', daisy: 'tw:badge tw:badge-soft tw:badge-warning' },
  danger: { wa: 'danger', daisy: 'tw:badge tw:badge-soft tw:badge-error' },
  success: { wa: 'success', daisy: 'tw:badge tw:badge-soft tw:badge-success' },
};
export function tag(text, kind = 'accent') {
  const k = kit();
  const m = TAG[kind] || TAG.accent;
  if (k === 'wa') return h('wa-tag', { pill: true, size: 'small', variant: m.wa }, text);
  if (k === 'daisy') return h('span', { class: join('tag', kind, m.daisy) }, text);
  return h('span', { class: join('tag', kind) }, text);
}

// A progress bar. value is a fraction from 0 to 1 (not a percentage); label is its accessible name.
export function progress(value, label) {
  const k = kit();
  const pct = Math.round(Math.min(1, Math.max(0, Number(value) || 0)) * 100);
  if (k === 'wa') return h('wa-progress-bar', { value: pct, label });
  return h('progress', { max: 100, value: pct, 'aria-label': label, class: join('xo-progress', k === 'daisy' && 'tw:progress tw:progress-primary tw:w-full') });
}

// A list row that is a link: leaf icon, title, one muted line, and a chevron at the end.
// tile: true draws the icon in a tinted square tile (the Ribbon layout).
export function linkRow({ icon: ic, title, sub, href, tile = false } = {}) {
  return h('a', { class: 'link-row', href },
    ic ? icon(ic, tile ? 'link-row-tile' : 'link-row-ico') : null,
    h('span', { class: 'link-row-text' }, h('span', { class: 'link-row-title' }, title), sub ? h('span', { class: 'link-row-sub' }, sub) : null),
    icon('tabler/chevron-right', 'link-row-go'));
}

// The real text field inside a control. Web Awesome keeps it in an open shadow root; the other kits' controls are the field.
export const nativeField = (el) => el.shadowRoot?.querySelector('textarea, input') || el;

// Focuses a control. A Web Awesome one is loaded lazily and draws its inner field a moment
// later, so wait for that first.
// By default the page does not scroll to it, so a redraw keeps the reader's place; pass { preventScroll: false } to bring it into view.
export async function focusControl(el, { preventScroll = true } = {}) {
  if (el.localName.startsWith('wa-')) {
    await customElements.whenDefined(el.localName);
    await el.updateComplete;
  }
  el.focus({ preventScroll });
}

// Runs fn (which rebuilds part of the page inside container) and keeps the reader's place: the scroll of the container, the window
// and every [data-keep-scroll] area, and the focused control (found again by its data-fk). Positions come back now, after layout and
// once fonts load; a later pass is skipped if the reader has scrolled since the one before.
export function keepView(container, fn) {
  const doc = document.scrollingElement;
  const isDoc = !container || container === doc || container === document.documentElement || container === document.body;
  const scope = isDoc ? document : container;
  const active = document.activeElement;
  const fk = active && active !== document.body && (isDoc || container.contains(active)) ? active.dataset?.fk : null;
  const top = isDoc ? 0 : container.scrollTop;
  const y = window.scrollY;
  const inner = [...scope.querySelectorAll('[data-keep-scroll]')].map((el, i) => [el.dataset.keepScroll || String(i), el.scrollTop]);
  fn();
  let set = null;
  const restore = (first) => {
    if (!first && set && (Math.abs(window.scrollY - set.y) > 2 || (!isDoc && Math.abs(container.scrollTop - set.top) > 2))) return; // the reader scrolled: leave it
    if (!isDoc) container.scrollTop = top;
    window.scrollTo(0, y);
    inner.forEach(([key, t0]) => {
      const el = scope.querySelector(`[data-keep-scroll="${CSS.escape(key)}"]`);
      if (el && el.scrollTop !== t0) el.scrollTop = t0;
    });
    set = { y: window.scrollY, top: isDoc ? 0 : container.scrollTop };
  };
  restore(true);
  const el = fk && scope.querySelector(`[data-fk="${CSS.escape(fk)}"]`);
  if (el && el.getAttribute('role') !== 'combobox') focusControl(el).catch(() => {}); // a combobox opens its list on focus, so it is left
  requestAnimationFrame(() => restore(false));
  document.fonts?.ready?.then(() => restore(false));
}

// ---- Appearance components -------------------------------------------------------------
// Each is drawn three ways. A value-holding one has .value (or .checked / .open) and calls its
// callback with the new value, whichever kit is active.

const uid = (() => { let n = 0; return (p) => `${p}${++n}`; })();

// A labelled wrapper for the kits that have no label of their own (xo, daisy).
const labelled = (label, control) => h('div', { class: 'xo-ctl' }, label ? h('span', { class: 'xo-ctl-label' }, label) : null, control);

// A radio group built from buttons: one tab stop, arrow keys move and choose.
// make(item, on) returns the button's content and extra attrs. Returns { group, set, get }.
function radioButtons({ label, items, value, onchange, groupClass, btnClass }) {
  let cur = value;
  const group = h('div', { class: groupClass, role: 'radiogroup', 'aria-label': label });
  const btns = items.map((it) => {
    const b = h('button', { type: 'button', role: 'radio', 'data-value': it.value, onclick: () => pick(it.value) }, it.content);
    group.append(b);
    return b;
  });
  const paint = () => items.forEach((it, i) => {
    const on = it.value === cur;
    btns[i].setAttribute('aria-checked', on ? 'true' : 'false');
    btns[i].tabIndex = on || (cur == null && i === 0) ? 0 : -1;
    btns[i].className = btnClass(on);
  });
  function pick(v, fire = true) {
    const changed = v !== cur;
    cur = v;
    paint();
    if (changed && fire) onchange?.(v);
  }
  group.addEventListener('keydown', (e) => {
    const at = btns.indexOf(e.target.closest('button'));
    if (at < 0) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = (at + step + items.length) % items.length;
    pick(items[next].value);
    btns[next].focus();
  });
  paint();
  return { group, set: (v) => pick(v, false), get: () => cur };
}

// Gives the wrapper a .value that reads and writes the control's state.
function withValue(el, api) {
  Object.defineProperty(el, 'value', { get: api.get, set: api.set, configurable: true });
  return el;
}

// A short choice drawn as one joined row of buttons. options: [[value, label], ...].
// bare: draw no visible label (the label stays as the accessible name). size: 'sm' for a compact row.
export function segmented(label, options, { value, onchange, bare = false, size = '', ...attrs } = {}) {
  const k = kit();
  if (k === 'wa') {
    const g = h('wa-radio-group', { ...attrs, ...(bare ? { 'aria-label': label } : { label }), orientation: 'horizontal', class: join('xo-seg-wa', attrs.class) },
      options.map(([v, l]) => h('wa-radio', { value: v, appearance: 'button', size: size === 'sm' ? 'small' : null }, l)));
    if (value != null) g.setAttribute('value', value);
    g.addEventListener('change', () => onchange?.(g.value));
    return g;
  }
  const daisy = k === 'daisy';
  const r = radioButtons({
    label,
    items: options.map(([v, l]) => ({ value: v, content: l })),
    value,
    onchange,
    groupClass: join(daisy ? 'xo-seg tw:join' : 'xo-seg', size === 'sm' ? 'sm' : null),
    btnClass: (on) => (daisy ? (on ? 'tw:btn tw:join-item tw:btn-primary' : 'tw:btn tw:join-item tw:btn-outline') : on ? 'on' : ''),
  });
  return withValue(labelled(bare ? null : label, r.group), r);
}

// An on/off switch with its own label.
export function toggle(label, { checked = false, onchange, ...attrs } = {}) {
  const k = kit();
  if (k === 'wa') {
    const el = h('wa-switch', { ...attrs, checked: checked || null }, label);
    el.addEventListener('change', () => onchange?.(el.checked));
    return el;
  }
  const box = h('input', {
    ...attrs, type: 'checkbox', role: 'switch', checked: checked || null, 'aria-checked': String(!!checked),
    class: join(k === 'daisy' ? 'tw:toggle' : 'xo-switch', attrs.class),
  });
  box.addEventListener('change', () => { box.setAttribute('aria-checked', String(box.checked)); onchange?.(box.checked); });
  const el = h('label', { class: 'xo-toggle' }, box, h('span', {}, label));
  Object.defineProperty(el, 'checked', { get: () => box.checked, set: (v) => { box.checked = !!v; box.setAttribute('aria-checked', String(!!v)); }, configurable: true });
  el.input = box;
  return el;
}

// A small count or tag. kind: '' | 'accent' | 'bad'.
export function badge(text, kind = '') {
  const k = kit();
  if (k === 'wa') return h('wa-badge', { variant: { accent: 'brand', bad: 'danger' }[kind] || 'neutral' }, text);
  if (k === 'daisy') {
    const cls = { accent: 'tw:badge tw:badge-sm tw:badge-primary', bad: 'tw:badge tw:badge-sm tw:badge-error' }[kind] || 'tw:badge tw:badge-sm';
    return h('span', { class: cls }, text);
  }
  return h('span', { class: join('badge', kind) }, text);
}

// A section that opens and closes. body: a node or a list. badge: a node shown beside the title.
// icon: an icon value drawn before the title. count: a number or short text in a pill after it.
export function disclosure(title, body, { open = false, badge: tag = null, id, onToggle, icon: ic = null, count = null } = {}) {
  const k = kit();
  const ico = ic ? icon(ic, 'xo-disc-ico') : null;
  const cnt = count != null ? h('span', { class: 'xo-disc-count' }, String(count)) : null;
  if (k === 'wa') {
    const el = h('wa-details', { id, open: open || null, class: 'xo-disc' },
      h('span', { slot: 'summary', class: 'xo-disc-head' }, ico, h('span', { class: 'xo-disc-title' }, title, tag), cnt), body);
    el.addEventListener('wa-show', (e) => { if (e.target === el) onToggle?.(true); });
    el.addEventListener('wa-hide', (e) => { if (e.target === el) onToggle?.(false); });
    return el;
  }
  const daisy = k === 'daisy';
  const el = h('details', { id, open: open || null, class: daisy ? 'xo-disc tw:collapse tw:border tw:border-base-300' : 'xo-disc' },
    h('summary', { class: daisy ? 'tw:collapse-title' : null }, ico, h('span', { class: 'xo-disc-title' }, title, tag), cnt),
    h('div', { class: daisy ? 'tw:collapse-content xo-disc-body' : 'xo-disc-body' }, body));
  el.addEventListener('toggle', () => onToggle?.(el.open));
  return el;
}

// The lead card at the top of a phone screen: a label line, a title, meta lines with icons and actions.
// meta: [{ icon, text }]. actions: nodes. solid: a solid module-colour card. module: the module id that sets --m. No wording lives here.
export function leadCard({ icon: ic = null, label, pill = null, title, meta = [], actions = [], solid = false, module = null } = {}) {
  return h('section', { class: 'xo-lead', 'data-solid': String(!!solid), 'data-module': module || null },
    h('p', { class: 'xo-lead-head' }, h('span', { class: 'xo-lead-label' }, ic ? icon(ic) : null, label), pill ? h('span', { class: 'xo-lead-pill' }, pill) : null),
    h('h2', { class: 'xo-lead-title' }, title),
    meta.length ? h('p', { class: 'xo-lead-meta' }, meta.map((m) => h('span', {}, m.icon ? icon(m.icon) : null, m.text))) : null,
    actions.length ? h('div', { class: 'xo-lead-actions' }, actions) : null);
}

// A row of big choices, each with a title, one line of help and a small drawn sample.
// cards: [{ value, title, hint, sample }]. sample is optional: a node, or a function (card) that returns
// a node, which draws the corner of the look for a picture option.
export function optionCards(label, cards, { value, onchange, ...attrs } = {}) {
  const k = kit();
  const daisy = k === 'daisy';
  const inner = (c) => {
    const sample = typeof c.sample === 'function' ? c.sample(c) : c.sample;
    const body = [sample ? h('span', { class: 'xo-opt-sample', 'aria-hidden': 'true' }, sample) : null,
      h('span', { class: 'xo-opt-title' }, c.title), c.hint ? h('span', { class: 'xo-opt-hint' }, c.hint) : null];
    return k === 'wa' ? h('wa-card', { class: 'xo-opt-card' }, body) : body;
  };
  const r = radioButtons({
    label,
    items: cards.map((c) => ({ value: c.value, content: inner(c) })),
    value,
    onchange,
    groupClass: join('xo-opts', attrs.class),
    btnClass: (on) => join('xo-opt', on && 'on', daisy && 'tw:card tw:border', daisy && (on ? 'tw:border-primary' : 'tw:border-base-300')),
  });
  return withValue(labelled(label, r.group), r);
}

// A one-line search field with a clear button. oninput(text) runs on every change.
export function searchBox({ placeholder = '', oninput, value = '', label, ...attrs } = {}) {
  const k = kit();
  if (k === 'wa') {
    const el = h('wa-input', { ...attrs, type: 'search', 'with-clear': true, placeholder, label: label || null, value });
    el.addEventListener('input', () => oninput?.(el.value));
    return el;
  }
  const box = h('input', {
    ...attrs, type: 'search', placeholder, 'aria-label': label || placeholder, value,
    class: join(k === 'daisy' && 'tw:input tw:w-full', attrs.class),
  });
  const clear = iconButton('tabler/cancel', t('common.clear'), { class: 'xo-search-x', hidden: !value || null,
    onclick: () => { box.value = ''; fire(); box.focus(); } });
  const fire = () => { clear.hidden = !box.value; oninput?.(box.value); };
  box.addEventListener('input', fire);
  const el = h('div', { class: 'xo-search' }, box, clear);
  Object.defineProperty(el, 'value', { get: () => box.value, set: (v) => { box.value = v; clear.hidden = !v; }, configurable: true });
  el.input = box;
  return el;
}

// A paged list with an optional filter box. render(item) returns an li; filter(item, query) -> bool.
// redraw(newItems) swaps the items and keeps the current page and filter. ArrowLeft and ArrowRight on
// the pager (outside the filter box) turn the page, as a component key like the tree's roving focus.
export function pager({ items = [], perPage = 6, render, filter, label, filterLabel } = {}) {
  let all = items;
  let page = 0;
  let query = '';
  const list = h('ul', { class: 'list xo-pager-list' });
  const note = h('p', { class: 'note', hidden: true }, t('common.pager.none'));
  const prev = iconButton('caret-left', t('common.pager.prev'), { onclick: () => go(page - 1) });
  const next = iconButton('caret-right', t('common.pager.next'), { onclick: () => go(page + 1) });
  const where = h('span', { class: 'meta', 'aria-live': 'polite' });
  const box = filter ? searchBox({ label: filterLabel, placeholder: filterLabel, oninput: (v) => { query = v; page = 0; draw(); } }) : null;
  const bar = h('div', { class: 'xo-pager-bar' }, box, prev, where, next);
  const node = h('div', { class: 'xo-pager', role: 'group', 'aria-label': label || null }, bar, list, note);
  const shown = () => (filter && query.trim() ? all.filter((item) => filter(item, query)) : all);
  function draw() {
    const rows = shown();
    const total = Math.max(1, Math.ceil(rows.length / perPage));
    page = Math.min(Math.max(0, page), total - 1);
    list.replaceChildren(...rows.slice(page * perPage, (page + 1) * perPage).map(render));
    list.hidden = !rows.length;
    note.hidden = !!rows.length;
    prev.hidden = next.hidden = where.hidden = total < 2;
    prev.disabled = page === 0;
    next.disabled = page === total - 1;
    where.textContent = t('common.pager.page_of', { n: page + 1, total });
    bar.hidden = !box && total < 2;
  }
  function go(n) {
    const had = node.contains(document.activeElement);
    const forward = n > page;
    page = n;
    draw();
    // A button that disables on the first or last page drops focus: hand it to the other one.
    const at = document.activeElement;
    if (had && (!node.contains(at) || at.disabled)) {
      const [first, second] = forward ? [next, prev] : [prev, next];
      (first.disabled ? second : first).focus();
    }
  }
  node.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    if (e.target.closest?.('input, textarea, select, wa-input, [contenteditable]')) return;
    const to = page + (e.key === 'ArrowLeft' ? -1 : 1);
    const total = Math.max(1, Math.ceil(shown().length / perPage));
    if (to < 0 || to >= total) return;
    e.preventDefault();
    go(to);
  });
  draw();
  return { node, redraw(newItems) { all = newItems; draw(); } };
}

// A font chooser. fonts: the same list select() takes, groups of [value, label]. A font value
// "g:<slug>|<Family>" is a catalogue font: it loads (through XOLook.ensureFont) only when it is
// chosen or highlighted. mono: the fallback for the sample is a monospace face.
export function fontPicker({ value, fonts = [], onchange, mono = false, label, id } = {}) {
  const k = kit();
  const L = window.XOLook;
  const flat = fonts.flatMap((o) => (Array.isArray(o[1]) ? o[1].map(([v, l]) => [v, l, o[0]]) : [[o[0], o[1], '']]));
  const nameOf = (v) => (flat.find((f) => f[0] === v) || [v, String(v).split('|').pop()])[1];
  const listId = uid('xo-fl');
  let cur = value;
  let active = -1;
  let shown = [];
  const box = k === 'wa'
    ? h('wa-input', { id, label: label || null, value: nameOf(value), autocomplete: 'off' })
    : h('input', { id, type: 'text', 'aria-label': label || null, value: nameOf(value), autocomplete: 'off', class: join(k === 'daisy' && 'tw:input tw:w-full') });
  for (const [a, v] of Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': listId })) box.setAttribute(a, v);
  const list = h('ul', { class: 'xo-fl-list', role: 'listbox', id: listId, hidden: true });
  const sample = h('p', { class: 'xo-fl-sample' }, t('common.font_sample'));
  const wrap = h('div', { class: 'xo-fl' }, box, list, sample);

  function paintSample(v) {
    L?.ensureFont?.(v);
    sample.style.fontFamily = L?.stackOf ? L.stackOf(v, mono) : '';
  }
  function draw(query) {
    const q = query.trim().toLowerCase();
    shown = flat.filter((f) => !q || f[1].toLowerCase().includes(q) || f[2].toLowerCase().includes(q));
    let lastGroup = null;
    list.replaceChildren(...shown.flatMap((f, i) => {
      const row = h('li', { role: 'option', id: `${listId}-${i}`, 'data-value': f[0], 'aria-selected': f[0] === cur ? 'true' : 'false', onmousedown: (e) => { e.preventDefault(); choose(i); } }, f[1]);
      const head = f[2] && f[2] !== lastGroup ? h('li', { role: 'presentation', class: 'xo-fl-group' }, f[2]) : null;
      lastGroup = f[2];
      return head ? [head, row] : [row];
    }));
    if (!shown.length) list.append(h('li', { role: 'presentation', class: 'xo-fl-none' }, t('common.no_match')));
    mark(shown.length ? 0 : -1);
  }
  function mark(i) {
    active = i;
    list.querySelectorAll('[role=option]').forEach((o, n) => o.classList.toggle('active', n === i));
    if (i >= 0) {
      const row = list.querySelector(`#${listId}-${i}`);
      box.setAttribute('aria-activedescendant', row.id);
      row.scrollIntoView({ block: 'nearest' });
      paintSample(shown[i][0]);
    } else box.removeAttribute('aria-activedescendant');
  }
  function open(query = '') {
    draw(query);
    list.hidden = false;
    box.setAttribute('aria-expanded', 'true');
  }
  function close(restore = true) {
    list.hidden = true;
    box.setAttribute('aria-expanded', 'false');
    if (restore) { box.value = nameOf(cur); paintSample(cur); }
  }
  function choose(i) {
    if (i < 0 || !shown[i]) return;
    cur = shown[i][0];
    box.value = shown[i][1];
    close(false);
    paintSample(cur);
    onchange?.(cur);
  }
  box.addEventListener('focus', () => { if (list.hidden) open(''); });
  box.addEventListener('input', () => open(box.value));
  box.addEventListener('blur', () => close());
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.hidden) open('');
      if (shown.length) mark((active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length);
    } else if (e.key === 'Enter') {
      if (!list.hidden) { e.preventDefault(); choose(active); }
    } else if (e.key === 'Escape') {
      if (!list.hidden) { e.preventDefault(); close(); }
    }
  });
  paintSample(cur);
  return withValue(wrap, { get: () => cur, set: (v) => { cur = v; box.value = nameOf(v); paintSample(v); } });
}

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const hexOf = (v) => {
  const m = HEX.exec(String(v || '').trim());
  if (!m) return null;
  const d = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return `#${d.toLowerCase()}`;
};

// A colour: a chip you can click (Pickr opens) plus a hex box. value is "#rrggbb" or "#rrggbbaa".
// onchange(hex) on a valid change. The same markup in every kit.
export function colourField({ value = '#000000', onchange, label, ...attrs } = {}) {
  const k = kit();
  let cur = hexOf(value) || '#000000';
  const chip = h('button', { type: 'button', class: 'xo-colour-chip', 'aria-label': label ? `${t('common.pick_colour')}: ${label}` : t('common.pick_colour') });
  const text = h('input', { type: 'text', value: cur, maxlength: '9', spellcheck: 'false', 'aria-label': label ? `${label} (hex)` : null, class: join('xo-hex', k === 'daisy' && 'tw:input') });
  const paint = () => { chip.style.setProperty('--chip', cur); };
  paint();
  const take = (v, fire) => { cur = v; text.value = v; paint(); if (fire) onchange?.(v); };
  text.addEventListener('change', () => {
    const v = hexOf(text.value);
    if (!v) { text.value = cur; return; }
    take(v, true);
  });
  // Pickr writes the hex box: dragging fires input, Apply fires change.
  text.addEventListener('input', () => { const v = hexOf(text.value); if (v) { cur = v; paint(); } });
  text.addEventListener('xo:picked', () => { const v = hexOf(text.value); if (v) take(v, true); });
  const keep = iconButton('tabler/bookmark-plus', t('common.colour_save'), {
    class: 'xo-colour-keep',
    onclick: () => import('./colourpicker.js').then((m) => m.saveColour(cur)).then(() => toast(t('common.colour_saved')), () => {}),
  });
  const el = h('div', { ...attrs, class: 'xo-colour-field' }, chip, text, keep);
  import('./colourpicker.js').then((m) => m.attachColourPicker(text, { trigger: chip, alpha: true }));
  return withValue(el, { get: () => cur, set: (v) => { const x = hexOf(v); if (x) take(x, false); } });
}

// Tints one element with a colour the owner picked: sets --m-src and the class xo-tint. app.css derives --m and --m-soft
// from it at the module colours' fixed lightness, so the raw colour is never drawn. A missing or bad colour leaves el alone.
export function tint(el, hex) {
  const c = hexOf(hex);
  if (!el || !c) return el;
  el.classList.add('xo-tint');
  el.style.setProperty('--m-src', c.slice(0, 7));
  return el;
}

// A list the reader can reorder by dragging the handle or with the Up and Down buttons.
// render(item, index) returns the row's content. onmove(from, to, items) runs after each move.
export function sortList(items, { onmove, render, label, fk } = {}) {
  let list = items.slice();
  const ul = h('ul', { class: 'xo-sort', 'aria-label': label || null });
  const arrow = (cls, ic, name, fn, off, extra = {}) => iconButton(ic, name, { class: `xo-sort-btn ${cls}`, disabled: off || null, onclick: fn, ...extra });
  function move(from, to, focus) {
    if (to < 0 || to >= list.length || from === to) return;
    list.splice(to, 0, list.splice(from, 1)[0]);
    draw();
    onmove?.(from, to, list.slice());
    if (focus) ul.children[to]?.querySelector(`.${focus}:not(:disabled)`)?.focus();
  }
  function draw() {
    ul.replaceChildren(...list.map((item, i) => {
      const key = String(item?.key ?? item);
      const fkOf = (part) => (fk ? { 'data-fk': `${fk}-${part}-${key}` } : {});
      const grip = iconButton('tabler/grip-vertical', t('common.drag'), { class: 'xo-sort-btn xo-sort-grip', ...fkOf('grip') });
      const li = h('li', { class: 'xo-sort-row' }, grip, h('div', { class: 'xo-sort-body' }, render ? render(item, i) : String(item)),
        arrow('xo-sort-up', 'tabler/chevron-up', t('common.up'), () => move(i, i - 1, 'xo-sort-up'), i === 0, fkOf('up')),
        arrow('xo-sort-down', 'tabler/chevron-down', t('common.down'), () => move(i, i + 1, 'xo-sort-down'), i === list.length - 1, fkOf('down')));
      grip.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        li.classList.add('dragging');
        const from = i;
        const over = (ev) => {
          ev.preventDefault();
          const rows = [...ul.children].filter((r) => r !== li);
          const next = rows.find((r) => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
          if (next) next.before(li); else ul.append(li);
          if (ev.clientY < 40) window.scrollBy(0, -12);
          else if (ev.clientY > window.innerHeight - 40) window.scrollBy(0, 12);
        };
        const done = () => {
          window.removeEventListener('pointermove', over);
          window.removeEventListener('pointerup', done);
          window.removeEventListener('pointercancel', done);
          li.classList.remove('dragging');
          const to = [...ul.children].indexOf(li);
          if (to === from) return;
          move(from, to, 'xo-sort-grip');
        };
        window.addEventListener('pointermove', over);
        window.addEventListener('pointerup', done);
        window.addEventListener('pointercancel', done);
      });
      return li;
    }));
  }
  draw();
  ul.set = (next) => { list = next.slice(); draw(); };
  ul.items = () => list.slice();
  return ul;
}

// A figure: a label and a big value. The Figure style choice in Appearance restyles .figure.
export function stat(label, value) {
  const k = kit();
  if (k === 'daisy') return h('div', { class: 'figure tw:stat tw:p-0' }, h('div', { class: 'tw:stat-title' }, label), h('div', { class: 'tw:stat-value' }, h('strong', {}, value)));
  return h('div', { class: 'figure' }, h('span', { class: 'figure-label' }, label), h('strong', {}, value));
}

// ---- Controls from the design handoff (section 5) ----------------------------------------
// Each reads --m (the module colour) when it sits inside a module, else the accent.

const SVG = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [a, v] of Object.entries(attrs)) el.setAttribute(a, v);
  return el;
};
// Text for a screen reader only, for controls whose kit draws no visible label.
const srText = (text) => h('span', { class: 'xo-sr' }, text);

// A round tick box for "done or not done". label is its name: aria-label, or visible with showLabel.
// Returns a node with .checked (get and set) and .input. onchange(checked) runs on a user change.
export function tickBox({ checked = false, label, showLabel = false, onchange, ...attrs } = {}) {
  const k = kit();
  if (k === 'wa') {
    const el = h('wa-checkbox', { ...attrs, checked: checked || null, class: join('xo-tick-wa', attrs.class) },
      showLabel ? label : srText(label));
    el.addEventListener('change', () => onchange?.(el.checked));
    return el;
  }
  const cls = k === 'daisy' ? 'xo-tickbox tw:checkbox tw:checkbox-primary tw:rounded-full' : 'xo-tickbox';
  const box = h('input', { ...attrs, type: 'checkbox', checked: checked || null, 'aria-label': showLabel ? null : label, class: join(cls, attrs.class) });
  box.addEventListener('change', () => onchange?.(box.checked));
  const el = h('label', { class: 'xo-tick' }, box, showLabel ? h('span', { class: 'xo-tick-label' }, label) : null);
  Object.defineProperty(el, 'checked', { get: () => box.checked, set: (v) => { box.checked = !!v; }, configurable: true });
  el.input = box;
  return el;
}

// A round play button with a progress ring that starts a timed sitting. progress is 0 to 1.
// Returns the button with .progress (get and set, redraws the ring).
export function playRing({ label, progress: start = 0, onclick, ...attrs } = {}) {
  const k = kit();
  const track = svgEl('circle', { class: 'xo-ring-track', cx: 18, cy: 18, r: 16, pathLength: 100, fill: 'none', 'stroke-width': 3 });
  const bar = svgEl('circle', { class: 'xo-ring-bar', cx: 18, cy: 18, r: 16, pathLength: 100, fill: 'none', 'stroke-width': 3, transform: 'rotate(-90 18 18)' });
  const tri = svgEl('polygon', { class: 'xo-ring-play', points: '14.5,12 14.5,24 25,18', fill: 'currentColor' });
  const ring = svgEl('svg', { class: 'xo-ring', viewBox: '0 0 36 36', 'aria-hidden': 'true', focusable: 'false' });
  ring.append(track, bar, tri);
  const cls = join('xo-play', k === 'wa' && 'xo-play-wa', k === 'daisy' && 'tw:btn tw:btn-circle tw:btn-ghost', attrs.class);
  const el = h('button', { ...attrs, type: 'button', class: cls, 'aria-label': label, title: label, onclick }, ring);
  let cur = 0;
  const draw = (p) => {
    cur = Math.min(1, Math.max(0, Number(p) || 0));
    bar.setAttribute('stroke-dasharray', `${(cur * 100).toFixed(1)} 100`);
  };
  draw(start);
  Object.defineProperty(el, 'progress', { get: () => cur, set: draw, configurable: true });
  return el;
}

// A filled stepped scale in place of a slider. steps: a list of { value, label } or a count (values 1..n).
// It is one role="slider" stop: Left and Down step back, Right and Up step on, Home and End jump.
// Returns the wrapper with .value (get and set, no event) and .slider (the focusable bar).
export function stepScale({ label, steps, value, onchange, ...attrs } = {}) {
  const k = kit();
  const list = typeof steps === 'number' ? Array.from({ length: steps }, (_, i) => ({ value: i + 1, label: String(i + 1) })) : steps;
  let at = list.findIndex((s) => s.value === value);
  const cells = list.map((s, i) => h('span', { class: 'xo-step', 'data-value': s.value, title: s.label, onclick: () => { pick(i); slider.focus(); } },
    h('span', { class: join('xo-step-bar', k === 'daisy' && 'tw:rounded-full') })));
  const slider = h('div', {
    ...attrs, role: 'slider', tabindex: '0', 'aria-label': label, 'aria-valuemin': '1', 'aria-valuemax': String(list.length),
    class: join('xo-scale', k === 'wa' && 'xo-scale-wa', attrs.class),
  }, cells);
  const caption = h('span', { class: 'xo-scale-val', 'aria-hidden': 'true' });
  function paint() {
    cells.forEach((c, i) => {
      c.classList.toggle('on', i <= at);
      const b = c.firstChild;
      if (k === 'daisy') { b.classList.toggle('tw:bg-primary', i <= at); b.classList.toggle('tw:bg-base-300', i > at); }
    });
    slider.setAttribute('aria-valuenow', String(at + 1));
    slider.setAttribute('aria-valuetext', at >= 0 ? list[at].label : '');
    caption.textContent = at >= 0 ? list[at].label : '';
  }
  function pick(i, fire = true) {
    const next = Math.min(list.length - 1, Math.max(0, i));
    const changed = next !== at;
    at = next;
    paint();
    if (changed && fire) onchange?.(list[at].value);
  }
  slider.addEventListener('keydown', (e) => {
    const to = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    pick(to);
  });
  paint();
  const el = labelled(label, h('div', { class: 'xo-scale-row' }, slider, caption));
  el.slider = slider;
  return withValue(el, { get: () => (at >= 0 ? list[at].value : null), set: (v) => { at = list.findIndex((s) => s.value === v); paint(); } });
}

// A numeric slider row: a range, a reset icon (kept in layout, hidden at the default), minus and plus buttons and a number box.
// value, min, max and step are stored units; factor turns them into what is shown (0.05 -> 5 with factor 100) and unit follows
// the number box. format(v) gives the spoken value text. onInput fires while dragging, onChange on release, a button or a typed
// number. A blank or non-numeric box reverts. Returns { node, set(v) } (set draws without firing).
export function rangeDial({ id, label, min, max, step = 1, value, def, unit = '', factor = 1, format, onInput, onChange, fk, ...attrs } = {}) {
  const k = kit();
  const fkb = fk ?? id ?? attrs['data-fk'] ?? null; // the key a redraw refocuses by (data-fk)
  const dec = (String(step).split('.')[1] || '').length;
  const snap = (v) => Number(Math.min(max, Math.max(min, min + Math.round((v - min) / step) * step)).toFixed(dec + 2));
  const shown = (v) => Number((v * factor).toFixed(3));
  const say = format || ((v) => `${shown(v)}${unit}`);
  let cur = snap(value);
  const range = h('input', { ...attrs, type: 'range', id, 'data-fk': fkb, class: join('xo-range-in', k === 'daisy' && 'tw:range tw:range-xs'), min: String(min), max: String(max), step: String(step), 'aria-label': label });
  const box = h('input', { type: 'number', inputmode: 'decimal', min: String(shown(min)), max: String(shown(max)), step: String(shown(step)), 'aria-label': t('appearance.slider.value', { name: label }), autocomplete: 'off', 'data-fk': fkb ? `${fkb}-n` : null });
  const reset = iconButton('arrow-counter-clockwise', t('appearance.slider.reset'), { class: 'xo-range-reset', 'data-fk': fkb ? `${fkb}-reset` : null });
  const less = iconButton('tabler/minus', t('appearance.slider.decrease', { name: label }), { class: 'xo-range-step', 'data-fk': fkb ? `${fkb}-minus` : null });
  const more = iconButton('tabler/plus', t('appearance.slider.increase', { name: label }), { class: 'xo-range-step', 'data-fk': fkb ? `${fkb}-plus` : null });
  const numWrap = h('span', { class: 'xo-range-num' }, box, unit ? h('span', { class: 'xo-range-unit', 'aria-hidden': 'true' }, unit) : null);
  function paint() {
    range.value = String(cur);
    range.setAttribute('aria-valuetext', say(cur));
    if (document.activeElement !== box) box.value = String(shown(cur));
    reset.toggleAttribute('data-default', Math.abs(cur - def) < 1e-9);
    reset.tabIndex = Math.abs(cur - def) < 1e-9 ? -1 : 0;
    less.disabled = cur <= min;
    more.disabled = cur >= max;
  }
  function commit(v) {
    cur = snap(v);
    paint();
    onInput?.(cur);
    onChange?.(cur);
  }
  range.addEventListener('input', () => { cur = snap(Number(range.value)); paint(); onInput?.(cur); });
  range.addEventListener('change', () => { onChange?.(cur); });
  reset.addEventListener('click', () => commit(def));
  less.addEventListener('click', () => commit(cur - step));
  more.addEventListener('click', () => commit(cur + step));
  box.addEventListener('change', () => {
    const n = box.value.trim() === '' ? NaN : Number(box.value);
    if (Number.isFinite(n)) commit(n / factor); else box.value = String(shown(cur));
  });
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter') box.blur(); });
  paint();
  const node = labelled(label, h('div', { class: 'xo-range' }, range, reset, less, more, numWrap));
  return { node, range, set: (v) => { cur = snap(v); paint(); } };
}

// Opens a list of actions at a point (x, y) or beside a rect ({ left, right, top, bottom }, as a button's), kept on
// screen. items: [{ label, icon, run, id, disabled }]. Keys, outside press, resize and scroll close it as menu() does.
// returnFocus: the element to focus when it closes by Escape or a choice. ignore: an element whose press does not
// count as outside (the button that toggles it). Returns { close, el }.
export function openMenuAt({ x = 0, y = 0, rect = null, items = [], returnFocus = null, ignore = null, label = t('common.more_actions'), host = null, onClose = null } = {}) {
  const k = kit();
  let list = null;
  const rows = () => (list ? [...list.querySelectorAll('[role=menuitem]')] : []);
  function close(refocus = false) {
    if (!list) return;
    document.removeEventListener('pointerdown', outside, true);
    window.removeEventListener('resize', shut);
    window.removeEventListener('scroll', shut, true);
    list.remove();
    list = null;
    if (refocus) returnFocus?.focus?.({ preventScroll: true });
    onClose?.();
  }
  const shut = () => close(false);
  function outside(e) { if (list && !list.contains(e.target) && !(ignore && ignore.contains(e.target))) close(false); }
  function place() {
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const w = list.offsetWidth;
    const hgt = list.offsetHeight;
    if (rect) {
      const flip = rect.bottom + 6 + hgt > vh - 8 && rect.top - 6 - hgt > 8;
      list.style.left = `${Math.min(Math.max(rect.right - w, 8), Math.max(vw - w - 8, 8))}px`;
      list.style.top = `${flip ? rect.top - 6 - hgt : rect.bottom + 6}px`;
      return;
    }
    list.style.left = `${Math.min(Math.max(x, 8), Math.max(vw - w - 8, 8))}px`;
    list.style.top = `${Math.min(Math.max(y, 8), Math.max(vh - hgt - 8, 8))}px`;
  }
  list = h('ul', {
    class: join('xo-menu', k === 'daisy' && 'tw:menu tw:bg-base-100 tw:rounded-box tw:shadow-lg tw:border tw:border-base-300', k === 'wa' && 'xo-menu-wa'),
    role: 'menu', 'aria-label': label,
  }, items.map((it) => h('li', { role: 'none' },
    h('button', { type: 'button', role: 'menuitem', tabindex: '-1', 'data-menu-id': it.id || null, disabled: it.disabled || null, onclick: () => { close(true); it.run?.(); } },
      it.icon ? icon(it.icon) : null, h('span', {}, it.label)))));
  list.addEventListener('keydown', (e) => {
    const all = rows().filter((r) => !r.disabled);
    const at = all.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    if (e.key === 'Tab') { close(false); return; }
    const to = { ArrowDown: (at + 1) % all.length, ArrowUp: (at - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    all[to]?.focus();
  });
  (host || document.body).append(list);
  place();
  rows().find((r) => !r.disabled)?.focus({ preventScroll: true }); // a scroll would close the menu
  document.addEventListener('pointerdown', outside, true);
  window.addEventListener('resize', shut);
  window.addEventListener('scroll', shut, true);
  return { close, el: list };
}

// A three-dot button that opens a small list of secondary actions. items: [{ label, icon, run }].
// Up and Down (and Home, End) move through the items, Enter or Space runs one, Escape closes and
// returns focus to the button, a press outside closes. Returns the button, with .close().
export function menu({ label = t('common.more_actions'), items = [], icon: ic = 'dots-three', ...attrs } = {}) {
  const k = kit();
  const btn = iconButton(ic, label, {
    ...attrs, class: join(k === 'daisy' && 'tw:btn tw:btn-ghost tw:btn-circle', attrs.class), 'aria-haspopup': 'menu', 'aria-expanded': 'false',
  });
  let opened = null;
  const close = (refocus = false) => opened?.close(refocus);
  function open() {
    if (opened) return;
    btn.setAttribute('aria-expanded', 'true');
    opened = openMenuAt({
      rect: btn.getBoundingClientRect(), items, returnFocus: btn, ignore: btn, label, host: btn.closest('dialog[open]'),
      onClose: () => { opened = null; btn.setAttribute('aria-expanded', 'false'); },
    });
  }
  btn.addEventListener('click', () => (opened ? close(true) : open()));
  btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); open(); } });
  btn.close = close;
  return btn;
}

// A minor action drawn as text: an <a> when there is an href, else a <button>.
export function plainLink(label, { href, onclick, ...attrs } = {}) {
  const k = kit();
  const cls = join('xo-link', k === 'daisy' && 'tw:link tw:link-hover', k === 'wa' && 'xo-link-wa', attrs.class);
  if (href) return h('a', { ...attrs, href, class: cls, onclick }, label);
  return h('button', { ...attrs, type: 'button', class: cls, onclick }, label);
}

// A number with minus and plus buttons and an editable value. format(v) is the text shown ('13 px'); the field takes a typed
// number too. inherited draws the value grey (it follows a default). Up and Down keys step. Returns the wrapper with .value
// (get and set, no event), .input and .set(value, inherited).
export function numStep({ value, min, max, step = 1, format = String, inherited = false, label, onChange, ...attrs } = {}) {
  const k = kit();
  const dec = (String(step).split('.')[1] || '').length;
  const snap = (v) => Number((Math.round(Math.min(max, Math.max(min, v)) / step) * step).toFixed(dec + 2));
  let cur = value;
  const box = h('input', { type: 'text', inputmode: 'decimal', class: 'xo-num-in', 'aria-label': label, autocomplete: 'off' });
  const mk = (sign, name, delta) => {
    const text = icon(sign);
    if (k === 'wa') return h('wa-button', { type: 'button', size: 'small', appearance: 'outlined', variant: 'neutral', class: 'xo-num-btn', 'aria-label': name, onclick: () => bump(delta) }, text);
    return h('button', { type: 'button', class: join('xo-num-btn', k === 'daisy' && 'tw:btn tw:btn-outline tw:btn-square'), 'aria-label': name, onclick: () => bump(delta) }, text);
  };
  const less = mk('tabler/minus', t('common.decrease', { label }), -1);
  const more = mk('tabler/plus', t('common.increase', { label }), 1);
  const el = h('span', { ...attrs, class: join('xo-num', k === 'wa' && 'xo-num-wa', attrs.class), role: 'group', 'aria-label': label }, less, box, more);
  function paint(inh) {
    box.value = format(cur);
    el.classList.toggle('inherited', !!inh);
    less.toggleAttribute('disabled', cur <= min);
    more.toggleAttribute('disabled', cur >= max);
  }
  function commit(v, fire = true) {
    const next = snap(v);
    const changed = next !== cur;
    cur = next;
    paint(false);
    if (fire && changed) onChange?.(cur);
  }
  function bump(d) { commit(cur + d * step); }
  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); } else if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); } else if (e.key === 'Enter') { box.blur(); }
  });
  box.addEventListener('focus', () => { box.value = String(cur); box.select(); });
  box.addEventListener('blur', () => {
    const n = parseFloat(box.value.replace(/[^0-9.+-]/g, ''));
    if (Number.isFinite(n)) commit(n); else paint(false);
  });
  paint(inherited);
  el.input = box;
  el.set = (v, inh = false) => { cur = v; paint(inh); };
  return withValue(el, { get: () => cur, set: (v) => { cur = v; paint(el.classList.contains('inherited')); } });
}

// A button that opens or closes every section in a scope. scope: an Element (its details and wa-details),
// or { all(): boolean, set(open), onChange(cb) } for a tree. Hidden while fewer than two sections exist.
export function foldAllButton(scope, opts = {}) {
  const isEl = scope instanceof Element;
  const items = () => (isEl ? [...scope.querySelectorAll('details.xo-disc, wa-details.xo-disc, details')] : []);
  const allOpen = () => (isEl ? items().every((el) => el.open) : scope.all());
  const btn = iconButton('tabler/fold-down', t('common.expand_all'), { class: join('xo-fold', opts.class), type: 'button', tip: t('tips.fold') });
  const sync = () => {
    const many = isEl ? items().length >= 2 : true;
    btn.hidden = !many;
    const open = many && allOpen();
    setLabel(btn, open ? t('common.collapse_all') : t('common.expand_all'));
    setIcon(btn, open ? 'tabler/fold-up' : 'tabler/fold-down');
  };
  btn.addEventListener('click', () => {
    const open = !allOpen();
    if (isEl) items().forEach((el) => { el.open = open; });
    else scope.set(open);
    sync();
  });
  if (isEl) for (const ev of ['toggle', 'wa-show', 'wa-hide']) scope.addEventListener(ev, () => queueMicrotask(sync), true);
  else scope.onChange?.(sync);
  sync();
  queueMicrotask(sync);
  return btn;
}
