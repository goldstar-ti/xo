import { Component, useLayoutEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon, IconButton } from '../ui';
import { t } from '../xo/text';
import { WidgetOptions } from './Options';
import { WIDGETS, WLOOK_CHOICES, cleanWidgetLook, typeOf, widgetIcon, type WidgetTool } from './registry';
import type { CanvasApi } from './useCanvas';

/** Catches a widget that throws, so one widget cannot break the board. */
export class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err: Error, info: ErrorInfo) { console.error('widget failed', err, info.componentStack); }
  render() { return this.state.failed ? <p className="empty">{t('canvas.r.widget_failed')}</p> : this.props.children; }
}

/** The widget's own look: data attributes the CSS twins read, and two variables for the background and blur (port of paintLook). */
function paintLook(content: HTMLElement, raw: unknown): void {
  const look = cleanWidgetLook(raw) || {};
  for (const k of Object.keys(WLOOK_CHOICES)) {
    const key = `own${k[0].toUpperCase()}${k.slice(1)}`;
    if (look[k]) content.dataset[key] = look[k]; else delete content.dataset[key];
  }
  const op = look.op ?? 100;
  if (look.bg) content.style.setProperty('--own-bg', `color-mix(in oklch, ${look.bg} ${op}%, transparent)`);
  else if (look.op !== undefined) content.style.setProperty('--own-bg', `color-mix(in oklch, var(--c-w-bg) ${op}%, transparent)`);
  else content.style.removeProperty('--own-bg');
  if (look.blur) content.style.setProperty('--own-blur', `${look.blur}px`); else content.style.removeProperty('--own-blur');
}

/** Hides tools from the right until the title bar no longer overflows. */
function fitTools(head: HTMLElement): void {
  const tools = [...head.querySelectorAll<HTMLElement>('.xo-w-tools > button')];
  if (!tools.length) return;
  for (const b of tools) b.hidden = false;
  const widths = tools.map((b) => b.offsetWidth);
  let excess = head.scrollWidth - head.clientWidth;
  for (let i = tools.length - 1; i >= 0 && excess > 0; i--) {
    tools[i].hidden = true;
    excess -= widths[i];
  }
}

interface MenuEntry { label: string; ico?: string; run: () => void }

/** The More menu: the tools the title bar had no room for, then Move to another canvas (port of openMenu). */
function MoreMenu({ opener, name, groups, onClose }: { opener: HTMLElement; name: string; groups: { label?: string; rule?: boolean; entries: MenuEntry[] }[]; onClose: (refocus: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = opener.getBoundingClientRect();
    const w = el.offsetWidth;
    el.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w))}px`;
    el.style.top = `${Math.min(window.innerHeight - el.offsetHeight - 8, r.bottom + 4)}px`;
    (el.querySelector<HTMLElement>('[role="menuitem"]') || el.querySelector<HTMLElement>('button'))?.focus();
    const outside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!el.contains(target) && !opener.contains(target)) onClose(false);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [opener, onClose]);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const items = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') || [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown' && items.length) { e.preventDefault(); items[(at + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp' && items.length) { e.preventDefault(); items[(at - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Home' && items.length) { e.preventDefault(); items[0].focus(); }
    else if (e.key === 'End' && items.length) { e.preventDefault(); items[items.length - 1].focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); onClose(true); }
  };
  return createPortal(
    <div ref={ref} className="xo-menu" role="menu" aria-label={t('canvas.w_more', { name })} onKeyDown={onKeyDown}>
      <div className="xo-menu-bar"><IconButton icon="x" label={t('common.close')} className="xo-menu-x" onClick={() => onClose(true)} /></div>
      {groups.map((g, i) => (
        <div key={i} role="presentation">
          {g.rule ? <hr className="xo-menu-sep" /> : null}
          {g.label ? <p className="xo-menu-label" role="presentation">{g.label}</p> : null}
          {g.entries.map((en, j) => (
            <button key={j} type="button" role="menuitem" className="xo-menu-item" tabIndex={-1} onClick={() => { onClose(false); en.run(); }}>
              {en.ico ? <Icon value={en.ico} /> : null}
              {en.label}
            </button>
          ))}
        </div>
      ))}
    </div>,
    document.body,
  );
}

/** One widget's card: title bar with its tools, Roll up, More, grip and Take off, and the body (port of widgetEl). */
export function WidgetCard({ id, api }: { id: string; api: CanvasApi }) {
  const def = WIDGETS[typeOf(id)];
  const { phone, active } = api;
  const name = api.nameOf(id);
  const rolled = !!active.rolled[id];
  const raw = active.opts[id];
  const optsKey = JSON.stringify(raw ?? null);
  const ctx = useMemo(() => api.ctxFor(id), [id, api.activeId, optsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const [again, setAgain] = useState(0);
  const sectionRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [optsAnchor, setOptsAnchor] = useState<HTMLElement | null>(null);
  const [optsOpen, setOptsOpen] = useState(false);
  const optsRef = useMemo(() => ({ current: optsAnchor }), [optsAnchor]);
  /** Opens Options beside the button that asked, or beside More when that button is hidden or the menu asked. */
  const openOptions = (opener?: HTMLElement) => {
    const el = opener && opener.isConnected && !opener.hidden ? opener : sectionRef.current?.querySelector<HTMLElement>('.xo-w-more') ?? null;
    setOptsAnchor(el);
    setOptsOpen(true);
  };

  useLayoutEffect(() => { if (sectionRef.current) paintLook(sectionRef.current, raw?.look); }, [optsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const head = headRef.current;
    if (!head || phone || typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(() => fitTools(head));
    ro.observe(head);
    return () => ro.disconnect();
  }, [phone]);

  const own: WidgetTool[] = useMemo(() => {
    try {
      return (def.tools?.(ctx) || []).filter((d) => d && /^[a-z0-9-]{1,30}$/.test(d.key) && d.label).map((d) => ({ ...d, ico: d.ico || 'dots-three' }));
    } catch (err) {
      console.error(`widget ${id} tools failed`, err);
      return [];
    }
  }, [ctx]); // eslint-disable-line react-hooks/exhaustive-deps
  const zoomed = api.zoomed === id;
  const focused = api.focusId === id;
  const tools: WidgetTool[] = [
    { key: 'refresh', ico: 'arrow-clockwise', label: t('canvas.m_refresh'), run: () => setAgain((n) => n + 1) },
    zoomed
      ? { key: 'zoom', ico: 'magnifying-glass-plus', label: t('canvas.leave_zoom'), run: () => api.unzoom() }
      : { key: 'zoom', ico: 'magnifying-glass-plus', label: t('canvas.m_zoom'), run: () => api.zoom(id) },
    focused
      ? { key: 'focus', ico: 'eye-closed', label: t('canvas.leave_focus'), run: () => { void api.unfocus(); }, pressed: true }
      : { key: 'focus', ico: 'eye-closed', label: t('canvas.m_focus'), run: () => { void api.focusOn(id); } },
    { key: 'fit', ico: 'arrows-out-line-vertical', label: t('canvas.m_fit'), run: () => { void api.fitWidget(id); } },
    { key: 'reset', ico: 'arrow-counter-clockwise', label: t('canvas.m_reset_size'), run: () => { void api.resetSize(id); } },
    { key: 'options', ico: 'tabler/adjustments', label: t('canvas.m_options'), run: (a) => openOptions(a) },
    ...own,
    { key: 'pane', ico: 'sidebar-simple', label: t('canvas.m_to_pane'), run: () => { void api.toPane(id); } },
  ];

  const openMenu = (opener: HTMLElement) => {
    if (menu) { setMenu(null); return; }
    setMenu(opener);
  };
  const gone = (sel: string) => {
    const b = sectionRef.current?.querySelector(sel);
    return !!b && getComputedStyle(b).display === 'none';
  };
  const menuGroups = () => {
    const sec = sectionRef.current;
    const allGone = gone('.xo-w-tools');
    const hidden = new Set(allGone ? tools.map((d) => d.key) : [...(sec?.querySelectorAll<HTMLElement>('.xo-w-tools > [hidden]') || [])].map((b) => b.dataset.tool));
    const always = new Set(['refresh', 'reset', 'options', ...own.map((d) => d.key), 'pane']);
    const entry = (d: WidgetTool): MenuEntry => ({ label: d.label, ico: d.ico, run: () => d.run() });
    const first = [
      ...tools.filter((d) => always.has(d.key)).map(entry),
      ...tools.filter((d) => hidden.has(d.key) && !always.has(d.key)).map(entry),
    ];
    if (gone('.xo-w-roll')) first.push({ label: rolled ? t('canvas.w_unroll') : t('canvas.w_roll'), ico: rolled ? 'caret-down' : 'caret-up', run: () => { void api.toggleRoll(id); } });
    if (gone('.xo-w-close')) first.push({ label: t('canvas.w_close', { name }), ico: 'x', run: () => { void api.closeWidget(id); } });
    const others = api.list.filter((e) => e.id !== api.activeId);
    return [
      { label: t('canvas.m_this_widget'), entries: first },
      ...(others.length ? [{ rule: true, label: t('canvas.m_move_to'), entries: others.map((e) => ({ label: e.data.title, run: () => { void api.moveTo(id, e.id); } })) }] : []),
    ];
  };

  const btn = (cls: string, label: string, icon: string, extra: Record<string, unknown> = {}) => (
    <IconButton icon={icon} label={label} className={`xo-w-btn ${cls}`} {...extra} />
  );
  const focusMore = () => sectionRef.current?.querySelector<HTMLElement>('.xo-w-more')?.focus();
  const hideHead = def.opts?.some((o) => o.k === 'heading') && ctx.opts.heading === false;

  return (
    <section ref={sectionRef} className="grid-stack-item-content xo-w" aria-label={name}>
      <div ref={headRef} className="xo-w-head">
        <span className="xo-w-ico" aria-hidden="true"><Icon value={widgetIcon(id)} /></span>
        <h2 className="xo-w-title">{name}</h2>
        {phone ? null : (
          <span className="xo-w-tools">
            {tools.map((d) => (
              <IconButton key={d.key} icon={d.ico} label={d.label} className="xo-w-btn xo-w-tool" data-tool={d.key} aria-pressed={d.pressed || undefined} onClick={(e) => d.run(e.currentTarget)} />
            ))}
          </span>
        )}
        {phone ? null : (
          <span className="xo-w-actions">
            {btn('xo-w-roll', rolled ? t('canvas.w_unroll') : t('canvas.w_roll'), rolled ? 'caret-down' : 'caret-up', { onClick: () => { void api.toggleRoll(id); } })}
              <IconButton
                icon="dots-three"
                label={t('canvas.w_more', { name })}
                className="xo-w-btn xo-w-more"
                aria-haspopup="menu"
                aria-expanded={!!menu}
                onClick={(e) => openMenu(e.currentTarget)}
              />
            {btn('xo-w-grip', t('canvas.w_move', { name }), 'dots-six-vertical')}
            {btn('xo-w-close', t('canvas.w_close', { name }), 'x', { onClick: () => { void api.closeWidget(id); } })}
          </span>
        )}
      </div>
      <div className={hideHead ? 'xo-w-body xo-hide-head' : 'xo-w-body'}>
        <Guard key={again}>
          <def.Body ctx={ctx} />
        </Guard>
      </div>
      {optsOpen ? <WidgetOptions id={id} api={api} anchorRef={optsRef} onClose={() => setOptsOpen(false)} /> : null}
      {menu ? <MoreMenu opener={menu} name={name} groups={menuGroups()} onClose={(refocus) => { setMenu(null); if (refocus) focusMore(); }} /> : null}
    </section>
  );
}

