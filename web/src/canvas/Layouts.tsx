import { useMemo, useState, useSyncExternalStore, type RefObject } from 'react';
import { uid } from '/js/core.js';
import { moduleOfWidget } from '/js/modules.js';
import * as store from '/js/store.js';
import { Button, ConfirmDialog, Field, Form, Icon, Menu, Popover, Textarea, notify, type FormFieldDef, type FormValues } from '../ui';
import { t } from '../xo/text';
import { PlanSvg } from './Helm';
import { blank, clean, cleanLayout, fillStarter, layoutCode, readLayoutCode } from './model';
import { typeOf } from './registry';
import type { CanvasApi } from './useCanvas';

const fail = (err: Error) => notify(err.message || t('common.not_saved'), { kind: 'bad' });
const STARTERS = ['default', 'bridge'];

interface LayoutItem { id: string; data: { name: string; saved: string; canvas: Record<string, unknown> } }

const shortDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
};
const countWords = (n: number) => (n === 0 ? t('canvas.helm_count_none') : n === 1 ? t('canvas.helm_count_one') : t('canvas.helm_count', { n }));
const blocksOf = (c: { items: Record<string, any> }) => Object.entries(c.items).map(([id, g]) => ({ ...g, module: moduleOfWidget(typeOf(id)) }));

/** Copies text, or leaves it selected in `box` when the browser refuses (port of the copy buttons). */
async function copyText(text: string, box?: HTMLTextAreaElement | null) {
  try {
    await navigator.clipboard.writeText(text);
    notify(t('canvas.code_copied'), { cat: 'saved' });
  } catch {
    if (box) { box.value = text; box.select(); }
    notify(t('canvas.code_select'));
  }
}

/** The layout code box in Canvas settings: the code to copy, and a button that replaces the canvas's widgets with a pasted code. */
export function LayoutCodeField({ api, onPasted }: { api: CanvasApi; onPasted: () => void }) {
  const [code, setCode] = useState(() => layoutCode(api.active));
  return (
    <div className="xo-code">
      <Textarea rows={3} id="f-code" aria-label={t('canvas.code_label')} data-fk="layout-code" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} />
      <div className="xo-code-btns">
        <Button className="small" data-fk="layout-copy" onClick={() => { const c = layoutCode(api.active); setCode(c); void copyText(c, document.getElementById('f-code') as HTMLTextAreaElement | null); }}>{t('canvas.code_copy')}</Button>
        <Button className="small" data-fk="layout-paste" onClick={() => { void api.pasteLayout(code).then((ok) => { if (ok) onPasted(); }); }}>{t('canvas.code_paste')}</Button>
      </div>
    </div>
  );
}

type Asking = { kind: 'update' | 'delete'; item: LayoutItem };

/**
 * The Layouts popover (port of openLayouts): saved layouts with load here, load as a new canvas and an actions menu, the starters,
 * Save this layout and Add from a layout code. Always mounted by the bar so a question or form stays after the popover closes.
 */
export function LayoutsPop({ api, open, anchorRef, onClose }: { api: CanvasApi; open: boolean; anchorRef: RefObject<HTMLElement | null>; onClose: () => void }) {
  const rev = useSyncExternalStore(store.watch, store.version);
  // The popover's own controls are found when needed: Button and Textarea take no ref.
  const saveRef = useMemo<RefObject<HTMLElement | null>>(() => ({ get current() { return document.querySelector<HTMLElement>('[data-fk="layout-save"]'); } }), []);
  const codeBox = () => document.getElementById('layout-code-in') as HTMLTextAreaElement | null;
  const [saving, setSaving] = useState(false);
  const [renaming, setRenaming] = useState<LayoutItem | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [codeIn, setCodeIn] = useState('');
  const items = useMemo<LayoutItem[]>(
    () => (store.byKind('layout') as LayoutItem[])
      .filter((i) => i.data && typeof i.data.name === 'string' && i.data.canvas && typeof i.data.canvas === 'object')
      .sort((x, y) => String(y.data.saved).localeCompare(String(x.data.saved))),
    [rev], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const starters = useMemo(() => STARTERS.map((name) => {
    const probe = clean(blank(t(`canvas.starter_${name}`), 0));
    if (name === 'bridge') fillStarter(probe, 320, name, 5120); else fillStarter(probe, 64, name);
    return { name, label: t(`canvas.starter_${name}`), blocks: blocksOf(probe) };
  }), []);

  const write = async (id: string, data: unknown, message?: string): Promise<boolean> => {
    try { await store.save('layout', id, data, { silent: true }); } catch (err) { fail(err as Error); return false; }
    if (message) notify(message, { cat: 'saved' });
    return true;
  };
  /** Runs an action after the popover has closed. */
  const run = (fn: () => unknown) => { onClose(); void fn(); };

  const row = (it: LayoutItem) => {
    const m = cleanLayout(it.data.canvas);
    const name = it.data.name;
    const blocks = m ? blocksOf(m) : [];
    return (
      <li key={it.id} className="xo-layout-row" data-layout={it.id}>
        <div className="xo-layout-plan"><PlanSvg blocks={blocks} /></div>
        <div className="xo-layout-info">
          <span className="xo-layout-name">{m?.icon ? <Icon value={m.icon} /> : null}<span>{name}</span></span>
          <span className="hint">{t('canvas.layout_meta', { count: countWords(blocks.length), when: shortDate(it.data.saved) })}</span>
        </div>
        <div className="xo-layout-acts">
          <Button className="small" data-fk="layout-load" aria-label={`${t('canvas.layout_load')}: ${name}`} onClick={() => run(() => api.loadLayout(it.data.canvas, name))}>{t('canvas.layout_load')}</Button>
          <Button className="small" data-fk="layout-new" aria-label={`${t('canvas.layout_new')}: ${name}`} onClick={() => run(() => api.newFromLayout(it.data.canvas))}>{t('canvas.layout_new')}</Button>
          <Menu
            label={t('canvas.layout_menu', { name })}
            data-fk={`layout-menu-${it.id.replace(/^layout:/, '')}`}
            items={[
              { label: t('canvas.layout_rename'), run: () => setRenaming(it) },
              { label: t('canvas.layout_update'), run: () => setAsking({ kind: 'update', item: it }) },
              { label: t('canvas.layout_copy'), run: () => { void copyText(layoutCode(m || it.data.canvas), codeBox()); } },
              { label: t('canvas.layout_delete'), run: () => setAsking({ kind: 'delete', item: it }) },
            ]}
          />
        </div>
      </li>
    );
  };

  const saveFields: FormFieldDef[] = [{ name: 'name', label: t('canvas.layout_name'), type: 'text', required: true }];
  const renameFields = saveFields;
  const nameOf = (v: FormValues) => String(v.name || '').trim().slice(0, 60);

  return (
    <>
      <Popover open={open} title={t('canvas.layouts_title')} anchorRef={anchorRef} form={false} wide onClose={onClose}>
        <div className="xo-layouts">
          <div className="xo-layouts-top">
            <Button variant="primary" data-fk="layout-save" onClick={() => setSaving(true)}>{t('canvas.layout_save')}</Button>
          </div>
          <div className="xo-layouts-list">
            <h3>{t('canvas.layouts_mine')}</h3>
            {items.length ? <ul className="xo-layout-rows">{items.map(row)}</ul> : <p className="empty">{t('canvas.layouts_none')}</p>}
          </div>
          <h3>{t('canvas.layouts_starters')}</h3>
          <ul className="xo-layout-rows">
            {starters.map((s) => (
              <li key={s.name} className="xo-layout-row" data-starter={s.name}>
                <div className="xo-layout-plan"><PlanSvg blocks={s.blocks} /></div>
                <div className="xo-layout-info"><span className="xo-layout-name"><span>{s.label}</span></span></div>
                <div className="xo-layout-acts">
                  {api.phone ? null : (
                    <Button className="small" data-fk="layout-load" aria-label={`${t('canvas.layout_load')}: ${s.label}`} onClick={() => run(() => api.applyStarter(s.name))}>{t('canvas.layout_load')}</Button>
                  )}
                  <Button className="small" data-fk="layout-new" aria-label={`${t('canvas.layout_new')}: ${s.label}`} onClick={() => run(() => api.newFromStarter(s.name))}>{t('canvas.layout_new')}</Button>
                </div>
              </li>
            ))}
          </ul>
          <div className="xo-code">
            <Field label={t('canvas.layout_code_label')} htmlFor="layout-code-in">
              <Textarea rows={2} id="layout-code-in" data-fk="layout-code-in" spellCheck={false} value={codeIn} onChange={(e) => setCodeIn(e.target.value)} />
            </Field>
            <div className="xo-code-btns">
              <Button
                className="small"
                data-fk="layout-code-add"
                onClick={() => {
                  const next = readLayoutCode(codeIn);
                  if (!next) { notify(t('canvas.code_bad'), { kind: 'bad' }); return; }
                  const { order: _order, ...rest } = next;
                  void write(`layout:${uid().slice(0, 8)}`, { name: next.title, saved: new Date().toISOString(), canvas: rest }, t('canvas.layout_saved', { name: next.title })).then((ok) => { if (ok) setCodeIn(''); });
                }}
              >
                {t('canvas.layout_code_add')}
              </Button>
            </div>
          </div>
        </div>
      </Popover>
      {saving ? (
        <Popover open wide form title={t('canvas.layout_save_title')} anchorRef={saveRef} onClose={() => setSaving(false)}>
          <SaveForm
            fields={saveFields}
            initial={{ name: api.active.title }}
            label={t('canvas.layout_save')}
            fk="layout-save-form"
            onCancel={() => setSaving(false)}
            onSave={async (v) => {
              const n = nameOf(v);
              if (!n) return t('canvas.name_needed');
              if (await write(`layout:${uid().slice(0, 8)}`, { name: n, saved: new Date().toISOString(), canvas: api.snapshotLayout() }, t('canvas.layout_saved', { name: n }))) setSaving(false);
            }}
          />
        </Popover>
      ) : null}
      {renaming ? (
        <Popover open wide form title={t('canvas.layout_rename')} anchorRef={saveRef} onClose={() => setRenaming(null)}>
          <SaveForm
            fields={renameFields}
            initial={{ name: renaming.data.name }}
            label={t('canvas.layout_rename')}
            fk="layout-rename-form"
            onCancel={() => setRenaming(null)}
            onSave={async (v) => {
              const n = nameOf(v);
              if (!n) return t('canvas.name_needed');
              if (await write(renaming.id, { ...renaming.data, name: n })) setRenaming(null);
            }}
          />
        </Popover>
      ) : null}
      <ConfirmDialog
        open={!!asking}
        title={asking ? t(asking.kind === 'update' ? 'canvas.layout_update' : 'canvas.layout_delete') : ''}
        body={asking ? t(asking.kind === 'update' ? 'canvas.layout_update_confirm' : 'canvas.layout_delete_confirm', { name: asking.item.data.name }) : ''}
        confirmLabel={asking ? t(asking.kind === 'update' ? 'canvas.layout_update' : 'canvas.layout_delete') : ''}
        variant={asking?.kind === 'update' ? 'primary' : 'danger'}
        onConfirm={() => {
          if (!asking) return;
          const { kind, item } = asking;
          if (kind === 'update') void write(item.id, { ...item.data, saved: new Date().toISOString(), canvas: api.snapshotLayout() }, t('canvas.layout_updated', { name: item.data.name }));
          else void store.remove(item.id).catch(fail);
        }}
        onClose={() => setAsking(null)}
      />
    </>
  );
}

/** A one-field form with its own state, for Save this layout and Rename. */
function SaveForm({ fields, initial, label, fk, onSave, onCancel }: { fields: FormFieldDef[]; initial: FormValues; label: string; fk: string; onSave: (v: FormValues) => Promise<string | void>; onCancel: () => void }) {
  const [values, setValues] = useState<FormValues>(initial);
  return <Form fields={fields} values={values} onChange={setValues} onSubmit={onSave} onCancel={onCancel} saveLabel={label} fk={fk} idPrefix="ly" />;
}
