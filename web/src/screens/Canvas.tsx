import { useEffect } from 'react';
import { matchKey } from '/js/keymap.js';
import { moduleOfWidget } from '/js/modules.js';
import { CanvasBar } from '../canvas/CanvasBar';
import { GridBoard } from '../canvas/GridBoard';
import { PhoneList } from '../canvas/PhoneList';
import { WidgetCard } from '../canvas/WidgetCard';
import { typeOf } from '../canvas/registry';
import { useCanvas } from '../canvas/useCanvas';
import { useScreenKeys } from '../shell/keys';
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

  // Ctrl+Z undoes and Ctrl+Shift+Z or Ctrl+Y redoes, unless the focus is in a field.
  useScreenKeys('canvas', (e) => {
    if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable], dialog[open]')) return false;
    const act = matchKey('canvas', e);
    if (act === 'canvas.undo' && api.canUndo) { void api.undo(); return true; }
    if ((act === 'canvas.redo' || act === 'canvas.redo_alt') && api.canRedo) { void api.redo(); return true; }
    if (act === 'canvas.reset') { void api.resetLayout(); return true; }
    if (act === 'canvas.fit') { void api.fitAll(); return true; }
    return false;
  }, !phone);

  const margin = Math.round(((look.wGap as number | undefined) ?? 8) / 2);
  return (
    <div className="xo-canvas">
      <div className="xo-canvas-main">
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
              class: active.rolled[id] ? 'xo-w-rolled' : undefined,
            })}
          />
        )}
      </div>
    </div>
  );
}
