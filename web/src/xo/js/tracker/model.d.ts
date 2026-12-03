export interface PickValue {
  v: string;
  closed?: boolean;
  inverse?: string;
}
export interface Project {
  id: string;
  name: string;
  key: string;
  order: number;
  archived: boolean;
  next: number;
  lists: Record<string, PickValue[]>;
  readOnly?: boolean;
}
export interface PmItem {
  id: string;
  project: string;
  num: number;
  title: string;
  body: string;
  test_steps: string;
  kind: string;
  status: string;
  priority: string;
  area: string;
  owner: string;
  labels: string[];
  due: string;
  checklist: { t: string; done: boolean }[];
  links: { to: string; type: string }[];
  comments: { at: string; text: string }[];
  events: { at: string; type: string; field?: string; from?: unknown; to?: unknown }[];
  resolution: string;
  created: string;
  updated: string;
  closed_at: string;
  custom?: Record<string, unknown>;
  readOnly?: boolean;
}
export interface TrackerFilters {
  q?: string;
  open?: boolean;
  status?: string;
  kind?: string;
  priority?: string;
  area?: string;
  owner?: string;
  label?: string;
  due?: 'overdue' | 'week' | 'set' | '';
  closedDays?: number;
}
export interface SavedView {
  id: string;
  name: string;
  filters: TrackerFilters;
}
export interface LinkRow {
  item: PmItem;
  type: string;
  label: string;
  own: boolean;
}
export declare const PROJECT: string;
export declare const ITEM: string;
export declare const FIELDS: string[];
export declare const LIST_KEYS: string[];
export declare const projects: (opts?: { archived?: boolean }) => Project[];
export declare function project(id: string): Project | undefined;
export declare function items(projectId?: string | null): PmItem[];
export declare function item(id: string): PmItem | undefined;
export declare const readOnly: (it?: PmItem | null) => boolean;
export declare const ref: (it: PmItem) => string;
export declare function byRef(r: string): PmItem | undefined;
export declare function lists(projectId: string): Record<string, PickValue[]>;
export declare const values: (projectId: string, key: string) => string[];
export declare const isClosed: (it: PmItem) => boolean;
export declare const isOverdue: (it: PmItem) => boolean;
export declare function defaultLists(): Record<string, PickValue[]>;
export declare function addProjectLabel(projectId: string, name: string): Promise<void>;
export declare function linksFor(id: string): LinkRow[];
export declare const labelsIn: (projectId: string) => string[];
export declare function saveProject(id: string, data: unknown): Promise<void>;
export declare function createProject(p: { name: string; key: string }): Promise<string>;
export declare function createItem(projectId: string, fields?: Partial<PmItem>): Promise<string>;
export declare function normaliseLabels(raw: unknown): string[];
export declare function updateItem(id: string, changes: Partial<PmItem>, opts?: { note?: string }): Promise<void>;
export declare function closeItem(id: string, opts?: { status?: string; resolution?: string }): Promise<void>;
export declare function reopenItem(id: string): Promise<void>;
export declare function addComment(id: string, note: string): Promise<void>;
export declare function setChecklist(id: string, checklist: { t: string; done: boolean }[]): Promise<void>;
export declare function addLink(id: string, toId: string, type: string): Promise<void>;
export declare function removeLink(fromId: string, toId: string, type: string): Promise<void>;
export declare function deleteItem(id: string): Promise<void>;
export declare function bulkUpdate(ids: string[], changes: Partial<PmItem>): Promise<number>;
export declare function renameValue(projectId: string, key: string, from: string, to: string): Promise<void>;
export declare const savedViews: () => SavedView[];
export declare function saveViews(views: SavedView[]): Promise<void>;
export declare function matches(it: PmItem, f?: TrackerFilters): boolean;
export declare const rank: (it: PmItem, key: string) => number;
