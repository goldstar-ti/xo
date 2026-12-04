import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as lkp from '/js/lkp.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { ALL_ICON, tagIcon } from '/js/taskicons.js';
import { matchKey } from '/js/keymap.js';
import { toggleAllSource } from '../editor/sources';
import { useScreenKeys } from '../shell/keys';
import { NoteEditor } from '../notes/NoteEditor';
import { NoteList } from '../notes/NoteList';
import { allNotes, createNote, loadTagFilter, noteHref, renameFolder, saveTagFilter, TAGS } from '../notes/model';
import { Button, Chip, Form, Input, notify, Popover, type FormValues } from '../ui';
import { useStore } from '../xo/store';
import { t } from '../xo/text';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });

/** Notes screen in XOR (/r/#/notes): a tree of folders and notes beside the open note, with search and tag chips. */
export default function Notes({ params }: { params: string[] }) {
  const version = useStore((s) => s.version(), []);
  const selected = params[0] ? decodeURIComponent(params[0]) : null;
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  const [tags, setTags] = useState<Set<string>>(() => loadTagFilter());
  const [renaming, setRenaming] = useState<{ path: string; name: string } | null>(null);
  const anchorRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setQ(input.trim().toLowerCase()), 250);
    return () => clearTimeout(id);
  }, [input]);

  const every = useMemo(() => allNotes(), [version]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of every) for (const id of n.tags) m.set(id, (m.get(id) || 0) + 1);
    return m;
  }, [every]);
  const allTagRows = lkp.rows(TAGS, { all: true });
  const used = allTagRows.filter((r) => r.active !== false && counts.has(r.id));
  const filtered = useMemo(
    () => (tags.size ? every.filter((n) => n.tags.some((id) => tags.has(id))) : every),
    [every, tags],
  );

  const missing = !!selected && !store.get(selected);
  useEffect(() => {
    if (missing && store.all().length) {
      notify(t('notes.r.not_found'));
      location.hash = '#/notes';
    }
  }, [missing]);

  const newNote = useCallback((folder = '') => {
    createNote(folder)
      .then((nid) => {
        location.hash = noteHref(nid);
        requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-focus="note-title"]')?.focus());
      })
      .catch(fail);
  }, []);
  const rename = useCallback((path: string, anchor: HTMLElement | null) => {
    anchorRef.current = anchor;
    setRenaming({ path, name: path.split('/').pop() || '' });
  }, []);
  const select = useCallback((id: string) => {
    location.hash = noteHref(id);
  }, []);

  useScreenKeys('notes', (e) => {
    if (document.querySelector('.xo-menu')) return false;
    const action = matchKey('notes', e);
    if (action === 'notes.new') newNote();
    else if (action === 'notes.search') document.querySelector<HTMLElement>('[data-focus="notes-search"]')?.focus();
    else if (action === 'notes.preview') return toggleAllSource();
    else return false;
    return true;
  });

  const toggleTag = (id: string) => {
    const next = new Set(tags);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    saveTagFilter(next);
    setTags(next);
  };
  const clearTags = () => {
    const next = new Set<string>();
    saveTagFilter(next);
    setTags(next);
  };

  const open = !!selected && !missing;
  const shownTags = used.filter((r) => counts.has(r.id));

  return (
    <div className="screen screen-fit notes tw:flex tw:flex-col tw:gap-4" data-notes-screen="">
      <header className="page-head">
        <h1>{screenName('notes')}</h1>
        <div className="actions">
          <Button variant="primary" data-fk="notes-new" onClick={() => newNote()}>
            {t('notes.new')}
          </Button>
        </div>
      </header>
      <div className={open ? 'tw:grid tw:gap-6 tw:items-start tw:lg:grid-cols-[minmax(16rem,22rem)_minmax(0,1fr)]' : undefined}>
        <div className={`tw:min-w-0 tw:flex tw:flex-col tw:gap-3${open ? ' tw:hidden tw:lg:flex' : ''}`}>
          <Input
            type="text"
            role="searchbox"
            data-focus="notes-search"
            placeholder={t('notes.search')}
            aria-label={t('notes.search')}
            autoComplete="off"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') (e.target as HTMLElement).blur();
            }}
          />
          <div className="chips" role="group" aria-label={t('notes.filter_aria')} hidden={!shownTags.length}>
            <Chip kind="tag" pressed={!tags.size} onClick={clearTags}>
              {t('notes.filter_all')}
            </Chip>
            {shownTags.map((r) => (
              <Chip
                key={r.id}
                kind="tag"
                pressed={tags.has(r.id)}
                icon={tagIcon(r.id, allTagRows) || ALL_ICON}
                count={counts.get(r.id)}
                onClick={() => toggleTag(r.id)}
              >
                {r.name}
              </Chip>
            ))}
          </div>
          <NoteList
            notes={filtered}
            selected={open ? selected : null}
            query={q}
            onSelect={select}
            onNewIn={newNote}
            onRename={rename}
          />
        </div>
        <section
          aria-label={t('notes.detail_aria')}
          className={
            open ? 'tw:min-w-0 tw:rounded-xo tw:border-rule tw:border-line tw:bg-surface tw:p-4' : 'tw:hidden'
          }
        >
          {open ? <NoteEditor key={selected} id={selected} onBack={() => (location.hash = '#/notes')} /> : null}
        </section>
      </div>
      <Popover open={!!renaming} form title={t('notes.folder_rename')} anchorRef={anchorRef} onClose={() => setRenaming(null)}>
        {renaming ? (
          <Form
            fk="folder-form"
            idPrefix="nf"
            fields={[{ name: 'name', label: t('notes.folder_name'), type: 'text', required: true }]}
            values={{ name: renaming.name }}
            onChange={(v: FormValues) => setRenaming({ ...renaming, name: String(v.name ?? '') })}
            onCancel={() => setRenaming(null)}
            onSubmit={async (v) => {
              const to = await renameFolder(renaming.path, String(v.name ?? ''));
              if (to === null) return t('notes.folder_name');
              setRenaming(null);
            }}
          />
        ) : null}
      </Popover>
    </div>
  );
}
