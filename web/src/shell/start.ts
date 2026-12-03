import { isOn } from '/js/modules.js';
import * as store from '/js/store.js';
import { text } from '../xo/text';
import { route } from '../router';
import type { Prefs } from '../xo/look';
import { SCREENS } from '../screens/registry';

const navKeys = (): string[] => Object.keys(text('app.nav') || {});

/** The screens whose module is on, in the owner's side bar order, then the rest in their wording order. */
export function navOrder(prefs: Prefs): string[] {
  const keys = navKeys().filter(isOn);
  const first = (prefs.nav?.order || []).filter((k) => keys.includes(k));
  return first.concat(keys.filter((k) => !first.includes(k)));
}

/** The side bar's screens: ordered, less the ones the owner hid. Hidden screens still open by route. */
export function visibleNav(prefs: Prefs): string[] {
  const hidden = prefs.nav?.hidden || [];
  return navOrder(prefs).filter((k) => !hidden.includes(k));
}

/** The sections on the phone's bottom bar, less any module that is off. */
export function tabKeys(prefs: Prefs): string[] {
  return (prefs.tabs || []).filter(isOn);
}

/** The screen that opens when the address has none: Canvas on a window 120rem or wider once a canvas exists, else Today. */
export function startName(prefs: Prefs): string {
  const pick = prefs.start;
  if (pick === 'canvas' || pick === 'today') return pick;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const phone = window.matchMedia('(max-width: 39.99rem)').matches;
  return !phone && window.innerWidth >= 120 * rem && store.byKind('canvas').length > 0 ? 'canvas' : 'today';
}

/**
 * Turns a hash into the screen to draw. An empty hash opens the start screen; an unknown screen, or one whose module
 * is off, opens the first screen in the side bar's order. `replaced` is true when the address should be rewritten.
 */
export function resolve(hash: string, prefs: Prefs): { name: string; params: string[]; replaced: boolean } {
  const r = route(hash);
  const nav = navKeys();
  const known = (n: string) => n in SCREENS || n === 'more' || nav.includes(n);
  const usable = (n: string) => known(n) && (!nav.includes(n) || isOn(n));
  let name = r.name || startName(prefs);
  if (!usable(name)) name = navOrder(prefs)[0] || 'today';
  const replaced = name !== r.name;
  return { name, params: replaced ? [] : r.params, replaced };
}
