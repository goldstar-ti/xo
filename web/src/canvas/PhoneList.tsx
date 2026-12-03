import { moduleOfWidget } from '/js/modules.js';
import { t } from '../xo/text';
import { WidgetCard } from './WidgetCard';
import { typeOf } from './registry';
import type { CanvasApi } from './useCanvas';

/**
 * The phone's board: widgets in `phone.order`, then reading order, one under another; `phone.hidden` is skipped. Nothing is
 * dragged and no geometry is ever written, so the phone never rewrites the desktop layout. Arrange arrives with R8i.
 */
export function PhoneList({ api }: { api: CanvasApi }) {
  const { active, ids } = api;
  const order = active.phone.order.filter((id) => ids.includes(id));
  const all = [...order, ...ids.filter((id) => !order.includes(id))];
  const hid = new Set(active.phone.hidden);
  const shown = all.filter((id) => !hid.has(id));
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
          <WidgetCard id={id} api={api} />
        </div>
      ))}
      {!shown.length && all.length ? <p className="empty">{t('canvas.phone_all_hidden')}</p> : null}
    </div>
  );
}
