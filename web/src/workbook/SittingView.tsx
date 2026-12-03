import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { GUARD_TEXT, PLAN_VARIANTS } from '/js/content.js';
import * as store from '/js/store.js';
import { MdEditor } from '../editor/MdEditor';
import { Markdown } from '../editor/Markdown';
import { Sitting, type SittingStep } from '../sitting/Sitting';
import { Button, Callout, Chip, Disclosure, PlainLink, TickBox, notify } from '../ui';
import { Icon } from '../ui/Icon';
import { usePhone } from '../tasks/PhoneList';
import { useStore } from '../xo/store';
import { t } from '../xo/text';
import { BlockList } from './Blocks';
import {
  PLAN_UNITS,
  answerOf,
  markRead,
  nextSitting,
  saveAnswers,
  setCheck,
  setSkipped,
  sittingDone,
  wbData,
  type Block,
  type Book,
  type SittingPlan,
  type Unit,
} from './model';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });

/** One sitting of a chapter: its sections as steps, prompts answered through React Hook Form and saved as you type. Key it by chapter, sitting and size. */
export function SittingView({ book, u, s }: { book: Book; u: Unit; s: SittingPlan }) {
  useStore((st) => st.version(), []);
  const phone = usePhone();
  const names = useMemo(() => Object.fromEntries(s.prompts.map((p, i) => [`p${i}`, p])), [s]);
  const defaults = useRef<Record<string, string> | null>(null);
  if (!defaults.current) defaults.current = Object.fromEntries(s.prompts.map((p, i) => [`p${i}`, answerOf(u, p)]));
  const form = useForm<Record<string, string>>({ defaultValues: defaults.current });
  const [status, setStatus] = useState('');
  const pending = useRef<Record<string, string>>({});
  const timer = useRef(0);
  const chain = useRef<Promise<void>>(Promise.resolve());

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    chain.current = chain.current.then(async () => {
      const taken = pending.current;
      if (!Object.keys(taken).length) return;
      pending.current = {};
      try {
        await saveAnswers(u, taken);
        setStatus(t('workbook.saved'));
      } catch (err) {
        pending.current = { ...taken, ...pending.current };
        fail(err as Error);
      }
    });
    return chain.current;
  }, [u]);

  useEffect(() => {
    const sub = form.watch((values, { name }) => {
      if (!name || !names[name]) return;
      pending.current[names[name]] = String(values[name] || '');
      setStatus(t('workbook.saving'));
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), 800);
    });
    const hidden = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      sub.unsubscribe();
      document.removeEventListener('visibilitychange', hidden);
      void flush();
    };
  }, [form, names, flush]);

  const d = wbData(u.id);
  const plan = store.plan();
  const planUnit = !!PLAN_UNITS[u.id];

  const renderPrompt = (b: Block): ReactNode => {
    const i = s.prompts.indexOf(String(b.id));
    const skipped = d.skipped.includes(String(b.id));
    return (
      <div key={b.id} className="field wb-prompt" data-prompt={b.id}>
        <p className="wb-q" id={`wbq-${i}`}>
          {b.x}
        </p>
        <Controller
          name={`p${i}`}
          control={form.control}
          render={({ field }) => (
            <MdEditor
              compact
              id={`wb-${i}`}
              fk={`wb-${i}`}
              label={String(b.x || '')}
              rows={4}
              value={String(field.value || '')}
              onChange={field.onChange}
            />
          )}
        />
        <div className="wb-prompt-foot">
          <Chip
            className="small"
            pressed={skipped}
            data-fk="wb-skip"
            onClick={() => {
              setSkipped(u, String(b.id), !skipped).catch(fail);
            }}
          >
            {t(skipped ? 'workbook.unskip' : 'workbook.skip')}
          </Chip>
          {skipped ? <small className="hint">{t('workbook.skipped_note')}</small> : null}
        </div>
      </div>
    );
  };

  const starts = s.heads;
  const lastStep = starts.length - 1;
  const steps: SittingStep[] = starts.map((from, k) => {
    const to = k < lastStep ? starts[k + 1] : s.to;
    const blocks = u.blocks.slice(from, to);
    const head = blocks[0]?.t === 'h' ? blocks[0].x : '';
    const final = k === lastStep;
    return {
      key: `${u.id}-${from}`,
      title: String(head || u.title),
      body: (
        <>
          <BlockList blocks={blocks} renderPrompt={renderPrompt} />
          {final && s.n === s.total ? (
            <>
              {u.checks?.length ? (
                <section className="wb-checks-final">
                  <h2>{t('workbook.checks')}</h2>
                  <p className="hint">{t('workbook.checks_hint')}</p>
                  {u.checks.map((c, ci) => (
                    <div key={ci}>
                      <TickBox
                        showLabel
                        label={c}
                        checked={d.checks.includes(ci)}
                        onChange={(on) => {
                          setCheck(u, ci, on).catch(fail);
                        }}
                      />
                    </div>
                  ))}
                </section>
              ) : null}
              <Disclosure title={t('workbook.your_answers')} className="wb-answers">
                {u.blocks
                  .filter((b) => b.t === 'prompt')
                  .map((b) => {
                    const a = answerOf(u, String(b.id));
                    return (
                      <div key={b.id}>
                        <p className="wb-q">{b.x}</p>
                        {a.trim() ? <Markdown compact text={a} /> : <p className="empty">{t('workbook.empty_answer')}</p>}
                      </div>
                    );
                  })}
              </Disclosure>
            </>
          ) : null}
          {final && u.examples?.length ? (
            <Disclosure title={t('workbook.examples')} className="wb-examples">
              <BlockList blocks={u.examples} />
            </Disclosure>
          ) : null}
        </>
      ),
    };
  });

  const leave = async (target: () => string, notifyDone: boolean) => {
    try {
      await flush();
      await markRead(u, s);
    } catch (err) {
      fail(err as Error);
      return;
    }
    if (notifyDone && sittingDone(u, s)) notify(t('workbook.finished'), { kind: 'done' });
    location.hash = target();
  };
  const next = () => {
    if (s.n < s.total) return `#/workbook/${u.id}/${s.n + 1}`;
    const nx = nextSitting(book);
    return nx && !(nx.u.id === u.id && nx.s.n === s.n) ? `#/workbook/${nx.u.id}/${nx.s.n}` : '#/workbook';
  };

  const crumbs: ReactNode[] = [u.part, u.number, u.title, t('workbook.crumb_sitting', { n: s.n, total: s.total })].filter(
    Boolean,
  );
  const chosen = plan.variant;
  const forVersion = PLAN_UNITS[u.id];
  return (
    <>
      <nav className="wb-crumbs" aria-label={t('workbook.crumbs_aria')}>
        <PlainLink href="#/workbook">{t('workbook.title')}</PlainLink>
        {crumbs.map((c, i) => (
          <span key={i} className="wb-crumb">
            <Icon value="tabler/chevron-right" />
            <span>{c}</span>
          </span>
        ))}
      </nav>
      {u.kind === 'worksheet' && store.settings().showGuard ? (
        <Callout kind="neutral" icon="tabler/lock">
          {GUARD_TEXT}
        </Callout>
      ) : null}
      {planUnit ? <p className="note">{t('workbook.plan_shared')}</p> : null}
      {planUnit && !chosen ? (
        <>
          <p className="note">{t('workbook.choose_plan')}</p>
          <div className="stack">
            {Object.entries(PLAN_VARIANTS).map(([k, label]) => (
              <Button
                key={k}
                data-fk={`wb-plan:${k}`}
                onClick={() => {
                  store.save('plan', 'plan', { ...store.plan(), variant: k }, { silent: true }).catch(fail);
                }}
              >
                {String(label)}
              </Button>
            ))}
          </div>
        </>
      ) : null}
      {planUnit && chosen && chosen !== forVersion ? <p className="note">{t('workbook.not_scheduled')}</p> : null}
      <Sitting
        steps={steps}
        mode={phone ? 'auto' : 'never'}
        idBase="wb"
        className="wb-sitting"
        labels={{
          progress: t('workbook.progress_label'),
          stepOf: (n, total) => t('workbook.section_of', { n, total }),
          back: t('workbook.back'),
          next: t('workbook.next'),
          tabs: t('workbook.sections_aria'),
        }}
        finish={
          <div className="savebar pinned">
            <p className="hint" role="status">
              {status}
            </p>
            <Button variant="ghost" data-fk="wb-done" onClick={() => void leave(() => '#/workbook', true)}>
              {t('workbook.done_today')}
            </Button>
            <Button variant="primary" data-fk="wb-next" onClick={() => void leave(next, false)}>
              {t('workbook.next_btn')}
            </Button>
          </div>
        }
      />
    </>
  );
}

