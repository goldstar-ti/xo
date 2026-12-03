import { useMemo, useRef, useState } from 'react';
import { useStore } from '../xo/store';
import { t } from '../xo/text';
import { Button, Checkbox, Disclosure, Field, LinkRow, Popover, Progress, Segmented, Tag, notify } from '../ui';
import {
  answered,
  firstOpen,
  nextSitting,
  saveWbSettings,
  scheduled,
  sittingDone,
  sittingsOf,
  unitCounts,
  wbData,
  wbSettings,
  type Book,
  type Size,
  type Unit,
} from './model';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });
const SIZE_KEYS: Size[] = ['small', 'medium', 'large'];

/** The workbook contents: Continue, the sitting settings, every part with its chapters, and the skipped list. */
export function Contents({ book }: { book: Book }) {
  const rev = useStore((s) => s.version(), []);
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const { size, reference } = wbSettings();
  const next = useMemo(() => nextSitting(book), [book, rev]);
  const parts = useMemo(() => {
    const out: { part: string; units: Unit[] }[] = [];
    for (const u of book.units) {
      let g = out.find((x) => x.part === u.part);
      if (!g) out.push((g = { part: u.part, units: [] }));
      g.units.push(u);
    }
    return out;
  }, [book]);
  const skipped = useMemo(() => {
    const out: { u: Unit; id: string; text: string; n: number }[] = [];
    for (const u of book.units) {
      const d = wbData(u.id);
      for (const id of d.skipped) {
        const b = u.blocks.find((x) => x.t === 'prompt' && x.id === id);
        const sit = sittingsOf(u).find((x) => x.prompts.includes(id));
        if (b && sit && !answered(u, id)) out.push({ u, id, text: String(b.x || '').slice(0, 100), n: sit.n });
      }
    }
    return out;
  }, [book, rev, size]);
  const openPart = next ? next.u.part : '';

  return (
    <>
      <header className="page-head" data-workbook="">
        <h1>{t('workbook.title')}</h1>
        <div className="actions">
          <span ref={anchor}>
            <Button variant="ghost" data-fk="wb-settings" onClick={() => setOpen((v) => !v)}>
              {t('workbook.settings')}
            </Button>
          </span>
          <Button
            variant="primary"
            data-fk="wb-continue"
            disabled={!next}
            onClick={() => {
              if (next) location.hash = `#/workbook/${next.u.id}/${next.s.n}`;
            }}
          >
            {t('workbook.continue')}
          </Button>
        </div>
      </header>
      <Popover open={open} form={false} title={t('workbook.settings')} anchorRef={anchor} onClose={() => setOpen(false)}>
        <Field label={t('workbook.size')}>
          <Segmented
            label={t('workbook.size')}
            options={SIZE_KEYS.map((k) => [k, t(`workbook.sizes.${k}`)])}
            value={size}
            fk="wb-size"
            onChange={(v) => {
              saveWbSettings({ wbSize: v as Size }).catch(fail);
            }}
          />
        </Field>
        <Field check label={t('workbook.reference')} hint={t('workbook.reference_hint')}>
          <Checkbox
            checked={reference}
            onChange={(e) => {
              saveWbSettings({ wbReference: e.target.checked }).catch(fail);
            }}
          />
        </Field>
      </Popover>
      <p className="note">
        {next
          ? t('workbook.next_sitting', { title: next.u.title, n: next.s.n, total: next.s.total })
          : t('workbook.all_done')}
      </p>
      {parts.map((g, i) => {
        let done = 0;
        let total = 0;
        for (const u of g.units) {
          const c = unitCounts(u);
          done += c.done;
          total += c.total;
        }
        return (
          <Disclosure
            key={g.part}
            id={`wb-part-${i}`}
            title={g.part}
            open={g.part === openPart}
            badge={<span className="meta">{t('workbook.part_progress', { done, total })}</span>}
          >
            <Progress value={total ? done / total : 0} label={g.part} />
            <ul className="list links">
              {g.units.map((u) => {
                const sits = sittingsOf(u);
                const c = unitCounts(u);
                const allDone = sits.every((x) => sittingDone(u, x));
                const sub =
                  u.kind === 'reading'
                    ? `${t('workbook.reading')}${allDone ? `. ${t('workbook.read')}` : ''}`
                    : `${t('workbook.unit_boxes', { done: c.done, total: c.total })}. ${
                        sits.length === 1 ? t('workbook.sittings_one') : t('workbook.sittings', { n: sits.length })
                      }`;
                return (
                  <li key={u.id} data-unit={u.id} data-scheduled={scheduled(u, reference) ? '' : undefined}>
                    <LinkRow
                      sub={sub}
                      title={
                        <>
                          {u.number ? `${u.number}, ${u.title}` : u.title}
                          {u.reference ? <Tag kind="neutral">{t('workbook.reference_tag')}</Tag> : null}
                        </>
                      }
                      href={`#/workbook/${u.id}/${firstOpen(u).n}`}
                    />
                  </li>
                );
              })}
            </ul>
          </Disclosure>
        );
      })}
      {skipped.length ? (
        <Disclosure id="wb-skipped" title={t('workbook.skipped', { n: skipped.length })}>
          <ul className="list links">
            {skipped.map((k) => (
              <li key={k.id}>
                <LinkRow title={k.text} sub={k.u.title} href={`#/workbook/${k.u.id}/${k.n}`} />
              </li>
            ))}
          </ul>
        </Disclosure>
      ) : null}
    </>
  );
}
