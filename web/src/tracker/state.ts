import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as store from '/js/store.js';
import * as M from '/js/tracker/model.js';
import { onNobbie } from '/js/tracker/nobbie.js';
import { notify } from '../ui';
import { t } from '../xo/text';

/** The views of the Tracker, in tab order. */
export const TABS = ['list', 'board', 'needs-test', 'handover', 'pivot', 'history', 'activity'] as const;
/** One view of the Tracker. */
export type Tab = (typeof TABS)[number];
/** How the list is sorted. */
export interface Sort { key: string; dir: 1 | -1 }
/** What the screen keeps per device in localStorage `xo-tracker` (the same shape the current app uses). */
interface Saved { project?: string; tab?: string; filters?: M.TrackerFilters; sort?: Sort }

const KEY = 'xo-tracker';
const DEFAULT_SORT: Sort = { key: 'updated', dir: -1 };

function readState(): Saved {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
}
/** Keeps the project, view, filters and sort on this device. */
export function saveState(s: Saved): void {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* per-device convenience only */ }
}

/** What the views read: the project, view, filters, sort, open item and ticked rows. */
export interface TrackerUi {
  project: string;
  tab: Tab;
  filters: M.TrackerFilters;
  sort: Sort;
  selected: string | null;
  checked: Set<string>;
  /** Ids in the list's current order, for j and k. */
  order: string[];
}

/** A dialog the Tracker can have open: New project, New item or Project settings. */
export type Ask = { kind: 'project' } | { kind: 'item'; project: string } | { kind: 'settings'; project: string };

/** What the views call. */
export interface Ctx {
  ui: TrackerUi;
  /** Changes whenever the store or NOBBIE's copy changes, so memos can depend on it. */
  rev: number;
  embedded: boolean;
  /** The dialog that is open, if any. */
  dialog: Ask | null;
  /** Opens a dialog (or closes it with null). */
  ask: (d: Ask | null) => void;
  select: (id: string | null, opts?: { focus?: boolean }) => void;
  newItem: () => void;
  setTab: (tab: Tab) => void;
  setProject: (id: string) => void;
  setFilters: (next: M.TrackerFilters | ((f: M.TrackerFilters) => M.TrackerFilters)) => void;
  setSort: (s: Sort) => void;
  setChecked: (next: Set<string>) => void;
  setOrder: (ids: string[]) => void;
  /** The open item's id right now, even before the next render (a key pressed straight after another sees it). */
  current: () => string | null;
  /** Redraws from the store (state is already live, so this only bumps the revision). */
  redraw: () => void;
}

// LATER: R8h replaces this with useEmbedded().embedded from web/src/canvas/embed.ts.
const embedded = false;

function useNobbieRev(): number {
  const rev = useRef(0);
  const sub = useCallback((fn: () => void) => onNobbie(() => { rev.current += 1; fn(); }), []);
  return useSyncExternalStore(sub, () => rev.current);
}

/** The Tracker's state, kept per device. refParam is the `#/tracker/<REF>` part of the address. */
export function useTracker(refParam: string | undefined): Ctx {
  const sv = useSyncExternalStore(store.watch, store.version);
  const nb = useNobbieRev();
  const rev = sv * 1000 + nb;
  const [saved] = useState(readState);
  const [project, setProjectState] = useState(saved.project || 'all');
  const [tab, setTabState] = useState<Tab>(TABS.includes(saved.tab as Tab) ? (saved.tab as Tab) : 'list');
  const [filters, setFiltersState] = useState<M.TrackerFilters>(saved.filters || { open: true });
  const [sort, setSortState] = useState<Sort>(saved.sort || DEFAULT_SORT);
  const [checked, setCheckedState] = useState<Set<string>>(() => new Set());
  const [local, setLocal] = useState<string | null>(null);
  const [dialog, ask] = useState<Ask | null>(null);
  const [, bump] = useState(0);
  const orderRef = useRef<string[]>([]);
  const selRef = useRef<string | null>(null);

  const opened = useMemo(() => {
    let id: string | null = null;
    if (embedded) id = local && M.item(local) ? local : null;
    else if (refParam) id = M.byRef(decodeURIComponent(refParam))?.id ?? null;
    return id;
  }, [refParam, local, rev]); // eslint-disable-line react-hooks/exhaustive-deps
  selRef.current = opened;
  const openedProject = opened ? M.item(opened)?.project : undefined;

  // The project shown follows an opened item, and falls back to All when the project is gone.
  const shown = project !== 'all' && !M.project(project) ? 'all' : project;
  useEffect(() => {
    if (openedProject && shown !== 'all' && shown !== openedProject) setProjectState(openedProject);
  }, [openedProject]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    saveState({ project: shown, tab, filters, sort });
  }, [shown, tab, filters, sort]);

  const ui = useMemo<TrackerUi>(
    () => ({
      project: shown, tab, filters, sort, selected: opened, checked,
      get order() { return orderRef.current; },
      set order(ids: string[]) { orderRef.current = ids; },
    }),
    [shown, tab, filters, sort, opened, checked],
  );

  const setProject = useCallback((id: string) => { setProjectState(id); setCheckedState(new Set()); }, []);
  const select = useCallback((id: string | null, opts?: { focus?: boolean }) => {
    const it = id ? M.item(id) : null;
    selRef.current = it ? it.id : null;
    if (embedded) setLocal(it ? it.id : null);
    else {
      const target = it ? `#/tracker/${M.ref(it)}` : '#/tracker';
      if (location.hash !== target) location.replace(target);
    }
    if (opts?.focus) requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-focus="title"]')?.focus()));
  }, []);
  const newItem = useCallback(() => {
    const own = M.projects().filter((p) => !p.readOnly);
    const projectId = own.some((p) => p.id === shown) ? shown : own[0]?.id;
    if (!projectId) { notify(t('tracker.no_projects')); return; }
    ask({ kind: 'item', project: projectId });
  }, [shown]);

  return {
    ui, rev, embedded, dialog, ask, select, newItem,
    setTab: setTabState,
    setProject,
    setFilters: setFiltersState,
    setSort: setSortState,
    setChecked: setCheckedState,
    setOrder: (ids) => { orderRef.current = ids; },
    current: () => selRef.current,
    redraw: () => bump((n) => n + 1),
  };
}
