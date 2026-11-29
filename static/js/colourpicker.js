// Colour picker: Pickr (classic theme, vendored in static/vendor/pickr) on a hex box and a chip.
// Dragging writes the box live (input); Apply writes it and fires change; closing without Apply restores the old value.
import { t } from './text.js';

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
      swatches: themeColours(),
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
      if (valid()) pickr.setColor(input.value, true);
      requestAnimationFrame(() => fitPopup(pickr.getRoot().app, trigger));
    });
    pickr.on('change', (color) => { input.value = toHex(color, alpha); fire('input'); });
    pickr.on('save', (color) => {
      if (color) input.value = toHex(color, alpha);
      saved = true;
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
