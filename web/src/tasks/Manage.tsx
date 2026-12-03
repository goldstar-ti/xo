// The categories, places, contexts and areas popover, ported from manage() in views/tasks.js.
import { useState, type RefObject } from 'react';
import { uid } from '/js/core.js';
import { areaIcon, contextIcon, placeIcon, tagIcon } from '/js/taskicons.js';
import { IconPicker } from '../appearance/IconPicker';
import { Button, Icon, Input, Menu, Popover, notify } from '../ui';
import { t } from '../xo/text';
import { saveMeta, stripLabel, taskMeta, type MetaRow, type TaskMeta } from './actions';

const fail = (err: unknown) => notify(err instanceof Error ? err.message : String(err), { kind: 'bad' });

type Key = 'tags' | 'places' | 'contexts' | 'areas';
const FALLBACK: Record<Key, (id: string) => string> = {
  tags: tagIcon,
  places: placeIcon,
  contexts: contextIcon,
  areas: areaIcon,
};
const BLOCKS: { key: Key; heading: string; add: string }[] = [
  { key: 'tags', heading: 'manage_tags', add: 'manage_add_tag' },
  { key: 'places', heading: 'manage_places', add: 'manage_add_place' },
  { key: 'contexts', heading: 'manage_contexts', add: 'manage_add_context' },
  { key: 'areas', heading: 'manage_areas', add: 'manage_add_area' },
];

/** One row: icon, name, and a menu to move or remove it. */
function ManageRow({ k, row, index, count }: { k: Key; row: MetaRow; index: number; count: number }) {
  const [pick, setPick] = useState(false);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [name, setName] = useState(row.name);
  const fallback = FALLBACK[k](row.id);
  const commit = (next: MetaRow[]) => void saveMeta({ ...taskMeta(), [k]: next } as Partial<TaskMeta>).catch(fail);
  const swap = (to: number) => {
    const list = [...taskMeta()[k]];
    [list[index], list[to]] = [list[to], list[index]];
    commit(list);
  };
  return (
    <li className="tw:flex tw:items-center tw:gap-2 tw:mt-2" data-row={row.id} data-name={row.name}>
      <button
        type="button"
        className="xo-icon-btn"
        aria-label={t('lists.tasks.manage_icon', { name: row.name })}
        title={t('lists.tasks.manage_icon', { name: row.name })}
        ref={setAnchor}
        onClick={() => setPick(true)}
      >
        <Icon value={row.icon || fallback} />
      </button>
      <Input
        type="text"
        autoComplete="off"
        aria-label={row.name}
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => {
          const next = name.trim();
          if (!next) setName(row.name);
          else if (next !== row.name) commit(taskMeta()[k].map((y) => (y.id === row.id ? { ...y, name: next } : y)));
        }}
      />
      <Menu
        label={t('lists.tasks.row_menu', { title: row.name })}
        items={[
          { label: t('lists.tasks.manage_up'), disabled: index === 0, run: () => swap(index - 1) },
          { label: t('lists.tasks.manage_down'), disabled: index === count - 1, run: () => swap(index + 1) },
          {
            label: t('lists.tasks.manage_remove'),
            run: () => {
              void stripLabel(k, row.id)
                .then(() => saveMeta({ ...taskMeta(), [k]: taskMeta()[k].filter((y) => y.id !== row.id) }))
                .catch(fail);
            },
          },
        ]}
      />
      <IconPicker
        value={row.icon || ''}
        def={fallback}
        title={t('lists.tasks.manage_icon', { name: row.name })}
        open={pick}
        anchor={anchor}
        onPick={(v) => {
          const { icon: _old, ...rest } = row;
          commit(taskMeta()[k].map((y) => (y.id === row.id ? (v ? { ...rest, icon: v } : rest) : y)));
        }}
        onClose={() => setPick(false)}
      />
    </li>
  );
}

/** One block: its rows and the form that adds one. */
function ManageBlock({ k, heading, addLabel }: { k: Key; heading: string; addLabel: string }) {
  const rows = taskMeta()[k];
  const [name, setName] = useState('');
  return (
    <section data-manage={k}>
      <h3>{heading}</h3>
      <ul className="tw:m-0 tw:p-0 tw:list-none">
        {rows.map((r, i) => (
          <ManageRow key={r.id} k={k} row={r} index={i} count={rows.length} />
        ))}
      </ul>
      <form
        className="tw:flex tw:items-center tw:gap-2 tw:mt-2"
        data-fk={`manage-add-${k}`}
        onSubmit={(e) => {
          e.preventDefault();
          const next = name.trim();
          if (!next) return;
          setName('');
          void saveMeta({ ...taskMeta(), [k]: [...taskMeta()[k], { id: uid(), name: next }] } as Partial<TaskMeta>).catch(fail);
        }}
      >
        <Input
          type="text"
          autoComplete="off"
          placeholder={t('lists.tasks.manage_new')}
          aria-label={addLabel}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button type="submit" className="small">
          {addLabel}
        </Button>
      </form>
    </section>
  );
}

/** The popover that edits the task categories, places, contexts and areas. */
export function Manage({
  open,
  anchorRef,
  onClose,
}: {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  return (
    <Popover open={open} title={t('lists.tasks.manage')} anchorRef={anchorRef} form={false} onClose={onClose}>
      <div className="tw:grid tw:gap-4">
        <p className="note">{t('lists.tasks.manage_note')}</p>
        {BLOCKS.map((b) => (
          <ManageBlock key={b.key} k={b.key} heading={t(`lists.tasks.${b.heading}`)} addLabel={t(`lists.tasks.${b.add}`)} />
        ))}
      </div>
    </Popover>
  );
}
