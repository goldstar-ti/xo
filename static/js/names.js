// Screen names: the owner can rename any screen. The names sync through the settings item
// (`screenNames`: { key: name }); a blank name means the original.
import * as store from './store.js';
import { t, text } from './text.js';

const defaultName = (k) => (k === 'more' ? t('app.more') : text('app.nav')[k]);

/** The name shown for a screen: the owner's, or the original. */
export function screenName(k) {
  return (store.settings().screenNames || {})[k]?.trim() || defaultName(k);
}

/** The name the owner set for a screen, or an empty string. */
export const ownName = (k) => (store.settings().screenNames || {})[k]?.trim() || '';

/** The names the owner has set, as one string, for noticing a change. */
export const namesSignature = () => JSON.stringify(store.settings().screenNames || {});

/** Saves a screen's name; a blank name removes it. */
export async function setScreenName(k, name) {
  const s = store.settings();
  const screenNames = { ...(s.screenNames || {}) };
  const v = (name || '').trim();
  if (v) screenNames[k] = v; else delete screenNames[k];
  await store.save('settings', 'settings', { ...s, screenNames }, { silent: true });
  window.dispatchEvent(new CustomEvent('xo:look', { detail: { quiet: true } })); // a silent save does not redraw the bars
}
