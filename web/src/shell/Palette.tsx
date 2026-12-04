// The command palette (port of palette.js): go to a screen, a check-in, a task view, a task or a note, or capture a thought.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isOn } from '/js/modules.js';
import { keyFor, keyLabel } from '/js/keymap.js';
import { DEFAULT_ICONS, kindIconValue } from '/js/icons.js';
import { screenName } from '/js/names.js';
import { fuzzyScore } from '/js/tasks.js';
import { Icon, Input, Popover, notify } from '../ui';
import { MicButton } from '../editor/MicButton';
import { captureText } from '../inbox/model';
import { allNotes, createNote, noteHref } from '../notes/model';
import { allTasks, quickTask } from '../tasks/actions';
import { editHash, viewsOn, VIEW_ICONS } from '../tasks/model';
import { t, text } from '../xo/text';
import { toggleColourful } from './keys';

const MAX = 12;

interface Command {
  group: string;
  label: string;
  icon: string;
  search: string;
  run: () => void;
}

const fail = (err: unknown) => notify(err instanceof Error ? err.message : String(err), { kind: 'bad' });
const icon = (key: string) => (window.XOLook as any)?.prefs?.icons?.[key] || (DEFAULT_ICONS as Record<string, string>)[key] || 'tabler/circle';
const item = (group: string, label: string, ico: string, run: () => void): Command => ({
  group,
  label,
  icon: ico,
  run,
  search: `${t(`palette.groups.${group}`)} ${label}`,
});

/** Opens the command palette from anywhere (a key, More's search button). */
export const openPalette = (): void => {
  window.dispatchEvent(new Event('xo:palette'));
};

// Built each time the palette opens, so new screens and new tasks appear without a second list to keep.
function commands(): Command[] {
  const go = Object.keys(text('app.nav') as Record<string, string>)
    .filter((key) => isOn(key))
    .map((key) =>
      item('go', screenName(key), icon(key), () => {
        location.hash = `#/${key}`;
      }),
    );
  const checkins = ['morning', 'evening', 'weekly']
    .filter(() => isOn('checkin'))
    .map((type) =>
      item('checkins', t(`palette.checkin_names.${type}`), kindIconValue(`checkin_${type}`) || 'tabler/heart', () => {
        location.hash = `#/checkin/${type}`;
      }),
    );
  const views = isOn('tasks')
    ? viewsOn().map((v) =>
        item('views', t(`lists.tasks.views.${v}`), VIEW_ICONS[v], () => {
          location.hash = `#/tasks/${v}`;
        }),
      )
    : [];
  const open = isOn('tasks')
    ? allTasks()
        .filter((i) => i.data.status !== 'done' && !i.data.archived)
        .map((i) =>
          item('tasks', i.data.title, 'tabler/checkbox', () => {
            location.hash = editHash(i.id);
          }),
        )
    : [];
  const notes = isOn('notes')
    ? [
        item('notes', t('palette.new_note'), 'tabler/plus', () => {
          createNote()
            .then((id) => {
              location.hash = noteHref(id);
            })
            .catch(fail);
        }),
        ...allNotes().map((n) =>
          item('notes', n.title || t('notes.untitled'), 'tabler/notes', () => {
            location.hash = noteHref(n.id);
          }),
        ),
      ]
    : [];
  const colourful = item('go', t('palette.colourful'), 'tabler/palette', toggleColourful);
  return [colourful, ...go, ...checkins, ...views, ...open, ...notes];
}

const captureCommand = (raw: string): Command => ({
  group: 'capture',
  label: raw,
  icon: 'tabler/inbox',
  search: raw,
  run: () => void captureText(raw, 'palette').catch(fail),
});
const addCommand = (raw: string): Command => ({
  group: 'add',
  label: raw,
  icon: 'tabler/plus',
  search: raw,
  run: () => void quickTask(raw).catch(fail),
});

/** The rows for a typed line: matches first, then capture and add offers. */
function rowsFor(all: Command[], raw: string): Command[] {
  let shown = raw
    ? all
        .map((c) => ({ c, s: fuzzyScore(raw, c.search) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, MAX)
        .map((x) => x.c)
    : all.slice(0, MAX);
  // Text that matches no command is offered as a capture first, then as a task; with matches, capture comes last.
  if (raw && isOn('tasks.inbox')) {
    shown = shown.length ? [...shown, captureCommand(raw)] : [captureCommand(raw), ...(isOn('tasks') ? [addCommand(raw)] : [])];
  } else if (!shown.length && raw && isOn('tasks')) shown = [addCommand(raw)];
  return shown;
}

/** The palette popover. Mounted once in the shell; opens on the `xo:palette` event. */
export function Palette() {
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState<Command[]>([]);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const openRef = useRef(false);
  openRef.current = open;
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const on = () => {
      if (openRef.current || document.querySelector('dialog[open]:modal')) return;
      setAll(commands());
      setQ('');
      setActive(0);
      setOpen(true);
    };
    window.addEventListener('xo:palette', on);
    return () => window.removeEventListener('xo:palette', on);
  }, []);
  useEffect(() => {
    // Effects run after the popover's own layout effect has shown the dialog, so this focus is not taken back.
    if (open) document.querySelector<HTMLInputElement>('[data-palette-box]')?.focus();
  }, [open]);

  const raw = q.trim();
  const shown = useMemo(() => rowsFor(all, raw), [all, raw]);
  const at = Math.max(0, Math.min(active, shown.length - 1));
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [at, shown]);

  const close = useCallback(() => setOpen(false), []);
  const run = (c: Command) => {
    setOpen(false);
    c.run();
  };
  const speak = useCallback((said: string) => {
    setQ((v) => (v && !/\s$/.test(v) ? `${v} ` : v) + said);
    setActive(0);
  }, []);

  let last = '';
  return (
    <Popover open={open} title={t('palette.heading')} form={false} wide onClose={close}>
      <div className="tw:flex tw:gap-2 tw:items-center">
        <Input
          type="text"
          data-palette-box=""
          className="tw:flex-1 tw:min-w-0"
          placeholder={t('palette.placeholder')}
          aria-label={t('palette.placeholder')}
          autoComplete="off"
          role="combobox"
          aria-controls="pal-list"
          aria-expanded="true"
          aria-autocomplete="list"
          aria-activedescendant={shown.length ? `pal-${at}` : ''}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              if (shown.length) setActive((at + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length);
            } else if (e.key === 'Enter') {
              e.preventDefault();
              if (shown[at]) run(shown[at]);
            }
          }}
        />
        <MicButton onText={speak} />
      </div>
      <ul id="pal-list" role="listbox" className="list" aria-label={t('palette.list_aria')} ref={listRef}>
        {shown.map((c, n) => {
          const head = c.group !== last;
          last = c.group;
          return (
            <PaletteRow key={`${c.group}:${n}:${c.label}`} head={head} cmd={c} n={n} on={n === at} onRun={() => run(c)} />
          );
        })}
      </ul>
      <p className="hint">
        {t('palette.hint', { palette: keyLabel(keyFor('global.palette')), alt: keyLabel(keyFor('global.palette_alt')) })}
      </p>
    </Popover>
  );
}

function PaletteRow({ head, cmd, n, on, onRun }: { head: boolean; cmd: Command; n: number; on: boolean; onRun: () => void }) {
  return (
    <>
      {head ? (
        <li className="pal-group" role="presentation">
          {t(`palette.groups.${cmd.group}`)}
        </li>
      ) : null}
      <li id={`pal-${n}`} role="option" aria-selected={on} className={on ? 'on' : ''} onClick={onRun}>
        <Icon value={cmd.icon} />
        <span>{cmd.label}</span>
      </li>
    </>
  );
}
