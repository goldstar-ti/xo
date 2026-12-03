import { useEffect, useRef } from 'react';
import { isOn } from '/js/modules.js';
import { boundInActive, comboOf, matchKey, setScope } from '/js/keymap.js';
import { t } from '../xo/text';
import { notify } from '../ui';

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

function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented) return;
  if (screen && screen.fn(e)) {
    e.preventDefault();
    return;
  }
  const id = matchKey('global', e);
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

/** Registers the global actions the shell owns: theme, zoom and Colourful. Other steps add their own. */
export function useShellKeys(): void {
  useEffect(() => {
    const L = () => window.XOLook;
    const offs = [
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
      registerGlobal('global.colourful', () => {
        L().change((_s, look) => { (look as any).colourful = !(look as any).colourful; });
        notify(t((L().active().look as any).colourful ? 'keys.colourful_on' : 'keys.colourful_off'));
      }),
    ];
    return () => offs.forEach((off) => off());
  }, []);
}
