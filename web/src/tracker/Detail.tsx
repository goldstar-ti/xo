import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as M from '/js/tracker/model.js';
import { loadNobbieItem, nobbieLink } from '/js/tracker/nobbie.js';
import { fmtDay, fmtTime, hm } from '/js/core.js';
import { MdEditor } from '../editor/MdEditor';
import { Markdown } from '../editor/Markdown';
import { CustomFields } from '../lists/CustomFields';
import { Button, Checkbox, Chip, Field, IconButton, Input, Select, Textarea, notify, type InputProps } from '../ui';
import { notifyUndo, tracked } from '../xo/undo';
import { t } from '../xo/text';
import type { Ctx } from './state';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
const when = (iso: string) => (iso ? `${fmtDay(iso.slice(0, 10))}, ${fmtTime(hm(new Date(iso)))}` : '');

function Section({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="tw:flex tw:flex-col tw:gap-2 tw:border-t tw:border-line tw:pt-3">
      <h3 className="tw:text-base">{title}</h3>
      {children}
    </section>
  );
}

/** A one-line field that saves when the focus leaves it, or on Enter. */
function SaveText({ value, onSave, ...rest }: { value: string; onSave: (v: string) => Promise<void> } & Omit<InputProps, 'value' | 'defaultValue' | 'onBlur'>) {
  return (
    <Input
      key={value}
      defaultValue={value}
      {...rest}
      onBlur={(e) => { if (e.target.value !== value) onSave(e.target.value).catch(fail); }}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); rest.onKeyDown?.(e); }}
    />
  );
}

/** A Markdown box that saves when the focus leaves it, and when the item is closed or changed. */
function MdSaved({ value, label, id, rows, onSave }: { value: string; label: string; id: string; rows: number; onSave: (v: string) => Promise<void> }) {
  const latest = useRef(value);
  const saved = useRef(value);
  const save = useRef(onSave);
  save.current = onSave;
  const flush = useCallback(() => {
    if (latest.current === saved.current) return;
    saved.current = latest.current;
    save.current(latest.current).catch(fail);
  }, []);
  useEffect(() => flush, [flush]);
  return (
    <Field label={label} htmlFor={id}>
      <div onBlur={flush}>
        <MdEditor value={value} label={label} id={id} rows={rows} compact onChange={(m) => { latest.current = m; }} />
      </div>
    </Field>
  );
}

function Fields({ it }: { it: M.PmItem }) {
  const l = M.lists(it.project);
  const key = it.id;
  return (
    <div className="fields">
      {M.FIELDS.map((f) => {
        const cur = String((it as unknown as Record<string, unknown>)[f] || '');
        const opts = (l[f] || []).map((x): [string, string] => [x.v, x.v]);
        if (cur && !opts.some(([v]) => v === cur)) opts.unshift([cur, cur]);
        return (
          <Field key={f} label={t(`tracker.fields.${f}`)} htmlFor={`tr-f-${f}`} half>
            <Select id={`tr-f-${f}`} data-field={f} value={cur} options={opts} onChange={(e) => { M.updateItem(key, { [f]: e.target.value }).catch(fail); }} />
          </Field>
        );
      })}
      <Field label={t('tracker.fields.due')} htmlFor="tr-f-due" hint={M.isOverdue(it) ? t('tracker.detail.overdue') : undefined} half>
        <SaveText id="tr-f-due" type="date" value={it.due || ''} onSave={(v) => M.updateItem(key, { due: v })} />
      </Field>
      <Field label={t('tracker.fields.labels')} htmlFor="tr-f-labels" half>
        <Labels it={it} />
      </Field>
    </div>
  );
}

function Labels({ it }: { it: M.PmItem }) {
  const [text, setText] = useState('');
  const [addToList, setAddToList] = useState(true);
  const known = useMemo(
    () => [...new Set([...M.lists(it.project).labels.map((x) => x.v), ...M.labelsIn(it.project)])].sort(),
    [it], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const have = it.labels || [];
  const typed = M.normaliseLabels(text).filter((n) => !have.includes(n));
  const fresh = typed.filter((n) => !known.includes(n));
  const add = async () => {
    if (!typed.length) return;
    try {
      if (addToList) for (const n of fresh) await M.addProjectLabel(it.project, n);
      await M.updateItem(it.id, { labels: [...have, ...typed] });
      setText('');
    } catch (err) { fail(err as Error); }
  };
  return (
    <div className="tw:flex tw:flex-col tw:gap-2">
      {have.length ? (
        <div className="chips" role="group" aria-label={t('tracker.fields.labels')}>
          {have.map((l) => (
            <Chip key={l} pressed tick={false} icon="tabler/x" onClick={() => { M.updateItem(it.id, { labels: have.filter((x) => x !== l) }).catch(fail); }}>{l}</Chip>
          ))}
        </div>
      ) : null}
      <Input
        id="tr-f-labels"
        list="tr-labels"
        placeholder={t('tracker.detail.labels_hint')}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void add(); } }}
      />
      <datalist id="tr-labels">{known.map((l) => <option key={l} value={l} />)}</datalist>
      {fresh.length ? (
        <label className="tw:inline-flex tw:items-center tw:gap-2">
          <Checkbox checked={addToList} onChange={(e) => setAddToList(e.target.checked)} />
          {t('tracker.r.add_label', { name: fresh.join(', ') })}
        </label>
      ) : null}
    </div>
  );
}

function Checklist({ it }: { it: M.PmItem }) {
  const [text, setText] = useState('');
  const list = (it.checklist || []).map((c) => ({ ...c }));
  const save = (next: { t: string; done: boolean }[]) => { M.setChecklist(it.id, next).catch(fail); };
  const done = list.filter((c) => c.done).length;
  return (
    <Section title={list.length ? t('tracker.detail.checklist_n', { done, all: list.length }) : t('tracker.detail.checklist')}>
      <ul className="tw:flex tw:flex-col tw:gap-1">
        {list.map((c, i) => (
          <li key={i} className="tw:flex tw:items-center tw:gap-2">
            <Checkbox checked={!!c.done} aria-label={c.t} onChange={(e) => save(list.map((x, j) => (j === i ? { ...x, done: e.target.checked } : x)))} />
            <span className={`tw:flex-1 ${c.done ? 'tw:line-through tw:text-muted' : ''}`}>{c.t}</span>
            <IconButton icon="tabler/cancel" label={t('tracker.detail.check_remove', { name: c.t })} className="small" onClick={() => save(list.filter((_, j) => j !== i))} />
          </li>
        ))}
      </ul>
      <Input
        placeholder={t('tracker.detail.check_add')}
        aria-label={t('tracker.detail.check_add')}
        data-focus="check"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !text.trim()) return;
          e.preventDefault();
          save([...list, { t: text.trim(), done: false }]);
          setText('');
        }}
      />
    </Section>
  );
}

function Links({ it, ctx }: { it: M.PmItem; ctx: Ctx }) {
  const l = M.lists(it.project);
  const [type, setType] = useState(l.link[0]?.v || '');
  const [target, setTarget] = useState('');
  const rows = M.linksFor(it.id);
  const add = async () => {
    const other = M.byRef(target.trim());
    if (!other) { notify(t('tracker.detail.link_unknown'), { kind: 'bad' }); return; }
    try { await M.addLink(it.id, other.id, type); setTarget(''); } catch (err) { fail(err as Error); }
  };
  return (
    <Section title={t('tracker.detail.links')}>
      {rows.length ? (
        <ul className="tw:flex tw:flex-col tw:gap-1">
          {rows.map((x) => (
            <li key={`${x.item.id}:${x.type}:${x.own}`} className="tw:flex tw:items-center tw:gap-2">
              <span className="tw:text-muted tw:text-sm tw:w-28">{x.label}</span>
              <button type="button" className="tw:border-0 tw:bg-transparent tw:p-0 tw:flex-1 tw:text-left tw:cursor-pointer tw:text-leaf" onClick={() => ctx.select(x.item.id)}>
                {M.ref(x.item)} {x.item.title}{M.isClosed(x.item) ? ` (${x.item.status})` : ''}
              </button>
              <IconButton
                icon="tabler/cancel"
                label={t('tracker.detail.link_remove', { ref: M.ref(x.item) })}
                className="small"
                onClick={() => { (x.own ? M.removeLink(it.id, x.item.id, x.type) : M.removeLink(x.item.id, it.id, x.type)).catch(fail); }}
              />
            </li>
          ))}
        </ul>
      ) : null}
      <div className="tw:flex tw:flex-wrap tw:gap-2">
        <Select className="tw:w-auto" aria-label={t('tracker.detail.link_type')} value={type} options={l.link.map((x): [string, string] => [x.v, x.v])} onChange={(e) => setType(e.target.value)} />
        <Input
          list="tr-refs"
          placeholder={t('tracker.detail.link_target')}
          aria-label={t('tracker.detail.link_target')}
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void add(); } }}
        />
        <Button className="small" onClick={() => { void add(); }}>{t('tracker.detail.link_add')}</Button>
        <datalist id="tr-refs">
          {M.items().filter((o) => o.id !== it.id).map((o) => <option key={o.id} value={M.ref(o)}>{o.title}</option>)}
        </datalist>
      </div>
    </Section>
  );
}

function Closing({ it }: { it: M.PmItem }) {
  const closes = M.lists(it.project).status.filter((s) => s.closed);
  const [status, setStatus] = useState(closes[0]?.v || '');
  const [why, setWhy] = useState('');
  if (M.isClosed(it)) {
    return (
      <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
        <span className="tw:text-muted">
          {it.closed_at ? t('tracker.detail.closed_on', { day: fmtDay(it.closed_at.slice(0, 10)) }) : t('tracker.detail.closed')}
          {it.resolution ? `: ${it.resolution}` : ''}
        </span>
        <Button className="small" onClick={() => { M.reopenItem(it.id).catch(fail); }}>{t('tracker.detail.reopen')}</Button>
      </div>
    );
  }
  return (
    <div className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
      <Select className="tw:w-auto" aria-label={t('tracker.detail.close_as')} value={status} options={closes.map((s): [string, string] => [s.v, s.v])} onChange={(e) => setStatus(e.target.value)} />
      <Input placeholder={t('tracker.detail.resolution')} aria-label={t('tracker.detail.resolution')} value={why} onChange={(e) => setWhy(e.target.value)} />
      <Button className="small" onClick={() => { M.closeItem(it.id, { status, resolution: why.trim() }).catch(fail); }}>{t('tracker.detail.close')}</Button>
    </div>
  );
}

function Comments({ it }: { it: M.PmItem }) {
  const [text, setText] = useState('');
  const add = async () => {
    const v = text.trim();
    if (!v) return;
    setText('');
    await M.addComment(it.id, v).catch(fail);
  };
  return (
    <Section title={t('tracker.detail.comments')}>
      {(it.comments || []).map((c, i) => (
        <div key={i} className="tw:rounded-xo tw:bg-paper tw:p-2">
          <p className="tw:text-muted tw:text-xs">{when(c.at)}</p>
          <p className="pre">{c.text}</p>
        </div>
      ))}
      <Textarea
        rows={2}
        placeholder={t('tracker.detail.comment_add')}
        aria-label={t('tracker.detail.comment_add')}
        data-focus="comment"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void add(); } }}
      />
      <div><Button className="small" onClick={() => { void add(); }}>{t('tracker.detail.comment_save')}</Button></div>
    </Section>
  );
}

/** The sentence a history entry reads as. */
export function eventText(ev: M.PmItem['events'][number]): string {
  const blank = t('tracker.events.blank');
  const f = ev.field ? t(`tracker.fields.${ev.field}`) : '';
  if (ev.type === 'changed') return t('tracker.events.changed', { field: f, from: String(ev.from || blank), to: String(ev.to || blank) });
  if (ev.type === 'edited') return t('tracker.events.edited', { field: f });
  if (ev.type === 'closed') return ev.to ? t('tracker.events.closed_why', { why: String(ev.to) }) : t('tracker.events.closed');
  if (ev.type === 'comment') return t('tracker.events.comment', { text: String(ev.to || '') });
  return t(`tracker.events.${ev.type}`);
}

function HistoryList({ it }: { it: M.PmItem }) {
  const events = [...(it.events || [])].reverse();
  return (
    <details className="tw:border-t tw:border-line tw:pt-2">
      <summary>{t('tracker.detail.history_n', { n: events.length })}</summary>
      <ul className="tw:flex tw:flex-col tw:gap-1 tw:text-sm">
        {events.map((ev, i) => (
          <li key={i}><span className="tw:text-muted">{when(ev.at)} </span>{eventText(ev)}</li>
        ))}
      </ul>
    </details>
  );
}

function Custom({ it }: { it: M.PmItem }) {
  const [v, setV] = useState<Record<string, unknown>>(it.custom || {});
  const latest = useRef(v);
  const timer = useRef<number | undefined>(undefined);
  const id = it.id;
  const save = useCallback(() => { timer.current = undefined; M.updateItem(id, { custom: latest.current }).catch(fail); }, [id]);
  useEffect(() => () => { if (timer.current) { clearTimeout(timer.current); save(); } }, [save]);
  return (
    <CustomFields
      kind="pm_item"
      idPrefix="tr"
      value={v}
      onChange={(next) => {
        setV(next);
        latest.current = next;
        clearTimeout(timer.current);
        timer.current = window.setTimeout(save, 600);
      }}
    />
  );
}

const asked = new Set<number>();

/** A NOBBIE item: shown, never changed. Its comments and history load the first time it opens. */
function ReadOnly({ it, ctx }: { it: M.PmItem; ctx: Ctx }) {
  useEffect(() => {
    if (asked.has(it.num)) return;
    asked.add(it.num);
    loadNobbieItem(it.num).catch(fail);
  }, [it.num]);
  const link = nobbieLink(it.num);
  const source = (it as unknown as { source?: string }).source;
  const row = (key: string) => (
    <div key={key} className="tw:flex tw:gap-2">
      <dt className="tw:w-24 tw:flex-none tw:text-muted">{t(`tracker.fields.${key}`)}</dt>
      <dd>{String((it as unknown as Record<string, unknown>)[key] || '-')}</dd>
    </div>
  );
  return (
    <div className="tw:flex tw:flex-col tw:gap-3">
      <div className="tw:flex tw:items-center tw:justify-between tw:gap-2">
        <span className="tw:font-figures tw:text-muted">{M.ref(it)} {'·'} NOBBIE</span>
        <Button className="small" data-focus="back" onClick={() => ctx.select(null)}>{t('tracker.detail.back')}</Button>
      </div>
      <h2 className="tw:text-lg">{it.title}</h2>
      <p className="note">
        {t('tracker.nobbie.read_only')}{' '}
        {link ? <a href={link} target="_blank" rel="noopener">{t('tracker.nobbie.open')}</a> : null}
      </p>
      <dl className="tw:flex tw:flex-col tw:gap-1 tw:text-sm">
        {M.FIELDS.map(row)}
        {source ? (
          <div className="tw:flex tw:gap-2">
            <dt className="tw:w-24 tw:flex-none tw:text-muted">{t('tracker.nobbie.source')}</dt>
            <dd>{source}</dd>
          </div>
        ) : null}
      </dl>
      {it.body ? <Section title={t('tracker.fields.body')}><Markdown text={it.body} compact /></Section> : null}
      {it.test_steps ? <Section title={t('tracker.fields.test_steps')}><Markdown text={it.test_steps} compact /></Section> : null}
      <Section title={t('tracker.detail.comments')}>
        {(it.comments || []).length ? (
          (it.comments as unknown as { at: string; text: string; by?: string }[]).map((c, i) => (
            <div key={i} className="tw:rounded-xo tw:bg-paper tw:p-2">
              <p className="tw:text-muted tw:text-xs">{c.at ? when(c.at) : ''}{c.by ? ` · ${c.by}` : ''}</p>
              <p className="pre">{c.text}</p>
            </div>
          ))
        ) : <p className="tw:text-muted tw:text-sm">{t('tracker.nobbie.no_comments')}</p>}
      </Section>
      <HistoryList it={it} />
    </div>
  );
}

/** An item's details: title, fields, labels, due date, description, test steps, checklist, links, close and reopen, comments and history. Every field saves when it changes. */
export function Detail({ id, ctx }: { id: string; ctx: Ctx }) {
  const it = M.item(id);
  const [armed, setArmed] = useState(false);
  useEffect(() => setArmed(false), [id]);
  if (!it) return null;
  if (it.readOnly) return <ReadOnly it={it} ctx={ctx} />;
  const p = M.project(it.project);
  const remove = async () => {
    if (!armed) { setArmed(true); return; }
    const label = t('tracker.r.deleted', { ref: M.ref(it) });
    // Items that link to this one lose the link, so they are part of the step.
    const linked = M.items().filter((o) => !o.readOnly && o.id !== id && (o.links || []).some((l) => l.to === id)).map((o) => o.id);
    try {
      await tracked('tracker', label, [id, ...linked], () => M.deleteItem(id));
      notifyUndo('tracker', label);
      ctx.select(null);
    } catch (err) { fail(err as Error); }
  };
  return (
    <div className="tw:flex tw:flex-col tw:gap-3" data-detail-id={id}>
      <div className="tw:flex tw:items-center tw:justify-between tw:gap-2">
        <span className="tw:font-figures tw:text-muted">{M.ref(it)} {'·'} {p?.name || ''}</span>
        <Button className="small" data-focus="back" onClick={() => ctx.select(null)}>{t('tracker.detail.back')}</Button>
      </div>
      <SaveText
        value={it.title}
        aria-label={t('tracker.fields.title')}
        data-focus="title"
        className="tw:text-lg tw:font-semibold"
        onSave={(v) => M.updateItem(id, { title: v.trim() })}
      />
      <Fields it={it} />
      <Custom key={id} it={it} />
      <MdSaved key={`${id}:b`} id="tr-f-body" label={t('tracker.fields.body')} rows={5} value={it.body || ''} onSave={(v) => M.updateItem(id, { body: v })} />
      <MdSaved key={`${id}:s`} id="tr-f-steps" label={t('tracker.fields.test_steps')} rows={3} value={it.test_steps || ''} onSave={(v) => M.updateItem(id, { test_steps: v })} />
      <Checklist it={it} />
      <Links it={it} ctx={ctx} />
      <Section title={t('tracker.detail.state')}><Closing it={it} /></Section>
      <Comments it={it} />
      <HistoryList it={it} />
      <div>
        <Button variant="danger" className="small" data-fk="tr-delete" onClick={() => { void remove(); }}>
          {armed ? t('common.delete_confirm') : t('tracker.detail.delete')}
        </Button>
      </div>
    </div>
  );
}
