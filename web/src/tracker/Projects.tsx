import { useState } from 'react';
import * as M from '/js/tracker/model.js';
import { uid } from '/js/core.js';
import { Button, Checkbox, Dialog, Field, Form, IconButton, Input, notify, type FormValues } from '../ui';
import { t } from '../xo/text';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
/** A project key: up to 8 letters and numbers, starting with a letter. */
export const KEY_RE = /^[A-Za-z][A-Za-z0-9]{0,7}$/;

/** The reason a key cannot be used, or null. exceptId is the project being edited. */
export function keyProblem(key: string, exceptId: string | null = null): string | null {
  if (!KEY_RE.test(key)) return t('tracker.project.key_bad');
  if (M.projects({ archived: true }).some((p) => p.id !== exceptId && p.key.toLowerCase() === key.toLowerCase())) return t('tracker.project.key_taken');
  return null;
}

/** The New project dialog. done gets the new project's id. */
export function NewProject({ onClose, done }: { onClose: () => void; done?: (id: string) => void }) {
  const [values, setValues] = useState<FormValues>({ name: '', key: '' });
  return (
    <Dialog open title={t('tracker.project.new_title')} onClose={onClose} form>
      <Form
        idPrefix="tr-np"
        fk="tr-new-project"
        fields={[
          { name: 'name', label: t('tracker.project.name'), type: 'text', required: true },
          { name: 'key', label: t('tracker.project.key'), hint: t('tracker.project.key_hint'), type: 'text', required: true },
        ]}
        values={values}
        onChange={setValues}
        onCancel={onClose}
        saveLabel={t('tracker.project.create')}
        onSubmit={async ({ name, key }) => {
          const n = String(name || '').trim();
          const k = String(key || '').trim();
          if (!n) return t('tracker.project.name_needed');
          const problem = keyProblem(k);
          if (problem) return problem;
          const id = await M.createProject({ name: n, key: k });
          onClose();
          done?.(id);
        }}
      />
    </Dialog>
  );
}

/** The New item dialog for one project. done gets the new item's id. */
export function NewItem({ project, onClose, done }: { project: string; onClose: () => void; done?: (id: string) => void }) {
  const l = M.lists(project);
  const opts = (key: string) => l[key].map((x): [string, string] => [x.v, x.v]);
  const [values, setValues] = useState<FormValues>({
    title: '', kind: l.kind[0]?.v, priority: l.priority[Math.min(1, l.priority.length - 1)]?.v, area: l.area[0]?.v, due: '', body: '',
  });
  return (
    <Dialog open title={t('tracker.item.new_title', { project: M.project(project)?.name || '' })} onClose={onClose} form>
      <Form
        idPrefix="tr-ni"
        fk="tr-new-item"
        fields={[
          { name: 'title', label: t('tracker.fields.title'), type: 'text', required: true },
          { name: 'kind', label: t('tracker.fields.kind'), type: 'select', options: opts('kind'), half: true },
          { name: 'priority', label: t('tracker.fields.priority'), type: 'select', options: opts('priority'), half: true },
          { name: 'area', label: t('tracker.fields.area'), type: 'select', options: opts('area'), half: true },
          { name: 'due', label: t('tracker.fields.due'), type: 'date', half: true },
          { name: 'body', label: t('tracker.fields.body'), type: 'textarea' },
        ]}
        values={values}
        onChange={setValues}
        onCancel={onClose}
        saveLabel={t('tracker.item.create')}
        onSubmit={async (v) => {
          const title = String(v.title || '').trim();
          if (!title) return t('tracker.item.title_needed');
          const id = await M.createItem(project, { ...v, title } as Partial<M.PmItem>);
          onClose();
          done?.(id);
        }}
      />
    </Dialog>
  );
}

/** One value in a pick list being edited; was is the name it had when the dialog opened ('' when new). */
interface Entry { k: string; v: string; was: string; closed?: boolean; inverse?: string }
type Draft = Record<string, Entry[]>;

function ListEditor({ name, entries, set }: { name: string; entries: Entry[]; set: (next: Entry[]) => void }) {
  const edit = (i: number, patch: Partial<Entry>) => set(entries.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= entries.length) return;
    const next = [...entries];
    [next[i], next[j]] = [next[j], next[i]];
    set(next);
  };
  const list = t(`tracker.lists.names.${name}`);
  return (
    <details className="tw:border-t tw:border-line tw:pt-2" data-list={name}>
      <summary>{list}</summary>
      <div className="tw:flex tw:flex-col tw:gap-1">
        {entries.map((e, i) => (
          <div key={e.k} className="tw:flex tw:flex-wrap tw:items-center tw:gap-1">
            <Input
              className="tw:flex-1"
              value={e.v}
              aria-label={t('tracker.lists.value', { list, n: i + 1 })}
              onChange={(ev) => edit(i, { v: ev.target.value })}
            />
            {name === 'status' ? (
              <label className="tw:inline-flex tw:items-center tw:gap-1 tw:text-sm">
                <Checkbox checked={!!e.closed} onChange={(ev) => edit(i, { closed: ev.target.checked })} />
                {t('tracker.lists.closes')}
              </label>
            ) : null}
            {name === 'link' ? (
              <Input
                className="tw:max-w-[10rem]"
                value={e.inverse || ''}
                placeholder={t('tracker.lists.inverse')}
                aria-label={t('tracker.lists.inverse')}
                onChange={(ev) => edit(i, { inverse: ev.target.value })}
              />
            ) : null}
            <IconButton icon="tabler/chevron-up" label={t('tracker.lists.up', { name: e.v })} className="small" onClick={() => move(i, -1)} />
            <IconButton icon="tabler/chevron-down" label={t('tracker.lists.down', { name: e.v })} className="small" onClick={() => move(i, 1)} />
            <IconButton icon="tabler/cancel" label={t('tracker.lists.remove', { name: e.v })} className="small" onClick={() => set(entries.filter((_, j) => j !== i))} />
          </div>
        ))}
        <div><Button className="small" onClick={() => set([...entries, { k: uid(), v: '', was: '' }])}>{t('tracker.lists.add')}</Button></div>
      </div>
    </details>
  );
}

/** The Project settings dialog: name, key, archive and the project's own pick lists. Renaming a value renames it on every item. */
export function ProjectSettings({ id, onClose }: { id: string; onClose: () => void }) {
  const p = M.project(id);
  const [name, setName] = useState(p?.name || '');
  const [key, setKey] = useState(p?.key || '');
  const [archived, setArchived] = useState(!!p?.archived);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => {
    const l = M.lists(id);
    return Object.fromEntries(M.LIST_KEYS.map((k) => [k, (l[k] || []).map((x) => ({ ...x, k: uid(), was: x.v }))]));
  });
  if (!p) return null;

  const save = async () => {
    const newKey = key.trim();
    const problem = !name.trim() ? t('tracker.project.name_needed') : keyProblem(newKey, id);
    if (problem) { setError(problem); return; }
    const lists: Record<string, M.PickValue[]> = {};
    const renames: [string, string, string][] = [];
    for (const k of M.LIST_KEYS) {
      const rows = draft[k].map((e) => ({ ...e, v: e.v.trim() })).filter((e) => e.v);
      if (!rows.length) { setError(t('tracker.lists.empty_list', { list: t(`tracker.lists.names.${k}`) })); return; }
      for (const e of rows) if (e.was && e.was !== e.v) renames.push([k, e.was, e.v]);
      lists[k] = rows.map((e) => {
        const out: M.PickValue = { v: e.v };
        if (k === 'status') out.closed = !!e.closed;
        if (k === 'link') out.inverse = (e.inverse || '').trim();
        return out;
      });
    }
    lists.labels = M.lists(id).labels;
    if (!lists.status.some((s) => s.closed) || lists.status.every((s) => s.closed)) { setError(t('tracker.lists.status_rule')); return; }
    setBusy(true);
    try {
      const { id: _id, ...data } = M.project(id)!;
      await M.saveProject(id, { ...data, name: name.trim(), key: newKey.toUpperCase(), archived, lists });
      for (const [list, from, to] of renames) await M.renameValue(id, list, from, to);
      onClose();
    } catch (err) {
      fail(err as Error);
      setBusy(false);
    }
  };

  return (
    <Dialog open title={t('tracker.project.settings_title', { name: p.name })} onClose={onClose} wide>
      <form className="form" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <div className="fields">
          <Field label={t('tracker.project.name')} htmlFor="tr-p-name" half>
            <Input id="tr-p-name" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t('tracker.project.key')} htmlFor="tr-p-key" hint={t('tracker.project.key_change_hint')} half>
            <Input id="tr-p-key" value={key} onChange={(e) => setKey(e.target.value)} />
          </Field>
          <Field label={t('tracker.project.archived')} htmlFor="tr-p-archived" hint={t('tracker.project.archived_hint')} check>
            <Checkbox id="tr-p-archived" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
          </Field>
        </div>
        <h3>{t('tracker.lists.heading')}</h3>
        <p className="note">{t('tracker.lists.intro')}</p>
        {M.LIST_KEYS.map((k) => (
          <ListEditor key={k} name={k} entries={draft[k]} set={(next) => setDraft((d) => ({ ...d, [k]: next }))} />
        ))}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
        <div className="form-actions">
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" type="submit" data-fk="tr-p-save" disabled={busy}>{t('common.save')}</Button>
        </div>
      </form>
    </Dialog>
  );
}
