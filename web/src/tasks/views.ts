// Saved task views (kind `taskview`): the filters and table layout kept under a name.
import { uid } from '/js/core.js';
import * as store from '/js/store.js';
import { DEFAULT_TABLE, EMPTY_FILTERS, filtersOf, type Filters, type TableState, type TaskPrefs } from './model';

export const VIEW_KIND = 'taskview';

/** One saved view as stored. */
export interface SavedView {
  name: string;
  saved: string;
  filters: Filters;
  table: Omit<TableState, 'viewId'>;
}

/** Saved views, by name. */
export const listViews = (): { id: string; data: SavedView }[] =>
  store
    .byKind(VIEW_KIND)
    .map((i) => ({ id: i.id, data: i.data as SavedView }))
    .sort((a, b) => String(a.data.name).localeCompare(String(b.data.name)));

/** Saves the current filters and table layout under name; the same name (any case) overwrites. Returns the id. */
export async function saveView(name: string, p: TaskPrefs): Promise<string> {
  const same = listViews().find((v) => String(v.data.name).toLowerCase() === name.toLowerCase());
  const id = same ? same.id : `${VIEW_KIND}:${uid()}`;
  const { hidden, sizing, sorting, grouping } = p.table;
  const data: SavedView = {
    name,
    saved: new Date().toISOString(),
    filters: filtersOf(p),
    table: { hidden, sizing, sorting, grouping },
  };
  await store.save(VIEW_KIND, id, data);
  return id;
}

/** The prefs patch that applies a saved view. */
export const viewPatch = (id: string, v: SavedView): Partial<TaskPrefs> => ({
  ...EMPTY_FILTERS,
  ...v.filters,
  table: { ...DEFAULT_TABLE, ...v.table, viewId: id },
});
