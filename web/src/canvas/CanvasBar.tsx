import { useEffect, useRef, useState } from 'react';
import { DEFAULT_ICONS } from '/js/icons.js';
import { ariaKeys, keyFor } from '/js/keymap.js';
import { moduleOfWidget, widgetOn } from '/js/modules.js';
import { IconPicker } from '../appearance/IconPicker';
import { Button, ColourField, ConfirmDialog, Form, Icon, IconButton, Popover, Segmented, TabStrip, type FormFieldDef, type FormValues } from '../ui';
import { useLook } from '../xo/look';
import { t } from '../xo/text';
import { Helm, type HelmItem } from './Helm';
import { CANVAS_OPEN } from './keys';
import { LayoutCodeField, LayoutsPop } from './Layouts';
import { LOOK_PATTERNS, LOOK_SHOW, cleanLook } from './model';
import { WIDGETS, typeOf } from './registry';
import type { CanvasApi } from './useCanvas';
import { WidgetsPop } from './WidgetsPop';

/** The icon field of the New and Rename forms: a button showing the choice, and the icon popover. */
function IconField({ value, set }: { value: string; set: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={ref} type="button" className="xo-icon-pick" aria-label={t('canvas.icon_button', { label: t('canvas.icon_label'), name: value || t('canvas.icon_none') })} onClick={() => setOpen(true)}>
        {value ? <Icon value={value} /> : t('canvas.icon_none')}
      </button>
      {value ? <Button variant="ghost" onClick={() => set('')}>{t('canvas.icon_clear')}</Button> : null}
      <IconPicker open={open} anchor={ref.current} value={value} def={DEFAULT_ICONS.canvas || 'tabler/layout-grid'} title={t('canvas.icon_label')} onPick={(v) => set(v || '')} onClose={() => setOpen(false)} />
    </>
  );
}

const LOOK_ROWS: [string, string][] = [['iconInk', 'icon_ink'], ['iconBg', 'icon_bg'], ['nameInk', 'name_ink'], ['nameBg', 'name_bg'], ['btnBg', 'btn_bg']];

/** A colour with a link that clears it back to the theme colour (port of colourRow). */
function ColourRow({ value, label, fk, onChange }: { value: string; label: string; fk: string; onChange: (hex: string) => void }) {
  return (
    <div className="xo-look-row">
      <span className="xo-look-name">{label}</span>
      <ColourField value={value || '#808080'} label={label} data-fk={fk} onChange={onChange} />
      <button type="button" className="xo-link" data-fk={`${fk}-reset`} onClick={() => onChange('')}>{t('canvas.theme_colour')}</button>
    </div>
  );
}

/** The New canvas and Canvas settings form: name and icon; Canvas settings adds the look, background, pattern, gaps and layout code, and Delete. */
function CanvasForm({ mode, api, anchorRef, onClose }: { mode: 'new' | 'rename'; api: CanvasApi; anchorRef: React.RefObject<HTMLElement | null>; onClose: () => void }) {
  const [values, setValues] = useState<FormValues>(() => {
    if (mode === 'new') return { title: '', icon: '' };
    const look = cleanLook(api.active.look);
    return {
      title: api.active.title, icon: api.active.icon, show: look.show, pattern: look.pattern, bg: look.bg, float: api.active.float === true,
      look: Object.fromEntries(LOOK_ROWS.map(([k]) => [k, look[k as keyof typeof look]])),
    };
  });
  const [asking, setAsking] = useState(false);
  const fields: FormFieldDef[] = [
    { name: 'title', label: t('canvas.name_label'), type: 'text', required: true },
    { name: 'icon', label: t('canvas.icon_label'), type: 'custom', render: ({ value, set }) => <IconField value={value || ''} set={set} /> },
    ...(mode === 'new' ? [] : [
      { name: 'show', label: t('canvas.show_label'), type: 'select', hint: t('canvas.show_hint'), options: LOOK_SHOW.map((k): [string, string] => [k, t(`canvas.show_${k}`)]) } as FormFieldDef,
      {
        name: 'look', label: t('canvas.look_label'), type: 'custom',
        render: ({ value, set }) => (
          <div className="xo-look-rows">
            {LOOK_ROWS.map(([k, key]) => (
              <ColourRow key={k} value={value?.[k] || ''} label={t(`canvas.${key}`)} fk={`look-${k}`} onChange={(hex) => set({ ...value, [k]: hex })} />
            ))}
          </div>
        ),
      } as FormFieldDef,
      { name: 'bg', label: t('canvas.bg_label'), type: 'custom', render: ({ value, set }) => <ColourRow value={value || ''} label={t('canvas.bg_label')} fk="look-bg" onChange={set} /> } as FormFieldDef,
      { name: 'pattern', label: t('canvas.pattern_label'), type: 'select', options: LOOK_PATTERNS.map((k): [string, string] => [k, t(`canvas.patterns.${k}`)]) } as FormFieldDef,
      { name: 'float', label: t('canvas.float_label'), type: 'checkbox', hint: t('canvas.float_hint') } as FormFieldDef,
      { name: 'code', label: t('canvas.code_label'), type: 'custom', hint: t('canvas.code_hint'), render: () => <LayoutCodeField api={api} onPasted={onClose} /> } as FormFieldDef,
    ]),
  ];
  const submit = async (v: FormValues) => {
    const title = String(v.title || '').trim();
    if (!title) return t('canvas.name_needed');
    if (mode === 'new') await api.newCanvas(title, v.icon || '');
    else await api.updateCanvas({ title, icon: v.icon || '', look: cleanLook({ ...v.look, show: v.show, bg: v.bg, pattern: v.pattern }), float: v.float === true });
    onClose();
  };
  return (
    <>
      <Popover open wide form title={t(mode === 'new' ? 'canvas.new_title' : 'canvas.rename_title')} anchorRef={anchorRef} onClose={onClose}>
        <Form
          fields={fields}
          values={values}
          onChange={setValues}
          onSubmit={submit}
          onCancel={onClose}
          onDelete={mode === 'rename' && api.list.length > 1 ? () => setAsking(true) : undefined}
          saveLabel={t(mode === 'new' ? 'canvas.new_save' : 'common.save')}
          fk={mode === 'new' ? 'canvas-new' : 'canvas-rename'}
          idPrefix="cv"
        />
      </Popover>
      <ConfirmDialog
        open={asking}
        title={t('canvas.card_delete')}
        body={t('canvas.delete_confirm', { name: api.active.title })}
        confirmLabel={t('canvas.card_delete')}
        onConfirm={() => { void api.deleteCanvas(api.activeId); onClose(); }}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

/** The bar over the board: the switcher (helm or tabs) and the canvas tools. */
export function CanvasBar({ api }: { api: CanvasApi }) {
  const { look } = useLook();
  const { phone, list, activeId } = api;
  const [widgets, setWidgets] = useState(false);
  const [layouts, setLayouts] = useState(false);
  const [form, setForm] = useState<'new' | 'rename' | null>(null);
  // Popovers anchor to a bar button found when they open (the button is not ours to hold a ref to).
  const anchor = (name: string): React.RefObject<HTMLElement | null> => ({ get current() { return document.querySelector<HTMLElement>(`.xo-canvas-tools [data-bar="${name}"]`); } });
  const blocksOf = (id: string) => () => {
    const c = list.find((e) => e.id === id)?.data;
    if (!c) return [];
    const placed = Object.keys(c.items).filter((x) => !!WIDGETS[typeOf(x)] && widgetOn(typeOf(x)));
    if (!phone) return placed.map((x) => ({ ...c.items[x], module: moduleOfWidget(typeOf(x)) }));
    const hid = new Set(c.phone.hidden);
    return placed.filter((x) => !hid.has(x)).map((x, i) => ({ x: 0, y: i * 3, w: 24, h: 3, module: moduleOfWidget(typeOf(x)) }));
  };
  const items: HelmItem[] = list.map((e) => ({ key: e.id, label: e.data.title, icon: e.data.icon, look: e.data.look as unknown as Record<string, string>, blocks: blocksOf(e.id) }));
  const tabs = look.cvNav === 'tabs';
  // Keys open the Widgets and Layouts popovers (keys.ts).
  useEffect(() => {
    const on = (e: Event) => {
      const what = (e as CustomEvent).detail;
      if (what === 'widgets') setWidgets((o) => !o);
      else if (what === 'layouts') setLayouts((o) => !o);
    };
    window.addEventListener(CANVAS_OPEN, on);
    return () => window.removeEventListener(CANVAS_OPEN, on);
  }, []);
  const rename = (id: string) => { void (async () => { if (id !== activeId) await api.switchTo(id); setForm('rename'); })(); };

  return (
    <div className="xo-canvas-bar">
      {tabs ? (
        <TabStrip
          label={t('canvas.tabs_aria')}
          items={items.map((i) => ({ key: i.key, label: i.label, icon: i.icon || undefined }))}
          active={activeId}
          onSelect={(k) => { void api.switchTo(k); }}
          onRename={(k) => { if (k === activeId) setForm('rename'); }}
        />
      ) : (
        <Helm
          label={t('canvas.tabs_aria')}
          items={items}
          active={activeId}
          onSelect={(k) => { void api.switchTo(k); }}
          onRename={(k) => { if (k === activeId) setForm('rename'); }}
          onCardRename={rename}
          onMove={(k, to) => { void api.moveCanvas(k, to); }}
          onDelete={(k) => { void api.switchTo(k).then(() => setForm('rename')); }}
          onNew={() => setForm('new')}
          keys={{ prev: ariaKeys(keyFor('canvas.prev')), next: ariaKeys(keyFor('canvas.next')) }}
        />
      )}
      <div className="xo-canvas-tools">
        {api.zoomed || api.focusRolled ? (
          <Button className="small" data-bar="leave" onClick={api.leave}>{t(api.zoomed ? 'canvas.leave_zoom' : 'canvas.leave_focus')}</Button>
        ) : null}
        {phone ? null : (
          <>
            <Segmented label={t('canvas.mode_label')} options={[['board', t('canvas.mode_board')], ['focus', t('canvas.mode_focus')]]} value={api.mode} onChange={api.setMode} bare size="sm" fk="canvas-mode" />
            <IconButton icon="squares-four" label={t('canvas.widgets_btn')} tip={t('tips.widgets')} aria-haspopup="dialog" aria-expanded={widgets} onClick={() => setWidgets((o) => !o)} data-bar="widgets" />
            <IconButton icon="frame-corners" label={t('canvas.fit_all')} tip={t('tips.fit_all')} onClick={() => { void api.fitAll(); }} />
            <IconButton icon="arrows-counter-clockwise" label={t('canvas.reset_layout')} tip={t('tips.reset_layout')} onClick={() => { void api.resetLayout(); }} />
          </>
        )}
        <IconButton icon="layout" label={t('canvas.layouts')} tip={t('tips.layouts')} aria-haspopup="dialog" aria-expanded={layouts} aria-keyshortcuts={ariaKeys(keyFor('canvas.layouts'))} data-bar="layouts" onClick={() => setLayouts((o) => !o)} />
        {phone ? null : (
          <>
            <IconButton icon="arrow-u-up-left" label={t('canvas.undo')} aria-keyshortcuts={ariaKeys(keyFor('canvas.undo'))} disabled={!api.canUndo} onClick={() => { void api.undo(); }} />
            <IconButton icon="arrow-u-up-right" label={t('canvas.redo')} aria-keyshortcuts={`${ariaKeys(keyFor('canvas.redo'))} ${ariaKeys(keyFor('canvas.redo_alt'))}`.trim()} disabled={!api.canRedo} onClick={() => { void api.redo(); }} />
            <span className="xo-bar-div" aria-hidden="true" />
          </>
        )}
        {phone ? (
          <IconButton icon="arrows-down-up" label={t(api.arranging ? 'canvas.arrange_done' : 'canvas.arrange')} tip={t('tips.arrange')} aria-pressed={api.arranging} data-bar="arrange" onClick={api.toggleArrange} />
        ) : null}
        <IconButton icon="plus" label={t('canvas.new')} data-bar="new" onClick={() => setForm('new')} />
        <IconButton icon="pencil-simple" label={t('canvas.rename')} data-bar="rename" onClick={() => setForm('rename')} />
      </div>
      <LayoutsPop api={api} open={layouts} anchorRef={anchor('layouts')} onClose={() => setLayouts(false)} />
      {widgets ? <WidgetsPop api={api} open anchorRef={anchor('widgets')} onClose={() => setWidgets(false)} /> : null}
      {form ? <CanvasForm key={form} mode={form} api={api} anchorRef={anchor(form)} onClose={() => setForm(null)} /> : null}
    </div>
  );
}
