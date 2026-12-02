// Owner lists as lookup items. Each list is one item, kind `lkp`, id `lkp_<name>`, payload
// { rows: [{ id, name, icon, group, active }] } in screen order. Until the owner edits a list, its rows
// come from the older place (legacy) or from the original wording in the YAML (seed).
// Adding a list is one entry in LKP plus its wording under settings.lookups.lists.
import * as store from './store.js';
import { text } from './text.js';
import { uid } from './util.js';

const ROUTINE_ICONS = {
  meal: 'tabler/tools-kitchen-2', water: 'tabler/droplet', meds: 'tabler/pill', sleep: 'tabler/moon', other: 'tabler/repeat',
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

/** The registry. value: 'id' stores the row id; 'name' stores the row's name. */
export const LKP = [
  {
    name: 'routine_type', source: 'forms.routine.types', value: 'id', icons: true, grouped: false, defaultIcons: ROUTINE_ICONS,
    seed: () => Object.entries(text('forms.routine.types') || {}).map(([id, name]) => ({ id, name: String(name), active: true })),
    legacy: () => null,
    used: (id) => store.byKind('routine').some((r) => r.data.type === id),
  },
  chipList('did', 'checkin.day_chips'),
  chipList('body', 'checkin.body_chips'),
  chipList('sleep', 'checkin.sleep_chips'),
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
