// And/or rules for the task filters: react-querybuilder builds the group, JsonLogic tests each task.
import jsonLogic from 'json-logic-js';
import { formatQuery, type Field, type RuleGroupType } from 'react-querybuilder';
import { t, text } from '../xo/text';
import type { TaskMeta } from './actions';

/** True when the group holds at least one rule. */
export const hasRules = (q: RuleGroupType | null): q is RuleGroupType => !!q && q.rules.length > 0;

const cache = new WeakMap<object, ((d: any) => boolean) | null>();

/** A test for one normalised task payload, or null when there are no rules. */
export function ruleFilter(q: RuleGroupType | null): ((d: any) => boolean) | null {
  if (!hasRules(q)) return null;
  if (cache.has(q)) return cache.get(q) ?? null;
  const logic = formatQuery(q, { format: 'jsonlogic', parseNumbers: true });
  const fn = logic ? (d: any) => !!jsonLogic.apply(logic as any, d) : null;
  cache.set(q, fn);
  return fn;
}

const op = (name: string, key: string) => ({ name, label: t(`lists.tasks.r.rules.ops.${key}`) });
const TEXT_OPS = () => [op('contains', 'contains'), op('doesNotContain', 'not_contains'), op('=', 'is'), op('!=', 'is_not')];
const PICK_OPS = () => [op('=', 'is'), op('!=', 'is_not')];
const LIST_OPS = () => [op('contains', 'is'), op('doesNotContain', 'is_not')];
const label = (k: string) => t(`forms.task.labels.${k}`);
const fromMap = (key: string) =>
  Object.entries(text(key) as Record<string, string>)
    .filter(([v]) => v !== '')
    .map(([name, lab]) => ({ name, label: lab }));

/** The fields a rule can test, with their tests and choices, worded from content/text. */
export function ruleFields(meta: TaskMeta): Field[] {
  return [
    { name: 'title', label: label('title'), operators: TEXT_OPS() },
    { name: 'project', label: label('project'), operators: TEXT_OPS() },
    {
      name: 'priority',
      label: label('priority'),
      valueEditorType: 'select',
      values: fromMap('forms.task.priorities'),
      operators: PICK_OPS(),
    },
    {
      name: 'status',
      label: t('lists.tasks.table.status'),
      valueEditorType: 'select',
      values: fromMap('lists.tasks.columns'),
      operators: PICK_OPS(),
    },
    {
      name: 'energy',
      label: label('energy'),
      valueEditorType: 'select',
      values: fromMap('forms.task.energies'),
      operators: PICK_OPS(),
    },
    {
      name: 'tags',
      label: label('tags'),
      valueEditorType: 'select',
      values: meta.tags.map((r) => ({ name: r.id, label: r.name })),
      operators: LIST_OPS(),
    },
    {
      name: 'places',
      label: label('places'),
      valueEditorType: 'select',
      values: meta.places.map((r) => ({ name: r.id, label: r.name })),
      operators: LIST_OPS(),
    },
    {
      name: 'due',
      label: label('due'),
      inputType: 'date',
      operators: [op('<', 'before'), op('>', 'after'), op('=', 'on')],
    },
    {
      name: 'est',
      label: label('est'),
      inputType: 'number',
      operators: [op('<', 'less'), op('>', 'more'), op('=', 'equals')],
    },
  ] as Field[];
}
