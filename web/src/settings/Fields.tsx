// The custom fields table: pick a kind of record, then edit its fields in place. Port of fieldsEditor() in views/settings.js.
import { useEffect, useRef, useState } from 'react';
import { uid } from '/js/core.js';
import { t } from '../xo/text';
import { FIELD_KINDS, FIELD_TYPES, allDefs, defsOf, saveDefs, type FieldDef } from '../tasks/custom';
import { Button, Field, IconButton, Input, Select, Toggle, Tree, notify } from '../ui';

type Row = FieldDef & { options: string[] };
const load = (kind: string): Row[] => defsOf(kind).map((d) => ({ ...d, options: [...(d.options || [])] }));

/** The custom fields editor. Every change saves all the definitions. */
export function Fields() {
  const [kind, setKind] = useState(FIELD_KINDS[0][0]);
  const [rows, setRows] = useState<Row[]>(() => load(FIELD_KINDS[0][0]));
  const [armed, setArmed] = useState('');
  const [focus, setFocus] = useState('');
  const body = useRef<HTMLTableSectionElement>(null);

  useEffect(() => {
    if (!focus) return;
    body.current?.querySelector<HTMLElement>(`[data-f="${focus}"]`)?.focus();
    setFocus('');
  }, [focus, rows]);

  const persist = async (next: Row[]) => {
    const clean = next.map((r) => ({ id: r.id, name: r.name.trim() || t('settings.fields.new_name'), type: r.type, options: r.options, show: r.show }));
    try {
      await saveDefs({ ...allDefs(), [kind]: clean });
      notify(t('forms.saved'));
    } catch (err) { notify((err as Error).message, { kind: 'bad' }); }
  };
  const update = (next: Row[], f = '') => {
    setRows(next);
    if (f) setFocus(f);
    void persist(next);
  };
  const edit = (id: string, patch: Partial<Row>, f = '') => update(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)), f);
  const move = (i: number, by: number, f: string) => {
    const j = i + by;
    if (j < 0 || j >= rows.length) return;
    const next = rows.slice();
    [next[i], next[j]] = [next[j], next[i]];
    update(next, f);
  };
  const aria = (key: string, r: Row) => t(`settings.fields.${key}`, { name: r.name });
  const choose = (k: string) => { setKind(k); setRows(load(k)); setArmed(''); };
  const add = () => {
    const row: Row = { id: uid(), name: t('settings.fields.new_name'), type: 'text', options: [], show: true };
    setArmed('');
    update([...rows, row], `name-${row.id}`);
  };

  return (
    <section>
      <h2>{t('settings.fields.heading')}</h2>
      <p className="hint">{t('settings.fields.hint')}</p>
      <Field label={t('settings.fields.kind')}>
        <div className="kind-tree" id="s-field-kind">
          <Tree label={t('settings.fields.kind')} nodes={FIELD_KINDS.map(([k, key]) => ({ key: k, label: t(key) }))} selected={kind} onSelect={choose} />
        </div>
      </Field>
      <div className="tw:overflow-x-auto">
        <table className="fields-table tw:w-full">
          <thead>
            <tr>
              {['name', 'type', 'options', 'show'].map((c) => <th key={c} className="tw:text-left tw:p-1">{t(`settings.fields.${c}`)}</th>)}
              <th />
            </tr>
          </thead>
          <tbody ref={body}>
            {rows.map((r, i) => {
              const isChoice = r.type === 'choice' || r.type === 'choices';
              const sure = armed === r.id;
              return (
                <tr key={r.id}>
                  <td className="tw:p-1 tw:align-middle">
                    <Input
                      key={`${r.id}-${r.name}`}
                      defaultValue={r.name}
                      data-f={`name-${r.id}`}
                      aria-label={t('settings.fields.name_aria')}
                      onBlur={(e) => { if (e.target.value !== r.name) edit(r.id, { name: e.target.value }); }}
                    />
                  </td>
                  <td className="tw:p-1 tw:align-middle">
                    <Select
                      options={FIELD_TYPES.map((ty): [string, string] => [ty, t(`fields.types.${ty}`)])}
                      value={r.type}
                      data-f={`type-${r.id}`}
                      aria-label={t('settings.fields.type')}
                      onChange={(e) => edit(r.id, { type: e.target.value as Row['type'] }, `type-${r.id}`)}
                    />
                  </td>
                  <td className="tw:p-1 tw:align-middle">
                    {isChoice ? (
                      <Input
                        key={`${r.id}-${r.options.join(',')}`}
                        defaultValue={r.options.join(', ')}
                        placeholder={t('settings.fields.options_placeholder')}
                        aria-label={t('settings.fields.options')}
                        onBlur={(e) => edit(r.id, { options: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })}
                      />
                    ) : null}
                  </td>
                  <td className="tw:p-1 tw:align-middle">
                    <Toggle label={t('settings.fields.show')} checked={r.show !== false} onChange={(on) => edit(r.id, { show: on })} />
                  </td>
                  <td className="tw:p-1 tw:align-middle">
                    <IconButton icon="tabler/chevron-up" label={aria('up_aria', r)} data-f={`up-${r.id}`} disabled={i === 0} onClick={() => move(i, -1, `up-${r.id}`)} />
                    <IconButton icon="tabler/chevron-down" label={aria('down_aria', r)} data-f={`down-${r.id}`} disabled={i === rows.length - 1} onClick={() => move(i, 1, `down-${r.id}`)} />
                    {sure ? (
                      <Button
                        variant="row"
                        data-f={`remove-${r.id}`}
                        aria-label={aria('remove_aria', r)}
                        title={aria('remove_aria', r)}
                        onClick={() => { setArmed(''); update(rows.filter((x) => x.id !== r.id)); }}
                      >
                        {t('settings.fields.remove_confirm')}
                      </Button>
                    ) : (
                      <IconButton
                        icon="tabler/cancel"
                        label={aria('remove_aria', r)}
                        data-f={`remove-${r.id}`}
                        onClick={() => { setArmed(r.id); setFocus(`remove-${r.id}`); }}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length === 0 ? <p className="empty">{t('settings.fields.empty')}</p> : null}
      <div className="row"><Button onClick={add}>{t('settings.fields.add')}</Button></div>
      <p className="hint">{t('settings.fields.removed_note')}</p>
    </section>
  );
}
