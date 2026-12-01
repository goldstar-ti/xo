// The Inbox: a place to drop a thought from anywhere, then sort each entry into where it belongs.
//
// An entry is the item `inbox:<uuid>`, kind `inbox`, no day: { text, at, source } where source is 'capture', 'palette' or
// 'share'. Processing shows one entry at a time. The owner can edit its text, then picks Task, Project, Appointment, Note,
// Someday, Waiting for, Hide until a date or Bin; the entry is deleted once it has been filed.
//
// Not live: the screen saves silently and redraws its own list, so typing is never interrupted.
import * as store from '../store.js';
import { editAppointment, editTask } from '../forms.js';
import { iconButton } from '../icons.js';
import { openPopover } from '../popover.js';
import { screenName } from '../names.js';
import { parseQuick } from '../tasks.js';
import { quickTask, taskMeta, saveMeta } from '../taskdata.js';
import { t } from '../text.js';
import { button, field, focusControl, input, nativeField } from '../ui.js';
import { fmtDay, fmtTime, h, put, toast, today, uid } from '../util.js';
import { createNote } from './notes.js';

export const live = false;

const KIND = 'inbox';

/** Every inbox entry as { id, text, at, source }, newest first. */
export function inboxList() {
  return store.byKind(KIND)
    .map((i) => ({ at: '', source: 'capture', ...i.data, id: i.id }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/**
 * Saves a thought to the inbox. Redraws the screens that listen to the store, so the nav count updates.
 *
 * @param {string} text What was captured.
 * @param {string} source 'capture', 'palette' or 'share'.
 * @returns {Promise<string|null>} The new entry's id, or null when the text was empty.
 */
export async function captureText(text, source = 'capture') {
  const clean = String(text || '').trim();
  if (!clean) return null;
  const id = `${KIND}:${uid()}`;
  await store.save(KIND, id, { text: clean, at: new Date().toISOString(), source });
  toast(t(source === 'share' ? 'inbox.shared' : 'inbox.captured'));
  return id;
}

/** Opens the capture box in a small popover beside its button. Enter saves and closes it. */
export function openCapture(anchor) {
  if (document.querySelector('dialog.xo-pop[data-capture]')) return;
  const box = input({ type: 'text', placeholder: t('inbox.capture_placeholder'), 'aria-label': t('inbox.capture_label'), autocomplete: 'off', class: 'tw:flex-1 tw:min-w-0', 'data-capture-box': '' });
  let pop = null;
  const save = async () => {
    const v = (box.value || '').trim();
    if (!v) return;
    pop?.close();
    await captureText(v, 'capture');
  };
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  const body = h('div', { class: 'tw:flex tw:gap-2 tw:items-center' }, box, button(t('inbox.capture_button'), { variant: 'primary', onclick: save }));
  pop = openPopover({ title: t('inbox.capture_label'), body, anchor, form: false });
  pop.setAttribute('data-capture', '');
  focusControl(box);
}

// The task fields a quick-add line names, with any new category, place or context created as quickTask does.
async function taskPreset(raw) {
  const meta = taskMeta();
  const p = parseQuick(raw, { today: today(), tags: meta.tags, places: meta.places, contexts: meta.contexts });
  const tags = [...p.tags];
  const places = [...p.places];
  const contexts = [...p.contexts];
  if (p.newTags.length || p.newPlaces.length || p.newContexts.length) {
    const next = { ...meta, tags: [...meta.tags], places: [...meta.places], contexts: [...meta.contexts] };
    const grow = (list, names, ids) => names.forEach((name) => { const id = uid(); list.push({ id, name }); ids.push(id); });
    grow(next.tags, p.newTags, tags);
    grow(next.places, p.newPlaces, places);
    grow(next.contexts, p.newContexts, contexts);
    await saveMeta(next);
  }
  return { title: p.title || raw, due: p.due, priority: p.priority || 'normal', est: p.est || 30, tags, places, contexts };
}

/** Draws the Inbox screen. */
export function render(root) {
  const state = { queue: [], tab: '' };
  const wrap = h('div', { class: 'inbox tw:flex tw:flex-col tw:gap-4' });
  root.replaceChildren(wrap);

  const box = input({ type: 'text', placeholder: t('inbox.capture_placeholder'), 'aria-label': t('inbox.capture_label'), autocomplete: 'off', class: 'tw:flex-1 tw:min-w-0', 'data-focus': 'inbox-capture' });
  const add = async () => {
    const v = (box.value || '').trim();
    if (!v) return;
    box.value = '';
    await captureText(v, 'capture');
    draw();
    focusControl(box);
  };
  box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });

  const when = (at) => {
    const d = new Date(at);
    if (Number.isNaN(d.getTime())) return '';
    return `${fmtDay(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)} ${fmtTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`)}`;
  };

  const remove = async (id) => { await store.remove(id); };
  const startProcess = (ids) => { state.queue = ids; state.tab = ''; draw(); };
  // After an entry is filed: the next one, or the list with the done message.
  const next = (id) => {
    state.queue = state.queue.filter((x) => x !== id);
    state.tab = '';
    state.finished = !state.queue.length;
    draw();
  };

  // The one-entry processing panel.
  function panel(entry) {
    const text = input({ type: 'text', id: 'inbox-text', value: entry.text, 'aria-label': t('inbox.text_label'), autocomplete: 'off', class: 'tw:w-full' });
    const read = () => (text.value || '').trim() || entry.text;
    const file = async (fn) => { try { await fn(); await remove(entry.id); next(entry.id); } catch (err) { toast(err.message, 'bad'); } };
    const choice = (key, run) => h('li', {}, button(t(`inbox.to.${key}`), { variant: 'ghost', 'data-to': key, onclick: run }));
    const sub = h('div', { class: 'tw:flex tw:flex-col tw:gap-2' });
    if (state.tab === 'waiting') {
      const who = input({ type: 'text', id: 'inbox-who', autocomplete: 'off' });
      const chase = input({ type: 'date', id: 'inbox-chase' });
      put(sub, field(t('inbox.waiting_who'), who), field(t('inbox.waiting_chase'), chase),
        button(t('inbox.save'), { variant: 'primary', onclick: () => file(() => quickTask(read(), { waiting: { who: (who.value || '').trim(), since: today(), chase: chase.value || '' } })) }));
    } else if (state.tab === 'tickler') {
      const day = input({ type: 'date', id: 'inbox-defer' });
      put(sub, field(t('inbox.tickler_day'), day),
        button(t('inbox.save'), { variant: 'primary', onclick: () => { if (day.value) file(() => quickTask(read(), { deferUntil: day.value })); } }));
    }
    const choices = h('ul', { class: 'tw:flex tw:flex-wrap tw:gap-2 tw:list-none tw:p-0', 'aria-label': t('inbox.to.heading') },
      choice('task', async () => {
        const preset = await taskPreset(read());
        editTask(null, { ...preset, onSaved: async () => { await remove(entry.id); next(entry.id); } });
      }),
      choice('project', () => file(async () => {
        const meta = taskMeta();
        const name = read();
        if (!meta.projects.includes(name)) await saveMeta({ ...meta, projects: [...meta.projects, name] });
      })),
      choice('appointment', () => editAppointment(null, { title: read(), date: today(), onSaved: async () => { await remove(entry.id); next(entry.id); } })),
      choice('note', () => file(async () => {
        const id = await createNote();
        const now = new Date().toISOString();
        const body = read();
        await store.save('note', id, { ...store.get(id).data, title: body.split('\n')[0].slice(0, 80), body, updated: now });
      })),
      choice('someday', () => file(() => quickTask(read(), { someday: true }))),
      choice('waiting', () => { state.tab = 'waiting'; draw(); }),
      choice('tickler', () => { state.tab = 'tickler'; draw(); }),
      choice('bin', () => file(async () => {})),
    );
    return h('section', { class: 'card tw:flex tw:flex-col tw:gap-3', 'aria-label': t('inbox.to.heading') },
      h('h2', {}, t('inbox.to.heading')), text, choices, sub,
      h('div', {}, button(t('inbox.skip'), { variant: 'ghost', onclick: () => next(entry.id) })));
  }

  function draw() {
    const list = inboxList();
    const byId = new Map(list.map((e) => [e.id, e]));
    state.queue = state.queue.filter((id) => byId.has(id));
    const current = state.queue.length ? byId.get(state.queue[0]) : null;
    const head = h('header', { class: 'page-head' }, h('h1', {}, screenName('inbox')),
      h('div', { class: 'actions' }, list.length > 1 && !current && button(t('inbox.process_all'), { onclick: () => startProcess(list.slice().reverse().map((e) => e.id)), 'data-act': 'process-all' })));
    const capture = h('div', { class: 'tw:flex tw:gap-2 tw:items-center' }, box, button(t('inbox.capture_button'), { variant: 'primary', onclick: add }));
    let body;
    if (current) body = panel(current);
    else if (!list.length) body = h('p', { class: 'hint' }, t(state.finished ? 'inbox.empty_done' : 'inbox.empty'));
    else {
      body = h('ul', { class: 'list', 'aria-label': t('inbox.list_aria') }, list.map((e) => h('li', { 'data-inbox-id': e.id, class: 'tw:flex tw:items-center tw:gap-2' },
        h('div', { class: 'tw:flex-1 tw:min-w-0' }, h('div', {}, e.text), h('div', { class: 'hint' }, t('inbox.captured_at', { when: when(e.at) }))),
        button(t('inbox.process'), { onclick: () => startProcess([e.id]), 'data-act': 'process' }),
        iconButton('tabler/trash', t('inbox.delete'), { onclick: async () => { await remove(e.id); draw(); } }))));
      state.finished = false;
    }
    if (!current && list.length) state.finished = false;
    wrap.replaceChildren(head, capture, body);
    if (current) focusControl(wrap.querySelector('#inbox-text'));
  }
  draw();
  // Something captured elsewhere (the palette, the header button) shows up here, unless an entry is being processed or typed.
  const off = store.onChange(() => {
    if (!wrap.isConnected) { off(); return; }
    if (!state.queue.length && !box.value && document.activeElement !== nativeField(box)) draw();
  });
}
