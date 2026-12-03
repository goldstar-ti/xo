// The message history kept on this device (IndexedDB `xo` / `kv`, keys `notices` and `mutes`), shared with the current
// app and the service worker. A port of the storage half of notices.js.
import { kvGet, kvSet } from './kv';

/** One saved message. */
export interface Notice {
  id: string;
  at: string;
  text: string;
  kind: string;
  cat: string;
  read: boolean;
  source: string;
  n: number;
  muted?: boolean;
  rid?: string;
  item?: unknown;
}
/** One mute rule: a category and a text fragment ('' for any text), until a time (null for always). */
export interface MuteRule { id: string; cat: string; match: string; until: string | null; created: string }

const KEY = 'notices';
const MUTES = 'mutes';
const CAP = 200;
const MAX_AGE = 30 * 86400000;

/** The icon for each message category. */
export const CAT_ICON: Record<string, string> = {
  saved: 'tabler/device-floppy', reminder: 'tabler/bell', checkin: 'tabler/heart', tasks: 'tabler/checklist',
  canvas: 'tabler/layout-dashboard', voice: 'tabler/microphone', sync: 'tabler/refresh', general: 'tabler/info-circle',
};
const ownIcons = (): Record<string, string> => {
  try { return window.XOLook.active().look.toast.icons || {}; } catch { return {}; }
};
/** The icon for a message: the owner's own pick first, then the category's. */
export const catIcon = (cat: string, kind: string): string => {
  const own = ownIcons();
  if (kind === 'bad') return own.bad || 'tabler/alert-triangle';
  return own[cat] || CAT_ICON[cat] || own.general || CAT_ICON.general;
};

const subs = new Set<() => void>();
let channel: BroadcastChannel | null = null;
try { channel = new BroadcastChannel('xo-notices'); } catch { /* no cross-tab updates */ }
const fire = () => subs.forEach((fn) => { try { fn(); } catch { /* one bad subscriber must not stop the rest */ } });
channel?.addEventListener('message', fire);
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.type === 'notice') fire(); });

/** Calls fn on any change to the history, also from other tabs and the service worker. Returns the unsubscribe function. */
export function subscribe(fn: () => void): () => void {
  subs.add(fn);
  return () => { subs.delete(fn); };
}

async function read(): Promise<Notice[]> {
  try { const v = await kvGet(KEY); return Array.isArray(v) ? (v as Notice[]) : []; } catch { return []; }
}
// Writes go one after another so two quick notices never overwrite each other.
let queue: Promise<unknown> = Promise.resolve();
function change(fn: (list: Notice[]) => Notice[] | null): Promise<void> {
  const run = queue.then(async () => {
    const list = fn(await read());
    if (!list) return;
    const cutoff = Date.now() - MAX_AGE;
    try { await kvSet(KEY, list.filter((e) => Date.parse(e.at) >= cutoff).slice(0, CAP)); } catch { /* storage unavailable */ }
    channel?.postMessage('change');
    fire();
  });
  queue = run.catch(() => {});
  return run;
}

// ---- mute rules ----
let muteCache: MuteRule[] = [];
const live = (list: MuteRule[]) => list.filter((m) => !m.until || Date.parse(m.until) > Date.now());
async function readMutes(): Promise<MuteRule[]> {
  try { const v = await kvGet(MUTES); return live(Array.isArray(v) ? (v as MuteRule[]) : []); } catch { return []; }
}
const loadMutes = async () => { muteCache = await readMutes(); };
loadMutes();
channel?.addEventListener('message', loadMutes);
/** Whether a message is held back by a mute rule. */
export const isMuted = (text: string, cat: string): boolean =>
  live(muteCache).some((m) => m.cat === cat && (!m.match || text.toLowerCase().includes(m.match)));
let mq: Promise<unknown> = Promise.resolve();
function changeMutes(fn: (list: MuteRule[]) => MuteRule[]): Promise<void> {
  const run = mq.then(async () => {
    const next = fn(await readMutes());
    muteCache = next;
    try { await kvSet(MUTES, next); } catch { /* storage unavailable */ }
    channel?.postMessage('change');
    fire();
  });
  mq = run.catch(() => {});
  return run;
}

/** The active mute rules. Expired ones are dropped. */
export const mutes = (): Promise<MuteRule[]> => mq.then(readMutes);
/** Mutes messages of one category whose text holds a fragment (case ignored); minutes null mutes for good. */
export function mute({ cat, match = '', minutes = null }: { cat: string; match?: string; minutes?: number | null }): Promise<void> {
  const rule: MuteRule = {
    id: crypto.randomUUID(), cat, match: String(match).trim().toLowerCase(), created: new Date().toISOString(),
    until: minutes == null ? null : new Date(Date.now() + minutes * 60000).toISOString(),
  };
  muteCache = [...muteCache, rule];
  return changeMutes((list) => [...list, rule]);
}
/** Removes one mute rule. */
export const unmute = (id: string): Promise<void> => {
  muteCache = muteCache.filter((m) => m.id !== id);
  return changeMutes((list) => list.filter((m) => m.id !== id));
};
/** The rules that hide a history entry. */
export const rulesFor = (e: Notice, rules: MuteRule[]): MuteRule[] =>
  rules.filter((m) => m.cat === e.cat && (!m.match || e.text.toLowerCase().includes(m.match)));

/** The history, newest first. */
export const history = (): Promise<Notice[]> => queue.then(read);
/** Removes one entry. */
export const clearOne = (id: string): Promise<void> => change((list) => list.filter((e) => e.id !== id));
/** Removes every entry. */
export const clearAll = (): Promise<void> => change(() => []);
/** Marks every entry read. */
export const markAllRead = (): Promise<void> =>
  change((list) => (list.some((e) => !e.read) ? list.map((e) => ({ ...e, read: true })) : null));
/** How many entries are unread. */
export const unreadCount = async (): Promise<number> => (await history()).filter((e) => !e.read).length;

/** Adds a message to the history; the same message twice in a row counts up instead. */
export function addEntry({ text, kind, cat, muted }: { text: string; kind: string; cat: string; muted: boolean }): Promise<void> {
  return change((list) => {
    const top = list[0];
    if (top && top.source === 'app' && top.text === text && top.kind === kind && top.cat === cat) {
      list[0] = { ...top, n: (top.n || 1) + 1, at: new Date().toISOString(), read: false, muted };
      return list;
    }
    return [{ id: crypto.randomUUID(), at: new Date().toISOString(), text, kind, cat, read: false, source: 'app', n: 1, muted }, ...list];
  });
}

const minutesToTomorrow8 = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  return Math.max(1, Math.ceil((d.getTime() - Date.now()) / 60000));
};
/** Minutes until midnight, for "mute for today". */
export const minutesToMidnight = (): number => {
  const d = new Date();
  d.setHours(24, 0, 0, 0);
  return Math.max(1, Math.ceil((d.getTime() - Date.now()) / 60000));
};

/** Snoozes one entry: a timed mute on its category and text. A reminder also comes back in 15 minutes. */
export async function snooze(e: Notice, minutes: number | 'tomorrow' | null): Promise<void> {
  await mute({ cat: e.cat, match: e.text, minutes: minutes === 'tomorrow' ? minutesToTomorrow8() : minutes });
  if (e.source === 'push' && e.rid) {
    try {
      await fetch(`/api/reminders/${e.rid}/snooze`, {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-XO': '1' }, body: JSON.stringify({ minutes: 15 }),
      });
    } catch { /* the mute still applies */ }
  }
}
