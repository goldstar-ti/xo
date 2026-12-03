import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { KeyCaps } from './KeyCaps';

const SEL = '[title], [data-tip-title], [data-tip]';
const GAP = 6;
const EDGE = 8;

interface TipState {
  on: boolean;
  title: string;
  help: string;
  keys: string[];
  left: number;
  top: number;
}

const EMPTY: TipState = { on: false, title: '', help: '', keys: [], left: 0, top: 0 };

/** Rich tooltip host driven by title, data-tip-title, data-tip and aria-keyshortcuts, matching tip.js. */
export function Tips() {
  const [state, setState] = useState<TipState>(EMPTY);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let target: HTMLElement | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let px: number | null = null;
    let py: number | null = null;
    let viaPointer = false;

    const plain = () => window.XOLook?.prefs?.tips === 'plain';

    const prepare = (el: HTMLElement) => {
      if (plain()) return;
      if (el.hasAttribute('title')) {
        const v = el.getAttribute('title');
        if (v) el.dataset.tipTitle = v;
        el.dataset.tipMoved = '1';
        el.removeAttribute('title');
      }
    };

    const hide = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (target) target.removeAttribute('aria-describedby');
      target = null;
      setState(EMPTY);
    };

    const show = (el: HTMLElement) => {
      if (plain() || !el.isConnected) return;
      const title = el.dataset.tipTitle || el.getAttribute('aria-label') || '';
      const help = el.dataset.tip || '';
      const keys = (el.getAttribute('aria-keyshortcuts') || '').split(/\s+/).filter(Boolean);
      if (!title && !help) return;
      if (help) el.setAttribute('aria-describedby', 'xo-tip');
      target = el;
      const a = el.getBoundingClientRect();
      const box = boxRef.current;
      const w = box?.offsetWidth || 160;
      const hgt = box?.offsetHeight || 36;
      const vw = document.documentElement.clientWidth;
      let top: number;
      let cx = a.left + a.width / 2;
      if (viaPointer && px !== null && py !== null) {
        const gap = Number(window.XOLook?.prefs?.tipGap ?? 16);
        cx = px;
        top = py - gap - hgt;
        if (top < EDGE) top = py + gap + 24;
      } else {
        top = a.top - GAP - hgt;
        if (top < EDGE) top = a.bottom + GAP;
      }
      const left = Math.min(Math.max(cx - w / 2, EDGE), Math.max(vw - w - EDGE, EDGE));
      setState({ on: true, title, help, keys, left, top: Math.max(top, EDGE) });
    };

    const arm = (el: HTMLElement, delay: number, pointer: boolean) => {
      prepare(el);
      if (plain() || el === target) return;
      hide();
      viaPointer = pointer;
      timer = setTimeout(() => show(el), delay);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') {
        px = e.clientX;
        py = e.clientY;
      }
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      onMove(e);
      const el = (e.target as HTMLElement)?.closest?.<HTMLElement>(SEL);
      if (el) arm(el, Number(window.XOLook?.prefs?.tipDelay ?? 450), true);
    };
    const onOut = (e: PointerEvent) => {
      if (!target && !timer) return;
      const el = (e.target as HTMLElement)?.closest?.<HTMLElement>(SEL);
      if (el && !el.contains(e.relatedTarget as Node)) hide();
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = (e.target as HTMLElement)?.closest?.<HTMLElement>(SEL);
      if (el) arm(el, 150, false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerover', onOver, { passive: true });
    document.addEventListener('pointerout', onOut);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', hide);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      hide();
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('pointerout', onOut);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return createPortal(
    <div
      ref={boxRef}
      id="xo-tip"
      role="tooltip"
      className={state.on ? 'xo-tip on' : 'xo-tip'}
      style={{ left: `${state.left}px`, top: `${state.top}px` }}
    >
      {state.title ? <strong>{state.title}</strong> : null}
      {state.help ? <p>{state.help}</p> : null}
      {state.keys.length ? (
        <span className="xo-tip-keys">
          {state.keys.map((k, i) => (
            <KeyCaps key={i} label={k} />
          ))}
        </span>
      ) : null}
    </div>,
    document.body,
  );
}
