import { useCallback, useRef, useState, type MutableRefObject } from 'react';
import { GUARD_TEXT } from '/js/content.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { MdEditor, type MdEditorHandle } from '../editor/MdEditor';
import { Button, Callout, Field, notify, PlainLink, Progress, Select } from '../ui';
import { t } from '../xo/text';
import { boxesOf, nextBox, sectionsOf, usePlanSaver, written, type Section } from './model';

/** The editors of the open plan, by box key. */
export type Editors = MutableRefObject<Record<string, MdEditorHandle | null>>;

/** A section's note, guard line and boxes. The same on every width. */
export function SectionBody({
  s,
  answers,
  onWrite,
  editors,
}: {
  s: Section;
  answers: Record<string, string>;
  onWrite: (k: string, v: string) => void;
  editors: Editors;
}) {
  return (
    <>
      {s.note ? <p className="hint">{s.note}</p> : null}
      {s.guard && store.settings().showGuard ? (
        <Callout kind="neutral" icon="tabler/lock">
          {GUARD_TEXT}
        </Callout>
      ) : null}
      {s.boxes.map((b) => (
        <Field key={b.k} label={b.q} htmlFor={`box-${b.k}`} hint={b.eg ? t('plan.example', { eg: b.eg }) : undefined}>
          <MdEditor
            compact
            id={`box-${b.k}`}
            fk={`box-${b.k}`}
            label={b.q}
            rows={4}
            value={answers[b.k] || ''}
            onChange={(v) => onWrite(b.k, v)}
            ref={(h) => {
              editors.current[b.k] = h;
            }}
          />
        </Field>
      ))}
    </>
  );
}

/** Plan answers kept in state (so counts change while typing) and saved after a pause. */
export function usePlanAnswers() {
  const saver = usePlanSaver();
  const [answers, setAnswers] = useState<Record<string, string>>(() => ({ ...(store.plan().answers || {}) }));
  const editors: Editors = useRef({});
  const onWrite = useCallback(
    (k: string, v: string) => {
      setAnswers((a) => ({ ...a, [k]: v }));
      saver.write(k, v);
    },
    [saver.write], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return { answers, onWrite, editors, ...saver };
}

/** Scrolls to a box's editor and puts the cursor in it. */
export function focusBox(editors: Editors, k: string): void {
  requestAnimationFrame(() => {
    document.getElementById(`box-${k}`)?.scrollIntoView({ block: 'center' });
    editors.current[k]?.focus();
  });
}

/** The link that goes back to the chooser, after the pending answers are saved. */
export function SwitchLink({ flush }: { flush: () => Promise<void> }) {
  return (
    <p>
      <PlainLink
        data-fk="plan-switch"
        onClick={() => {
          flush()
            .then(() => store.save('plan', 'plan', { ...store.plan(), variant: '' }, { silent: true }))
            .catch((err: Error) => notify(err.message, { kind: 'bad' }));
        }}
      >
        {t('plan.switch')}
      </PlainLink>
    </p>
  );
}

/** My plan on a desktop or tablet: every section down the page. */
export function PlanDesktop({ variant }: { variant: string }) {
  const sections = sectionsOf(variant);
  const boxes = boxesOf(sections);
  const { answers, onWrite, editors, status, flush } = usePlanAnswers();
  const done = boxes.filter((b) => written(answers, b)).length;
  const next = nextBox(answers, boxes);
  return (
    <>
      <header className="page-head" data-plan="">
        <h1>{screenName('plan')}</h1>
        <div className="actions">
          <span className="meta" role="status">
            {status}
          </span>
          <Button variant="primary" data-fk="plan-card" onClick={() => { location.hash = '#/plan/card'; }}>
            {t('plan.card_button')}
          </Button>
        </div>
      </header>
      <div className="plan-progress">
        <Progress value={boxes.length ? done / boxes.length : 0} label={t('plan.progress_label')} />
        <span className="meta">{t('plan.progress_of', { done, total: boxes.length })}</span>
      </div>
      <Field label={t('plan.jump')} htmlFor="plan-jump" half>
        <Select
          id="plan-jump"
          options={sections.map((s) => [String(s.n), t('plan.section_heading', { n: s.n, title: s.title })])}
          onChange={(e) => document.getElementById(`sec-${e.target.value}`)?.scrollIntoView({ block: 'start' })}
        />
      </Field>
      <p className="note">{t('plan.fill_intro')}</p>
      {next ? (
        <p className="nudge">
          {t('plan.next_box')}
          <PlainLink
            href={`#box-${next.k}`}
            onClick={(e) => {
              e.preventDefault();
              focusBox(editors, next.k);
            }}
          >
            {next.q}
          </PlainLink>
        </p>
      ) : null}
      <div className="flow">
        {sections.map((s) => (
          <section key={s.n} className="plan-sec" id={`sec-${s.n}`}>
            <h2>{t('plan.section_heading', { n: s.n, title: s.title })}</h2>
            <SectionBody s={s} answers={answers} onWrite={onWrite} editors={editors} />
          </section>
        ))}
      </div>
      <p className="note">{t('plan.review')}</p>
      <SwitchLink flush={flush} />
    </>
  );
}
