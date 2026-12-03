import { useEffect, useState } from 'react';
import { PLAN } from '/js/content.js';
import * as store from '/js/store.js';

/** One block of a chapter, as the workbook data holds it. */
export interface Block {
  t: string;
  x?: string;
  id?: string;
  tone?: string;
  head?: string;
  good?: boolean;
  label?: string;
  why?: string;
}
/** One chapter: a reading or a worksheet. */
export interface Unit {
  id: string;
  part: string;
  number: string;
  title: string;
  kind: 'reading' | 'worksheet';
  reference?: boolean;
  blocks: Block[];
  checks?: string[];
  examples?: Block[];
}
/** The whole workbook. */
export interface Book {
  version: string;
  units: Unit[];
}
/** Sitting size: the owner's choice in the workbook settings. */
export type Size = 'small' | 'medium' | 'large';
/** Prompts per sitting for each size. */
export const SIZES: Record<Size, number> = { small: 2, medium: 4, large: 8 };
/** Words per reading sitting. */
export const READING_WORDS = 600;
/** One sitting: a run of whole sections of a chapter. */
export interface SittingPlan {
  unit: string;
  n: number;
  total: number;
  from: number;
  to: number;
  prompts: string[];
  heads: number[];
}

let bookPromise: Promise<Book> | null = null;

/** Loads the workbook once per page (memory only, never stored in the browser). Rejects with message 'missing' on a 404. */
export function loadBook(): Promise<Book> {
  if (!bookPromise) {
    bookPromise = (store.api('GET', '/api/workbook') as Promise<Book>).catch((err: Error) => {
      bookPromise = null;
      throw new Error(/No workbook/.test(err.message) ? 'missing' : 'failed');
    });
  }
  return bookPromise;
}

/** The workbook for a screen: { book, error } with error '' | 'missing' | 'failed'. */
export function useBook(): { book: Book | null; error: '' | 'missing' | 'failed' } {
  const [state, setState] = useState<{ book: Book | null; error: '' | 'missing' | 'failed' }>({ book: null, error: '' });
  useEffect(() => {
    let live = true;
    loadBook().then(
      (book) => live && setState({ book, error: '' }),
      (err: Error) => live && setState({ book: null, error: err.message === 'missing' ? 'missing' : 'failed' }),
    );
    return () => {
      live = false;
    };
  }, []);
  return state;
}

/** Words in a block's text. */
export const wordsOf = (b: Block) => String(b.x || '').split(/\s+/).filter(Boolean).length;

/** A unit cut into sittings (section 4 of the plan). Pure. */
export function splitUnit(u: Unit, size: number): SittingPlan[] {
  const blocks = u.blocks || [];
  const starts = blocks.map((b, i) => (b.t === 'h' && i > 0 ? i : -1)).filter((i) => i > 0);
  const bounds = [0, ...starts, blocks.length];
  const sections = bounds.slice(0, -1).map((from, k) => ({ from, to: bounds[k + 1] }));
  const reading = u.kind === 'reading';
  const limit = reading ? READING_WORDS : Math.max(1, size);
  const weigh = (s: { from: number; to: number }) =>
    blocks.slice(s.from, s.to).reduce((n, b) => n + (reading ? wordsOf(b) : b.t === 'prompt' ? 1 : 0), 0);
  const out: { from: number; to: number }[] = [];
  let cur: { from: number; to: number } | null = null;
  let load = 0;
  for (const s of sections) {
    if (!cur) {
      cur = { ...s };
      load = 0;
    } else cur.to = s.to;
    load += weigh(s);
    if (load >= limit) {
      out.push(cur);
      cur = null;
    }
  }
  // A trailing part with no prompt (or a short end of a reading) joins the last sitting.
  if (cur) {
    if (out.length && load < (reading ? READING_WORDS / 4 : 1)) out[out.length - 1].to = cur.to;
    else out.push(cur);
  }
  if (!out.length) out.push({ from: 0, to: blocks.length });
  return out.map((r, i) => ({
    unit: u.id,
    n: i + 1,
    total: out.length,
    from: r.from,
    to: r.to,
    prompts: blocks.slice(r.from, r.to).filter((b) => b.t === 'prompt').map((b) => String(b.id)),
    heads: [
      r.from,
      ...blocks
        .slice(r.from, r.to)
        .map((b, j) => (b.t === 'h' && r.from + j > r.from ? r.from + j : -1))
        .filter((j) => j > 0),
    ],
  }));
}

/** The item id of a chapter's workbook record. */
export const wbId = (unitId: string) => `wb:${unitId}`;

/** What the workbook keeps for one chapter. */
export interface WbData {
  answers: Record<string, string>;
  at: Record<string, string>;
  read: number[];
  checks: number[];
  skipped: string[];
}
/** The stored record for a chapter, with a default for every key. */
export function wbData(unitId: string): WbData {
  const d = (store.get(wbId(unitId))?.data || {}) as Partial<WbData>;
  return {
    answers: d.answers || {},
    at: d.at || {},
    read: d.read || [],
    checks: d.checks || [],
    skipped: d.skipped || [],
  };
}

/** The plan versions the plan units hold. */
export const PLAN_UNITS: Record<string, 'online' | 'contact'> = { D3: 'online', D4: 'contact' };

/** The My plan box a prompt shares, by order; null when the unit is not a plan unit or the counts differ. */
export function planKeyOf(u: Unit, promptId: string): string | null {
  const v = PLAN_UNITS[u.id];
  if (!v) return null;
  const prompts = u.blocks.filter((b) => b.t === 'prompt').map((b) => b.id);
  const boxes = ((PLAN as any)[v] || []).flatMap((s: any) => s.boxes) as { k: string }[];
  if (prompts.length !== boxes.length) return null;
  const i = prompts.indexOf(promptId);
  return i < 0 ? null : boxes[i].k;
}

/** The plan answer for a shared prompt, else the workbook answer. */
export function answerOf(u: Unit, promptId: string): string {
  const k = planKeyOf(u, promptId);
  if (k) return String(store.plan().answers?.[k] || '');
  return String(wbData(u.id).answers[promptId] || '');
}
/** True when a prompt has an answer. */
export const answered = (u: Unit, p: string) => !!answerOf(u, p).trim();

/** A sitting is finished when every section start is read and every prompt is answered or skipped. */
export function sittingDone(u: Unit, s: SittingPlan): boolean {
  const d = wbData(u.id);
  return s.heads.every((h) => d.read.includes(h)) && s.prompts.every((p) => answered(u, p) || d.skipped.includes(p));
}

/** True when Continue includes this unit: not reference (unless included); a plan unit only for the chosen version, or D3 when none is chosen. */
export function scheduled(u: Unit, includeRef: boolean): boolean {
  if (u.reference && !includeRef) return false;
  const v = PLAN_UNITS[u.id];
  if (v) {
    const chosen = store.plan().variant;
    return chosen ? chosen === v : u.id === 'D3';
  }
  return true;
}

/** The owner's sitting settings. */
export function wbSettings(): { size: Size; reference: boolean } {
  const s = store.settings();
  const size = s.wbSize as Size;
  return { size: size in SIZES ? size : 'medium', reference: s.wbReference === true };
}
/** Saves a change to the sitting settings. */
export async function saveWbSettings(patch: Partial<{ wbSize: Size; wbReference: boolean }>): Promise<void> {
  await store.save('settings', 'settings', { ...store.settings(), ...patch }, { silent: true });
}

// The memo is keyed by chapter and size so a screen redraw does not re-split every chapter.
const cuts = new WeakMap<Unit, Map<number, SittingPlan[]>>();
/** A chapter cut at the owner's sitting size. */
export function sittingsOf(u: Unit): SittingPlan[] {
  const size = SIZES[wbSettings().size];
  let bySize = cuts.get(u);
  if (!bySize) cuts.set(u, (bySize = new Map()));
  let out = bySize.get(size);
  if (!out) bySize.set(size, (out = splitUnit(u, size)));
  return out;
}

/** The first unfinished sitting in document order among scheduled units, or null. */
export function nextSitting(book: Book): { u: Unit; s: SittingPlan } | null {
  const ref = wbSettings().reference;
  for (const u of book.units) {
    if (!scheduled(u, ref)) continue;
    const s = sittingsOf(u).find((x) => !sittingDone(u, x));
    if (s) return { u, s };
  }
  return null;
}
/** The first unfinished sitting of one unit, else its first. */
export const firstOpen = (u: Unit) => sittingsOf(u).find((s) => !sittingDone(u, s)) || sittingsOf(u)[0];

// Writes take turns, so two quick changes to one chapter never overwrite each other.
let queue: Promise<unknown> = Promise.resolve();
const turn = <T>(fn: () => Promise<T>): Promise<T> => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
};
const saveWb = (u: Unit, patch: (d: WbData) => WbData) => turn(() => store.save('wb', wbId(u.id), patch(wbData(u.id)), { silent: true }));

/** Saves changed answers: shared prompts into plan.answers, the rest into wb:<unit> with their time. */
export async function saveAnswers(u: Unit, changes: Record<string, string>): Promise<void> {
  const shared: Record<string, string> = {};
  const own: Record<string, string> = {};
  for (const [id, v] of Object.entries(changes)) {
    const k = planKeyOf(u, id);
    if (k) shared[k] = v;
    else own[id] = v;
  }
  if (Object.keys(shared).length) {
    await turn(() => {
      const p = store.plan();
      return store.save('plan', 'plan', { ...p, answers: { ...p.answers, ...shared } }, { silent: true });
    });
  }
  if (Object.keys(own).length) {
    const now = new Date().toISOString();
    await saveWb(u, (d) => ({
      ...d,
      answers: { ...d.answers, ...own },
      at: { ...d.at, ...Object.fromEntries(Object.keys(own).map((k) => [k, now])) },
    }));
  }
}

/** Marks a prompt skipped, or not. */
export async function setSkipped(u: Unit, promptId: string, on: boolean): Promise<void> {
  await saveWb(u, (d) => ({
    ...d,
    skipped: on ? Array.from(new Set([...d.skipped, promptId])) : d.skipped.filter((p) => p !== promptId),
  }));
}
/** Adds a sitting's section starts to the read list. */
export async function markRead(u: Unit, s: SittingPlan): Promise<void> {
  await saveWb(u, (d) => ({ ...d, read: Array.from(new Set([...d.read, ...s.heads])).sort((a, b) => a - b) }));
}
/** Ticks or unticks a final check. */
export async function setCheck(u: Unit, index: number, on: boolean): Promise<void> {
  await saveWb(u, (d) => ({
    ...d,
    checks: on ? Array.from(new Set([...d.checks, index])).sort((a, b) => a - b) : d.checks.filter((c) => c !== index),
  }));
}

/** Prompts answered or skipped, of all prompts in a chapter. */
export function unitCounts(u: Unit): { done: number; total: number } {
  const d = wbData(u.id);
  const ids = u.blocks.filter((b) => b.t === 'prompt').map((b) => String(b.id));
  return { done: ids.filter((p) => answered(u, p) || d.skipped.includes(p)).length, total: ids.length };
}
