import { useRef, useState, type ReactNode } from 'react';
import { FAMILIES } from '/js/family-themes.js';
import { DEFAULT_ICONS, KIND_ICONS } from '/js/icons.js';
import { MODULES, functionsOf, isOn, setSwitch } from '/js/modules.js';
import { renderPattern } from '/js/pattern.js';
import { WIDGET_META } from '/js/widget-meta.js';
import { uid } from '/js/core.js';
import { t, text } from '../xo/text';
import { useLook, type Look, type Prefs } from '../xo/look';
import { useStore } from '../xo/store';
import { GlyphMixer } from '../sx/GlyphMixer';
import {
  Button,
  ColourOrTheme,
  ConfirmDialog,
  Field,
  Icon,
  Input,
  OptionCards,
  RangeDial,
  Segmented,
  Select,
  SortList,
  Textarea,
  Toggle,
  notify,
} from '../ui';
import { FamilyPicker } from './FamilyPicker';
import { FontPicker } from './FontPicker';
import { FormatBuilder } from './FormatBuilder';
import { IconPicker } from './IconPicker';
import { ColourfulMixer, ColoursMixer, FiguresMixer, MessagesMixer, PopoversGlassMixer } from './mixers';
import { WordmarkEditor } from './WordmarkEditor';
import { kvSet, same, type AccDef, type GroupId, type LookItem } from './registry';

const A = (k: string) => t(`appearance.acc.${k}`);

/** Builds the complete list of Appearance items and accordion definitions for the current look. */
export function useAppearanceRegistry() {
  const { L, look, defaults, prefs, canUndo } = useLook();
  useStore((s) => s.version(), []);
  const [pasteCode, setPasteCode] = useState('');
  const [resetConfirm, setResetConfirm] = useState(false);
  const [iconTarget, setIconTarget] = useState<{ key: string; title: string; def: string } | null>(null);
  const iconAnchorRef = useRef<HTMLElement | null>(null);

  const items: LookItem[] = [];
  const accs: Record<string, AccDef> = {};

  const defAcc = (key: string, group: GroupId, title: string, reset?: () => void) => {
    accs[key] = { key, group, title, reset };
  };

  const reg = (
    group: GroupId,
    acc: string | null,
    label: string,
    node: ReactNode,
    opts: { adv?: boolean; changed?: boolean; sub?: string; id?: string } = {},
  ) => {
    const id = opts.id || `${group}:${acc || '_'}:${items.length}`;
    const accTitle = acc && accs[acc] ? accs[acc].title : '';
    const search = `${label} ${accTitle} ${opts.sub || ''}`.toLowerCase();
    items.push({
      id,
      group,
      acc,
      sub: opts.sub,
      label,
      search,
      adv: !!opts.adv,
      changed: !!opts.changed,
      node,
    });
  };

  const setLook = (patch: Partial<Look>, opts?: { quiet?: boolean; sameStep?: boolean; inPlace?: boolean }) =>
    L.change((_s, l) => { Object.assign(l, patch); }, opts);
  const setPrefs = (patch: Partial<Prefs>, opts?: { quiet?: boolean; sameStep?: boolean; inPlace?: boolean }) =>
    L.change((s) => { Object.assign(s.prefs, patch); }, opts);
  const chg = (k: string) => !same(look[k], defaults[k]);

  const optLabels = (key: string): Record<string, string> => text(`appearance.choices.${key}`) || {};

  const seg = (label: string, key: string, choices?: string[], labels?: Record<string, string>) => {
    const list = choices || L.CHOICES[key] || [];
    const map = labels || optLabels(key);
    return (
      <Segmented
        label={label}
        options={list.map((o) => [o, map[o] || o])}
        value={String(look[key] ?? '')}
        fk={key}
        onChange={(v) => setLook({ [key]: v })}
      />
    );
  };

  const cards = (label: string, key: string, choices?: string[], labels?: Record<string, string>) => {
    const list = choices || L.CHOICES[key] || [];
    const map = labels || optLabels(key);
    return (
      <OptionCards
        label={label}
        cards={list.map((o) => ({ value: o, title: map[o] || o }))}
        value={String(look[key] ?? '')}
        fk={key}
        onChange={(v) => setLook({ [key]: v })}
      />
    );
  };

  const dial = (
    label: string,
    fk: string,
    key: string,
    cfg: { min: number; max: number; step: number; unit?: string; factor?: number },
  ) => (
    <RangeDial
      label={label}
      min={cfg.min}
      max={cfg.max}
      step={cfg.step}
      unit={cfg.unit || ''}
      factor={cfg.factor || 1}
      value={Number(look[key] ?? defaults[key] ?? cfg.min)}
      def={Number(defaults[key] ?? cfg.min)}
      fk={fk}
      onInput={(v) => setLook({ [key]: v }, { quiet: true, sameStep: true })}
      onChange={(v) => setLook({ [key]: v }, { quiet: true, sameStep: false })}
    />
  );

  // =========================================================================
  // 1. Theme and colour
  // =========================================================================
  reg('theme', null, t('appearance.mode'), seg(t('appearance.mode'), 'mode'), { changed: chg('mode') });

  const namedThemes = Object.entries(L.THEMES || {});
  const myThemes: any[] = (L.state as any).myThemes || [];
  reg(
    'theme',
    null,
    t('appearance.colour.theme'),
    <div className="opt">
      <span>{t('appearance.colour.theme')}</span>
      <div className="swatches">
        {namedThemes.map(([id, theme]: [string, any]) => {
          const on = look.theme === id;
          const c = L.colourOf(id as any);
          const style: Record<string, string> = {};
          for (const [k, v] of Object.entries(c || {})) style[`--${k}`] = String(v);
          return (
            <button
              key={id}
              type="button"
              className={`swatch themed${on ? ' on' : ''}`}
              aria-pressed={on}
              data-fk={`theme:${id}`}
              style={style as any}
              onClick={() => setLook({ theme: id, c: { ...c } })}
            >
              <span className="swatch-dot" aria-hidden="true" />
              {theme.name || id}
            </button>
          );
        })}
        {myThemes.map((m) => {
          const id = `my:${m.id}`;
          const on = look.theme === id;
          return (
            <button
              key={id}
              type="button"
              className={`swatch themed${on ? ' on' : ''}`}
              aria-pressed={on}
              data-fk={`theme:${id}`}
              onClick={() =>
                setLook({
                  theme: id,
                  c: { ...m.c },
                  strength: m.strength,
                  colours: JSON.parse(JSON.stringify(m.colours || { light: {}, dark: {} })),
                })
              }
            >
              <span className="swatch-dot" aria-hidden="true" />
              {m.name}
            </button>
          );
        })}
      </div>
    </div>,
    { changed: chg('theme') },
  );

  defAcc('families', 'theme', t('appearance.families.heading'));
  reg(
    'theme',
    'families',
    t('appearance.families.heading'),
    <FamilyPicker
      value={look.theme}
      label={t('appearance.families.heading')}
      fk="theme-fam"
      onPick={(th) => setLook({ theme: th.id, c: { ...th.c } })}
    />,
    { changed: String(look.theme || '').startsWith('fam:') },
  );

  reg(
    'theme',
    null,
    t('appearance.colour.strength'),
    dial(t('appearance.colour.strength'), 'd-strength', 'strength', { min: 0, max: 2, step: 0.05, factor: 100, unit: '%' }),
    { adv: true, changed: chg('strength') },
  );

  defAcc('colourful', 'theme', A('colourful'), () =>
    L.change((_s, l) => {
      l.colourful = defaults.colourful;
      l.cf = JSON.parse(JSON.stringify(defaults.cf));
    }),
  );
  reg(
    'theme',
    'colourful',
    A('colourful'),
    <ColourfulMixer />,
    { changed: look.colourful !== defaults.colourful || !same(look.cf, defaults.cf) },
  );

  defAcc('colours', 'theme', t('appearance.mixers.colours_heading'), () =>
    L.change((_s, l) => { l.colours = { light: {}, dark: {} }; }),
  );
  reg(
    'theme',
    'colours',
    t('appearance.mixers.colours_heading'),
    <ColoursMixer />,
    {
      adv: true,
      changed:
        Object.keys(look.colours?.light || {}).length + Object.keys(look.colours?.dark || {}).length > 0,
    },
  );

  const pat = look.pattern || defaults.pattern;
  const dpat = defaults.pattern;
  const patKinds: Record<string, string> = text('appearance.pattern.kinds') || {};
  defAcc('pattern', 'theme', A('pattern'), () => {
    L.change((_s, l) => { l.pattern = { ...dpat }; });
    renderPattern().catch(() => {});
  });
  reg(
    'theme',
    'pattern',
    t('appearance.pattern.kind'),
    <div className="opt">
      <Field label={t('appearance.pattern.kind')} half>
        <Select
          id="pat-kind"
          data-fk="pat-kind"
          value={pat.kind}
          options={(L.PATTERN_KINDS || ['none', 'auto']).map((k): [string, string] => [k, patKinds[k] || k])}
          onChange={(e) => {
            const kind = e.target.value;
            L.change((_s, l) => {
              l.pattern = { ...l.pattern, kind, seed: l.pattern.seed || uid().slice(0, 8) };
            });
            renderPattern().catch(() => {});
          }}
        />
      </Field>
      {pat.kind !== 'none' ? (
        <>
          <RangeDial
            label={t('appearance.pattern.strength')}
            min={2}
            max={40}
            step={1}
            unit="%"
            value={pat.pct}
            def={dpat.pct}
            fk="d-patpct"
            onInput={(v) => {
              L.change((_s, l) => { l.pattern = { ...l.pattern, pct: v }; }, { quiet: true, sameStep: true });
              renderPattern().catch(() => {});
            }}
            onChange={(v) => {
              L.change((_s, l) => { l.pattern = { ...l.pattern, pct: v }; }, { quiet: true, sameStep: false });
              renderPattern().catch(() => {});
            }}
          />
          <div className="row">
            <Button
              variant="ghost"
              data-fk="pat-shuffle"
              onClick={() => {
                L.change((_s, l) => { l.pattern = { ...l.pattern, seed: uid().slice(0, 8) }; });
                renderPattern().catch(() => {});
              }}
            >
              {t('appearance.pattern.shuffle')}
            </Button>
            {pat.swatch ? (
              <Button
                variant="ghost"
                data-fk="pat-swatch-clear"
                onClick={() => {
                  L.change((_s, l) => { l.pattern = { ...l.pattern, swatch: '', light: '', dark: '' }; });
                  renderPattern().catch(() => {});
                }}
              >
                {t('appearance.pattern.follow_accent')}
              </Button>
            ) : null}
          </div>
          <FamilyPicker
            value={pat.swatch}
            label={t('appearance.pattern.colour')}
            fk="pat-fam"
            onPick={(th) => {
              L.change((_s, l) => {
                l.pattern = { ...l.pattern, swatch: th.id, light: th.swatch, dark: th.dark };
              });
              renderPattern().catch(() => {});
            }}
          />
        </>
      ) : null}
    </div>,
    { adv: true, changed: pat.kind !== dpat.kind || !!pat.swatch || pat.pct !== dpat.pct },
  );

  // Scheduled looks
  const scheduled = L.state.scheduled || [];
  defAcc('scheduled', 'theme', A('scheduled'));
  reg(
    'theme',
    'scheduled',
    A('scheduled'),
    <div className="opt">
      <p className="hint">{t('appearance.scheduled.note')}</p>
      {scheduled.map((it) => (
        <div key={it.id} className="sched-row" data-sched={it.id}>
          <Toggle
            label={`${it.name} (${it.from} - ${it.to})`}
            checked={it.on}
            data-fk={`sched-on:${it.id}`}
            onChange={(on) =>
              L.change((s) => {
                const row = s.scheduled.find((x: any) => x.id === it.id);
                if (row) row.on = on;
              })
            }
          />
          <div className="row">
            <Button
              variant={L.editing === it.id ? 'primary' : 'ghost'}
              data-fk={`sched-edit:${it.id}`}
              onClick={() => L.setEditing(L.editing === it.id ? null : it.id)}
            >
              {L.editing === it.id ? t('appearance.stop_editing') : t('appearance.scheduled.edit')}
            </Button>
            <Button
              variant="danger"
              data-fk={`sched-del:${it.id}`}
              onClick={() => {
                if (L.editing === it.id) L.setEditing(null);
                L.change((s) => {
                  s.scheduled = s.scheduled.filter((x: any) => x.id !== it.id);
                });
              }}
            >
              {t('common.delete')}
            </Button>
          </div>
        </div>
      ))}
      <Button
        variant="ghost"
        data-fk="sched-add"
        onClick={() => {
          const id = uid().slice(0, 8);
          L.change((s) => {
            s.scheduled.push({
              id,
              name: t('appearance.scheduled.default_name'),
              from: '20:00',
              to: '06:00',
              on: true,
              look: JSON.parse(JSON.stringify(look)),
            });
          });
          L.setEditing(id);
        }}
      >
        {t('appearance.scheduled.add')}
      </Button>
    </div>,
    { adv: true, changed: scheduled.length > 0 },
  );

  // =========================================================================
  // 2. Text
  // =========================================================================
  const curPreset = L.presetOf ? L.presetOf(look) : 'custom';
  const dispNames: Record<string, string> = text('appearance.display') || {};
  const presetOpts: [string, string][] = Object.keys(L.SIZE_PRESETS || {}).map((k) => [k, dispNames[k] || k]);
  if (curPreset === 'custom') presetOpts.push(['custom', dispNames.custom || 'Custom']);

  reg(
    'text',
    null,
    t('appearance.display.size'),
    <div className="opt">
      <Segmented
        label={t('appearance.display.size')}
        options={presetOpts}
        value={curPreset}
        fk="size"
        onChange={(v) => {
          if (v !== 'custom' && L.SIZE_PRESETS[v]) setLook(L.SIZE_PRESETS[v]);
        }}
      />
      <p className="hint">{t('appearance.display.size_hint')}</p>
    </div>,
    { changed: curPreset !== 'medium' && curPreset !== 'default' },
  );

  reg(
    'text',
    null,
    t('appearance.type.size'),
    <RangeDial
      label={t('appearance.type.size')}
      min={12}
      max={24}
      step={0.5}
      unit="px"
      value={look.base ?? 16}
      def={16}
      fk="d-base"
      onInput={(v) => setLook({ base: v === 16 ? null : v }, { quiet: true, sameStep: true })}
      onChange={(v) => setLook({ base: v === 16 ? null : v }, { quiet: true, sameStep: false })}
    />,
    { changed: look.base !== null },
  );

  reg(
    'text',
    null,
    t('appearance.text_styles.cols.line'),
    dial(t('appearance.text_styles.cols.line'), 'd-lh', 'lhMul', { min: 0.85, max: 1.5, step: 0.05 }),
    { adv: true, changed: chg('lhMul') },
  );
  reg(
    'text',
    null,
    t('appearance.text_styles.cols.weight'),
    dial(t('appearance.text_styles.cols.weight'), 'd-wshift', 'wShift', { min: -200, max: 200, step: 50 }),
    { adv: true, changed: chg('wShift') },
  );
  reg(
    'text',
    null,
    t('appearance.text_styles.cols.letter'),
    dial(t('appearance.text_styles.cols.letter'), 'd-lsshift', 'lsShift', { min: -0.05, max: 0.15, step: 0.01, unit: 'em' }),
    { adv: true, changed: chg('lsShift') },
  );

  const fontSlots: [string, string, string][] = [
    ['body', t('appearance.type.body'), 'sans'],
    ['head', t('appearance.type.headings'), ''],
    ['sub', t('appearance.type.subheadings'), ''],
    ['num', t('appearance.type.numerals'), ''],
    ['mono', t('appearance.type.code'), 'mono'],
  ];
  defAcc('fonts', 'text', A('fonts'), () =>
    setLook({ body: defaults.body, head: defaults.head, sub: defaults.sub, num: defaults.num, mono: defaults.mono, axes: {} }),
  );
  fontSlots.forEach(([field, lbl, defaultCat]) => {
    reg('text', 'fonts', lbl, <FontPicker field={field} label={lbl} defaultCat={defaultCat} />, {
      sub: lbl,
      changed: chg(field),
    });
  });

  const roleNames: Record<string, string> = text('appearance.text_styles.roles') || {};
  defAcc('type_sizes', 'text', A('type'), () => setLook({ fs: {} }));
  (L.TYPE_GROUPS || []).forEach(([grp, roles]) => {
    roles.forEach((role) => {
      const [min, max] = (L.TYPE_RANGE && L.TYPE_RANGE[role]) || [10, 48];
      const val = look.fs?.[role] ?? Math.round((min + max) / 3);
      reg(
        'text',
        'type_sizes',
        roleNames[role] || role,
        <RangeDial
          label={roleNames[role] || role}
          min={min}
          max={max}
          step={0.5}
          unit="px"
          value={val}
          def={Math.round((min + max) / 3)}
          fk={`d-fs-${role}`}
          onInput={(v) => L.change((_s, l) => { l.fs = { ...l.fs, [role]: v }; }, { quiet: true, sameStep: true })}
          onChange={(v) => L.change((_s, l) => { l.fs = { ...l.fs, [role]: v }; }, { quiet: true, sameStep: false })}
        />,
        { sub: t(`appearance.text_styles.groups.${grp}`), adv: true, changed: look.fs?.[role] !== undefined },
      );
    });
  });

  const dateLineKeys = ['today', 'diary', 'due', 'mark'] as const;
  defAcc('date_lines', 'text', A('dates'), () =>
    setPrefs({ dateLines: { today: '', diary: '', due: '', mark: '' } }),
  );
  dateLineKeys.forEach((k) => {
    const cur = prefs.dateLines?.[k] || '';
    const rows = cur ? cur.split('\n') : [''];
    reg(
      'text',
      'date_lines',
      t(`appearance.dates.${k}`),
      <FormatBuilder
        rows={rows}
        max={4}
        onChange={(next) =>
          setPrefs({ dateLines: { ...prefs.dateLines, [k]: next.join('\n').trim() } })
        }
      />,
      { sub: t(`appearance.dates.${k}`), adv: true, changed: !!cur },
    );
  });

  // =========================================================================
  // 3. Layout
  // =========================================================================
  reg('layout', null, t('appearance.display.spacing'), dial(t('appearance.display.spacing'), 'd-space', 'space', { min: 0.5, max: 1.8, step: 0.05 }), { changed: chg('space') });
  reg('layout', null, t('appearance.display.chrome'), dial(t('appearance.display.chrome'), 'd-chrome', 'chrome', { min: 0.75, max: 1.5, step: 0.05 }), { changed: chg('chrome') });
  reg('layout', null, t('appearance.display.zoom'), dial(t('appearance.display.zoom'), 'd-zoom', 'zoom', { min: 75, max: 140, step: 5, unit: '%' }), { adv: true, changed: chg('zoom') });
  reg('layout', null, t('appearance.shape.corners'), cards(t('appearance.shape.corners'), 'corners'), { changed: chg('corners') });
  reg('layout', null, t('appearance.display.spacing'), seg(t('appearance.display.spacing'), 'density'), { changed: chg('density') });
  reg('layout', null, t('appearance.shape.rule'), seg(t('appearance.shape.rule'), 'rule'), { adv: true, changed: chg('rule') });
  reg('layout', null, t('appearance.layout.dayline'), seg(t('appearance.layout.dayline'), 'dayline'), { changed: chg('dayline') });
  reg('layout', null, t('appearance.layout.line'), seg(t('appearance.layout.line'), 'line'), { adv: true, changed: chg('line') });
  reg('layout', null, t('appearance.phone_top.label'), seg(t('appearance.phone_top.label'), 'phoneTop', ['auto', 'show', 'hide'], {
    auto: t('appearance.phone_top.auto'),
    show: t('appearance.phone_top.show'),
    hide: t('appearance.phone_top.hide'),
  }), { adv: true, changed: chg('phoneTop') });
  reg('layout', null, t('appearance.form_at.label'), seg(t('appearance.form_at.label'), 'formAt'), { adv: true, changed: chg('formAt') });

  defAcc('buttons', 'layout', t('appearance.buttons.heading'), () => setLook({ btnPad: defaults.btnPad, btnH: defaults.btnH, btnGap: defaults.btnGap }));
  reg('layout', 'buttons', t('appearance.buttons.pad'), dial(t('appearance.buttons.pad'), 'd-btnpad', 'btnPad', { min: 0.5, max: 2, step: 0.05 }), { adv: true, changed: chg('btnPad') });
  reg('layout', 'buttons', t('appearance.buttons.height'), dial(t('appearance.buttons.height'), 'd-btnh', 'btnH', { min: 1.8, max: 4, step: 0.1, unit: 'rem' }), { adv: true, changed: chg('btnH') });
  reg('layout', 'buttons', t('appearance.buttons.gap'), dial(t('appearance.buttons.gap'), 'd-btngap', 'btnGap', { min: 0.25, max: 2.5, step: 0.05 }), { adv: true, changed: chg('btnGap') });

  defAcc('chips', 'layout', A('chips'), () => setLook({ chips: { ...defaults.chips } }));
  reg(
    'layout',
    'chips',
    t('appearance.chips.style'),
    <div className="opt">
      <Segmented
        label={t('appearance.chips.style')}
        options={(L.CHIP_STYLES || ['soft', 'dot', 'underline', 'pill']).map((o) => [o, t(`appearance.chips.style_${o}`)])}
        value={look.chips?.style || 'soft'}
        fk="chip-style"
        onChange={(v) => L.change((_s, l) => { l.chips = { ...l.chips, style: v }; })}
      />
      <Toggle
        label={t('appearance.chips.colour')}
        checked={!!look.chips?.colour}
        data-fk="chip-colour"
        onChange={(on) => L.change((_s, l) => { l.chips = { ...l.chips, colour: on }; })}
      />
    </div>,
    { adv: true, changed: !same(look.chips, defaults.chips) },
  );

  defAcc('widgets', 'layout', A('canvas_widgets'), () =>
    setLook({
      wChrome: defaults.wChrome,
      wHead: defaults.wHead,
      wTitleFont: defaults.wTitleFont,
      wInner: defaults.wInner,
      cvNav: defaults.cvNav,
      wScale: defaults.wScale,
      wGap: defaults.wGap,
    }),
  );
  reg('layout', 'widgets', t('appearance.widgets_look.chrome'), seg(t('appearance.widgets_look.chrome'), 'wChrome'), { adv: true, changed: chg('wChrome') });
  reg('layout', 'widgets', t('appearance.widgets_look.head'), seg(t('appearance.widgets_look.head'), 'wHead'), { adv: true, changed: chg('wHead') });
  reg('layout', 'widgets', t('appearance.widgets_look.title_font'), seg(t('appearance.widgets_look.title_font'), 'wTitleFont'), { adv: true, changed: chg('wTitleFont') });
  reg('layout', 'widgets', t('appearance.widgets_look.scale'), dial(t('appearance.widgets_look.scale'), 'd-wscale', 'wScale', { min: 70, max: 140, step: 5, unit: '%' }), { adv: true, changed: chg('wScale') });
  reg('layout', 'widgets', t('appearance.widgets_look.gap'), dial(t('appearance.widgets_look.gap'), 'd-wgap', 'wGap', { min: 0, max: 32, step: 2, unit: 'px' }), { adv: true, changed: chg('wGap') });

  // =========================================================================
  // 4. Effects (Popovers+Glass Mixer, Messages Mixer, Figures Mixer, GlyphMixer)
  // =========================================================================
  reg('effects', null, t('appearance.motion.label'), seg(t('appearance.motion.label'), 'motion'), { changed: chg('motion') });

  defAcc('sx', 'effects', t('appearance.sx.heading'), () => L.change((_s, l) => { l.sx = {}; }));
  reg(
    'effects',
    'sx',
    t('appearance.sx.heading'),
    <div className="opt">
      <p className="hint">{t('appearance.sx.hint')}</p>
      <GlyphMixer />
    </div>,
    { changed: Object.keys(look.sx || {}).length > 0 },
  );

  defAcc('popovers', 'effects', A('popovers'), () =>
    L.change((_s, l) => {
      l.pop = { ...defaults.pop };
      l.dlg = { ...defaults.dlg };
      l.glassAlpha = defaults.glassAlpha;
      l.glassBlur = defaults.glassBlur;
    }),
  );
  reg(
    'effects',
    'popovers',
    A('popovers'),
    <PopoversGlassMixer />,
    {
      adv: true,
      changed:
        !same(look.pop, defaults.pop) ||
        !same(look.dlg, defaults.dlg) ||
        look.glassAlpha !== defaults.glassAlpha ||
        look.glassBlur !== defaults.glassBlur,
    },
  );

  defAcc('messages', 'effects', A('messages'), () =>
    L.change((s, l) => {
      l.toast = JSON.parse(JSON.stringify(defaults.toast));
      s.prefs.toastAt = 'bottom-center';
    }),
  );
  reg(
    'effects',
    'messages',
    A('messages'),
    <MessagesMixer />,
    { changed: !same(look.toast, defaults.toast) || prefs.toastAt !== 'bottom-center' },
  );

  defAcc('figures', 'effects', A('figures'), () =>
    L.change((_s, l) => {
      l.figure = defaults.figure;
      l.fig = { ...defaults.fig };
    }),
  );
  reg(
    'effects',
    'figures',
    A('figures'),
    <FiguresMixer />,
    { adv: true, changed: chg('figure') || !same(look.fig, defaults.fig) },
  );

  reg(
    'effects',
    null,
    t('appearance.tips.label'),
    <div className="opt">
      <Segmented
        label={t('appearance.tips.label')}
        options={[['rich', t('appearance.tips.rich')], ['plain', t('appearance.tips.plain')]]}
        value={prefs.tips}
        fk="p-tips"
        onChange={(v) => setPrefs({ tips: v })}
      />
      <p className="hint">{t('appearance.tips.hint')}</p>
    </div>,
    { adv: true, changed: prefs.tips !== 'rich' },
  );
  reg(
    'effects',
    null,
    t('appearance.tips.gap'),
    <RangeDial
      label={t('appearance.tips.gap')}
      min={0}
      max={384}
      step={2}
      unit="px"
      value={prefs.tipGap}
      def={16}
      fk="d-tipgap"
      onInput={(v) => setPrefs({ tipGap: v }, { quiet: true, sameStep: true })}
      onChange={(v) => setPrefs({ tipGap: v }, { quiet: true, sameStep: false })}
    />,
    { changed: prefs.tipGap !== 16 },
  );
  reg(
    'effects',
    null,
    t('appearance.tips.delay'),
    <RangeDial
      label={t('appearance.tips.delay')}
      min={0}
      max={3000}
      step={50}
      unit="ms"
      value={prefs.tipDelay}
      def={450}
      fk="d-tipdelay"
      onInput={(v) => setPrefs({ tipDelay: v }, { quiet: true, sameStep: true })}
      onChange={(v) => setPrefs({ tipDelay: v }, { quiet: true, sameStep: false })}
    />,
    { adv: true, changed: prefs.tipDelay !== 450 },
  );
  reg(
    'effects',
    null,
    t('appearance.menu_by_use'),
    <Toggle
      label={t('appearance.menu_by_use')}
      checked={!!prefs.menuByUse}
      data-fk="p-menubyuse"
      onChange={(on) => setPrefs({ menuByUse: on }, { inPlace: true })}
    />,
    { adv: true, changed: !prefs.menuByUse },
  );

  // =========================================================================
  // 5. Modules
  // =========================================================================
  const moduleNames: Record<string, string> = text('app.nav') || {};
  const moreSub: Record<string, string> = text('app.more_sub') || {};
  const fnNames: Record<string, { name: string; hint: string }> = text('appearance.modules.functions') || {};

  reg('modules', null, t('appearance.modules.hint'), <p className="hint">{t('appearance.modules.hint')}</p>);
  MODULES.forEach((m: any) => {
    const fns: string[] = functionsOf(m.id);
    reg(
      'modules',
      null,
      moduleNames[m.id] || m.id,
      <div className="opt">
        <Toggle
          label={moduleNames[m.id] || m.id}
          checked={isOn(m.id)}
          disabled={!!m.core}
          data-fk={`mod:${m.id}`}
          onChange={(on) => setSwitch(m.id, on).catch((err: Error) => notify(err.message, { kind: 'bad' }))}
        />
        <p className="hint">{m.core ? t('appearance.modules.core') : moreSub[m.id]}</p>
        {fns.length > 0 ? (
          <ul className="mod-fns">
            {fns.map((id) => (
              <li key={id}>
                <Toggle
                  label={fnNames[id]?.name || id}
                  checked={isOn(id)}
                  disabled={!isOn(m.id)}
                  data-fk={`mod:${id}`}
                  onChange={(on) => setSwitch(id, on).catch((err: Error) => notify(err.message, { kind: 'bad' }))}
                />
                {fnNames[id]?.hint ? <p className="hint">{fnNames[id].hint}</p> : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>,
      { changed: !isOn(m.id) || fns.some((id) => !isOn(id)) },
    );
  });

  reg(
    'modules',
    null,
    t('appearance.modules.tint'),
    <div className="opt">
      <Toggle
        label={t('appearance.modules.tint')}
        checked={!!prefs.conceptNav}
        data-fk="p-conceptnav"
        onChange={(on) => setPrefs({ conceptNav: on })}
      />
      <p className="hint">{t('appearance.modules.tint_hint')}</p>
    </div>,
    { changed: !prefs.conceptNav },
  );
  reg(
    'modules',
    null,
    t('appearance.modules.today_colour'),
    <div className="opt">
      {seg(t('appearance.modules.today_colour'), 'todayColour')}
      <p className="hint">{t('appearance.modules.today_colour_hint')}</p>
    </div>,
    { changed: chg('todayColour') },
  );

  const conceptTokens = MODULES.map((m: any) => `concept-${m.id}`);
  defAcc('concepts', 'modules', A('concepts'), () =>
    L.change((_s, l) => {
      conceptTokens.forEach((k) => {
        delete l.colours.light[k];
        delete l.colours.dark[k];
      });
    }),
  );
  MODULES.forEach((m: any) => {
    const tok = `concept-${m.id}`;
    const lbl = `${t('appearance.modules.colour')}: ${moduleNames[m.id] || m.id}`;
    reg(
      'modules',
      'concepts',
      lbl,
      <div className="opt">
        <span>{lbl}</span>
        <div className="row">
          <ColourOrTheme
            label={`${lbl} (${t('appearance.colours.light')})`}
            value={look.colours?.light?.[tok] || ''}
            fallback="#4f6d5a"
            fk={`c-light-${tok}`}
            clearLabel={t('common.mixer.use_theme')}
            onChange={(v) => L.change((_s, l) => { l.colours.light[tok] = v; }, { inPlace: true })}
            onClear={() => L.change((_s, l) => { delete l.colours.light[tok]; }, { inPlace: true })}
          />
          <ColourOrTheme
            label={`${lbl} (${t('appearance.colours.dark')})`}
            value={look.colours?.dark?.[tok] || ''}
            fallback="#8ab89c"
            fk={`c-dark-${tok}`}
            clearLabel={t('common.mixer.use_theme')}
            onChange={(v) => L.change((_s, l) => { l.colours.dark[tok] = v; }, { inPlace: true })}
            onClear={() => L.change((_s, l) => { delete l.colours.dark[tok]; }, { inPlace: true })}
          />
        </div>
      </div>,
      { adv: true, changed: !!(look.colours?.light?.[tok] || look.colours?.dark?.[tok]) },
    );
  });

  // =========================================================================
  // 6. Screens (Kit shows XO and Ribbon only in XOR)
  // =========================================================================
  reg(
    'screens',
    null,
    t('appearance.kit.label'),
    <div className="opt">
      {cards(t('appearance.kit.label'), 'kit', ['xo', 'ribbon'], {
        xo: t('appearance.kit.xo'),
        ribbon: t('appearance.kit.ribbon'),
      })}
      <p className="hint">{t('appearance.kit.hint_xor')}</p>
    </div>,
    { changed: look.kit === 'ribbon' },
  );

  reg(
    'screens',
    null,
    t('appearance.layout2.label'),
    <div className="opt">
      {cards(t('appearance.layout2.label'), 'layout2', ['on', 'off'], {
        on: t('appearance.layout2.on'),
        off: t('appearance.layout2.off'),
      })}
      <p className="hint">{t('appearance.layout2.hint')}</p>
    </div>,
    { changed: chg('layout2') },
  );

  reg(
    'screens',
    null,
    t('appearance.behaviour.clock'),
    <Segmented
      label={t('appearance.behaviour.clock')}
      options={[['12', t('appearance.behaviour.clock_12')], ['24', t('appearance.behaviour.clock_24')]]}
      value={prefs.clock24 ? '24' : '12'}
      fk="clock"
      onChange={(v) => {
        setPrefs({ clock24: v === '24' });
        kvSet('clock24', v === '24').catch(() => {});
      }}
    />,
    { changed: !!prefs.clock24 },
  );

  const startLabels: Record<string, string> = text('appearance.behaviour.start_choices') || {};
  reg(
    'screens',
    null,
    t('appearance.behaviour.start'),
    <div className="opt">
      <Segmented
        label={t('appearance.behaviour.start')}
        options={(L.START_CHOICES || ['auto', 'canvas', 'today']).map((o) => [o, startLabels[o] || o])}
        value={prefs.start}
        fk="start"
        onChange={(v) => setPrefs({ start: v })}
      />
      <p className="hint">{t('appearance.behaviour.start_hint')}</p>
    </div>,
    { changed: prefs.start !== 'auto' },
  );

  reg(
    'screens',
    null,
    t('appearance.behaviour.header_title'),
    <Field label={t('appearance.behaviour.header_title')} half>
      <Input
        id="p-title"
        type="text"
        maxLength={24}
        value={prefs.title}
        data-fk="p-title"
        onChange={(e) => setPrefs({ title: e.target.value })}
      />
    </Field>,
    { changed: prefs.title !== 'XO' },
  );

  reg(
    'screens',
    null,
    t('appearance.behaviour.call_me'),
    <Field label={t('appearance.behaviour.call_me')} hint={t('appearance.behaviour.call_me_hint')} half>
      <Input
        id="p-call"
        type="text"
        maxLength={30}
        value={prefs.callMe}
        placeholder={t('appearance.behaviour.call_me_placeholder')}
        data-fk="p-call"
        onChange={(e) => setPrefs({ callMe: e.target.value })}
      />
    </Field>,
    { changed: prefs.callMe !== 'Peej' },
  );

  defAcc('wordmark', 'screens', A('wordmark'), () =>
    L.change((_s, l) => { l.mark = JSON.parse(JSON.stringify(defaults.mark)); }),
  );
  reg('screens', 'wordmark', t('appearance.mark.editor'), <WordmarkEditor />, {
    changed: !same(look.mark, defaults.mark),
  });

  // Bottom tabs
  const defTabs = ['today', 'diary', 'tasks', 'obligations'];
  defAcc('bottom_tabs', 'screens', A('bottom_tabs'), () => setPrefs({ tabs: defTabs.slice() }));
  (prefs.tabs || defTabs).forEach((tab, i) => {
    const lbl = t('appearance.behaviour.position', { n: i + 1 });
    reg(
      'screens',
      'bottom_tabs',
      lbl,
      <Field label={lbl} half>
        <Select
          id={`tab-${i}`}
          data-fk={`tab-${i}`}
          value={tab}
          options={(L.SECTIONS || []).map((sec): [string, string] => [sec, moduleNames[sec] || sec])}
          onChange={(e) => {
            const val = e.target.value;
            L.change((s) => {
              const next = s.prefs.tabs.slice();
              const j = next.indexOf(val);
              if (j >= 0) next[j] = next[i];
              next[i] = val;
              s.prefs.tabs = next;
            });
          }}
        />
      </Field>,
      { adv: true, changed: tab !== defTabs[i] },
    );
  });

  // Side bar order
  const navKeys = Object.keys(moduleNames).filter((k) => (L.SECTIONS || []).includes(k) && isOn(k));
  const navOrder = prefs.nav?.order || [];
  const navHidden = prefs.nav?.hidden || [];
  const navList = [...navOrder.filter((k) => navKeys.includes(k)), ...navKeys.filter((k) => !navOrder.includes(k))];
  defAcc('side_bar', 'screens', A('side_bar'), () => setPrefs({ nav: { order: [], hidden: [] } }));
  reg(
    'screens',
    'side_bar',
    A('side_bar'),
    <div className="look-tools">
      <p className="hint">{t('appearance.side_bar.hint')}</p>
      <SortList
        items={navList}
        label={A('side_bar')}
        fk="nav-sort"
        render={(k) => (
          <div className="nav-row">
            <Icon value={prefs.icons?.[k] || DEFAULT_ICONS[k]} />
            <Toggle
              label={moduleNames[k] || k}
              checked={!navHidden.includes(k)}
              disabled={k === 'appearance'}
              data-fk={`nav:${k}`}
              onChange={(on) =>
                L.change((s) => {
                  s.prefs.nav.hidden = on
                    ? s.prefs.nav.hidden.filter((x: string) => x !== k)
                    : [...s.prefs.nav.hidden, k];
                })
              }
            />
          </div>
        )}
        onMove={(_from, _to, list) =>
          L.change((s) => {
            s.prefs.nav.order = list.concat(s.prefs.nav.order.filter((k: string) => !list.includes(k)));
          })
        }
      />
    </div>,
    { changed: navOrder.length > 0 || navHidden.length > 0 },
  );

  // Icons
  const openIconPick = (e: React.MouseEvent<HTMLButtonElement>, key: string, title: string, def: string) => {
    iconAnchorRef.current = e.currentTarget;
    setIconTarget({ key, title, def });
  };
  const blockNames: Record<string, string> = text('appearance.blocks') || {};
  const kindNames: Record<string, string> = text('appearance.icons.kind_names') || {};
  defAcc('icons', 'screens', A('icons'), () =>
    L.change((s, l) => {
      s.prefs.icons = {};
      s.prefs.navIcons = true;
      s.prefs.kindIcons = true;
      l.icoStroke = defaults.icoStroke;
    }),
  );
  reg(
    'screens',
    'icons',
    t('appearance.icons.show'),
    <div className="opt">
      <Toggle
        label={t('appearance.icons.show')}
        checked={!!prefs.navIcons}
        data-fk="p-navicons"
        onChange={(on) => setPrefs({ navIcons: on })}
      />
      <p className="hint">{t('appearance.icons.hint')}</p>
    </div>,
    { changed: !prefs.navIcons },
  );
  reg(
    'screens',
    'icons',
    t('appearance.icons.kinds_show'),
    <Toggle
      label={t('appearance.icons.kinds_show')}
      checked={!!prefs.kindIcons}
      data-fk="p-kindicons"
      onChange={(on) => setPrefs({ kindIcons: on })}
    />,
    { changed: !prefs.kindIcons },
  );
  reg(
    'screens',
    'icons',
    t('appearance.icons.stroke'),
    dial(t('appearance.icons.stroke'), 'd-icostroke', 'icoStroke', { min: 1, max: 10, step: 0.25 }),
    { changed: chg('icoStroke') },
  );
  reg(
    'screens',
    'icons',
    A('icons'),
    <ul className="icon-list">
      {[...(L.SECTIONS || []), 'more'].map((k) => {
        const name = k === 'more' ? t('app.more') : moduleNames[k] || k;
        const def = DEFAULT_ICONS[k] || 'tabler/circle';
        return (
          <li key={k}>
            <button
              type="button"
              className="icon-pick"
              data-fk={`icon-${k}`}
              aria-label={t('appearance.icons.change', { name })}
              onClick={(e) => openIconPick(e, k, name, def)}
            >
              <Icon value={prefs.icons?.[k] || def} />
              <span>{name}</span>
            </button>
          </li>
        );
      })}
    </ul>,
    { changed: Object.keys(prefs.icons || {}).some((k) => !k.includes(':')) },
  );

  const iconGroups: [string, { key: string; name: string; def: string }[], string][] = [
    ['widgets', WIDGET_META.map((w) => ({ key: `w:${w.id}`, name: t(w.title), def: w.icon })), 'w:'],
    [
      'kinds',
      Object.keys(KIND_ICONS)
        .filter((k) => !k.startsWith('block_'))
        .map((k) => ({ key: `k:${k}`, name: kindNames[k] || k, def: KIND_ICONS[k] })),
      'k:',
    ],
    [
      'blocks',
      Object.keys(KIND_ICONS)
        .filter((k) => k.startsWith('block_'))
        .map((k) => ({ key: `k:${k}`, name: blockNames[k.slice(6)] || k, def: KIND_ICONS[k] })),
      'k:block_',
    ],
  ];
  iconGroups.forEach(([grp, rows, pre]) => {
    reg(
      'screens',
      'icons',
      t(`appearance.icons.${grp}`),
      <div className="opt">
        <h4>{t(`appearance.icons.${grp}`)}</h4>
        <ul className="icon-list">
          {rows.map((r) => (
            <li key={r.key}>
              <button
                type="button"
                className="icon-pick"
                data-fk={`icon-${r.key.replace(':', '-')}`}
                aria-label={t('appearance.icons.change', { name: r.name })}
                onClick={(e) => openIconPick(e, r.key, r.name, r.def)}
              >
                <Icon value={prefs.icons?.[r.key] || r.def} />
                <span>{r.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>,
      {
        adv: true,
        changed: Object.keys(prefs.icons || {}).some((k) =>
          grp === 'blocks' ? k.startsWith('k:block_') : grp === 'kinds' ? k.startsWith('k:') && !k.startsWith('k:block_') : k.startsWith(pre),
        ),
      },
    );
  });

  // Today blocks & quick actions
  defAcc('blocks', 'screens', A('blocks'), () =>
    setPrefs({ blocks: L.BLOCKS.slice(), hidden: [], launch: L.LAUNCH_DEFAULT.slice() }),
  );
  reg(
    'screens',
    'blocks',
    A('blocks'),
    <div className="look-tools">
      <p className="hint">{t('appearance.behaviour.blocks_hint')}</p>
      <SortList
        items={(prefs.blocks || L.BLOCKS) as string[]}
        label={A('blocks')}
        render={(k: string) =>
          k === 'line' ? (
            <Toggle
              label={blockNames[k] || k}
              checked={look.line !== 'hidden'}
              disabled
              aria-label={t('appearance.behaviour.line_aria')}
              onChange={() => {}}
            />
          ) : (
            <Toggle
              label={blockNames[k] || k}
              checked={isOn(`today.${k}`) && !(prefs.hidden || []).includes(k)}
              disabled={!isOn(`today.${k}`)}
              data-fk={`blk:${k}`}
              onChange={(on) =>
                L.change((s) => {
                  s.prefs.hidden = on
                    ? s.prefs.hidden.filter((x: string) => x !== k)
                    : [...s.prefs.hidden, k];
                })
              }
            />
          )
        }
        onMove={(_from, _to, list) => setPrefs({ blocks: list })}
      />
    </div>,
    { adv: true, changed: !same(prefs.blocks, L.BLOCKS) || (prefs.hidden || []).length > 0 },
  );

  const launchNames: Record<string, string> = text('today.launch') || {};
  const launchPrefs: string[] = Array.isArray(prefs.launch) ? prefs.launch : [];
  const launchOrder: string[] = [...launchPrefs, ...(L.LAUNCH || []).filter((k) => !launchPrefs.includes(k))];
  reg(
    'screens',
    'blocks',
    t('appearance.launch.heading'),
    <div className="look-tools">
      <p className="hint">{t('appearance.launch.hint')}</p>
      <SortList
        items={launchOrder}
        label={t('appearance.launch.heading')}
        fk="launch-sort"
        render={(k: string) => (
          <Toggle
            label={launchNames[k] || k}
            checked={launchPrefs.includes(k)}
            data-fk={`launch:${k}`}
            onChange={(on) =>
              L.change((s) => {
                const keep = on ? [...s.prefs.launch, k] : s.prefs.launch.filter((x: string) => x !== k);
                s.prefs.launch = launchOrder.filter((x) => keep.includes(x));
              })
            }
          />
        )}
        onMove={(_from, _to, list) =>
          L.change((s) => {
            s.prefs.launch = list.filter((k) => s.prefs.launch.includes(k));
          })
        }
      />
    </div>,
    { adv: true, changed: !same(prefs.launch, L.LAUNCH_DEFAULT) },
  );

  defAcc('identity', 'screens', t('appearance.identity.heading'), () =>
    L.change((_s, l) => { l.identOn = { ...defaults.identOn }; }),
  );
  (['head', 'blocks', 'widgets'] as const).forEach((k) => {
    reg(
      'screens',
      'identity',
      t(`appearance.identity.${k}`),
      <Toggle
        label={t(`appearance.identity.${k}`)}
        checked={!!look.identOn?.[k]}
        data-fk={`ident-${k}`}
        onChange={(on) => L.change((_s, l) => { l.identOn = { ...l.identOn, [k]: on }; })}
      />,
      { changed: look.identOn?.[k] !== defaults.identOn?.[k] },
    );
  });

  // =========================================================================
  // 7. Share and reset
  // =========================================================================
  const code = L.encode(look);
  const runSurprise = () => {
    const fams = FAMILIES.flatMap((f) => f.themes.map(({ id, c }) => ({ id, c })));
    (L.surprise as any)(fams);
  };
  const applyCode = () => {
    const parsed = L.decode(pasteCode);
    if (!parsed) {
      notify(t('appearance.presets.bad_code'), { kind: 'bad' });
      return;
    }
    L.change((_s, l) => { Object.assign(l, parsed); });
    setPasteCode('');
    notify(t('appearance.presets.applied'), { kind: 'done' });
  };

  reg(
    'share',
    null,
    t('appearance.quick.surprise'),
    <div className="opt">
      <div className="row">
        <Button variant="primary" data-fk="surprise" onClick={runSurprise}>
          {t('appearance.quick.surprise')}
        </Button>
        <Button disabled={!canUndo} data-fk="undo-share" onClick={() => L.undo()}>
          {t('appearance.quick.undo')}
        </Button>
      </div>
      <p className="hint">{t('appearance.presets.hint')}</p>
    </div>,
  );
  reg(
    'share',
    null,
    t('appearance.presets.code_heading'),
    <div className="opt">
      <span>{t('appearance.presets.code_heading')}</span>
      <p className="hint">{t('appearance.presets.code_hint')}</p>
      <Textarea
        className="code"
        readOnly
        rows={2}
        aria-label={t('appearance.presets.code_aria')}
        data-fk="look-code"
        value={code}
      />
      <div className="row">
        <Button
          data-fk="copy-code"
          onClick={() =>
            navigator.clipboard
              .writeText(code)
              .then(
                () => notify(t('appearance.presets.copied'), { kind: 'done' }),
                () => notify(t('appearance.presets.copy_failed'), { kind: 'bad' }),
              )
          }
        >
          {t('appearance.presets.copy')}
        </Button>
      </div>
    </div>,
    { adv: true },
  );
  reg(
    'share',
    null,
    t('appearance.presets.paste'),
    <form
      className="quick"
      onSubmit={(e) => {
        e.preventDefault();
        applyCode();
      }}
    >
      <Input
        type="text"
        value={pasteCode}
        placeholder={t('appearance.presets.paste')}
        aria-label={t('appearance.presets.paste')}
        data-fk="paste"
        onChange={(e) => setPasteCode(e.target.value)}
      />
      <Button type="submit" data-fk="apply-code">{t('appearance.presets.apply')}</Button>
    </form>,
    { adv: true },
  );
  reg(
    'share',
    null,
    t('appearance.presets.reset'),
    <div className="row">
      <Button variant="danger" data-fk="reset-all" onClick={() => setResetConfirm(true)}>
        {t('appearance.presets.reset')}
      </Button>
    </div>,
  );

  const overlays = (
    <>
      <IconPicker
        open={!!iconTarget}
        anchor={iconAnchorRef.current}
        value={iconTarget ? prefs.icons?.[iconTarget.key] || '' : ''}
        def={iconTarget?.def || 'tabler/circle'}
        title={iconTarget?.title || ''}
        onPick={(v) => {
          if (!iconTarget) return;
          L.change((s) => {
            if (v) s.prefs.icons[iconTarget.key] = v;
            else delete s.prefs.icons[iconTarget.key];
          });
        }}
        onClose={() => setIconTarget(null)}
      />
      <ConfirmDialog
        open={resetConfirm}
        title={t('appearance.presets.reset')}
        body={t('appearance.reset_all_confirm')}
        confirmLabel={t('appearance.presets.reset')}
        variant="danger"
        onConfirm={() => {
          L.reset();
          kvSet('clock24', false).catch(() => {});
          notify(t('appearance.presets.reset_done'), { kind: 'done' });
          setResetConfirm(false);
        }}
        onClose={() => setResetConfirm(false)}
      />
    </>
  );

  return { items, accs, overlays };
}
