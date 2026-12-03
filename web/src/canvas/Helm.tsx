import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Icon, IconButton, Menu, Popover, type MenuItem } from '../ui';
import { t } from '../xo/text';
import type { Geo } from './model';

const PLAN_W = 96;
const PLAN_H = 60;

/** One block of a canvas plan: a widget's place and size, with its module for the colour. */
export type PlanBlock = Partial<Geo> & { module?: string | null };

/** What the helm and the tab row list for each canvas. */
export interface HelmItem {
  key: string;
  label: string;
  icon: string;
  look?: Record<string, string>;
  /** Read when the chooser draws, so a plan is never stale. */
  blocks: () => PlanBlock[];
}

/** A small plan of a canvas: one rounded block per widget at its place and size. Rows past maxRows are cut off. */
export function PlanSvg({ blocks = [], cols = 24, minRows = 15, maxRows = 45 }: { blocks?: PlanBlock[]; cols?: number; minRows?: number; maxRows?: number }) {
  const ok = blocks.filter((b) => b && [b.x, b.y, b.w, b.h].every(Number.isFinite)) as (Geo & { module?: string | null })[];
  const rows = Math.min(Math.max(minRows, ...ok.map((b) => b.y + b.h)), maxRows);
  const kx = PLAN_W / cols;
  const ky = PLAN_H / rows;
  return (
    <svg viewBox={`0 0 ${PLAN_W} ${PLAN_H}`} preserveAspectRatio="none" className="xo-plan" aria-hidden="true">
      {ok.map((b, i) => (
        <rect
          key={i}
          x={(b.x * kx + 1).toFixed(2)}
          y={(b.y * ky + 1).toFixed(2)}
          width={Math.max(b.w * kx - 2, 1).toFixed(2)}
          height={Math.max(b.h * ky - 2, 1).toFixed(2)}
          rx="1.5"
          data-module={b.module || undefined}
        />
      ))}
    </svg>
  );
}

const countText = (n: number) => (n === 0 ? t('canvas.helm_count_none') : n === 1 ? t('canvas.helm_count_one') : t('canvas.helm_count', { n }));
const safe = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '_');

/** Props of the helm. */
export interface HelmProps {
  label: string;
  items: HelmItem[];
  active: string;
  onSelect: (key: string) => void;
  onRename?: (key: string) => void;
  onCardRename?: (key: string) => void;
  onMove?: (key: string, to: number) => void;
  onDelete?: (key: string) => void;
  onNew?: () => void;
  keys?: { prev: string; next: string };
}

/** The helm: one canvas name with arrows, pips and a chooser of plan cards, in place of a row of tabs (port of helm.js). */
export function Helm({ label, items, active, onSelect, onRename, onCardRename, onMove, onDelete, onNew, keys }: HelmProps) {
  const base = `xh${safe(useId())}`;
  const nameRef = useRef<HTMLButtonElement>(null);
  const after = useRef<(() => void) | null>(null);
  const dragKey = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [focusReq, setFocusReq] = useState<{ key: string; menu: boolean } | null>(null);
  const [dropAt, setDropAt] = useState<{ key: string; side: 'before' | 'after' } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const keysList = items.map((i) => i.key);
  const at = keysList.indexOf(active);
  const item = items[at] || items[0];
  const many = items.length > 1;
  const was = useRef(at);
  const pending = useRef(0);
  const dir = was.current < 0 || at === was.current ? 0 : pending.current || Math.sign(at - was.current);
  useEffect(() => { was.current = at; pending.current = 0; }, [at]);

  const step = (d: number) => {
    if (keysList.length < 2) return;
    pending.current = d;
    onSelect(keysList[(at + d + keysList.length) % keysList.length]);
  };
  const tabId = (key: string) => `${base}-${safe(key)}`;

  const look = item?.look || {};
  const iconOnly = look.show === 'icon' && !!item?.icon;
  const style: Record<string, string> = {};
  for (const [v, k] of [['--helm-ico-ink', 'iconInk'], ['--helm-ico-bg', 'iconBg'], ['--helm-name-ink', 'nameInk'], ['--helm-name-bg', 'nameBg'], ['--helm-btn-bg', 'btnBg']]) {
    if (look[k]) style[v] = look[k];
  }

  const onPipKey = (e: KeyboardEvent) => {
    const tab = (e.target as HTMLElement).closest<HTMLElement>('[role="tab"]');
    if (!tab) return;
    const i = keysList.indexOf(tab.dataset.key || '');
    let to: string | null = null;
    if (e.key === 'ArrowRight') to = keysList[(i + 1) % keysList.length];
    else if (e.key === 'ArrowLeft') to = keysList[(i - 1 + keysList.length) % keysList.length];
    else if (e.key === 'Home') to = keysList[0];
    else if (e.key === 'End') to = keysList[keysList.length - 1];
    else return;
    e.preventDefault();
    onSelect(to);
    requestAnimationFrame(() => document.getElementById(tabId(to as string))?.focus());
  };

  const close = () => setOpen(false);
  const closeThen = (fn: () => void) => { after.current = fn; close(); };
  // What the owner picked in the chooser runs once it has closed and the popover has handed the focus back to the name.
  useEffect(() => {
    if (open || !after.current) return;
    const run = after.current;
    after.current = null;
    queueMicrotask(run);
  }, [open]);
  const move = (key: string, to: number, menu: boolean) => {
    if (!onMove || to < 0 || to >= keysList.length || to === keysList.indexOf(key)) return;
    onMove(key, to);
    setFocusReq({ key, menu });
  };
  useEffect(() => {
    if (!focusReq || !open) return;
    const q = focusReq.menu ? `[data-menu="${CSS.escape(focusReq.key)}"]` : `.xo-helm-card[data-key="${CSS.escape(focusReq.key)}"]`;
    document.querySelector<HTMLElement>(`.xo-helm-cards ${q}`)?.focus();
    setFocusReq(null);
  }, [focusReq, open]);
  useEffect(() => {
    if (open) requestAnimationFrame(() => document.querySelector<HTMLElement>('.xo-helm-cards .xo-helm-card.on')?.focus());
  }, [open]);

  const sideOf = (e: React.DragEvent, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return e.clientX < r.left + r.width / 2 ? 'before' : 'after';
  };

  return (
    <div className="xo-helm">
      <IconButton icon="caret-left" label={t('canvas.helm_prev')} className="xo-helm-step" hidden={!many} aria-keyshortcuts={keys?.prev || undefined} onClick={() => step(-1)} />
      <h1 className="xo-tab on xo-helm-title">
        <button
          ref={nameRef}
          type="button"
          className="xo-helm-name"
          title={t('canvas.helm_choose')}
          aria-haspopup="dialog"
          aria-expanded={open}
          data-show={look.show || 'both'}
          data-icon-only={iconOnly ? 'true' : 'false'}
          data-tid={item?.key}
          style={style as CSSProperties}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="xo-helm-ico" hidden={!item?.icon || look.show === 'name'}>{item?.icon ? <Icon value={item.icon} /> : null}</span>
          <span key={`${item?.key}-${dir}`} className={['xo-helm-text', iconOnly && 'xo-helm-text-hidden', dir > 0 && 'xo-helm-from-next', dir < 0 && 'xo-helm-from-prev'].filter(Boolean).join(' ')}>{item?.label || ''}</span>
          <Icon value="caret-down" cls="xo-helm-caret" />
        </button>
      </h1>
      <IconButton icon="caret-right" label={t('canvas.helm_next')} className="xo-helm-step" hidden={!many} aria-keyshortcuts={keys?.next || undefined} onClick={() => step(1)} />
      <div className="xo-helm-pips" role="tablist" aria-label={label} hidden={!many} onKeyDown={onPipKey}>
        {items.map((it) => {
          const on = it.key === active;
          return (
            <span key={it.key} className={on ? 'xo-tab on' : 'xo-tab'}>
              <button
                type="button"
                role="tab"
                className="xo-helm-pip"
                id={tabId(it.key)}
                data-key={it.key}
                data-tid={it.key}
                aria-label={it.label}
                title={it.label}
                aria-selected={on}
                tabIndex={on ? 0 : -1}
                onClick={() => onSelect(it.key)}
                onDoubleClick={onRename ? () => onRename(it.key) : undefined}
              >
                {it.icon ? <Icon value={it.icon} /> : <span className="xo-helm-dot" aria-hidden="true" />}
              </button>
            </span>
          );
        })}
      </div>
      <Popover open={open} title={label} anchorRef={nameRef} form={false} onClose={close}>
        <div className="xo-helm-cards">
          {items.map((it, i) => {
            const blocks = it.blocks();
            const on = it.key === active;
            const rename = onCardRename || onRename;
            const rows: MenuItem[] = [
              rename ? { label: t('canvas.card_rename'), icon: 'pencil-simple', run: () => closeThen(() => rename(it.key)) } : null,
              onMove && i > 0 ? { label: t('canvas.card_left'), icon: 'caret-left', run: () => move(it.key, i - 1, true) } : null,
              onMove && i < items.length - 1 ? { label: t('canvas.card_right'), icon: 'caret-right', run: () => move(it.key, i + 1, true) } : null,
              onDelete && items.length > 1 ? { label: t('canvas.card_delete'), icon: 'trash', run: () => closeThen(() => onDelete(it.key)) } : null,
            ].filter(Boolean) as MenuItem[];
            const cls = ['xo-tab', 'xo-helm-cardwrap', dropAt?.key === it.key && `xo-helm-drop-${dropAt.side}`].filter(Boolean).join(' ');
            return (
              <span
                key={it.key}
                className={cls}
                data-wrap={it.key}
                onDragOver={onMove ? (e) => {
                  if (dragKey.current == null || dragKey.current === it.key) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setDropAt({ key: it.key, side: sideOf(e, e.currentTarget) });
                } : undefined}
                onDragLeave={onMove ? (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropAt(null); } : undefined}
                onDrop={onMove ? (e) => {
                  if (dragKey.current == null || dragKey.current === it.key) return;
                  e.preventDefault();
                  const from = keysList.indexOf(dragKey.current);
                  const j = keysList.indexOf(it.key);
                  const later = sideOf(e, e.currentTarget) === 'after';
                  const to = later ? (j > from ? j : j + 1) : (j > from ? j - 1 : j);
                  const key = dragKey.current;
                  dragKey.current = null;
                  setDropAt(null);
                  setDragging(null);
                  move(key, to, false);
                } : undefined}
              >
                <button
                  type="button"
                  className={['xo-helm-card', on && 'on', dragging === it.key && 'xo-helm-dragging'].filter(Boolean).join(' ')}
                  data-key={it.key}
                  data-tid={it.key}
                  aria-current={on ? 'true' : undefined}
                  draggable={onMove ? true : undefined}
                  onClick={() => closeThen(on ? () => {} : () => onSelect(it.key))}
                  onKeyDown={(e) => {
                    if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
                    e.preventDefault();
                    move(it.key, keysList.indexOf(it.key) + (e.key === 'ArrowLeft' ? -1 : 1), false);
                  }}
                  onDragStart={(e) => {
                    dragKey.current = it.key;
                    setDragging(it.key);
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', it.key);
                  }}
                  onDragEnd={() => { dragKey.current = null; setDragging(null); setDropAt(null); }}
                >
                  <PlanSvg blocks={blocks} />
                  <span className="xo-helm-card-name">{it.icon ? <Icon value={it.icon} /> : null}{it.label}</span>
                  <span className="xo-helm-card-count">{countText(blocks.length)}</span>
                </button>
                {rows.length ? <Menu label={t('canvas.card_menu', { name: it.label })} items={rows} className="xo-helm-card-menu" data-menu={it.key} /> : null}
              </span>
            );
          })}
          {onNew ? (
            <button type="button" className="xo-helm-card xo-helm-new" onClick={() => closeThen(onNew)}>
              <Icon value="plus" />
              <span className="xo-helm-card-name">{t('canvas.new')}</span>
            </button>
          ) : null}
        </div>
      </Popover>
    </div>
  );
}
