import { useEffect, useState, type ComponentType } from 'react';
import { DEFAULT_ICONS, iconFor } from '/js/icons.js';
import { moduleOfWidget } from '/js/modules.js';
import { WIDGET_META } from '/js/widget-meta.js';

/** One option of a widget, shown in its Options form. */
export interface WidgetOpt {
  k: string;
  type: 'bool' | 'choice' | 'list';
  def: unknown;
  values?: string[];
  label?: string;
  clean?: (v: unknown) => unknown;
  hidden?: boolean;
}
/** What a widget body and its tools receive. */
export interface WidgetCtx {
  id: string;
  type: string;
  canvasId: string | null;
  opts: Record<string, any>;
  setOpts: (patch: Record<string, unknown>, label: string) => void;
}
/** A button a widget adds to its title bar. */
export interface WidgetTool { key: string; ico: string; label: string; run: (anchor?: HTMLElement) => void; pressed?: boolean }
/** A widget in the registry. */
export interface WidgetDef {
  id: string;
  title: string;
  icon: string;
  group: string;
  w: number;
  h: number;
  tick?: 'minute' | 'second';
  opts?: WidgetOpt[];
  tools?: (ctx: WidgetCtx) => WidgetTool[];
  Body: ComponentType<{ ctx: WidgetCtx }>;
}

/** Every widget XOR can draw, by registry id. Fill it by importing ./widgets. */
export const WIDGETS: Record<string, WidgetDef> = {};

const META = new Map<string, string>(WIDGET_META.map((m) => [m.id, m.icon]));

/** Adds a widget. The title defaults to canvas.widgets.<id>; the icon comes from WIDGET_META, then the module's icon. */
export function registerWidget(
  def: Omit<WidgetDef, 'icon' | 'group' | 'title'> & Partial<Pick<WidgetDef, 'icon' | 'group' | 'title'>>,
): void {
  WIDGETS[def.id] = {
    ...def,
    title: def.title || `canvas.widgets.${def.id}`,
    icon: def.icon || META.get(def.id) || DEFAULT_ICONS[moduleOfWidget(def.id) as string] || 'tabler/layout-grid',
    group: def.group || 'other',
  };
}

/** The registry id of a placed id: bills:2 is bills. */
export const typeOf = (id: string): string => String(id).split(':')[0];

/** The icon a placed widget shows: the owner's override for its type, else the registry's. */
export const widgetIcon = (id: string): string => iconFor(`w:${typeOf(id)}`, WIDGETS[typeOf(id)]?.icon || 'tabler/layout-grid');

/** The choices of a widget's own look (Options, Look of this widget). */
export const WLOOK_CHOICES: Record<string, string[]> = {
  chrome: ['card', 'outline', 'flat', 'stripe'],
  head: ['full', 'slim', 'none'],
  font: ['head', 'body', 'num'],
  inner: ['show', 'hide'],
};

/** A widget's own look: only the keys that are set and valid. */
export function cleanWidgetLook(raw: unknown): Record<string, any> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r: any = raw;
  const out: Record<string, any> = {};
  if (typeof r.bg === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(r.bg.trim())) out.bg = r.bg.trim().toLowerCase();
  const int = (v: unknown, max: number) => {
    const n = Number(v);
    return v !== '' && v != null && Number.isFinite(n) ? Math.min(max, Math.max(0, Math.round(n))) : null;
  };
  const op = int(r.op, 100);
  if (op !== null && op !== 100) out.op = op;
  const blur = int(r.blur, 120);
  if (blur) out.blur = blur;
  for (const [k, list] of Object.entries(WLOOK_CHOICES)) if (list.includes(r[k])) out[k] = r[k];
  return Object.keys(out).length ? out : undefined;
}

/** The options a stored widget may carry: known keys with valid values only, plus a trimmed `title`. */
export function cleanOpts(type: string, raw: unknown): Record<string, any> {
  const r: any = raw && typeof raw === 'object' ? raw : {};
  const out: Record<string, any> = {};
  const title = typeof r.title === 'string' ? r.title.trim().slice(0, 60) : '';
  if (title) out.title = title;
  const lk = cleanWidgetLook(r.look);
  if (lk) out.look = lk;
  for (const o of WIDGETS[type]?.opts || []) {
    if (!(o.k in r)) continue;
    if (o.type === 'bool') { if (typeof r[o.k] === 'boolean') out[o.k] = r[o.k]; }
    else if (o.type === 'list') { const v = o.clean?.(r[o.k]); if (v) out[o.k] = v; }
    else if (typeof r[o.k] === 'string' && (o.values || []).includes(r[o.k])) out[o.k] = r[o.k];
  }
  return out;
}

/** A widget's options with defaults filled in, each cleaned: what a widget reads as ctx.opts. */
export function optsFor(type: string, raw: Record<string, unknown> | undefined): Record<string, any> {
  const out: Record<string, any> = {};
  for (const o of WIDGETS[type]?.opts || []) out[o.k] = o.def;
  return { ...out, ...cleanOpts(type, raw) };
}

/** Redraws the caller every minute, or every second, while the page is visible. */
export function useTick(every: 'minute' | 'second' = 'minute'): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') setN((x) => x + 1); }, every === 'second' ? 1000 : 60000);
    return () => window.clearInterval(id);
  }, [every]);
  return n;
}
