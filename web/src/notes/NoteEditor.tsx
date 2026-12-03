import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as lkp from '/js/lkp.js';
import { tagIcon } from '/js/taskicons.js';
import * as store from '/js/store.js';
import { MdEditor } from '../editor/MdEditor';
import { CustomFields } from '../lists/CustomFields';
import { ChipSet } from '../tasks/fields';
import { Button, Field, IconButton, Input, notify } from '../ui';
import { useStore } from '../xo/store';
import { t } from '../xo/text';
import { allNotes, backlinks, cleanFolder, folderPaths, KIND, linksIn, noteHref, TAGS, type Note } from './model';

const SAVE_MS = 600;
const fail = (err: Error) => notify(err.message, { kind: 'bad' });

/** One open note: title, folder, tags, the Markdown editor, custom fields, links, autosave and delete. Give it a key per note. */
export function NoteEditor({ id, onBack }: { id: string; onBack: () => void }) {
  const version = useStore((s) => s.version(), []);
  const [note, setNote] = useState<Note | null>(() => allNotes().find((n) => n.id === id) ?? null);
  const [status, setStatus] = useState('');
  const [armed, setArmed] = useState(false);
  const noteRef = useRef(note);
  const dirty = useRef(false);
  const gone = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const n = noteRef.current;
    if (!dirty.current || gone.current || !n) return;
    dirty.current = false;
    try {
      const { id: _id, ...rest } = n;
      await store.save(
        KIND,
        id,
        { ...store.get(id)?.data, ...rest, folder: cleanFolder(n.folder), updated: new Date().toISOString() },
        { silent: true },
      );
      setStatus(t('notes.saved'));
    } catch (err) {
      dirty.current = true;
      setStatus((err as Error).message);
    }
  }, [id]);

  const change = (patch: Partial<Note>) => {
    if (!noteRef.current) return;
    const next = { ...noteRef.current, ...patch };
    noteRef.current = next;
    setNote(next);
    dirty.current = true;
    setStatus(t('notes.saving'));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_MS);
  };

  useEffect(() => {
    const hide = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      void flush();
    };
  }, [flush]);

  const notes = useMemo(() => allNotes(), [version]); // eslint-disable-line react-hooks/exhaustive-deps
  const folders = useMemo(() => folderPaths(notes), [notes]);
  const tagRows = lkp.rows(TAGS, { all: true });
  const tagOptions = useMemo(
    () =>
      tagRows
        .filter((r) => r.active !== false || (note?.tags ?? []).includes(r.id))
        .map((r) => ({ value: r.id, label: r.name, icon: tagIcon(r.id, tagRows) })),
    [tagRows, note?.tags],
  );
  const body = note?.body ?? '';
  const linked = useMemo(() => linksIn(body).filter((x) => store.get(x)), [body, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const back = useMemo(() => backlinks(id, notes), [id, notes]);
  if (!note) return null;
  const titleOf = (nid: string) => String(store.get(nid)?.data?.title || '') || t('notes.untitled');

  const remove = () => {
    if (!armed) {
      setArmed(true);
      return;
    }
    gone.current = true;
    clearTimeout(timer.current);
    store
      .remove(id)
      .then(() => {
        location.hash = '#/notes';
      })
      .catch((err: Error) => {
        gone.current = false;
        setStatus(err.message);
      });
  };

  return (
    <div className="tw:flex tw:flex-col tw:gap-3" data-note-editor={id}>
      <div className="tw:flex tw:items-center tw:justify-between tw:gap-2">
        <IconButton
          icon="tabler/arrow-left"
          label={t('notes.back')}
          className="tw:lg:hidden"
          data-fk="note-back"
          onClick={() => void flush().then(onBack).catch(fail)}
        />
        <IconButton
          icon={note.pinned ? 'tabler/pinned-off' : 'tabler/pin'}
          label={t(note.pinned ? 'notes.unpin' : 'notes.pin')}
          aria-pressed={note.pinned}
          data-fk="note-pin"
          onClick={() => change({ pinned: !note.pinned })}
        />
      </div>
      <Input
        type="text"
        className="tw:text-lg tw:font-semibold"
        data-focus="note-title"
        aria-label={t('notes.title_aria')}
        placeholder={t('notes.untitled')}
        autoComplete="off"
        value={note.title}
        onChange={(e) => change({ title: e.target.value })}
      />
      <Field label={t('notes.folder')} htmlFor="note-folder">
        <Input
          id="note-folder"
          list="note-folders"
          placeholder={t('notes.folder_none')}
          autoComplete="off"
          value={note.folder}
          onChange={(e) => change({ folder: e.target.value })}
        />
        <datalist id="note-folders">
          {folders.map((f) => (
            <option key={f} value={f} />
          ))}
        </datalist>
      </Field>
      <Field label={t('notes.tags')}>
        <ChipSet
          label={t('notes.tags')}
          options={tagOptions}
          value={note.tags}
          multi
          kind="tag"
          fk="note-tags"
          onChange={(tags) => change({ tags })}
        />
      </Field>
      <MdEditor
        id="note-body"
        fk="note-body"
        label={t('notes.body_aria')}
        rows={14}
        noteLinks
        placeholder={t('notes.editor.r.placeholder')}
        value={note.body}
        onChange={(md) => change({ body: md })}
      />
      <CustomFields kind="note" idPrefix="note" value={note.custom} onChange={(custom) => change({ custom })} />
      <section className="note-links" aria-label={t('notes.r.links_aria')}>
        {linked.length ? (
          <>
            <h3>{t('notes.r.links_to')}</h3>
            <ul className="list links">
              {linked.map((nid) => (
                <li key={nid}>
                  <a href={noteHref(nid)}>{titleOf(nid)}</a>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {back.length ? (
          <>
            <h3>{t('notes.r.linked_from')}</h3>
            <ul className="list links">
              {back.map((n) => (
                <li key={n.id}>
                  <a href={noteHref(n.id)}>{n.title || t('notes.untitled')}</a>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {!linked.length && !back.length ? <p className="hint">{t('notes.r.no_links')}</p> : null}
      </section>
      <p className="hint" role="status">
        {status}
      </p>
      <Button variant="danger" className="small" data-fk="note-delete" onClick={remove}>
        {armed ? t('notes.delete_confirm') : t('notes.delete')}
      </Button>
    </div>
  );
}
