import { useMemo, useRef, useState } from 'react';
import { DEFAULT_ICONS } from '/js/icons.js';
import { t, text } from '../xo/text';
import { useLook } from '../xo/look';
import { Badge, Button, Chip, Icon, Mixer, Stat, Toggle, notify, type ChangeOpts, type MixAttr, type MixPart, type MixTarget } from '../ui';
import { IconPicker } from './IconPicker';

const CORNER_PX: Record<string, [number, number]> = {
  square: [0, 0],
  crisp: [4, 2],
  round: [12, 8],
  soft: [20, 14],
};

const CAT_ICON: Record<string, string> = {
  saved: 'tabler/check',
  reminder: 'tabler/bell',
  checkin: 'tabler/heart',
  tasks: 'tabler/checkbox',
  canvas: 'tabler/layout-grid',
  voice: 'tabler/microphone',
  sync: 'tabler/refresh',
  general: 'tabler/info-circle',
  bad: 'tabler/alert-triangle',
};

const TOAST_KIND_ICON: Record<string, string> = {
  info: 'tabler/info-circle',
  done: 'tabler/check',
  warn: 'tabler/alert-triangle',
  bad: 'tabler/alert-circle',
};

/** Reads the computed hex colours for the current scheme (or a sensible fallback). */
function readComputedHex(token: string, fallback = '#808080'): string {
  if (typeof document === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(`--${token}`).trim();
  if (/^#[0-9a-f]{6}$/i.test(val)) return val;
  return fallback;
}

/** 1. Colourful mode mixer: master toggle plus per-part mix/opacity on a mock widget card. */
export function ColourfulMixer() {
  const { L, look, defaults } = useLook();
  const cf = look.cf || defaults.cf;
  const dcf = defaults.cf;
  const partKeys = ['head', 'border', 'stroke', 'text', 'bg'] as const;

  const parts = (): MixPart[] =>
    partKeys.map((k) => ({
      id: k,
      label: t(`appearance.colourful.parts.${k}`),
      attrs: [
        { id: 'on', label: t('appearance.colourful.on'), type: 'toggle' },
        { id: 'mix', label: t('appearance.colourful.strength'), type: 'range', min: 0, max: 100, step: 5, unit: '%', def: dcf[k].mix },
        { id: 'op', label: t('appearance.colourful.opacity'), type: 'range', min: 10, max: 100, step: 5, unit: '%', def: dcf[k].op },
      ],
    }));

  const get = (_tg: string | null, p: string, a: string) => cf[p]?.[a];
  const set = (_tg: string | null, p: string, a: string, v: unknown, opts: ChangeOpts) => {
    L.change((_s, l) => {
      l.cf = { ...l.cf, [p]: { ...l.cf[p], [a]: v } };
    }, opts);
  };
  const isChanged = (_tg: string | null, p?: string, a?: string) => {
    if (p && a) return cf[p]?.[a] !== dcf[p]?.[a];
    if (p) return cf[p]?.on !== dcf[p]?.on || cf[p]?.mix !== dcf[p]?.mix || cf[p]?.op !== dcf[p]?.op;
    return partKeys.some((k) => cf[k]?.on !== dcf[k]?.on || cf[k]?.mix !== dcf[k]?.mix || cf[k]?.op !== dcf[k]?.op);
  };
  const reset = (_tg: string | null, p?: string) => {
    L.change((_s, l) => {
      if (p) l.cf = { ...l.cf, [p]: { ...dcf[p] } };
      else l.cf = JSON.parse(JSON.stringify(dcf));
    }, { inPlace: true });
  };

  return (
    <div className="opt">
      <Toggle
        label={t('appearance.colourful.on')}
        checked={!!look.colourful}
        data-fk="colourful-on"
        onChange={(on) => L.change((_s, l) => { l.colourful = on; }, { inPlace: true })}
      />
      <p className="hint">{t('appearance.colourful.hint')}</p>
      <Mixer
        id="colourful"
        label={t('appearance.acc.colourful')}
        parts={parts}
        get={get}
        set={set}
        isChanged={isChanged}
        reset={reset}
        stage={() => (
          <div className="mx-cf-card xo-w look-w" data-module="today" data-mx-part="bg">
            <div className="xo-w-head" data-mx-part="head">
              <span className="xo-w-ico" data-mx-part="stroke">
                <Icon value={DEFAULT_ICONS.today} />
              </span>
              <span className="xo-w-title" data-mx-part="text">{t('app.nav.today')}</span>
            </div>
            <div className="xo-w-body" data-mx-part="border">
              <span data-mx-part="text">{t('appearance.preview.samples.widget_body')}</span>
            </div>
          </div>
        )}
      />
    </div>
  );
}

/** 2. Colours mixer: all 66 tokens grouped by COLOUR_GROUPS, with a clickable mock mini-screen stage. */
export function ColoursMixer() {
  const { L, look } = useLook();
  const groupNames: Record<string, string> = text('appearance.colour_groups') || {};
  const tokenNames: Record<string, string> = text('appearance.colours.tokens') || {};

  const parts = useMemo(() => {
    const list: MixPart[] = [];
    for (const [grp, tokens] of L.COLOUR_GROUPS || []) {
      const grpLabel = groupNames[grp] || grp;
      for (const tok of tokens) {
        const fb = readComputedHex(tok, '#808080');
        list.push({
          id: tok,
          label: tokenNames[tok] || tok,
          group: grp,
          groupLabel: grpLabel,
          attrs: [
            { id: 'light', label: t('appearance.colours.light'), type: 'colour', fallback: fb },
            { id: 'dark', label: t('appearance.colours.dark'), type: 'colour', fallback: fb },
          ],
        });
      }
    }
    return () => list;
  }, [L.COLOUR_GROUPS, groupNames, tokenNames]);

  const get = (_tg: string | null, p: string, a: string) => look.colours?.[a]?.[p] || '';
  const set = (_tg: string | null, p: string, a: string, v: unknown, opts: ChangeOpts) => {
    const val = String(v || '');
    L.change((_s, l) => {
      if (val) l.colours[a][p] = val;
      else delete l.colours[a][p];
    }, opts);
  };
  const isChanged = (_tg: string | null, p?: string, a?: string) => {
    if (p && a) return !!look.colours?.[a]?.[p];
    if (p) return !!(look.colours?.light?.[p] || look.colours?.dark?.[p]);
    return Object.keys(look.colours?.light || {}).length + Object.keys(look.colours?.dark || {}).length > 0;
  };
  const reset = (_tg: string | null, p?: string) => {
    L.change((_s, l) => {
      if (p) {
        delete l.colours.light[p];
        delete l.colours.dark[p];
      } else {
        l.colours = { light: {}, dark: {} };
      }
    }, { inPlace: true });
  };

  return (
    <Mixer
      id="colours"
      label={t('appearance.mixers.colours_heading')}
      parts={parts}
      get={get}
      set={set}
      isChanged={isChanged}
      reset={reset}
      stage={() => (
        <div className="mx-mini-screen" data-mx-part="paper">
          <div className="mx-mini-head" data-mx-part="surface">
            <span className="mx-mini-title" data-mx-part="ink">{t('app.nav.today')}</span>
            <span className="mx-mini-muted" data-mx-part="muted">{t('appearance.preview.now')}</span>
          </div>
          <div className="mx-mini-body" data-mx-part="line">
            <div className="row">
              <button type="button" className="primary small" data-mx-part="leaf">{t('appearance.preview.samples.save')}</button>
              <Chip kind="tag" pressed data-mx-part="accent">{t('appearance.preview.chosen')}</Chip>
              <Badge kind="accent" data-mx-part="concept-today">3</Badge>
            </div>
            <div className="row">
              <span className="tag" data-mx-part="ok">{t('appearance.preview.done')}</span>
              <span className="tag warning" data-mx-part="warn">{t('appearance.preview.samples.tag_due')}</span>
              <span className="tag bad" data-mx-part="bad">{t('appearance.preview.samples.delete')}</span>
            </div>
          </div>
        </div>
      )}
    />
  );
}

/** 3. Popovers, dialogs and glass mixer: combines pop, dlg, and glassAlpha/glassBlur. */
export function PopoversGlassMixer() {
  const { L, look, defaults } = useLook();

  const targets: MixTarget[] = [
    { id: 'popover', label: t('appearance.mixers.pg_popover') },
    { id: 'dialog', label: t('appearance.mixers.pg_dialog') },
    { id: 'glass', label: t('appearance.mixers.pg_glass') },
  ];

  const parts = (tg: string | null): MixPart[] => {
    if (tg === 'dialog') {
      return [{
        id: 'dialog',
        label: t('appearance.mixers.pg_dialog'),
        attrs: [
          { id: 'op', label: t('appearance.dlg.op'), type: 'range', min: 40, max: 100, step: 5, unit: '%', def: defaults.dlg.op },
          { id: 'blur', label: t('appearance.dlg.blur'), type: 'range', min: 0, max: 120, step: 1, unit: 'px', def: defaults.dlg.blur },
        ],
      }];
    }
    if (tg === 'glass') {
      return [{
        id: 'glass',
        label: t('appearance.mixers.pg_glass'),
        attrs: [
          { id: 'on', label: t('appearance.glass_toggle'), type: 'toggle' },
          { id: 'alpha', label: t('appearance.glass.alpha'), type: 'range', min: 0, max: 60, step: 5, unit: '%', def: defaults.glassAlpha },
          { id: 'blur', label: t('appearance.glass.blur'), type: 'range', min: 0, max: 120, step: 1, unit: 'px', def: defaults.glassBlur },
        ],
      }];
    }
    return [{
      id: 'popover',
      label: t('appearance.mixers.pg_popover'),
      attrs: [
        { id: 'bg', label: t('appearance.pop.bg'), type: 'colour', fallback: readComputedHex('paper', '#ffffff') },
        { id: 'ink', label: t('appearance.pop.ink'), type: 'colour', fallback: readComputedHex('ink', '#1a1a1a') },
        { id: 'op', label: t('appearance.pop.op'), type: 'range', min: 40, max: 100, step: 5, unit: '%', def: defaults.pop.op },
        { id: 'blur', label: t('appearance.pop.blur'), type: 'range', min: 0, max: 120, step: 1, unit: 'px', def: defaults.pop.blur },
      ],
    }];
  };

  const get = (tg: string | null, _p: string, a: string) => {
    if (tg === 'dialog') return look.dlg?.[a];
    if (tg === 'glass') {
      if (a === 'on') return look.glassAlpha > 0;
      if (a === 'alpha') return look.glassAlpha;
      return look.glassBlur;
    }
    return look.pop?.[a] ?? '';
  };

  const set = (tg: string | null, _p: string, a: string, v: unknown, opts: ChangeOpts) => {
    L.change((_s, l) => {
      if (tg === 'dialog') l.dlg[a] = Number(v);
      else if (tg === 'glass') {
        if (a === 'on') l.glassAlpha = v ? (l.glassAlpha > 0 ? l.glassAlpha : 18) : 0;
        else if (a === 'alpha') l.glassAlpha = Number(v);
        else l.glassBlur = Number(v);
      } else {
        l.pop[a] = a === 'bg' || a === 'ink' ? String(v || '') : Number(v);
      }
    }, opts);
  };

  const isChanged = (tg: string | null, _p?: string, a?: string) => {
    if (tg === 'dialog') {
      if (a) return look.dlg?.[a] !== defaults.dlg[a];
      return look.dlg?.op !== defaults.dlg.op || look.dlg?.blur !== defaults.dlg.blur;
    }
    if (tg === 'glass') {
      if (a === 'on' || a === 'alpha') return look.glassAlpha !== defaults.glassAlpha;
      if (a === 'blur') return look.glassBlur !== defaults.glassBlur;
      return look.glassAlpha !== defaults.glassAlpha || look.glassBlur !== defaults.glassBlur;
    }
    if (a) return (look.pop?.[a] ?? '') !== (defaults.pop[a] ?? '');
    return !!look.pop?.bg || !!look.pop?.ink || look.pop?.op !== defaults.pop.op || look.pop?.blur !== defaults.pop.blur;
  };

  const reset = (tg: string | null) => {
    L.change((_s, l) => {
      if (tg === 'dialog') l.dlg = { ...defaults.dlg };
      else if (tg === 'glass') {
        l.glassAlpha = defaults.glassAlpha;
        l.glassBlur = defaults.glassBlur;
      } else {
        l.pop = { ...defaults.pop };
      }
    }, { inPlace: true });
  };

  return (
    <Mixer
      id="popglass"
      label={t('appearance.acc.popovers')}
      targets={targets}
      parts={parts}
      get={get}
      set={set}
      isChanged={isChanged}
      reset={reset}
      stage={() => (
        <div className="mx-pg-stage">
          <div className="pv-box pv-pop" data-mx-target="popover" data-mx-part="popover">
            <div className="xo-pop-head"><strong>{t('appearance.preview.samples.popover_title')}</strong></div>
            <p>{t('appearance.preview.samples.popover_body')}</p>
          </div>
          <div className="pv-box pv-dialog" data-mx-target="dialog" data-mx-part="dialog">
            <div className="sheet-head"><strong>{t('appearance.preview.samples.dialog_title')}</strong></div>
            <p>{t('appearance.preview.samples.dialog_body')}</p>
          </div>
          <div className="pv-box mx-glass-sample" data-mx-target="glass" data-mx-part="glass">
            <strong>{t('appearance.acc.glass')}</strong>
            <p className="hint">{t('appearance.glass.hint')}</p>
          </div>
        </div>
      )}
    />
  );
}

/** 4. Messages (toasts) mixer: 9-cell placement grid + sample button + all/kind targets with IconPicker. */
export function MessagesMixer() {
  const { L, look, defaults, prefs } = useLook();
  const tk = look.toast || defaults.toast;
  const dtk = defaults.toast;
  const [iconCat, setIconCat] = useState<string | null>(null);
  const iconAnchorRef = useRef<HTMLButtonElement>(null);

  const shadowNames: Record<string, string> = text('appearance.messages.shadows') || {};
  const kindNames: Record<string, string> = text('appearance.messages.kinds') || {};
  const posNames: Record<string, string> = text('appearance.toast_at') || {};

  const targets: MixTarget[] = [
    { id: 'all', label: t('appearance.mixers.msg_all') },
    ...(L.TOAST_KINDS || ['info', 'done', 'warn', 'bad']).map((k) => ({ id: k, label: kindNames[k] || k })),
  ];

  const parts = (tg: string | null): MixPart[] => {
    if (tg && tg !== 'all') {
      const cat = tg === 'bad' ? 'bad' : tg === 'done' ? 'saved' : tg === 'warn' ? 'reminder' : 'general';
      return [
        {
          id: 'colours',
          label: t('appearance.mixers.part_colours'),
          attrs: [
            { id: 'bg', label: t('appearance.messages.bg', { kind: kindNames[tg] || tg }), type: 'colour', fallback: readComputedHex('ink', '#1a1a1a') },
            { id: 'ink', label: t('appearance.messages.ink', { kind: kindNames[tg] || tg }), type: 'colour', fallback: readComputedHex('paper', '#ffffff') },
          ],
        },
        {
          id: 'icon',
          label: t('appearance.mixers.part_icon'),
          attrs: [
            {
              id: 'icon',
              label: t('appearance.messages.icon', { cat: t(`appearance.messages.cats.${cat}`) }),
              type: 'custom',
              render: ({ value, label, fk }) => (
                <div className="toast-icon-row">
                  <span>{label}</span>
                  <button
                    ref={iconAnchorRef}
                    type="button"
                    className="icon-btn toast-icon-btn"
                    data-fk={fk}
                    aria-label={label}
                    onClick={() => setIconCat(cat)}
                  >
                    <Icon value={String(value || CAT_ICON[cat] || TOAST_KIND_ICON[tg])} />
                  </button>
                </div>
              ),
            },
          ],
        },
      ];
    }

    const shadowAttrs: MixAttr[] = [
      {
        id: 'shadow',
        label: t('appearance.messages.shadow'),
        type: 'choice',
        options: (L.TOAST_SHADOWS || ['none', 'shadow', 'glow']).map((s) => [s, shadowNames[s] || s]),
      },
      { id: 'lift', label: t('appearance.messages.lift'), type: 'range', min: 0, max: 192, step: 1, unit: 'px', def: dtk.lift },
      { id: 'shadowColour', label: t('appearance.messages.shadow_colour'), type: 'colour', fallback: readComputedHex('ink', '#808080') },
    ];

    return [
      {
        id: 'box',
        label: t('appearance.mixers.part_box'),
        attrs: [
          { id: 'w', label: t('appearance.messages.w'), type: 'range', min: 50, max: 200, step: 5, unit: '%', def: dtk.w },
          { id: 'fs', label: t('appearance.messages.fs'), type: 'range', min: 70, max: 200, step: 5, unit: '%', def: dtk.fs },
          { id: 'pad', label: t('appearance.messages.pad'), type: 'range', min: 50, max: 200, step: 5, unit: '%', def: dtk.pad },
          { id: 'op', label: t('appearance.messages.op'), type: 'range', min: 40, max: 100, step: 5, unit: '%', def: dtk.op },
        ],
      },
      {
        id: 'shadow',
        label: t('appearance.messages.shadow'),
        attrs: shadowAttrs,
      },
    ];
  };

  const get = (tg: string | null, p: string, a: string) => {
    if (tg && tg !== 'all') {
      if (p === 'icon') {
        const cat = tg === 'bad' ? 'bad' : tg === 'done' ? 'saved' : tg === 'warn' ? 'reminder' : 'general';
        return tk.icons?.[cat] || CAT_ICON[cat];
      }
      return tk.kinds?.[tg]?.[a] || '';
    }
    return tk[a];
  };

  const set = (tg: string | null, _p: string, a: string, v: unknown, opts: ChangeOpts) => {
    L.change((_s, l) => {
      if (tg && tg !== 'all') {
        const cur = { ...(l.toast.kinds[tg] || {}), [a]: String(v || '') };
        if (!cur.bg && !cur.ink) delete l.toast.kinds[tg];
        else l.toast.kinds[tg] = cur;
      } else {
        l.toast[a] = a === 'shadow' || a === 'shadowColour' ? String(v || '') : Number(v);
      }
    }, opts);
  };

  const isChanged = (tg: string | null, p?: string, a?: string) => {
    if (tg && tg !== 'all') {
      const cat = tg === 'bad' ? 'bad' : tg === 'done' ? 'saved' : tg === 'warn' ? 'reminder' : 'general';
      if (p === 'icon') return !!tk.icons?.[cat];
      if (a) return !!tk.kinds?.[tg]?.[a];
      return !!(tk.kinds?.[tg]?.bg || tk.kinds?.[tg]?.ink || tk.icons?.[cat]);
    }
    if (a) return tk[a] !== dtk[a];
    if (p === 'shadow') return tk.shadow !== dtk.shadow || tk.lift !== dtk.lift || !!tk.shadowColour;
    return tk.w !== dtk.w || tk.fs !== dtk.fs || tk.pad !== dtk.pad || tk.op !== dtk.op || tk.shadow !== dtk.shadow || tk.lift !== dtk.lift || !!tk.shadowColour;
  };

  const reset = (tg: string | null, p?: string) => {
    L.change((_s, l) => {
      if (tg && tg !== 'all') {
        const cat = tg === 'bad' ? 'bad' : tg === 'done' ? 'saved' : tg === 'warn' ? 'reminder' : 'general';
        if (p === 'icon') delete l.toast.icons[cat];
        else if (p === 'colours') delete l.toast.kinds[tg];
        else {
          delete l.toast.kinds[tg];
          delete l.toast.icons[cat];
        }
      } else if (p === 'shadow') {
        l.toast.shadow = dtk.shadow;
        l.toast.lift = dtk.lift;
        l.toast.shadowColour = '';
      } else {
        l.toast = JSON.parse(JSON.stringify(dtk));
      }
    }, { inPlace: true });
  };

  return (
    <div className="opt">
      <div className="toast-pos-row">
        <div className="toast-grid" role="group" aria-label={t('appearance.toast_at.label')}>
          {(L.TOAST_AT || []).map((pos) => (
            <button
              key={pos}
              type="button"
              className={`toast-cell${prefs.toastAt === pos ? ' on' : ''}`}
              aria-pressed={prefs.toastAt === pos}
              aria-label={posNames[pos] || pos}
              title={posNames[pos] || pos}
              data-fk={`toast-at:${pos}`}
              onClick={() => L.change((s) => { s.prefs.toastAt = pos; }, { inPlace: true })}
            />
          ))}
        </div>
        <Button
          variant="ghost"
          data-fk="toast-sample"
          onClick={() => {
            notify(t('appearance.messages.sample_text', { kind: kindNames.info || 'Info' }), { kind: 'info' });
            notify(t('appearance.messages.sample_text', { kind: kindNames.done || 'Done' }), { kind: 'done' });
            notify(t('appearance.messages.sample_text', { kind: kindNames.warn || 'Warning' }), { kind: 'warn' });
            notify(t('appearance.messages.sample_text', { kind: kindNames.bad || 'Error' }), { kind: 'bad' });
          }}
        >
          {t('appearance.messages.sample')}
        </Button>
      </div>

      <Mixer
        id="messages"
        label={t('appearance.acc.messages')}
        targets={targets}
        parts={parts}
        get={get}
        set={set}
        isChanged={isChanged}
        reset={reset}
        stage={() => (
          <div className="mx-toasts-stage">
            {(['info', 'done', 'warn', 'bad'] as const).map((k) => {
              const cat = k === 'bad' ? 'bad' : k === 'done' ? 'saved' : k === 'warn' ? 'reminder' : 'general';
              return (
                <div key={k} className={`xo-toast ${k}`} data-mx-target={k} data-mx-part="colours">
                  <span className="xo-toast-ico" data-mx-target={k} data-mx-part="icon">
                    <Icon value={tk.icons?.[cat] || TOAST_KIND_ICON[k]} />
                  </span>
                  <span className="xo-toast-text">{kindNames[k] || k}</span>
                </div>
              );
            })}
          </div>
        )}
      />

      <IconPicker
        open={!!iconCat}
        anchor={iconAnchorRef.current}
        value={iconCat ? tk.icons?.[iconCat] || '' : ''}
        def={iconCat ? CAT_ICON[iconCat] || 'tabler/info-circle' : 'tabler/info-circle'}
        title={iconCat ? t(`appearance.messages.cats.${iconCat}`) : ''}
        onPick={(v) => {
          if (!iconCat) return;
          L.change((_s, l) => {
            if (v) l.toast.icons[iconCat] = v;
            else delete l.toast.icons[iconCat];
          }, { inPlace: true });
        }}
        onClose={() => setIconCat(null)}
      />
    </div>
  );
}

/** 5. Figures mixer: box, colours, and text attributes over a live Stat stage. */
export function FiguresMixer() {
  const { L, look, defaults } = useLook();
  const fg = look.fig || defaults.fig;
  const dfg = defaults.fig;
  const themeR = (CORNER_PX[look.corners] || CORNER_PX.round)[0];
  const figOpts: Record<string, Record<string, string>> = text('appearance.figure.options') || {};
  const styleOpts: Record<string, string> = text('appearance.choices.figure') || {};

  const parts = (): MixPart[] => [
    {
      id: 'box',
      label: t('appearance.mixers.part_box'),
      attrs: [
        {
          id: 'figure',
          label: t('appearance.figure.label'),
          type: 'choice',
          options: (L.CHOICES.figure || ['plain', 'card', 'tint', 'ring']).map((o) => [o, styleOpts[o] || o]),
        },
        { id: 'size', label: t('appearance.figure.size'), type: 'range', min: 60, max: 800, step: 5, unit: '%', def: dfg.size },
        { id: 'radius', label: t('appearance.figure.corners'), type: 'range', min: 0, max: 128, step: 1, unit: 'px', def: themeR },
        { id: 'pad', label: t('appearance.figure.pad'), type: 'range', min: 0, max: 800, step: 5, unit: '%', def: dfg.pad },
        { id: 'border', label: t('appearance.figure.border'), type: 'range', min: 0, max: 16, step: 0.5, unit: 'px', def: dfg.border },
      ],
    },
    {
      id: 'colours',
      label: t('appearance.mixers.part_colours'),
      attrs: [
        { id: 'bg', label: t('appearance.figure.bg'), type: 'colour', fallback: readComputedHex('surface', '#f4f4f4') },
        { id: 'ink', label: t('appearance.figure.ink'), type: 'colour', fallback: readComputedHex('ink', '#1a1a1a') },
      ],
    },
    {
      id: 'text',
      label: t('appearance.mixers.part_text'),
      attrs: [
        {
          id: 'align',
          label: t('appearance.figure.align'),
          type: 'choice',
          options: ['start', 'center', 'end'].map((o) => [o, figOpts.align?.[o] || o]),
        },
        {
          id: 'label',
          label: t('appearance.figure.label_pos'),
          type: 'choice',
          options: ['below', 'above'].map((o) => [o, figOpts.label?.[o] || o]),
        },
      ],
    },
  ];

  const get = (_tg: string | null, _p: string, a: string) => {
    if (a === 'figure') return look.figure;
    if (a === 'radius') return fg.radius ?? themeR;
    return fg[a] ?? '';
  };

  const set = (_tg: string | null, _p: string, a: string, v: unknown, opts: ChangeOpts) => {
    L.change((_s, l) => {
      if (a === 'figure') {
        l.figure = String(v);
      } else if (a === 'radius') {
        const n = Number(v);
        l.fig.radius = n === themeR ? null : n;
      } else if (a === 'bg' || a === 'ink' || a === 'align' || a === 'label') {
        l.fig[a] = String(v || '');
      } else {
        l.fig[a] = Number(v);
      }
    }, opts);
  };

  const isChanged = (_tg: string | null, p?: string, a?: string) => {
    if (a === 'figure') return look.figure !== defaults.figure;
    if (a === 'radius') return fg.radius !== null;
    if (a) return (fg[a] ?? '') !== (dfg[a] ?? '');
    if (p === 'box') return look.figure !== defaults.figure || fg.size !== dfg.size || fg.radius !== null || fg.pad !== dfg.pad || fg.border !== dfg.border;
    if (p === 'colours') return !!fg.bg || !!fg.ink;
    if (p === 'text') return fg.align !== dfg.align || fg.label !== dfg.label;
    return look.figure !== defaults.figure || JSON.stringify(fg) !== JSON.stringify(dfg);
  };

  const reset = (_tg: string | null, p?: string) => {
    L.change((_s, l) => {
      if (p === 'box') {
        l.figure = defaults.figure;
        l.fig.size = dfg.size;
        l.fig.radius = null;
        l.fig.pad = dfg.pad;
        l.fig.border = dfg.border;
      } else if (p === 'colours') {
        l.fig.bg = '';
        l.fig.ink = '';
      } else if (p === 'text') {
        l.fig.align = dfg.align;
        l.fig.label = dfg.label;
      } else {
        l.figure = defaults.figure;
        l.fig = { ...dfg };
      }
    }, { inPlace: true });
  };

  return (
    <Mixer
      id="figures"
      label={t('appearance.acc.figures')}
      parts={parts}
      get={get}
      set={set}
      isChanged={isChanged}
      reset={reset}
      stage={() => (
        <div className="mx-fig-stage" data-mx-part="box">
          <Stat label={t('appearance.preview.samples.figure_label')} value="12" />
        </div>
      )}
    />
  );
}
