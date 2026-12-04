import { DEFAULT_ROUTINES, DEFAULT_SETTINGS } from '/js/content.js';
import { uid } from '/js/core.js';
import * as store from '/js/store.js';
import { clearUndo } from '../xo/undo';
import { kvClear, kvSet } from '../xo/kv';

/** Fills a new account with the default routines and settings. */
export async function seed(): Promise<void> {
  for (const r of DEFAULT_ROUTINES) await store.save('routine', uid(), { ...r, active: true }, { silent: true });
  await store.save('settings', 'settings', { ...DEFAULT_SETTINGS }, { silent: true });
}

/** Loads the owner's entries and writes the flags the service worker reads. */
export async function afterSignIn(): Promise<void> {
  await store.load();
  await kvSet('details', !!store.settings().details);
  await kvSet('clock24', window.XOLook.prefs.clock24);
}

/** Ends the session on the server, clears this device's flags and undo journal, then tells the shell. */
export async function signOut(): Promise<void> {
  try {
    await store.api('POST', '/api/auth/logout');
  } catch {
    /* still clear this device */
  }
  await kvClear().catch(() => {});
  clearUndo();
  window.dispatchEvent(new Event('xo:signed-out'));
}

/** Registers the service worker once, as the current app does. */
export function registerWorker(): void {
  navigator.serviceWorker?.register('/sw.js').catch(() => {});
}
