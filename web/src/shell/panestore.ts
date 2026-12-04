import { useSyncExternalStore, type ReactNode } from 'react';

/** What a caller gives openTab(): a key (a tab with the same key is reused), the label, and what to draw in the body. */
export interface PaneTabSpec {
  key: string;
  title: string;
  icon?: string;
  /** `page` is a screen (Settings, Appearance, a check-in, the messages); `form` is an add or edit form. Default `form`. */
  kind?: 'page' | 'form';
  render: () => ReactNode;
}
/** An open tab. */
export interface PaneTab {
  key: string;
  title: string;
  icon: string;
  kind: 'page' | 'form';
  render: () => ReactNode;
}
/** A pinned page: an icon button in the pane's head that opens (or brings forward) its tab. */
export interface Pin { key: string; icon: string }
/** The pane as the components read it. A new object each time something changes. */
export interface PaneState {
  tabs: PaneTab[];
  active: string | null;
  min: boolean;
  max: boolean;
  /** Width in rem, or null for the stylesheet's default. */
  width: number | null;
  pins: Pin[];
  /** True when the pane is in use: a wide window and this device has not switched it off. */
  on: boolean;
}

const WIDE = window.matchMedia('(min-width: 60rem)');
/** Most tabs open at once. */
export const MAX_TABS = 12;
const KEY = 'xo-pane';
/** Narrowest and widest the pane goes, in rem. */
export const WIDTH_RANGE: [number, number] = [18, 90];
/** The pinned pages a device starts with. */
export const PIN_DEFAULT: Pin[] = [
  { key: 'page:settings', icon: 'tabler/settings' },
  { key: 'page:appearance', icon: 'tabler/palette' },
];

type Saved = { width?: number; min?: boolean; off?: boolean; pinned?: Pin[] };
const saved = (): Saved => {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
};
const keep = (v: Saved): void => {
  try { localStorage.setItem(KEY, JSON.stringify({ ...saved(), ...v })); } catch { /* storage off: the choice is not kept */ }
};

let tabs: PaneTab[] = [];
let active: string | null = null;
let max = false; // not saved: the pane always starts at its normal size
const pinNames: Record<string, string> = {};
let launcher: ((key: string) => void) | null = null;
const subs = new Set<() => void>();

const build = (): PaneState => {
  const s = saved();
  const w = Number(s.width);
  return {
    tabs,
    active,
    min: !!s.min,
    max,
    width: w >= WIDTH_RANGE[0] && w <= WIDTH_RANGE[1] ? w : null,
    pins: Array.isArray(s.pinned) ? s.pinned : PIN_DEFAULT,
    on: WIDE.matches && !s.off,
  };
};
let snap: PaneState = build();
const emit = (): void => {
  snap = build();
  subs.forEach((fn) => fn());
};
WIDE.addEventListener('change', emit);

const subscribe = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };

/** The pane's state, kept current. */
export function usePane(): PaneState {
  return useSyncExternalStore(subscribe, () => snap);
}

/** True when the pane is in use: a wide window and this device has not set { off: true } in xo-pane. */
export const paneOn = (): boolean => WIDE.matches && !saved().off;

/** The icon on a tab by key for the known pages, a pencil for forms and a page for anything else. */
export function defaultIcon(key = '', kind: 'page' | 'form' = 'form'): string {
  const k = String(key).replace(/^page:/, '');
  if (k === 'look' || k === 'appearance') return 'tabler/palette';
  if (k === 'plan-card') return 'tabler/lifebuoy';
  if (k === 'settings') return 'tabler/settings';
  if (k === 'notices') return 'tabler/bell';
  if (k.startsWith('checkin')) return 'tabler/heart';
  return kind === 'page' ? 'tabler/file' : 'tabler/pencil';
}

/** Only pages that can be opened again from their key can be pinned; a form tab holds an unsaved edit. */
export const pinnable = (key: string): boolean => /^page:/.test(String(key)) || key === 'notices';

/** The label a pinned page shows before it is open. */
export const pinTitle = (key: string): string => tabs.find((x) => x.key === key)?.title || pinNames[key] || String(key).replace(/^page:/, '');

/** Gives the pane the function that opens a pinned page from its key (Pane.tsx knows the screens). */
export function setLauncher(fn: (key: string) => void): void { launcher = fn; }
/** Opens a pinned page that is not open yet. */
export const launch = (key: string): void => launcher?.(key);

/**
 * Opens a tab, or redraws and brings forward the one with the same key. Opening a tab brings the pane back from its strip.
 * Returns a handle with close().
 */
export function openTab(spec: PaneTabSpec): { close: () => void } {
  const kind = spec.kind ?? 'form';
  const tab: PaneTab = { key: spec.key, title: spec.title, icon: spec.icon || defaultIcon(spec.key, kind), kind, render: spec.render };
  pinNames[tab.key] = tab.title;
  const at = tabs.findIndex((x) => x.key === tab.key);
  tabs = at >= 0 ? tabs.map((x, i) => (i === at ? tab : x)) : [...tabs, tab];
  while (tabs.length > MAX_TABS) {
    const drop = tabs.find((x) => x.kind === 'form' && x.key !== tab.key) || tabs.find((x) => x.key !== tab.key)!;
    tabs = tabs.filter((x) => x !== drop);
  }
  active = tab.key;
  max = false;
  keep({ min: false });
  emit();
  return { close: () => closeTab(tab.key) };
}

/** Closes a tab; the one beside it comes forward. */
export function closeTab(key: string): void {
  const i = tabs.findIndex((x) => x.key === key);
  if (i < 0) return;
  tabs = tabs.filter((x) => x.key !== key);
  if (active === key) {
    active = tabs[Math.min(i, tabs.length - 1)]?.key ?? null;
    if (!active) max = false;
  }
  emit();
}

/** Brings a tab forward (and the pane back from its strip). Returns false when no such tab is open. */
export function showTab(key: string): boolean {
  if (!tabs.some((x) => x.key === key)) return false;
  active = key;
  if (max || saved().min) { max = false; keep({ min: false }); }
  emit();
  return true;
}

/** Shows the tab beside the one showing (step -1 or 1), wrapping round. */
export function cycleTab(step: number): void {
  if (!paneOn() || tabs.length < 2) return;
  const i = tabs.findIndex((x) => x.key === active);
  showTab(tabs[(i + step + tabs.length) % tabs.length].key);
}

/** Closes the tab that is showing. */
export function closeActiveTab(): void {
  if (paneOn() && active) closeTab(active);
}

/** Minimises the pane to its strip of tab icons (kept on this device), or restores it. Clears maximise. */
export function setMin(on: boolean): void {
  max = false;
  keep({ min: !!on });
  emit();
}

/** Maximises the pane over the main screen (not kept), or restores it. Clears minimise. */
export function setMax(on: boolean): void {
  max = !!on;
  if (max) keep({ min: false });
  emit();
}

/** Maximises the pane, or restores it. */
export const toggleMax = (): void => setMax(!max);

/** Restores the pane when it is minimised or maximised, and minimises it when it is open. */
export function togglePane(): void {
  if (!paneOn()) return;
  if (max) setMax(false);
  else setMin(!saved().min);
}

/** Sets the width in rem (kept on this device). */
export function setWidth(rem: number): number {
  const v = Math.min(WIDTH_RANGE[1], Math.max(WIDTH_RANGE[0], rem));
  keep({ width: v });
  emit();
  return v;
}

/** Pins or unpins a tab's page. */
export function togglePin(key: string): void {
  const tab = tabs.find((x) => x.key === key);
  if (!tab) return;
  const now = snap.pins;
  const next = now.some((p) => p.key === key) ? now.filter((p) => p.key !== key) : [...now, { key, icon: tab.icon }];
  pinNames[key] = tab.title;
  keep({ pinned: next });
  emit();
}

/** The tab whose body holds el, if any (a check-in closes its own tab when it finishes). */
export function tabOf(el: Element | null): PaneTab | undefined {
  const holder = el?.closest?.('[data-tab-key]') as HTMLElement | null;
  return holder ? tabs.find((x) => x.key === holder.dataset.tabKey) : undefined;
}
