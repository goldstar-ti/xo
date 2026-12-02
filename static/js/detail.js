// The detail column: edit forms open here, beside the screen, when the window is wide enough
// (Appearance, Edit forms open: In the page). A narrow window uses a popover and a phone a sheet.
import { t } from './text.js';
import { iconButton } from './icons.js';
import { h } from './util.js';

const WIDE = window.matchMedia('(min-width: 60rem)');
const MIN_MAIN_REM = 90; // The screen needs this much room (in rem) for a form to sit beside it
let col = null;
let current = null; // { dlg, back }

// The column for the shell to place inside .main. Built once and reused when the shell redraws.
export function detailElement() {
  if (!col) col = h('aside', { id: 'detail', class: 'detail-col', 'aria-label': t('common.details') });
  return col;
}

const zoom = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

// True when a form can open in the page: the owner's choice is Page, the window is wide and the screen is wide enough to share.
export function detailFits() {
  if (document.documentElement.dataset.formAt === 'popover' || !WIDE.matches || !col?.isConnected) return false;
  const main = col.closest('.main');
  if (!main) return false;
  return main.getBoundingClientRect().width / zoom() / rem() >= MIN_MAIN_REM;
}

// Opens a non-modal form in the column and returns a dialog handle (close() and the close event, like openPopover).
export function openDetail({ title, body }) {
  current?.dlg.close();
  const back = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  const dlg = h('dialog', { class: 'xo-detail', 'data-form': '' });
  const close = () => dlg.close();
  const x = iconButton('tabler/x', t('common.close'), { onclick: close });
  dlg.append(h('div', { class: 'xo-detail-head' }, h('h2', {}, title), x), body);
  dlg.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    e.preventDefault();
    e.stopPropagation();
    close();
  });
  // Escape closes the form even when the focus is outside it (on the row that opened it, or on the page), unless another dialog has the focus.
  const onKey = (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const host = document.activeElement?.closest?.('dialog');
    if (host && host !== dlg) return;
    e.preventDefault();
    close();
  };
  document.addEventListener('keydown', onKey);
  dlg.addEventListener('close', () => {
    document.removeEventListener('keydown', onKey);
    dlg.remove();
    if (current?.dlg === dlg) { current = null; document.documentElement.removeAttribute('data-detail'); }
    if (back?.isConnected) back.focus();
  });
  col.append(dlg);
  dlg.setAttribute('open', '');
  document.documentElement.dataset.detail = '';
  current = { dlg, back };
  body.querySelector?.('input:not([type="hidden"]), select, textarea')?.focus();
  return dlg;
}
