import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { uid } from '/js/core.js';
import { widgetOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { usePhone } from '../tasks/PhoneList';
import { notify } from '../ui';
import { peek, record, redo, sayResult, snapshot, undo, useUndo } from '../xo/undo';
import { t } from '../xo/text';
import {
  ACTIVE_KEY, COLUMNS, CELL_PX, FIT_MAX_ROWS, ROLLED_H, SAVE_MS, blank, clean, cleanLook, fillStarter, freeId, readLocal, writeLocal,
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
      await store.save('canvas', d.id, d.data, { silent: true });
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
      const cur = live.current.shown.find((e) => e.id === id)?.data;
      if (!cur) continue;
      copies.set(id, copy(cur));
      before.set(id, snapshot(id)?.data ?? copy(cur));
    }
    mutate(copies);
    try {
      const changes = [];
      for (const [id, next] of copies) {
        if (!store.get(id)) await store.save('canvas', id, before.get(id), { silent: true });
        await store.save('canvas', id, next, { silent: true });
        changes.push({ id, kind: 'canvas', day: null, before: before.get(id), after: next });
      }
      record('canvas', t(`canvas.change.${label}`), changes);
    } catch (err) { fail(err as Error); }
  }, [flush]);

  const nameOf = (id: string, c: Canvas = active) => c.opts[id]?.title || t(defOf(id).title);
  const geo = (id: string): Partial<Geo> => active.items[id] || {};

  const switchTo = async (id: string) => {
    if (id === activeId || !live.current.shown.some((e) => e.id === id)) return;
    await flush();
    writeLocal(ACTIVE_KEY, id);
    setActiveKey(id);
  };

  /** Called by the board after a drag, a resize or a layout pass: merges into the open step and saves after a pause. */
  const setGeometry = (next: Record<string, Geo>) => {
    const cur = draftRef.current?.data ?? dataOf(activeId);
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
    await switchTo(id);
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
    if (gone === activeId) {
      const next = live.current.shown.find((e) => e.id !== gone)!.id;
      writeLocal(ACTIVE_KEY, next);
      setActiveKey(next);
    }
  };

  const { canUndo, canRedo } = useUndo('canvas');
  const run = async (dir: 'undo' | 'redo') => {
    await flush();
    // A step on another canvas shows that canvas first.
    const step = dir === 'undo' ? peek('canvas') : undefined;
    const target = step?.changes[0]?.id;
    if (target && target !== activeId && dataOf(target)) { writeLocal(ACTIVE_KEY, target); setActiveKey(target); }
    try { sayResult(dir, await (dir === 'undo' ? undo('canvas') : redo('canvas'))); } catch (err) { fail(err as Error); }
  };

  /** What a widget's body and tools receive. */
  const ctxFor = (id: string, canvasId: string | null = activeId): WidgetCtx => ({
    id, type: typeOf(id), canvasId,
    opts: optsFor(typeOf(id), canvasId ? dataOf(canvasId)?.opts[id] || dataOf(canvasId)?.closed[id]?.opts : undefined),
    setOpts: (patch, label) => { if (canvasId === activeId) void setOpts(id, patch, label); },
  });

  return {
    list: shown, activeId, active, ids, phone, canUndo, canRedo,
    nameOf, geo, copiesOf, ctxFor,
    switchTo, setGeometry, addWidget, addCopy, closeWidget, closeCopies, closeAll, toggleRoll, fitWidget, fitAll, resetSize, resetLayout,
    moveTo, newCanvas, rename, moveCanvas, deleteCanvas, setOpts,
    undo: () => run('undo'), redo: () => run('redo'), flush,
  };
}

/** What useCanvas returns. */
export type CanvasApi = ReturnType<typeof useCanvas>;
