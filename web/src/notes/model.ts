// The data half of the Notes screen, ported from static/js/views/notes.js.
import { uid } from '/js/core.js';
import * as lkp from '/js/lkp.js';
import * as store from '/js/store.js';
import { plainText } from '../xo/markdown';

/** Item kind of a note. */
export const KIND = 'note';

/** One note, as { id, ...payload } with every field present. */
export interface Note {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  folder: string;
  tags: string[];
  custom: Record<string, unknown>;
  created: string;
  updated: string;
}

/** Every note, pinned first, then the most recently changed (port of allNotes, notes.js:35-39). */
export function allNotes(): Note[] {
  return store
    .byKind(KIND)
    .map(
      (i): Note => ({
        id: i.id,
        title: '',
        body: '',
        pinned: false,
        folder: '',
        tags: [],
        custom: {},
        created: '',
        updated: '',
        ...i.data,
      }),
    )
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || String(b.updated).localeCompare(String(a.updated)));
}

/** Saves a new empty note in folder and returns its id. */
export async function createNote(folder = ''): Promise<string> {
  const id = `${KIND}:${uid()}`;
  const now = new Date().toISOString();
  await store.save(KIND, id, { title: '', body: '', pinned: false, folder, tags: [], custom: {}, created: now, updated: now });
  return id;
}

/** A folder path with stray slashes and spaces removed. */
export const cleanFolder = (v: unknown): string =>
  String(v || '')
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean)
    .join('/');

/** Every folder path in use, with each parent path, by name. */
export function folderPaths(notes: Note[]): string[] {
  const set = new Set<string>();
  for (const n of notes) {
    const parts = cleanFolder(n.folder).split('/').filter(Boolean);
    parts.forEach((_, i) => set.add(parts.slice(0, i + 1).join('/')));
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** The shared tag list (the same one tasks use). */
export const TAGS = 'task_tag';
/** The localStorage key of the tag filter, shared with the current app. */
export const TAGS_KEY = 'xo-notes-tags';

/** The tag filter kept in this browser (shared with the current app). */
export function loadTagFilter(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(TAGS_KEY) || '[]');
    return new Set(Array.isArray(v) ? v : []);
  } catch {
    return new Set();
  }
}

/** Keeps the tag filter in this browser. */
export function saveTagFilter(s: Set<string>): void {
  try {
    localStorage.setItem(TAGS_KEY, JSON.stringify([...s]));
  } catch {
    // Storage is unavailable: the filter lasts until the page closes.
  }
}

/** The route of one note. */
export const noteHref = (id: string): string => `#/notes/${id}`;

/** Title, plain body and tag names in lower case, for the search box. */
export function hayOf(n: Note): string {
  return `${n.title}\n${plainText(n.body)}\n${n.tags.map((id) => lkp.label(TAGS, id)).join(' ')}`.toLowerCase();
}

/** The ids of the notes a body links to, in order, once each. */
export const linksIn = (body: string): string[] => [
  ...new Set([...String(body || '').matchAll(/\]\(#\/notes\/(note:[^)\s]+)\)/g)].map((m) => m[1])),
];

/** The notes that link to id. */
export const backlinks = (id: string, notes: Note[] = allNotes()): Note[] =>
  notes.filter((n) => n.id !== id && linksIn(n.body).includes(id));

/** Renames a folder (and the folders under it) on every note in it, one silent save each. Returns the new path, or null when the name is empty. */
export async function renameFolder(path: string, name: string): Promise<string | null> {
  const next = cleanFolder(name);
  if (!next) return null;
  const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
  const to = `${parent}${next}`;
  if (to === path) return to;
  for (const n of allNotes()) {
    const f = cleanFolder(n.folder);
    if (f !== path && !f.startsWith(`${path}/`)) continue;
    await store.save(KIND, n.id, { ...store.get(n.id)?.data, folder: `${to}${f.slice(path.length)}` }, { silent: true });
  }
  return to;
}
