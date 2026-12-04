const WIDE = window.matchMedia('(min-width: 60rem)');
/** The screen needs this much room (in rem) for a form to sit beside it. */
export const MIN_MAIN_REM = 90;
let col: HTMLElement | null = null;

/** The shell gives the detail column's element here as a ref callback (null when it unmounts). */
export function setDetailColumn(el: HTMLElement | null): void {
  col = el;
}

/** The column forms open in, or null before the shell has drawn it. */
export const detailColumn = (): HTMLElement | null => col;

const zoom = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

/**
 * True when a form can open in the page: the owner's choice is Page (look key `formAt`), the window is wide and the screen
 * is wide enough to share (port of detailFits() in detail.js).
 */
export function detailFits(): boolean {
  if (document.documentElement.dataset.formAt === 'popover' || !WIDE.matches || !col?.isConnected) return false;
  const main = col.closest('.main');
  if (!main) return false;
  return main.getBoundingClientRect().width / zoom() / rem() >= MIN_MAIN_REM;
}
