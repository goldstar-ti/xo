// Colour picker: Pickr (classic theme, vendored in static/vendor/pickr) on a hex box and a chip.
// Dragging writes the box live (input); Apply writes it and fires change; closing without Apply restores the old value.
import { t } from './text.js';
import * as store from './store.js';
import { FAMILIES } from './family-themes.js';

let Pickr = null;
let cssAdded = false;

async function load() {
  if (!cssAdded) {
    cssAdded = true;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/vendor/pickr/themes/classic.min.css';
    document.head.appendChild(link);
  }
  if (!Pickr) Pickr = (await import('/vendor/pickr/pickr.min.mjs')).default;
  return Pickr;
}

// The current look's tokens as #rrggbb, for the swatch row (computed colours are OKLCH, so a canvas converts them).
function themeColours() {
  const tokens = ['paper', 'surface', 'ink', 'muted', 'line', 'leaf', 'leaf-ink', 'leaf-soft', 'ochre', 'ochre-soft', 'danger'];
  const probe = document.createElement('i');
  probe.style.cssText = 'position:absolute;visibility:hidden';
  document.body.appendChild(probe);
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const out = [];
  tokens.forEach((k) => {
    probe.style.color = `var(--${k})`;
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = '#000';
    ctx.fillStyle = getComputedStyle(probe).color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    const hex = `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
    if (!out.includes(hex)) out.push(hex);
  });
  probe.remove();
  return out;
}

const SAVED_MAX = 24;
const RECENT_KEY = 'xo-recent-colours';
const RECENT_MAX = 8;
const SWATCH_MAX = 32;
const norm = (v) => String(v || '').trim().toLowerCase();

// Colours the owner saved to the account: item `swatches`, payload { colours: [hex] }.
export function savedColours() {
  const list = store.get('swatches')?.data?.colours;
  return Array.isArray(list) ? list.map(norm).filter(Boolean).slice(0, SAVED_MAX) : [];
}

// Add a colour to the saved list (no duplicates, newest first, capped). Returns false when it was already there.
export async function saveColour(hex) {
  const c = norm(hex);
  const now = savedColours();
  if (!c || now.includes(c)) return false;
  await store.save('swatches', 'swatches', { colours: [c, ...now].slice(0, SAVED_MAX) });
  window.dispatchEvent(new CustomEvent('xo:look', { detail: { quiet: false } })); // Redraws Appearance, which lists them.
  return true;
}

export async function removeSavedColour(hex) {
  const c = norm(hex);
  await store.save('swatches', 'swatches', { colours: savedColours().filter((x) => x !== c) });
}

// Last colours applied on this device, newest first.
function recentColours() {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(list) ? list.map(norm).filter(Boolean).slice(0, RECENT_MAX) : [];
  } catch { return []; }
}

function pushRecent(hex) {
  const c = norm(hex);
  if (!c) return;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([c, ...recentColours().filter((x) => x !== c)].slice(0, RECENT_MAX)));
  } catch { /* storage is blocked: the strip just stays empty */ }
}

// The palette of the family the active theme belongs to.
function familyColours() {
  const id = window.XOLook?.active?.().look?.theme;
  const fam = FAMILIES.find((f) => f.themes.some((th) => th.id === id));
  return fam ? fam.themes.map((th) => norm(th.swatch)) : [];
}

// Saved, then recent, then the theme family, then the current tokens; no duplicates, at most 32.
function swatchList() {
  const out = [];
  [savedColours(), recentColours(), familyColours(), themeColours()].forEach((g) => g.forEach((c) => { if (c && !out.includes(c)) out.push(c); }));
  return out.slice(0, SWATCH_MAX);
}

// Keep the popup inside the viewport: below the trigger when it fits, else above, else pinned to the top edge.
function fitPopup(app, trigger) {
  const gap = 8;
  const tr = trigger.getBoundingClientRect();
  const a = app.getBoundingClientRect();
  const below = tr.bottom + gap;
  let top = below;
  if (below + a.height > window.innerHeight - gap) {
    top = tr.top - gap - a.height >= gap ? tr.top - gap - a.height : Math.max(gap, window.innerHeight - gap - a.height);
  }
  const left = Math.min(Math.max(gap, tr.left), Math.max(gap, window.innerWidth - gap - a.width));
  app.style.top = `${Math.round(top)}px`;
  app.style.left = `${Math.round(left)}px`;
  app.style.transform = 'none';
}

// #rrggbb, plus the alpha pair only when under 1.
function toHex(color, alpha) {
  const [r, g, b, a] = color.toRGBA();
  const pair = (n) => Math.round(n).toString(16).padStart(2, '0');
  const base = `#${pair(r)}${pair(g)}${pair(b)}`;
  return alpha && a < 1 ? base + pair(a * 255) : base;
}

// Attach Pickr to a hex input. opts.trigger is the chip that opens it (default: the input). A second call is a no-op.
// The input gets `input` events while dragging, and `xo:picked` (then `change`) on Apply.
export function attachColourPicker(input, { trigger = input, alpha = true } = {}) {
  if (input.dataset.picker === '1') return;
  input.dataset.picker = '1';
  let pickr = null;
  const fire = (type) => input.dispatchEvent(new Event(type, { bubbles: true }));
  const valid = () => CSS.supports('color', input.value) && input.value;
  const open = async () => {
    if (pickr) { pickr.show(); return; }
    const P = await load();
    pickr = P.create({
      el: trigger,
      useAsButton: true,
      container: trigger.closest('dialog:modal') || 'body',
      theme: 'classic',
      default: valid() ? input.value : '#000000',
      swatches: swatchList(),
      lockOpacity: !alpha,
      comparison: false,
      position: 'bottom-start',
      components: { preview: true, opacity: alpha, hue: true, interaction: { hex: true, rgba: true, input: true, save: true } },
      i18n: { 'btn:save': t('common.apply') },
    });
    let before = '';
    let saved = false;
    pickr.on('show', () => {
      before = input.value;
      saved = false;
      while (pickr.removeSwatch(0));
      swatchList().forEach((c) => pickr.addSwatch(c));
      if (valid()) pickr.setColor(input.value, true);
      requestAnimationFrame(() => fitPopup(pickr.getRoot().app, trigger));
    });
    pickr.on('change', (color) => { input.value = toHex(color, alpha); fire('input'); });
    pickr.on('save', (color) => {
      if (color) input.value = toHex(color, alpha);
      saved = true;
      pushRecent(input.value);
      fire('input');
      input.dispatchEvent(new Event('xo:picked'));
      pickr.hide();
    });
    pickr.on('hide', () => {
      if (!saved && input.value !== before) { input.value = before; fire('input'); }
    });
    pickr.on('init', () => pickr.show());
  };
  trigger.addEventListener('click', (e) => { e.preventDefault(); open(); });
}
