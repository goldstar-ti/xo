// Per-device layouts for screens built as grids of cards (ScreenGrid), kept in localStorage.
import { useSyncExternalStore } from 'react';
import type { Geo } from '../canvas/model';

/** One screen's saved layout. */
export interface ScreenLayout {
  items: Record<string, Geo>;
  pinned: Record<string, true>;
  hidden: string[];
}

const KEY = 'xo-screen-grid';
const listeners = new Set<() => void>();
const cache = new Map<string, { raw: string | null; layout: ScreenLayout | null }>();

const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n);

function clean(raw: unknown): ScreenLayout | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<ScreenLayout>;
  const items: Record<string, Geo> = {};
  for (const [id, g] of Object.entries(r.items && typeof r.items === 'object' ? r.items : {})) {
    const o = g as Geo;
    if (o && num(o.x) && num(o.y) && num(o.w) && num(o.h)) items[id] = { x: o.x, y: o.y, w: o.w, h: o.h };
  }
  const pinned: Record<string, true> = {};
  for (const id of Object.keys(r.pinned && typeof r.pinned === 'object' ? r.pinned : {})) pinned[id] = true;
  const hidden = Array.isArray(r.hidden) ? r.hidden.filter((x): x is string => typeof x === 'string') : [];
  return { items, pinned, hidden };
}

function readAll(): { raw: string | null; screens: Record<string, unknown> } {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
    const data = raw ? JSON.parse(raw) : null;
    if (data && data.v === 1 && data.screens && typeof data.screens === 'object') return { raw, screens: data.screens };
  } catch {
    /* Bad data reads as no layout. */
  }
  return { raw, screens: {} };
}

/** The saved layout of a screen, or null for the default one. The same object is returned until the stored text changes. */
export function readLayout(screen: string): ScreenLayout | null {
  const { raw, screens } = readAll();
  const hit = cache.get(screen);
  if (hit && hit.raw === raw) return hit.layout;
  const layout = clean(screens[screen]);
  cache.set(screen, { raw, layout });
  return layout;
}

function put(screens: Record<string, unknown>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: 1, screens }));
  } catch {
    /* Storage full or blocked: the layout stays as it was. */
  }
  listeners.forEach((fn) => fn());
}

/** Saves a screen's layout on this device. */
export function writeLayout(screen: string, layout: ScreenLayout): void {
  put({ ...readAll().screens, [screen]: layout });
}

/** Forgets a screen's layout, so it returns to the default. */
export function resetLayout(screen: string): void {
  const { screens } = readAll();
  delete screens[screen];
  put(screens);
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener('storage', fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('storage', fn);
  };
};

/** A screen's saved layout, redrawn when it changes here or in another tab. */
export function useLayout(screen: string): ScreenLayout | null {
  return useSyncExternalStore(subscribe, () => readLayout(screen));
}
