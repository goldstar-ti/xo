// Appearance engine. A plain (non-module) script loaded in <head> so the saved look is
// applied before the first paint. Everything about appearance stays in this browser's
// localStorage: it is per device and never sent to the server.
(function () {
  'use strict';

  // Colour is described by a few numbers, and the stylesheet derives every colour from them
  // at fixed lightness, so any combination stays readable.
  //   nh/nc  paper hue and tint amount     ah/ac  accent hue and vividness
  //   wh     attention hue (Now, overdue)  al/ad  accent lightness in light/dark mode
  //   pl     paper lightness in light mode
  const THEMES = {
    foliage: { name: 'Foliage', nh: 150, nc: 0.006, ah: 165, ac: 0.075, wh: 75, al: 0.42, ad: 0.8, pl: 0.965 },
    wasabi: { name: 'Wasabi', nh: 125, nc: 0.014, ah: 132, ac: 0.15, wh: 55, al: 0.44, ad: 0.84, pl: 0.965 },
    jacaranda: { name: 'Jacaranda', nh: 300, nc: 0.012, ah: 298, ac: 0.14, wh: 70, al: 0.42, ad: 0.8, pl: 0.965 },
    swan: { name: 'Swan River', nh: 225, nc: 0.012, ah: 215, ac: 0.1, wh: 65, al: 0.42, ad: 0.8, pl: 0.965 },
    space: { name: 'Deep Space', nh: 268, nc: 0.022, ah: 272, ac: 0.15, wh: 85, al: 0.38, ad: 0.8, pl: 0.955 },
    alert: { name: 'Red Alert', nh: 20, nc: 0.008, ah: 27, ac: 0.19, wh: 285, al: 0.45, ad: 0.76, pl: 0.965 },
    chocolate: { name: 'White Chocolate', nh: 85, nc: 0.022, ah: 55, ac: 0.06, wh: 30, al: 0.36, ad: 0.82, pl: 0.96 },
    cardboard: { name: 'Cardboard', nh: 75, nc: 0.04, ah: 50, ac: 0.09, wh: 20, al: 0.36, ad: 0.8, pl: 0.9 },
    ink: { name: 'Ink', nh: 0, nc: 0, ah: 0, ac: 0, wh: 75, al: 0.16, ad: 0.94, pl: 0.98 },
    sundowner: { name: 'Sundowner', nh: 55, nc: 0.018, ah: 40, ac: 0.16, wh: 330, al: 0.47, ad: 0.8, pl: 0.965 },
  };
  const COLOUR_KEYS = ['nh', 'nc', 'ah', 'ac', 'wh', 'al', 'ad', 'pl'];
  const COLOUR_RANGE = { nh: [0, 360], nc: [0, 0.05], ah: [0, 360], ac: [0, 0.22], wh: [0, 360], al: [0.14, 0.5], ad: [0.72, 0.96], pl: [0.88, 0.985] };

  const FONTS = {
    intertight: { name: 'Inter Tight', stack: '"Inter Tight", system-ui, sans-serif' },
    gsflex: { name: 'Google Sans Flex', stack: '"Google Sans Flex", system-ui, sans-serif' },
    atkinson: { name: 'Atkinson Hyperlegible', stack: '"Atkinson Hyperlegible Next", system-ui, sans-serif' },
    lexend: { name: 'Lexend', stack: '"Lexend", system-ui, sans-serif' },
    grotesk: { name: 'Space Grotesk', stack: '"Space Grotesk", system-ui, sans-serif' },
    fraunces: { name: 'Fraunces', stack: '"Fraunces", Georgia, serif' },
    mono: { name: 'JetBrains Mono', stack: '"JetBrains Mono", ui-monospace, monospace' },
    system: { name: 'System sans', stack: 'system-ui, sans-serif' },
    serif: { name: 'System serif', stack: 'Charter, "Bitstream Charter", "Sitka Text", Cambria, Georgia, serif' },
  };

  // Wordmark: None, or a shape drawn in Appearance (`mark.draw`); shadows are a separate choice.
  const MARK_SHAPES = ['none', 'drawn'];
  const MARK_KINDS = ['rect', 'ellipse', 'polygon', 'polyline'];
  const BOX = [[0, 0], [100, 100]];
  const MARK_DRAW = { kind: 'rect', pts: BOX, square: false, fill: '', fillOp: 100, stroke: '', strokeW: 0, strokeOp: 100, blur: 0, radius: 0 };
  // Starting points for the wordmark editor: each is the kind, points, squareness and corner radius of a drawn shape.
  const MARK_TEMPLATES = {
    rounded: { kind: 'rect', pts: BOX, square: false, radius: 12 },
    pill: { kind: 'rect', pts: BOX, square: false, radius: 50 },
    circle: { kind: 'ellipse', pts: BOX, square: true, radius: 0 },
    square: { kind: 'rect', pts: BOX, square: true, radius: 0 },
    hexagon: { kind: 'polygon', pts: [[25, 0], [75, 0], [100, 50], [75, 100], [25, 100], [0, 50]], square: false, radius: 0 },
    shield: { kind: 'polygon', pts: [[0, 0], [100, 0], [100, 60], [50, 100], [0, 60]], square: false, radius: 0 },
    star: { kind: 'polygon', pts: [[50, 0], [61, 35], [98, 35], [68, 57], [79, 91], [50, 70], [21, 91], [32, 57], [2, 35], [39, 35]], square: true, radius: 0 },
    bubble: { kind: 'polygon', pts: [[0, 0], [100, 0], [100, 80], [40, 80], [22, 100], [24, 80], [0, 80]], square: false, radius: 0 },
  };
  const MARK_SHADOWS = ['none', 'soft', 'hard', 'glow'];
  const TOAST_SHADOWS = ['none', 'shadow', 'glow'];
  const CHOICES = {
    mode: ['auto', 'light', 'dark'],
    corners: ['square', 'soft', 'round', 'pill'],
    density: ['compact', 'regular', 'roomy'],
    rule: ['fine', 'medium', 'heavy'],
    texture: ['none', 'grid', 'dots', 'ruled', 'diagonal'],
    hero: ['plain', 'banner', 'boxed'],
    dayline: ['line', 'cards', 'rows'],
    loud: ['quiet', 'regular', 'loud'],
    line: ['plain', 'quote', 'hidden'],
    kit: ['xo', 'daisy', 'wa', 'ribbon'],
    phoneTop: ['auto', 'show', 'hide'], // The top bar below 40rem: Automatic hides it in the Ribbon kit only
    formAt: ['page', 'popover'], // Where an edit form opens on a wide window: in the page beside the screen, or in a popover
    layout2: ['on', 'off'], // The Ribbon layout (icons, counts, lead cards) in the xo, daisy and wa kits; the Ribbon kit always has it
    figure: ['plain', 'tint', 'accent', 'inset'],
    motion: ['system', 'reduce', 'full'], // Follow device, Reduce, Full
    fluid: ['on', 'off'], // Grow text with the window on wide screens
    todayColour: ['module', 'ink'], // Today and the Canvas in their module colour, or in the theme ink
    // Canvas widget styles (static/canvas.css), per device like the rest of the look.
    wChrome: ['card', 'outline', 'flat', 'stripe'], // Widget frame
    wHead: ['full', 'slim', 'none'], // Widget title bar
    wTitleFont: ['head', 'body', 'num'], // Font of the widget title
    wInner: ['hide', 'show'], // Hide a screen's own heading inside a widget when it repeats the widget title
    monthMode: ['seasonal', 'theme', 'custom'], // Month colours come from the seasons, a theme or twelve chosen colours
    cvNav: ['helm', 'tabs'], // Canvas switcher: one name with a chooser (static/js/helm.js), or a row of tabs
  };
  // Generated background patterns (GeoPattern): 'auto' lets the generator pick from the seed. Drawn by static/js/pattern.js.
  const PATTERN_KINDS = ['none', 'auto', 'octogons', 'overlappingCircles', 'plusSigns', 'xes', 'sineWaves', 'hexagons', 'overlappingRings', 'plaid',
    'triangles', 'squares', 'concentricCircles', 'diamonds', 'tessellation', 'nestedSquares', 'mosaicSquares', 'chevrons'];
  const CORNERS = { square: ['0px', '0px'], soft: ['6px', '8px'], round: ['10px', '999px'], pill: ['20px', '999px'] };
  const DIALOG_RADIUS = { square: '0px', soft: '10px', round: '14px', pill: '20px' };
  const DENSITY = { compact: 0.7, regular: 1, roomy: 1.4 };
  const RULE = { fine: '1px', medium: '2px', heavy: '3px' };
  const LOUD = { quiet: 0.82, regular: 1, loud: 1.32 };

  // ---- sx: style specs for small graphics (day line glyphs, icon tiles). XOR draws them; the look keeps only what the owner changed.
  const SX_SHAPES = ['circle', 'ring', 'square', 'rounded', 'diamond', 'triangle', 'hexagon', 'pill', 'star', 'shield', 'none'];
  // part -> attribute -> rule. c: a choice list. n: [min, max, step]. hex: a colour ('' follows the theme). nullable: null follows a look setting.
  const SX_ATTRS = {
    shape: { kind: { c: SX_SHAPES }, size: { n: [0.4, 4, 0.025] }, corner: { n: [0, 12, 1] } },
    content: { show: { c: ['none', 'kind', 'own'] }, colour: { hex: true }, opacity: { n: [0, 100, 5] }, weight: { n: [1, 3, 0.25], nullable: true }, scale: { n: [50, 150, 5] } },
    fill: { colour: { hex: true }, opacity: { n: [0, 100, 5] } },
    stroke: { colour: { hex: true }, opacity: { n: [0, 100, 5] }, weight: { n: [0, 6, 0.5] }, dash: { c: ['solid', 'dashed', 'dotted'] } },
    bg: { colour: { hex: true }, opacity: { n: [0, 100, 5] }, blur: { n: [0, 12, 1] }, size: { n: [100, 250, 10] } },
    fx: { kind: { c: ['none', 'glow', 'drop', 'inner', 'halo', 'pulse'] }, colour: { hex: true }, opacity: { n: [0, 100, 5] }, blur: { n: [0, 24, 1] }, x: { n: [-12, 12, 1] }, y: { n: [-12, 12, 1] } },
  };
  const SX_BASE = {
    shape: { kind: 'circle', size: 0.6, corner: 4 }, content: { show: 'none', colour: '', opacity: 100, weight: null, scale: 100 },
    fill: { colour: '', opacity: 100 }, stroke: { colour: '', opacity: 100, weight: 2, dash: 'solid' },
    bg: { colour: '', opacity: 0, blur: 0, size: 160 }, fx: { kind: 'none', colour: '', opacity: 60, blur: 6, x: 0, y: 2 },
  };
  const SX_FAMILIES = {
    line: { parts: ['shape', 'content', 'fill', 'stroke', 'bg', 'fx'], def: {} },
    tile: { parts: ['shape', 'content', 'fill', 'stroke', 'bg', 'fx'], def: { shape: { kind: 'rounded', size: 2.125, corner: 7 }, content: { show: 'own' }, stroke: { weight: 0 } } },
  };
  // Kinds of day line entry, in the order Appearance shows them. A new kind is one entry here (and its name under appearance.sx.kinds).
  // icon: [KIND_ICONS key, fallback]. mod: the module whose colour it takes. line, tile: what differs from the family (false: none). skip: parts it has not got.
  const SX_KINDS = {
    routine: { icon: ['routine', 'tabler/repeat'], mod: 'routine', line: {}, tile: {} },
    duty: { icon: ['obligation', 'tabler/clipboard-check'], mod: 'obligations', line: { shape: { kind: 'diamond', size: 0.7 } }, tile: {} },
    appt: { icon: ['appointment', 'tabler/calendar-event'], mod: 'diary', line: { shape: { kind: 'rounded', size: 0.75, corner: 4 } }, tile: {} },
    task: { icon: ['task', 'tabler/checkbox'], mod: 'tasks', line: { shape: { kind: 'rounded', size: 0.65, corner: 4 } }, tile: {} },
    checkin: { icon: ['checkin_morning', 'tabler/sunrise'], mod: 'checkin', line: { shape: { kind: 'ring', size: 0.75 }, stroke: { weight: 1.5 } }, tile: {} },
    cue: { icon: ['routine_cue', 'tabler/bell'], mod: 'routine', line: { shape: { kind: 'circle', size: 0.6 } }, tile: {} },
    limit: { icon: ['routine_limit', 'tabler/gauge'], mod: 'routine', line: { shape: { kind: 'hexagon', size: 0.75 } }, tile: {} },
    cutoff: { icon: ['routine_cutoff', 'tabler/clock-stop'], mod: 'routine', line: { shape: { kind: 'shield', size: 0.75 } }, tile: {} },
    now: { icon: ['block_next', 'tabler/player-play'], mod: 'today', line: { shape: { kind: 'none', size: 0.75 } }, tile: false, skip: ['content'] },
  };
  const SX_IDS = [];
  Object.keys(SX_FAMILIES).forEach((f) => { SX_IDS.push(f); Object.keys(SX_KINDS).forEach((k) => { if (SX_KINDS[k][f]) SX_IDS.push(f + ':' + k); }); });
  const sxParts = (id) => { const [f, k] = id.split(':'); const skip = (k && SX_KINDS[k].skip) || []; return SX_FAMILIES[f].parts.filter((p) => !skip.includes(p)); };
  const sxMerge = (...specs) => { const out = {}; Object.keys(SX_ATTRS).forEach((p) => { out[p] = Object.assign({}, ...specs.map((s) => (s && s[p]) || {})); }); return out; };
  const sxDefault = (id) => { const [f, k] = id.split(':'); return sxMerge(SX_BASE, SX_FAMILIES[f].def, k ? SX_KINDS[k][f] : null); };
  // What a target is without its own entry: its default, then (for a kind) the owner's entry for the family.
  const sxInherited = (sx, id) => { const [f, k] = id.split(':'); return k ? sxMerge(sxDefault(id), sx[f]) : sxDefault(id); };
  const sxResolve = (sx, id) => sxMerge(sxInherited(sx, id), sx[id]);
  function sxValue(rule, v) {
    if (rule.c) return rule.c.includes(v) ? v : undefined;
    if (rule.hex) return v === '' ? '' : typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v) ? v.toLowerCase() : undefined;
    if (v === null) return rule.nullable ? null : undefined;
    if (typeof v !== 'number' && !(typeof v === 'string' && v.trim() !== '')) return undefined;
    const n = Number(v);
    if (!Number.isFinite(n)) return undefined;
    const [lo, hi, step] = rule.n;
    return Number((Math.round(Math.min(hi, Math.max(lo, n)) / step) * step).toFixed(4));
  }
  // Rebuilt entry by entry. A value is kept only when it changes something: a kind against what it inherits, a family against every default in the family.
  function cleanSx(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const out = {};
    const same = (a, b) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-6);
    SX_IDS.forEach((id) => { // a family comes before its kinds, so a kind is compared with the cleaned family entry
      const r = raw[id];
      if (!r || typeof r !== 'object') return;
      const [f, k] = id.split(':');
      const entry = {};
      sxParts(id).forEach((p) => {
        const rp = r[p];
        if (!rp || typeof rp !== 'object') return;
        const part = {};
        Object.keys(SX_ATTRS[p]).forEach((a) => {
          if (!(a in rp)) return;
          const v = sxValue(SX_ATTRS[p][a], rp[a]);
          if (v === undefined) return;
          const idle = k ? same(v, sxInherited(out, id)[p][a]) : SX_IDS.filter((x) => x === f || x.startsWith(f + ':')).every((x) => same(v, sxDefault(x)[p][a]));
          if (!idle) part[a] = v;
        });
        if (Object.keys(part).length) entry[p] = part;
      });
      if (Object.keys(entry).length) out[id] = entry;
    });
    return out;
  }

  // Text styles: one role for each kind of text, with its default size (rem), weight, line height (a multiplier) and
  // letter spacing (em). The look keeps only what the owner changed, in fs[role] = { size?, weight?, lh?, ls? }.
  // Labels live in content/text/appearance.yaml (text_styles). static/app.css reads --fs-, --fw-, --lh- and --ls- plus the role name.
  const TYPE_ROLES = {
    display: { size: 2.25, weight: 700, lh: 1.15, ls: -0.01 }, page: { size: 1.65, weight: 700, lh: 1.15, ls: -0.01 },
    quote: { size: 1.5, weight: 400, lh: 1.25, ls: 0 }, figure: { size: 1.5, weight: 700, lh: 1.1, ls: -0.01 },
    dialog: { size: 1.375, weight: 600, lh: 1.3, ls: 0 },
    section: { size: 1.125, weight: 600, lh: 1.3, ls: 0 }, subhead: { size: 1.0625, weight: 600, lh: 1.35, ls: 0 }, lead: { size: 1.125, weight: 400, lh: 1.5, ls: 0 },
    brand: { size: 0.9375, weight: 700, lh: 1.5, ls: -0.01 }, sub: { size: 1, weight: 700, lh: 1.5, ls: 0 },
    body: { size: 1, weight: 400, lh: 1.5, ls: 0 }, large: { size: 1.0625, weight: 600, lh: 1.5, ls: 0 },
    label: { size: 0.9375, weight: 600, lh: 1.3, ls: 0 }, control: { size: 1, weight: 600, lh: 1.2, ls: 0 },
    small: { size: 0.75, weight: 400, lh: 1.4, ls: 0 }, small_btn: { size: 0.875, weight: 600, lh: 1.2, ls: 0 },
    nav: { size: 0.8125, weight: 500, lh: 1.4, ls: 0 }, tag: { size: 0.75, weight: 700, lh: 1.2, ls: 0 },
    tiny: { size: 0.6875, weight: 600, lh: 1.4, ls: 0 },
    code: { size: 1, weight: 400, lh: 1.5, ls: 0 }, // set in --font-mono
  };
  // The groups Appearance shows them in.
  const TYPE_GROUPS = [['headlines', ['display', 'page', 'quote', 'figure', 'dialog']], ['headings', ['section', 'subhead', 'lead', 'brand', 'sub']],
    ['body', ['body', 'large', 'label', 'control']], ['small', ['small', 'small_btn', 'nav', 'tag', 'tiny']], ['code', ['code']]];
  // The part ranges and steps: size in rem (Appearance shows whole px), weight, line height, letter spacing (em); then the three global dials.
  const TYPE_RANGE = { size: [0.4, 19.2], weight: [100, 900, 100], lh: [1, 8, 0.05], ls: [-0.2, 0.6, 0.01], wShift: [-200, 200, 50], lhMul: [0.8, 5.6, 0.05], lsShift: [-0.12, 0.2, 0.01] };
  // Colour tokens by group, in the order Appearance shows them: [groupKey, [token, ...]]. The first two groups are the
  // base colours; the rest are component colours (static/app.css) that start as a base colour. Names live in appearance.yaml.
  const COLOUR_GROUPS = [
    ['page', ['paper', 'surface', 'ink', 'muted', 'faint', 'line']],
    ['accent', ['leaf', 'leaf-ink', 'leaf-soft', 'ochre', 'ochre-soft', 'danger']],
    ['bars', ['c-top-bg', 'c-top-ink', 'c-side-bg', 'c-side-ink', 'c-side-on', 'c-tabs-bg', 'c-tabs-ink', 'c-tabs-on']],
    ['buttons', ['c-primary-bg', 'c-primary-ink', 'c-ghost-ink', 'c-ghost-border', 'c-danger-ink']],
    ['chips', ['c-chip-bg', 'c-chip-border', 'c-chip-on-bg', 'c-chip-on-ink', 'c-tone-good', 'c-tone-good-on', 'c-tone-mid', 'c-tone-mid-on', 'c-tone-bad', 'c-tone-bad-on', 'c-tone-on-ink', 'c-tag']],
    ['fields', ['c-field-bg', 'c-field-border', 'c-field-focus', 'c-check']],
    ['dialogs', ['c-sheet-bg', 'c-backdrop']],
    ['today', ['c-next-head', 'c-urgent', 'c-now', 'c-time', 'c-done', 'c-missed', 'c-appt']],
    ['lists', ['c-row-link', 'c-row-line', 'c-late']],
    ['priority', ['c-prio-high', 'c-prio-normal', 'c-prio-low']],
    ['notes', ['c-nudge-bg', 'c-guard-bg', 'c-guard-rule', 'c-reveal-bg', 'c-banner-bg']],
    ['links', ['c-link', 'c-focus']],
    // One colour per module, set on the Modules tab (not listed under Colours). Defaults are in app.css.
    ['modules', ['concept-today', 'concept-diary', 'concept-tasks', 'concept-notes', 'concept-obligations', 'concept-routine', 'concept-bills', 'concept-checkin', 'concept-plan', 'concept-tracker', 'concept-canvas', 'concept-appearance', 'concept-settings']],
    ['widgets', ['c-w-bg', 'c-w-title', 'c-w-border']],
  ];
  const COLOUR_TOKENS = COLOUR_GROUPS.flatMap(([, tokens]) => tokens);
  const SIZE_PRESETS = {
    compact: { base: 12, space: 0.65, chrome: 0.9 }, regular: { base: 13, space: 0.8, chrome: 1 },
    comfortable: { base: 14, space: 1, chrome: 1 }, large: { base: 16, space: 1.2, chrome: 1.1 },
  };
  // Auto base size: 13 px with a mouse on a wide screen, 16 px on a phone or tablet.
  const autoBase = () => (matchMedia('(min-width: 40rem) and (pointer: fine)').matches ? 13 : 16);
  const presetOf = (look) => Object.keys(SIZE_PRESETS).find((k) => {
    const p = SIZE_PRESETS[k];
    return (look.base === p.base || (look.base === null && p.base === 13)) && look.space === p.space && look.chrome === p.chrome;
  }) || 'custom';
  const CATALOGUE_FONT = /^g:[a-z0-9-]{1,60}\|[A-Za-z0-9 ]{1,60}$/;
  const isFont = (v) => typeof v === 'string' && (!!FONTS[v] || CATALOGUE_FONT.test(v));
  // A font value is a built-in key, or g:<slug>|<Family> for a font from the on-demand catalogue.
  function stackOf(id, mono) {
    if (FONTS[id]) return FONTS[id].stack;
    if (typeof id === 'string' && CATALOGUE_FONT.test(id)) return "'" + id.split('|')[1] + "', " + (mono ? 'ui-monospace, monospace' : 'system-ui, sans-serif');
    return FONTS[mono ? 'mono' : 'atkinson'].stack;
  }
  function ensureFont(id) {
    if (typeof id !== 'string' || !CATALOGUE_FONT.test(id)) return;
    const slug = id.slice(2).split('|')[0];
    if (document.head.querySelector('link[data-xo-font="' + slug + '"]')) return;
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.dataset.xoFont = slug; link.href = '/vendor/fonts/css/' + slug + '.css';
    document.head.appendChild(link);
  }

  const colourOf = (id) => { const t = THEMES[id] || THEMES.foliage; const c = {}; COLOUR_KEYS.forEach((k) => { c[k] = t[k]; }); return c; };

  const DEFAULT_LOOK = {
    mode: 'auto', theme: 'ink', c: colourOf('ink'), strength: 1,
    body: 'gsflex', head: 'intertight', sub: 'same', num: 'same', base: null, wShift: 0, lhMul: 1, lsShift: 0,
    space: 0.8, chrome: 1, zoom: 100, btnPad: 1, btnH: 2.5, btnGap: 1, mono: 'mono',
    fs: {}, colours: { light: {}, dark: {} }, rCard: null, rPill: null, rDialog: null,
    glassAlpha: 0, glassBlur: 14, pop: { bg: '', ink: '', op: 100, blur: 0 }, dlg: { op: 100, blur: 0 }, toast: { w: 100, fs: 100, op: 100, pad: 100, shadow: 'shadow', lift: 12, shadowColour: '', kinds: {}, icons: {} }, figure: 'plain', fig: { radius: null, pad: 100, bg: '', ink: '', border: 0, align: 'start', label: 'below', size: 100 }, ident: { widgets: {}, tabs: {} },
    mark: { shape: 'none', size: 100, pad: 100, bg: '', ink: '', shadow: 'none', shadowColour: '', inner: false, draw: MARK_DRAW },
    corners: 'round', density: 'regular', rule: 'fine', texture: 'none',
    hero: 'plain', dayline: 'line', loud: 'regular', line: 'plain', kit: 'xo', formAt: 'page', layout2: 'on', phoneTop: 'auto', axes: {}, motion: 'system', fluid: 'off', todayColour: 'module',
    wChrome: 'card', wHead: 'full', wTitleFont: 'head', wInner: 'hide', cvNav: 'helm', wScale: 100, wGap: 8, icoStroke: 1.75,
    // Colourful mode: parts of the screen take their module's colour. mix is how much colour, op how solid.
    colourful: false,
    // Month colours (--month-1 to --month-12): a colour for each month, used on the Diary, Today and the month widget. theme is a built-in theme id ('' follows the active theme); custom holds up to 12 #rrggbb ('' leaves a month on its season).
    months: { on: true, mode: 'seasonal', theme: '', custom: [] },
    // Identity colours: each screen's colour on its heading rule, Today blocks and widget title bars.
    identOn: { head: true, blocks: true, widgets: true },
    // Chips: their own look apart from buttons. style is soft, dot, underline or pill; colour gives each kind of chip its own hue.
    chips: { style: 'soft', colour: false },
    cf: { head: { on: true, mix: 100, op: 100 }, border: { on: false, mix: 60, op: 100 }, stroke: { on: false, mix: 100, op: 100 }, text: { on: false, mix: 100, op: 100 }, bg: { on: false, mix: 10, op: 100 } },
    sx: {},
    // swatch is a palette slug ('' follows the accent); light and dark are its step 500 and step 300, copied in so it paints before the list loads.
    pattern: { kind: 'none', swatch: '', light: '', dark: '', pct: 12, seed: '' },
  };
  const SECTIONS = ['today', 'inbox', 'diary', 'tasks', 'obligations', 'routine', 'bills', 'checkin', 'plan', 'settings', 'appearance', 'canvas', 'tracker', 'notes'];
  const LOOK_TABS = ['theme', 'text', 'layout', 'effects', 'modules', 'screens', 'share']; // the Appearance screen's groups
  const BLOCKS = ['line', 'kpis', 'next', 'launch', 'three', 'day', 'coming', 'plan'];
  const LAUNCH = ['capture', 'task', 'appointment', 'checkin', 'plan', 'court', 'routine', 'bill', 'duty', 'report']; // The quick actions Today can show
  const LAUNCH_DEFAULT = ['capture', 'task', 'appointment', 'checkin', 'plan'];
  const DEFAULT_PREFS = { clock24: false, tabs: ['today', 'diary', 'tasks', 'obligations'], blocks: BLOCKS.slice(), launch: LAUNCH_DEFAULT.slice(), hidden: [], title: 'XO', callMe: 'Peej', pop: true, view: 'standard', lookTab: 'theme', navIcons: true, kindIcons: true, conceptNav: true, tips: 'rich', tipGap: 16, tipDelay: 450, menuByUse: true, icons: {}, nav: { order: [], hidden: [] }, sideW: 240, railW: 88, pvW: null, side: 'open', start: 'auto', toastAt: 'bottom-center', dateLines: { today: '', diary: '', due: '', mark: '' } };
  const TOAST_AT = ['top-left', 'top-center', 'top-right', 'middle-left', 'middle-center', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right']; // Where toasts sit (device only)
  const TOAST_KINDS = ['info', 'done', 'warn', 'bad']; // Toast kinds that take their own colours
  const TOAST_ICONS = ['saved', 'reminder', 'checkin', 'tasks', 'canvas', 'voice', 'sync', 'general', 'bad']; // Toast icon slots
  const CHIP_STYLES = ['soft', 'dot', 'underline', 'pill'];
  const START_CHOICES = ['auto', 'canvas', 'today']; // Which screen opens when the address has none
  const ICON_KEYS = SECTIONS.concat(['more']); // screens whose icon the owner can change
  const ICON_KEY_RE = /^(w|k):[a-z0-9_-]{1,40}$/; // widget and kind icon overrides
  const ICON_RE = /^(tabler\/)?[a-z0-9-]{1,60}(:(fill|thin|light|bold|duotone))?(@(1|1\.25|1\.5|1\.75|2|2\.25|2\.5))?$/;

  const clamp = (n, lo, hi, fallback) => { n = Number(n); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback; };
  const text = (v, max, fallback) => (typeof v === 'string' ? v.slice(0, max) : fallback);

  // The drawn wordmark shape, cleaned: points are whole numbers 0-100 (at most 64); anything unusable falls back to the full rectangle.
  function cleanMarkDraw(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '');
    let kind = MARK_KINDS.includes(r.kind) ? r.kind : 'rect';
    let pts = (Array.isArray(r.pts) ? r.pts.slice(0, 64) : []).map((q) => (Array.isArray(q) ? [Math.round(clamp(q[0], 0, 100, NaN)), Math.round(clamp(q[1], 0, 100, NaN))] : null))
      .filter((q) => q && Number.isFinite(q[0]) && Number.isFinite(q[1]));
    if (kind === 'rect' || kind === 'ellipse') pts = pts.slice(0, 2);
    if (pts.length < 2) { kind = 'rect'; pts = BOX.map((q) => [...q]); }
    return {
      kind, pts, square: r.square === true, fill: hex(r.fill), fillOp: Math.round(clamp(r.fillOp, 0, 100, 100)), stroke: hex(r.stroke),
      strokeW: Math.round(clamp(r.strokeW, 0, 128, 0)), strokeOp: Math.round(clamp(r.strokeOp, 0, 100, 100)), blur: Math.round(clamp(r.blur, 0, 120, 0)),
      radius: Math.round(clamp(r.radius, 0, 50, 0)),
    };
  }

  // A polygon or polyline as a path with rounded corners: step back from each vertex along both edges, then curve through the vertex.
  function roundedPath(pts, r, closed) {
    const n = pts.length;
    const f = (v) => Number(v.toFixed(3));
    const near = (a, b, t) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; return [a[0] + (dx / d) * t, a[1] + (dy / d) * t]; };
    const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const corner = (i) => {
      const v = pts[i], pr = pts[(i + n - 1) % n], nx = pts[(i + 1) % n];
      const t = Math.min(r, dist(v, pr) / 2, dist(v, nx) / 2);
      return [near(v, pr, t), v, near(v, nx, t)];
    };
    const pt = (q) => `${f(q[0])} ${f(q[1])}`;
    let d = '';
    for (let i = 0; i < n; i += 1) {
      if (!closed && (i === 0 || i === n - 1)) { d += `${i === 0 ? 'M' : 'L'}${pt(pts[i])}`; continue; }
      const [a, v, b] = corner(i);
      d += `${i === 0 ? 'M' : 'L'}${pt(a)}Q${pt(v)} ${pt(b)}`;
    }
    return closed ? `${d}Z` : d;
  }

  // The SVG for a drawn wordmark shape: the shapes only (`markShapes`, for the editor stage) or a whole image (`markSvg`, the wordmark's background).
  // `c` carries real colours: { fill, stroke, inner } where `inner` is the inner shadow colour or ''.
  function markShapes(d, c) {
    const op = (v) => Number((v / 100).toFixed(2));
    const stroke = d.strokeW > 0 ? `stroke:${c.stroke};stroke-width:${d.strokeW}px;stroke-opacity:${op(d.strokeOp)};stroke-linejoin:round;` : 'stroke:none;';
    const attrs = `style="fill:${c.fill};fill-opacity:${op(d.fillOp)};${stroke}" vector-effect="non-scaling-stroke"${c.inner ? ' filter="url(#mki)"' : ''}`;
    const [a, b] = d.pts;
    let shape;
    if (d.kind === 'rect') shape = `<rect x="${Math.min(a[0], b[0])}" y="${Math.min(a[1], b[1])}" width="${Math.abs(b[0] - a[0])}" height="${Math.abs(b[1] - a[1])}" rx="${d.radius}" ry="${d.radius}" ${attrs}/>`;
    else if (d.kind === 'ellipse') shape = `<ellipse cx="${(a[0] + b[0]) / 2}" cy="${(a[1] + b[1]) / 2}" rx="${Math.abs(b[0] - a[0]) / 2}" ry="${Math.abs(b[1] - a[1]) / 2}" ${attrs}/>`;
    else if (d.radius > 0) shape = `<path d="${roundedPath(d.pts, d.radius, d.kind === 'polygon')}" ${attrs}/>`;
    else shape = `<${d.kind} points="${d.pts.map((q) => q.join(',')).join(' ')}" ${attrs}/>`;
    const defs = c.inner ? `<defs><filter id="mki" x="-20%" y="-20%" width="140%" height="140%"><feOffset in="SourceAlpha" dy="2" result="o"/><feGaussianBlur in="o" stdDeviation="2" result="b"/>`
      + `<feComposite in="SourceAlpha" in2="b" operator="out" result="inv"/><feFlood flood-color="${c.inner}" flood-opacity="0.35" result="fc"/><feComposite in="fc" in2="inv" operator="in" result="sh"/>`
      + `<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="sh"/></feMerge></filter></defs>` : '';
    return defs + shape;
  }
  const markSvg = (d, c) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none">${markShapes(d, c)}</svg>`;

  // Identity colours: a map of widget or tab key to { swatch, light, dark, op, title }, rebuilt entry by entry.
  // `light` and `dark` are the palette's step 500 and step 300, copied in when it is chosen, so no palette list is
  // needed before the first paint. An entry with a bad slug or hex is dropped.
  function cleanIdent(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    const hex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v);
    Object.keys(raw).slice(0, 200).forEach((k) => {
      const v = raw[k];
      if (!/^[a-z0-9:_-]{1,60}$/i.test(k) || !v || typeof v !== 'object') return;
      if (typeof v.swatch !== 'string' || !/^[a-z0-9-]{1,60}$/.test(v.swatch) || !hex(v.light) || !hex(v.dark)) return;
      out[k] = { swatch: v.swatch, light: v.light.toLowerCase(), dark: v.dark.toLowerCase(), op: Math.round(clamp(v.op, 20, 100, 100) / 5) * 5, title: v.title === true };
    });
    return out;
  }

  // The background pattern: a kind, a palette swatch (slug plus its two hex steps, or '' for the accent), a strength and a seed.
  function cleanPattern(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const hex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v);
    const named = typeof raw.swatch === 'string' && /^[a-z0-9-]{1,60}$/.test(raw.swatch) && hex(raw.light) && hex(raw.dark);
    return {
      kind: PATTERN_KINDS.includes(raw.kind) ? raw.kind : 'none',
      swatch: named ? raw.swatch : '',
      light: named ? raw.light.toLowerCase() : '',
      dark: named ? raw.dark.toLowerCase() : '',
      pct: Math.round(clamp(raw.pct, 0, 40, 12)),
      seed: typeof raw.seed === 'string' && /^[a-z0-9]{4,32}$/.test(raw.seed) ? raw.seed : '',
    };
  }

  // Never trust what comes out of storage or a pasted look code: rebuild it field by field.
  function cleanLook(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const d = DEFAULT_LOOK;
    const out = {};
    Object.keys(CHOICES).forEach((k) => { out[k] = CHOICES[k].includes(raw[k]) ? raw[k] : d[k]; });
    out.theme = text(raw.theme, 60, d.theme);
    out.c = {};
    const rc = raw.c && typeof raw.c === 'object' ? raw.c : {};
    COLOUR_KEYS.forEach((k) => { out.c[k] = clamp(rc[k], COLOUR_RANGE[k][0], COLOUR_RANGE[k][1], d.c[k]); });
    out.strength = clamp(raw.strength, 0.3, 1.7, 1);
    out.body = isFont(raw.body) ? raw.body : d.body;
    out.head = raw.head === 'same' || isFont(raw.head) ? raw.head : d.head;
    out.sub = raw.sub === 'same' || isFont(raw.sub) ? raw.sub : d.sub;
    out.num = raw.num === 'same' || isFont(raw.num) ? raw.num : d.num;
    out.mono = isFont(raw.mono) ? raw.mono : d.mono;
    // Variation axes the owner set on a catalogue font, kept per font: { <slug>: { <tag>: number } }.
    out.axes = {};
    const ra = raw.axes && typeof raw.axes === 'object' ? raw.axes : {};
    Object.keys(ra).slice(0, 80).forEach((slug) => {
      const v = ra[slug];
      if (!/^[a-z0-9-]{1,60}$/.test(slug) || !v || typeof v !== 'object') return;
      const tags = {};
      Object.keys(v).slice(0, 12).forEach((tag) => { if (/^[A-Za-z]{4}$/.test(tag) && Number.isFinite(Number(v[tag]))) tags[tag] = clamp(v[tag], -1000, 10000, 0); });
      if (Object.keys(tags).length) out.axes[slug] = tags;
    });
    // base is the body size in px (null is auto). A stored percent size from before base existed converts once.
    if (raw.base === null || raw.base === undefined) {
      const pct = Number(raw.size);
      out.base = Number.isFinite(pct) && pct !== 100 ? Math.round(clamp(Math.round(13 * clamp(pct, 85, 135, 100) / 100), 10, 24, 13)) : null;
    } else out.base = Math.round(clamp(raw.base, 10, 96, 13));
    // Weight, line height and letter spacing are a shift, a multiplier and a shift on every text style. An older look had
    // one weight (400), one line height (1.5) and one letter spacing: they convert once, and the code size and spacing become fs.code.
    const snap = (n, [lo, hi, step], fallback) => { n = Number(n); return Number.isFinite(n) ? Number((Math.round(Math.min(hi, Math.max(lo, n)) / step) * step).toFixed(4)) : fallback; };
    const R = TYPE_RANGE;
    out.wShift = snap(raw.wShift !== undefined ? raw.wShift : Number(raw.weight) - 400, R.wShift, 0);
    out.lhMul = snap(raw.lhMul !== undefined ? raw.lhMul : Number(raw.lh) / 1.5, R.lhMul, 1);
    out.lsShift = snap(raw.lsShift !== undefined ? raw.lsShift : raw.ls, R.lsShift, 0);
    // Spacing replaces the three density steps: an older look or XO1 code keeps its spacing.
    out.space = clamp(raw.space !== undefined ? raw.space : DENSITY[raw.density], 0.5, 6.4, 0.8);
    out.chrome = clamp(raw.chrome, 0.5, 6, 1);
    out.zoom = clamp(raw.zoom, 25, 700, 100);
    out.btnPad = snap(raw.btnPad, [0.4, 1.5, 0.05], 1);
    out.btnH = snap(raw.btnH, [1.75, 3, 0.125], 2.5);
    out.btnGap = snap(raw.btnGap, [0.25, 2, 0.05], 1);
    out.wScale = Math.round(clamp(raw.wScale, 60, 600, 100));
    out.wGap = Math.round(clamp(raw.wGap, 0, 96, 8));
    out.icoStroke = Math.round(clamp(raw.icoStroke, 1, 10, 1.75) * 4) / 4;
    out.glassAlpha = clamp(raw.glassAlpha, 0, 60, 0);
    out.glassBlur = clamp(raw.glassBlur, 0, 120, 14);
    const rp = raw.pop && typeof raw.pop === 'object' ? raw.pop : {};
    const popHex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v) ? v.toLowerCase() : '');
    out.pop = { bg: popHex(rp.bg), ink: popHex(rp.ink), op: Math.round(clamp(rp.op, 40, 100, 100) / 5) * 5, blur: Math.round(clamp(rp.blur, 0, 120, 0)) };
    const rd = raw.dlg && typeof raw.dlg === 'object' ? raw.dlg : {};
    out.dlg = { op: Math.round(clamp(rd.op, 40, 100, 100) / 5) * 5, blur: Math.round(clamp(rd.blur, 0, 120, 0)) };
    const rt = raw.toast && typeof raw.toast === 'object' ? raw.toast : {};
    const rtk = rt.kinds && typeof rt.kinds === 'object' ? rt.kinds : {};
    const rti = rt.icons && typeof rt.icons === 'object' ? rt.icons : {};
    out.toast = {
      w: Math.round(clamp(rt.w, 60, 800, 100) / 5) * 5, fs: Math.round(clamp(rt.fs, 80, 640, 100) / 5) * 5, op: Math.round(clamp(rt.op, 40, 100, 100) / 5) * 5,
      pad: Math.round(clamp(rt.pad, 50, 1200, 100) / 5) * 5, shadow: TOAST_SHADOWS.includes(rt.shadow) ? rt.shadow : 'shadow', lift: Math.round(clamp(rt.lift, 0, 192, 12)), shadowColour: popHex(rt.shadowColour),
      kinds: Object.fromEntries(TOAST_KINDS.map((k) => [k, { bg: popHex(rtk[k] && rtk[k].bg), ink: popHex(rtk[k] && rtk[k].ink) }]).filter(([, v]) => v.bg || v.ink)),
      icons: Object.fromEntries(TOAST_ICONS.filter((k) => typeof rti[k] === 'string' && ICON_RE.test(rti[k])).map((k) => [k, rti[k]])),
    };
    const rfg = raw.fig && typeof raw.fig === 'object' ? raw.fig : {};
    out.fig = {
      radius: rfg.radius === null || rfg.radius === undefined ? null : clamp(rfg.radius, 0, 128, null), pad: Math.round(clamp(rfg.pad, 0, 800, 100) / 5) * 5,
      bg: popHex(rfg.bg), ink: popHex(rfg.ink), border: clamp(rfg.border, 0, 16, 0), align: ['start', 'center', 'end'].includes(rfg.align) ? rfg.align : 'start',
      label: rfg.label === 'above' ? 'above' : 'below', size: Math.round(clamp(rfg.size, 60, 800, 100) / 5) * 5,
    };
    const rmk = raw.mark && typeof raw.mark === 'object' ? raw.mark : {};
    out.mark = {
      shape: MARK_SHAPES.includes(rmk.shape) ? rmk.shape : 'none', size: Math.round(clamp(rmk.size, 60, 1200, 100) / 5) * 5, pad: Math.round(clamp(rmk.pad, 0, 1000, 100) / 5) * 5,
      bg: popHex(rmk.bg), ink: popHex(rmk.ink), shadow: MARK_SHADOWS.includes(rmk.shadow) ? rmk.shadow : 'none', shadowColour: popHex(rmk.shadowColour),
      inner: rmk.inner === true, draw: cleanMarkDraw(rmk.draw),
    };
    out.rCard = raw.rCard === null || raw.rCard === undefined ? null : clamp(raw.rCard, 0, 128, null);
    out.rPill = raw.rPill === null || raw.rPill === undefined ? null : clamp(raw.rPill, 0, 160, null);
    out.rDialog = raw.rDialog === null || raw.rDialog === undefined ? null : clamp(raw.rDialog, 0, 128, null);
    out.fs = {};
    const rf = raw.fs && typeof raw.fs === 'object' ? { ...raw.fs } : {};
    if (!rf.code && (Number.isFinite(Number(raw.monoSize)) || Number.isFinite(Number(raw.monoLs)))) rf.code = { size: Number(raw.monoSize) / 100, ls: raw.monoLs };
    Object.keys(TYPE_ROLES).forEach((k) => {
      const def = TYPE_ROLES[k];
      const v = typeof rf[k] === 'number' ? { size: rf[k] } : rf[k] && typeof rf[k] === 'object' ? rf[k] : {};
      const part = {};
      const size = Number(v.size);
      if (Number.isFinite(size) && size > 0) { const n = Number(clamp(size, R.size[0], R.size[1], def.size).toFixed(4)); if (Math.abs(n - def.size) > 1e-4) part.size = n; }
      ['weight', 'lh', 'ls'].forEach((p) => { const n = snap(v[p], R[p], def[p]); if (Math.abs(n - def[p]) > 1e-6) part[p] = n; });
      if (Object.keys(part).length) out.fs[k] = part;
    });
    out.colours = { light: {}, dark: {} };
    const rcol = raw.colours && typeof raw.colours === 'object' ? raw.colours : {};
    ['light', 'dark'].forEach((m) => {
      const mm = rcol[m] && typeof rcol[m] === 'object' ? rcol[m] : {};
      COLOUR_TOKENS.forEach((k) => { if (typeof mm[k] === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(mm[k])) out.colours[m][k] = mm[k].toLowerCase(); });
    });
    out.ident = { widgets: cleanIdent(raw.ident && raw.ident.widgets), tabs: cleanIdent(raw.ident && raw.ident.tabs) };
    out.pattern = cleanPattern(raw.pattern);
    out.sx = cleanSx(raw.sx);
    out.colourful = raw.colourful === true;
    const rm = raw.months && typeof raw.months === 'object' ? raw.months : {};
    out.months = {
      on: typeof rm.on === 'boolean' ? rm.on : d.months.on,
      mode: CHOICES.monthMode.includes(rm.mode) ? rm.mode : d.months.mode,
      theme: text(rm.theme, 60, ''),
      custom: Array.isArray(rm.custom) ? rm.custom.slice(0, 12).map((v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '')) : [],
    };
    const rio = raw.identOn && typeof raw.identOn === 'object' ? raw.identOn : {};
    out.identOn = { head: rio.head !== false, blocks: rio.blocks !== false, widgets: rio.widgets !== false };
    const rch = raw.chips && typeof raw.chips === 'object' ? raw.chips : {};
    out.chips = { style: CHIP_STYLES.includes(rch.style) ? rch.style : d.chips.style, colour: rch.colour === true };
    out.cf = {};
    const rcf = raw.cf && typeof raw.cf === 'object' ? raw.cf : {};
    const step5 = (v, lo, hi, def) => Math.round(clamp(v, lo, hi, def) / 5) * 5;
    Object.keys(d.cf).forEach((k) => {
      const r = rcf[k] && typeof rcf[k] === 'object' ? rcf[k] : {};
      out.cf[k] = { on: typeof r.on === 'boolean' ? r.on : d.cf[k].on, mix: step5(r.mix, 0, 100, d.cf[k].mix), op: step5(r.op, 20, 100, d.cf[k].op) };
    });
    return out;
  }
  const DEVICES = ['desktop', 'mobile', 'tablet', 'other'];
  function cleanPrefs(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const tabs = Array.isArray(raw.tabs) ? raw.tabs.filter((t, i, a) => SECTIONS.includes(t) && a.indexOf(t) === i).slice(0, 4) : [];
    DEFAULT_PREFS.tabs.concat(SECTIONS).forEach((t) => { if (tabs.length < 4 && !tabs.includes(t)) tabs.push(t); });
    const blocks = Array.isArray(raw.blocks) ? raw.blocks.filter((b, i, a) => BLOCKS.includes(b) && a.indexOf(b) === i) : [];
    BLOCKS.forEach((b) => { if (!blocks.includes(b)) blocks.push(b); });
    return {
      clock24: raw.clock24 === true,
      tabs,
      blocks,
      launch: Array.isArray(raw.launch) ? raw.launch.filter((b, i, a) => LAUNCH.includes(b) && a.indexOf(b) === i) : LAUNCH_DEFAULT.slice(),
      hidden: Array.isArray(raw.hidden) ? raw.hidden.filter((b) => BLOCKS.includes(b) && b !== 'line') : [],
      title: text(raw.title, 24, 'XO').trim() || 'XO',
      callMe: raw.callMe === undefined ? 'Peej' : text(raw.callMe, 30, '').trim(),
      pop: raw.pop !== false,
      view: raw.view === 'advanced' ? 'advanced' : 'standard',
      lookTab: LOOK_TABS.includes(raw.lookTab) ? raw.lookTab : 'theme',
      navIcons: raw.navIcons !== false,
      kindIcons: raw.kindIcons !== false,
      conceptNav: raw.conceptNav !== false,
      tips: raw.tips === 'plain' ? 'plain' : 'rich',
      tipGap: Math.round(clamp(raw.tipGap, 0, 384, 16)),
      tipDelay: Math.round(clamp(raw.tipDelay, 0, 3000, 450) / 50) * 50,
      menuByUse: raw.menuByUse !== false,
      icons: Object.fromEntries(Object.keys(raw.icons && typeof raw.icons === 'object' ? raw.icons : {}).filter((k) => (ICON_KEYS.includes(k) || ICON_KEY_RE.test(k)) && typeof raw.icons[k] === 'string' && ICON_RE.test(raw.icons[k])).map((k) => [k, raw.icons[k]])),
      nav: {
        order: raw.nav && Array.isArray(raw.nav.order) ? raw.nav.order.filter((k, i, a) => SECTIONS.includes(k) && a.indexOf(k) === i) : [],
        hidden: raw.nav && Array.isArray(raw.nav.hidden) ? raw.nav.hidden.filter((k, i, a) => SECTIONS.includes(k) && k !== 'appearance' && a.indexOf(k) === i) : [],
      },
      sideW: Math.round(clamp(raw.sideW, 180, 420, 240)),
      railW: Math.round(clamp(raw.railW, 64, 200, 88)),
      pvW: raw.pvW == null ? null : Math.round(clamp(raw.pvW, 240, 1200, 320)),
      side: raw.side === 'icons' ? 'icons' : 'open',
      start: START_CHOICES.includes(raw.start) ? raw.start : 'auto',
      dateLines: Object.fromEntries(['today', 'diary', 'due', 'mark'].map((k) => [k, text(raw.dateLines && raw.dateLines[k], 120, '').replace(/[\u0000-\u001f\u007f]/g, '')])),
      toastAt: TOAST_AT.includes(raw.toastAt) ? raw.toastAt : ({ bottom: 'bottom-center', top: 'top-center' })[raw.toastAt] || 'bottom-center',
    };
  }
  const isTime = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  function cleanState(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    let base = cleanLook(raw.base);
    // Design 2 (D-51) moves saved looks onto Ink, the new fonts and the new base size once.
    const from = raw.v || 1;
    if (raw.base && from < 2) base = cleanLook({ ...base, theme: 'ink', c: colourOf('ink'), body: 'gsflex', head: 'intertight', fluid: 'off', base: null });
    // Design 2 (D-53) moves saved looks with the old default spacing onto the tighter 0.8 once.
    const tighten = (l) => (raw.base && from < 3 && l.space === 1 ? { ...l, space: 0.8 } : l);
    base = tighten(base);
    return {
      v: 4,
      base,
      scheduled: (Array.isArray(raw.scheduled) ? raw.scheduled : []).filter((s) => s && isTime(s.from) && isTime(s.to)).slice(0, 8)
        .map((s) => ({ id: text(s.id, 40, String(Math.random()).slice(2)), name: text(s.name, 30, 'Scheduled').trim() || 'Scheduled', from: s.from, to: s.to, look: tighten(cleanLook(s.look)) })),
      // The device cache the theme grid reads; the saved looks themselves are `look` items on the server.
      myThemes: (Array.isArray(raw.myThemes) ? raw.myThemes : []).slice(0, 100).filter((t) => t && typeof t === 'object' && typeof t.id === 'string' && t.id && typeof t.name === 'string' && t.c && typeof t.c === 'object' && t.colours && typeof t.colours === 'object').map((t) => {
        const l = cleanLook({ c: t.c, strength: t.strength, colours: t.colours });
        return { id: text(t.id, 40, ''), name: text(t.name, 40, 'Mine').trim() || 'Mine', device: DEVICES.includes(t.device) ? t.device : 'other', c: l.c, strength: l.strength, colours: l.colours };
      }),
      // Design 2 (F2) fills a blank greeting name with the new default once; after that, blank means no greeting.
      prefs: (() => { const p = cleanPrefs(raw.prefs); if (raw.base && from < 4 && p.callMe === '') p.callMe = 'Peej'; return p; })(),
    };
  }

  let state;
  try {
    const stored = JSON.parse(localStorage.getItem('xo-look') || '{}');
    state = cleanState(stored);
    if (stored && stored.base && (stored.v || 1) < 4) save();
  } catch (e) { state = cleanState({}); }
  let editing = null; // id of a scheduled look being edited outside its hours
  const undoStack = [];
  let lastKey = '';

  const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  function scheduledNow() {
    const d = new Date();
    const now = d.getHours() * 60 + d.getMinutes();
    return state.scheduled.find((s) => {
      const a = minutes(s.from), b = minutes(s.to);
      return a === b ? false : a < b ? now >= a && now < b : now >= a || now < b; // ranges may cross midnight
    }) || null;
  }
  // Which look is on screen: one being edited, else one scheduled for this hour, else the everyday look.
  function active() {
    const item = (editing && state.scheduled.find((s) => s.id === editing)) || scheduledNow();
    return item ? { look: item.look, item } : { look: state.base, item: null };
  }

  // Colours the reader picked replace the derived ones, per mode, in one style element.
  function colourOverrides(colours) {
    let el = document.getElementById('xo-colour-overrides');
    if (!el) { el = document.createElement('style'); el.id = 'xo-colour-overrides'; document.head.appendChild(el); }
    // A button or chip colour the owner set wins over the module colour (app.css reads data-own-buttons).
    const own = ['light', 'dark'].some((m) => ['c-primary-bg', 'c-primary-ink', 'c-chip-on-bg', 'c-chip-on-ink'].some((k) => colours[m][k]));
    if (own) document.documentElement.dataset.ownButtons = 'on'; else delete document.documentElement.dataset.ownButtons;
    el.textContent = ['light', 'dark'].map((m) => {
      const rules = COLOUR_TOKENS.filter((k) => colours[m][k]).map((k) => '--' + k + ':' + colours[m][k] + ';').join('');
      return rules ? ':root[data-scheme="' + m + '"]{' + rules + '}' : '';
    }).join('');
  }

  // Widget frames and canvas tabs the reader coloured: one style element, rebuilt on every apply.
  function identStyle(ident) {
    let el = document.getElementById('xo-ident');
    if (!el) { el = document.createElement('style'); el.id = 'xo-ident'; document.head.appendChild(el); }
    const q = (id) => '"' + CSS.escape(id) + '"';
    const mix = (e) => 'color-mix(in oklch,var(--ident) ' + e.op + '%,transparent)';
    const rules = [];
    Object.keys(ident.widgets).forEach((id) => {
      const e = ident.widgets[id],
        own = '[data-widget=' + q(id) + ']', copy = '[data-widget^=' + q(id + ':') + ']';
      [own, copy].forEach((frame) => {
        ['light', 'dark'].forEach((m) => rules.push(':root[data-scheme="' + m + '"] ' + frame + '{--ident:' + e[m] + ';}'));
        rules.push(frame + ' > .xo-w{border-top:3px solid ' + mix(e) + ';}');
        if (e.title) rules.push(frame + ' .xo-w-title{color:var(--ident);}');
      });
    });
    Object.keys(ident.tabs).forEach((id) => {
      const e = ident.tabs[id], tab = '.xo-tab:has(> [data-tid=' + q(id) + '])';
      ['light', 'dark'].forEach((m) => rules.push(':root[data-scheme="' + m + '"] ' + tab + '{--ident:' + e[m] + ';}'));
      rules.push(':root ' + tab + '{border-bottom-color:' + mix(e) + ';}');
    });
    el.textContent = rules.join('');
  }

  // Every sx target's variables in one style element, rebuilt on every apply. A colour is written only when the owner picked one: the stylesheet holds the theme's.
  function sxStyle(look) {
    let el = document.getElementById('xo-sx');
    if (!el) { el = document.createElement('style'); el.id = 'xo-sx'; document.head.appendChild(el); }
    const base = look.base === null ? autoBase() : look.base;
    const pc = (v) => Number((v / 100).toFixed(2));
    const tone = (hex, op, fallback) => 'color-mix(in oklch,' + (hex || fallback) + ' ' + op + '%,transparent)';
    el.textContent = SX_IDS.filter((id) => id.includes(':')).map((id) => {
      const s = sxResolve(look.sx, id), d = [], fx = s.fx, halo = fx.kind === 'halo';
      const put = (k, v) => d.push('--sx-' + k + ':' + v + ';');
      const unit = (px) => Number((px * 24 / (s.shape.size * base)).toFixed(2)); // CSS px to the 24-unit drawing
      put('size', s.shape.size + 'rem');
      if (s.content.colour) put('ico', s.content.colour);
      put('ico-op', pc(s.content.opacity)); put('ico-scale', pc(s.content.scale));
      if (s.content.weight !== null) put('ico-w', s.content.weight);
      if (s.fill.colour) put('fill', s.fill.colour);
      put('fill-op', pc(s.fill.opacity));
      if (s.stroke.colour) put('stroke', s.stroke.colour);
      put('stroke-op', pc(s.stroke.opacity)); put('stroke-w', s.stroke.weight + 'px');
      put('dash', s.stroke.dash === 'dashed' ? '3 2' : s.stroke.dash === 'dotted' ? '0.1 ' + Math.max(2, s.stroke.weight * 2) : 'none');
      put('cap', s.stroke.dash === 'dotted' ? 'round' : 'butt');
      const bgCol = s.bg.colour || (halo ? fx.colour : '');
      if (bgCol) put('bg', bgCol);
      put('bg-op', pc(halo && s.bg.opacity === 0 ? fx.opacity : s.bg.opacity));
      put('bg-blur', unit(halo ? Math.max(s.bg.blur, fx.blur) : s.bg.blur)); put('bg-size', pc(s.bg.size));
      if (fx.kind === 'glow') put('filter', 'drop-shadow(0 0 ' + fx.blur + 'px ' + tone(fx.colour, fx.opacity, 'var(--sx-fx-def,var(--leaf))') + ')');
      if (fx.kind === 'drop') put('filter', 'drop-shadow(' + fx.x + 'px ' + fx.y + 'px ' + fx.blur + 'px ' + tone(fx.colour, fx.opacity, 'var(--ink)') + ')');
      if (fx.kind === 'inner') { if (fx.colour) put('fx', fx.colour); put('fx-op', pc(fx.opacity)); put('fx-blur', unit(fx.blur)); put('fx-x', unit(fx.x)); put('fx-y', unit(fx.y)); }
      if (fx.kind === 'pulse') put('anim', 'sx-pulse 2.4s ease-in-out infinite');
      return '.sx[data-sx="' + id + '"]{' + d.join('') + '}';
    }).join('');
  }

  // What a drawn pattern depends on, so a cached drawing is only reused when none of it has changed.
  const patternKey = (look) => {
    const scheme = document.documentElement.dataset.scheme || 'light';
    return JSON.stringify([look.pattern, look.c, look.strength, (look.colours[scheme] || {}).leaf || '', scheme]);
  };

  function apply() {
    const { look, item } = active();
    const root = document.documentElement;
    const set = (k, v) => root.style.setProperty(k, String(v));
    const c = look.c;
    set('--nh', c.nh); set('--nc', (c.nc * look.strength).toFixed(4));
    set('--ah', c.ah); set('--ac', (c.ac * look.strength).toFixed(4));
    set('--wh', c.wh); set('--wc', (0.12 * Math.min(1.25, Math.max(0.6, look.strength))).toFixed(4));
    set('--al', c.al); set('--ad', c.ad); set('--pl', c.pl);
    [look.body, look.head, look.sub, look.num, look.mono].forEach(ensureFont);
    const body = stackOf(look.body);
    set('--font-body', body);
    set('--font-head', look.head === 'same' ? body : stackOf(look.head));
    set('--font-sub', look.sub === 'same' ? body : stackOf(look.sub));
    set('--font-num', look.num === 'same' ? body : stackOf(look.num));
    set('--font-mono', stackOf(look.mono, true));
    // font-variation-settings for each role: the axes set on the font that role uses ('same' follows the body).
    const fvs = (id) => {
      const slug = typeof id === 'string' && CATALOGUE_FONT.test(id) ? id.slice(2).split('|')[0] : '';
      const a = (slug && look.axes[slug]) || {};
      const parts = Object.keys(a).map((k) => '"' + k + '" ' + a[k]);
      return parts.length ? parts.join(', ') : 'normal';
    };
    set('--fvs-body', fvs(look.body));
    set('--fvs-head', fvs(look.head === 'same' ? look.body : look.head));
    set('--fvs-sub', fvs(look.sub === 'same' ? look.body : look.sub));
    set('--fvs-num', fvs(look.num === 'same' ? look.body : look.num));
    set('--fvs-mono', fvs(look.mono));
    // The base size is a px number; app.css turns it into the root size (and grows it with the window when fluid is on).
    set('--base-n', look.base === null ? autoBase() : look.base);
    set('--radius', CORNERS[look.corners][0]); set('--pill', CORNERS[look.corners][1]);
    if (look.rCard !== null) set('--radius', look.rCard + 'px');
    if (look.rPill !== null) set('--pill', look.rPill >= 160 ? '999px' : look.rPill + 'px');
    set('--radius-dialog', look.rDialog !== null ? look.rDialog + 'px' : DIALOG_RADIUS[look.corners]);
    set('--d', look.space); set('--chrome', look.chrome); set('--zoom', look.zoom / 100);
    set('--bp', look.btnPad); set('--bh', look.btnH + 'rem'); set('--bgap', look.btnGap);
    set('--ico-stroke', look.icoStroke);
    set('--glass-alpha', look.glassAlpha / 100); set('--glass-blur', look.glassBlur + 'px');
    set('--pop-bg', look.pop.bg || 'var(--paper)'); set('--pop-ink', look.pop.ink || 'var(--ink)'); set('--pop-op', look.pop.op); set('--pop-blur', look.pop.blur + 'px');
    set('--dlg-op', look.dlg.op); set('--dlg-blur', look.dlg.blur + 'px');
    set('--toast-w', look.toast.w / 100); set('--toast-fs', look.toast.fs / 100); set('--toast-op', look.toast.op / 100);
    {
      const tl = look.toast, lift = tl.lift;
      set('--toast-pad', tl.pad / 100);
      set('--toast-shadow', tl.shadow === 'none' ? 'none'
        : tl.shadow === 'glow' ? `0 0 ${lift}px color-mix(in oklch, ${tl.shadowColour || 'var(--leaf)'} 70%, transparent)`
          : `0 ${lift / 3}px ${lift}px color-mix(in oklch, ${tl.shadowColour || 'var(--ink)'} 35%, transparent)`);
    }
    root.dataset.toastSized = look.toast.w !== 100 ? 'on' : 'off';
    TOAST_KINDS.forEach((k) => ['bg', 'ink'].forEach((part) => {
      const v = look.toast.kinds[k] && look.toast.kinds[k][part];
      if (v) set(`--toast-${k}-${part}`, v); else root.style.removeProperty(`--toast-${k}-${part}`);
    }));
    root.dataset.glass = look.glassAlpha > 0 ? 'on' : 'off';
    // Every text style sets four variables (static/app.css reads them): size, weight (plus the shift), line height (times the
    // multiplier) and letter spacing (plus the shift). The older --fw-light and friends move with the weight shift too.
    const round = (n, p) => Number(n.toFixed(p));
    const wt = (w) => Math.min(900, Math.max(100, Math.round(w + look.wShift)));
    Object.keys(TYPE_ROLES).forEach((k) => {
      const def = TYPE_ROLES[k], o = look.fs[k] || {}, id = k.replace(/_/g, '-');
      set('--fs-' + id, (o.size ?? def.size) + 'rem');
      set('--fw-' + id, wt(o.weight ?? def.weight));
      set('--lh-' + id, round((o.lh ?? def.lh) * look.lhMul, 3));
      set('--ls-' + id, round((o.ls ?? def.ls) + look.lsShift, 4) + 'em');
    });
    set('--ls', round(look.lsShift + (look.fs.body?.ls ?? TYPE_ROLES.body.ls), 4) + 'em');
    Object.entries({ light: 300, regular: 400, medium: 500, semibold: 600, bold: 700, detail: 350 }).forEach(([n, w]) => set('--fw-' + n, wt(w)));
    set('--rule', RULE[look.rule]); set('--loud', LOUD[look.loud]);
    // Month colours: southern-hemisphere seasons, hues taken from a theme, or the owner's twelve colours (a month left empty keeps its season).
    {
      const ml = look.months, SEASON_HUE = [75, 87, 28, 40, 52, 238, 250, 262, 128, 140, 152, 63];
      for (let i = 0; i < 12; i++) {
        const prop = '--month-' + (i + 1);
        if (!ml.on) { root.style.removeProperty(prop); continue; }
        const season = `oklch(var(--month-l) 0.11 ${SEASON_HUE[i]})`;
        let v = season;
        if (ml.mode === 'theme') {
          const tc = (ml.theme && THEMES[ml.theme]) || c;
          v = `oklch(var(--month-l) ${Math.min(0.14, Math.max(0.06, tc.ac)).toFixed(3)} ${(tc.ah + i * 30) % 360})`;
        } else if (ml.mode === 'custom') v = ml.custom[i] || season;
        set(prop, v);
      }
    }
    const dark = look.mode === 'dark' || (look.mode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    root.dataset.scheme = dark ? 'dark' : 'light';
    root.dataset.texture = look.texture;
    root.dataset.hero = look.hero;
    root.dataset.dayline = look.dayline;
    root.dataset.line = look.line;
    // XOR (html data-app="r") draws the xo markup only: there daisy and wa fall back to xo. The stored look is not changed.
    root.dataset.kit = root.dataset.app === 'r' && (look.kit === 'daisy' || look.kit === 'wa') ? 'xo' : look.kit;
    root.dataset.formAt = look.formAt;
    root.dataset.layout2 = look.layout2;
    root.dataset.phoneTop = look.phoneTop;
    root.dataset.figure = look.figure;
    // Figure options: a variable and a data flag are set only when the option differs from its default, so the default look is untouched.
    const fg = look.fig;
    const figOpt = (flag, on, vars) => {
      if (on) { root.dataset[flag] = 'on'; Object.keys(vars).forEach((k) => set(k, vars[k])); } else { delete root.dataset[flag]; Object.keys(vars).forEach((k) => root.style.removeProperty(k)); }
    };
    figOpt('figRadius', fg.radius !== null, { '--fig-radius': fg.radius + 'px' });
    figOpt('figPad', fg.pad !== 100, { '--fig-pad': fg.pad / 100 });
    figOpt('figBg', !!fg.bg, { '--fig-bg': fg.bg });
    figOpt('figInk', !!fg.ink, { '--fig-ink': fg.ink });
    figOpt('figBorder', fg.border > 0, { '--fig-border': fg.border + 'px' });
    figOpt('figAlign', fg.align !== 'start', { '--fig-align': fg.align });
    figOpt('figSize', fg.size !== 100, { '--fig-scale': fg.size / 100 });
    root.dataset.figLabel = fg.label;
    // Wordmark: nothing is set while the shape is None, so the app name renders as plain text.
    const mk = look.mark;
    const markVars = ['--mark-size', '--mark-pad', '--mark-ink', '--mark-svg', '--mark-blur', '--mark-sw', '--mark-filter'];
    if (mk.shape === 'none') { delete root.dataset.markShape; delete root.dataset.markSquare; markVars.forEach((k) => root.style.removeProperty(k)); } else {
      root.dataset.markShape = mk.shape;
      const dr = mk.draw;
      // The shape is an image, so it needs real colours: read what the theme tokens resolve to.
      const probe = (v) => { const e = document.createElement('i'); e.style.color = v; root.append(e); const c = getComputedStyle(e).color; e.remove(); return c; };
      const sc = mk.shadowColour || 'color-mix(in oklch, var(--ink) 45%, transparent)';
      const opt = (k, v) => { if (v) set(k, v); else root.style.removeProperty(k); };
      set('--mark-size', mk.size / 100); set('--mark-pad', mk.pad / 100);
      opt('--mark-ink', mk.ink);
      const svg = markSvg(dr, { fill: dr.fill || mk.bg || probe('var(--leaf)'), stroke: dr.stroke || probe('var(--ink)'), inner: mk.inner ? (mk.shadowColour || probe('var(--ink)')) : '' });
      set('--mark-svg', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
      set('--mark-blur', `${dr.blur}px`); set('--mark-sw', `${dr.strokeW}px`);
      if (dr.square) root.dataset.markSquare = ''; else delete root.dataset.markSquare;
      const filters = [];
      if (mk.shadow === 'soft') filters.push(`drop-shadow(0 2px 6px ${sc})`);
      if (mk.shadow === 'hard') filters.push(`drop-shadow(3px 3px 0 ${sc})`);
      if (mk.shadow === 'glow') filters.push(`drop-shadow(0 0 8px ${mk.shadowColour || 'var(--leaf)'})`);
      opt('--mark-filter', filters.join(' '));
    }
    root.dataset.fluid = look.fluid;
    root.dataset.todayColour = look.todayColour;
    root.dataset.colourful = look.colourful ? 'on' : 'off';
    root.dataset.chipStyle = look.chips.style;
    root.dataset.chipColour = look.chips.colour ? 'on' : 'off';
    Object.keys(look.cf).forEach((k) => {
      root.dataset[`cf${k[0].toUpperCase()}${k.slice(1)}`] = look.cf[k].on ? 'on' : 'off';
      set(`--cf-${k}-mix`, look.cf[k].mix); set(`--cf-${k}-op`, look.cf[k].op);
    });
    root.dataset.cfHeadInk = look.cf.head.mix >= 50 ? 'paper' : 'ink';
    root.dataset.wChrome = look.wChrome;
    root.dataset.wHead = look.wHead;
    root.dataset.wTitleFont = look.wTitleFont;
    root.dataset.wInner = look.wInner;
    set('--w-scale', look.wScale / 100);
    set('--w-gap', look.wGap + 'px');
    // Motion: Follow device is still when the device asks for reduced motion. CSS and scripts read data-xo-motion.
    const still = look.motion === 'reduce' || (look.motion === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    root.dataset.xoMotion = still ? 'still' : 'full';
    // Background pattern: pattern.js draws it; the last drawing is kept so a reload paints it before the first frame.
    const pat = look.pattern;
    const patOn = pat.kind !== 'none' && pat.pct > 0;
    root.dataset.pattern = patOn ? 'on' : 'off';
    if (!patOn) root.style.removeProperty('--xo-pattern');
    else {
      try {
        const hit = JSON.parse(localStorage.getItem('xo-pattern') || 'null');
        if (hit && hit.key === patternKey(look) && typeof hit.uri === 'string') set('--xo-pattern', hit.uri);
      } catch (e) { /* no cached drawing: pattern.js makes one */ }
    }
    colourOverrides(look.colours);
    identStyle(look.ident);
    sxStyle(look);
    ['head', 'blocks', 'widgets'].forEach((k) => { root.dataset['ident' + k[0].toUpperCase() + k.slice(1)] = look.identOn[k] ? 'on' : 'off'; });
    root.dataset.pop = state.prefs.pop ? 'on' : 'off';
    root.dataset.navIcons = state.prefs.navIcons ? 'on' : 'off';
    root.dataset.conceptNav = state.prefs.conceptNav ? 'on' : 'off';
    root.dataset.side = state.prefs.side;
    root.dataset.toastAt = state.prefs.toastAt;
    set('--side-w', state.prefs.sideW + 'px'); set('--rail-w', state.prefs.railW + 'px');
    if (state.prefs.pvW) set('--pv-w', state.prefs.pvW + 'px'); else root.style.removeProperty('--pv-w');
    lastKey = (item ? item.id : 'base') + '|' + root.dataset.scheme;
  }

  function save() { try { localStorage.setItem('xo-look', JSON.stringify(state)); } catch (e) { /* storage full or blocked: the look still applies for this visit */ } }
  // `inPlace` marks a change the Appearance screen has already shown in its own controls: it only refreshes marks and counts.
  function announce(quiet, inPlace) {
    window.dispatchEvent(new CustomEvent('xo:look', { detail: { quiet: !!quiet, inPlace: !!inPlace } }));
    if (inPlace) window.dispatchEvent(new CustomEvent('xo:look-inplace'));
  }

  // Every change goes through here. `quiet` is for slider drags: apply, but do not rebuild screens.
  function change(mutate, opts) {
    opts = opts || {};
    const before = JSON.stringify(state);
    mutate(state, active().look);
    state = cleanState(state);
    const after = JSON.stringify(state);
    if (after === before) return;
    if (!opts.sameStep) { undoStack.push(before); if (undoStack.length > 40) undoStack.shift(); }
    save(); apply(); announce(opts.quiet, opts.inPlace);
  }
  function undo() {
    const prev = undoStack.pop();
    if (!prev) return false;
    state = cleanState(JSON.parse(prev));
    if (editing && !state.scheduled.some((s) => s.id === editing)) editing = null;
    save(); apply(); announce(false);
    return true;
  }

  // A look as a short code you can copy, keep, or type into another device.
  // XO2- is the settings as JSON (leaving out anything at its default), made URL-safe.
  // XO1- (older codes, one number per setting) still decodes.
  const FONT_IDS = Object.keys(FONTS).concat('same');
  // New options go on the end, so codes made before them still decode (the missing ones take their default).
  const ENUMS = ['mode', 'corners', 'density', 'rule', 'texture', 'hero', 'dayline', 'loud', 'line', 'kit', 'figure'];
  function encode(look) {
    const l = cleanLook(look), d = cleanLook({});
    const out = {};
    Object.keys(l).forEach((k) => { if (JSON.stringify(l[k]) !== JSON.stringify(d[k])) out[k] = l[k]; });
    out.space = l.space; delete out.density; // spacing always travels; density is only read from XO1 codes
    const bytes = new TextEncoder().encode(JSON.stringify(out));
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return 'XO2-' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(code) {
    const text2 = String(code || '').trim();
    try {
      if (/^XO2-[A-Za-z0-9_-]+$/.test(text2)) {
        const b64 = text2.slice(4).replace(/-/g, '+').replace(/_/g, '/');
        const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
        const raw = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
        return cleanLook(raw);
      }
      return decodeV1(text2);
    } catch (e) { return null; }
  }
  function decodeV1(code) {
    const m = /^\s*XO1-([a-z]+)((?:\.\d{1,4}){25,26})\s*$/i.exec(code || '');
    if (!m) return null;
    const n = m[2].slice(1).split('.').map(Number);
    const raw = {
      theme: m[1].toLowerCase(),
      c: { nh: n[0], nc: n[1] / 1000, ah: n[2], ac: n[3] / 1000, wh: n[4], al: n[5] / 100, ad: n[6] / 100, pl: n[7] / 1000 },
      strength: n[8] / 100, body: FONT_IDS[n[9]], head: FONT_IDS[n[10]], num: FONT_IDS[n[11]],
      size: n[12], weight: n[13], lh: n[14] / 100, ls: (n[15] - 20) / 1000,
    };
    ENUMS.forEach((k, i) => { raw[k] = CHOICES[k][n[16 + i]]; });
    if (!THEMES[raw.theme]) raw.theme = 'custom';
    return cleanLook(raw);
  }

  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const PAIRS = [['atkinson', 'same', 'same'], ['atkinson', 'fraunces', 'same'], ['lexend', 'same', 'mono'], ['lexend', 'fraunces', 'same'],
    ['grotesk', 'same', 'mono'], ['atkinson', 'grotesk', 'mono'], ['serif', 'fraunces', 'same'], ['system', 'grotesk', 'same'], ['mono', 'same', 'same']];
  // extraThemes: optional [{ id, c }] (the family themes) to choose from as well as the built-in ten.
  function surprise(extraThemes) {
    change((s, look) => {
      const all = Object.keys(THEMES).map((k) => ({ id: k, c: colourOf(k) })).concat(Array.isArray(extraThemes) ? extraThemes : []);
      const chosen = pick(all.filter((t) => t.id !== look.theme));
      const fonts = pick(PAIRS);
      Object.assign(look, {
        theme: chosen.id, c: { ...chosen.c }, strength: pick([0.8, 1, 1, 1.2, 1.4]),
        body: fonts[0], head: fonts[1], sub: 'same', num: fonts[2],
        corners: pick(CHOICES.corners), rule: pick(CHOICES.rule), texture: pick(CHOICES.texture),
        hero: pick(CHOICES.hero), dayline: pick(CHOICES.dayline), loud: pick(CHOICES.loud), line: pick(['plain', 'quote']),
      }); // size, weight, spacing, chrome, zoom, text styles, colours, identity colours and mode are left as you set them
    });
  }

  // A whole look as the account keeps it: every Appearance setting, and the device preferences that travel with it.
  function snapshot() {
    const { view, lookTab, pvW, ...prefs } = cleanPrefs(state.prefs);
    return { look: cleanLook(state.base), prefs: JSON.parse(JSON.stringify(prefs)) };
  }
  // Puts a saved look back as the active one. Missing or bad parts fall back to their defaults.
  function applySaved(p) {
    p = p && typeof p === 'object' ? p : {};
    change((s, l) => {
      Object.assign(l, cleanLook(p.look));
      Object.assign(s.prefs, cleanPrefs({ ...s.prefs, ...(p.prefs && typeof p.prefs === 'object' ? p.prefs : {}) }));
    });
  }

  window.XOLook = {
    THEMES, FONTS, CHOICES, CHIP_STYLES, MARK_SHAPES, MARK_SHADOWS, TOAST_SHADOWS, MARK_TEMPLATES, MARK_DRAW, markSvg, markShapes, cleanMarkDraw, START_CHOICES, TOAST_AT, TOAST_KINDS, TOAST_ICONS, PATTERN_KINDS, SECTIONS, BLOCKS, LAUNCH, LAUNCH_DEFAULT, COLOUR_RANGE, DEFAULT_LOOK,
    TYPE_ROLES, TYPE_GROUPS, TYPE_RANGE, COLOUR_GROUPS, COLOUR_TOKENS, SIZE_PRESETS, presetOf, stackOf, ensureFont,
    get state() { return state; },
    get prefs() { return state.prefs; },
    get canUndo() { return undoStack.length > 0; },
    get editing() { return editing; },
    patternKey: () => patternKey(active().look),
    autoBase, active, scheduledNow, apply, change, undo, encode, decode, surprise, colourOf, snapshot, applySaved, DEVICES,
    SX_SHAPES, SX_ATTRS, SX_FAMILIES, SX_KINDS, SX_IDS, sxParts, sxDefault,
    sxInherited: (id) => sxInherited(active().look.sx, id),
    sxSpec: (id) => sxResolve(active().look.sx, id),
    defaultLook: () => cleanLook({}),
    setEditing(id) { editing = id; apply(); announce(false); },
    reset() { change((s) => { s.base = cleanLook({}); s.scheduled = []; s.prefs = cleanPrefs({}); }); editing = null; apply(); announce(false); },
  };

  apply();
  matchMedia('(min-width: 40rem) and (pointer: fine)').addEventListener('change', apply);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', apply);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', apply);
  // Scheduled looks switch over on their own.
  const recheck = () => {
    const a = active();
    const key = (a.item ? a.item.id : 'base') + '|' + document.documentElement.dataset.scheme;
    if (key !== lastKey) { apply(); announce(false); }
  };
  setInterval(recheck, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') recheck(); });
})();
