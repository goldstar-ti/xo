import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { motionStill } from '/js/core.js';
import { Button, PlainLink, Progress } from '../ui';
import { ribbonLayout } from '../xo/look';

/** One step: its name (for the tabs) and its content. */
export interface SittingStep {
  key: string;
  title: string;
  body: ReactNode;
}

/** The words a sitting needs. */
export interface SittingLabels {
  progress: string;
  stepOf: (n: number, total: number) => string;
  back: string;
  next: string;
  tabs: string;
}

/** Props of Sitting. */
export interface SittingProps {
  steps: SittingStep[];
  /** auto: one step at a time below 40rem of its own width. */
  mode: 'auto' | 'always' | 'never';
  /** The save bar: at the end, or on the last step when stepping. */
  finish: ReactNode;
  labels: SittingLabels;
  /** Ids `${idBase}-step-<i>` and `${idBase}-tab-<i>`; buttons data-fk `${idBase}-back` and `${idBase}-next`. */
  idBase: string;
  className?: string;
}

const TABS_FROM = 40 * 16;

/** Questions or sections shown all at once, or one at a time with Back and Next. */
export function Sitting({ steps, mode, finish, labels, idBase, className }: SittingProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const watch = new ResizeObserver(() => {
      const w = el.clientWidth;
      setWidth((prev) => (prev === w ? prev : w));
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const n = steps.length;
  const last = n - 1;
  const cur = Math.min(at, Math.max(0, last));
  const narrow = width ? width < TABS_FROM : matchMedia('(max-width: 39.99rem)').matches;
  const stepping = n >= 2 && (mode === 'always' || (mode === 'auto' && narrow));
  const tabs = stepping && width >= TABS_FROM;
  const tiled = ribbonLayout();

  const go = (i: number, focusTab = false) => {
    const to = Math.min(last, Math.max(0, i));
    setAt(to);
    if (focusTab) {
      requestAnimationFrame(() => tabRefs.current[to]?.focus());
    } else {
      const calm = motionStill() || matchMedia('(prefers-reduced-motion: reduce)').matches;
      requestAnimationFrame(() => headRef.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' }));
    }
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: last }[e.key];
    if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    go(to, true);
  };

  const cls = [className, stepping && 'stepping'].filter(Boolean).join(' ') || undefined;
  return (
    <div ref={rootRef} className={cls} data-sitting={idBase}>
      {tabs ? (
        <div className="checkin-tabs" role="tablist" aria-label={labels.tabs}>
          {steps.map((s, i) => (
            <button
              key={s.key}
              ref={(el) => {
                tabRefs.current[i] = el;
              }}
              type="button"
              role="tab"
              className="checkin-tab"
              id={`${idBase}-tab-${i}`}
              aria-controls={`${idBase}-step-${i}`}
              aria-selected={i === cur}
              tabIndex={i === cur ? 0 : -1}
              title={s.title}
              onClick={() => go(i)}
              onKeyDown={(e) => onKey(e, i)}
            >
              {s.title}
            </button>
          ))}
        </div>
      ) : null}
      {stepping ? (
        <div ref={headRef} className="checkin-progress">
          {tiled ? (
            <div
              className="step-bar"
              role="progressbar"
              aria-label={labels.progress}
              aria-valuemin={1}
              aria-valuemax={n}
              aria-valuenow={cur + 1}
            >
              {steps.map((s, i) => (
                <span key={s.key} className={i <= cur ? 'on' : undefined} />
              ))}
            </div>
          ) : (
            <Progress value={(cur + 1) / n} label={labels.progress} />
          )}
          <span className="meta">{labels.stepOf(cur + 1, n)}</span>
        </div>
      ) : null}
      {steps.map((s, i) => (
        <div
          key={s.key}
          className="checkin-step"
          id={`${idBase}-step-${i}`}
          hidden={stepping && i !== cur}
          role={tabs ? 'tabpanel' : undefined}
          aria-labelledby={tabs ? `${idBase}-tab-${i}` : undefined}
        >
          {s.body}
        </div>
      ))}
      {stepping ? (
        <div className="checkin-nav">
          {tiled ? (
            <>
              <Button variant="ghost" data-fk={`${idBase}-back`} hidden={cur === 0} onClick={() => go(cur - 1)}>
                {labels.back}
              </Button>
              <Button variant="primary" data-fk={`${idBase}-next`} hidden={cur === last} onClick={() => go(cur + 1)}>
                {labels.next}
              </Button>
            </>
          ) : (
            <>
              <PlainLink data-fk={`${idBase}-back`} hidden={cur === 0} onClick={() => go(cur - 1)}>
                {labels.back}
              </PlainLink>
              <PlainLink data-fk={`${idBase}-next`} hidden={cur === last} onClick={() => go(cur + 1)}>
                {labels.next}
              </PlainLink>
            </>
          )}
        </div>
      ) : null}
      {!stepping || cur === last ? finish : null}
    </div>
  );
}
