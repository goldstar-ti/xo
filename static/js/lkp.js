// Owner lists as lookup items. Each list is one item, kind `lkp`, id `lkp_<name>`, payload
// { rows: [{ id, name, icon, colour, group, active }] } in screen order. Until the owner edits a list, its rows
// come from the older place (legacy) or from the original wording in the YAML (seed).
// Adding a list is one entry in LKP plus its wording under settings.lookups.lists.
import * as store from './store.js';
import { text } from './text.js';
import { AREA_ICONS, CONTEXT_ICONS, PLACE_ICONS, TAG_ICONS } from './taskicons.js';
import { uid } from './core.js';

const ROUTINE_ICONS = {
  meal: 'tabler/tools-kitchen-2', water: 'tabler/droplet', meds: 'tabler/pill', health: 'tabler/heartbeat', sleep: 'tabler/moon',
  hygiene: 'tabler/bath', outside: 'tabler/sun', connect: 'tabler/phone-call',
  calm: 'tabler/wind', write: 'tabler/notebook', focus: 'tabler/target', break: 'tabler/armchair', money: 'tabler/cash', other: 'tabler/repeat',
};

// Check-in chip lists: a YAML list, or a map of group key to list.
const chipSeed = (source) => {
  const raw = text(source);
  if (Array.isArray(raw)) return raw.map((v) => ({ id: String(v), name: String(v), group: '', active: true }));
  return Object.entries(raw || {}).flatMap(([group, list]) => (list || []).map((v) => ({ id: String(v), name: String(v), group, active: true })));
};
const chipLegacy = (key) => () => {
  const own = store.settings().lookups?.[key];
  return Array.isArray(own) ? own.map((r) => ({ id: r.text, name: r.text, group: r.group || '', active: true })) : null;
};
const chipClear = (key) => async () => {
  const s = store.settings();
  if (!Array.isArray(s.lookups?.[key])) return;
  const next = { ...s.lookups };
  delete next[key];
  await store.save('settings', 'settings', { ...s, lookups: next }, { silent: true });
};
const chipList = (key, source) => ({
  name: `checkin_${key}`, source, value: 'name', icons: false,
  get grouped() { return !Array.isArray(text(source)); },
  seed: () => chipSeed(source), legacy: chipLegacy(key), clearLegacy: chipClear(key), used: () => false,
});

// Task lists: the older place is the `taskmeta` item (tags, places, contexts, areas, projects).
const taskSeed = (source) => () => (text(source) || []).map((n) => ({ id: String(n).toLowerCase(), name: String(n), active: true }));
const taskLegacy = (key) => () => {
  const list = store.get('taskmeta')?.data?.[key];
  if (!Array.isArray(list)) return null;
  return list.map((x) => (typeof x === 'string' ? { id: x, name: x, active: true } : { ...x, active: true }));
};
const taskClear = (key) => async () => {
  const saved = store.get('taskmeta')?.data;
  if (!saved || !(key in saved)) return;
  const { [key]: _gone, ...rest } = saved;
  await store.save('taskmeta', 'taskmeta', rest, { silent: true });
};
const taskUsed = (field) => (id) => store.byKind('task').some((r) => {
  const v = r.data?.[field];
  return Array.isArray(v) ? v.includes(id) : v === id;
});
const taskList = (name, key, source, icons, field, used = taskUsed(field)) => ({
  name, source, value: 'id', icons: !!icons, grouped: false, defaultIcons: icons,
  seed: source ? taskSeed(source) : () => [], legacy: taskLegacy(key), clearLegacy: taskClear(key), used,
});

/** The registry. value: 'id' stores the row id; 'name' stores the row's name. */
export const LKP = [
  {
    name: 'routine_type', source: 'forms.routine.types', value: 'id', icons: true, colours: true, grouped: false, defaultIcons: ROUTINE_ICONS,
    seed: () => Object.entries(text('forms.routine.types') || {}).map(([id, name]) => ({ id, name: String(name), active: true })),
    legacy: () => null,
    used: (id) => store.byKind('routine').some((r) => r.data.type === id),
  },
  chipList('did', 'checkin.day_chips'),
  chipList('body', 'checkin.body_chips'),
  chipList('sleep', 'checkin.sleep_chips'),
  taskList('task_tag', 'tags', 'defaults.task_tags', TAG_ICONS, 'tags'),
  taskList('task_place', 'places', 'defaults.task_places', PLACE_ICONS, 'places'),
  taskList('task_context', 'contexts', 'defaults.task_contexts', CONTEXT_ICONS, 'contexts'),
  taskList('task_area', 'areas', 'defaults.task_areas', AREA_ICONS, 'area',
    (id) => Object.values(store.get('taskmeta')?.data?.projectAreas || {}).includes(id)),
  // Tasks hold the project's name, so the name is the value.
  { ...taskList('task_project', 'projects', null, null, 'project'), value: 'name' },
];

export const entry = (name) => LKP.find((l) => l.name === name);
const itemId = (name) => `lkp_${name}`;
const ownRows = (name) => store.get(itemId(name))?.data?.rows;

/** True when the owner has their own version (a lookup item, or a saved older copy). */
export const isOwn = (name) => Array.isArray(ownRows(name)) || !!entry(name).legacy?.();

/** The rows: the owner's item, else the older copy, else the original. Inactive rows only with all: true. */
export function rows(name, { all = false } = {}) {
  const e = entry(name);
  const list = ownRows(name) || e.legacy?.() || e.seed();
  return all ? list : list.filter((r) => r.active !== false);
}

const key = (name, r) => (entry(name).value === 'name' ? r.name : r.id);
const find = (name, v) => rows(name, { all: true }).find((r) => key(name, r) === v);

/** [[value, name]] of the active rows, plus the current value when it is hidden or no longer listed. */
export function options(name, current) {
  const out = rows(name).map((r) => [key(name, r), r.name]);
  if (current && !out.some(([v]) => v === current)) out.push([current, find(name, current)?.name || current]);
  return out;
}

/** The name shown for a stored value. */
export const label = (name, v) => find(name, v)?.name || v;

/** The icon for a stored value: the row's own, then the list's default, else null. */
export const iconOf = (name, v) => find(name, v)?.icon || entry(name).defaultIcons?.[v] || null;

/** The colour the owner gave a stored value, as #rrggbb, or null. Only lists with colours: true have one. */
export const colourOf = (name, v) => {
  const c = entry(name).colours ? find(name, v)?.colour : null;
  return typeof c === 'string' && /^#[0-9a-f]{6}/i.test(c) ? c.slice(0, 7).toLowerCase() : null;
};

/** Saves the whole list as the owner's version. */
export const saveRows = (name, list, opts = {}) => store.save('lkp', itemId(name), { rows: list }, { silent: true, ...opts });

/** Goes back to the original list. */
export async function reset(name) {
  if (store.get(itemId(name))) await store.remove(itemId(name));
  await entry(name).clearLegacy?.();
}

/** Appends a row and saves; returns the stored value for it. */
export async function addRow(name, labelText) {
  const row = { id: uid(), name: labelText, active: true };
  await saveRows(name, [...rows(name, { all: true }), row]);
  return key(name, row);
}
