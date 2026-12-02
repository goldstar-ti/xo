import * as store from '../store.js';
import { fmtTime, h, kvSet, openDialog, toast, today, put, uid } from '../util.js';
import { buildExportHtml } from '../exporthtml.js';
import { button, callout, field, keyCaps, focusControl, input, menu, segmented, select, tag, textarea, toggle } from '../ui.js';
import { screenName } from '../names.js';
import { t, text } from '../text.js';
import { icon, iconButton } from '../icons.js';
import { tree } from '../tree.js';
import * as lookups from '../lookups.js';
import { allTasks } from '../taskdata.js';
import { pace } from '../tasks.js';
import { actionLabel, actions, clashFor, comboOf, keyFor, keyLabel, resetKeys, saveKey, scopes } from '../keymap.js';
import { openCleanup } from '../cleanup.js';
import { FIELD_KINDS, TYPES, allDefs, defs, saveDefs } from '../customfields.js';

export const live = false;

function urlB64ToBytes(text) {
  const padded = (text + '='.repeat((4 - (text.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

async function pushState() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub ? 'on' : 'off';
}

export async function enablePush() {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(t('settings.push.not_allowed'));
  const { key } = await store.api('GET', '/api/push/key');
  if (!key) throw new Error(t('settings.push.no_keys'));
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToBytes(key) });
  await store.api('POST', '/api/push/subscribe', sub.toJSON());
}

async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (sub) {
    await store.api('POST', '/api/push/unsubscribe', { endpoint: sub.endpoint });
    await sub.unsubscribe();
  }
}

function saveFile(content, type, name) {
  const link = h('a', { href: URL.createObjectURL(new Blob([content], { type })), download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

// Downloads the data as JSON and, unless only the backup is wanted, a readable page.
async function exportAll({ page = true } = {}) {
  const data = await store.api('GET', '/api/export');
  saveFile(JSON.stringify(data, null, 2), 'application/json', `xo-export-${today()}.json`);
  if (page) saveFile(buildExportHtml(data), 'text/html', `xo-export-${today()}.html`);
}

// Import: pick a file, check it, then ask Merge or Replace in a dialog.
function pickImport() {
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    file.remove();
    if (!f) return;
    let data = null;
    try { data = JSON.parse(await f.text()); } catch { /* not JSON */ }
    if (!data || data.app !== 'xo' || !Array.isArray(data.items)) { toast(t('settings.data.import_bad'), 'bad'); return; }
    try {
      const now = (await store.api('GET', '/api/export')).items.filter((i) => !i.deleted).length;
      importDialog(data, now);
    } catch (err) { toast(err.message, 'bad'); }
  });
  document.body.append(file);
  file.click();
}

function importDialog(data, now) {
  const typed = input({ id: 'import-type', 'aria-label': t('settings.data.import_type'), placeholder: t('settings.data.import_type'), autocomplete: 'off' });
  const merge = button(t('settings.data.import_merge'), { variant: 'primary', id: 'import-merge' });
  const replace = button(t('settings.data.import_replace'), { variant: 'danger', id: 'import-replace' });
  replace.disabled = true;
  const sync = () => { replace.disabled = typed.value !== 'REPLACE'; };
  typed.addEventListener('input', sync);
  typed.addEventListener('change', sync);
  let dlg;
  const go = async (mode) => {
    merge.disabled = true;
    replace.disabled = true;
    try {
      toast(t('settings.data.import_backup'));
      await exportAll({ page: false });
      const r = await store.api('POST', '/api/import', { mode, items: data.items });
      await store.load();
      await store.resyncReminders([...new Set(data.items.map((i) => i.kind))]);
      dlg.close();
      toast(t('settings.data.import_done', { added: r.added, replaced: r.replaced, removed: r.removed }));
    } catch (err) {
      merge.disabled = false;
      sync();
      toast(t('settings.data.import_failed', { error: err.message }), 'bad');
    }
  };
  merge.onclick = () => go('merge');
  replace.onclick = () => go('replace');
  const body = h('div', { class: 'sheet-body' },
    h('p', {}, t('settings.data.import_counts', { file: data.items.length, now })),
    h('div', { class: 'opt' }, merge, h('p', { class: 'hint' }, t('settings.data.import_merge_hint'))),
    h('div', { class: 'opt' }, field(t('settings.data.import_type'), typed, t('settings.data.import_replace_hint')), replace));
  dlg = openDialog(t('settings.data.import_heading'), body);
}

// One on or off setting: a switch with its own label, and a hint under it.
function switchRow(label, name, checked, onchange, hint) {
  return h('div', { class: 'opt' }, toggle(label, { id: `s-${name}`, checked, onchange }), hint && h('p', { class: 'hint' }, hint));
}

// The lookup table: pick a list, then edit its rows in place. Every change saves the whole list
// as the owner's own version; "Go back to the original list" removes it.
function lookupEditor(s, saveSettings) {
  let key = lookups.LOOKUPS[0].key;
  let rows = [];
  const status = h('p', { class: 'note' });
  const body = h('tbody');
  const head = h('thead');
  const table = h('table', { class: 'lookup-table' }, head, body);
  const persist = async () => {
    const clean = rows.map((r) => ({ text: r.text.trim(), group: r.group })).filter((r) => r.text);
    await saveSettings({ lookups: { ...(s.lookups || {}), [key]: clean } });
    status.textContent = t('settings.lookups.own');
  };
  const move = (i, by) => {
    const j = i + by;
    if (j < 0 || j >= rows.length) return;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    draw();
    persist();
  };
  const draw = () => {
    const isGrouped = lookups.grouped(key);
    const groups = Object.entries(lookups.groupNames());
    head.replaceChildren(h('tr', {}, h('th', {}, t('settings.lookups.choice')), isGrouped && h('th', {}, t('settings.lookups.group')), h('th', {})));
    body.replaceChildren(...rows.map((row, i) => h('tr', {},
      h('td', { class: 'text' }, input({ value: row.text, 'aria-label': t('settings.lookups.choice'), onchange: (e) => { row.text = e.target.value; persist(); } })),
      isGrouped && h('td', {}, select(groups, { value: row.group, 'aria-label': t('settings.lookups.group'), onchange: (e) => { row.group = e.target.value; persist(); } })),
      h('td', { class: 'tools' },
        iconButton('tabler/chevron-up', t('settings.lookups.move_up'), { class: 'lk-up', disabled: i === 0, onclick: () => move(i, -1) }),
        iconButton('tabler/chevron-down', t('settings.lookups.move_down'), { class: 'lk-down', disabled: i === rows.length - 1, onclick: () => move(i, 1) }),
        iconButton('tabler/cancel', t('settings.lookups.remove'), { class: 'lk-remove', onclick: () => { rows.splice(i, 1); draw(); persist(); } })))));
  };
  const load = () => {
    rows = structuredClone(lookups.rows(key));
    status.textContent = lookups.isOwn(key) ? t('settings.lookups.own') : t('settings.lookups.original');
    draw();
  };
  const picker = select(lookups.LOOKUPS.map((l) => [l.key, t(`settings.lookups.lists.${l.key}`)]), { id: 's-lookup', value: key, onchange: (e) => { key = e.target.value; load(); } });
  const add = button(t('settings.lookups.add'), { onclick: () => {
    const groups = Object.keys(lookups.groupNames());
    rows.push({ text: '', group: lookups.grouped(key) ? (rows.at(-1)?.group || groups[0] || '') : '' });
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
    const next = { ...(s.lookups || {}) };
    delete next[key];
    await saveSettings({ lookups: next });
    load();
    toast(t('settings.lookups.reset_done'));
  });
  load();
  return h('section', {}, h('h2', {}, t('settings.lookups.heading')),
    h('p', { class: 'hint' }, t('settings.lookups.hint')),
    field(t('settings.lookups.list'), picker, null, { half: true }),
    status, table,
    h('div', { class: 'row' }, add, reset),
    switchRow(t('settings.lookups.headings'), 'groupHeadings', !!s.groupHeadings, (on) => saveSettings({ groupHeadings: on }), t('settings.lookups.headings_hint')));
}

// The keyboard shortcuts table: pick where, then change, clear or reset each key. Every change saves to settings.keys.
function keysEditor(s) {
  let scope = 'global';
  let recording = null;
  const note = h('p', { class: 'note late', role: 'status' });
  const body = h('tbody');
  const own = (id) => Object.prototype.hasOwnProperty.call(store.settings().keys || {}, id);
  const done = async (fn, focusId) => {
    try {
      await fn();
      s.keys = store.settings().keys || {};
      note.textContent = '';
      toast(t('forms.saved'));
    } catch (err) { toast(err.message, 'bad'); }
    draw(focusId);
  };
  const onDown = (id) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Tab') return;
    if (e.key === 'Escape') { recording = null; note.textContent = ''; draw(id); return; }
    const combo = comboOf(e);
    if (!combo) return;
    const other = clashFor(id, combo);
    if (other) { note.textContent = t('settings.keys.clash', { key: keyLabel(combo), action: actionLabel(other) }); return; }
    recording = null;
    done(() => saveKey(id, combo), id);
  };
  const row = (a) => {
    const name = actionLabel(a.id);
    const change = iconButton('tabler/pencil', t('settings.keys.change_aria', { name }), {
      class: 'kb-change', 'data-action': a.id, tip: recording === a.id ? t('settings.keys.press') : t('settings.keys.change'),
      'aria-pressed': recording === a.id ? 'true' : 'false',
      onclick: () => { recording = a.id; note.textContent = ''; draw(a.id); },
    });
    if (recording === a.id) change.addEventListener('keydown', onDown(a.id), { capture: true });
    return h('tr', {},
      h('td', { class: 'text' }, name),
      h('td', {}, keyFor(a.id) ? keyCaps(keyLabel(keyFor(a.id))) : h('span', { class: 'muted' }, keyLabel(''))),
      h('td', { class: 'tools' }, change,
        iconButton('tabler/eraser', t('settings.keys.clear_aria', { name }), { class: 'kb-clear', tip: t('settings.keys.clear'), disabled: !keyFor(a.id), onclick: () => done(() => saveKey(a.id, ''), a.id) }),
        iconButton('tabler/restore', t('settings.keys.reset_aria', { name }), { class: 'kb-reset', tip: t('settings.keys.reset'), disabled: !own(a.id), onclick: () => done(() => resetKeys([a.id]), a.id) })));
  };
  function draw(focusId) {
    body.replaceChildren(...actions().filter((a) => a.scope === scope).map(row));
    if (focusId) focusControl(body.querySelector(`[data-action="${focusId}"]`));
  }
  const picker = select(scopes().map((sc) => [sc, t(`settings.keys.scopes.${sc}`)]), { id: 's-key-scope', value: scope, onchange: (e) => { scope = e.target.value; recording = null; note.textContent = ''; draw(); } });
  const reset = button(t('settings.keys.reset_all'), { variant: 'danger' });
  const setReset = (label) => reset.replaceChildren(icon('tabler/restore'), label);
  setReset(t('settings.keys.reset_all'));
  let armed = false;
  reset.addEventListener('click', () => {
    if (!armed) { armed = true; setReset(t('settings.keys.reset_all_confirm')); return; }
    armed = false;
    setReset(t('settings.keys.reset_all'));
    done(() => resetKeys(actions().filter((a) => a.scope === scope).map((a) => a.id)));
  });
  draw();
  return h('section', {}, h('h2', {}, t('settings.keys.heading')),
    h('p', { class: 'hint' }, t('settings.keys.hint')),
    field(t('settings.keys.scope'), picker, null, { half: true }),
    note,
    h('table', { class: 'keys-table' }, body),
    h('div', { class: 'row' }, reset));
}

// The custom fields table: pick a kind of record, then edit its fields in place. Every change saves all the definitions.
function fieldsEditor() {
  let kind = FIELD_KINDS[0][0];
  let rows = [];
  let armed = '';
  const body = h('tbody');
  const empty = h('p', { class: 'empty' }, t('settings.fields.empty'));
  const persist = async () => {
    const clean = rows.map((r) => ({ id: r.id, name: r.name.trim() || t('settings.fields.new_name'), type: r.type, options: r.options, show: r.show }));
    try { await saveDefs({ ...allDefs(), [kind]: clean }); toast(t('forms.saved')); } catch (err) { toast(err.message, 'bad'); }
  };
  const move = (i, by, focus) => {
    const j = i + by;
    if (j < 0 || j >= rows.length) return;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    draw(focus);
    persist();
  };
  const cell = (...kids) => h('td', { class: 'tw:p-1 tw:align-middle' }, kids);
  const aria = (key, r) => t(`settings.fields.${key}`, { name: r.name });
  function draw(focus) {
    empty.hidden = rows.length > 0;
    body.replaceChildren(...rows.map((r, i) => {
      const isChoice = r.type === 'choice' || r.type === 'choices';
      const removeClick = () => {
        if (armed !== r.id) { armed = r.id; draw(`remove-${r.id}`); return; }
        armed = '';
        rows.splice(i, 1);
        draw();
        persist();
      };
      const removeBtn = armed === r.id
        ? button(t('settings.fields.remove_confirm'), { variant: 'row', 'data-f': `remove-${r.id}`, 'aria-label': aria('remove_aria', r), title: aria('remove_aria', r), onclick: removeClick })
        : iconButton('tabler/cancel', aria('remove_aria', r), { 'data-f': `remove-${r.id}`, onclick: removeClick });
      return h('tr', {},
        cell(input({ value: r.name, 'data-f': `name-${r.id}`, 'aria-label': t('settings.fields.name_aria'), onchange: (e) => { r.name = e.target.value; persist(); } })),
        cell(select(TYPES.map((ty) => [ty, t(`fields.types.${ty}`)]), {
          value: r.type, 'data-f': `type-${r.id}`, 'aria-label': t('settings.fields.type'),
          onchange: (e) => { r.type = e.target.value; draw(`type-${r.id}`); persist(); },
        })),
        cell(isChoice && input({
          value: r.options.join(', '), placeholder: t('settings.fields.options_placeholder'), 'aria-label': t('settings.fields.options'),
          onchange: (e) => { r.options = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); persist(); },
        })),
        cell(toggle(t('settings.fields.show'), { checked: r.show !== false, onchange: (on) => { r.show = on; persist(); } })),
        cell(
          iconButton('tabler/chevron-up', aria('up_aria', r), { 'data-f': `up-${r.id}`, disabled: i === 0, onclick: () => move(i, -1, `up-${r.id}`) }),
          iconButton('tabler/chevron-down', aria('down_aria', r), { 'data-f': `down-${r.id}`, disabled: i === rows.length - 1, onclick: () => move(i, 1, `down-${r.id}`) }),
          removeBtn));
    }));
    if (focus) focusControl(body.querySelector(`[data-f="${focus}"]`));
  }
  const load = () => {
    armed = '';
    rows = defs(kind).map((d) => ({ ...d, options: [...(d.options || [])] }));
    draw();
  };
  const kinds = tree({
    label: t('settings.fields.kind'),
    nodes: FIELD_KINDS.map(([k, key]) => ({ key: k, label: t(key) })),
    selected: kind,
    onSelect: (k) => { kind = k; load(); },
  });
  const picker = h('div', { class: 'kind-tree', id: 's-field-kind' }, kinds.el);
  const add = button(t('settings.fields.add'), { onclick: () => {
    const row = { id: uid(), name: t('settings.fields.new_name'), type: 'text', options: [], show: true };
    rows.push(row);
    armed = '';
    draw(`name-${row.id}`);
    persist();
  } });
  load();
  return h('section', {}, h('h2', {}, t('settings.fields.heading')),
    h('p', { class: 'hint' }, t('settings.fields.hint')),
    field(t('settings.fields.kind'), picker),
    h('div', { class: 'tw:overflow-x-auto' }, h('table', { class: 'fields-table tw:w-full' },
      h('thead', {}, h('tr', {}, ['name', 'type', 'options', 'show'].map((c) => h('th', { class: 'tw:text-left tw:p-1' }, t(`settings.fields.${c}`))), h('th', {}))), body)),
    empty,
    h('div', { class: 'row' }, add),
    h('p', { class: 'hint' }, t('settings.fields.removed_note')));
}

function paceLine() {
  const p = pace(allTasks().map((i) => i.data));
  return p.samples >= 5 ? t('settings.tasks.pace', { ratio: p.ratio, n: p.samples }) : t('settings.tasks.pace_none', { n: 5 });
}

// The Dictation section: the switch for the microphone buttons and the language spoken.
function voiceSection(s, saveSettings) {
  const langs = Object.entries(text('settings.voice.langs'));
  return h('section', {}, h('h2', {}, t('settings.voice.heading')),
    h('div', { class: 'fields voice-fields' },
      h('div', { class: 'field half voice-switch' }, switchRow(t('settings.voice.show'), 'voice', s.voice !== false, (on) => saveSettings({ voice: on }))),
      field(t('settings.voice.lang'), select(langs, { id: 's-voiceLang', value: s.voiceLang || 'en-AU', onchange: (e) => saveSettings({ voiceLang: e.target.value }) }), null, { half: true })),
    h('p', { class: 'hint' }, t('settings.voice.show_hint')));
}

const AI_DEFAULTS = { on: false, askModel: 'claude-opus-5-5', askEffort: 'high', writeModel: 'claude-opus-5-5', writeEffort: 'high', monthlyCap: 50, balance: null, balanceAsOf: '', voiceNote: '' };

// Money in the cost table: three decimals below ten cents, two above.
const aiMoney = (v) => `$${v < 0.1 ? v.toFixed(3) : v.toFixed(2)}`;

// The Claude section: the switch, the model and effort for each use, the limit and balance, and the cost table.
function claudeSection(s, saveSettings) {
  const ai = { ...AI_DEFAULTS, ...(s.ai || {}) };
  const saveAi = (patch) => {
    Object.assign(ai, patch);
    return saveSettings({ ai: { ...ai } });
  };
  const status = h('p', { class: 'meta', role: 'status' });
  const tableBox = h('div', { class: 'ai-cost' });
  const fromLine = h('p', { class: 'meta' });
  const refreshBtn = button(t('settings.claude.refresh'), { onclick: () => drawTable(true) });
  const warning = callout(t('settings.claude.slow_warning'), { kind: 'warning', icon: 'tabler/clock' });
  const slow = () => ['xhigh', 'max'].includes(ai.askEffort) || ['xhigh', 'max'].includes(ai.writeEffort);
  const syncWarning = () => { warning.hidden = !slow(); };
  syncWarning();

  async function drawStatus() {
    try {
      const st = await store.api('GET', '/api/ai/status');
      if (!st.key) { status.textContent = t('settings.claude.no_key'); return; }
      status.textContent = t('settings.claude.remaining', {
        remaining: st.remaining == null ? '-' : Number(st.remaining).toFixed(2),
        spent: Number(st.spent).toFixed(2),
        cap: Number(st.cap).toFixed(2),
      });
    } catch (err) { status.textContent = err.message; }
  }

  async function drawTable(refresh = false) {
    if (refresh) refreshBtn.disabled = true;
    try {
      const pr = await store.api('GET', `/api/ai/prices?refresh=${refresh ? 'true' : 'false'}`);
      const models = text('settings.claude.models');
      const efforts = text('settings.claude.efforts');
      const inUse = (r) => (r.model === ai.askModel && r.effort === ai.askEffort) || (r.model === ai.writeModel && r.effort === ai.writeEffort);
      let last = null;
      const rows = pr.table.map((r) => {
        const first = r.model !== last;
        last = r.model;
        const cur = inUse(r);
        return h('tr', { class: cur ? 'current' : '', 'data-model': r.model, 'data-effort': r.effort },
          h('td', {}, first ? (models[r.model] || r.model) : '', cur ? ' ' : null, cur ? tag(t('settings.claude.current')) : null),
          h('td', {}, efforts[r.effort] || r.effort),
          h('td', {}, aiMoney(r.ask)), h('td', {}, aiMoney(r.write)), h('td', {}, aiMoney(r.sitting)),
          h('td', {}, r.sittings_left == null ? '-' : String(r.sittings_left)),
          h('td', { class: 'basis' }, r.basis === 'measured' ? t('settings.claude.basis_measured', { n: r.n }) : t('settings.claude.basis_estimate')));
      });
      const head = ['col_model', 'col_effort', 'col_ask', 'col_write', 'col_sitting', 'col_left', 'col_basis'].map((k) => h('th', { scope: 'col' }, t(`settings.claude.${k}`)));
      tableBox.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, ...head)), h('tbody', {}, ...rows)));
      fromLine.textContent = pr.fetched
        ? t('settings.claude.prices_from', { date: new Date(pr.fetched).toLocaleDateString('en-AU') })
        : t('settings.claude.prices_builtin');
    } catch (err) { fromLine.textContent = err.message; }
    refreshBtn.disabled = false;
  }

  const choice = (use) => {
    const U = use[0].toUpperCase() + use.slice(1);
    const redraw = async () => { syncWarning(); await drawStatus(); await drawTable(); };
    const label = t('ai.uses.' + use);
    return h('div', { class: 'fields' },
      field(t('settings.claude.use_model', { use: label }), select(Object.entries(text('settings.claude.models')), { id: `s-ai-${use}-model`, value: ai[use + 'Model'], onchange: async (e) => { await saveAi({ [use + 'Model']: e.target.value }); redraw(); } }), null, { half: true }),
      field(t('settings.claude.use_effort', { use: label }), select(Object.entries(text('settings.claude.efforts')), { id: `s-ai-${use}-effort`, value: ai[use + 'Effort'], onchange: async (e) => { await saveAi({ [use + 'Effort']: e.target.value }); redraw(); } }), null, { half: true }));
  };

  const dateBox = input({ id: 's-ai-asof', type: 'date', value: ai.balanceAsOf || '', onchange: async (e) => { await saveAi({ balanceAsOf: e.target.value }); drawStatus(); } });
  const cap = input({ id: 's-ai-cap', type: 'number', min: '1', max: '500', value: String(ai.monthlyCap), onchange: async (e) => {
    const v = Math.min(500, Math.max(1, Number(e.target.value) || AI_DEFAULTS.monthlyCap));
    e.target.value = String(v);
    await saveAi({ monthlyCap: v });
    drawStatus();
  } });
  const bal = input({ id: 's-ai-balance', type: 'number', min: '0', step: '0.01', value: ai.balance == null ? '' : String(ai.balance), onchange: async (e) => {
    const raw = e.target.value;
    const v = raw === '' ? null : Math.max(0, Number(raw) || 0);
    const patch = { balance: v };
    if (v != null && !ai.balanceAsOf) { patch.balanceAsOf = today(); dateBox.value = patch.balanceAsOf; }
    await saveAi(patch);
    drawStatus();
  } });

  drawStatus();
  drawTable();
  return h('section', {}, h('h2', {}, t('settings.claude.heading')), status,
    h('div', { class: 'fields' }, h('div', { class: 'field half' }, switchRow(t('settings.claude.on'), 'aiOn', !!ai.on, (on) => saveAi({ on }).then(drawStatus), t('settings.claude.on_hint')))),
    choice('ask'), choice('write'), warning,
    h('div', { class: 'fields' },
      field(t('settings.claude.cap'), cap, t('settings.claude.cap_hint'), { half: true }),
      field(t('settings.claude.balance'), bal, t('settings.claude.balance_hint'), { half: true }),
      field(t('settings.claude.balance_as_of'), dateBox, null, { half: true })),
    h('p', {}, h('a', { href: 'https://console.anthropic.com/', target: '_blank', rel: 'noopener' }, t('settings.claude.console'))),
    field(t('settings.claude.voice'), textarea({ id: 's-aiVoice', rows: 2, maxlength: '500', value: ai.voiceNote || '', onchange: (e) => saveAi({ voiceNote: e.target.value.slice(0, 500) }) }), t('settings.claude.voice_hint')),
    h('p', { class: 'hint' }, t('settings.claude.learns')),
    h('h3', {}, t('settings.claude.table_heading')), h('p', { class: 'hint' }, t('settings.claude.table_intro')),
    tableBox, fromLine, h('div', { class: 'row' }, refreshBtn));
}

const SETTINGS_GROUPS = [
  ['daily', 'tabler/sun', ['times', 'tasks', 'evening']],
  ['checkins', 'tabler/checklist', ['lookups', 'guard', 'lines']],
  ['typing', 'tabler/keyboard', ['voice', 'keys']],
  ['records', 'tabler/forms', ['fields']],
];
const SETTINGS_LEAF_ICONS = { data: 'tabler/database', notifications: 'tabler/bell', claude: 'tabler/message-chatbot' };
const SETTINGS_WIDE_REM = 40;
const SETTINGS_NODE_KEY = 'xo-settings-node';

// Wide when the screen's own box (not the window) has room for the tree beside the sections.
const isWide = (root) => ((root.parentElement || root).clientWidth || window.innerWidth) >= SETTINGS_WIDE_REM * 16;

export function render(root) {
  root.replaceChildren();
  const s = store.settings();
  const status = h('span', { class: 'meta', role: 'status' }, t('settings.status_idle'));
  const saveSettings = async (patch) => {
    Object.assign(s, patch);
    try {
      await store.save('settings', 'settings', s, { silent: true });
      await kvSet('details', !!s.details);
      status.textContent = t('settings.status_saved', { time: fmtTime(new Date()) });
      toast(t('forms.saved'));
    } catch (err) { status.textContent = t('settings.status_failed'); toast(err.message, 'bad'); }
  };

  const showPush = (msg, kind) => pushLine.replaceChildren(callout(msg, { kind, icon: 'tabler/bell' }));
  const pushLine = h('div', { class: 'push-status', role: 'status' });
  showPush(t('settings.checking'), 'neutral');
  const pushBtn = button(t('settings.push.turn_on'), { variant: 'primary' });
  const testBtn = button(t('settings.push.test'));
  const drawPush = async () => {
    const state = await pushState().catch(() => 'unsupported');
    showPush(t(`settings.push.${state}`), state === 'on' ? 'brand' : state === 'off' ? 'neutral' : 'warning');
    pushBtn.textContent = state === 'on' ? t('settings.push.turn_off') : t('settings.push.turn_on');
    pushBtn.hidden = state === 'denied' || state === 'unsupported';
    testBtn.hidden = state !== 'on';
    pushBtn.onclick = async () => {
      pushBtn.disabled = true;
      try { state === 'on' ? await disablePush() : await enablePush(); } catch (err) { toast(err.message, 'bad'); }
      pushBtn.disabled = false;
      drawPush();
    };
  };
  testBtn.onclick = async () => {
    try {
      const r = await store.api('POST', '/api/push/test');
      toast(r.devices ? (r.devices === 1 ? t('settings.push.sent_one') : t('settings.push.sent_many', { n: r.devices })) : t('settings.push.unreachable'), r.devices ? '' : 'bad');
    } catch (err) { toast(err.message, 'bad'); }
  };
  drawPush();

  const time = (name, label) => field(label, input({ id: `s-${name}`, type: 'time', value: s[name], onchange: (e) => e.target.value && saveSettings({ [name]: e.target.value }) }), null, { half: true });
  const toggle = (name, label, hint) => switchRow(label, name, !!s[name], (on) => saveSettings({ [name]: on }), hint);
  const weekdays = Object.entries(text('forms.weekdays'));
  // The routine re-nudge lives in one object; saving it rebuilds every routine item's reminders.
  const saveRenudge = async (patch) => {
    await saveSettings({ renudge: { on: false, after: 20, ...(s.renudge || {}), ...patch } });
    await store.resyncReminders(['routine']);
  };

  const sections = {
    notifications: h('section', {}, h('h2', {}, t('settings.notifications.heading')), pushLine, h('div', { class: 'row' }, pushBtn, testBtn),
      toggle('details', t('settings.notifications.details'), t('settings.notifications.details_hint'))),
    voice: voiceSection(s, saveSettings),
    claude: claudeSection(s, saveSettings),
    times: h('section', {}, h('h2', {}, t('settings.times.heading')),
      h('div', { class: 'fields' }, time('morningAt', t('settings.times.morning')), time('eveningAt', t('settings.times.evening')),
        field(t('settings.times.weekly_day'), select(weekdays, { id: 's-weeklyDay', value: String(s.weeklyDay), onchange: (e) => saveSettings({ weeklyDay: Number(e.target.value) }) }), null, { half: true }),
        time('weeklyAt', t('settings.times.weekly_time'))),
      h('div', { class: 'fields' },
        h('div', { class: 'field half' }, switchRow(t('settings.times.renudge'), 'renudge', !!s.renudge?.on, (on) => saveRenudge({ on }))),
        field(t('settings.times.renudge_after'), input({ id: 's-renudgeAfter', type: 'number', min: '5', max: '180', value: String(s.renudge?.after ?? 20), onchange: (e) => saveRenudge({ after: Math.min(180, Math.max(5, Math.floor(Number(e.target.value) || 20))) }) }), null, { half: true }))),
    tasks: h('section', {}, h('h2', {}, t('settings.tasks.heading')),
      field(t('settings.tasks.stale_days'), input({ id: 's-staleDays', type: 'number', min: '0', value: String(s.staleDays ?? 30), onchange: (e) => saveSettings({ staleDays: Math.max(0, Math.floor(Number(e.target.value) || 0)) }) }), t('settings.tasks.stale_hint'), { half: true }),
      h('h3', {}, t('settings.tasks.kpi_heading')),
      h('div', { class: 'fields' }, [['overdueAmber', 'kpi_overdue_amber'], ['overdueRed', 'kpi_overdue_red'], ['inboxAmber', 'kpi_inbox_amber'], ['inboxRed', 'kpi_inbox_red']].map(([k, key]) =>
        field(t(`settings.tasks.${key}`), input({ id: `s-kpi-${k}`, type: 'number', min: '0', value: String(s.kpi[k]), onchange: (e) => saveSettings({ kpi: { ...s.kpi, [k]: Math.max(0, Math.floor(Number(e.target.value) || 0)) } }) }), null, { half: true }))),
      toggle('shutdown', t('settings.tasks.shutdown'), t('settings.tasks.shutdown_hint')),
      h('p', { class: 'note' }, paceLine())),
    keys: keysEditor(s),
    fields: fieldsEditor(),
    evening: h('section', {}, h('h2', {}, t('settings.evening.heading')),
      toggle('logSigns', t('settings.evening.log_signs'), t('settings.evening.log_signs_hint')),
      field(t('settings.checkin_steps.label'), segmented(t('settings.checkin_steps.label'), [['auto', t('settings.checkin_steps.auto')], ['always', t('settings.checkin_steps.always')], ['never', t('settings.checkin_steps.never')]], { bare: true, value: s.checkinSteps || 'auto', onchange: (v) => saveSettings({ checkinSteps: v }) }), t('settings.checkin_steps.hint'))),
    lookups: lookupEditor(s, saveSettings),
    guard: h('section', {}, h('h2', {}, t('settings.guard.heading')),
      toggle('showGuard', t('settings.guard.show'), t('settings.guard.show_hint'))),
    lines: h('section', {}, h('h2', {}, t('settings.lines.heading')),
      h('p', { class: 'hint' }, t('settings.lines.hint')),
      textarea({ rows: 4, value: s.lines, 'aria-label': t('settings.lines.heading'), onchange: (e) => saveSettings({ lines: e.target.value }) })),
    data: h('section', {}, h('h2', {}, t('settings.data.heading')),
      h('p', { class: 'note' }, t('settings.data.note')),
      h('div', { class: 'row' },
        menu({ label: t('settings.data.actions'), items: [
          { label: t('settings.data.download'), icon: 'tabler/download', run: () => exportAll().catch((err) => toast(err.message, 'bad')) },
          { label: t('settings.data.import'), icon: 'tabler/upload', run: pickImport },
          { label: t('settings.data.review'), icon: 'tabler/trash', run: () => openCleanup({ download: exportAll }) },
          { label: t('settings.data.sign_out'), icon: 'tabler/logout', run: () => window.dispatchEvent(new Event('xo:sign-out')) }] })),
      h('p', { class: 'hint' }, t('settings.data.hint')),
      h('p', { class: 'hint' }, t('settings.data.download_hint'))),
  };

  const groupKids = Object.fromEntries(SETTINGS_GROUPS.map(([k, , kids]) => [k, kids]));
  const valid = new Set([...Object.keys(groupKids), ...Object.keys(sections)]);
  let current = 'daily';
  try { const saved = localStorage.getItem(SETTINGS_NODE_KEY); if (valid.has(saved)) current = saved; } catch { /* storage unavailable */ }
  const label = (k) => (groupKids[k] ? t(`settings.groups.${k}`) : t(`settings.${k}.heading`));
  const nodes = [
    ...SETTINGS_GROUPS.map(([k, ico, kids]) => ({ key: k, label: label(k), icon: ico, open: true, children: kids.map((c) => ({ key: c, label: label(c) })) })),
    { key: 'data', label: label('data'), icon: SETTINGS_LEAF_ICONS.data },
    { key: 'claude', label: label('claude'), icon: SETTINGS_LEAF_ICONS.claude },
    { key: 'notifications', label: label('notifications'), icon: SETTINGS_LEAF_ICONS.notifications },
  ];
  // Leaves of a group sit under it in the list; data, notifications and claude stand alone.
  const holder = h('div', { class: 'settings-body' });
  let nav = null;
  let picker = null;
  const choose = (key) => {
    if (!valid.has(key)) return;
    current = key;
    try { localStorage.setItem(SETTINGS_NODE_KEY, key); } catch { /* storage unavailable */ }
    holder.replaceChildren(...(groupKids[key] || [key]).map((k) => sections[k]));
    if (picker) picker.value = key;
    if (nav) {
      nav.select(key);
      nav.el.querySelectorAll('li[role=treeitem]').forEach((li) => li.setAttribute('aria-selected', String(li.dataset.key === key)));
    }
  };
  const wide = isWide(root);
  let layout;
  if (wide) {
    nav = tree({ label: t('settings.tree_aria'), nodes, selected: current, onSelect: choose });
    // The tree only reports leaves; a parent also shows all of its sections.
    const onParent = (e) => {
      const li = e.target.closest?.('li[role=treeitem]');
      if (!li || !groupKids[li.dataset.key]) return;
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      if (e.type === 'click' && !e.target.closest('.tree-row')) return;
      if (e.type === 'click' && li.querySelector(':scope > ul')?.contains(e.target)) return;
      choose(li.dataset.key);
      nav.expand(li.dataset.key, true);
    };
    nav.el.addEventListener('click', onParent);
    nav.el.addEventListener('keydown', onParent);
    layout = h('div', { class: 'settings-layout settings-cols' }, h('nav', { class: 'settings-nav' }, nav.el), holder);
  } else {
    const options = nodes.flatMap((n) => [[n.key, n.label], ...(n.children || []).map((c) => [c.key, `\u00a0\u00a0${c.label}`])]);
    picker = select(options, { id: 's-settings-node', value: current, 'aria-label': t('settings.tree_aria'), onchange: (e) => choose(e.target.value) });
    layout = h('div', { class: 'settings-layout settings-narrow' }, h('div', { class: 'settings-pick' }, picker), holder);
  }
  put(root,
    h('header', { class: 'page-head' }, h('h1', {}, screenName('settings')), h('div', { class: 'actions' }, status, h('a', { class: 'ghost', href: '#/appearance' }, t('settings.appearance_link')))),
    layout);
  choose(current);

  if (root.xoWatch) root.xoWatch.disconnect();
  if (typeof ResizeObserver === 'function') {
    root.xoWatch = new ResizeObserver(() => {
      if (!root.isConnected || !root.querySelector('.settings-layout')) { root.xoWatch.disconnect(); return; }
      if (isWide(root) !== wide) { root.xoWatch.disconnect(); render(root); }
    });
    root.xoWatch.observe(root.parentElement || root);
  }
}
