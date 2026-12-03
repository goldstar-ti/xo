import { fmtTime, hm } from '/js/core.js';
import * as lkp from '/js/lkp.js';
import { isOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { t, text } from '../xo/text';
import type { FormFieldDef, FormValues } from '../ui';

/** The four kinds of routine item. */
export type Rule = 'do' | 'cue' | 'limit' | 'cutoff';
/** Every rule, in the order the form offers them. */
export const RULES: Rule[] = ['do', 'cue', 'limit', 'cutoff'];
/** The icon for each rule. */
export const RULE_ICONS: Record<Rule, string> = {
  do: 'tabler/checkbox',
  cue: 'tabler/bell',
  limit: 'tabler/gauge',
  cutoff: 'tabler/clock-stop',
};

/** The rule of a routine payload; a missing rule means To do. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ruleOf = (d: any): Rule => store.ruleOf(d);

/** Rules the form offers: Limit and Cut-off only while routine.limits is on, or when the item already has one. */
export const rulesOffered = (current: Rule): Rule[] =>
  RULES.filter((r) => r === 'do' || r === 'cue' || r === current || isOn('routine.limits'));

/** Text for a Limit's count: "2 of 3", "At the limit", "1 over". */
export function limitText(n: number, max: number): string {
  if (n > max) return t('today.rules.over', { n: n - max });
  if (n === max) return t('today.rules.at_limit');
  return t('today.rules.count', { n, max });
}

/** True while a Cut-off is open at this time. */
export const cutoffOpen = (time: string, now = new Date()) => hm(now) < time;

/** "Open until 2:00 pm" or "Closed for today". */
export function cutoffText(time: string, now = new Date()): string {
  return cutoffOpen(time, now) ? t('today.rules.open_until', { time: fmtTime(time) }) : t('today.rules.closed');
}

/** Values a new routine item starts with. */
export const ROUTINE_DEFAULTS = {
  rule: 'do',
  label: '',
  time: '12:00',
  type: 'other',
  active: true,
  nudge: 'default',
  nudgeAfter: 0,
  max: 3,
  noneAfter: '',
  soon: 15,
};

const isRule = (r: Rule) => ({ '==': [{ var: 'rule' }, r] });

/** The routine form's fields for the rule now chosen. */
export function routineFields(values: FormValues): FormFieldDef[] {
  const rule = ruleOf(values);
  const L = (k: string) => t(`forms.routine.labels.${k}`);
  const H = (k: string) => t(`forms.routine.hints.${k}`);
  const timeLabel = rule === 'limit' ? L('time_limit') : rule === 'cutoff' ? L('time_cutoff') : L('time');
  const nudge: [string, string][] = Object.entries(text('forms.routine.nudge_options') as Record<string, string>);
  return [
    {
      name: 'rule',
      type: 'stack',
      label: L('rule'),
      hint: t(`forms.routine.rule_hints.${rule}`),
      stack: rulesOffered(rule).map((r) => ({ value: r, label: t(`forms.routine.rules.${r}`), icon: RULE_ICONS[r] })),
    },
    { name: 'label', type: 'text', label: L('label'), hint: rule === 'cue' ? H('label_cue') : H('label'), required: true },
    {
      name: 'time',
      type: 'time',
      label: timeLabel,
      hint: rule === 'limit' ? H('time_limit') : undefined,
      required: rule !== 'limit',
      half: true,
    },
    { name: 'type', type: 'select', label: L('type'), half: true, options: lkp.options('routine_type', values.type) },
    { name: 'max', type: 'number', label: L('max'), hint: H('max'), min: 1, max: 99, half: true, required: true, showIf: isRule('limit') },
    { name: 'noneAfter', type: 'time', label: L('noneAfter'), hint: H('noneAfter'), half: true, showIf: isRule('limit') },
    { name: 'soon', type: 'number', label: L('soon'), hint: H('soon'), min: 0, max: 180, step: 5, half: true, showIf: isRule('cutoff') },
    { name: 'nudge', type: 'select', label: L('nudge'), half: true, options: nudge, showIf: isRule('do') },
    { name: 'nudgeAfter', type: 'number', label: L('nudgeAfter'), hint: H('nudgeAfter'), min: 0, max: 180, half: true, showIf: isRule('do') },
    { name: 'active', type: 'checkbox', label: L('active') },
  ];
}
