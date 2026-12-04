import { useEffect } from 'react';
import { moduleOfWidget } from '/js/modules.js';
import { CanvasBar } from '../canvas/CanvasBar';
import { GridBoard } from '../canvas/GridBoard';
import { useCanvasKeys } from '../canvas/keys';
import { PhoneList } from '../canvas/PhoneList';
import { SidePane } from '../canvas/SidePane';
import { WidgetCard } from '../canvas/WidgetCard';
import { typeOf } from '../canvas/registry';
import { useCanvas } from '../canvas/useCanvas';
import { useLook } from '../xo/look';
import { t } from '../xo/text';

/** The Canvas screen in XOR (/r/#/canvas): a helm over a GridStack board of widgets, or a plain list on a phone. */
export default function Canvas() {
  const api = useCanvas();
  const { look } = useLook();
  const { active, ids, phone } = api;

  useEffect(() => {
    const board = document.querySelector('.xo-board');
    if (!board) return;
    board.setAttribute('data-pattern', active.look.pattern || 'none');
    const el = board as HTMLElement;
    if (active.look.bg) el.style.setProperty('--cv-bg', active.look.bg); else el.style.removeProperty('--cv-bg');
  }, [active.look.bg, active.look.pattern, phone, api.activeId]);

  useCanvasKeys(api);

  const margin = Math.round(((look.wGap as number | undefined) ?? 8) / 2);
  const hasPane = !phone && api.paneShown.length > 0;
  // The widget last clicked or focused is the one Focus shows.
  const noteLast = (e: React.SyntheticEvent) => {
    const id = (e.target as HTMLElement).closest?.<HTMLElement>('[data-widget]')?.dataset.widget;
    if (id) api.noteLast(id);
  };
  return (
    <div className={['xo-canvas', api.zoomed && 'xo-zoom', hasPane && 'xo-has-pane'].filter(Boolean).join(' ')}>
      <div className="xo-canvas-main" onPointerDownCapture={noteLast} onFocusCapture={noteLast}>
        <CanvasBar api={api} />
        {ids.length ? null : <p className="xo-canvas-empty empty">{t('canvas.empty')}</p>}
        {phone ? (
          <PhoneList api={api} />
        ) : (
          <GridBoard
            ids={ids}
            geo={api.geo}
            margin={margin}
            float={active.float}
            onChange={api.setGeometry}
            className="xo-board"
            label={t('canvas.board_aria')}
            renderItem={(id) => <WidgetCard id={id} api={api} />}
            itemProps={(id) => ({
              'data-module': moduleOfWidget(typeOf(id)) || undefined,
              class: [active.rolled[id] && 'xo-w-rolled', api.zoomed === id && 'xo-w-zoomed'].filter(Boolean).join(' ') || undefined,
            })}
          />
        )}
      </div>
      <SidePane api={api} />
    </div>
  );
}
