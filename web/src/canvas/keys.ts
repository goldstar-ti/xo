import { matchKey } from '/js/keymap.js';
import { useScreenKeys } from '../shell/keys';
import type { CanvasApi } from './useCanvas';

/** The event the bar listens for to open its Widgets or Layouts popover from a key. */
export const CANVAS_OPEN = 'xo:canvas-open';

/** Asks the canvas bar to open one of its popovers. */
export const openCanvasPanel = (what: 'widgets' | 'layouts'): void => {
  window.dispatchEvent(new CustomEvent(CANVAS_OPEN, { detail: what }));
};

const TYPING = 'input, textarea, select, [contenteditable], wa-input, wa-textarea';

/**
 * The canvas screen's keys (port of onBoardKey and onDocKey): Alt+Arrow moves the widget whose grip has focus and Alt+Shift+Arrow
 * resizes it; Esc leaves Zoom; undo, redo, reset, fit, Widgets, Layouts and the previous and next canvas keys. Silent while the
 * focus is in a field or a dialog or menu is open.
 */
export function useCanvasKeys(api: CanvasApi): void {
  useScreenKeys('canvas', (e) => {
    const grip = (e.target as HTMLElement).closest?.('.xo-w-grip');
    if (grip && e.altKey && e.key.startsWith('Arrow')) {
      const el = grip.closest<HTMLElement>('.grid-stack-item') as (HTMLElement & { gridstackNode?: any }) | null;
      const node = el?.gridstackNode;
      const grid = node?.grid;
      if (!node || !grid) return false;
      const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.key] || 0;
      const dy = { ArrowUp: -1, ArrowDown: 1 }[e.key] || 0;
      if (e.shiftKey) grid.update(el, { w: Math.max(2, node.w + dx), h: Math.max(2, node.h + dy) });
      else grid.update(el, { x: Math.max(0, node.x + dx), y: Math.max(0, node.y + dy) });
      (grip as HTMLElement).focus();
      return true;
    }
    if (document.querySelector('dialog[open], .xo-menu')) return false;
    if (e.key === 'Escape' && api.zoomed) { api.leaveZoom(); return true; }
    if ((e.target as HTMLElement).closest?.(TYPING)) return false;
    const act = matchKey('canvas', e);
    if (act === 'canvas.undo' && api.canUndo) { void api.undo(); return true; }
    if ((act === 'canvas.redo' || act === 'canvas.redo_alt') && api.canRedo) { void api.redo(); return true; }
    if (act === 'canvas.reset') { void api.resetLayout(); return true; }
    if (act === 'canvas.fit') { void api.fitAll(); return true; }
    if (act === 'canvas.widgets') { openCanvasPanel('widgets'); return true; }
    if (act === 'canvas.layouts') { openCanvasPanel('layouts'); return true; }
    if ((act === 'canvas.prev' || act === 'canvas.next') && api.list.length > 1) {
      const at = api.list.findIndex((c) => c.id === api.activeId);
      const d = act === 'canvas.next' ? 1 : -1;
      void api.switchTo(api.list[(at + d + api.list.length) % api.list.length].id);
      return true;
    }
    return false;
  }, !api.phone);
}
