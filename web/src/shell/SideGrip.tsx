import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { t } from '../xo/text';
import { useLook } from '../xo/look';

/** The Ribbon kit on a wide window draws the side bar as a rail with its own width (railW). */
const isRail = () =>
  document.documentElement.dataset.kit === 'ribbon' && window.matchMedia('(min-width: 100rem)').matches;
const range = (): [number, number] => (isRail() ? [64, 200] : [180, 420]);
const clampW = (w: number) => Math.round(Math.min(range()[1], Math.max(range()[0], w)));

/** The handle on the side bar's right edge: drag, or focus it and use the arrow keys. Double-click resets. */
export function SideGrip() {
  const { L, prefs } = useLook();
  const ref = useRef<HTMLDivElement>(null);
  const [, redraw] = useState(0);
  useEffect(() => {
    const on = () => redraw((n) => n + 1);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  const prop = () => (isRail() ? 'railW' : 'sideW');
  const cur = (): number => prefs[prop()];
  const commit = (w: number) =>
    L.change((s) => { s.prefs[prop()] = clampW(w); }, { quiet: true });

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const grip = ref.current;
    if (e.button !== 0 || !grip) return;
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    const root = document.documentElement;
    const left = grip.parentElement!.getBoundingClientRect().left;
    const zoom = parseFloat(getComputedStyle(root).getPropertyValue('--zoom')) || 1;
    const cssVar = isRail() ? '--rail-w' : '--side-w';
    let w = cur();
    root.classList.add('side-dragging');
    const move = (ev: globalThis.PointerEvent) => {
      w = clampW((ev.clientX - left) / zoom);
      root.style.setProperty(cssVar, `${w}px`);
      grip.setAttribute('aria-valuenow', String(w));
    };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      root.classList.remove('side-dragging');
      commit(w);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up, { once: true });
    grip.addEventListener('pointercancel', up, { once: true });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = ({ ArrowLeft: -16, ArrowRight: 16, Home: -999, End: 999 } as Record<string, number>)[e.key];
    if (step === undefined) return;
    e.preventDefault();
    commit(cur() + step);
  };

  return (
    <div
      ref={ref}
      className="side-grip"
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t('app.side.resize')}
      title={t('app.side.resize')}
      aria-valuemin={range()[0]}
      aria-valuemax={range()[1]}
      aria-valuenow={cur()}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={() => commit(isRail() ? 88 : 240)}
    />
  );
}
