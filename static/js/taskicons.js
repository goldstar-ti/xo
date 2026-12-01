// Icons for task categories, places and focus levels. Names not listed here (the owner's own categories) get a generic icon.
import { icon } from './icons.js';
import { h } from './util.js';
export const TAG_ICONS = { home: 'tabler/home', money: 'tabler/coin', health: 'tabler/heartbeat', admin: 'tabler/briefcase', people: 'tabler/users' };
export const PLACE_ICONS = { home: 'tabler/home', out: 'tabler/walk', phone: 'tabler/phone', computer: 'tabler/device-laptop' };
export const CONTEXT_ICONS = {
  phone: 'tabler/phone', home: 'tabler/home', computer: 'tabler/device-laptop', out: 'tabler/walk',
  work: 'tabler/briefcase', errands: 'tabler/shopping-cart', anywhere: 'tabler/world',
};
export const AREA_ICONS = { work: 'tabler/briefcase', health: 'tabler/heartbeat', home: 'tabler/home', people: 'tabler/users', learning: 'tabler/school' };
export const FOCUS_ICONS = { '': 'tabler/bolt', low: 'tabler/battery-1', medium: 'tabler/battery-2', high: 'tabler/battery-4' };
export const ALL_ICON = 'tabler/category';

// The owner's own pick (synced on the taskmeta entry) wins, then the fixed maps, then a generic icon.
export const tagIcon = (id, list = []) => list.find((x) => x.id === id)?.icon || TAG_ICONS[id] || 'tabler/tag';
export const placeIcon = (id, list = []) => list.find((x) => x.id === id)?.icon || PLACE_ICONS[id] || 'tabler/map-pin';
export const contextIcon = (id, list = []) => list.find((x) => x.id === id)?.icon || CONTEXT_ICONS[id] || 'tabler/at';
export const areaIcon = (id, list = []) => list.find((x) => x.id === id)?.icon || AREA_ICONS[id] || 'tabler/target';
export const focusIcon = (v) => FOCUS_ICONS[v || ''] || FOCUS_ICONS[''];

export const PRIO_ICONS = { high: 'tabler/chevrons-up', normal: 'tabler/minus', low: 'tabler/chevron-down' };
export const prioIcon = (p) => PRIO_ICONS[p] || PRIO_ICONS.normal;
/** An icon then a label, as the children of a chip or option. */
export const withIcon = (name, label) => [icon(name), h('span', {}, label)];
