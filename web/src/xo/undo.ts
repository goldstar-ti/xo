import { useSyncExternalStore } from 'react';
import * as store from '/js/store.js';
import { t } from './text';
import { notify } from '../ui';

/** One item's payload before and after a step; null when the item did not exist. */
export interface UndoChange { id: string; kind: string; day: string | null; before: unknown; after: unknown }
/** One step: the words for the toast and every item it changed. */
export interface UndoEntry { label: string; at: string; changes: UndoChange[] }
interface Stacks { undo: UndoEntry[]; redo: UndoEntry[] }
const KEY = 'xo-r-undo';
/** Steps kept per scope. */
export const MAX_STEPS = 30;
const MAX_AGE_MS = 14 * 86400000;
const MAX_CHARS = 1_000_000;

let rev = 0;
const subs = new Set<() => void>();
const emit = () => { rev += 1; subs.forEach((fn) => fn()); };
function read(): Record<string, Stacks> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
    const scopes = raw?.v === 1 && raw.scopes && typeof raw.scopes === 'object' ? raw.scopes : {};
    const cutoff = Date.now() - MAX_AGE_MS;
    const fresh = (list: unknown): UndoEntry[] => (Array.isArray(list) ? list : [])
      .filter((e) => e && Array.isArray(e.changes) && Date.parse(e.at) >= cutoff).slice(-MAX_STEPS);
    return Object.fromEntries(Object.entries(scopes).map(([k, s]: [string, any]) => [k, { undo: fresh(s?.undo), redo: fresh(s?.redo) }]));
  } catch { return {}; }
}
let state = read();
function write(): void {
  let json = JSON.stringify({ v: 1, scopes: state });
  while (json.length > MAX_CHARS) {
    // The oldest step anywhere goes first, Redo before Undo.
    const all = Object.values(state).flatMap((s) => [...s.redo.map((e) => ({ s, e, list: s.redo })), ...s.undo.map((e) => ({ s, e, list: s.undo }))]);
    if (!all.length) break;
    const oldest = all.reduce((a, b) => (a.e.at <= b.e.at ? a : b));
    oldest.list.splice(oldest.list.indexOf(oldest.e), 1);
    json = JSON.stringify({ v: 1, scopes: state });
  }
  try { localStorage.setItem(KEY, json); } catch { /* storage full or blocked: the steps work until a reload */ }
}
window.addEventListener('storage', (e) => { if (e.key === KEY) { state = read(); emit(); } });
const stacks = (scope: string): Stacks => (state[scope] ||= { undo: [], redo: [] });

/** JSON with object keys sorted, so a payload compares equal after the database reorders its keys. */
export function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as any)[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}
/** The item as it is now, as an undo side: { kind, day, data } or null. */
export function snapshot(id: string): { kind: string; day: string | null; data: unknown } | null {
  const it = store.get(id);
  return it ? { kind: it.kind, day: it.day ?? null, data: structuredClone(it.data) } : null;
}
/** Adds a step to a scope and empties its Redo list. Changes that changed nothing are left out; an empty step is not kept. */
export function record(scope: string, label: string, changes: UndoChange[]): void {
  const real = changes.filter((c) => canon(c.before) !== canon(c.after));
  if (!real.length) return;
  const s = stacks(scope);
  s.undo.push({ label, at: new Date().toISOString(), changes: real });
  if (s.undo.length > MAX_STEPS) s.undo.splice(0, s.undo.length - MAX_STEPS);
  s.redo = [];
  write();
  emit();
}
/** Runs fn and records each listed item before and after as one step. kinds names the kind of an item fn creates. */
export async function tracked(scope: string, label: string, ids: string[], fn: () => Promise<unknown>, kinds: Record<string, string> = {}): Promise<void> {
  const before = new Map(ids.map((id) => [id, snapshot(id)]));
  await fn();
  record(scope, label, ids.flatMap((id) => {
    const b = before.get(id) ?? null;
    const a = snapshot(id);
    const kind = a?.kind || b?.kind || kinds[id];
    return kind ? [{ id, kind, day: a?.day ?? b?.day ?? null, before: b ? b.data : null, after: a ? a.data : null }] : [];
  }));
}
async function apply(entry: UndoEntry, to: 'before' | 'after'): Promise<boolean> {
  const from = to === 'before' ? 'after' : 'before';
  // Every item must still be as the step left it; otherwise nothing is written.
  if (entry.changes.some((c) => canon(store.get(c.id)?.data ?? null) !== canon(c[from]))) return false;
  for (const c of entry.changes) {
    const v = c[to];
    if (v === null || v === undefined) { if (store.get(c.id)) await store.remove(c.id); }
    else await store.save(c.kind, c.id, v, { day: c.day, silent: true });
  }
  return true;
}
export type UndoResult = 'done' | 'none' | 'conflict';
async function travel(scope: string, dir: 'undo' | 'redo'): Promise<{ result: UndoResult; entry?: UndoEntry }> {
  const s = stacks(scope);
  const entry = (dir === 'undo' ? s.undo : s.redo).pop();
  if (!entry) return { result: 'none' };
  try {
    const ok = await apply(entry, dir === 'undo' ? 'before' : 'after');
    if (ok) (dir === 'undo' ? s.redo : s.undo).push(entry);
    return { result: ok ? 'done' : 'conflict', entry };
  } catch (err) {
    (dir === 'undo' ? s.undo : s.redo).push(entry);
    throw err;
  } finally { write(); emit(); }
}
/** Undoes the newest step of a scope. */
export const undo = (scope: string) => travel(scope, 'undo');
/** Redoes the step Undo last took back. */
export const redo = (scope: string) => travel(scope, 'redo');
/** The newest step Undo would take back, if any. */
export const peek = (scope: string): UndoEntry | undefined => state[scope]?.undo.at(-1);
/** Forgets every step on this device (sign-out). */
export function clearUndo(): void { state = {}; try { localStorage.removeItem(KEY); } catch { /* blocked */ } emit(); }
const subscribe = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
/** Whether a scope can undo or redo now, kept current. */
export function useUndo(scope: string): { canUndo: boolean; canRedo: boolean } {
  useSyncExternalStore(subscribe, () => rev);
  return { canUndo: !!state[scope]?.undo.length, canRedo: !!state[scope]?.redo.length };
}
/** The toast after Undo or Redo ran. */
export function sayResult(dir: 'undo' | 'redo', r: { result: UndoResult; entry?: UndoEntry }): void {
  if (r.result === 'done') notify(t(dir === 'undo' ? 'common.r.undone' : 'common.r.redone', { what: r.entry!.label }), { kind: 'done', cat: 'saved' });
  else if (r.result === 'conflict') notify(t('common.r.undo_conflict'), { kind: 'warn', cat: 'saved' });
  else notify(t(dir === 'undo' ? 'common.r.nothing_to_undo' : 'common.r.nothing_to_redo'), { cat: 'saved' });
}
/** A toast with an Undo button for the newest step of a scope. */
export function notifyUndo(scope: string, text: string): void {
  notify(text, { kind: 'done', cat: 'saved', action: { label: t('common.r.undo'), onClick: () => { undo(scope).then((r) => sayResult('undo', r)).catch((err: Error) => notify(err.message, { kind: 'bad' })); } } });
}
