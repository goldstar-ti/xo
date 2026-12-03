import { lazy, type ComponentType } from 'react';

/** The screens rebuilt in XOR, each loaded on first use. Later steps add inbox, settings, tracker and canvas. */
export const SCREENS: Record<string, () => Promise<{ default: ComponentType<any> }>> = {
  gallery: () => import('../gallery'),
  appearance: () => import('./Appearance'),
  today: () => import('./Today'),
  inbox: () => import('./Inbox'),
  settings: () => import('./Settings'),
  tracker: () => import('./Tracker'),
  routine: () => import('./Routine'),
  tasks: () => import('./Tasks'),
  diary: () => import('./Diary'),
  bills: () => import('./Bills'),
  obligations: () => import('./Duties'),
  notes: () => import('./Notes'),
  checkin: () => import('./Checkin'),
  plan: () => import('./Plan'),
  workbook: () => import('./Workbook'),
  more: () => import('./More'),
};

const lazyCache = new Map<string, ComponentType<any>>();

/** The lazy component for a screen name, or null when XOR has not rebuilt it. */
export function getScreen(name: string): ComponentType<any> | null {
  if (!(name in SCREENS)) return null;
  let Comp = lazyCache.get(name);
  if (!Comp) {
    Comp = lazy(SCREENS[name]);
    lazyCache.set(name, Comp);
  }
  return Comp;
}
