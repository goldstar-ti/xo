import { useMemo } from 'react';
import { Button, TabStrip } from '../ui';
import { t } from '../xo/text';
import { Guard } from './WidgetCard';
import { WIDGETS, typeOf } from './registry';
import type { CanvasApi } from './useCanvas';

const safe = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '_');

/** A widget drawn in a side tab: it has no canvas, so it reads the options it kept when it was taken off. */
function PaneBody({ id, api }: { id: string; api: CanvasApi }) {
  const def = WIDGETS[typeOf(id)];
  const optsKey = JSON.stringify(api.active.closed[id]?.opts ?? null);
  const ctx = useMemo(() => api.ctxFor(id, null), [id, optsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="xo-pane-body">
      <Guard><def.Body ctx={ctx} /></Guard>
    </div>
  );
}

/** The side tabs beside the board (port of the pane in canvas.js): open widgets kept in `xo-canvas-pane`, each with Move to canvas. */
export function SidePane({ api }: { api: CanvasApi }) {
  const { paneShown, paneTab, phone } = api;
  if (phone || !paneShown.length) return null;
  return (
    <aside className="xo-pane" aria-label={t('canvas.pane_aria')}>
      <TabStrip
        label={t('canvas.pane_aria')}
        items={paneShown.map((id) => ({ key: id, label: api.paneName(id), closable: true, controls: `xo-pane-${safe(id)}` }))}
        active={paneTab}
        onSelect={api.setPaneActive}
        onClose={api.closePane}
      />
      <div className="xo-tabpanels">
        {paneShown.map((id) => (
          <div key={id} className="xo-tabpanel" role="tabpanel" id={`xo-pane-${safe(id)}`} data-key={id} tabIndex={0} aria-label={api.paneName(id)} hidden={id !== paneTab}>
            <div className="xo-pane-tools">
              <Button className="small" data-fk="pane-back" onClick={() => api.backToCanvas(id)}>{t('canvas.p_to_canvas')}</Button>
            </div>
            <PaneBody id={id} api={api} />
          </div>
        ))}
      </div>
    </aside>
  );
}
