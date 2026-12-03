// Small helpers: DOM building, dates, toasts, dialogs.
import { button, checkbox, field, focusControl, input, notice, select } from './ui.js';
import { t } from './text.js';
import { openPopover } from './popover.js';
import { icon, paintIcon, parseIcon } from './icons.js';
import { openIconPicker } from './iconpicker.js';
import { mdEditor, mdField } from './mdeditor.js';
import { openTab, paneOn } from './pane.js';
import { detailFits, openDetail } from './detail.js';
import { notify } from './notices.js';
import * as lkp from './lkp.js';
import { openLkpEditor } from './lkpeditor.js';

import { h, put } from './core.js';
export * from './core.js';

// ---- toast ----
// toast(text, kind) is the one call site API. It shows a toast and keeps a line in the message history
// (static/js/notices.js). kind is 'bad' for an error, anything else for a confirmation.
export function toast(text, kind = '', opts = {}) {
  const view = document.body.dataset.view;
  const cat = opts.cat || (['tasks', 'checkin', 'canvas'].includes(view) ? view : ['settings', 'appearance'].includes(view) ? 'saved' : 'general');
  notify(text, { kind: kind === 'bad' ? 'bad' : 'done', cat, ...opts });
}

// ---- dialogs ----
// With pane: true on a wide window the body opens as a tab in the right pane (key names the tab) and the
// handle returned has close() and addEventListener('close', fn) like a dialog.
export function openDialog(title, body, { wide = false, form = false, pane = false, key } = {}) {
  if (pane && paneOn()) return openTab({ key, title, kind: 'form', fill: (el) => put(el, body) });
  const dlg = h('dialog', { class: ['sheet', wide && 'wide', form && 'form-sheet'].filter(Boolean).join(' ') });
  const close = () => dlg.close();
  // A form sheet has Cancel on the left, the title in the middle and a spacer on the right; the others keep Close on the right.
  const head = form
    ? h('div', { class: 'sheet-head' },
      h('button', { type: 'button', class: 'sheet-cancel', onclick: close }, icon('tabler/x'), t('common.cancel')),
      h('h2', {}, title), h('span', { class: 'sheet-gap', 'aria-hidden': 'true' }))
    : h('div', { class: 'sheet-head' }, h('h2', {}, title), button(t('common.close'), { onclick: close }));
  dlg.append(head, form ? h('div', { class: 'sheet-body' }, body) : body);
  dlg.addEventListener('close', () => dlg.remove());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}
// A modal dialog or an open form popover counts; a non-form popover (Widgets) does not.
export const dialogOpen = () => !!document.querySelector('dialog[open]:modal, dialog.xo-pop[open][data-form], dialog.xo-detail[open]');

// The button that was last pressed, so a form opened from it can sit beside it.
let lastPress = null;
document.addEventListener('pointerdown', (e) => { lastPress = e.target.closest?.('button, a, summary, [role="button"]') || null; }, true);
const formAnchor = () => {
  const a = document.activeElement;
  if (a && a !== document.body && a.isConnected && a.closest('button, a, summary, [role="button"]')) return a;
  return lastPress?.isConnected ? lastPress : null;
};

/**
 * A form in a popover beside `anchor` (the button that opened it when none is given; centred when there is none).
 * A dialog sheet is used only on a phone, or when a modal dialog is already open.
 * fields: [{ name, label, type: text|textarea|date|time|number|select|checkbox|icon|custom, options, hint, required, placeholder, half, more }]
 * A custom field has build(value) returning { node, read }; read() gives its value on save, and filled(value) may say
 * whether the value counts as set. A field with more: true sits under "More options", which opens when one is set.
 * With tabs: [[key, label, icon], ...] each field carries tab: key (default: the first tab) and the form shows one panel
 * at a time; `more` is ignored. Without tabs the form is one list.
 */
export function openForm({ title, fields, values = {}, saveLabel = t('common.save'), onSave, onDelete, note, anchor, tabs }) {
  const modalOpen = !!document.querySelector('dialog:modal');
  // A phone keeps the full-screen form sheet; a wide window opens the form in the page; otherwise a desktop form is a popover.
  const usePage = !modalOpen && detailFits();
  const usePop = !usePage && !modalOpen && !window.matchMedia('(max-width: 39.99rem)').matches;
  if (anchor === undefined) anchor = usePop ? formAnchor() : null;
  const inputs = {};
  const rowOf = (f) => {
    const id = `f-${f.name}`;
    const v = values[f.name];
    let control;
    if (f.type === 'icon') {
      let value = v || '';
      const ico = icon(value || 'squares-four');
      const nameEl = h('span', {});
      const btn = h('button', { type: 'button', class: 'xo-iconfield-btn', 'aria-haspopup': 'dialog' }, ico, nameEl);
      const clear = button(t('canvas.icon_clear'), { variant: 'ghost', type: 'button' });
      const sync = () => {
        const shown = value ? parseIcon(value).name.replace(/-/g, ' ') : t('canvas.icon_none');
        nameEl.textContent = shown;
        btn.setAttribute('aria-label', t('canvas.icon_button', { label: f.label, name: shown }));
        ico.hidden = !value;
        if (value) paintIcon(ico, value);
        clear.hidden = !value;
      };
      btn.addEventListener('click', () => openIconPicker(btn, {
        value, def: 'squares-four', title: inputs.title?.value?.trim() || f.label,
        onpick: (picked) => { value = picked || ''; sync(); },
      }));
      sync();
      clear.addEventListener('click', () => { value = ''; sync(); });
      inputs[f.name] = { read: () => value };
      return h('fieldset', { class: 'field' }, h('legend', {}, f.label), h('div', { class: 'xo-iconfield' }, btn, clear));
    }
    if (f.type === 'custom') {
      const built = f.build(v);
      inputs[f.name] = built;
      return h('fieldset', { class: ['field', f.half && 'half'].filter(Boolean).join(' ') }, h('legend', {}, f.label), built.node, f.hint && h('small', {}, f.hint));
    }
    if (f.type === 'textarea') {
      // A long text box is the Markdown editor: it has its own Dictate button, and its node reads like a textarea.
      const ed = mdEditor({ id, rows: f.rows || 3, value: v ?? '', label: f.label });
      inputs[f.name] = ed.node;
      return mdField(f.label, ed, f.hint, { half: f.half });
    }
    if (f.type === 'select' && f.lkp) {
      // A list the owner edits: its options come from the lookup, with a last choice that opens its editor.
      const build = () => [...lkp.options(f.lkp, control?.value || v), ['__edit', t('settings.lookups.edit_list')]];
      control = select(build(), { id, value: v ?? lkp.options(f.lkp)[0]?.[0] });
      let last = control.value;
      const fill = (to) => {
        control.replaceChildren(...build().map(([value, label]) => h(control.localName === 'wa-select' ? 'wa-option' : 'option', { value }, label)));
        control.value = to;
        last = to;
      };
      control.addEventListener('change', () => {
        if (control.value !== '__edit') { last = control.value; return; }
        const back = last;
        control.value = back;
        openLkpEditor(f.lkp, control, () => fill(back));
      });
    } else if (f.type === 'select') control = select(f.options, { id, value: v ?? f.options[0][0] });
    else if (f.type === 'checkbox') control = checkbox({ id, checked: !!v });
    else
      control = input({
        id, type: f.type || 'text', value: v ?? '', placeholder: f.placeholder, required: f.required,
        min: f.type === 'number' ? 0 : null, step: f.step, inputmode: f.type === 'number' ? 'decimal' : null,
        autocomplete: 'off',
      });
    inputs[f.name] = control;
    const row = field(f.label, control, f.hint, { half: f.half });
    return row;
  };
  const isSet = (f) => {
    const v = values[f.name];
    if (f.filled) return !!f.filled(v);
    return Array.isArray(v) ? v.length > 0 : !!v;
  };
  let body;
  let showTab = () => {};
  if (tabs?.length) {
    const tabOf = (f) => (tabs.some((x) => x[0] === f.tab) ? f.tab : tabs[0][0]);
    const btns = new Map();
    const panels = new Map();
    const pick = (key, focus = false) => {
      for (const [k, b] of btns) {
        const on = k === key;
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
        panels.get(k).hidden = !on;
        if (on && focus) b.focus();
      }
    };
    showTab = pick;
    const list = h('div', { class: 'form-tabs', role: 'tablist' });
    const stage = h('div', { class: 'form-panels' });
    tabs.forEach(([key, label, ico]) => {
      const mine = fields.filter((f) => tabOf(f) === key);
      const filled = mine.some(isSet);
      const btn = h('button', { type: 'button', class: 'form-tab', role: 'tab', id: `ftab-${key}`, 'aria-controls': `fpanel-${key}`, 'data-tab': key },
        icon(ico), h('span', { class: 'form-tab-word' }, label),
        filled && h('span', { class: 'tab-dot', 'aria-hidden': 'true' }), filled && h('span', { class: 'form-tab-vh' }, t('forms.tab_filled')));
      btn.addEventListener('click', () => pick(key));
      btns.set(key, btn);
      list.append(btn);
      const panel = h('div', { class: 'fields form-panel', role: 'tabpanel', id: `fpanel-${key}`, 'aria-labelledby': `ftab-${key}` }, mine.map(rowOf));
      panels.set(key, panel);
      stage.append(panel);
    });
    list.addEventListener('keydown', (e) => {
      const keys = tabs.map((x) => x[0]);
      const at = keys.indexOf(document.activeElement?.dataset?.tab);
      if (at < 0) return;
      const to = { ArrowRight: (at + 1) % keys.length, ArrowLeft: (at - 1 + keys.length) % keys.length, Home: 0, End: keys.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      pick(keys[to], true);
    });
    pick(tabs[0][0]);
    body = [list, stage];
  } else {
    const moreFields = fields.filter((f) => f.more);
    const moreBlock = moreFields.length > 0 && h('details', { class: 'tw:mt-3', open: moreFields.some(isSet) },
      h('summary', {}, t('forms.more')), h('div', { class: 'fields' }, moreFields.map(rowOf)));
    body = [h('div', { class: 'fields' }, fields.filter((f) => !f.more).map(rowOf)), moreBlock];
  }
  const error = h('p', { class: 'form-error', role: 'alert' });
  const del = onDelete && button(t('common.delete'), { variant: 'danger' });
  const save = button(saveLabel, { variant: 'primary', type: 'submit', class: 'tw:ml-auto' });
  const cancel = (usePop || usePage) && button(t('common.cancel'), { variant: 'ghost', onclick: () => dlg.close() });
  const form = h('form', { class: 'form', noValidate: tabs?.length ? true : null }, note && h('p', { class: 'note' }, note), ...body, error,
    h('div', { class: 'form-actions' }, del, cancel, save));
  const dlg = usePage ? openDetail({ title, body: form }) : usePop ? openPopover({ title, body: form, anchor, form: true }) : openDialog(title, form, { form: true });
  if (del) {
    let armed = false;
    del.addEventListener('click', async () => {
      if (!armed) { armed = true; del.textContent = t('common.delete_confirm'); return; }
      await onDelete();
      dlg.close();
    });
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (tabs?.length) {
      // Native checks cannot focus a field on a hidden tab, so the form checks required fields itself.
      const empty = fields.find((f) => f.required && !String(inputs[f.name]?.value ?? '').trim());
      if (empty) {
        const key = tabs.some((x) => x[0] === empty.tab) ? empty.tab : tabs[0][0];
        showTab(key);
        error.textContent = t('forms.required', { name: empty.label });
        focusControl(inputs[empty.name], { preventScroll: false });
        return;
      }
    }
    const out = {};
    for (const f of fields) {
      const el = inputs[f.name];
      if (f.type === 'custom' || f.type === 'icon') out[f.name] = el.read();
      else if (f.type === 'checkbox') out[f.name] = el.checked;
      else if (f.type === 'number') out[f.name] = el.value === '' ? 0 : Number(el.value);
      else out[f.name] = el.value.trim();
    }
    save.disabled = true;
    try {
      const problem = await onSave(out);
      if (typeof problem === 'string') { error.textContent = problem; return; }
      dlg.close();
    } catch (err) {
      error.textContent = err.message || t('common.not_saved');
    } finally {
      save.disabled = false;
    }
  });
  const firstField = fields.find((f) => !f.more && !['checkbox', 'select', 'custom', 'icon'].includes(f.type));
  if (firstField && !values[fields[0].name]) focusControl(inputs[firstField.name], { preventScroll: false });
  return dlg;
}

// Turns phone numbers inside free text into tap-to-call links.
export function withPhoneLinks(text) {
  const out = [];
  const re = /(\+?\d[\d ]{6,}\d)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(h('a', { href: `tel:${m[1].replace(/\s+/g, '')}` }, m[1]));
    last = m.index + m[1].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

// ---- a tiny key-value store in IndexedDB: two flags the service worker reads (`details`, `clock24`) ----
function kvDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('xo', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function kvTx(mode, fn) {
  const d = await kvDb();
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction('kv', mode).objectStore('kv'));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
export const kvGet = (k) => kvTx('readonly', (s) => s.get(k));
export const kvSet = (k, v) => kvTx('readwrite', (s) => s.put(v, k));
export const kvClear = () => kvTx('readwrite', (s) => s.clear());
