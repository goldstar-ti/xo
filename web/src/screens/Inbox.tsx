// The Inbox: drop a thought from anywhere, then sort each entry into where it belongs.
import { useEffect, useRef, useState } from 'react';
import { fmtDay, fmtTime, today } from '/js/core.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { t } from '../xo/text';
import { useStore } from '../xo/store';
import { Button, Field, IconButton, Input, VirtualList, notify } from '../ui';
import { AppointmentForm } from '../diary/AppointmentForm';
import { TaskForm } from '../tasks/TaskForm';
import { captureText, fileAs, inboxList, taskPreset, type FileTo, type InboxEntry } from '../inbox/model';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
const pad = (n: number) => String(n).padStart(2, '0');

function when(at: string): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return '';
  return `${fmtDay(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`)} ${fmtTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`)}`;
}

type Form = { kind: 'task'; entry: InboxEntry; preset: Record<string, unknown> } | { kind: 'appointment'; entry: InboxEntry; text: string };

/** The one-entry processing panel. */
function Panel({ entry, onFiled, onSkip, onForm }: {
  entry: InboxEntry;
  onFiled: () => void;
  onSkip: () => void;
  onForm: (f: Form) => void;
}) {
  const [text, setText] = useState(entry.text);
  const [tab, setTab] = useState<'' | 'waiting' | 'tickler'>('');
  const [who, setWho] = useState('');
  const [chase, setChase] = useState('');
  const [day, setDay] = useState('');
  useEffect(() => { document.getElementById('inbox-text')?.focus(); }, []);
  const read = () => text.trim() || entry.text;
  const file = (to: FileTo, extra: { who?: string; chase?: string; day?: string } = {}) =>
    fileAs(entry, to, { text: read(), ...extra }).then(onFiled).catch(fail);
  const choice = (key: string, run: () => void) => (
    <li key={key}><Button variant="ghost" data-to={key} onClick={run}>{t(`inbox.to.${key}`)}</Button></li>
  );
  return (
    <section className="card tw:flex tw:flex-col tw:gap-3" aria-label={t('inbox.to.heading')}>
      <h2>{t('inbox.to.heading')}</h2>
      <Input type="text" id="inbox-text" className="tw:w-full" value={text} aria-label={t('inbox.text_label')} autoComplete="off" onChange={(e) => setText(e.target.value)} />
      <ul className="tw:flex tw:flex-wrap tw:gap-2 tw:list-none tw:p-0" aria-label={t('inbox.to.heading')}>
        {choice('task', () => { taskPreset(read()).then((preset) => onForm({ kind: 'task', entry, preset })).catch(fail); })}
        {choice('project', () => file('project'))}
        {choice('appointment', () => onForm({ kind: 'appointment', entry, text: read() }))}
        {choice('note', () => file('note'))}
        {choice('someday', () => file('someday'))}
        {choice('waiting', () => setTab('waiting'))}
        {choice('tickler', () => setTab('tickler'))}
        {choice('bin', () => file('bin'))}
      </ul>
      <div className="tw:flex tw:flex-col tw:gap-2">
        {tab === 'waiting' ? (
          <>
            <Field label={t('inbox.waiting_who')} htmlFor="inbox-who"><Input type="text" id="inbox-who" autoComplete="off" value={who} onChange={(e) => setWho(e.target.value)} /></Field>
            <Field label={t('inbox.waiting_chase')} htmlFor="inbox-chase"><Input type="date" id="inbox-chase" value={chase} onChange={(e) => setChase(e.target.value)} /></Field>
            <Button variant="primary" onClick={() => file('waiting', { who, chase })}>{t('inbox.save')}</Button>
          </>
        ) : null}
        {tab === 'tickler' ? (
          <>
            <Field label={t('inbox.tickler_day')} htmlFor="inbox-defer"><Input type="date" id="inbox-defer" value={day} onChange={(e) => setDay(e.target.value)} /></Field>
            <Button variant="primary" onClick={() => { if (day) file('tickler', { day }); }}>{t('inbox.save')}</Button>
          </>
        ) : null}
      </div>
      <div><Button variant="ghost" onClick={onSkip}>{t('inbox.skip')}</Button></div>
    </section>
  );
}

/** The Inbox screen. */
export default function Inbox() {
  const list = useStore(() => inboxList());
  const [queue, setQueue] = useState<string[]>([]);
  const [finished, setFinished] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [value, setValue] = useState('');
  const actionsRef = useRef<HTMLDivElement>(null);

  const ids = new Set(list.map((e) => e.id));
  const live = queue.filter((id) => ids.has(id));
  const current = live.length ? list.find((e) => e.id === live[0]) || null : null;

  const start = (next: string[]) => { setQueue(next); setFinished(false); };
  // After an entry is filed: the next one, or the list with the done message.
  const next = (id: string) => {
    const rest = queue.filter((x) => x !== id);
    setQueue(rest);
    setFinished(!rest.length);
  };
  const add = () => {
    const v = value.trim();
    if (!v) return;
    setValue('');
    void captureText(v, 'capture').then(() => document.querySelector<HTMLInputElement>('[data-focus="inbox-capture"]')?.focus());
  };
  const removeEntry = (id: string) => store.remove(id).then(() => next(id)).catch(fail);

  let body;
  if (current) {
    body = <Panel key={current.id} entry={current} onFiled={() => next(current.id)} onSkip={() => next(current.id)} onForm={setForm} />;
  } else if (!list.length) {
    body = <p className="hint">{t(finished ? 'inbox.empty_done' : 'inbox.empty')}</p>;
  } else {
    const row = (e: InboxEntry) => (
      <>
        <div className="tw:flex-1 tw:min-w-0">
          <div>{e.text}</div>
          <div className="hint">{t('inbox.captured_at', { when: when(e.at) })}</div>
        </div>
        <Button variant="ghost" data-act="process" onClick={() => start([e.id])}>{t('inbox.process')}</Button>
        <IconButton icon="tabler/trash" label={t('inbox.delete')} onClick={() => { fileAs(e, 'bin').catch(fail); }} />
      </>
    );
    body = list.length > 100 ? (
      <VirtualList
        items={list}
        getKey={(e) => e.id}
        label={t('inbox.list_aria')}
        render={row}
        rowProps={(e) => ({ 'data-inbox-id': e.id, className: 'tw:flex tw:items-center tw:gap-2' })}
      />
    ) : (
      <ul className="list" aria-label={t('inbox.list_aria')}>
        {list.map((e) => (
          <li key={e.id} data-inbox-id={e.id} className="tw:flex tw:items-center tw:gap-2">{row(e)}</li>
        ))}
      </ul>
    );
  }

  return (
    <div className="screen screen-fit inbox tw:flex tw:flex-col tw:gap-4">
      <header className="page-head">
        <h1>{screenName('inbox')}</h1>
        <div className="actions" ref={actionsRef}>
          {list.length > 1 && !current ? (
            <Button variant="ghost" data-act="process-all" onClick={() => start(list.slice().reverse().map((e) => e.id))}>{t('inbox.process_all')}</Button>
          ) : null}
        </div>
      </header>
      <div className="tw:flex tw:gap-2 tw:items-center">
        <Input
          type="text"
          className="tw:flex-1 tw:min-w-0"
          data-focus="inbox-capture"
          placeholder={t('inbox.capture_placeholder')}
          aria-label={t('inbox.capture_label')}
          autoComplete="off"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
        />
        <Button variant="primary" onClick={add}>{t('inbox.capture_button')}</Button>
      </div>
      {body}
      {form?.kind === 'task' ? (
        <TaskForm key={form.entry.id} preset={form.preset} anchorRef={actionsRef} onSaved={() => { void removeEntry(form.entry.id); }} onClose={() => setForm(null)} />
      ) : null}
      {form?.kind === 'appointment' ? (
        <AppointmentForm
          key={form.entry.id}
          preset={{ title: form.text, date: today() }}
          anchorRef={actionsRef}
          onSaved={() => { void removeEntry(form.entry.id); }}
          onClose={() => setForm(null)}
        />
      ) : null}
    </div>
  );
}
