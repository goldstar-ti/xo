import { useRef, useState } from 'react';
import { DEFAULT_ICONS } from '/js/icons.js';
import { ariaKeys, keyFor } from '/js/keymap.js';
import { moduleOfWidget, widgetOn } from '/js/modules.js';
import { IconPicker } from '../appearance/IconPicker';
import { Button, ConfirmDialog, Form, Icon, IconButton, Popover, TabStrip, type FormFieldDef, type FormValues } from '../ui';
import { useLook } from '../xo/look';
import { t } from '../xo/text';
import { Helm, type HelmItem } from './Helm';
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

/** The New canvas and Canvas settings form: name and icon (Rename also offers Delete). */
function CanvasForm({ mode, api, anchorRef, onClose }: { mode: 'new' | 'rename'; api: CanvasApi; anchorRef: React.RefObject<HTMLElement | null>; onClose: () => void }) {
  const [values, setValues] = useState<FormValues>(mode === 'rename' ? { title: api.active.title, icon: api.active.icon } : { title: '', icon: '' });
  const [asking, setAsking] = useState(false);
  const fields: FormFieldDef[] = [
    { name: 'title', label: t('canvas.name_label'), type: 'text', required: true },
    { name: 'icon', label: t('canvas.icon_label'), type: 'custom', render: ({ value, set }) => <IconField value={value || ''} set={set} /> },
  ];
  const submit = async (v: FormValues) => {
    const title = String(v.title || '').trim();
    if (!title) return t('canvas.name_needed');
    if (mode === 'new') await api.newCanvas(title, v.icon || '');
    else await api.rename(title, v.icon || '');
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
        {phone ? null : (
          <>
            <IconButton icon="squares-four" label={t('canvas.widgets_btn')} tip={t('tips.widgets')} aria-haspopup="dialog" aria-expanded={widgets} onClick={() => setWidgets((o) => !o)} data-bar="widgets" />
            <IconButton icon="frame-corners" label={t('canvas.fit_all')} tip={t('tips.fit_all')} onClick={() => { void api.fitAll(); }} />
            <IconButton icon="arrows-counter-clockwise" label={t('canvas.reset_layout')} tip={t('tips.reset_layout')} onClick={() => { void api.resetLayout(); }} />
            <IconButton icon="arrow-u-up-left" label={t('canvas.undo')} aria-keyshortcuts={ariaKeys(keyFor('canvas.undo'))} disabled={!api.canUndo} onClick={() => { void api.undo(); }} />
            <IconButton icon="arrow-u-up-right" label={t('canvas.redo')} aria-keyshortcuts={`${ariaKeys(keyFor('canvas.redo'))} ${ariaKeys(keyFor('canvas.redo_alt'))}`.trim()} disabled={!api.canRedo} onClick={() => { void api.redo(); }} />
            <span className="xo-bar-div" aria-hidden="true" />
          </>
        )}
        <IconButton icon="plus" label={t('canvas.new')} data-bar="new" onClick={() => setForm('new')} />
        <IconButton icon="pencil-simple" label={t('canvas.rename')} data-bar="rename" onClick={() => setForm('rename')} />
      </div>
      {widgets ? <WidgetsPop api={api} open anchorRef={anchor('widgets')} onClose={() => setWidgets(false)} /> : null}
      {form ? <CanvasForm key={form} mode={form} api={api} anchorRef={anchor(form)} onClose={() => setForm(null)} /> : null}
    </div>
  );
}
