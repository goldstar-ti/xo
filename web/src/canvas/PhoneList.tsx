import { useEffect } from 'react';
import { moduleOfWidget } from '/js/modules.js';
import { Button, IconButton } from '../ui';
import { t } from '../xo/text';
import { WidgetCard } from './WidgetCard';
import { typeOf } from './registry';
import type { CanvasApi } from './useCanvas';

/** One Arrange bar over a widget: its name with Up, Down and Hide (port of arrangeBar). */
function ArrangeBar({ id, i, n, api }: { id: string; i: number; n: number; api: CanvasApi }) {
  const name = api.nameOf(id);
  return (
    <div className="xo-arr">
      <span className="xo-arr-name">{name}</span>
      <IconButton icon="arrow-up" label={t('canvas.arr_up', { name })} className="xo-w-btn" data-arr="up" disabled={i === 0} onClick={() => { void api.phoneMove(id, -1); }} />
      <IconButton icon="arrow-down" label={t('canvas.arr_down', { name })} className="xo-w-btn" data-arr="down" disabled={i === n - 1} onClick={() => { void api.phoneMove(id, 1); }} />
      <IconButton icon="eye-slash" label={t('canvas.arr_hide', { name })} className="xo-w-btn" data-arr="hide" onClick={() => { void api.phoneHide(id); }} />
    </div>
  );
}

/**
 * The phone's board: widgets in `phone.order`, then reading order, one under another; `phone.hidden` is skipped. Nothing is
 * dragged and no geometry is ever written, so the phone never rewrites the desktop layout. Arrange moves and hides widgets, one
 * undo step each.
 */
export function PhoneList({ api }: { api: CanvasApi }) {
  const { active, phoneAll, arranging } = api;
  const hid = new Set(active.phone.hidden);
  const shown = phoneAll.filter((id) => !hid.has(id));
  const hiddenIds = phoneAll.filter((id) => hid.has(id));
  const orderKey = phoneAll.join('|') + '#' + active.phone.hidden.join('|');

  // After a move or hide the focus goes back to a control of the same widget (what the step asked for).
  useEffect(() => {
    const want = api.pendingFocus.current;
    if (!want) return;
    api.pendingFocus.current = null;
    document.querySelector<HTMLElement>(`.xo-board ${want.split(', ').join(', .xo-board ')}`)?.focus();
  }, [orderKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="xo-board xo-board-list" role="region" aria-label={t('canvas.board_aria')}>
      {shown.map((id, i) => (
        <div
          key={id}
          className="grid-stack-item xo-w-in"
          style={{ '--i': Math.min(i, 7) } as React.CSSProperties}
          data-widget={id}
          data-module={moduleOfWidget(typeOf(id)) || undefined}
        >
          {arranging ? <ArrangeBar id={id} i={i} n={shown.length} api={api} /> : null}
          <WidgetCard id={id} api={api} />
        </div>
      ))}
      {!shown.length && !arranging && phoneAll.length ? <p className="empty">{t('canvas.phone_all_hidden')}</p> : null}
      {arranging && hiddenIds.length ? (
        <section className="xo-arr-hidden">
          <h3>{t('canvas.arr_hidden')}</h3>
          {hiddenIds.map((id) => (
            <div key={id} className="xo-arr-row" data-hidden-widget={id}>
              <span>{api.nameOf(id)}</span>
              <Button className="small" aria-label={t('canvas.arr_show_for', { name: api.nameOf(id) })} onClick={() => { void api.phoneShow(id); }}>{t('canvas.arr_show')}</Button>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
