// A screen as a grid of cards: the owner arranges them (Arrange), each card's height follows its content unless pinned.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { GridBoard } from '../canvas/GridBoard';
import { useEmbedded } from '../canvas/embed';
import { CELL_PX, COLUMNS, MIN_W, ROLLED_H, type Geo } from '../canvas/model';
import { registerGlobal } from '../shell/keys';
import { usePhone } from '../tasks/PhoneList';
import { Button, Icon, IconButton, Menu } from '../ui';
import { t } from '../xo/text';
import { resetLayout, useLayout, writeLayout, type ScreenLayout } from './gridstore';

/** One card: a stable id, its name, what it shows and where it sits when the owner has not arranged it. */
export interface CardDef {
  id: string;
  label: string;
  node: ReactNode;
  geo: { x: number; y: number; w: number };
}

// Arrange state per screen, shared by ArrangeButton (in the page head) and ScreenGrid.
const arrangeOn = new Set<string>();
const arrangeSubs = new Set<() => void>();
const arrangeSub = (fn: () => void) => {
  arrangeSubs.add(fn);
  return () => {
    arrangeSubs.delete(fn);
  };
};

/** Whether a screen is being arranged. */
export const arranging = (screen: string): boolean => arrangeOn.has(screen);

/** Starts or ends arranging a screen. */
export function setArranging(screen: string, on: boolean): void {
  if (on === arrangeOn.has(screen)) return;
  if (on) arrangeOn.add(screen);
  else arrangeOn.delete(screen);
  arrangeSubs.forEach((fn) => fn());
}

const useArranging = (screen: string) => useSyncExternalStore(arrangeSub, () => arrangeOn.has(screen));

// One shared observer of .main's width: the grid needs 64rem; below that the cards stack.
const wideSubs = new Set<() => void>();
let wideObs: ResizeObserver | null = null;
let wideNow = false;
const measureWide = () => {
  const main = document.querySelector('.main');
  const need = 64 * parseFloat(getComputedStyle(document.documentElement).fontSize);
  const next = !!main && main.getBoundingClientRect().width >= need;
  if (next !== wideNow) {
    wideNow = next;
    wideSubs.forEach((fn) => fn());
  }
};
const wideSub = (fn: () => void) => {
  if (!wideSubs.size) {
    measureWide();
    const main = document.querySelector('.main');
    if (main && typeof ResizeObserver !== 'undefined') {
      wideObs = new ResizeObserver(measureWide);
      wideObs.observe(main);
    }
  }
  wideSubs.add(fn);
  return () => {
    wideSubs.delete(fn);
    if (!wideSubs.size && wideObs) {
      wideObs.disconnect();
      wideObs = null;
    }
  };
};

/** True when the screen shows as a grid: not a phone, not inside a canvas widget and `.main` at least 64rem wide. */
export function useGridMode(): boolean {
  const phone = usePhone();
  const { embedded } = useEmbedded();
  const wide = useSyncExternalStore(wideSub, () => wideNow);
  return !phone && !embedded && wide;
}

/** The Arrange button for a screen's page head. Renders nothing when the screen is stacked. */
export function ArrangeButton({ screen }: { screen: string }) {
  const grid = useGridMode();
  const on = useArranging(screen);
  if (!grid) return <></>;
  return (
    <Button aria-pressed={on} aria-keyshortcuts="Alt+A" onClick={() => setArranging(screen, !on)}>
      <Icon value="tabler/layout-grid" />
      {t('screen.arrange')}
    </Button>
  );
}

const sameItems = (a: Record<string, Geo>, b: Record<string, Geo>) => {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => b[k] && a[k].x === b[k].x && a[k].y === b[k].y && a[k].w === b[k].w && a[k].h === b[k].h);
};

interface ScreenGridProps {
  screen: string;
  cards: CardDef[];
  hidden?: string[];
  onHide?: (id: string) => void;
  onShow?: (id: string) => void;
}

const DEFAULT_H = 4;
// A default card's y is its ordinal row, not a grid row. Spread by this stride so default cards never overlap (GridStack would push them into the wrong order); the first compaction closes the gaps and keeps the order.
const STRIDE = 1000;

/** The cards of a screen: a GridStack grid on a wide desktop, a plain stack otherwise. */
export function ScreenGrid({ screen, cards, hidden, onHide, onShow }: ScreenGridProps) {
  const gridMode = useGridMode();
  const layout = useLayout(screen);
  const on = useArranging(screen) && gridMode;
  const hiddenIds = hidden ?? layout?.hidden ?? [];
  const visible = useMemo(() => cards.filter((c) => !hiddenIds.includes(c.id)), [cards, hiddenIds.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const defs = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const gridRef = useRef<any>(null);
  const fit = useRef(new Map<string, number>());
  const bodies = useRef(new Map<string, HTMLElement>());
  const observers = useRef(new Map<string, ResizeObserver>());
  const compacted = useRef(false);
  const compacting = useRef(false);
  const quiet = useRef(false);
  const undo = useRef<(ScreenLayout | null)[]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const probe = useRef<HTMLDivElement>(null);
  const [margin, setMargin] = useState(8);
  const latest = useRef({ layout, hiddenIds, visible, on, margin });
  latest.current = { layout, hiddenIds, visible, on, margin };

  useLayoutEffect(() => {
    const w = probe.current?.getBoundingClientRect().width;
    if (w) setMargin(Math.max(1, Math.round(w / 2)));
  }, [gridMode]);

  // Leaving the screen, or the grid, ends arranging.
  useEffect(() => () => setArranging(screen, false), [screen]);
  useEffect(() => {
    if (!on) return;
    undo.current = [];
    setUndoCount(0);
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setArranging(screen, false);
    };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [on, screen]);

  // Alt+A toggles arranging, when this screen is a grid.
  useEffect(
    () =>
      registerGlobal('screen.arrange', () => {
        if (!gridMode) return false;
        setArranging(screen, !arranging(screen));
      }),
    [screen, gridMode],
  );

  useEffect(() => {
    gridRef.current?.el?.toggleAttribute('data-arranging', on);
  }, [on]);

  const saved = layout && Object.keys(layout.items).length ? layout : null;

  const geoOf = (id: string): Partial<Geo> => {
    const def = defs.get(id);
    const item = saved?.items[id];
    const pinned = !!saved?.pinned[id];
    const h = pinned && item ? item.h : fit.current.get(id) ?? item?.h ?? DEFAULT_H;
    if (item) return { x: item.x, y: item.y, w: item.w, h };
    if (!def) return { h };
    const node = gridRef.current?.engine?.nodes?.find((n: any) => n.id === id);
    // GridStack reads the bare DOM when it starts (every card 1 wide), so the live place is only trusted once the first compaction is done.
    if (node && !saved && compacted.current && node.w >= MIN_W) return { x: node.x, y: node.y, w: node.w, h: node.h };
    return saved ? { w: def.geo.w, h } : { x: def.geo.x, y: def.geo.y * STRIDE, w: def.geo.w, h };
  };

  const persist = useCallback(
    (next: ScreenLayout) => {
      undo.current.push(latest.current.layout);
      setUndoCount(undo.current.length);
      writeLayout(screen, next);
    },
    [screen],
  );

  const onChange = (all: Record<string, Geo>) => {
    if (!latest.current.on || quiet.current) return;
    const cur = latest.current.layout;
    const items = { ...(cur?.items || {}) };
    const pinned = { ...(cur?.pinned || {}) };
    for (const [id, g] of Object.entries(all)) {
      items[id] = g;
      const f = fit.current.get(id);
      if (f != null && g.h !== f) pinned[id] = true;
    }
    if (cur && sameItems(cur.items, items) && Object.keys(cur.pinned).length === Object.keys(pinned).length) return;
    persist({ items, pinned, hidden: cur?.hidden || [] });
  };

  // Closes the gaps once every card has taken its default place (GridStack starts with each card 1 wide).
  const compactWhenPlaced = (again: boolean, tries = 30, defaults = false) => {
    if (again) compacted.current = false;
    else if (compacted.current || compacting.current) return;
    compacting.current = true;
    const run = (left: number) =>
      requestAnimationFrame(() => {
        const grid = gridRef.current;
        if (!grid?.engine) return;
        const nodes: any[] = grid.engine.nodes;
        const placed = nodes.every((n) => n.w >= MIN_W) && latest.current.visible.every((c) => nodes.some((n) => n.id === c.id && n.h >= ROLLED_H));
        if (!placed && left > 0) return run(left - 1);
        compacting.current = false;
        compacted.current = true;
        if (defaults) {
          grid.batchUpdate();
          for (const c of latest.current.visible) {
            const el = bodies.current.get(c.id)?.closest('.grid-stack-item');
            if (el) grid.update(el, { x: c.geo.x, y: c.geo.y * STRIDE, w: c.geo.w, h: fit.current.get(c.id) ?? DEFAULT_H });
          }
          grid.batchUpdate(false);
        }
        grid.compact();
        if (defaults) requestAnimationFrame(() => { quiet.current = false; });
      });
    run(tries);
  };

  // The fit pass: a card whose height is not pinned is as tall as its content.
  const fitCard = (id: string, body: HTMLElement) => {
    const grid = gridRef.current;
    if (!grid || latest.current.layout?.pinned[id]) return;
    const rows = Math.max(ROLLED_H, Math.ceil((body.offsetHeight + 2 * latest.current.margin) / CELL_PX));
    fit.current.set(id, rows);
    const el = body.closest('.grid-stack-item') as (HTMLElement & { gridstackNode?: any }) | null;
    if (el?.gridstackNode && el.gridstackNode.h !== rows) grid.update(el, { h: rows });
    if (!compacted.current && !latest.current.layout && latest.current.visible.every((c) => fit.current.has(c.id))) {
      compactWhenPlaced(false);
    }
  };

  const fitRef = useRef(fitCard);
  fitRef.current = fitCard;

  // One stable ref callback per card, so React does not rebuild the observers on every render.
  const bodyRefs = useRef(new Map<string, (el: HTMLDivElement | null) => void>());
  const bodyRef = (id: string) => {
    let fn = bodyRefs.current.get(id);
    if (!fn) {
      fn = (el) => {
        observers.current.get(id)?.disconnect();
        observers.current.delete(id);
        if (!el) {
          bodies.current.delete(id);
          return;
        }
        bodies.current.set(id, el);
        const ro = new ResizeObserver(() => fitRef.current(id, el));
        ro.observe(el);
        observers.current.set(id, ro);
      };
      bodyRefs.current.set(id, fn);
    }
    return fn;
  };
  useEffect(() => () => observers.current.forEach((o) => o.disconnect()), []);

  // Puts every card back in its default place and closes the gaps, without saving anything.
  const relayout = () => {
    quiet.current = true;
    compacted.current = false;
    compactWhenPlaced(true, 30, true);
  };

  // Cards that come or go on a default layout (a hidden card shown, another view of the screen) put every card back in its default place.
  const shownKey = visible.map((c) => c.id).join('|');
  const lastShown = useRef(shownKey);
  useEffect(() => {
    if (lastShown.current === shownKey) return;
    lastShown.current = shownKey;
    if (gridRef.current?.engine && compacted.current && !Object.keys(latest.current.layout?.items || {}).length) relayout();
  }, [shownKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const hide = (id: string) => {
    if (onHide) return onHide(id);
    const cur = latest.current.layout;
    writeLayout(screen, { items: cur?.items || {}, pinned: cur?.pinned || {}, hidden: [...(cur?.hidden || []), id] });
  };
  const show = (id: string) => {
    if (onShow) return onShow(id);
    const cur = latest.current.layout;
    writeLayout(screen, { items: cur?.items || {}, pinned: cur?.pinned || {}, hidden: (cur?.hidden || []).filter((x) => x !== id) });
  };
  const unpin = (id: string) => {
    const cur = latest.current.layout;
    if (!cur?.pinned[id]) return;
    const pinned = { ...cur.pinned };
    delete pinned[id];
    persist({ ...cur, pinned });
  };

  const undoLast = () => {
    if (!undo.current.length) return;
    const prev = undo.current.pop() ?? null;
    setUndoCount(undo.current.length);
    if (prev) writeLayout(screen, prev);
    else resetLayout(screen);
  };
  const tidy = () => {
    const grid = gridRef.current;
    if (!grid) return;
    grid.compact();
    const all: Record<string, Geo> = {};
    for (const n of grid.engine.nodes) all[String(n.id)] = { x: n.x, y: n.y, w: n.w, h: n.h };
    onChange(all);
  };
  const reset = () => {
    undo.current.push(latest.current.layout);
    setUndoCount(undo.current.length);
    resetLayout(screen);
    relayout();
  };

  const gripKeys = (e: KeyboardEvent<HTMLButtonElement>, id: string) => {
    const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key as string] || 0;
    const dy = { ArrowUp: -1, ArrowDown: 1 }[e.key as string] || 0;
    if (!dx && !dy) return;
    const grid = gridRef.current;
    const el = (e.currentTarget.closest('.grid-stack-item') as (HTMLElement & { gridstackNode?: any }) | null) || null;
    const node = el?.gridstackNode;
    if (!grid || !el || !node) return;
    e.preventDefault();
    if (e.shiftKey) grid.update(el, { w: Math.min(COLUMNS, Math.max(2, node.w + dx)), h: Math.max(ROLLED_H, node.h + dy) });
    else grid.update(el, { x: Math.max(0, node.x + dx), y: Math.max(0, node.y + dy) });
    e.currentTarget.focus();
    void id;
  };

  const body = (c: CardDef) => (
    <div className="screen-card-body" ref={bodyRef(c.id)}>
      {c.node}
    </div>
  );

  const hiddenCards = cards.filter((c) => hiddenIds.includes(c.id));

  if (!gridMode) {
    // Without a saved layout the stack keeps the order the screen gave; an arranged layout reads top to bottom.
    const order = saved
      ? [...visible].sort((a, b) => {
          const ga = saved.items[a.id] || a.geo;
          const gb = saved.items[b.id] || b.geo;
          return ga.y - gb.y || ga.x - gb.x;
        })
      : visible;
    return (
      <div className="screen-stack">
        {order.map((c) => (
          <section key={c.id} className="screen-card" data-card={c.id} aria-label={c.label}>
            {c.node}
          </section>
        ))}
      </div>
    );
  }

  return (
    <>
      <div ref={probe} aria-hidden="true" style={{ position: 'absolute', visibility: 'hidden', width: 'var(--sp-5)', height: 0 }} />
      {on && (
        <div className="screen-arrange-bar">
          <p className="note">{t('screen.hint')}</p>
          <Button onClick={undoLast} disabled={!undoCount}>{t('screen.undo')}</Button>
          <Button onClick={tidy}>{t('screen.tidy')}</Button>
          <Button onClick={reset}>{t('screen.reset')}</Button>
          <Menu
            label={t('screen.hidden')}
            icon="tabler/eye-off"
            items={
              hiddenCards.length
                ? hiddenCards.map((c) => ({ label: t('screen.show', { name: c.label }), run: () => show(c.id) }))
                : [{ label: t('screen.none_hidden'), disabled: true }]
            }
          />
          <Button variant="primary" onClick={() => setArranging(screen, false)}>{t('screen.done')}</Button>
        </div>
      )}
      <GridBoard
        ids={visible.map((c) => c.id)}
        geo={geoOf}
        margin={margin}
        float
        columns={COLUMNS}
        handle=".screen-card"
        still={!on}
        className="screen-grid"
        label={t('screen.grid_label')}
        onReady={(g) => {
          gridRef.current = g;
          g.el?.toggleAttribute('data-arranging', latest.current.on);
        }}
        onChange={onChange}
        itemProps={() => ({})}
        renderItem={(id) => {
          const c = defs.get(id);
          if (!c) return null;
          return (
            <section
              className="grid-stack-item-content screen-card"
              data-card={id}
              data-pinned={saved?.pinned[id] ? '' : undefined}
              aria-label={c.label}
            >
              {on && (
                <div className="screen-card-tools">
                  <IconButton icon="tabler/grip-vertical" label={t('screen.move', { name: c.label })} onKeyDown={(e) => gripKeys(e, id)} />
                  <Menu
                    label={t('screen.card_menu', { name: c.label })}
                    icon="tabler/dots"
                    items={[
                      { label: t('screen.fit'), run: () => unpin(id) },
                      { label: t('screen.hide'), run: () => hide(id) },
                    ]}
                  />
                </div>
              )}
              {body(c)}
            </section>
          );
        }}
      />
    </>
  );
}
