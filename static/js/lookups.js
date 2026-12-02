// The check-in choice lists (lookups). The original lists live in content/text/checkin.yaml. Once
// the owner edits a list it is kept as a lookup item (static/js/lkp.js, lkp_checkin_<key>), syncs like
// any other item, and replaces the original. This module is the check-in view of those lists.
import * as lkp from './lkp.js';
import { text } from './text.js';

// One entry per editable check-in list; the lists themselves are registered in lkp.js.
export const LOOKUPS = [
  { key: 'did', source: 'checkin.day_chips' },
  { key: 'body', source: 'checkin.body_chips' },
  { key: 'sleep', source: 'checkin.sleep_chips' },
];

/** Group key to group name, in screen order, from checkin.groups. */
export const groupNames = () => text('checkin.groups') || {};

const find = (key) => LOOKUPS.find((l) => l.key === key);

/** True when the list's original version is split into groups. */
export const grouped = (key) => !Array.isArray(text(find(key).source));

/** The original rows for a list, from the YAML. */
export function defaults(key) {
  const raw = text(find(key).source);
  if (Array.isArray(raw)) return raw.map((v) => ({ text: String(v), group: '' }));
  return Object.entries(raw || {}).flatMap(([group, list]) => (list || []).map((v) => ({ text: String(v), group })));
}

/** True when the owner has their own version of the list. */
export const isOwn = (key) => lkp.isOwn(`checkin_${key}`);

/** The rows in use: [{ text, group }] from the owner's version if there is one, otherwise the original. */
export const rows = (key) => lkp.rows(`checkin_${key}`).map((r) => ({ text: r.name, group: r.group || '' }));
