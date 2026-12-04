import { Fragment } from 'react';
import { t } from '../xo/text';
import { useLook } from '../xo/look';
import { Chip, Mixer, type ChangeOpts, type MixAttr, type MixPart, type MixTarget } from '../ui';
import { Sx } from './Sx';

const SHAPE_ICONS: Record<string, string> = {
  circle: 'tabler/circle',
  ring: 'tabler/circle-dot',
  square: 'tabler/square',
  rounded: 'tabler/square-rounded',
  diamond: 'tabler/square-rotated',
  triangle: 'tabler/triangle',
  hexagon: 'tabler/hexagon',
  pill: 'tabler/oval',
  star: 'tabler/star',
  shield: 'tabler/shield',
  none: 'tabler/ban',
};

const UNIT: Record<string, string> = {
  'shape.size': 'rem',
  'shape.corner': 'px',
  'content.opacity': '%',
  'content.weight': 'px',
  'content.scale': '%',
  'fill.opacity': '%',
  'stroke.opacity': '%',
  'stroke.weight': 'px',
  'bg.opacity': '%',
  'bg.blur': 'px',
  'bg.size': '%',
  'fx.opacity': '%',
  'fx.blur': 'px',
  'fx.x': 'px',
  'fx.y': 'px',
};

const CHOICE_NS: Record<string, string> = {
  'shape.kind': 'shapes',
  'content.show': 'show',
  'stroke.dash': 'dash',
  'fx.kind': 'fx',
};

/** Interactive mixer for day line glyphs and icon tiles, backed by look.sx. */
export function GlyphMixer() {
  const { L, look } = useLook();
  const sx: Record<string, Record<string, Record<string, any>>> = look.sx || {};

  const targets: MixTarget[] = L.SX_IDS.map((id) => {
    const [f, k] = id.split(':');
    const group = t(`appearance.sx.groups.${f}`);
    if (!k) {
      return { id, label: t('appearance.sx.all'), name: t(`appearance.sx.all_${f}`), group };
    }
    const kindLabel = t(`appearance.sx.kinds.${k}`);
    return { id, label: kindLabel, name: t('appearance.sx.pick', { family: group, kind: kindLabel }), group };
  });

  const stepText = (k: 'target' | 'part' | 'attr' | 'value') => ({
    title: t(`appearance.sx.steps.${k}.title`),
    hint: t(`appearance.sx.steps.${k}.hint`),
    tip: t(`appearance.sx.steps.${k}.tip`),
  });

  const parts = (target: string | null): MixPart[] => {
    const id = target || L.SX_IDS[0];
    const inh = L.sxInherited(id);
    return L.sxParts(id).map((p) => {
      const attrs: MixAttr[] = Object.entries(L.SX_ATTRS[p]).map(([a, rule]) => {
        const label = t(`appearance.sx.attrs.${p}.${a}`);
        const key = `${p}.${a}`;
        const tip = t(`appearance.sx.attr_tips.${p}.${a}`);
        if (rule.n) {
          const [min, max, step] = rule.n;
          const defVal = inh[p][a] ?? look.icoStroke;
          return { id: a, label, type: 'range', min, max, step, unit: UNIT[key] || '', def: Number(defVal), tip };
        }
        if (rule.hex) {
          return { id: a, label, type: 'colour', tip };
        }
        const ns = CHOICE_NS[key] || 'shapes';
        const options: [string, string, string?][] = (rule.c || []).map((v) => [
          v,
          t(`appearance.sx.${ns}.${v}`),
          key === 'shape.kind' ? SHAPE_ICONS[v] : undefined,
        ]);
        return { id: a, label, type: 'choice', options, tip };
      });
      return { id: p, label: t(`appearance.sx.parts.${p}`), attrs, tip: t(`appearance.sx.part_tips.${p}`) };
    });
  };

  const get = (target: string | null, p: string, a: string) => {
    const id = target || L.SX_IDS[0];
    return L.sxSpec(id)[p][a] ?? look.icoStroke;
  };

  const set = (target: string | null, p: string, a: string, value: unknown, opts: ChangeOpts) => {
    const id = target || L.SX_IDS[0];
    const next = structuredClone(sx);
    next[id] ||= {};
    next[id][p] ||= {};
    next[id][p][a] = p === 'content' && a === 'weight' && value === look.icoStroke ? null : value;
    L.change((_s, l) => { l.sx = next; }, opts);
  };

  const isChanged = (target: string | null, p?: string, a?: string) => {
    const id = target || L.SX_IDS[0];
    const e = sx[id];
    if (a !== undefined && p !== undefined) return e?.[p]?.[a] !== undefined;
    if (p !== undefined) return !!e?.[p];
    return !!e;
  };

  const reset = (target: string | null, p?: string) => {
    const id = target || L.SX_IDS[0];
    const next = structuredClone(sx);
    if (p !== undefined) {
      if (next[id]) delete next[id][p];
    } else {
      delete next[id];
    }
    L.change((_s, l) => { l.sx = next; }, { inPlace: true });
  };

  return (
    <Mixer
      id="sx-day"
      label={t('appearance.sx.heading')}
      targets={targets}
      parts={parts}
      get={get}
      set={set}
      isChanged={isChanged}
      reset={reset}
      guide={{
        intro: t('appearance.sx.steps.intro'),
        steps: {
          target: stepText('target'),
          part: stepText('part'),
          attr: stepText('attr'),
          value: stepText('value'),
        },
        legend: t('appearance.sx.legend'),
        targetChips: false,
      }}
      stage={() => (
        <div className="mx-glyphs">
          <span />
          <span
            className="mx-col-head"
            data-tip-title={t('appearance.sx.groups.line')}
            data-tip={t('appearance.sx.family_tips.line')}
          >
            {t('appearance.sx.groups.line')}
          </span>
          <span
            className="mx-col-head"
            data-tip-title={t('appearance.sx.groups.tile')}
            data-tip={t('appearance.sx.family_tips.tile')}
          >
            {t('appearance.sx.groups.tile')}
          </span>
          <span>{t('appearance.sx.all')}</span>
          {(['line', 'tile'] as const).map((f) => (
            <Chip
              key={f}
              kind="filter"
              className={sx[f] ? 'mx-changed' : undefined}
              aria-label={sx[f] ? t('common.mixer.changed_name', { name: t(`appearance.sx.all_${f}`) }) : undefined}
              data-tip-title={t(`appearance.sx.all_${f}`)}
              data-tip={t('appearance.sx.all_tip')}
              data-mx-target={f}
              data-fk={`mx-sx-day-s-${f}`}
            >
              {t('appearance.sx.all')}
            </Chip>
          ))}
          {Object.entries(L.SX_KINDS).map(([k, spec]) => {
            const kindLabel = t(`appearance.sx.kinds.${k}`);
            const kindTip = t(`appearance.sx.kind_tips.${k}`);
            const pickLabel = (f: 'line' | 'tile') => t('appearance.sx.pick', { family: t(`appearance.sx.groups.${f}`), kind: kindLabel });
            const pickAttrs = (f: 'line' | 'tile') => {
              const label = pickLabel(f);
              const chg = !!sx[`${f}:${k}`];
              return {
                className: chg ? 'mx-pick mx-changed' : 'mx-pick',
                'aria-label': chg ? t('common.mixer.changed_name', { name: label }) : label,
                'data-tip-title': label,
                'data-tip': kindTip,
                'data-mx-target': `${f}:${k}`,
                'data-fk': `mx-sx-day-s-${f}:${k}`,
              };
            };
            return (
              <Fragment key={k}>
                <span className="mx-kind" data-tip-title={kindLabel} data-tip={kindTip}>{kindLabel}</span>
                <button type="button" {...pickAttrs('line')}>
                  <Sx target={`line:${k}`} />
                </button>
                {spec.tile !== false ? (
                  <span data-module={spec.mod}>
                    <button type="button" {...pickAttrs('tile')}>
                      <Sx target={`tile:${k}`} icon={spec.icon[1]} />
                    </button>
                  </span>
                ) : (
                  <span />
                )}
              </Fragment>
            );
          })}
        </div>
      )}
    />
  );
}
