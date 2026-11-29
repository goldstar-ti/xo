// Rich tooltips: the name in bold, a line of help (data-tip) and the key (aria-keyshortcuts).
// installTips() takes over every [title], [data-tip-title] and [data-tip] element: the title moves to
// data-tip-title so the browser's own tooltip never shows. The Appearance option Tooltips (prefs.tips)
// set to Plain leaves the browser's tooltips as they were.
import { h } from './util.js';

const SEL = '[title], [data-tip-title], [data-tip]';
const GAP = 6;
const EDGE = 8;
let tip = null;
let target = null;
let timer = 0;
let watch = 0;

const plain = () => window.XOLook?.prefs?.tips === 'plain';

// Moves a title to data-tip-title, or in Plain mode gives it back.
function prepare(el) {
  if (plain()) {
    if (el.dataset.tipMoved) {
      el.title = el.dataset.tipTitle || '';
      delete el.dataset.tipTitle;
      delete el.dataset.tipMoved;
    }
    return;
  }
  if (el.hasAttribute('title')) {
    const v = el.getAttribute('title');
    if (v) el.dataset.tipTitle = v;
    el.dataset.tipMoved = '1';
    el.removeAttribute('title');
  }
}

function ensure() {
  if (tip) return tip;
  tip = h('div', { class: 'xo-tip', role: 'tooltip', id: 'xo-tip' });
  document.body.append(tip);
  return tip;
}

function hide() {
  clearTimeout(timer);
  clearInterval(watch);
  if (tip) tip.classList.remove('on');
  if (target) target.removeAttribute('aria-describedby');
  target = null;
}

function show(el) {
  if (plain() || !el.isConnected) return;
  const title = el.dataset.tipTitle || el.getAttribute('aria-label') || '';
  const help = el.dataset.tip || '';
  const keys = (el.getAttribute('aria-keyshortcuts') || '').split(/\s+/).filter(Boolean);
  if (!title && !help) return;
  const box = ensure();
  box.replaceChildren(
    ...(title ? [h('strong', {}, title)] : []),
    ...(help ? [h('p', {}, help)] : []),
    ...(keys.length ? [h('span', { class: 'xo-tip-keys' }, keys.map((k) => h('kbd', {}, k)))] : []),
  );
  if (help) el.setAttribute('aria-describedby', 'xo-tip');
  target = el;
  box.style.left = '0px';
  box.style.top = '0px';
  const a = el.getBoundingClientRect();
  const w = box.offsetWidth;
  const hgt = box.offsetHeight;
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  let top = a.bottom + GAP;
  if (top + hgt > vh - EDGE && a.top - GAP - hgt >= EDGE) top = a.top - GAP - hgt;
  const left = Math.min(Math.max(a.left + (a.width - w) / 2, EDGE), Math.max(vw - w - EDGE, EDGE));
  box.style.left = `${left}px`;
  box.style.top = `${Math.max(top, EDGE)}px`;
  box.classList.add('on');
  clearInterval(watch);
  watch = setInterval(() => { if (!target || !target.isConnected) hide(); }, 400);
}

function arm(el, delay) {
  prepare(el);
  if (plain()) return;
  if (el === target) return;
  hide();
  timer = setTimeout(() => show(el), delay);
}

export function installTips() {
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest?.(SEL);
    if (el) arm(el, 450);
  });
  document.addEventListener('pointerout', (e) => {
    if (!target && !timer) return;
    const el = e.target.closest?.(SEL);
    if (el && !el.contains(e.relatedTarget)) hide();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest?.(SEL);
    if (el && el.matches(':focus-visible')) arm(el, 150);
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); }, true);
  document.addEventListener('scroll', hide, true);
}
