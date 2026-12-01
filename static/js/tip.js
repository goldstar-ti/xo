// Rich tooltips: the name in bold, a line of help (data-tip) and the key (aria-keyshortcuts).
// installTips() takes over every [title], [data-tip-title] and [data-tip] element: the title moves to
// data-tip-title so the browser's own tooltip never shows. The Appearance option Tooltips (prefs.tips)
// set to Plain leaves the browser's tooltips as they were.
import { h } from './util.js';
import { keyCaps } from './ui.js';

const SEL = '[title], [data-tip-title], [data-tip]';
const GAP = 6;
const EDGE = 8;
let tip = null;
let target = null;
let timer = 0;
let watch = 0;
let px = null;
let py = null;
let viaPointer = false;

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
    ...(keys.length ? [h('span', { class: 'xo-tip-keys' }, keys.map((k) => keyCaps(k)))] : []),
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
  let top;
  let cx = a.left + a.width / 2;
  if (viaPointer && px !== null) {
    // Armed by the pointer: the box sits above it, so the pointer never covers the text. Below only when there is no room above.
    const gap = Number(window.XOLook?.prefs?.tipGap ?? 16);
    cx = px;
    top = py - gap - hgt;
    if (top < EDGE) top = py + gap + 24;
  } else {
    // Armed by focus: above the element, below when there is no room.
    top = a.top - GAP - hgt;
    if (top < EDGE) top = a.bottom + GAP;
  }
  const left = Math.min(Math.max(cx - w / 2, EDGE), Math.max(vw - w - EDGE, EDGE));
  box.style.left = `${left}px`;
  box.style.top = `${Math.max(top, EDGE)}px`;
  box.classList.add('on');
  clearInterval(watch);
  watch = setInterval(() => { if (!target || !target.isConnected) hide(); }, 400);
}

function arm(el, delay, pointer = false) {
  prepare(el);
  if (plain()) return;
  if (el === target) return;
  hide();
  viaPointer = pointer;
  timer = setTimeout(() => show(el), delay);
}

export function installTips() {
  const track = (e) => { if (e.pointerType !== 'touch') { px = e.clientX; py = e.clientY; } };
  document.addEventListener('pointermove', track, { passive: true });
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    track(e);
    const el = e.target.closest?.(SEL);
    if (el) arm(el, Number(window.XOLook?.prefs?.tipDelay ?? 450), true);
  }, { passive: true });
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
