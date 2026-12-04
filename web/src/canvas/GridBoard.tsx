import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { motionStill } from '/js/core.js';
import { loadGridStack } from '/js/grid.js';
import { CELL_PX, COLUMNS, MIN_W, ROLLED_H, type Geo } from './model';

/** What GridBoard needs: the placed ids and where each sits, how to draw a card, and what to do when the owner moves one. */
export interface GridBoardProps {
  /** Placed ids in reading order. */
  ids: string[];
  /** The stored size and place. */
  geo: (id: string) => Partial<Geo>;
  /** Space between widgets, in px (half the look's wGap). */
  margin: number;
  /** Whether widgets stay where they are dropped instead of packing upward. */
  float: boolean;
  /** After a drag or resize ends: every node's geometry. */
  onChange: (next: Record<string, Geo>) => void;
  /** The card (section.grid-stack-item-content). */
  renderItem: (id: string) => ReactNode;
  /** Attributes for the item: data-module, and `class` for extra classes such as xo-w-rolled (applied with classList, never by React). */
  itemProps?: (id: string) => Record<string, string | undefined>;
  /** `xo-board` or `dock-grid`. */
  className: string;
  label?: string;
  /** Columns across the board (the canvas has 24; the dock has 6). Read once, when the board starts. */
  columns?: number;
  /** CSS selector of the drag handle inside each item. Default `.xo-w-head`. */
  handle?: string;
  /** When true the board is static: nothing can be dragged or resized. */
  still?: boolean;
  /** Called once with the GridStack instance after it starts. */
  onReady?: (grid: any) => void;
}

const geoKey = (g: Partial<Geo>) => `${g.x ?? ''},${g.y ?? ''},${g.w ?? ''},${g.h ?? ''}`;

/** The board: React draws each .grid-stack-item; GridStack only positions them. */
export function GridBoard({ ids, geo, margin, float, onChange, renderItem, itemProps, className, label, columns = COLUMNS, handle = '.xo-w-head', still = false, onReady }: GridBoardProps) {
  const boardRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const els = useRef(new Map<string, HTMLElement>());
  const refs = useRef(new Map<string, (el: HTMLDivElement | null) => void>());
  const applied = useRef(new WeakMap<HTMLElement, string[]>());
  const syncing = useRef(false);
  const busy = useRef(false);
  const latest = useRef({ onChange, margin, float, columns, handle, still, onReady });
  latest.current = { onChange, margin, float, columns, handle, still, onReady };

  // One stable ref callback per id: a new function each render would detach and re-add every item.
  const refFor = useCallback((id: string) => {
    let fn = refs.current.get(id);
    if (!fn) {
      fn = (el) => {
        if (el) { els.current.set(id, el); return; }
        const old = els.current.get(id);
        els.current.delete(id);
        refs.current.delete(id);
        const grid = gridRef.current;
        if (old && grid && (old as any).gridstackNode) grid.removeWidget(old, false, false);
      };
      refs.current.set(id, fn);
    }
    return fn;
  }, []);

  // GridStack starts once and is torn down once.
  useEffect(() => {
    let dead = false;
    let grid: any = null;
    loadGridStack().then((GridStack: any) => {
      const board = boardRef.current;
      if (dead || !board) return;
      grid = GridStack.init({
        column: latest.current.columns,
        cellHeight: CELL_PX,
        margin: latest.current.margin,
        float: latest.current.float,
        animate: !motionStill(),
        handle: latest.current.handle,
        resizable: { handles: 'e, se, s, sw, w' },
      }, board);
      const read = () => {
        if (syncing.current) return;
        const out: Record<string, Geo> = {};
        for (const node of grid.engine.nodes) out[String(node.id)] = { x: node.x, y: node.y, w: node.w, h: node.h };
        latest.current.onChange(out);
      };
      grid.on('change', read);
      grid.on('dragstart resizestart', () => { busy.current = true; });
      grid.on('dragstop resizestop', () => { busy.current = false; read(); });
      if (latest.current.still) grid.setStatic(true);
      gridRef.current = grid;
      setReady(true);
      latest.current.onReady?.(grid);
    });
    return () => {
      dead = true;
      if (gridRef.current) { gridRef.current.destroy(false); gridRef.current = null; }
    };
  }, []);

  useEffect(() => {
    const grid = gridRef.current;
    if (!ready || !grid) return;
    if (grid.opts.margin !== margin) grid.margin(margin);
  }, [ready, margin]);
  useEffect(() => {
    const grid = gridRef.current;
    if (!ready || !grid) return;
    grid.mode(float ? 'float' : 'top');
  }, [ready, float]);

  useEffect(() => {
    const grid = gridRef.current;
    if (!ready || !grid) return;
    grid.setStatic(still);
  }, [ready, still]);

  const key = ids.map((id) => `${id}:${geoKey(geo(id))}`).join('|');
  const extra = ids.map((id) => itemProps?.(id)?.class || '').join('|');

  // Puts each item on the grid and brings its place and size in line with the stored one. Never runs mid-drag.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!ready || !grid || busy.current) return;
    syncing.current = true;
    try {
      grid.batchUpdate();
      ids.forEach((id, i) => {
        const el = els.current.get(id);
        if (!el) return;
        const g = geo(id);
        const node = (el as any).gridstackNode;
        if (!node) {
          el.classList.add('xo-w-in');
          el.style.setProperty('--i', String(Math.min(i, 7)));
          grid.makeWidget(el, { id, x: g.x, y: g.y, w: g.w, h: g.h, minW: MIN_W, minH: ROLLED_H, autoPosition: g.x == null });
        } else if ((g.x != null && node.x !== g.x) || (g.y != null && node.y !== g.y) || (g.w != null && node.w !== g.w) || (g.h != null && node.h !== g.h)) {
          grid.update(el, { x: g.x, y: g.y, w: g.w, h: g.h });
        }
      });
      grid.batchUpdate(false);
    } finally {
      syncing.current = false;
    }
  }, [ready, key]); // eslint-disable-line react-hooks/exhaustive-deps

  // Extra classes (a rolled widget) go on with classList so React never rewrites the class GridStack also edits.
  useLayoutEffect(() => {
    for (const id of ids) {
      const el = els.current.get(id);
      if (!el) continue;
      const want = (itemProps?.(id)?.class || '').split(' ').filter(Boolean);
      for (const c of applied.current.get(el) || []) if (!want.includes(c)) el.classList.remove(c);
      for (const c of want) el.classList.add(c);
      applied.current.set(el, want);
    }
  }, [ids, extra]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div
      ref={boardRef}
      className={`grid-stack ${className}`}
      role="region"
      aria-label={label}
      style={{ visibility: ready ? undefined : 'hidden' }}
    >
      {ids.map((id) => {
        const { class: _class, ...attrs } = itemProps?.(id) || {};
        return (
          <div key={id} ref={refFor(id)} className="grid-stack-item" gs-id={id} data-widget={id} {...attrs}>
            {renderItem(id)}
          </div>
        );
      })}
    </div>
  );
}
