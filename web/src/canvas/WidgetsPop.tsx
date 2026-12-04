import { useMemo, useState, type RefObject } from 'react';
import { widgetOn } from '/js/modules.js';
import { FoldAllButton, IconButton, Popover, SearchBox, Tree, type TreeNode } from '../ui';
import { t } from '../xo/text';
import { WIDGETS, widgetIcon } from './registry';
import type { CanvasApi } from './useCanvas';

/** The groups of the Widgets list, in order; a widget with an unknown group goes under `other`. */
export const WIDGET_GROUPS = ['screens', 'today', 'time', 'lists', 'money', 'checkins', 'plan', 'other'];

/** The Widgets popover: one tick per widget in the registry, with a count of copies and Add another (port of openWidgets). */
export function WidgetsPop({ api, open, anchorRef, onClose }: { api: CanvasApi; open: boolean; anchorRef: RefObject<HTMLElement | null>; onClose: () => void }) {
  const [q, setQ] = useState('');
  // The groups start open; the fold-all button remounts the tree with every group open or shut.
  const [fold, setFold] = useState({ open: true, n: 0 });
  const { active } = api;
  const placedKey = Object.keys(active.items).join('|');
  const nodes = useMemo<TreeNode[]>(() => {
    const needle = q.trim().toLowerCase();
    const byGroup = new Map<string, TreeNode[]>(WIDGET_GROUPS.map((g) => [g, []]));
    for (const w of Object.values(WIDGETS).filter((x) => widgetOn(x.id))) {
      const name = t(w.title);
      if (needle && !name.toLowerCase().includes(needle)) continue;
      const n = api.copiesOf(w.id).length;
      byGroup.get(byGroup.has(w.group) ? w.group : 'other')!.push({
        key: w.id,
        label: name,
        icon: widgetIcon(w.id),
        checked: n > 0,
        extra: (
          <span className="xo-wextra">
            {n > 1 ? <span className="xo-wcount">{t('canvas.copies', { n })}</span> : null}
            {n > 0 ? (
              <IconButton icon="tabler/copy-plus" label={t('canvas.add_another_for', { name })} onClick={() => { void api.addCopy(w.id); }} />
            ) : null}
          </span>
        ),
      });
    }
    return WIDGET_GROUPS.filter((g) => byGroup.get(g)!.length).map((g) => ({
      key: `group:${g}`, label: t(`canvas.groups.${g}`), open: fold.open, children: byGroup.get(g)!,
    }));
  }, [q, placedKey, fold.open]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Popover open={open} title={t('canvas.widgets_title')} anchorRef={anchorRef} form={false} onClose={onClose}>
      <div className="xo-widgets">
        <p className="note">{t('canvas.widgets_note')}</p>
        <div className="fold-row xo-find-row">
          <SearchBox label={t('canvas.widgets_search')} placeholder={t('canvas.widgets_search')} value={q} onInput={setQ} />
          <FoldAllButton allOpen={fold.open} count={nodes.length} onToggleAll={(open) => setFold((f) => ({ open, n: f.n + 1 }))} />
          <IconButton icon="tabler/square-off" label={t('canvas.widgets_none_all')} data-fk="widgets-untick-all" disabled={!Object.keys(active.items).length} onClick={() => { void api.closeAll(); }} />
        </div>
        {nodes.length ? null : <p className="empty">{t('canvas.widgets_none')}</p>}
        <div className="xo-wgroups">
          <Tree
            key={`${q ? 'found' : 'all'}:${fold.n}`}
            label={t('canvas.widgets_title')}
            nodes={nodes}
            checkable
            onCheck={(key, on) => { if (on) void api.addCopy(key); else void api.closeCopies(key); }}
          />
        </div>
      </div>
    </Popover>
  );
}
