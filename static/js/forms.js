// Add and edit dialogs for each kind of item.
import { customValues, formFields, readCustom } from './customfields.js';
import { mdEditor } from './mdeditor.js';
import { isOn } from './modules.js';
import * as store from './store.js';
import { askAddLabel } from './labels.js';
import { allTasks, saveMeta, saveTask, taskMeta, taskMetaAll } from './taskdata.js';
import { contextIcon, focusIcon, placeIcon, prioIcon, tagIcon, withIcon } from './taskicons.js';
import { blockedEditor, chipSet, repeatEditor, subtaskEditor } from './taskfields.js';
import { normaliseTask } from './tasks.js';
import { t, text } from './text.js';
import { combo } from './ui.js';
import { addDays, openForm, toast, today, toDate, uid } from './util.js';

// A field spec whose label (and, with hint: true, its hint) comes from forms.<form>.labels / .hints.
const fld = (form, name, { hint, ...props } = {}) => ({
  name,
  label: t(`forms.${form}.labels.${name}`),
  ...(hint ? { hint: t(`forms.${form}.hints.${name}`) } : {}),
  ...props,
});
const choices = (key) => Object.entries(text(key));
// The form values plus the custom field values (cf_<id>) for a kind.
const withCustom = (kind, values) => ({ ...values, ...customValues(kind, values.custom) });
const saved = () => toast(t('forms.saved'));
const deleted = () => toast(t('forms.deleted'));

// The task Project field: a single-value combo over the saved project names and every project in use.
function projectPicker(value) {
  const names = () => [...new Set([...taskMeta().projects, ...allTasks().map((i) => i.data.project)].filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const c = combo(t('forms.task.labels.project'), {
    id: 'f-project', value: value || '', options: names, placeholder: t('forms.task.placeholders.project'),
    async onNew(name) {
      const answer = await askAddLabel(name, { anchor: c.input, listName: t('forms.task.projects_list') });
      if (answer === 'add') { const meta = taskMeta(); await saveMeta({ ...meta, projects: [...meta.projects, name] }); }
      return answer !== 'cancel';
    },
  });
  return c;
}

export function editAppointment(item, rawPreset = {}) {
  const { onSaved, ...preset } = rawPreset;
  const values = item ? item.data : { date: today(), travel: 30, prep: 30, ...preset };
  openForm({
    title: t(item ? 'forms.appointment.heading_edit' : values.court ? 'forms.appointment.heading_court' : 'forms.appointment.heading_add'),
    values: withCustom('appointment', values),
    fields: [
      fld('appointment', 'title', { required: true }),
      fld('appointment', 'date', { type: 'date', required: true, half: true }),
      fld('appointment', 'time', { type: 'time', required: true, half: true }),
      fld('appointment', 'where'),
      fld('appointment', 'travel', { type: 'number', half: true }),
      fld('appointment', 'prep', { type: 'number', half: true, hint: true }),
      fld('appointment', 'notes', { type: 'textarea' }),
      fld('appointment', 'court', { type: 'checkbox', hint: true }),
      ...formFields('appointment', values.custom),
    ],
    async onSave(v) {
      const custom = { ...(values.custom || {}), ...readCustom(v) };
      // Keeps fields this form does not show (mins, remind from XOR).
      await store.save('appointment', item?.id || uid(), { ...(item?.data || {}), ...v, custom }, { day: v.date });
      saved();
      await onSaved?.();
    },
    onDelete: item && (async () => { await store.remove(item.id); deleted(); }),
  });
}

const TASK_TAB_ICONS = { task: 'tabler/pencil', steps: 'tabler/checklist', when: 'tabler/calendar', effort: 'tabler/bolt', links: 'tabler/link', notes: 'tabler/notes' };

export function editTask(item, rawPreset = {}) {
  const { onSaved, ...preset } = rawPreset;
  const values = item ? normaliseTask(item.data) : normaliseTask({ est: 30, ...preset });
  const meta = taskMeta();
  const everything = taskMetaAll();
  // The active entries, plus any hidden one this task already holds, so it still shows its name.
  const iconed = (key, pick, held = []) => {
    const list = everything[key].filter((x) => meta[key].some((m) => m.id === x.id) || held.includes(x.id));
    return list.map((x) => [x.id, withIcon(pick(x.id, everything[key]), x.name)]);
  };
  openForm({
    title: t(item ? 'forms.task.heading_edit' : 'forms.task.heading_add'),
    values: { ...withCustom('task', values), waiting_who: values.waiting?.who || '', waiting_since: values.waiting?.since || '', waiting_chase: values.waiting?.chase || '' },
    tabs: Object.entries(text('forms.task.tabs')).map(([key, label]) => [key, label, TASK_TAB_ICONS[key]]),
    fields: [
      fld('task', 'title', { required: true, tab: 'task' }),
      fld('task', 'step', { hint: true, tab: 'task' }),
      fld('task', 'priority', { type: 'custom', tab: 'task', build: (v) => chipSet(Object.entries(text('forms.task.priorities')).map(([key, label]) => [key, withIcon(prioIcon(key), label), { 'data-prio': key }]), v, { kind: 'prio' }) }),
      fld('task', 'tags', { type: 'custom', tab: 'task', build: (v) => chipSet(iconed('tags', tagIcon, v), v, { multi: true, kind: 'tag' }) }),
      isOn('tasks.subtasks') && fld('task', 'subtasks', { type: 'custom', tab: 'steps', hint: true, build: (v) => subtaskEditor(v) }),
      fld('task', 'due', { type: 'date', tab: 'when', half: true }),
      isOn('tasks.timeblocks') && fld('task', 'at', { type: 'time', tab: 'when', half: true }),
      isOn('tasks.repeats') && fld('task', 'repeat', { type: 'custom', tab: 'when', hint: true, filled: (v) => v.every !== 'none', build: (v) => repeatEditor(v) }),
      { name: 'deferUntil', label: t('forms.task.labels.defer_until'), hint: t('forms.task.hints.defer_until'), type: 'date', tab: 'when' },
      fld('task', 'someday', { type: 'checkbox', tab: 'when' }),
      fld('task', 'waiting_who', { type: 'text', tab: 'when' }),
      fld('task', 'waiting_since', { type: 'date', tab: 'when', half: true }),
      fld('task', 'waiting_chase', { type: 'date', tab: 'when', half: true }),
      fld('task', 'est', { type: 'number', tab: 'effort', half: true, hint: true }),
      fld('task', 'actual', { type: 'number', tab: 'effort', half: true, hint: true }),
      fld('task', 'energy', { type: 'custom', tab: 'effort', build: (v) => chipSet(Object.entries(text('forms.task.energies')).map(([key, label]) => [key, withIcon(focusIcon(key), label)]), v, { kind: 'focus' }) }),
      fld('task', 'contexts', { type: 'custom', tab: 'effort', build: (v) => chipSet(iconed('contexts', contextIcon, v), v, { multi: true, kind: 'place' }) }),
      fld('task', 'places', { type: 'custom', tab: 'effort', build: (v) => chipSet(iconed('places', placeIcon, v), v, { multi: true, kind: 'place' }) }),
      isOn('tasks.dependencies') && { name: 'blockedBy', tab: 'links', label: t('forms.task.labels.blocked_by'), hint: t('forms.task.hints.blocked_by'), type: 'custom', build: (v) => blockedEditor(v, item?.id) },
      fld('task', 'project', { type: 'custom', tab: 'links', build: (v) => projectPicker(v) }),
      ...formFields('task', values.custom).map((f) => ({ ...f, tab: 'links' })),
      fld('task', 'notes', { type: 'custom', tab: 'notes', hint: true, build: (v) => mdEditor({ value: v || '', label: t('forms.task.labels.notes'), rows: 5 }) }),
    ].filter(Boolean),
    async onSave(v) {
      const custom = { ...(values.custom || {}), ...readCustom(v) };
      const { waiting_who: who, waiting_since: since, waiting_chase: chase, ...rest } = v;
      const name = String(who || '').trim();
      const waiting = name || chase ? { who: name, since: since || today(), chase: chase || '' } : null;
      const data = { ...values, ...rest, waiting, custom };
      if (data.repeat.every !== 'none' && !data.due) data.due = today();
      await saveTask(item?.id || uid(), data);
      saved();
      await onSaved?.();
    },
    onDelete: item && (async () => { await store.remove(item.id); deleted(); }),
  });
}

export { pickTask, quickTask, toggleTask } from './taskdata.js';

export function editRoutine(item) {
  const rule = store.ruleOf(item?.data);
  openForm({
    note: rule === 'do' ? undefined : t('forms.routine.rule_note', { rule: t(`forms.routine.rules.${rule}`) }),
    title: t(item ? 'forms.routine.heading_edit' : 'forms.routine.heading_add'),
    values: withCustom('routine', item ? item.data : { time: '12:00', type: 'other', active: true, nudge: 'default', nudgeAfter: 0 }),
    fields: [
      fld('routine', 'label', { required: true, hint: true }),
      fld('routine', 'time', { type: 'time', required: rule !== 'limit', half: true }),
      fld('routine', 'type', { type: 'select', half: true, lkp: 'routine_type' }),
      fld('routine', 'active', { type: 'checkbox' }),
      fld('routine', 'nudge', { type: 'select', half: true, options: choices('forms.routine.nudge_options') }),
      fld('routine', 'nudgeAfter', { type: 'number', half: true, hint: true }),
      ...formFields('routine', item?.data?.custom),
    ],
    async onSave(v) {
      const custom = { ...(item?.data?.custom || {}), ...readCustom(v) };
      await store.save('routine', item?.id || uid(), { ...(item?.data || {}), ...v, custom });
      saved();
    },
    onDelete: item && (async () => { await store.remove(item.id); deleted(); }),
  });
}

export function editBill(item) {
  openForm({
    title: t(item ? 'forms.bill.heading_edit' : 'forms.bill.heading_add'),
    values: withCustom('bill', item ? item.data : { due: today(), repeat: 'monthly' }),
    fields: [
      fld('bill', 'name', { required: true }),
      fld('bill', 'amount', { type: 'number', step: '0.01', half: true }),
      fld('bill', 'due', { type: 'date', required: true, half: true }),
      fld('bill', 'repeat', { type: 'select', options: choices('forms.bill.repeats') }),
      fld('bill', 'autopay', { type: 'checkbox', hint: true }),
      fld('bill', 'notes', { type: 'textarea', rows: 2 }),
      ...formFields('bill', item?.data?.custom),
    ],
    async onSave(v) {
      const custom = { ...(item?.data?.custom || {}), ...readCustom(v) };
      await store.save('bill', item?.id || uid(), { ...(item?.data || {}), ...v, custom, finished: false });
      saved();
    },
    onDelete: item && (async () => { await store.remove(item.id); deleted(); }),
  });
}

export function nextDue(due, repeat) {
  const d = toDate(due);
  if (repeat === 'weekly') return addDays(due, 7);
  if (repeat === 'fortnightly') return addDays(due, 14);
  const months = { monthly: 1, quarterly: 3, yearly: 12 }[repeat];
  if (!months) return null;
  const target = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), last));
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;
}

export async function payBill(item) {
  const d = item.data;
  const next = nextDue(d.due, d.repeat);
  await store.save('bill', item.id, next
    ? { ...d, due: next, lastPaid: today() }
    : { ...d, finished: true, lastPaid: today() });
  toast(t(next ? 'forms.bill.paid_next' : 'forms.bill.paid'));
}

export function editObligation(item) {
  openForm({
    title: t(item ? 'forms.obligation.heading_edit' : 'forms.obligation.heading_add'),
    note: t('forms.obligation.note'),
    values: withCustom('obligation', item ? item.data : { schedule: 'none', weekday: '1', time: '09:00' }),
    fields: [
      fld('obligation', 'title', { required: true }),
      fld('obligation', 'detail', { type: 'textarea' }),
      fld('obligation', 'contact'),
      fld('obligation', 'schedule', { type: 'select', options: choices('forms.obligation.schedules') }),
      fld('obligation', 'weekday', { type: 'select', half: true, options: choices('forms.weekdays') }),
      fld('obligation', 'time', { type: 'time', half: true }),
      ...formFields('obligation', item?.data?.custom),
    ],
    async onSave(v) {
      const custom = { ...(item?.data?.custom || {}), ...readCustom(v) };
      await store.save('obligation', item?.id || uid(), { ...v, custom });
      saved();
    },
    onDelete: item && (async () => { await store.remove(item.id); deleted(); }),
  });
}

export function editReport(item) {
  openForm({
    title: t(item ? 'forms.report.heading_edit' : 'forms.report.heading_add'),
    note: t('forms.report.note'),
    values: withCustom('report', item ? item.data : { date: today() }),
    fields: [
      fld('report', 'date', { type: 'date', required: true }),
      fld('report', 'what', { type: 'textarea', required: true }),
      fld('report', 'who'),
      ...formFields('report', item?.data?.custom),
    ],
    async onSave(v) {
      const custom = { ...(item?.data?.custom || {}), ...readCustom(v) };
      await store.save('report', item?.id || uid(), { ...v, custom });
      saved();
    },
    onDelete: item && (async () => { await store.remove(item.id); deleted(); }),
  });
}

export function calendarLink(d) {
  const stamp = (date) =>
    `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}T` +
    `${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}00`;
  const start = toDate(d.date, d.time);
  const end = new Date(start.getTime() + 3600000);
  const q = new URLSearchParams({ action: 'TEMPLATE', text: d.title || '', dates: `${stamp(start)}/${stamp(end)}`, location: d.where || '' });
  return `https://calendar.google.com/calendar/render?${q}`;
}
