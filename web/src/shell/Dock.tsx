import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { FAMILIES } from '/js/family-themes.js';
import { comboOf, keyFor, TYPING } from '/js/keymap.js';
import { moduleOfWidget, widgetOn } from '/js/modules.js';
import * as store from '/js/store.js';
import type { Geo } from '../canvas/model';
import { WIDGETS, optsFor, typeOf, widgetIcon, type WidgetCtx } from '../canvas/registry';
import { Guard } from '../canvas/WidgetCard';
import { WIDGET_GROUPS } from '../canvas/WidgetsPop';
import { GridBoard } from '../canvas/GridBoard';
import '../canvas/widgets';
import { ColourField, Icon, IconButton, Popover, SearchBox, Segmented, Select, Tree, notify, type TreeNode } from '../ui';
import { redo, sayResult, tracked, undo } from '../xo/undo';
import { t } from '../xo/text';
import { useStore } from '../xo/store';

const ID = 'dock';
/** The dock is narrow, so its board has 6 columns, not the canvas's 24. */
const COLUMNS = 6;
const PATTERNS = ['none', 'grid', 'dots', 'ruled', 'diagonal'];
const VARS = ['nh', 'nc', 'ah', 'ac', 'wh', 'al', 'ad', 'pl'];
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;
const PLACED = /^[a-z0-9_-]{1,40}(:\d{1,3})?$/;
const SAVE_MS = 400;

/** The dock's own colours, background and pattern. */
export interface DockLook { theme: string; bg: string; pattern: string }
/** The `dock` item: where each placed widget sits, and the dock's look. */
export interface DockData { items: Record<string, Geo>; look: DockLook }

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
const familyTheme = (id: string) => FAMILIES.flatMap((f) => f.themes).find((th) => th.id === id);
const xoThemes = (): Record<string, any> => (window.XOLook as any)?.THEMES || {};

/** A saved look cleaned: an unknown theme, a bad colour or an unknown pattern falls back to the app's own. */
export function cleanDockLook(raw: unknown): DockLook {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  let theme = typeof r.theme === 'string' ? r.theme.slice(0, 60) : '';
  if (theme.startsWith('fam:')) { if (!familyTheme(theme)) theme = ''; } else if (theme && !xoThemes()[theme]) theme = '';
  return {
    theme,
    bg: typeof r.bg === 'string' && HEX.test(r.bg) ? r.bg.toLowerCase() : '',
    pattern: PATTERNS.includes(r.pattern as string) ? (r.pattern as string) : 'none',
  };
}

/** The saved dock cleaned: only known widgets, sizes inside the 6 columns. */
export function readDock(raw: unknown): DockData {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const items: Record<string, Geo> = {};
  for (const [id, g] of Object.entries(d.items && typeof d.items === 'object' ? d.items : {})) {
    const geo = g as Record<string, unknown>;
    if (!PLACED.test(id) || !geo || typeof geo !== 'object' || !WIDGETS[typeOf(id)]) continue;
    const n = (v: unknown, def: number) => (Number.isFinite(v) ? Math.max(0, Math.round(v as number)) : def);
    items[id] = { x: n(geo.x, 0), y: n(geo.y, 0), w: Math.max(1, Math.min(COLUMNS, n(geo.w, COLUMNS))), h: Math.max(2, n(geo.h, 8)) };
  }
  return { items, look: cleanDockLook(d.look) };
}

const freeId = (items: Record<string, Geo>, type: string): string | null => {
  if (!items[type]) return type;
  for (let n = 2; n < 100; n++) if (!items[`${type}:${n}`]) return `${type}:${n}`;
  return null;
};

/** Sets the dock's colours, background and pattern on its surface. Widgets inside read the same tokens. */
function paintDock(root: HTMLElement, look: DockLook): void {
  const th: Record<string, number> | null = look.theme.startsWith('fam:') ? familyTheme(look.theme)?.c ?? null : look.theme ? xoThemes()[look.theme] ?? null : null;
  root.classList.toggle('themed', !!th);
  for (const k of VARS) {
    if (th) root.style.setProperty(`--${k}`, String(th[k])); else root.style.removeProperty(`--${k}`);
  }
  if (look.bg) root.style.setProperty('--dock-bg', look.bg); else root.style.removeProperty('--dock-bg');
  root.dataset.pattern = look.pattern;
}

/** One widget's card in the dock: its icon, name and a remove button over the body (port of widgetCard with onRemove). */
function DockCard({ id, onRemove }: { id: string; onRemove: () => void }) {
  const type = typeOf(id);
  const def = WIDGETS[type];
  const ctx = useMemo<WidgetCtx>(() => ({ id, type, canvasId: null, opts: optsFor(type, {}), setOpts: () => {} }), [id, type]);
  const title = t(def.title);
  return (
    <section className="grid-stack-item-content xo-w" aria-label={title}>
      <div className="xo-w-head">
        <span className="xo-w-ico" aria-hidden="true"><Icon value={widgetIcon(id)} /></span>
        <h2 className="xo-w-title">{title}</h2>
        <IconButton icon="tabler/x" label={t('pane.dock.remove', { name: title })} className="xo-w-btn" onClick={onRemove} />
      </div>
      <div className="xo-w-body">
        <Guard><def.Body ctx={ctx} /></Guard>
      </div>
    </section>
  );
}

/** The Add a widget list: the registry's widgets in groups, filtered by a search box. */
function AddList({ onPick }: { onPick: (type: string) => void }) {
  const [q, setQ] = useState('');
  const nodes = useMemo<TreeNode[]>(() => {
    const needle = q.trim().toLowerCase();
    const byGroup = new Map<string, TreeNode[]>(WIDGET_GROUPS.map((g) => [g, []]));
    for (const w of Object.values(WIDGETS).filter((x) => widgetOn(x.id))) {
      const name = t(w.title);
      if (needle && !name.toLowerCase().includes(needle)) continue;
      byGroup.get(byGroup.has(w.group) ? w.group : 'other')!.push({ key: w.id, label: name, icon: widgetIcon(w.id) });
    }
    return WIDGET_GROUPS.filter((g) => byGroup.get(g)!.length).map((g) => ({ key: `group:${g}`, label: t(`canvas.groups.${g}`), open: true, children: byGroup.get(g)! }));
  }, [q]);
  return (
    <div className="xo-widgets">
      <div className="fold-row xo-find-row">
        <SearchBox label={t('pane.dock.search')} placeholder={t('pane.dock.search')} value={q} onInput={setQ} />
      </div>
      {nodes.length ? null : <p className="empty">{t('canvas.widgets_none')}</p>}
      <div className="xo-wgroups">
        <Tree
          key={q ? 'found' : 'all'}
          label={t('pane.dock.add')}
          nodes={nodes}
          onSelect={(key) => { if (!key.startsWith('group:')) onPick(key); }}
        />
      </div>
    </div>
  );
}

const sourceOf = (l: DockLook): 'app' | 'xo' | 'family' | 'custom' => (l.theme.startsWith('fam:') ? 'family' : l.theme ? 'xo' : l.bg ? 'custom' : 'app');

/** The Style form: the colours come from one source at a time (the app's own, an XO theme, a palette family or a colour of the owner's own), and a pattern. */
function DockStyle({ look, onLook }: { look: DockLook; onLook: (look: DockLook) => void }) {
  const themes = useMemo(() => Object.entries(xoThemes()).map(([id, th]) => [id, String(th.name || id)] as [string, string]), []);
  const families = useMemo(() => FAMILIES.map((f) => [f.name, f.themes.map((th) => [th.id, th.name] as [string, string])] as [string, [string, string][]]), []);
  const [st, setSt] = useState(() => ({
    source: sourceOf(look),
    xo: look.theme && !look.theme.startsWith('fam:') ? look.theme : themes[0]?.[0] || '',
    family: look.theme.startsWith('fam:') ? look.theme : FAMILIES[0]?.themes[0]?.id || '',
    bg: look.bg || '#808080',
    pattern: look.pattern,
  }));
  const apply = (next: typeof st) => {
    setSt(next);
    const pick = { app: { theme: '', bg: '' }, xo: { theme: next.xo, bg: '' }, family: { theme: next.family, bg: '' }, custom: { theme: '', bg: next.bg } }[next.source];
    onLook(cleanDockLook({ ...pick, pattern: next.pattern }));
  };
  return (
    <div className="xo-pop-body dock-style">
      <Segmented
        label={t('pane.dock.theme_label')}
        options={[['app', t('pane.dock.source_app')], ['xo', t('pane.dock.source_xo')], ['family', t('pane.dock.source_family')], ['custom', t('pane.dock.source_custom')]]}
        value={st.source}
        onChange={(v) => apply({ ...st, source: v as typeof st.source })}
      />
      <div className="dock-style-area">
        {st.source === 'xo' ? (
          <Select aria-label={t('pane.dock.source_xo')} options={themes} value={st.xo} onChange={(e) => apply({ ...st, xo: e.target.value })} />
        ) : st.source === 'family' ? (
          <Select aria-label={t('pane.dock.source_family')} options={families} value={st.family} onChange={(e) => apply({ ...st, family: e.target.value })} />
        ) : st.source === 'custom' ? (
          <ColourField value={st.bg} label={t('pane.dock.bg_label')} onChange={(v) => apply({ ...st, bg: v })} />
        ) : (
          <p className="hint">{t('pane.dock.source_app_hint')}</p>
        )}
      </div>
      <label className="dock-style-pattern">
        <span className="label">{t('pane.dock.pattern_label')}</span>
        <Select
          aria-label={t('pane.dock.pattern_label')}
          options={PATTERNS.map((k) => [k, t(`canvas.patterns.${k}`)] as [string, string])}
          value={st.pattern}
          onChange={(e) => apply({ ...st, pattern: e.target.value })}
        />
      </label>
    </div>
  );
}

/**
 * The side widgets: a tool row (Add a widget, Style) over a GridStack board of widget cards, kept in the `dock` item (port of
 * dock.js). Every change is one step in the `dock` undo scope; Ctrl+Z inside the dock undoes it.
 */
export function Dock() {
  const raw = useStore((s) => JSON.stringify(s.get(ID)?.data ?? null), []);
  const data = useMemo(() => readDock(JSON.parse(raw)), [raw]);
  const dataRef = useRef(data);
  dataRef.current = data;
  const rootRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLElement | null>(null);
  const styleRef = useRef<HTMLElement | null>(null);
  const [adding, setAdding] = useState(false);
  const [styling, setStyling] = useState(false);
  const [live, setLive] = useState<DockLook | null>(null);
  const later = useRef<{ timer: number; run: () => void } | null>(null);

  /** One undo step: mutate a copy of the dock, save it and record the item before and after. */
  const commit = useCallback((label: string, mutate: (d: DockData) => void): Promise<void> => {
    const next = structuredClone(dataRef.current);
    mutate(next);
    dataRef.current = next;
    return tracked('dock', label, [ID], () => store.save(ID, ID, next, { silent: true }), { [ID]: ID }).catch(fail) as Promise<void>;
  }, []);
  /** Runs fn after a pause, replacing a waiting one, so a drag or a colour slide is one step. */
  const soon = useCallback((fn: () => void) => {
    if (later.current) window.clearTimeout(later.current.timer);
    const run = () => { later.current = null; fn(); };
    later.current = { timer: window.setTimeout(run, SAVE_MS), run };
  }, []);
  useEffect(() => () => {
    if (later.current) { window.clearTimeout(later.current.timer); later.current.run(); }
  }, []);

  const ids = useMemo(() => Object.keys(data.items).sort((a, b) => data.items[a].y - data.items[b].y || data.items[a].x - data.items[b].x), [data]);
  const geo = useCallback((id: string) => dataRef.current.items[id] ?? data.items[id], [data]);
  const look = live ?? data.look;
  useLayoutEffect(() => { if (rootRef.current) paintDock(rootRef.current, look); }, [look]);

  const onChange = useCallback((next: Record<string, Geo>) => {
    const same = Object.entries(next).every(([id, g]) => {
      const now = dataRef.current.items[id];
      return !now || (now.x === g.x && now.y === g.y && now.w === g.w && now.h === g.h);
    });
    if (same) return;
    soon(() => {
      void commit(t('pane.dock.label'), (d) => {
        for (const [id, g] of Object.entries(next)) if (d.items[id]) d.items[id] = { x: g.x, y: g.y, w: g.w, h: g.h };
      });
    });
  }, [commit, soon]);

  const add = (type: string) => {
    const id = freeId(dataRef.current.items, type);
    if (!id) return;
    setAdding(false);
    void commit(t('pane.dock.add'), (d) => {
      const bottom = Object.values(d.items).reduce((m, g) => Math.max(m, g.y + g.h), 0);
      d.items[id] = { x: 0, y: bottom, w: COLUMNS, h: Math.min(WIDGETS[type].h || 8, 12) };
    });
  };
  const remove = (id: string) => {
    void commit(t('pane.dock.remove', { name: t(WIDGETS[typeOf(id)].title) }), (d) => { delete d.items[id]; });
  };
  const setLook = (next: DockLook) => {
    setLive(next);
    soon(() => { void commit(t('pane.dock.style'), (d) => { d.look = next; }).then(() => setLive(null)); });
  };

  // Ctrl+Z inside the dock undoes the dock's last step; the canvas keeps its own steps.
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest?.(TYPING) || document.querySelector('dialog[open], .xo-menu')) return;
    const combo = comboOf(e.nativeEvent);
    if (combo && combo === keyFor('canvas.undo')) {
      e.preventDefault();
      e.stopPropagation();
      undo('dock').then((r) => sayResult('undo', r)).catch(fail);
    } else if (combo && (combo === keyFor('canvas.redo') || combo === keyFor('canvas.redo_alt'))) {
      e.preventDefault();
      e.stopPropagation();
      redo('dock').then((r) => sayResult('redo', r)).catch(fail);
    }
  };

  return (
    <div ref={rootRef} className="dock-board" onKeyDown={onKey}>
      <div className="dock-tools">
        <span ref={(el) => { addRef.current = el?.querySelector('button') || null; }} style={{ display: 'contents' }}>
          <IconButton icon="tabler/plus" label={t('pane.dock.add')} className="dock-add" aria-haspopup="dialog" onClick={() => setAdding((v) => !v)} />
        </span>
        <span ref={(el) => { styleRef.current = el?.querySelector('button') || null; }} style={{ display: 'contents' }}>
          <IconButton icon="tabler/brush" label={t('pane.dock.style')} className="dock-style" aria-haspopup="dialog" onClick={() => setStyling((v) => !v)} />
        </span>
      </div>
      <p className="empty" hidden={ids.length > 0}>{t('pane.dock.empty')}</p>
      <GridBoard
        className="dock-grid"
        columns={COLUMNS}
        ids={ids}
        geo={geo}
        margin={6}
        float={false}
        onChange={onChange}
        label={t('pane.dock.label')}
        itemProps={(id) => ({ 'data-module': moduleOfWidget(typeOf(id)) || undefined })}
        renderItem={(id) => <DockCard id={id} onRemove={() => remove(id)} />}
      />
      <Popover open={adding} title={t('pane.dock.add')} anchorRef={addRef} form={false} onClose={() => setAdding(false)}>
        <AddList onPick={add} />
      </Popover>
      <Popover open={styling} title={t('pane.dock.style')} anchorRef={styleRef} form onClose={() => setStyling(false)}>
        <DockStyle look={data.look} onLook={setLook} />
      </Popover>
    </div>
  );
}
