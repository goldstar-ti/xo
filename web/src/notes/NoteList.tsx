import { useMemo } from 'react';
import { Menu, Tree, type TreeNode } from '../ui';
import { t } from '../xo/text';
import { cleanFolder, hayOf, type Note } from './model';

interface FolderNode {
  notes: Note[];
  folders: Map<string, FolderNode>;
}

/** The tree of folders, then notes, for the notes that match the search. */
export function NoteList({
  notes,
  selected,
  query,
  onSelect,
  onNewIn,
  onRename,
}: {
  notes: Note[];
  selected: string | null;
  query: string;
  onSelect: (id: string) => void;
  onNewIn: (path: string) => void;
  onRename: (path: string, anchor: HTMLElement | null) => void;
}) {
  const shown = useMemo(() => notes.filter((n) => !query || hayOf(n).includes(query)), [notes, query]);
  const open = useMemo(() => {
    const out = new Set<string>();
    const add = (folder: string) => {
      const parts = cleanFolder(folder).split('/').filter(Boolean);
      parts.forEach((_, i) => out.add(parts.slice(0, i + 1).join('/')));
    };
    if (query) shown.forEach((n) => add(n.folder));
    else add(notes.find((n) => n.id === selected)?.folder ?? '');
    return out;
  }, [shown, notes, query, selected]);

  const nodes = useMemo(() => {
    const root: FolderNode = { notes: [], folders: new Map() };
    for (const n of shown) {
      let at = root;
      for (const part of cleanFolder(n.folder).split('/').filter(Boolean)) {
        if (!at.folders.has(part)) at.folders.set(part, { notes: [], folders: new Map() });
        at = at.folders.get(part)!;
      }
      at.notes.push(n);
    }
    const build = (at: FolderNode, prefix: string): TreeNode[] => [
      ...[...at.folders.keys()]
        .sort((a, b) => a.localeCompare(b))
        .map((name): TreeNode => {
          const path = prefix ? `${prefix}/${name}` : name;
          return {
            key: `folder:${path}`,
            label: name,
            icon: 'tabler/folder',
            open: open.has(path),
            extra: (
              <Menu
                label={t('notes.folder_actions', { name })}
                items={[
                  {
                    label: t('notes.folder_rename'),
                    icon: 'tabler/pencil',
                    run: () =>
                      onRename(
                        path,
                        document.querySelector<HTMLElement>(`[data-key="${CSS.escape(`folder:${path}`)}"] .tree-extra button`),
                      ),
                  },
                  { label: t('notes.folder_new_note'), icon: 'tabler/plus', run: () => onNewIn(path) },
                ]}
              />
            ),
            children: build(at.folders.get(name)!, path),
          };
        }),
      ...at.notes.map(
        (n): TreeNode => ({
          key: n.id,
          label: n.title || t('notes.untitled'),
          icon: n.pinned ? 'tabler/pin' : undefined,
        }),
      ),
    ];
    return build(root, '');
  }, [shown, open, onNewIn, onRename]);

  if (!notes.length) return <p className="empty">{t('notes.empty')}</p>;
  if (!shown.length) return <p className="empty">{t('notes.no_match')}</p>;
  return (
    <Tree
      key={query ? `q:${query}` : 'all'}
      label={t('notes.list_aria')}
      nodes={nodes}
      selected={selected}
      onSelect={(k) => {
        if (!k.startsWith('folder:')) onSelect(k);
      }}
    />
  );
}
