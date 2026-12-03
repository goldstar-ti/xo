import { useMemo, useSyncExternalStore } from 'react';

export interface Look {
  kit: string;
  mode: string;
  layout2: string;
  motion: string;
  icoStroke: number;
  [key: string]: any;
}

export interface Prefs {
  title: string;
  tabs: string[];
  nav: { order: string[]; hidden: string[] };
  icons: Record<string, string>;
  side: string;
  clock24: boolean;
  [key: string]: any;
}

export interface ScheduledLook {
  id: string;
  name: string;
  from: string;
  to: string;
  on: boolean;
  look: Look;
}

export interface XOLook {
  state: { base: Look; scheduled: ScheduledLook[]; prefs: Prefs };
  prefs: Prefs;
  canUndo: boolean;
  editing: string | null;
  CHOICES: Record<string, string[]>;
  THEMES: Record<string, { name?: string; light: Record<string, string>; dark: Record<string, string> }>;
  FONTS: Record<string, Record<string, string>>;
  CHIP_STYLES: string[];
  MARK_SHAPES: string[];
  MARK_SHADOWS: string[];
  TOAST_SHADOWS: string[];
  MARK_TEMPLATES: Record<string, { kind: string; pts: number[][] }>;
  MARK_DRAW: Record<string, any>;
  START_CHOICES: string[];
  TOAST_AT: string[];
  TOAST_KINDS: string[];
  TOAST_ICONS: string[];
  PATTERN_KINDS: string[];
  SECTIONS: string[];
  BLOCKS: string[];
  LAUNCH: string[];
  LAUNCH_DEFAULT: string[];
  COLOUR_RANGE: Record<string, [number, number]>;
  DEFAULT_LOOK: Look;
  TYPE_ROLES: string[];
  TYPE_GROUPS: [string, string[]][];
  TYPE_RANGE: Record<string, [number, number]>;
  COLOUR_GROUPS: [string, string[]][];
  COLOUR_TOKENS: string[];
  SIZE_PRESETS: Record<string, Record<string, number>>;
  DEVICES: string[];
  presetOf(look: Look): string;
  stackOf(fontId: string): string;
  ensureFont(fontId: string): void;
  patternKey(): string;
  autoBase(): Look;
  active(): { look: Look; item: ScheduledLook | null };
  scheduledNow(): ScheduledLook | null;
  change(fn: (state: any, look: Look) => void, opts?: { quiet?: boolean; sameStep?: boolean; inPlace?: boolean }): void;
  undo(): boolean;
  defaultLook(): Look;
  encode(look: Look): string;
  decode(code: string): Look | null;
  surprise(): Look;
  colourOf(look: Look): { light: Record<string, string>; dark: Record<string, string> };
  snapshot(): any;
  applySaved(saved: any): void;
  apply(): void;
  reset(): void;
  setEditing(id: string | null): void;
  markSvg(draw: any, opts?: { fill?: string; stroke?: string; inner?: string }): string;
  markShapes(): any;
  cleanMarkDraw(draw: any): any;
  SX_SHAPES: string[];
  SX_ATTRS: Record<string, Record<string, { c?: string[]; n?: [number, number, number]; hex?: boolean; nullable?: boolean }>>;
  SX_FAMILIES: Record<string, { parts: string[]; def: Record<string, any> }>;
  SX_KINDS: Record<string, { icon: [string, string]; mod: string; line: Record<string, any> | false; tile: Record<string, any> | false; skip?: string[] }>;
  SX_IDS: string[];
  sxParts(id: string): string[];
  sxDefault(id: string): Record<string, Record<string, any>>;
  sxInherited(id: string): Record<string, Record<string, any>>;
  sxSpec(id: string): Record<string, Record<string, any>>;
  [key: string]: any;
}

declare global {
  interface Window {
    XOLook: XOLook;
  }
}

let rev = 0;
const bump = () => { rev += 1; };
window.addEventListener('xo:look', bump); // registered at import, so it runs before any component's listener
window.addEventListener('xo:look-inplace', bump);

const subscribe = (cb: () => void) => {
  window.addEventListener('xo:look', cb);
  window.addEventListener('xo:look-inplace', cb);
  return () => {
    window.removeEventListener('xo:look', cb);
    window.removeEventListener('xo:look-inplace', cb);
  };
};

/** The look on screen now, redrawn on every change (drags included). change and undo are XOLook's own. */
export function useLook() {
  const v = useSyncExternalStore(subscribe, () => rev);
  return useMemo(() => {
    const L = window.XOLook;
    const a = L.active();
    return { L, look: a.look, item: a.item, prefs: L.prefs, defaults: L.defaultLook(), canUndo: L.canUndo, change: L.change, undo: L.undo };
  }, [v]);
}

/** True when the Ribbon layout is active (Ribbon kit, or layout2 not off). */
export const ribbonLayout = () => document.documentElement.dataset.kit === 'ribbon' || document.documentElement.dataset.layout2 !== 'off';
