import type { ReactNode } from 'react';
import { useController, useFormContext, useWatch } from 'react-hook-form';
import { addDays } from '/js/core.js';
import { GUARD_TEXT, WEEKLY_QUESTIONS } from '/js/content.js';
import { isOn } from '/js/modules.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { PhoneText } from '../editor/Markdown';
import { dayEntries } from '../today/data';
import { defsOf } from '../tasks/custom';
import { Callout, PlainLink, Segmented, TickBox } from '../ui';
import { plainText } from '../xo/markdown';
import { t } from '../xo/text';
import type { SittingStep } from '../sitting/Sitting';
import { ChipsField, CustomField, LookupField, Question, TextField } from './fields';
import { checkinId, FUEL, inboxCount, reviewLines, SIGNS, type CheckinType } from './model';
import { PlanDay } from './PlanDay';
import { Shutdown } from './Shutdown';

type ReviewKey = 'inbox' | 'projects' | 'waiting' | 'week';

function ReviewRow({ k, children }: { k: ReviewKey; children: ReactNode }) {
  const { control } = useFormContext();
  const { field } = useController({ name: `review.${k}`, control });
  return (
    <div className="review-row">
      <TickBox showLabel label={t(`checkin.review.${k}`)} checked={!!field.value} onChange={field.onChange} />
      {children}
    </div>
  );
}

/** The weekly review: four tick boxes, each with a live line. */
function WeeklyReview({ day }: { day: string }) {
  const lines = reviewLines(day);
  const n = inboxCount();
  return (
    <div className="review">
      <ReviewRow k="inbox">
        <p className="hint">
          {n ? t('checkin.plan_day.inbox', { n }) : t('checkin.plan_day.inbox_none')}{' '}
          <PlainLink href="#/tasks/inbox">{screenName('inbox')}</PlainLink>
        </p>
      </ReviewRow>
      <ReviewRow k="projects">
        <p className="hint">
          {lines.bare.length ? lines.bare.join(', ') : t('checkin.review.projects_none')}{' '}
          <PlainLink href="#/tasks/projects">{t('checkin.review.open_projects')}</PlainLink>
        </p>
      </ReviewRow>
      <ReviewRow k="waiting">
        <p className="hint">
          {t('checkin.review.waiting_counts', { waiting: lines.waiting, someday: lines.someday })}{' '}
          <PlainLink href="#/tasks/waiting">{t('checkin.review.open_waiting')}</PlainLink>{' '}
          <PlainLink href="#/tasks/someday">{t('checkin.review.open_someday')}</PlainLink>
        </p>
      </ReviewRow>
      <ReviewRow k="week">
        <p className="hint">
          {t('checkin.review.week_counts', { appts: lines.appts, tasks: lines.due })}{' '}
          <PlainLink href="#/diary">{screenName('diary')}</PlainLink>
        </p>
      </ReviewRow>
    </div>
  );
}

/** The early warning signs question, with what to do instead when one turned up. */
function SignsQuestion() {
  const { control } = useFormContext();
  const { field } = useController({ name: 'signs', control });
  const signsNow = useWatch({ control, name: 'signs' });
  const plan = store.plan();
  const signs = (plan.answers.signs || '').trim();
  if (!signs)
    return (
      <Question q="signs" label={t('checkin.signs.heading')}>
        <p className="note">
          {t('checkin.signs.not_written')}
          <PlainLink href="#/plan">{t('checkin.signs.open_plan')}</PlainLink>
        </p>
      </Question>
    );
  const S = SIGNS();
  const flagged = signsNow === S[1] || signsNow === S[2];
  const team = plainText(plan.answers.team).trim();
  return (
    <Question q="signs" label={t('checkin.signs.question')} hint={t('checkin.signs.hint')}>
      <div>
        <p className="own">{signs}</p>
        <Segmented
          label={t('checkin.signs.heading')}
          options={S.map((v): [string, string] => [v, v])}
          value={field.value}
          onChange={field.onChange}
          fk="ci-signs"
        />
        {flagged ? (
          <div className="reveal">
            <Callout kind="brand" icon="tabler/lifebuoy">
              <strong>{t('checkin.signs.instead')}</strong>
              <p className="own">{plainText(plan.answers.instead).trim() || t('checkin.signs.instead_missing')}</p>
            </Callout>
            <h3>{t('checkin.signs.people')}</h3>
            <p className="own">{team ? <PhoneText text={team} /> : t('checkin.signs.people_missing')}</p>
            <PlainLink href="#/plan/card">{t('checkin.signs.open_card')}</PlainLink>
            <h3>{t('checkin.signs.action')}</h3>
            <TextField name="signsAction" label={t('checkin.signs.action')} rows={3} />
            {store.settings().showGuard ? <p className="hint">{GUARD_TEXT}</p> : null}
          </div>
        ) : null}
      </div>
    </Question>
  );
}

const customStep = (): SittingStep[] =>
  defsOf('checkin').length
    ? [
        {
          key: 'custom',
          title: t('fields.kinds.checkin'),
          body: (
            <Question q="custom" label={t('fields.kinds.checkin')}>
              <CustomField />
            </Question>
          ),
        },
      ]
    : [];

/** The steps of a check-in of this type, in order. */
export function stepsFor(type: CheckinType, day: string): SittingStep[] {
  const settings = store.settings();
  if (type === 'morning') {
    const plan = store.plan();
    const picked = store.byKind('task').filter((task) => task.data.today === day).length;
    const fromPlan = plan.answers.good_ways
      ? t('checkin.morning.from_plan', { text: plainText(plan.answers.good_ways) })
      : undefined;
    return [
      {
        key: 'sleep',
        title: t('checkin.morning.sleep'),
        body: (
          <Question q="sleep" label={t('checkin.morning.sleep')}>
            <LookupField listKey="sleep" name="sleep" label={t('checkin.morning.sleep')} />
          </Question>
        ),
      },
      {
        key: 'body',
        title: t('checkin.morning.body'),
        body: (
          <Question q="body" label={t('checkin.morning.body')} hint={t('checkin.morning.body_hint')}>
            <LookupField listKey="body" name="body" multi label={t('checkin.morning.body')} />
          </Question>
        ),
      },
      {
        key: 'fuel',
        title: t('checkin.morning.fuel'),
        body: (
          <Question q="fuel" label={t('checkin.morning.fuel')} hint={t('checkin.morning.fuel_hint')}>
            <ChipsField name="fuel" options={FUEL()} label={t('checkin.morning.fuel')} />
          </Question>
        ),
      },
      {
        key: 'goodlife',
        title: t('checkin.morning.goodlife'),
        body: (
          <Question q="goodlife" label={t('checkin.morning.goodlife')} hint={fromPlan}>
            <TextField name="goodlife" label={t('checkin.morning.goodlife')} rows={2} />
          </Question>
        ),
      },
      {
        key: 'planday',
        title: t('checkin.plan_day.heading'),
        body: (
          <>
            <Question q="planday" label={t('checkin.plan_day.heading')}>
              <PlanDay day={day} />
            </Question>
            <p className="note">
              {picked ? t('checkin.morning.picked', { n: picked }) : t('checkin.morning.none_picked')}
              <PlainLink href="#/tasks">{t('checkin.morning.choose_tasks')}</PlainLink>
            </p>
          </>
        ),
      },
      ...customStep(),
    ];
  }
  if (type === 'evening') {
    const entries = dayEntries(day).filter((e) => e.kind === 'tick');
    const ticked = entries.filter((e) => e.done).length;
    const three = isOn('tasks.three') ? store.byKind('task').filter((task) => task.data.today === day) : [];
    const summary = [
      entries.length && t('checkin.evening.routine', { done: ticked, total: entries.length }),
      three.length && t('checkin.evening.three', { done: three.filter((task) => task.data.done).length, total: three.length }),
    ]
      .filter(Boolean)
      .join('. ');
    const note = summary ? <p className="note">{summary}.</p> : null;
    const steps: SittingStep[] = [];
    if (settings.shutdown && isOn('tasks.closeday'))
      steps.push({ key: 'shutdown', title: t('checkin.shutdown.heading'), body: <Shutdown day={day} /> });
    steps.push(
      {
        key: 'did',
        title: t('checkin.evening.did'),
        body: (
          <Question q="did" label={t('checkin.evening.did')} hint={t('checkin.evening.did_hint')} span>
            <LookupField listKey="did" name="did" multi checks label={t('checkin.evening.did')} />
          </Question>
        ),
      },
      {
        key: 'body',
        title: t('checkin.evening.body'),
        body: (
          <Question q="body" label={t('checkin.evening.body')}>
            <LookupField listKey="body" name="body" multi label={t('checkin.evening.body')} />
          </Question>
        ),
      },
    );
    if (settings.logSigns) {
      const written = !!(store.plan().answers.signs || '').trim();
      steps.push({
        key: 'signs',
        title: t(written ? 'checkin.signs.question' : 'checkin.signs.heading'),
        body: <SignsQuestion />,
      });
    }
    steps.push(
      {
        key: 'ok',
        title: t('checkin.evening.ok'),
        body: (
          <Question q="ok" label={t('checkin.evening.ok')} hint={t('checkin.evening.ok_hint')}>
            <TextField name="ok" label={t('checkin.evening.ok')} rows={2} />
          </Question>
        ),
      },
      {
        key: 'first',
        title: t('checkin.evening.first'),
        body: (
          <Question q="first" label={t('checkin.evening.first')}>
            <TextField name="first" label={t('checkin.evening.first')} rows={2} />
          </Question>
        ),
      },
      ...customStep(),
    );
    if (note) steps[0] = { ...steps[0], body: <>{note}{steps[0].body}</> };
    return steps;
  }
  const S = SIGNS();
  const week = [...Array(7)].map((_, i) => addDays(day, -i));
  const evenings = week.map((d) => store.get(checkinId('evening', d))).filter(Boolean);
  const flagged = evenings.filter((c) => c!.data.signs === S[1] || c!.data.signs === S[2]).length;
  const steps: SittingStep[] = [
    {
      key: 'review',
      title: t('checkin.review.heading'),
      body: (
        <>
          <p className="note">
            {t('checkin.weekly.summary', {
              done: evenings.length,
              flagged,
              days: t(flagged === 1 ? 'checkin.weekly.day_one' : 'checkin.weekly.day_other'),
            })}
          </p>
          <Question q="review" label={t('checkin.review.heading')}>
            <WeeklyReview day={day} />
          </Question>
        </>
      ),
    },
  ];
  WEEKLY_QUESTIONS.forEach((item: { k: string; q: string }, i: number) => {
    const label = t('checkin.numbered', { n: i + 1, text: item.q });
    const last = i === WEEKLY_QUESTIONS.length - 1;
    steps.push({
      key: item.k,
      title: label,
      body: (
        <>
          <Question q={item.k} label={label}>
            <TextField name={item.k} label={item.q} rows={3} />
          </Question>
          {last && settings.showGuard ? (
            <Callout kind="neutral" icon="tabler/lock">
              {GUARD_TEXT}
            </Callout>
          ) : null}
        </>
      ),
    });
  });
  return [...steps, ...customStep()];
}
