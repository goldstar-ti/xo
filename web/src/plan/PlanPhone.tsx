import { useEffect, useRef, type ReactNode } from 'react';
import { SERVICES } from '/js/content.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { JumpChips, jump } from '../lists/shared';
import { Disclosure, FoldAllButton, Icon, IconButton, PlayRing, Progress, Segmented } from '../ui';
import { answerLines } from '../xo/markdown';
import { t } from '../xo/text';
import { focusBox, SectionBody, SwitchLink, usePlanAnswers } from './PlanBoxes';
import { boxesOf, dial, nextBox, person, sectionsOf, written, writeView } from './model';

/** Which phone folds the owner changed, by key (a section number or a card fold id). */
const folds: Record<string, boolean> = {};
/** A box the Card view asked to write; the Edit view opens it on mount. */
let pendingBox: string | null = null;

/** The Card or Edit switch of the tiled phone. */
export function ViewSwitch({ view, onView }: { view: 'card' | 'edit'; onView: (v: 'card' | 'edit') => void }) {
  return (
    <Segmented
      bare
      fk="plan-view"
      label={t('plan.phone.view_aria')}
      value={view}
      onChange={(v) => {
        writeView(v as 'card' | 'edit');
        onView(v as 'card' | 'edit');
      }}
      options={[
        [
          'card',
          <span key="c">
            <Icon value="tabler/id" />
            <span className="xo-sr">{t('plan.phone.card')}</span>
          </span>,
        ],
        [
          'edit',
          <span key="e">
            <Icon value="tabler/pencil" />
            <span className="xo-sr">{t('plan.phone.edit')}</span>
          </span>,
        ],
      ]}
    />
  );
}

/** My plan on a phone, Edit view: chips, the next box as the lead, the sections folded up. */
export function PlanPhoneEdit({
  variant,
  tiled,
  onView,
  onTouch,
}: {
  variant: string;
  tiled: boolean;
  onView: (v: 'card' | 'edit') => void;
  onTouch: () => void;
}) {
  const sections = sectionsOf(variant);
  const boxes = boxesOf(sections);
  const { answers, onWrite, editors, status, flush } = usePlanAnswers();
  const foldsRef = useRef<HTMLDivElement>(null);
  const next = nextBox(answers, boxes);
  const initialOpen = useRef<number | null>(null);
  if (initialOpen.current === null) {
    const first = nextBox(answers, boxes);
    initialOpen.current = (first ? sections.find((s) => s.boxes.some((b) => b.k === first.k)) : sections[0])?.n ?? 1;
  }
  const done = boxes.filter((b) => written(answers, b)).length;
  const goBox = (k: string) => {
    const sec = sections.find((s) => s.boxes.some((b) => b.k === k));
    if (sec) jump(`sec-${sec.n}`);
    focusBox(editors, k);
  };
  useEffect(() => {
    if (pendingBox) {
      const k = pendingBox;
      pendingBox = null;
      goBox(k);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <header className="page-head" data-plan="">
        <h1>{screenName('plan')}</h1>
        <div className="actions">
          <span className="meta" role="status">
            {status}
          </span>
          {tiled ? <ViewSwitch view="edit" onView={onView} /> : null}
          <FoldAllButton scopeRef={foldsRef} />
          <IconButton
            icon="tabler/lifebuoy"
            label={t('plan.phone.fab')}
            data-fk="plan-card"
            onClick={() => {
              location.hash = '#/plan/card';
            }}
          />
        </div>
      </header>
      <div className="plan-progress">
        <Progress value={boxes.length ? done / boxes.length : 0} label={t('plan.progress_label')} />
        <span className="meta">{t('plan.progress_of', { done, total: boxes.length })}</span>
      </div>
      <JumpChips
        label={t('plan.phone.ribbon')}
        chips={sections.map((s) => ({ key: `sec-${s.n}`, label: s.title, target: `sec-${s.n}` }))}
      />
      <section className="plan-lead" aria-label={t('plan.phone.lead')}>
        <p className="tasks-lead-label">{t('plan.phone.lead_label')}</p>
        {next ? (
          <div className="plan-lead-row">
            <p className="plan-lead-q">{next.q}</p>
            <PlayRing label={t('plan.phone.write')} onClick={() => goBox(next.k)} />
          </div>
        ) : (
          <p className="note">{t('plan.phone.all_written')}</p>
        )}
      </section>
      <div ref={foldsRef} onInput={onTouch}>
        {sections.map((s) => {
          const n = s.boxes.filter((b) => written(answers, b)).length;
          return (
            <Disclosure
              key={s.n}
              id={`sec-${s.n}`}
              className="plan-fold"
              title={t('plan.section_heading', { n: s.n, title: s.title })}
              badge={<span className="meta">{t('plan.phone.section_count', { done: n, total: s.boxes.length })}</span>}
              open={String(s.n) in folds ? folds[String(s.n)] : s.n === initialOpen.current}
              onToggle={(o) => {
                folds[String(s.n)] = o;
              }}
            >
              <SectionBody s={s} answers={answers} onWrite={onWrite} editors={editors} />
            </Disclosure>
          );
        })}
      </div>
      <p className="note">{t('plan.review')}</p>
      <SwitchLink flush={flush} />
    </>
  );
}

function CallLink({ number, name }: { number: string; name: string }) {
  const label = t('plan.phone.call', { name });
  return (
    <a className="xo-icon-btn plan-call" href={`tel:${dial(number)}`} aria-label={label} title={label}>
      <Icon value="tabler/phone" />
    </a>
  );
}

function Row({
  text,
  tile,
  sub,
  call,
}: {
  text: string;
  tile?: string;
  sub?: string;
  call?: { number: string; name: string } | null;
}) {
  return (
    <li className="plan-row">
      {tile ? (
        <span className="link-row-tile">
          <Icon value={tile} />
        </span>
      ) : null}
      <div className="plan-row-text">
        <span className="plan-row-main">{text}</span>
        {sub ? <span className="plan-row-sub">{sub}</span> : null}
      </div>
      {call ? <CallLink number={call.number} name={call.name} /> : null}
    </li>
  );
}

/** My plan on a tiled phone, Card view: progress, the answers you carry and the numbers to call. */
export function PlanPhoneCard({ variant, onView }: { variant: string; onView: (v: 'card' | 'edit') => void }) {
  const a = store.plan().answers || {};
  const boxes = boxesOf(sectionsOf(variant));
  const count = boxes.filter((b) => written(a, b)).length;
  const next = nextBox(a, boxes);
  const share = boxes.length ? count / boxes.length : 0;
  const signs = answerLines(a.signs);
  const instead = answerLines(a.instead);
  const people = answerLines(a.team);
  const goEdit = () => {
    if (next) pendingBox = next.k;
    writeView('edit');
    onView('edit');
  };
  const groups: {
    k: string;
    icon: string;
    title: string;
    count: number;
    shown: string | number;
    rows: ReactNode[];
    tone?: string;
  }[] = [
    {
      k: 'signs',
      icon: 'tabler/alert-triangle',
      title: t('plan.card.signs'),
      count: signs.length,
      shown: signs.length,
      rows: signs.map((l, i) => <Row key={i} text={l} />),
      tone: 'ochre',
    },
    {
      k: 'instead',
      icon: 'tabler/arrows-exchange',
      title: t('plan.card.instead'),
      count: instead.length,
      shown: instead.length,
      rows: instead.map((l, i) => <Row key={i} text={l} />),
    },
    {
      k: 'people',
      icon: 'tabler/users',
      title: t('plan.card.team'),
      count: people.length,
      shown: people.length,
      rows: people.map((l, i) => {
        const p = person(l);
        return <Row key={i} text={l} tile="tabler/user" call={p.number ? { number: p.number, name: p.name } : null} />;
      }),
    },
    {
      k: 'services',
      icon: 'tabler/phone',
      title: t('plan.card.services'),
      count: SERVICES.length,
      shown: t('plan.phone.numbers', { n: SERVICES.length }),
      rows: SERVICES.map((s: { name: string; number: string; note?: string }, i: number) => (
        <Row
          key={i}
          text={s.name}
          tile="tabler/phone"
          sub={[s.number, s.note].filter(Boolean).join(' - ')}
          call={{ number: s.number, name: s.name }}
        />
      )),
    },
  ];
  const label = t('plan.phone.written', { n: count, total: boxes.length });
  return (
    <>
      <header className="page-head" data-plan="">
        <h1>{screenName('plan')}</h1>
        <div className="actions">
          <ViewSwitch view="card" onView={onView} />
        </div>
      </header>
      <section className="plan-progress-card" aria-label={t('plan.progress_label')}>
        <svg className="plan-ring" viewBox="0 0 36 36" role="img" aria-label={label}>
          <circle className="plan-ring-bg" cx={18} cy={18} r={15} />
          <circle
            className="plan-ring-fg"
            cx={18}
            cy={18}
            r={15}
            strokeDasharray={`${(share * 94.25).toFixed(2)} 100`}
            transform="rotate(-90 18 18)"
          />
        </svg>
        <div className="plan-progress-text">
          <p className="plan-progress-main">{label}</p>
          <p className="plan-progress-next">
            {next ? t('plan.phone.next', { question: next.q }) : t('plan.phone.all_written')}
          </p>
        </div>
        {next ? (
          <IconButton
            icon="tabler/chevron-right"
            label={t('plan.phone.write')}
            className="plan-progress-go"
            onClick={goEdit}
          />
        ) : null}
      </section>
      <JumpChips
        label={t('plan.phone.ribbon')}
        chips={groups.map((g) => ({
          key: g.k,
          label: t(`plan.phone.chip_${g.k}`),
          icon: g.icon,
          count: g.count,
          target: `plan-card-${g.k}`,
        }))}
      />
      {groups.map((g) => (
        <Disclosure
          key={g.k}
          id={`plan-card-${g.k}`}
          className="plan-card-fold"
          data-tone={g.tone}
          title={g.title}
          icon={g.icon}
          count={g.shown}
          open={`card-${g.k}` in folds ? folds[`card-${g.k}`] : g.rows.length > 0}
          onToggle={(o) => {
            folds[`card-${g.k}`] = o;
          }}
        >
          {g.rows.length ? <ul className="plan-rows">{g.rows}</ul> : <p className="empty">{t('plan.phone.empty')}</p>}
        </Disclosure>
      ))}
      <p className="note">{t('plan.review')}</p>
    </>
  );
}
