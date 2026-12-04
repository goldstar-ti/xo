import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { uid } from '/js/core.js';
import { widgetOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { usePhone } from '../tasks/PhoneList';
import { notify } from '../ui';
import { peek, record, redo, sayResult, snapshot, undo, useUndo } from '../xo/undo';
import { t } from '../xo/text';
import {
  ACTIVE_KEY, COLUMNS, CELL_PX, FIT_MAX_ROWS, MODE_KEY, PANE_KEY, PLACED_RE, ROLLED_H, SAVE_MS, blank, clean, cleanLayout, cleanLook, fillStarter,
  freeId, readLayoutCode, readLocal, writeLocal,
  type Canvas, type Geo,
} from './model';
import { WIDGETS, optsFor, typeOf, type WidgetCtx } from './registry';

/** One canvas with its item id. */
export interface Entry { id: string; data: Canvas }

const fail = (err: Error) => notify(err.message || t('common.not_saved'), { kind: 'bad' });
const copy = <T,>(v: T): T => structuredClone(v);
const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const marginPx = () => Math.round(((window as any).XOLook.active().look.wGap ?? 8) / 2);

const defOf = (id: string) => WIDGETS[typeOf(id)];

/** The first spot where a w by h widget fits among the others, scanning rows then columns (GridStack's own order). */
function firstFree(c: Canvas, w: number, h: number): { x: number; y: number } {
  const boxes = Object.values(c.items).filter((g) => g.w != null && g.h != null).map((g) => ({ x: g.x ?? 0, y: g.y ?? 0, w: g.w as number, h: g.h as number }));
  const hit = (x: number, y: number) => boxes.some((b) => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y);
  const cols = Math.max(0, COLUMNS - w);
  for (let y = 0; y < 9999; y++) for (let x = 0; x <= cols; x++) if (!hit(x, y)) return { x, y };
  return { x: 0, y: 0 };
}

interface Draft { id: string; before: unknown; data: Canvas; label: string }

/**
 * The canvas state the screen and the dock share: canvases from the store, the active one, and every action. Each action goes
 * through change(), which saves the canvases it touches and records one undo step (scope `canvas`, journal `xo-r-undo`).
 */
export function useCanvas() {
  const rev = useSyncExternalStore(store.watch, store.version);
  const [tick, setTick] = useState(0);
  const phone = usePhone();
  const draftRef = useRef<Draft | null>(null);
  const timer = useRef(0);
  const freshRef = useRef<Entry | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(() => readLocal<string | null>(ACTIVE_KEY, null));
  // View state that is never saved: Board or Focus (per device), the zoomed widget, the widgets Focus rolled up, Arrange on a phone.
  const [mode, setModeState] = useState<'board' | 'focus'>(() => (readLocal<string>(MODE_KEY, 'board') === 'focus' ? 'focus' : 'board'));
  const [zoomed, setZoomed] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [focusRolled, setFocusRolled] = useState<string[] | null>(null);
  const [arranging, setArranging] = useState(false);
  const lastRef = useRef<string | null>(null);
  const pendingFocus = useRef<string | null>(null);
  const [paneIds, setPaneIds] = useState<string[]>(() => {
    const saved = readLocal<unknown>(PANE_KEY, []);
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string' && PLACED_RE.test(id) && !!defOf(id)) : [];
  });
  const [paneActive, setPaneActive] = useState<string | null>(null);
  const resetView = () => { setZoomed(null); setFocusId(null); setFocusRolled(null); setArranging(false); };
  const refocus = (id: string | null) => {
    if (!id) return;
    window.setTimeout(() => document.querySelector<HTMLElement>(`.xo-board .grid-stack-item[data-widget="${CSS.escape(id)}"] .xo-w-more`)?.focus(), 0);
  };

  const list = useMemo<Entry[]>(() => {
    const saved = store.byKind('canvas').map((i: any) => ({ id: i.id as string, data: clean(i.data) })).sort((a, b) => a.data.order - b.data.order);
    if (saved.length) { freshRef.current = null; return saved; }
    if (!freshRef.current) {
      // A never-saved first canvas: laid out from the screen's width, and saved with the first change.
      const first = blank(t('canvas.first_title'), 0);
      const px = document.getElementById('view')?.clientWidth || window.innerWidth;
      fillStarter(first, px / remPx(), window.innerWidth >= 3840 ? 'bridge' : 'default', px);
      freshRef.current = { id: `canvas:${uid()}`, data: first };
    }
    return [freshRef.current];
  }, [rev]);
  const shown = useMemo<Entry[]>(() => {
    const d = draftRef.current;
    return d ? list.map((e) => (e.id === d.id ? { id: e.id, data: d.data } : e)) : list;
  }, [list, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const activeId = shown.some((e) => e.id === activeKey) ? (activeKey as string) : shown[0].id;
  const active = shown.find((e) => e.id === activeId)!.data;
  const live = useRef({ shown, activeId });
  live.current = { shown, activeId };
  const dataOf = (id: string) => live.current.shown.find((e) => e.id === id)?.data;
  /** Copies written but not yet confirmed by the store (store.save only updates its items after the server replies). */
  const pending = useRef(new Map<string, Canvas>());
  /** The newest copy of a canvas: the open drag, then a save in flight, then the stored item, then the last render. */
  const fresh = (id: string): Canvas | undefined => {
    const d = draftRef.current;
    if (d && d.id === id) return d.data;
    const p = pending.current.get(id);
    if (p) return p;
    const it = store.get(id);
    return it ? clean(it.data) : dataOf(id);
  };
  /** Saves a copy, keeping it as the freshest one until the store has it. */
  const write = async (id: string, next: Canvas) => {
    pending.current.set(id, next);
    try { await store.save('canvas', id, next, { silent: true }); } finally { if (pending.current.get(id) === next) pending.current.delete(id); }
  };

  const ids = useMemo(() => Object.keys(active.items).filter((id) => defOf(id) && widgetOn(typeOf(id))).sort((a, b) => {
    const ga = active.items[a];
    const gb = active.items[b];
    return (ga.y ?? 0) - (gb.y ?? 0) || (ga.x ?? 0) - (gb.x ?? 0);
  }), [active]);

  /** Saves the pending drag or resize now and records it as one step. */
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const d = draftRef.current;
    if (!d) return;
    draftRef.current = null;
    try {
      if (!store.get(d.id)) await store.save('canvas', d.id, d.before, { silent: true });
      await write(d.id, d.data);
      record('canvas', t(`canvas.change.${d.label}`), [{ id: d.id, kind: 'canvas', day: null, before: d.before, after: d.data }]);
    } catch (err) { fail(err as Error); }
  }, []);

  useEffect(() => {
    const onHide = () => { void flush(); };
    window.addEventListener('pagehide', onHide);
    return () => { window.removeEventListener('pagehide', onHide); void flush(); };
  }, [flush]);

  /** Runs mutate on copies of the listed canvases, saves them and records one undo step. */
  const change = useCallback(async (label: string, canvasIds: string[], mutate: (cs: Map<string, Canvas>) => void) => {
    await flush();
    const copies = new Map<string, Canvas>();
    const before = new Map<string, unknown>();
    for (const id of canvasIds) {
      const cur = fresh(id);
      if (!cur) continue;
      copies.set(id, copy(cur));
      before.set(id, snapshot(id)?.data ?? copy(cur));
    }
    mutate(copies);
    try {
      const changes = [];
      for (const [id, next] of copies) {
        if (!store.get(id)) await store.save('canvas', id, before.get(id), { silent: true });
        await write(id, next);
        changes.push({ id, kind: 'canvas', day: null, before: before.get(id), after: next });
      }
      record('canvas', t(`canvas.change.${label}`), changes);
    } catch (err) { fail(err as Error); }
  }, [flush]);

  const nameOf = (id: string, c: Canvas = active) => c.opts[id]?.title || t(defOf(id).title);
  const geo = (id: string): Partial<Geo> => active.items[id] || {};

  /** Shows a canvas now, even before the list has caught up with a canvas just saved. */
  const goTo = (id: string) => {
    resetView();
    writeLocal(ACTIVE_KEY, id);
    setActiveKey(id);
  };
  const switchTo = async (id: string) => {
    if (id === activeId || !live.current.shown.some((e) => e.id === id)) return;
    await flush();
    goTo(id);
  };

  /** Called by the board after a drag, a resize or a layout pass: merges into the open step and saves after a pause. */
  const setGeometry = (next: Record<string, Geo>) => {
    const cur = fresh(activeId);
    if (!cur || phone) return;
    let moved = false;
    let resized = false;
    const items = { ...cur.items };
    for (const [id, g] of Object.entries(next)) {
      const old = items[id];
      if (!old) continue;
      const same = old.x === g.x && old.y === g.y && old.w === g.w && old.h === g.h;
      if (same) continue;
      if (old.w !== g.w || old.h !== g.h) resized = true; else moved = true;
      items[id] = { x: g.x, y: g.y, w: g.w, h: g.h };
    }
    if (!moved && !resized) return;
    const prev = draftRef.current;
    draftRef.current = {
      id: activeId,
      before: prev ? prev.before : (snapshot(activeId)?.data ?? copy(cur)),
      data: { ...cur, items },
      label: prev ? prev.label : resized ? 'resize' : 'move',
    };
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { void flush(); }, SAVE_MS);
    setTick((n) => n + 1);
  };

  const addWidget = (id: string) => change('add', [activeId], (cs) => {
    const c = cs.get(activeId)!;
    const def = defOf(id);
    const size = c.closed[id] || { w: def.w, h: def.h };
    delete c.closed[id];
    if (size.opts) c.opts[id] = copy(size.opts) as any;
    const w = size.w ?? def.w;
    const h = size.h ?? def.h;
    c.items[id] = { ...firstFree(c, w, h), w, h };
    setPaneIds((p) => p.filter((x) => x !== id));
  });

  /** Takes a widget off a canvas copy, keeping its size and options in `closed`. Returns the size it had. */
  const takeOffIn = (c: Canvas, id: string) => {
    const g = c.items[id];
    if (!g) return null;
    const size = { w: g.w as number, h: c.rolled[id]?.h || (g.h as number) };
    const opts = c.opts[id] ? copy(c.opts[id]) : null;
    c.closed[id] = opts ? { ...size, opts } : size;
    delete c.items[id];
    delete c.rolled[id];
    delete c.opts[id];
    return { ...size, opts };
  };

  const closeWidget = async (id: string) => {
    const name = nameOf(id);
    await change('close', [activeId], (cs) => { takeOffIn(cs.get(activeId)!, id); });
    notify(t('canvas.w_closed', { name }), { cat: 'saved' });
  };

  const copiesOf = (type: string, c: Canvas = active) => Object.keys(c.items).filter((id) => typeOf(id) === type);
  /** Unticking a widget takes every copy off, as one step. */
  const closeCopies = async (type: string) => {
    const copies = copiesOf(type);
    if (!copies.length) return;
    await change('close', [activeId], (cs) => { for (const id of copies) takeOffIn(cs.get(activeId)!, id); });
    notify(t('canvas.w_closed', { name: t(WIDGETS[type].title) }), { cat: 'saved' });
  };
  const closeAll = async () => {
    const types = [...new Set(Object.keys(active.items).map(typeOf))];
    if (!types.length) return;
    await change('untick_all', [activeId], (cs) => { for (const id of Object.keys(cs.get(activeId)!.items)) takeOffIn(cs.get(activeId)!, id); });
    notify(t('canvas.widgets_none_done'), { cat: 'saved' });
  };
  const addCopy = (type: string) => {
    const id = freeId(active, type);
    return id ? addWidget(id) : Promise.resolve();
  };

  const toggleRoll = (id: string) => change(active.rolled[id] ? 'unroll' : 'roll', [activeId], (cs) => {
    const c = cs.get(activeId)!;
    const g = c.items[id];
    if (!g) return;
    if (c.rolled[id]) { g.h = c.rolled[id].h; delete c.rolled[id]; } else { c.rolled[id] = { h: g.h as number }; g.h = ROLLED_H; }
  });

  /** Rows that show the whole widget without a scroll bar, at its current width. */
  const contentRows = (id: string): number | null => {
    const el = document.querySelector(`.xo-board .grid-stack-item[data-widget="${CSS.escape(id)}"]`);
    const head = el?.querySelector<HTMLElement>('.xo-w-head');
    const body = el?.querySelector<HTMLElement>('.xo-w-body');
    if (!head || !body) return null;
    const px = head.offsetHeight + body.scrollHeight + 2 * marginPx() + 2;
    return Math.min(FIT_MAX_ROWS, Math.max(ROLLED_H + 1, Math.ceil(px / CELL_PX)));
  };
  const fitWidget = (id: string) => change('fit', [activeId], (cs) => {
    const c = cs.get(activeId)!;
    const rows = contentRows(id);
    if (rows && c.items[id] && !c.rolled[id]) c.items[id].h = rows;
  });
  const fitAll = () => change('fit_all', [activeId], (cs) => {
    const c = cs.get(activeId)!;
    for (const id of ids) {
      const rows = contentRows(id);
      if (rows && c.items[id] && !c.rolled[id]) c.items[id].h = rows;
    }
  });
  const resetSize = (id: string) => change('reset_size', [activeId], (cs) => {
    const c = cs.get(activeId)!;
    if (!c.items[id]) return;
    delete c.rolled[id];
    c.items[id].w = defOf(id).w;
    c.items[id].h = defOf(id).h;
  });
  /** Every widget back to its default size, unrolled, packed in reading order. */
  const resetLayout = () => change('reset_layout', [activeId], (cs) => {
    resetView();
    const c = cs.get(activeId)!;
    for (const id of ids) {
      delete c.rolled[id];
      c.items[id] = { w: defOf(id).w, h: defOf(id).h };
    }
    const placed: Canvas = { ...c, items: {} };
    for (const id of ids) {
      const { w, h } = c.items[id] as Geo;
      placed.items[id] = { ...firstFree(placed, w, h), w, h };
    }
    c.items = { ...c.items, ...placed.items };
  });

  const setOpts = (id: string, patch: Record<string, unknown>, label = 'options') => change(label, [activeId], (cs) => {
    const c = cs.get(activeId)!;
    if (!c.items[id]) return;
    c.opts[id] = { ...(c.opts[id] || {}), ...patch };
    // Clean through the registry so a bad value never reaches the store.
    const kept = clean({ opts: { [id]: c.opts[id] } }).opts[id];
    if (kept && Object.keys(kept).length) c.opts[id] = kept; else delete c.opts[id];
  });

  /** Moves a widget to another canvas, as one step on both. */
  const moveTo = async (id: string, targetId: string) => {
    const target = dataOf(targetId);
    if (!target || targetId === activeId) return;
    const name = nameOf(id);
    const to = freeId(target, typeOf(id));
    if (!to) return;
    await change('move_canvas', [activeId, targetId], (cs) => {
      const src = cs.get(activeId)!;
      const dst = cs.get(targetId)!;
      const size = takeOffIn(src, id);
      if (!size) return;
      delete src.closed[id];
      dst.items[to] = { ...firstFree(dst, size.w, size.h), w: size.w, h: size.h };
      if (size.opts) dst.opts[to] = size.opts as any;
    });
    notify(t('canvas.w_moved', { name, canvas: target.title }), { cat: 'saved' });
  };

  const newCanvas = async (title: string, icon: string) => {
    await flush();
    const id = `canvas:${uid()}`;
    const order = Math.max(-1, ...live.current.shown.map((e) => e.data.order)) + 1;
    await store.save('canvas', id, blank(title, order, icon), { silent: true }).catch(fail);
    goTo(id);
  };
  const rename = async (title: string, icon: string) => {
    await flush();
    const cur = dataOf(activeId);
    if (!cur) return;
    await store.save('canvas', activeId, { ...cur, title, icon, look: cleanLook(cur.look) }, { silent: true }).catch(fail);
  };
  const moveCanvas = async (id: string, to: number) => {
    const keys = live.current.shown.map((e) => e.id);
    const from = keys.indexOf(id);
    if (from < 0 || to < 0 || to >= keys.length || to === from) return;
    keys.splice(to, 0, ...keys.splice(from, 1));
    for (const [n, key] of keys.entries()) {
      const c = dataOf(key);
      if (c && c.order !== n) await store.save('canvas', key, { ...c, order: n }, { silent: true }).catch(fail);
    }
  };
  const deleteCanvas = async (gone: string) => {
    if (live.current.shown.length < 2 || !dataOf(gone)) return;
    await flush();
    await store.remove(gone).catch(fail);
    if (gone === activeId) goTo(live.current.shown.find((e) => e.id !== gone)!.id);
  };

  // ---- Board and Focus, Zoom ----
  const rollIn = (c: Canvas, id: string) => {
    const g = c.items[id];
    if (!g || c.rolled[id]) return;
    c.rolled[id] = { h: g.h as number };
    g.h = ROLLED_H;
  };
  const unrollIn = (c: Canvas, id: string) => {
    const g = c.items[id];
    if (g && c.rolled[id]) { g.h = c.rolled[id].h; delete c.rolled[id]; }
  };
  const unfocus = async () => {
    const list = focusRolled;
    const was = focusId;
    if (!list) return;
    setFocusRolled(null);
    setFocusId(null);
    await change('unroll', [activeId], (cs) => { for (const p of list) unrollIn(cs.get(activeId)!, p); });
    refocus(was);
  };
  /** Zoom shows one widget alone until Leave zoom or Esc. */
  const zoom = (id: string) => {
    if (focusRolled) void unfocus();
    setZoomed(id);
    refocus(id);
  };
  const unzoom = () => {
    const was = zoomed;
    setZoomed(null);
    refocus(was);
  };
  /** Focus rolls every other widget up, as one undo step. */
  const focusOn = async (id: string) => {
    setZoomed(null);
    const prev = focusRolled || [];
    const rolledNow: string[] = [];
    await change('focus', [activeId], (cs) => {
      const c = cs.get(activeId)!;
      for (const p of prev) unrollIn(c, p);
      unrollIn(c, id);
      for (const other of ids) if (other !== id && c.items[other] && !c.rolled[other]) { rollIn(c, other); rolledNow.push(other); }
    });
    setFocusId(id);
    setFocusRolled(rolledNow);
  };
  const setMode = (next: string) => {
    const m = next === 'focus' ? 'focus' : 'board';
    writeLocal(MODE_KEY, m);
    setModeState(m);
    if (m === 'board') setZoomed(null);
  };
  // Leaving a zoom by its button or Esc also leaves Focus, so the Board / Focus control tells the truth.
  const leaveZoom = () => { unzoom(); if (mode === 'focus') setMode('board'); };
  const leave = () => { if (zoomed) leaveZoom(); else void unfocus(); };
  /** Remembers the widget last clicked, for Focus. */
  const noteLast = (id: string) => { lastRef.current = id; };
  useEffect(() => {
    if (phone || mode !== 'focus' || zoomed || !ids.length) return;
    setZoomed(lastRef.current && ids.includes(lastRef.current) ? lastRef.current : ids[0]);
  }, [phone, mode, zoomed, ids]);
  useEffect(() => { if (zoomed && !ids.includes(zoomed)) setZoomed(null); }, [zoomed, ids]);
  useEffect(() => { resetView(); }, [phone]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Layouts and codes ----
  /** The open canvas as a layout payload: cleaned, with no place in the order. */
  const snapshotLayout = (): Omit<Canvas, 'order'> => {
    const { order: _order, ...rest } = cleanLayout(copy(active)) || clean(active);
    return rest;
  };
  const viewPx = () => document.querySelector<HTMLElement>('.xo-board')?.clientWidth || document.getElementById('view')?.clientWidth || window.innerWidth;
  const replaceWidgets = (c: Canvas, next: Canvas, withLook: boolean) => {
    Object.assign(c, { items: next.items, closed: next.closed, rolled: next.rolled, opts: next.opts, float: next.float, phone: next.phone });
    if (withLook) Object.assign(c, { look: next.look, title: next.title, icon: next.icon });
  };
  /** Loads a saved layout onto this canvas, name and icon included, as one step. */
  const loadLayout = async (raw: unknown, name: string) => {
    const next = cleanLayout(raw);
    if (!next) { notify(t('canvas.code_bad'), { kind: 'bad' }); return; }
    resetView();
    await change('load_layout', [activeId], (cs) => replaceWidgets(cs.get(activeId)!, next, true));
    notify(t('canvas.layout_loaded', { name }), { cat: 'saved' });
  };
  /** Makes a new canvas from a cleaned canvas and shows it. The saved layout is not touched. */
  const newFromCanvas = async (next: Canvas, title?: string) => {
    await flush();
    const id = `canvas:${uid()}`;
    const order = Math.max(-1, ...live.current.shown.map((e) => e.data.order)) + 1;
    const c: Canvas = { ...next, order, ...(title ? { title } : {}) };
    await store.save('canvas', id, c, { silent: true }).catch(fail);
    goTo(id);
    notify(t('canvas.layout_created', { name: c.title }), { cat: 'saved' });
  };
  const newFromLayout = (raw: unknown) => {
    const next = cleanLayout(raw);
    if (!next) { notify(t('canvas.code_bad'), { kind: 'bad' }); return Promise.resolve(); }
    return newFromCanvas(next);
  };
  /** A starter on a new canvas named for it. A phone uses a wide desktop's tracks. */
  const newFromStarter = (name: string) => {
    const c = clean(blank(t(`canvas.starter_${name}`), 0));
    const px = viewPx();
    if (phone) fillStarter(c, 64, name); else fillStarter(c, px / remPx(), name, px);
    return newFromCanvas(cleanLayout(c) || c);
  };
  /** Replaces this canvas's widgets with a starter, as one step. */
  const applyStarter = async (name: string) => {
    const px = viewPx();
    resetView();
    await change('reset_layout', [activeId], (cs) => fillStarter(cs.get(activeId)!, px / remPx(), name, px));
  };
  /** Replaces this canvas's widgets with those of a layout code. Its name, icon and place in the tabs stay. */
  const pasteLayout = async (code: string): Promise<boolean> => {
    const next = readLayoutCode(code);
    if (!next) { notify(t('canvas.code_bad'), { kind: 'bad' }); return false; }
    resetView();
    await change('paste_layout', [activeId], (cs) => replaceWidgets(cs.get(activeId)!, next, false));
    notify(t('canvas.code_pasted'), { cat: 'saved' });
    return true;
  };
  /** Canvas settings: name, icon, look and gaps. Not part of undo. */
  const updateCanvas = async (patch: { title: string; icon: string; look: Canvas['look']; float: boolean }) => {
    await flush();
    const cur = dataOf(activeId);
    if (!cur) return;
    await store.save('canvas', activeId, { ...cur, ...patch, look: cleanLook(patch.look) }, { silent: true }).catch(fail);
  };

  // ---- Arrange on a phone ----
  const phoneAll = useMemo(() => {
    const ord = active.phone.order.filter((id) => ids.includes(id));
    return [...ord, ...ids.filter((id) => !ord.includes(id))];
  }, [active, ids]);
  const phoneMove = async (id: string, delta: number) => {
    const hid = new Set(active.phone.hidden);
    const shown = phoneAll.filter((x) => !hid.has(x));
    const i = shown.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= shown.length) return;
    const hidden = phoneAll.filter((x) => hid.has(x));
    pendingFocus.current = `[data-widget="${CSS.escape(id)}"] [data-arr="${delta < 0 ? 'up' : 'down'}"]:not([disabled]), [data-widget="${CSS.escape(id)}"] [data-arr="hide"]`;
    await change('phone_move', [activeId], (cs) => {
      const next = [...shown];
      [next[i], next[j]] = [next[j], next[i]];
      cs.get(activeId)!.phone.order = [...next, ...hidden];
    });
  };
  const phoneHide = async (id: string) => {
    pendingFocus.current = '[data-arr="hide"]';
    await change('phone_hide', [activeId], (cs) => {
      const c = cs.get(activeId)!;
      c.phone.order = phoneAll;
      if (!c.phone.hidden.includes(id)) c.phone.hidden.push(id);
    });
  };
  const phoneShow = async (id: string) => {
    pendingFocus.current = `[data-widget="${CSS.escape(id)}"] [data-arr="hide"]`;
    await change('phone_show', [activeId], (cs) => { const c = cs.get(activeId)!; c.phone.hidden = c.phone.hidden.filter((x) => x !== id); });
  };
  const toggleArrange = () => setArranging((a) => !a);

  // ---- Side tabs ----
  const paneShown = useMemo(() => paneIds.filter((id) => defOf(id) && !active.items[id]), [paneIds, active]);
  const paneTab = paneActive && paneShown.includes(paneActive) ? paneActive : paneShown[paneShown.length - 1] ?? null;
  const paneKey = paneShown.join('|');
  useEffect(() => { writeLocal(PANE_KEY, paneKey ? paneKey.split('|') : []); }, [paneKey]);
  const openInPane = (id: string) => {
    if (!defOf(id)) return;
    setPaneIds((p) => (p.includes(id) ? p : [...p, id]));
    setPaneActive(id);
  };
  const closePane = (id: string) => {
    const at = paneShown.indexOf(id);
    setPaneIds((p) => p.filter((x) => x !== id));
    if (paneTab === id) setPaneActive(paneShown[at + 1] ?? paneShown[at - 1] ?? null);
  };
  const paneName = (id: string): string => String(active.closed[id]?.opts?.title || t(defOf(id).title));
  /** Opens a widget in a side tab and takes it off the board, as one step. */
  const toPane = async (id: string) => {
    openInPane(id);
    await change('to_pane', [activeId], (cs) => { takeOffIn(cs.get(activeId)!, id); });
  };
  const backToCanvas = (id: string) => {
    closePane(id);
    if (!active.items[id]) void addWidget(id);
  };

  const { canUndo, canRedo } = useUndo('canvas');
  const run = async (dir: 'undo' | 'redo') => {
    await flush();
    // A step on another canvas shows that canvas first.
    const step = dir === 'undo' ? peek('canvas') : undefined;
    const target = step?.changes[0]?.id;
    resetView();
    if (target && target !== activeId && dataOf(target)) { writeLocal(ACTIVE_KEY, target); setActiveKey(target); }
    try { sayResult(dir, await (dir === 'undo' ? undo('canvas') : redo('canvas'))); } catch (err) { fail(err as Error); }
  };

  /** What a widget's body and tools receive. */
  const ctxFor = (id: string, canvasId: string | null = activeId): WidgetCtx => ({
    id, type: typeOf(id), canvasId,
    // A widget in a side tab has no canvas: it reads the options it kept when it was taken off.
    opts: optsFor(typeOf(id), canvasId ? dataOf(canvasId)?.opts[id] || dataOf(canvasId)?.closed[id]?.opts : active.closed[id]?.opts),
    setOpts: (patch, label) => { if (canvasId === activeId) void setOpts(id, patch, label); },
  });

  return {
    list: shown, activeId, active, ids, phone, canUndo, canRedo,
    nameOf, geo, copiesOf, ctxFor,
    switchTo, setGeometry, addWidget, addCopy, closeWidget, closeCopies, closeAll, toggleRoll, fitWidget, fitAll, resetSize, resetLayout,
    moveTo, newCanvas, rename, moveCanvas, deleteCanvas, setOpts,
    mode, setMode, zoomed, zoom, unzoom, leaveZoom, leave, focusId, focusRolled, focusOn, unfocus, noteLast,
    snapshotLayout, loadLayout, newFromLayout, newFromStarter, applyStarter, pasteLayout, updateCanvas,
    arranging, toggleArrange, phoneAll, phoneMove, phoneHide, phoneShow, pendingFocus,
    paneShown, paneTab, setPaneActive, openInPane, closePane, paneName, toPane, backToCanvas,
    undo: () => run('undo'), redo: () => run('redo'), flush,
  };
}

/** What useCanvas returns. */
export type CanvasApi = ReturnType<typeof useCanvas>;
