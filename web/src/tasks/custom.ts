// The data half of static/js/customfields.js for tasks: definitions, value text and the form values.
import { fmtDay } from '/js/core.js';
import * as store from '/js/store.js';

/** One custom field the owner has added to tasks. */
export interface FieldDef {
  id: string;
  name: string;
  type: 'text' | 'long' | 'number' | 'date' | 'choice' | 'choices' | 'yesno';
  options?: string[];
  show?: boolean;
}

/** The kinds that take custom fields: [kind, text key for its name]. */
export const FIELD_KINDS: [string, string][] = [
  ['appointment', 'fields.kinds.appointment'],
  ['task', 'fields.kinds.task'],
  ['routine', 'fields.kinds.routine'],
  ['bill', 'fields.kinds.bill'],
  ['obligation', 'fields.kinds.obligation'],
  ['report', 'fields.kinds.report'],
  ['checkin', 'fields.kinds.checkin'],
  ['pm_item', 'fields.kinds.pm_item'],
  ['note', 'fields.kinds.note'],
];

/** The field types, in the order the Settings list offers them. */
export const FIELD_TYPES: FieldDef['type'][] = ['text', 'long', 'number', 'date', 'choice', 'choices', 'yesno'];

/** Every definition, by kind (item `fields`). */
export function allDefs(): Record<string, FieldDef[]> {
  return store.get('fields')?.data || {};
}

/** Saves every definition (the whole { kind: [definition] } object). */
export function saveDefs(all: Record<string, FieldDef[]>): Promise<void> {
  return store.save('fields', 'fields', all);
}

const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/** The owner's custom field definitions for any kind (item `fields`, key kind), in order. */
export function defsOf(kind: string): FieldDef[] {
  const list = store.get('fields')?.data?.[kind];
  return Array.isArray(list) ? list.filter((d: FieldDef) => d && d.id) : [];
}

/** The owner's custom fields for tasks, in order (item `fields`, key `task`). */
export function taskDefs(): FieldDef[] {
  return defsOf('task');
}

/** The text for one value, or '' when it has none. A number of 0 counts as not set. */
export function valueText(def: FieldDef, v: unknown): string {
  if (isEmpty(v) || v === false) return '';
  if (def.type === 'number' && !Number(v)) return '';
  if (def.type === 'choices') return (Array.isArray(v) ? v : []).join(', ');
  if (def.type === 'date') return fmtDay(String(v));
  if (def.type === 'yesno') return v === true ? def.name : '';
  const s = String(v);
  return def.type === 'long' ? s.replace(/[*_`#>]/g, '').trim() : s;
}

/** "Name: value" for each shown field of a kind with a value (a yes shows the name alone). */
export function customMetaOf(kind: string, custom: Record<string, unknown> | undefined): string[] {
  return defsOf(kind)
    .filter((d) => d.show !== false)
    .map((d) => {
      const text = valueText(d, custom?.[d.id]);
      if (!text) return '';
      return d.type === 'yesno' ? text : `${d.name}: ${text}`;
    })
    .filter(Boolean);
}

/** "Name: value" for each shown task field with a value. */
export function customMeta(custom: Record<string, unknown> | undefined): string[] {
  return customMetaOf('task', custom);
}

/** The form values for a kind's fields: { cf_<id>: value }. */
export function customValuesOf(kind: string, custom: Record<string, unknown> | undefined): Record<string, unknown> {
  return Object.fromEntries(defsOf(kind).map((d) => [`cf_${d.id}`, custom?.[d.id]]));
}

/** The form values for the task fields: { cf_<id>: value }. */
export function customValues(custom: Record<string, unknown> | undefined): Record<string, unknown> {
  return customValuesOf('task', custom);
}

/** Takes the cf_ keys out of out and returns them as { id: value }. */
export function readCustom(out: Record<string, unknown>): Record<string, unknown> {
  const custom: Record<string, unknown> = {};
  for (const key of Object.keys(out)) {
    if (!key.startsWith('cf_')) continue;
    custom[key.slice(3)] = out[key];
    delete out[key];
  }
  return custom;
}
