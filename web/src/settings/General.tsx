// The daily sections of Settings: times, tasks, the evening check-in, the guard line and the daily lines.
import { useState } from 'react';
import * as store from '/js/store.js';
import { pace } from '/js/tasks.js';
import { t, text } from '../xo/text';
import { useStore } from '../xo/store';
import { Field, Segmented, Select, Textarea } from '../ui';
import { allTasks } from '../tasks/actions';
import { CommitInput, SwitchRow, useSettings } from './useSettings';

const whole = (min: number, max: number, fallback: number) => (v: string) =>
  String(Math.min(max, Math.max(min, Math.floor(Number(v) || fallback))));

function TimeField({ name, label }: { name: string; label: string }) {
  const { s, save } = useSettings();
  const cur = String(s[name] ?? '');
  return (
    <Field label={label} htmlFor={`s-${name}`} half>
      <CommitInput id={`s-${name}`} type="time" value={cur} format={(v) => v || cur} onCommit={(v) => { void save({ [name]: v }); }} />
    </Field>
  );
}

/** Times: morning, evening and weekly reminders, and the routine re-nudge. */
export function Times() {
  const { s, save } = useSettings();
  const weekdays = Object.entries(text('forms.weekdays')) as [string, string][];
  // The routine re-nudge lives in one object; saving it rebuilds every routine item's reminders.
  const saveRenudge = async (patch: Record<string, unknown>) => {
    await save({ renudge: { on: false, after: 20, ...(s.renudge || {}), ...patch } });
    await store.resyncReminders(['routine']);
  };
  return (
    <section>
      <h2>{t('settings.times.heading')}</h2>
      <div className="fields">
        <TimeField name="morningAt" label={t('settings.times.morning')} />
        <TimeField name="eveningAt" label={t('settings.times.evening')} />
        <Field label={t('settings.times.weekly_day')} htmlFor="s-weeklyDay" half>
          <Select id="s-weeklyDay" options={weekdays} value={String(s.weeklyDay)} onChange={(e) => { void save({ weeklyDay: Number(e.target.value) }); }} />
        </Field>
        <TimeField name="weeklyAt" label={t('settings.times.weekly_time')} />
      </div>
      <div className="fields">
        <div className="field half">
          <SwitchRow label={t('settings.times.renudge')} name="renudge" checked={!!s.renudge?.on} onChange={(on) => { void saveRenudge({ on }); }} />
        </div>
        <Field label={t('settings.times.renudge_after')} htmlFor="s-renudgeAfter" half>
          <CommitInput
            id="s-renudgeAfter"
            type="number"
            min="5"
            max="180"
            value={String(s.renudge?.after ?? 20)}
            format={whole(5, 180, 20)}
            onCommit={(v) => { void saveRenudge({ after: Number(v) }); }}
          />
        </Field>
      </div>
    </section>
  );
}

const KPIS: [string, string][] = [
  ['overdueAmber', 'kpi_overdue_amber'],
  ['overdueRed', 'kpi_overdue_red'],
  ['inboxAmber', 'kpi_inbox_amber'],
  ['inboxRed', 'kpi_inbox_red'],
];

/** Tasks: stale days, the four Today count thresholds, the shutdown switch and the pace line. */
export function TaskSettings() {
  const { s, save } = useSettings();
  const line = useStore(() => {
    const p = pace(allTasks().map((i) => i.data));
    return p.samples >= 5 ? t('settings.tasks.pace', { ratio: p.ratio, n: p.samples }) : t('settings.tasks.pace_none', { n: 5 });
  });
  return (
    <section>
      <h2>{t('settings.tasks.heading')}</h2>
      <Field label={t('settings.tasks.stale_days')} htmlFor="s-staleDays" hint={t('settings.tasks.stale_hint')} half>
        <CommitInput id="s-staleDays" type="number" min="0" value={String(s.staleDays ?? 30)} format={whole(0, Infinity, 0)} onCommit={(v) => { void save({ staleDays: Number(v) }); }} />
      </Field>
      <h3>{t('settings.tasks.kpi_heading')}</h3>
      <div className="fields">
        {KPIS.map(([k, key]) => (
          <Field key={k} label={t(`settings.tasks.${key}`)} htmlFor={`s-kpi-${k}`} half>
            <CommitInput
              id={`s-kpi-${k}`}
              type="number"
              min="0"
              value={String(s.kpi?.[k] ?? 0)}
              format={whole(0, Infinity, 0)}
              onCommit={(v) => { void save({ kpi: { ...s.kpi, [k]: Number(v) } }); }}
            />
          </Field>
        ))}
      </div>
      <SwitchRow label={t('settings.tasks.shutdown')} name="shutdown" checked={!!s.shutdown} onChange={(on) => { void save({ shutdown: on }); }} hint={t('settings.tasks.shutdown_hint')} />
      <p className="note">{line}</p>
    </section>
  );
}

/** Evening: sign logging and how the check-in steps show. */
export function Evening() {
  const { s, save } = useSettings();
  return (
    <section>
      <h2>{t('settings.evening.heading')}</h2>
      <SwitchRow label={t('settings.evening.log_signs')} name="logSigns" checked={!!s.logSigns} onChange={(on) => { void save({ logSigns: on }); }} hint={t('settings.evening.log_signs_hint')} />
      <Field label={t('settings.checkin_steps.label')} hint={t('settings.checkin_steps.hint')}>
        <Segmented
          bare
          label={t('settings.checkin_steps.label')}
          options={[
            ['auto', t('settings.checkin_steps.auto')],
            ['always', t('settings.checkin_steps.always')],
            ['never', t('settings.checkin_steps.never')],
          ]}
          value={s.checkinSteps || 'auto'}
          onChange={(v) => { void save({ checkinSteps: v }); }}
        />
      </Field>
    </section>
  );
}

/** Guard: whether the guard line shows on Today. */
export function Guard() {
  const { s, save } = useSettings();
  return (
    <section>
      <h2>{t('settings.guard.heading')}</h2>
      <SwitchRow label={t('settings.guard.show')} name="showGuard" checked={!!s.showGuard} onChange={(on) => { void save({ showGuard: on }); }} hint={t('settings.guard.show_hint')} />
    </section>
  );
}

/** Lines: the owner's own daily lines, one per row; saves when you leave the box. */
export function Lines() {
  const { s, save } = useSettings();
  const [v, setV] = useState<string | null>(null);
  const shown = v ?? String(s.lines ?? '');
  return (
    <section>
      <h2>{t('settings.lines.heading')}</h2>
      <p className="hint">{t('settings.lines.hint')}</p>
      <Textarea
        rows={4}
        value={shown}
        aria-label={t('settings.lines.heading')}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          if (v !== null && v !== String(s.lines ?? '')) void save({ lines: v });
          setV(null);
        }}
      />
    </section>
  );
}
