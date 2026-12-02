// The Notes screen: notes written in Markdown, with a search box and pinning. #/notes lists them; #/notes/<id> opens one.
//
// Layout: a page head (New note), then the list beside the open note on a wide screen, or the note instead of the list on a
// phone (the tracker's layout). A note is the item note:<uuid>: { title, body, pinned, folder, tags, custom, created, updated }.
// tags is a list of ids from the shared tag list (lookup task_tag), the same list tasks use.
// folder is '' (no folder) or a path with / for nesting, such as Court/Questions. The list is a tree: folders first, then
// the notes that have no folder.
//
// Not live: the screen redraws its list when the store changes, and never rebuilds the open note's editor, so typing is not
// interrupted. The open note saves 600 ms after the last change, silently, and again when you leave.
import * as store from '../store.js';
import { customEditor } from '../customfields.js';
import { mdEditor } from '../mdeditor.js';
import { plainText } from '../markdown.js';
import { matchKey } from '../keymap.js';
import { setScreenKeys } from '../palette.js';
import { screenName } from '../names.js';
import { t } from '../text.js';
import { iconButton } from '../icons.js';
import { button, chip, combo, field, focusControl, foldAllButton, input, menu } from '../ui.js';
import * as lkp from '../lkp.js';
import { openLkpEditor } from '../lkpeditor.js';
import { chipSet } from '../taskfields.js';
import { tagIcon, withIcon } from '../taskicons.js';
import { tree } from '../tree.js';
import { h, openForm, uid } from '../util.js';

export const live = false;

const KIND = 'note';
const SAVE_MS = 600;
const SEARCH_MS = 250;

/** Every note as { id, ...data }, pinned first, then the most recently changed. */
export function allNotes() {
  return store.byKind(KIND)
    .map((i) => ({ id: i.id, title: '', body: '', pinned: false, folder: '', tags: [], custom: {}, created: '', updated: '', ...i.data }))
    .sort((a, b) => (b.pinned - a.pinned) || String(b.updated).localeCompare(String(a.updated)));
}

/** Saves a new empty note and returns its id. */
export async function createNote(folder = '') {
  const id = `${KIND}:${uid()}`;
  const now = new Date().toISOString();
  await store.save(KIND, id, { title: '', body: '', pinned: false, folder, tags: [], custom: {}, created: now, updated: now });
  return id;
}

// A folder path with stray slashes and spaces removed.
const cleanFolder = (v) => String(v || '').split('/').map((p) => p.trim()).filter(Boolean).join('/');
// Every folder path in use, with each parent path, sorted by name.
const folderPaths = (notes) => {
  const set = new Set();
  for (const n of notes) {
    const parts = cleanFolder(n.folder).split('/').filter(Boolean);
    parts.forEach((_, i) => set.add(parts.slice(0, i + 1).join('/')));
  }
  return [...set].sort((a, b) => a.localeCompare(b));
};

const TAGS = 'task_tag';
const TAGS_KEY = 'xo-notes-tags';
const tagName = (id) => lkp.label(TAGS, id);
const loadTags = () => { try { const v = JSON.parse(localStorage.getItem(TAGS_KEY) || '[]'); return new Set(Array.isArray(v) ? v : []); } catch { return new Set(); } };
const saveTags = (set) => { try { localStorage.setItem(TAGS_KEY, JSON.stringify([...set])); } catch { /* storage unavailable */ } };

const firstLine = (body) => (plainText(body).split('\n').find((l) => l.trim()) || '').trim().slice(0, 120);

let mounted = null;
const FOLDER = 'folder:';

export function render(root, id) {
  leave();
  mounted = mount(root, id);
  setScreenKeys((e) => mounted?.keys(e) || false, 'notes');
}

export function leave() {
  mounted?.stop();
  mounted = null;
}

// Draws the screen into root. Returns { stop, keys }. embedded: inside a canvas widget, where opening a note must not change the address.
export function mount(root, refParam, { embedded = false } = {}) {
  const ui = { selected: refParam ? decodeURIComponent(refParam) : null, q: '', open: new Set(), tags: loadTags() };
  let api = null; // the list's tree, rebuilt on every draw
  const foldListeners = [];
  let editor = null; // { id, flush, stop } for the open note

  const search = input({ type: 'text', role: 'searchbox', placeholder: t('notes.search'), 'aria-label': t('notes.search'), 'data-focus': 'notes-search', autocomplete: 'off' });
  let searchTimer;
  search.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { ui.q = search.value.trim().toLowerCase(); drawList(); }, SEARCH_MS); });
  search.addEventListener('keydown', (e) => { if (e.key === 'Escape') search.blur(); });

  const foldProxy = {
    all: () => !!api?.all(),
    set: (open) => api?.set(open),
    onChange: (cb) => { foldListeners.push(cb); },
  };
  const rowsEl = h('div', {});
  const tagsEl = h('div', { class: 'chips', role: 'group', 'aria-label': t('notes.filter_aria') });
  const listEl = h('div', { class: 'tw:min-w-0 tw:flex tw:flex-col tw:gap-3' }, h('div', { class: 'fold-row' }, search, foldAllButton(foldProxy)), tagsEl, rowsEl);
  const detailEl = h('section', { class: 'tw:min-w-0', 'aria-label': t('notes.detail_aria') });
  const split = h('div', {}, listEl, detailEl);
  const head = h('header', { class: 'page-head' },
    h('h1', {}, screenName('notes')),
    h('div', { class: 'actions' }, button(t('notes.new'), { variant: 'primary', onclick: () => newNote() })));
  const wrap = h('div', { class: 'notes tw:flex tw:flex-col tw:gap-4' }, head, split);
  root.replaceChildren(wrap);

  async function newNote(folder = '') {
    editor?.flush();
    const id = await createNote(folder);
    select(id, { focus: true });
  }

  // Saves a note into another folder. The open editor holds its own copy, so it is flushed first and redrawn after.
  async function moveNote(id, folder) {
    const item = store.get(id);
    if (!item || cleanFolder(item.data.folder) === folder) return;
    if (editor) await editor.flush();
    await store.save(KIND, id, { ...store.get(id).data, folder }, { silent: true });
    if (folder) ui.open.add(`${FOLDER}${folder}`);
    if (ui.selected === id) drawDetail();
    drawList(true);
  }

  // Renames a folder by replacing its path on every note in it (and below it), one silent save each.
  function renameFolder(path, anchor) {
    const last = path.split('/').pop();
    openForm({
      title: t('notes.folder_rename'),
      anchor,
      fields: [{ name: 'name', label: t('notes.folder_name'), type: 'text', required: true }],
      values: { name: last },
      onSave: async ({ name }) => {
        const next = cleanFolder(name);
        if (!next) return t('notes.folder_name');
        const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
        const to = `${parent}${next}`;
        if (to === path) return undefined;
        if (editor) await editor.flush();
        for (const n of allNotes()) {
          const f = cleanFolder(n.folder);
          if (f !== path && !f.startsWith(`${path}/`)) continue;
          await store.save(KIND, n.id, { ...store.get(n.id).data, folder: `${to}${f.slice(path.length)}` }, { silent: true });
        }
        for (const k of [...ui.open]) {
          if (k === `${FOLDER}${path}` || k.startsWith(`${FOLDER}${path}/`)) { ui.open.delete(k); ui.open.add(`${FOLDER}${to}${k.slice(FOLDER.length + path.length)}`); }
        }
        if (ui.selected) drawDetail();
        drawList(true);
        return undefined;
      },
    });
  }

  function select(id, { focus = false } = {}) {
    editor?.flush();
    ui.selected = id;
    const target = id ? `#/notes/${id}` : '#/notes';
    if (!embedded && location.hash !== target) history.replaceState(null, '', target);
    drawList(true);
    drawDetail();
    if (focus) { const ti = detailEl.querySelector('[data-focus="note-title"]'); if (ti) focusControl(ti); }
  }

  // Folders first (by name), each holding its sub-folders then its notes; notes with no folder follow at the top level.
  function nodesFor(notes) {
    const leaf = (n) => ({
      key: n.id, label: n.title || t('notes.untitled'), icon: n.pinned ? 'tabler/pin' : null,
      attrs: { draggable: 'true' }, hay: `${n.title}\n${plainText(n.body)}\n${(n.tags || []).map(tagName).join(' ')}`.toLowerCase(),
    });
    const level = (prefix) => {
      const here = notes.filter((n) => cleanFolder(n.folder) === prefix);
      const names = new Set();
      for (const n of notes) {
        const f = cleanFolder(n.folder);
        if (!f || (prefix && !f.startsWith(`${prefix}/`)) || f === prefix) continue;
        names.add(f.slice(prefix ? prefix.length + 1 : 0).split('/')[0]);
      }
      const folders = [...names].sort((a, b) => a.localeCompare(b)).map((name) => {
        const path = prefix ? `${prefix}/${name}` : name;
        const key = `${FOLDER}${path}`;
        const extra = menu({
          label: t('notes.folder_actions', { name }),
          items: [
            { label: t('notes.folder_rename'), icon: 'pencil', run: () => renameFolder(path, listEl.querySelector(`[data-key="${CSS.escape(key)}"] .tree-extra button`)) },
            { label: t('notes.folder_new_note'), icon: 'plus', run: () => newNote(path) },
          ],
        });
        return { key, label: name, icon: 'tabler/folder', open: ui.open.has(key), extra, children: level(path) };
      });
      return [...folders, ...here.map(leaf)];
    };
    return level('');
  }

  // The tag filter: All, then one chip per active tag that a note uses, with its count. Any chosen tag matches.
  function drawTags(all) {
    const counts = new Map();
    for (const n of all) for (const id of n.tags || []) counts.set(id, (counts.get(id) || 0) + 1);
    const used = lkp.rows(TAGS).filter((r) => counts.has(r.id));
    for (const id of [...ui.tags]) if (!used.some((r) => r.id === id)) ui.tags.delete(id);
    const toggle = (id) => { if (ui.tags.has(id)) ui.tags.delete(id); else ui.tags.add(id); saveTags(ui.tags); drawList(); };
    tagsEl.hidden = !used.length;
    tagsEl.replaceChildren(
      chip(t('notes.filter_all'), { kind: 'tag', pressed: !ui.tags.size, onclick: () => { ui.tags.clear(); saveTags(ui.tags); drawList(); } }),
      ...used.map((r) => chip(r.name, { kind: 'tag', pressed: ui.tags.has(r.id), icon: tagIcon(r.id, lkp.rows(TAGS, { all: true })), count: counts.get(r.id), onclick: () => toggle(r.id) })));
  }

  function drawList(reveal = false) {
    if (api) ui.open = new Set(api.openKeys());
    const every = allNotes();
    drawTags(every);
    const all = ui.tags.size ? every.filter((n) => (n.tags || []).some((id) => ui.tags.has(id))) : every;
    if (reveal && ui.selected) {
      const f = cleanFolder(all.find((n) => n.id === ui.selected)?.folder).split('/').filter(Boolean);
      f.forEach((_, i) => ui.open.add(`${FOLDER}${f.slice(0, i + 1).join('/')}`));
    }
    if (!every.length) { api = null; rowsEl.replaceChildren(h('p', { class: 'empty' }, t('notes.empty'))); foldListeners.forEach((f) => f()); return; }
    if (!all.length) { api = null; rowsEl.replaceChildren(h('p', { class: 'empty' }, t('notes.no_match'))); foldListeners.forEach((f) => f()); return; }
    api = tree({ label: t('notes.list_aria'), nodes: nodesFor(all), selected: ui.selected, onSelect: (id) => select(id, { focus: false }) });
    api.onChange(() => foldListeners.forEach((f) => f()));
    api.el.addEventListener('dragstart', (e) => {
      const id = e.target.closest?.('li[data-key^="note:"]')?.dataset.key;
      if (id) { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; }
    });
    const folderRow = (e) => {
      const row = e.target.closest?.('.tree-row');
      return row?.parentElement?.dataset.key?.startsWith(FOLDER) ? row : null;
    };
    api.el.addEventListener('dragover', (e) => {
      const row = folderRow(e);
      api.el.querySelectorAll('.drop-on').forEach((r) => r !== row && r.classList.remove('drop-on'));
      if (!row) return;
      e.preventDefault();
      row.classList.add('drop-on');
    });
    api.el.addEventListener('dragleave', (e) => { if (!api.el.contains(e.relatedTarget)) api.el.querySelectorAll('.drop-on').forEach((r) => r.classList.remove('drop-on')); });
    api.el.addEventListener('drop', (e) => {
      const row = folderRow(e);
      api.el.querySelectorAll('.drop-on').forEach((r) => r.classList.remove('drop-on'));
      const id = e.dataTransfer.getData('text/plain');
      if (!row || !id.startsWith(`${KIND}:`)) return;
      e.preventDefault();
      moveNote(id, row.parentElement.dataset.key.slice(FOLDER.length));
    });
    let shown = all.length;
    if (ui.q) shown = api.filter((node) => !!node.hay?.includes(ui.q));
    rowsEl.replaceChildren(shown ? api.el : h('p', { class: 'empty' }, t('notes.no_match')));
    foldListeners.forEach((f) => f());
  }

  function drawDetail() {
    editor?.stop();
    editor = null;
    detailEl.replaceChildren();
    if (ui.selected && !store.get(ui.selected)) ui.selected = null;
    const open = !!ui.selected;
    // Wide screen: the list beside the note. Phone: the note takes the place of the list.
    split.className = open ? 'tw:grid tw:gap-6 tw:items-start tw:lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]' : '';
    listEl.className = open ? 'tw:min-w-0 tw:flex tw:flex-col tw:gap-3 tw:hidden tw:lg:flex' : 'tw:min-w-0 tw:flex tw:flex-col tw:gap-3';
    detailEl.className = open ? 'tw:min-w-0 tw:rounded-xo tw:border-rule tw:border-line tw:bg-surface tw:p-4' : 'tw:hidden';
    if (open) editor = buildEditor(detailEl, ui.selected, { back: () => select(null), after: () => drawList(), folders: () => folderPaths(allNotes()) });
  }

  const off = store.onChange(() => {
    if (ui.selected && !store.get(ui.selected)) { select(null); return; }
    drawList();
  });
  const hide = () => { if (document.visibilityState === 'hidden') editor?.flush(); };
  document.addEventListener('visibilitychange', hide);

  drawList(true);
  drawDetail();

  return {
    stop() {
      clearTimeout(searchTimer);
      editor?.stop();
      off();
      document.removeEventListener('visibilitychange', hide);
    },
    // The screen's keys. Returns true when one was used.
    keys(e) {
      const id = matchKey('notes', e);
      if (id === 'notes.new') { newNote(); return true; }
      if (id === 'notes.search') { search.focus(); return true; }
      return false;
    },
  };
}

// The open note: title, folder, Markdown body, pin, custom fields, status and delete. Saves itself. Returns { flush, stop }.
function buildEditor(root, id, { back, after, folders }) {
  const note = { title: '', body: '', pinned: false, folder: '', tags: [], custom: {}, created: '', updated: '', ...store.get(id).data };
  let timer = null;
  let dirty = false;
  let gone = false;
  const status = h('p', { class: 'hint', role: 'status' });

  async function flush() {
    clearTimeout(timer);
    timer = null;
    if (!dirty || gone) return;
    dirty = false;
    note.updated = new Date().toISOString();
    try {
      await store.save(KIND, id, { ...note }, { silent: true });
      status.textContent = t('notes.saved');
      after();
    } catch (err) {
      dirty = true;
      status.textContent = err.message;
    }
  }
  const changed = () => {
    dirty = true;
    status.textContent = t('notes.saving');
    clearTimeout(timer);
    timer = setTimeout(flush, SAVE_MS);
  };

  const title = input({ type: 'text', value: note.title, placeholder: t('notes.untitled'), 'aria-label': t('notes.title_aria'), 'data-focus': 'note-title', autocomplete: 'off', class: 'tw:text-lg tw:font-semibold' });
  title.addEventListener('input', () => { note.title = title.value; changed(); });
  const body = mdEditor({ value: note.body, label: t('notes.body_aria'), rows: 14, onInput: (v) => { note.body = v; changed(); } });

  const folderBox = combo(t('notes.folder'), {
    id: 'note-folder', value: cleanFolder(note.folder), options: folders, placeholder: t('notes.folder_none'),
    onNew: () => true, onchange: (v) => { note.folder = cleanFolder(v); changed(); },
  });

  // The shared tag list: held tags stay shown even when hidden in the list, as in the task form.
  const tagSlot = h('div', {});
  const drawTagChips = () => {
    const held = note.tags || [];
    const everything = lkp.rows(TAGS, { all: true });
    const list = everything.filter((r) => r.active !== false || held.includes(r.id));
    const set = chipSet(list.map((r) => [r.id, withIcon(tagIcon(r.id, everything), r.name)]), held, { multi: true, kind: 'tag', onchange: (v) => { note.tags = v; changed(); } });
    tagSlot.replaceChildren(set.node);
  };
  drawTagChips();
  const editTags = button(t('notes.edit_tags'), { variant: 'ghost', class: 'small' });
  editTags.addEventListener('click', () => openLkpEditor(TAGS, editTags, drawTagChips));

  const pin = () => iconButton(note.pinned ? 'tabler/pinned-off' : 'tabler/pin', t(note.pinned ? 'notes.unpin' : 'notes.pin'), {
    'aria-pressed': String(note.pinned),
    onclick: () => { note.pinned = !note.pinned; pinSlot.replaceChildren(pin()); changed(); },
  });
  const pinSlot = h('div', {}, pin());

  let armed = false;
  const del = button(t('notes.delete'), { variant: 'danger', class: 'small' });
  del.addEventListener('click', async () => {
    if (!armed) { armed = true; del.textContent = t('notes.delete_confirm'); return; }
    gone = true;
    clearTimeout(timer);
    try {
      await store.remove(id);
    } catch (err) {
      gone = false;
      status.textContent = err.message;
    }
  });

  const custom = customEditor(KIND, note.custom, (next) => { note.custom = next; changed(); });
  root.append(h('div', { class: 'tw:flex tw:flex-col tw:gap-3' },
    h('div', { class: 'tw:flex tw:items-center tw:justify-between tw:gap-2' },
      iconButton('tabler/arrow-left', t('notes.back'), { class: 'tw:lg:hidden', onclick: () => { flush().then(back); } }),
      pinSlot),
    title,
    h('div', { class: 'field' }, h('label', { for: 'note-folder' }, t('notes.folder')), folderBox.node),
    field(t('notes.tags'), h('div', {}, tagSlot, editTags)),
    body.node,
    custom,
    status,
    h('div', {}, del)));

  return {
    flush,
    stop() { flush(); },
  };
}
