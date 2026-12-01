// formatBuilder({ rows, onChange }): an editor for a list of strftime(3) patterns, one per line. Each row has a text
// box, a live sample (refreshed every second while the builder is on the page), Up, Down and Remove. Below the rows
// is Add row and, beside them, a palette of element chips; a chip inserts its conversion at the caret of the box that
// had focus last. formatHelp() opens the table of every conversion and flag. Wording is under `canvas.fmt`.
import { iconButton } from './icons.js';
import { openPopover } from './popover.js';
import { strftime } from './strftime.js';
import { t, text } from './text.js';
import { button, input } from './ui.js';
import { h, put } from './util.js';

export const MAX_ROWS = 20;
export const MAX_LENGTH = 120;

// [group, [[pattern, label key]]]: the palette, in the order it is shown.
const GROUPS = [
  ['day', [['%A', 'weekday'], ['%a', 'short_weekday'], ['%-d', 'day'], ['%d', 'day2'], ['%e', 'day_space'], ['%j', 'day_of_year'], ['%u', 'wd_mon'], ['%w', 'wd_sun']]],
  ['month', [['%B', 'month'], ['%b', 'short_month'], ['%-m', 'month_num'], ['%m', 'month2']]],
  ['year', [['%Y', 'year'], ['%y', 'short_year'], ['%C', 'century'], ['%G', 'iso_year'], ['%Q', 'quarter']]],
  ['week', [['%V', 'iso_week'], ['%U', 'week_sun'], ['%W', 'week_mon'], ['%K', 'weeks_left'], ['%J', 'days_left']]],
  ['time', [['%-I', 'hour12'], ['%I', 'hour12_2'], ['%H', 'hour24'], ['%-H', 'hour24_nopad'], ['%M', 'minute'], ['%S', 'second'], ['%p', 'ampm_upper'], ['%P', 'ampm_lower'], ['%s', 'epoch']]],
  ['zone', [['%Z', 'zone_name'], ['%z', 'offset']]],
  ['ready', [['%F', 'iso_date'], ['%D', 'us_date'], ['%T', 'time24'], ['%R', 'hhmm'], ['%r', 'time12'], ['%c', 'date_time'], ['%x', 'date'], ['%X', 'time']]],
  ['text', [[' ', 'space'], [', ', 'comma'], [' : ', 'colon'], [' / ', 'slash'], [' - ', 'hyphen'], ['%%', 'percent'], ['%n', 'newline']]],
];

const fmt = (key, vars) => t(`canvas.fmt.${key}`, vars);

/** Opens the table of every conversion and flag in a popover beside `anchor`. */
export function formatHelp(anchor) {
  const codes = text('canvas.fmt.code_list') || [];
  const flags = text('canvas.fmt.flag_list') || [];
  const table = (head, list) => h('div', { class: 'cw-fmt-help-part' },
    h('h3', {}, head),
    h('dl', { class: 'cw-fmt-help-list' }, ...list.flatMap((r) => [h('dt', {}, h('code', {}, r.c)), h('dd', {}, r.d)])));
  const body = h('div', { class: 'cw-fmt-help' },
    h('p', { class: 'note' }, fmt('help_intro')), h('p', { class: 'note' }, fmt('help_extras')),
    table(fmt('help_flags'), flags), table(fmt('help_codes'), codes));
  openPopover({ title: fmt('help_title'), body, anchor: anchor?.isConnected ? anchor : null, form: false, wide: true });
}

/**
 * @param {{ rows: string[], max?: number, onChange: (rows: string[]) => void }} options rows is copied; onChange gets the whole
 *   list after each edit (a typed pattern counts when the box loses focus or Enter is pressed).
 * @returns {HTMLElement} The builder. Its one-second sample timer stops once it has been on the page and leaves it.
 */
export function formatBuilder({ rows, onChange, max = MAX_ROWS }) {
  const list = rows.map(String);
  let focused = 0;
  const caret = new Map(); // row index -> [start, end]
  const box = h('div', { class: 'cw-fmt' });
  const rowsHost = h('ul', { class: 'cw-fmt-rows' });
  const palette = h('div', { class: 'cw-fmt-palette', role: 'group', 'aria-label': fmt('palette') });
  const samples = [];
  const chipSamples = [];

  const sampleText = (pattern) => (pattern ? strftime(pattern, new Date()) : fmt('sample_empty'));
  const refresh = () => {
    samples.forEach(({ node, i }) => { node.textContent = fmt('sample', { text: sampleText(list[i]) }); });
    chipSamples.forEach(({ node, pattern }) => { node.textContent = strftime(pattern, new Date()); });
  };
  const emit = () => onChange(list.map((p) => p.slice(0, MAX_LENGTH)));

  function drawRows(focusIndex) {
    samples.length = 0;
    const items = list.map((pattern, i) => {
      const box = input({
        type: 'text', value: pattern, maxlength: String(MAX_LENGTH), 'aria-label': `${fmt('pattern')} ${i + 1}`,
        placeholder: fmt('pattern_hint'), class: 'cw-fmt-pat', autocomplete: 'off', spellcheck: 'false',
      });
      const remember = () => caret.set(i, [box.selectionStart ?? box.value.length, box.selectionEnd ?? box.value.length]);
      box.addEventListener('focus', () => { focused = i; });
      for (const ev of ['keyup', 'mouseup', 'select', 'blur', 'input']) box.addEventListener(ev, remember);
      box.addEventListener('input', () => { list[i] = box.value; refresh(); });
      box.addEventListener('change', () => { list[i] = box.value; emit(); });
      box.addEventListener('keydown', (e) => { if (e.key === 'Enter') { list[i] = box.value; emit(); } });
      const sample = h('p', { class: 'cw-fmt-sample note', 'aria-live': 'off' });
      samples.push({ node: sample, i });
      const move = (d) => { const j = i + d; [list[i], list[j]] = [list[j], list[i]]; focused = j; drawRows(j); emit(); };
      const up = iconButton('tabler/chevron-up', fmt('up'), { onclick: () => move(-1) });
      const down = iconButton('tabler/chevron-down', fmt('down'), { onclick: () => move(1) });
      up.disabled = i === 0;
      down.disabled = i === list.length - 1;
      const del = iconButton('tabler/trash', fmt('remove'), { onclick: () => { list.splice(i, 1); focused = Math.max(0, Math.min(focused, list.length - 1)); drawRows(); emit(); } });
      return h('li', { class: 'cw-fmt-row' }, h('div', { class: 'cw-fmt-line' }, box, up, down, del), sample);
    });
    rowsHost.replaceChildren();
    put(rowsHost, items);
    refresh();
    if (focusIndex != null) {
      const el = rowsHost.querySelectorAll('.cw-fmt-pat')[focusIndex];
      if (el) { el.focus(); const end = el.value.length; el.setSelectionRange(end, end); caret.set(focusIndex, [end, end]); }
    }
    addBtn.disabled = list.length >= max;
  }

  function insert(pattern) {
    if (!list.length) { list.push(''); drawRows(0); }
    const i = Math.min(focused, list.length - 1);
    const el = rowsHost.querySelectorAll('.cw-fmt-pat')[i];
    const [a, b] = caret.get(i) || [list[i].length, list[i].length];
    const value = list[i];
    const start = Math.min(a, value.length);
    const next = value.slice(0, start) + pattern + value.slice(Math.min(b, value.length));
    list[i] = next.slice(0, MAX_LENGTH);
    el.value = list[i];
    const pos = Math.min(start + pattern.length, list[i].length);
    el.focus();
    el.setSelectionRange(pos, pos);
    caret.set(i, [pos, pos]);
    refresh();
    emit();
  }

  const addBtn = button(fmt('add'), { onclick: () => { list.push(''); focused = list.length - 1; drawRows(list.length - 1); emit(); } });
  const helpBtn = button(fmt('help'), { variant: 'row', class: 'link', onclick: (e) => formatHelp(e.currentTarget) });

  for (const [group, chips] of GROUPS) {
    const row = chips.map(([pattern, key]) => {
      const sample = h('span', { class: 'cw-fmt-chip-sample' });
      if (group !== 'text') chipSamples.push({ node: sample, pattern });
      const chip = button([h('span', { class: 'cw-fmt-chip-label' }, fmt(`chips.${key}`)), group !== 'text' && sample],
        { variant: 'row', class: 'cw-fmt-chip', 'data-pat': pattern, onclick: () => insert(pattern) });
      chip.addEventListener('mousedown', (e) => e.preventDefault()); // keep the caret in the box
      return chip;
    });
    put(palette, h('div', { class: 'cw-fmt-group' }, h('h3', {}, fmt(`groups.${group}`)), h('div', { class: 'cw-fmt-chips' }, ...row)));
  }

  put(box, h('div', { class: 'cw-fmt-main' }, rowsHost, h('div', { class: 'row' }, addBtn, helpBtn)), palette);
  drawRows();

  // The sample timer: stops when the builder has been on the page and has left it (the popover closed).
  let seen = false;
  const timer = setInterval(() => {
    if (box.isConnected) { seen = true; refresh(); } else if (seen) clearInterval(timer);
  }, 1000);
  setTimeout(() => { if (!seen && !box.isConnected) clearInterval(timer); }, 10000);
  return box;
}
