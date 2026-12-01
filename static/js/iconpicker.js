// The icon picker: a popover beside the control that opened it, as in NOBBIE.
// Set (Phosphor or Tabler), weight (six for Phosphor, Regular or Fill for Tabler), search, category and a grid.
// openIconPicker(anchor, { value, def, title, onpick }) calls onpick(value) for each pick,
// and onpick(null) for "Use the default". The popover stays open so the owner can compare.
import { DEFAULT_ICONS, PHOSPHOR_WEIGHTS, icon, iconValue, loadCatalogue, loadSet, paintIcon, parseIcon } from './icons.js';
import { keepSize } from './popover.js';
import { t, text } from './text.js';
import { ownName, screenName, setScreenName } from './names.js';
import { button, field, input, segmented, select } from './ui.js';
import { h } from './util.js';

const MAX_SHOWN = 300;
let current = null; // the open popover

const label = (name) => name.replace(/-/g, ' ');

export function closeIconPicker() { current?.hidePopover(); }

export function openIconPicker(anchor, { value, def, title, onpick, onclose, top }) {
  closeIconPicker();
  let p = parseIcon(value || def);
  let q = '';
  let cat = '';
  const preview = icon(value || def, 'ip-preview');
  const name = h('span', { class: 'ip-name' }, label(p.name));
  const grid = h('div', { class: 'ip-grid', role: 'listbox', 'aria-label': t('icons.grid_aria') });
  const status = h('p', { class: 'hint ip-status', 'aria-live': 'polite' });
  const catSel = h('span', { class: 'ip-cat' });
  const pop = h('div', { class: 'icon-pop', popover: 'auto', role: 'dialog', 'aria-label': t('icons.picker_label', { name: title }) });

  const pick = (v, isDefault = false) => {
    p = parseIcon(v);
    paintIcon(preview, v);
    name.textContent = label(p.name);
    grid.querySelectorAll('[aria-selected="true"]').forEach((b) => b.setAttribute('aria-selected', 'false'));
    grid.querySelector(`[data-name="${p.name}"]`)?.setAttribute('aria-selected', 'true');
    onpick(isDefault ? null : v);
  };

  async function drawCats() {
    const c = (await loadCatalogue())[p.tabler ? 'tabler' : 'phosphor'];
    if (cat && !c.cats.some(([k]) => k === cat)) cat = '';
    const sel = select([['', t('icons.all')], ...c.cats.map(([k, list]) => [k, `${k} (${list.length})`])], { id: 'ip-cat', value: cat, 'aria-label': t('icons.category') });
    sel.addEventListener('change', () => { cat = sel.value; drawGrid(); });
    catSel.replaceChildren(sel);
  }

  async function drawGrid() {
    status.textContent = t('icons.loading');
    const [c, map] = await Promise.all([loadCatalogue(), loadSet(p.set)]);
    const set = c[p.tabler ? 'tabler' : 'phosphor'];
    if (!Object.keys(map).length) { grid.replaceChildren(); status.textContent = t('icons.offline'); return; }
    let names = cat ? (set.cats.find(([k]) => k === cat)?.[1] || []) : Object.keys(map);
    names = names.filter((n) => map[n]);
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length) names = names.filter((n) => words.every((w) => n.includes(w) || (set.tags[n] || []).some((tag) => tag.includes(w))));
    const shown = names.slice(0, MAX_SHOWN);
    grid.replaceChildren(...shown.map((n, i) => {
      const v = iconValue(p.tabler, n, p.weight, p.stroke);
      const on = n === p.name;
      return h('button', { type: 'button', class: 'ip-cell', role: 'option', 'data-name': n, 'aria-selected': String(on), 'aria-label': label(n), title: label(n), tabindex: on || (i === 0 && !shown.includes(p.name)) ? '0' : '-1', onclick: () => pick(v) }, icon(v));
    }));
    grid.dataset.set = p.set; // which set the grid shows, once drawn
    status.textContent = !names.length ? t('icons.none')
      : names.length > MAX_SHOWN ? t('icons.showing', { n: MAX_SHOWN.toLocaleString('en-AU'), total: names.length.toLocaleString('en-AU') })
        : t('icons.count', { n: names.length.toLocaleString('en-AU') });
  }

  // Arrow keys move through the grid; Enter or Space picks (the button's own click).
  grid.addEventListener('keydown', (e) => {
    const cells = [...grid.children];
    const i = cells.indexOf(document.activeElement);
    if (i < 0) return;
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, Home: -i, End: cells.length - 1 - i }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = cells[Math.max(0, Math.min(cells.length - 1, i + step))];
    cells.forEach((c) => c.setAttribute('tabindex', c === next ? '0' : '-1'));
    next.focus();
  });

  const setSeg = segmented(t('icons.set'), [['phosphor', t('icons.phosphor')], ['tabler', t('icons.tabler')]], {
    value: p.tabler ? 'tabler' : 'phosphor',
    onchange: (v) => {
      const tabler = v === 'tabler';
      p = parseIcon(iconValue(tabler, p.name, tabler ? p.fill : p.weight));
      cat = ''; drawWeights(); syncStroke(); drawCats(); drawGrid();
    },
  });
  // The weight row: Phosphor has six weights, Tabler two. A change rewrites the value's suffix and applies it.
  const weightRow = h('span', { class: 'ip-weights', 'data-fk': 'ip-weight' });
  function drawWeights() {
    const opts = p.tabler ? ['regular', 'fill'] : PHOSPHOR_WEIGHTS;
    const seg = segmented(t('icons.weight_label'), opts.map((w) => [w, t(`icons.weights.${w}`)]), {
      value: p.weight || 'regular',
      onchange: (v) => {
        p = parseIcon(iconValue(p.tabler, p.name, v === 'regular' ? '' : v, p.stroke));
        const nv = iconValue(p.tabler, p.name, p.weight, p.stroke);
        paintIcon(preview, nv);
        onpick(nv);
        syncStroke();
        drawGrid();
      },
    });
    weightRow.replaceChildren(seg);
  }
  drawWeights();
  // The line weight row: Tabler outline only. Theme means no suffix, so the Appearance dial rules.
  const strokeSeg = segmented(t('icons.stroke'), [['', t('icons.stroke_theme')], ['1', '1'], ['1.5', '1.5'], ['2', '2'], ['2.5', '2.5']], {
    value: p.stroke ? String(p.stroke) : '',
    onchange: (v) => {
      p = { ...p, stroke: v ? Number(v) : null };
      const nv = iconValue(p.tabler, p.name, p.weight, p.stroke);
      paintIcon(preview, nv);
      onpick(nv);
      drawGrid();
    },
  });
  const strokeRow = h('div', { class: 'ip-controls' }, strokeSeg);
  function syncStroke() { strokeRow.hidden = !(p.tabler && !p.fill); }
  syncStroke();
  const search = input({ type: 'text', enterkeyhint: 'search', id: 'ip-search', placeholder: t('icons.search'), 'aria-label': t('icons.search'), autocomplete: 'off' });
  let timer = 0;
  search.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { q = search.value; drawGrid(); }, 150); });

  pop.append(
    top || null,
    h('div', { class: 'ip-head' }, preview, h('div', { class: 'ip-title' }, h('strong', {}, title), name),
      button(t('icons.default'), { class: 'small', onclick: () => pick(def, true) })),
    h('div', { class: 'ip-controls' }, setSeg, weightRow),
    strokeRow,
    h('div', { class: 'ip-controls' }, search, catSel),
    grid, status);
  // Escape closes the picker first, wherever the focus is (on the opening button, say, before the grid has drawn),
  // so the form or popover that holds the button does not take it.
  const onEsc = (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    // The toggle event arrives a task late, so release the listener now: a second Escape must reach the form or popover beneath.
    document.removeEventListener('keydown', onEsc, true);
    e.preventDefault();
    e.stopPropagation();
    pop.hidePopover();
  };
  document.addEventListener('keydown', onEsc, true);
  pop.addEventListener('toggle', (e) => {
    if (e.newState !== 'closed') return;
    document.removeEventListener('keydown', onEsc, true);
    pop.remove();
    if (current === pop) current = null;
    onclose?.();
    if (anchor.isConnected) anchor.focus({ preventScroll: true });
  });
  keepSize(pop, 'xo-pop-size:icon-picker');
  document.body.append(pop);
  current = pop;
  pop.showPopover();
  place(pop, anchor);
  drawCats();
  // Focus the grid once drawn, unless the owner has already moved into the popover (the Name field, say).
  drawGrid().then(() => { if (!pop.contains(document.activeElement)) (grid.querySelector('[tabindex="0"]') || search).focus({ preventScroll: true }); });
  return pop;
}

// Beside the anchor: right if it fits, else left. Failing that below it when it fits, else above it
// when there is more room there. A below or above placement caps the height to the room, so the grid scrolls.
function place(pop, anchor) {
  const a = anchor.getBoundingClientRect();
  const w = pop.offsetWidth;
  const hgt = pop.offsetHeight;
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  let left;
  let top = a.top;
  const roomBelow = vh - a.bottom - 6 - 8;
  const roomAbove = a.top - 6 - 8;
  pop.style.maxHeight = '';
  if (a.right + 8 + w <= vw - 8) left = a.right + 8;
  else if (a.left - w - 8 >= 8) left = a.left - w - 8;
  else {
    left = a.left;
    if (roomBelow >= hgt) top = a.bottom + 6;
    else if (roomAbove > roomBelow) {
      const room = Math.max(200, roomAbove);
      pop.style.maxHeight = `${room}px`;
      top = a.top - 6 - Math.min(hgt, room);
    } else {
      pop.style.maxHeight = `${Math.max(200, roomBelow)}px`;
      top = a.bottom + 6;
    }
  }
  const h2 = pop.offsetHeight || hgt;
  left = Math.max(8, Math.min(left, vw - w - 8));
  top = Math.max(8, Math.min(top, vh - h2 - 8));
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

// Opens the picker for one screen's icon (a key of DEFAULT_ICONS). Each pick shows at once
// (a quiet look change); the screen redraws when the picker closes. after(value) runs per pick.
// Also takes a widget key (`w:<id>`) or a kind key (`k:<kind>`): pass { title, def } for those,
// which have no screen name to change.
export function pickScreenIcon(anchor, k, after, o = {}) {
  const L = window.XOLook;
  const own = /^[wk]:/.test(k);
  const title = own ? o.title : screenName(k);
  const defIcon = own ? o.def : DEFAULT_ICONS[k];
  let top = null;
  if (!own) {
    const def = k === 'more' ? t('app.more') : text('app.nav')[k];
    const name = input({ type: 'text', id: 'ip-name', value: ownName(k), placeholder: def, autocomplete: 'off' });
    // Save as the owner types, and on change.
    let nameTimer = 0;
    name.addEventListener('input', () => { clearTimeout(nameTimer); nameTimer = setTimeout(() => setScreenName(k, name.value), 300); });
    name.addEventListener('change', () => { clearTimeout(nameTimer); setScreenName(k, name.value); });
    top = field(t('app.rename.label'), name, t('app.rename.hint'));
  }
  let changed = false;
  openIconPicker(anchor, {
    value: L.prefs.icons[k], def: defIcon, title, top,
    onpick: (v) => {
      changed = true;
      L.change((s) => { const next = { ...s.prefs.icons }; if (v) next[k] = v; else delete next[k]; s.prefs.icons = next; }, { quiet: true });
      after?.(L.prefs.icons[k] || defIcon);
    },
    onclose: () => { if (changed) window.dispatchEvent(new CustomEvent('xo:look', { detail: { quiet: false } })); },
  });
}
