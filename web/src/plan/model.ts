import { useCallback, useEffect, useRef, useState } from 'react';
import { PLAN, PLAN_FIRST } from '/js/content.js';
import { fmtTime } from '/js/core.js';
import * as store from '/js/store.js';
import { notify } from '../ui';
import { PHONE_RE } from '../xo/markdown';
import { t } from '../xo/text';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });

/** One box of the plan: its key, the question and an optional example. */
export interface Box {
  k: string;
  q: string;
  eg?: string;
}
/** One section of the plan. */
export interface Section {
  n: number;
  title: string;
  note?: string;
  guard?: boolean;
  boxes: Box[];
}

/** The sections of a plan version. */
export const sectionsOf = (variant: string): Section[] => ((PLAN as any)[variant] as Section[]) || [];
/** Every box of the sections, in order. */
export const boxesOf = (sections: Section[]): Box[] => sections.flatMap((s) => s.boxes);
/** True when the box has something in it. */
export const written = (answers: Record<string, string>, b: Box) => !!String(answers[b.k] || '').trim();
/** The next box to write: the "first" boxes, then the rest, in order. */
export const nextBox = (answers: Record<string, string>, boxes: Box[]): Box | null =>
  [...(PLAN_FIRST.map((k) => boxes.find((b) => b.k === k)).filter(Boolean) as Box[]), ...boxes].find(
    (b) => !written(answers, b),
  ) || null;

/** The key of the saved Card or Edit choice, shared with the current app. */
export const VIEW_KEY = 'xo-plan-view';

/** The saved Card or Edit choice, or null when none is saved. */
export function savedView(): 'card' | 'edit' | null {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return v === 'card' || v === 'edit' ? v : null;
  } catch {
    return null;
  }
}
/** Card or Edit on a tiled phone: the saved choice, else Card once a box is written. */
export function readView(writtenCount: number): 'card' | 'edit' {
  return savedView() || (writtenCount > 0 ? 'card' : 'edit');
}
/** Keeps the Card or Edit choice on this device. */
export function writeView(v: 'card' | 'edit'): void {
  try {
    localStorage.setItem(VIEW_KEY, v);
  } catch {
    /* storage can be blocked */
  }
}

/** A line of the support team as a name and a number to call, when it has one. */
export function person(line: string): { name: string; number: string | null } {
  const m = line.match(PHONE_RE);
  if (!m) return { name: line, number: null };
  return { name: line.replace(m[0], '').replace(/[\s,:;-]+$/, '').trim() || line, number: m[0] };
}
/** A phone number reduced to what a tel: link takes. */
export const dial = (n: string) => n.replace(/[^\d+]/g, '');

/** Saves plan answers 900 ms after the last change, merged into the stored plan. */
export function usePlanSaver(): { status: string; write: (k: string, v: string) => void; flush: () => Promise<void> } {
  const [status, setStatus] = useState(t('plan.status_idle'));
  const pending = useRef<Record<string, string>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    chain.current = chain.current.then(async () => {
      const answers = pending.current;
      if (!Object.keys(answers).length) return;
      pending.current = {};
      try {
        const p = store.plan();
        await store.save('plan', 'plan', { ...p, answers: { ...p.answers, ...answers } }, { silent: true });
        setStatus(t('plan.status_saved', { time: fmtTime(new Date()) }));
      } catch (err) {
        pending.current = { ...answers, ...pending.current };
        setStatus(t('plan.status_failed'));
        fail(err as Error);
      }
    });
    return chain.current;
  }, []);

  const write = useCallback(
    (k: string, v: string) => {
      pending.current[k] = v;
      setStatus(t('plan.status_unsaved'));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 900);
    },
    [flush],
  );

  useEffect(() => {
    const hidden = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      void flush();
    };
  }, [flush]);

  return { status, write, flush };
}
