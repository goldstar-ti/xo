// The editor for one lookup list (static/js/lkp.js): icon, name, group, In use, order and Delete.
// Every change saves the whole list as the owner's version after a short pause.
import * as lkp from './lkp.js';
import { groupNames } from './lookups.js';
import { button, checkbox, colourField, input, select } from './ui.js';
import { iconButton, paintIcon } from './icons.js';
import { openIconPicker } from './iconpicker.js';
import { openPopover } from './popover.js';
import { t } from './text.js';
import { h, toast, uid } from './util.js';

/** Returns a node that edits the list `name`. */
export function lkpEditor(name) {
  const e = lkp.entry(name);
  let rows = structuredClone(lkp.rows(name, { all: true }));
  const status = h('p', { class: 'note', role: 'status' });
  const head = h('thead');
  const body = h('tbody');
  const table = h('table', { class: 'lookup-table', 'data-lkp': name }, head, body);
  let timer = null;
  const showStatus = () => { status.textContent = lkp.isOwn(name) ? t('settings.lookups.own') : t('settings.lookups.original'); };
  const save = async () => {
    timer = null;
    const clean = rows.filter((r) => r.name.trim()).map((r) => ({ ...r, name: r.name.trim(), id: e.value === 'name' ? r.name.trim() : r.id }));
    try {
      await lkp.saveRows(name, clean);
      showStatus();
    } catch (err) { toast(err.message, 'bad'); }
  };
  const persist = () => { clearTimeout(timer); timer = setTimeout(save, 400); };
  const move = (i, by) => {
    const j = i + by;
    if (j < 0 || j >= rows.length) return;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    draw();
    persist();
  };
  const iconCell = (row) => {
    const shown = row.icon || e.defaultIcons?.[row.id] || 'tabler/list';
    const btn = iconButton(shown, t('settings.lookups.col_icon'), { class: 'lk-icon' });
    btn.addEventListener('click', () => openIconPicker(btn, {
      value: row.icon || '', def: e.defaultIcons?.[row.id] || 'tabler/list', title: row.name || t('settings.lookups.col_icon'),
      onpick: (picked) => {
        row.icon = picked || '';
        const ico = btn.querySelector('.ico');
        if (ico) paintIcon(ico, row.icon || e.defaultIcons?.[row.id] || 'tabler/list');
        persist();
      },
    }));
    return btn;
  };
  const colourCell = (row) => {
    const name = row.name || t('settings.lookups.col_name');
    const clear = iconButton('arrow-counter-clockwise', t('settings.lookups.colour_clear', { name }), { class: 'dial-btn lk-colour-clear', onclick: () => { delete row.colour; draw(); persist(); } });
    clear.hidden = !row.colour;
    const pick = colourField({ value: row.colour || '#808080', label: t('settings.lookups.colour_of', { name }), onchange: (v) => { row.colour = v.slice(0, 7); clear.hidden = false; persist(); } });
    return h('span', { class: 'colour-cell' }, pick, clear);
  };
  function draw() {
    const groups = Object.entries(groupNames());
    head.replaceChildren(h('tr', {},
      e.icons && h('th', {}, t('settings.lookups.col_icon')),
      h('th', {}, t('settings.lookups.col_name')),
      e.colours && h('th', {}, t('settings.lookups.col_colour')),
      e.grouped && h('th', {}, t('settings.lookups.group')),
      h('th', {}, t('settings.lookups.col_active')),
      h('th', {})));
    body.replaceChildren(...rows.map((row, i) => {
      const used = !!row.id && !!e.used?.(row.id);
      const del = iconButton('tabler/cancel', t('settings.lookups.remove'), {
        class: 'lk-remove', disabled: used || null, ...(used ? { 'data-tip': t('settings.lookups.delete_used'), title: t('settings.lookups.delete_used') } : {}),
        onclick: () => { rows.splice(i, 1); draw(); persist(); },
      });
      return h('tr', {},
        e.icons && h('td', { class: 'ic' }, iconCell(row)),
        h('td', { class: 'text' }, input({ value: row.name, 'aria-label': t('settings.lookups.col_name'), onchange: (ev) => { row.name = ev.target.value; persist(); } })),
        e.colours && h('td', { class: 'lk-colour' }, colourCell(row)),
        e.grouped && h('td', {}, select(groups, { value: row.group || '', 'aria-label': t('settings.lookups.group'), onchange: (ev) => { row.group = ev.target.value; persist(); } })),
        h('td', { class: 'on' }, checkbox({ checked: row.active !== false, 'aria-label': t('settings.lookups.col_active'), onchange: (ev) => { row.active = ev.target.checked; persist(); } })),
        h('td', { class: 'tools' },
          iconButton('tabler/chevron-up', t('settings.lookups.move_up'), { class: 'lk-up', disabled: i === 0, onclick: () => move(i, -1) }),
          iconButton('tabler/chevron-down', t('settings.lookups.move_down'), { class: 'lk-down', disabled: i === rows.length - 1, onclick: () => move(i, 1) }),
          del));
    }));
  }
  const add = button(t('settings.lookups.add'), { onclick: () => {
    const groupKeys = Object.keys(groupNames());
    const row = { id: e.value === 'name' ? '' : uid(), name: '', active: true };
    if (e.grouped) row.group = rows.at(-1)?.group || groupKeys[0] || '';
    rows.push(row);
    draw();
    const last = body.lastElementChild?.querySelector('input, wa-input');
    last?.setAttribute('placeholder', t('settings.lookups.new_choice'));
    // A Web Awesome input renders its inner box a moment later; focus once it has.
    if (last?.updateComplete) last.updateComplete.then(() => last.focus());
    else last?.focus();
  } });
  const reset = button(t('settings.lookups.reset'), { variant: 'danger' });
  let armed = false;
  reset.addEventListener('click', async () => {
    if (!armed) { armed = true; reset.textContent = t('settings.lookups.reset_confirm'); return; }
    armed = false;
    reset.textContent = t('settings.lookups.reset');
    clearTimeout(timer);
    await lkp.reset(name);
    rows = structuredClone(lkp.rows(name, { all: true }));
    draw();
    showStatus();
    toast(t('settings.lookups.reset_done'));
  });
  showStatus();
  draw();
  const node = h('div', { class: 'lkp-editor' }, status, table, h('div', { class: 'row' }, add, reset));
  // Saves a change still waiting for its pause (the popover calls this as it closes).
  node.flush = () => (timer ? (clearTimeout(timer), save()) : Promise.resolve());
  return node;
}

/** The editor in a popover beside `anchor`. `onClose` runs when it closes (a form rebuilds its options). */
export function openLkpEditor(name, anchor, onClose) {
  const body = lkpEditor(name);
  return openPopover({ title: t(`settings.lookups.lists.${name}`), body, anchor, onClose: async () => { await body.flush(); onClose?.(); } });
}
