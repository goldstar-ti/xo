import { VALUE_RE } from '/js/icons.js';
import { widgetOn } from '/js/modules.js';
import { t } from '../xo/text';
import { WIDGETS, cleanOpts, typeOf } from './registry';
import './widgets';

/** One widget's place and size on the 24-column board. */
export interface Geo { x: number; y: number; w: number; h: number }
/** How a canvas names itself in the helm and tabs. */
export interface CanvasLook {
  show: string;
  pattern: string;
  iconInk: string;
  iconBg: string;
  nameInk: string;
  nameBg: string;
  btnBg: string;
  bg: string;
}
/** A canvas as stored: item `canvas:<uuid>`. */
export interface Canvas {
  title: string;
  icon: string;
  order: number;
  items: Record<string, Partial<Geo>>;
  closed: Record<string, { w?: number; h?: number; opts?: Record<string, unknown> }>;
  rolled: Record<string, { h: number }>;
  opts: Record<string, Record<string, any>>;
  float: boolean;
  phone: { order: string[]; hidden: string[] };
  look: CanvasLook;
}

export const COLUMNS = 24;
export const CELL_PX = 28;
export const ROLLED_H = 2;
export const MIN_W = 2;
export const FIT_MAX_ROWS = 60;
export const SAVE_MS = 500;
export const ACTIVE_KEY = 'xo-canvas';
export const PANE_KEY = 'xo-canvas-pane';
export const MODE_KEY = 'xo-canvas-mode';
export const PHONE = '(max-width: 39.99rem)';
export const PLACED_RE = /^[a-z0-9-]{1,40}(:[0-9]{1,3})?$/;
export const MAX_COPIES = 99;

/** Starter layouts: widget types in reading order. */
export const STARTERS: Record<string, string[]> = {
  default: ['clock', 'next', 'line', 'dayline', 'three', 'coming', 'week', 'tasks-list', 'checkins-week',
    'money', 'month', 'diary-list', 'countdown', 'obligations-list', 'routine-list', 'history', 'launcher', 'plancard', 'nudge'],
};

export const BRIDGE_TRACKS = 12;
export const BRIDGE_MIN_PX = 3200;
export const BRIDGE_COLUMNS: { span: number; types: string[] }[] = [
  { span: 1, types: ['now', 'next', 'line', 'dayline', 'three', 'coming'] },
  { span: 2, types: ['tasks-list', 'quick'] },
  { span: 2, types: ['diary-list', 'month', 'week'] },
  { span: 1, types: ['routine-list', 'routine-week'] },
  { span: 1, types: ['next-court', 'obligations-list', 'reports'] },
  { span: 1, types: ['money', 'next-30', 'by-bill', 'bills-list', 'add-bill'] },
  { span: 1, types: ['checkins-week', 'yesterday-evening', 'weekly-checkin', 'four-weeks', 'last-28'] },
  { span: 1, types: ['plancard', 'write-next-box', 'boxes-to-write', 'in-my-own-words', 'who-to-call', 'nudge'] },
  { span: 2, types: ['scratch', 'timer', 'notes'] },
];
STARTERS.bridge = BRIDGE_COLUMNS.flatMap((col) => col.types);

/** A starter placement: the registry type, its place and its size. */
export interface Placement extends Geo { id: string; type: string }

function bridgeColumns(): Placement[] {
  const out: Placement[] = [];
  const unit = COLUMNS / BRIDGE_TRACKS;
  let x = 0;
  for (const col of BRIDGE_COLUMNS) {
    let y = 0;
    for (const type of col.types) {
      const def = WIDGETS[type];
      if (!def || !widgetOn(type)) continue;
      out.push({ id: type, type, x, y, w: col.span * unit, h: def.h });
      y += def.h;
    }
    if (y) x += col.span * unit;
  }
  return out;
}

/** Places a starter layout in tracks to suit the board's width in rem (six tracks on a 5K screen, two on a small laptop). */
export function starter(widthRem: number, name = 'default', widthPx = widthRem * 16): Placement[] {
  if (name === 'bridge' && widthPx >= BRIDGE_MIN_PX) return bridgeColumns();
  const tracks = widthRem >= 160 ? 6 : widthRem >= 120 ? 4 : widthRem >= 80 ? 3 : 2;
  const tw = Math.floor(COLUMNS / tracks);
  const tops: number[] = Array(tracks).fill(0);
  const out: Placement[] = [];
  for (const type of STARTERS[name] || STARTERS.default) {
    const def = WIDGETS[type];
    if (!def || !widgetOn(type)) continue;
    const span = Math.min(def.w > 12 ? 2 : 1, tracks >= 4 ? 2 : 1);
    let best = 0;
    let bestTop = Infinity;
    for (let i = 0; i + span <= tracks; i++) {
      const top = Math.max(...tops.slice(i, i + span));
      if (top < bestTop) { bestTop = top; best = i; }
    }
    out.push({ id: type, type, x: best * tw, y: bestTop, w: tw * span, h: def.h });
    for (let i = best; i < best + span; i++) tops[i] = bestTop + def.h;
  }
  return out;
}

/** An empty canvas. */
export const blank = (title: string, order: number, icon = ''): Canvas => ({
  title, icon, order, items: {}, closed: {}, rolled: {}, opts: {}, float: false, phone: { order: [], hidden: [] },
  look: cleanLook(undefined),
});

/** Per-widget options, kept only for placed ids that are well formed, each cleaned for its widget type. */
export function cleanOptsMap(raw: unknown): Record<string, Record<string, any>> {
  const out: Record<string, Record<string, any>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, o] of Object.entries(raw)) {
    if (!PLACED_RE.test(id)) continue;
    const kept = cleanOpts(typeOf(id), o);
    if (Object.keys(kept).length) out[id] = kept;
  }
  return out;
}

/** The first free placed id for a widget type on a canvas: `bills`, then `bills:2`, `bills:3`. */
export function freeId(c: Canvas, type: string): string | null {
  if (!c.items[type]) return type;
  for (let n = 2; n <= MAX_COPIES; n++) if (!c.items[`${type}:${n}`]) return `${type}:${n}`;
  return null;
}

/** Replaces a canvas's widgets with a starter layout. */
export function fillStarter(c: Canvas, widthRem: number, name = 'default', widthPx = widthRem * 16): void {
  Object.assign(c, { items: {}, closed: {}, rolled: {}, opts: {}, phone: { order: [], hidden: [] } });
  for (const g of starter(widthRem, name, widthPx)) c.items[g.id] = { x: g.x, y: g.y, w: g.w, h: g.h };
}

/** Placed ids for the phone's order and hidden lists: well formed and unique. */
export function cleanIds(list: unknown): string[] {
  const out: string[] = [];
  for (const id of Array.isArray(list) ? list : []) if (typeof id === 'string' && PLACED_RE.test(id) && !out.includes(id)) out.push(id);
  return out.slice(0, 200);
}
const cleanPhone = (raw: any) => ({ order: cleanIds(raw?.order), hidden: cleanIds(raw?.hidden) });

export const LOOK_SHOW = ['both', 'icon', 'name'];
export const LOOK_PATTERNS = ['none', 'grid', 'dots', 'ruled', 'diagonal'];
export const LOOK_COLOURS = ['iconInk', 'iconBg', 'nameInk', 'nameBg', 'btnBg', 'bg'] as const;
export const HEX_RE = /^#[0-9a-f]{6}([0-9a-f]{2})?$/;

/** A canvas's look: how its name shows in the helm, the helm's colours, and the board's background and pattern. */
export function cleanLook(raw: unknown): CanvasLook {
  const r: any = raw && typeof raw === 'object' ? raw : {};
  const out: any = {
    show: LOOK_SHOW.includes(r.show) ? r.show : 'both',
    pattern: LOOK_PATTERNS.includes(r.pattern) ? r.pattern : 'none',
  };
  for (const k of LOOK_COLOURS) out[k] = typeof r[k] === 'string' && HEX_RE.test(r[k].toLowerCase()) ? r[k].toLowerCase() : '';
  return out;
}

/** Cleans stored canvas data to the shape the board reads. */
export function clean(data: unknown): Canvas {
  const d: any = data && typeof data === 'object' ? data : {};
  return {
    title: typeof d.title === 'string' && d.title ? d.title : t('canvas.untitled'),
    icon: typeof d.icon === 'string' && VALUE_RE.test(d.icon) ? d.icon : '',
    order: Number(d.order) || 0,
    items: d.items && typeof d.items === 'object' ? d.items : {},
    closed: d.closed && typeof d.closed === 'object' ? d.closed : {},
    rolled: d.rolled && typeof d.rolled === 'object' ? d.rolled : {},
    opts: cleanOptsMap(d.opts),
    float: d.float === true,
    phone: cleanPhone(d.phone),
    look: cleanLook(d.look),
  };
}

const int = (v: unknown, lo: number, hi: number): number | null => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : null;
};
/** A geometry with each number clamped; position only when withPos. */
export function cleanGeo(g: unknown, withPos: boolean): Partial<Geo> {
  const o: any = g && typeof g === 'object' ? g : {};
  const out: Partial<Geo> = {};
  const keep = (k: keyof Geo, v: number | null) => { if (v !== null) out[k] = v; };
  if (withPos) { keep('x', int(o.x, 0, COLUMNS - 1)); keep('y', int(o.y, 0, 9999)); }
  keep('w', int(o.w, MIN_W, COLUMNS));
  keep('h', int(o.h, ROLLED_H, 200));
  return out;
}

/** The layout code of a canvas: `XC1-` and the canvas as base64url JSON. */
export function layoutCode(c: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(clean(c)));
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return `XC1-${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

/** A canvas cleaned for the board (only widgets in the registry, geometry clamped), or null when it is not one. */
export function cleanLayout(raw: unknown): Canvas | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  try {
    const c = clean(raw);
    const known = (id: string) => PLACED_RE.test(id) && !!WIDGETS[typeOf(id)];
    const items: Canvas['items'] = {};
    for (const [id, g] of Object.entries(c.items).slice(0, 200)) if (known(id)) items[id] = cleanGeo(g, true);
    const closed: Canvas['closed'] = {};
    for (const [id, g] of Object.entries(c.closed).slice(0, 200)) {
      if (!known(id)) continue;
      const size = cleanGeo(g, false);
      const opts = cleanOpts(typeOf(id), g?.opts);
      closed[id] = Object.keys(opts).length ? { ...size, opts } : size;
    }
    const rolled: Canvas['rolled'] = {};
    for (const [id, g] of Object.entries(c.rolled)) {
      const h = int(g?.h, ROLLED_H, 200);
      if (items[id] && h !== null) rolled[id] = { h };
    }
    const opts: Canvas['opts'] = {};
    for (const [id, o] of Object.entries(c.opts)) if (known(id)) opts[id] = o;
    const phone = { order: c.phone.order.filter((id) => items[id]), hidden: c.phone.hidden.filter((id) => items[id]) };
    return { ...c, items, closed, rolled, opts, phone };
  } catch {
    return null;
  }
}

/** The canvas a layout code holds, cleaned, or null when it is not a layout code. */
export function readLayoutCode(code: string): Canvas | null {
  const text = String(code || '').trim();
  if (!/^XC1-[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const b64 = text.slice(4).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    return cleanLayout(JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)))));
  } catch {
    return null;
  }
}

/** A value kept per device in localStorage, or the fallback when it is missing or unreadable. */
export function readLocal<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) as string) ?? fallback; } catch { return fallback; }
}
/** Keeps a value per device; a blocked store only means the default shows next time. */
export function writeLocal(key: string, value: unknown): void {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage blocked */ }
}
