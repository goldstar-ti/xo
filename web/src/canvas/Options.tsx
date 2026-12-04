import { useMemo, useState, type RefObject } from 'react';
import { ColourField, Form, Popover, RangeDial, Select, type FormFieldDef, type FormValues } from '../ui';
import { t, text } from '../xo/text';
import { WIDGETS, WLOOK_CHOICES, cleanWidgetLook, optsFor, typeOf } from './registry';
import type { CanvasApi } from './useCanvas';

const PLAIN = '#808080';

/** The look of one widget in Options: a background with opacity and blur, and four choices that override Appearance (port of lookEditor). */
export function WidgetLookEditor({ value, set }: { value: unknown; set: (v: Record<string, unknown>) => void }) {
  const cur = cleanWidgetLook(value) || {};
  const labels: Record<string, Record<string, string>> = {
    chrome: text('appearance.choices.wChrome'),
    head: text('appearance.choices.wHead'),
    font: text('appearance.choices.wTitleFont'),
    inner: { show: t('canvas.wlook.inner_show'), hide: t('canvas.wlook.inner_hide') },
  };
  const put = (patch: Record<string, unknown>) => set({ ...cur, ...patch });
  return (
    <div className="xo-wlook">
      <div className="xo-look-row">
        <span className="xo-look-name">{t('canvas.wlook.bg')}</span>
        <ColourField value={cur.bg || PLAIN} label={t('canvas.wlook.bg')} data-fk="wlook-bg" onChange={(v) => put({ bg: v })} />
        <button type="button" className="xo-link" data-fk="wlook-bg-reset" onClick={() => put({ bg: '' })}>{t('canvas.theme_colour')}</button>
      </div>
      <RangeDial label={t('canvas.wlook.op')} min={0} max={100} value={cur.op ?? 100} def={100} unit="%" fk="wlook-op" onInput={(v) => put({ op: v })} />
      <RangeDial label={t('canvas.wlook.blur')} min={0} max={120} value={cur.blur ?? 0} def={0} unit="px" fk="wlook-blur" onInput={(v) => put({ blur: v })} />
      {Object.keys(WLOOK_CHOICES).map((k) => (
        <label key={k} className="xo-wlook-sel">
          <span className="xo-look-name">{t(`canvas.wlook.${k}`)}</span>
          <Select
            data-fk={`wlook-${k}`}
            aria-label={t(`canvas.wlook.${k}`)}
            value={cur[k] || ''}
            options={[['', t('canvas.wlook.follow')], ...WLOOK_CHOICES[k].map((v): [string, string] => [v, labels[k][v]])]}
            onChange={(e) => put({ [k]: e.target.value })}
          />
        </label>
      ))}
      <button type="button" className="xo-link" data-fk="wlook-clear" onClick={() => set({})}>{t('canvas.wlook.clear')}</button>
    </div>
  );
}

/** The Options form of one widget (port of openOptions): a Name, one control per option and the widget's own look. Saving is one undo step. */
export function WidgetOptions({ id, api, anchorRef, onClose }: { id: string; api: CanvasApi; anchorRef: RefObject<HTMLElement | null>; onClose: () => void }) {
  const type = typeOf(id);
  const def = WIDGETS[type];
  const stored = api.active.opts[id];
  const shown = useMemo(() => (def.opts || []).filter((o) => !o.hidden), [def]);
  const [values, setValues] = useState<FormValues>(() => ({ title: stored?.title || '', ...optsFor(type, stored), look: stored?.look || {} }));
  const label = (o: (typeof shown)[number]) => t(o.label || `canvas.opts.${type}.${o.k}`);
  const fields: FormFieldDef[] = [
    { name: 'title', label: t('canvas.opt_name'), type: 'text', hint: t('canvas.opt_name_hint') },
    ...shown.map((o): FormFieldDef => (o.type === 'bool'
      ? { name: o.k, label: label(o), type: 'checkbox' }
      : { name: o.k, label: label(o), type: 'select', options: (o.values || []).map((v): [string, string] => [v, t(`canvas.opts.${type}.${o.k}_${v}`)]) })),
    { name: 'look', label: t('canvas.wlook.heading'), type: 'custom', hint: t('canvas.wlook.hint'), render: ({ value, set }) => <WidgetLookEditor value={value} set={set} /> },
  ];
  const submit = async (v: FormValues) => {
    const patch: Record<string, unknown> = { title: String(v.title || ''), look: v.look };
    for (const o of shown) patch[o.k] = v[o.k];
    await api.setOpts(id, patch, 'options');
    onClose();
  };
  return (
    <Popover open wide form title={t('canvas.opt_title', { name: api.nameOf(id) })} anchorRef={anchorRef} onClose={onClose}>
      <Form fields={fields} values={values} onChange={setValues} onSubmit={submit} onCancel={onClose} saveLabel={t('canvas.opt_save')} fk="widget-options" idPrefix="wo" />
    </Popover>
  );
}
