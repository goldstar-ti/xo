import { useEffect, useRef } from 'react';
import { isOn } from '/js/modules.js';
import { boundInActive, comboOf, keyFor, matchKey, setScope } from '/js/keymap.js';
import { t } from '../xo/text';
import { notify } from '../ui';
import { dictate, voiceEnabled } from '../xo/voice';
import { toggleAllSource } from '../editor/sources';
import { closeActiveTab, cycleTab, paneOn, toggleMax, togglePane } from './panestore';

type Run = (e: KeyboardEvent) => boolean | void;
const globals = new Map<string, Run>();
let screen: { scope: string; fn: (e: KeyboardEvent) => boolean } | null = null;
let installed = false;

/** Lets a global action run; fn returns false when it did nothing. Returns the unregister function. */
export function registerGlobal(id: string, fn: Run): () => void {
  globals.set(id, fn);
  return () => {
    if (globals.get(id) === fn) globals.delete(id);
  };
}

/** While the calling screen is mounted, its scope is live in keymap.js and fn sees each key first (true = used). */
export function useScreenKeys(scope: string, fn: (e: KeyboardEvent) => boolean, on = true): void {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!on) return;
    const mine = { scope, fn: (e: KeyboardEvent) => ref.current(e) };
    screen = mine;
    setScope(scope, true);
    return () => {
      if (screen === mine) screen = null;
      setScope(scope, false);
    };
  }, [scope, on]);
}

const goTo = (id: string): boolean => {
  const name = id.slice('global.go_'.length);
  if (!isOn(name)) return false;
  location.hash = `#/${name}`;
  return true;
};

// The same test as dialogOpen() in keymap.js: a modal dialog or an open form popover.
const dialogOpen = () => !!document.querySelector('dialog[open]:modal, dialog.xo-pop[open][data-form], dialog.xo-detail[open]');

function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented) return;
  if (screen && screen.fn(e)) {
    e.preventDefault();
    return;
  }
  let id = matchKey('global', e);
  // matchKey is silent while a dialog is open; dictation still works in the dialog's own text boxes.
  if (!id && dialogOpen() && comboOf(e) && comboOf(e) === keyFor('global.voice')) id = 'global.voice';
  if (!id || boundInActive(comboOf(e))) return;
  const run = globals.get(id) || (id.startsWith('global.go_') ? () => goTo(id) : null);
  if (run && run(e) !== false) e.preventDefault();
}

/** Starts the one document key listener. Safe to call more than once. */
export function installKeys(): void {
  if (installed) return;
  installed = true;
  document.addEventListener('keydown', onKey);
}

/** The zoom levels a browser steps through with Ctrl and the mouse wheel, then 100 apart up to the dial's top. */
export const ZOOM_STEPS = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500, 600, 700];

/** The next zoom level above (dir 1) or below (dir -1) a value, as a browser's wheel zoom picks it. */
export function zoomStep(now: number, dir: number): number {
  const next =
    dir > 0 ? ZOOM_STEPS.find((z) => z > now + 0.01) : [...ZOOM_STEPS].reverse().find((z) => z < now - 0.01);
  return next ?? (dir > 0 ? ZOOM_STEPS[ZOOM_STEPS.length - 1] : ZOOM_STEPS[0]);
}

// Text boxes dictation can type into (a checkbox or a button cannot take text).
const DICTATE_FIELD =
  'textarea, input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="file"], [type="color"], [type="date"], [type="time"], [type="number"])';
const voiceOwner = {};

/** Types spoken text into the box that had focus: through setRangeText for a field, execCommand for an editor. */
function speakInto(el: HTMLElement, said: string): void {
  el.focus();
  if (el.matches(DICTATE_FIELD)) {
    const box = el as HTMLInputElement | HTMLTextAreaElement;
    const at = box.selectionStart ?? box.value.length;
    const text = (at > 0 && !/\s/.test(box.value[at - 1]) ? ' ' : '') + said;
    box.setRangeText(text, at, box.selectionEnd ?? at, 'end');
    box.dispatchEvent(new Event('input', { bubbles: true }));
  } else {
    const sel = window.getSelection();
    const before = sel && sel.anchorNode && sel.anchorOffset > 0 ? (sel.anchorNode.textContent || '')[sel.anchorOffset - 1] : '';
    document.execCommand('insertText', false, (before && !/\s/.test(before) ? ' ' : '') + said);
  }
}

/** Starts dictation into the focused text box, or says to click in one first. Returns false when dictation is off. */
function dictateHere(): boolean {
  if (!voiceEnabled()) return false;
  const el = document.activeElement as HTMLElement | null;
  const editable = el?.matches?.('[contenteditable]:not([contenteditable="false"])');
  if (!el || !(editable || el.matches(DICTATE_FIELD))) {
    notify(t('voice.no_field'));
    return true;
  }
  dictate(voiceOwner, (said) => speakInto(el, said), { state: () => {}, live: () => {} });
  return true;
}

/** Switches Colourful mode and says which way it went. */
export function toggleColourful(): void {
  const L = window.XOLook;
  L.change((_s, look) => { (look as any).colourful = !(look as any).colourful; });
  notify(t((L.active().look as any).colourful ? 'keys.colourful_on' : 'keys.colourful_off'));
}

/** Registers the global actions the shell owns: palette, shortcut list, dictation, Markdown view, theme, zoom, Colourful and the side pane. */
export function useShellKeys(): void {
  useEffect(() => {
    const L = () => window.XOLook;
    const offs = [
      ...['palette', 'palette_alt'].map((k) =>
        registerGlobal(`global.${k}`, () => {
          window.dispatchEvent(new Event('xo:palette'));
        }),
      ),
      registerGlobal('global.shortcuts', () => {
        window.dispatchEvent(new Event('xo:shortcuts'));
      }),
      registerGlobal('global.voice', () => dictateHere()),
      registerGlobal('global.md_preview', () => toggleAllSource()),
      registerGlobal('global.theme', () => {
        const mode = document.documentElement.dataset.scheme === 'dark' ? 'light' : 'dark';
        L().change((_s, look) => { look.mode = mode; });
        notify(t('palette.theme_now', { mode: t(`palette.mode_${mode}`) }));
      }),
      ...['zoom_in', 'zoom_out', 'zoom_reset'].map((k) =>
        registerGlobal(`global.${k}`, () => {
          const look = L().active().look as any;
          const next = k === 'zoom_reset' ? (L().DEFAULT_LOOK as any).zoom : zoomStep(look.zoom, k === 'zoom_in' ? 1 : -1);
          L().change((_s, l) => { (l as any).zoom = next; });
          notify(t('palette.zoom_now', { zoom: (L().active().look as any).zoom }));
        }),
      ),
      registerGlobal('global.colourful', () => toggleColourful()),
      // The side pane's keys do nothing when the pane is off, so the key is left to the page.
      registerGlobal('global.pane_toggle', () => (paneOn() ? (togglePane(), true) : false)),
      registerGlobal('global.pane_max', () => (paneOn() ? (toggleMax(), true) : false)),
      registerGlobal('global.pane_close', () => (paneOn() ? (closeActiveTab(), true) : false)),
      registerGlobal('global.tab_prev', () => (paneOn() ? (cycleTab(-1), true) : false)),
      registerGlobal('global.tab_next', () => (paneOn() ? (cycleTab(1), true) : false)),
    ];
    return () => offs.forEach((off) => off());
  }, []);
}
