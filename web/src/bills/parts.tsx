// Bills screen parts: rows, the desktop list, the two phone layouts, the lead card and the totals popover.
import { useState, type ReactNode, type RefObject } from 'react';
import { addDays, daysBetween, fmtDay, fmtMoney, today, uid } from '/js/core.js';
import { SECTION_ICONS, screenIcon } from '/js/icons.js';
import * as store from '/js/store.js';
import { copyText, useListScreen, type AskDelete } from '../lists/shared';
import { useRowMenu } from '../tasks/TaskRow';
import { Chip, Disclosure, LeadCard, LinkRow, Menu, Popover, TickBox, notify, type MenuItem } from '../ui';
import { t } from '../xo/text';
import {
  BILL_FILTERS,
  billEdit,
  billSub,
  dueText,
  openBills,
  paidRecently,
  paidThisMonth,
  payBill,
  repeatText,
  sumOf,
  type Item,
} from './model';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });

/** The menu items for a bill: Edit, Mark paid, Duplicate, Delete and Copy text. */
export function billMenu(item: Item, askDelete: AskDelete): MenuItem[] {
  const d = item.data;
  return [
    {
      label: t('common.menu.edit'),
      icon: 'tabler/pencil',
      run: () => {
        location.hash = billEdit(item.id);
      },
    },
    { label: t('common.menu.paid'), icon: 'tabler/check', run: () => void payBill(item).catch(fail) },
    {
      label: t('common.menu.duplicate'),
      icon: 'tabler/copy',
      run: () =>
        void store
          .save('bill', uid(), { ...d, name: d.name + t('common.menu.copy_suffix'), finished: false })
          .catch(fail),
    },
    { label: t('common.menu.delete'), icon: 'tabler/trash', run: () => askDelete(item, d.name) },
    { label: t('common.menu.copy'), icon: 'tabler/clipboard', run: () => void copyText(d.name) },
  ];
}

/** One open bill: a tick that pays it, the link to edit it and the amount. */
export function BillRow({ item, day, tiled = false }: { item: Item; day: string; tiled?: boolean }) {
  const { askDelete } = useListScreen();
  const { handlers, menu } = useRowMenu(() => billMenu(item, askDelete));
  const d = item.data;
  const late = d.due < day;
  return (
    <li data-bill-id={item.id} className={late ? 'late' : undefined} {...handlers}>
      <TickBox
        label={t('lists.bills.mark_paid', { name: d.name })}
        checked={false}
        onChange={() => void payBill(item).catch(fail)}
      />
      <LinkRow
        title={d.name}
        sub={billSub(d, day)}
        href={billEdit(item.id)}
        tile={tiled}
        icon={tiled ? screenIcon('bills') : undefined}
      />
      <span className={tiled && d.amount > 0 ? 'amount amount-pill' : 'amount'}>
        {d.amount > 0 ? fmtMoney(d.amount) : ''}
      </span>
      {menu}
    </li>
  );
}

/** One paid bill, with the day it was paid. */
export function PaidRow({ item, tiled = false }: { item: Item; tiled?: boolean }) {
  const d = item.data;
  return (
    <li data-bill-id={item.id}>
      <LinkRow
        title={d.name}
        sub={t('lists.bills.phone.paid_on', { day: fmtDay(d.lastPaid) })}
        href={billEdit(item.id)}
        tile={tiled}
        icon={tiled ? screenIcon('bills') : undefined}
      />
      <span className={tiled && d.amount > 0 ? 'amount amount-pill' : 'amount'}>
        {d.amount > 0 ? fmtMoney(d.amount) : ''}
      </span>
    </li>
  );
}

/** Desktop: the 30 day figure (null when no bill is open) and the list of open bills. */
export function billsDesktopParts(): { total: ReactNode; list: ReactNode } {
  const day = today();
  const open = openBills(day);
  const total = sumOf(open.filter((b) => b.data.due <= addDays(day, 30)));
  return {
    total:
      open.length > 0 ? (
        <p className="figure">
          <strong>{fmtMoney(total)}</strong> {t('lists.bills.due_next_30')}
        </p>
      ) : null,
    list: open.length ? (
      <ul className="list bills flow">
        {open.map((b) => (
          <BillRow key={b.id} item={b} day={day} />
        ))}
      </ul>
    ) : (
      <p className="empty">{t('lists.bills.empty')}</p>
    ),
  };
}

/** Desktop: the 30 day figure, then every open bill. */
export function BillsDesktop() {
  const { total, list } = billsDesktopParts();
  return (
    <>
      {total}
      {list}
    </>
  );
}

/** Seven, 30 and by-hand totals of the open bills. */
function totals(day: string) {
  const open = openBills(day);
  return {
    open,
    total7: sumOf(open.filter((b) => b.data.due <= addDays(day, 6))),
    total30: sumOf(open.filter((b) => b.data.due <= addDays(day, 30))),
    totalHand: sumOf(open.filter((b) => b.data.due <= addDays(day, 30) && !b.data.autopay)),
  };
}

/** The totals popover. */
export function Totals({
  open,
  anchorRef,
  onClose,
}: {
  open: boolean;
  anchorRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  if (!open) return null;
  const tt = totals(today());
  return (
    <Popover open form={false} title={t('lists.bills.phone.stats_aria')} anchorRef={anchorRef} onClose={onClose}>
      <ul className="bills-totals">
        {(
          [
            ['total_7', tt.total7],
            ['total_30', tt.total30],
            ['total_hand', tt.totalHand],
          ] as const
        ).map(([k, sum]) => (
          <li key={k}>
            <span>{t(`lists.bills.phone.${k}`)}</span>
            <strong>{fmtMoney(sum)}</strong>
          </li>
        ))}
      </ul>
    </Popover>
  );
}

/** The Ribbon-layout lead: the bill to pay next, with a tick to say it is paid. */
export function BillLead({ item, day }: { item: Item; day: string }) {
  const d = item.data;
  const late = d.due < day;
  const n = daysBetween(d.due, day);
  const pill = late
    ? n === 1
      ? t('lists.bills.phone.late_one')
      : t('lists.bills.phone.late', { n })
    : d.due === day
      ? t('lists.bills.phone.due_today')
      : null;
  const repeat = repeatText(d.repeat);
  return (
    <LeadCard
      id="bills-lead"
      icon="tabler/receipt"
      label={t('lists.bills.phone.pay_next')}
      pill={pill}
      title={<a href={billEdit(item.id)}>{d.amount > 0 ? `${d.name}, ${fmtMoney(d.amount)}` : d.name}</a>}
      meta={[
        { icon: 'tabler/calendar-due', text: dueText(d, day) },
        ...(repeat ? [{ icon: 'tabler/repeat', text: repeat }] : []),
        d.autopay
          ? { icon: 'tabler/credit-card', text: t('lists.bills.paid_automatically') }
          : { icon: 'tabler/hand-finger', text: t('lists.bills.phone.by_hand') },
      ]}
      solid={document.documentElement.dataset.kit === 'ribbon'}
      module="bills"
      actions={[
        <div key="t" className="lead-tick">
          <TickBox
            label={t('lists.bills.mark_paid', { name: d.name })}
            checked={false}
            onChange={() => void payBill(item).catch(fail)}
          />
          <span aria-hidden="true">{t('lists.bills.phone.tick_paid')}</span>
        </div>,
        <Menu
          key="m"
          label={t('lists.diary.actions')}
          items={[
            {
              label: t('common.menu.edit'),
              icon: 'tabler/pencil',
              run: () => {
                location.hash = billEdit(item.id);
              },
            },
          ]}
        />,
      ]}
    />
  );
}

/** The plain phone layout: filter chips, the next bill and folds. */
export function BillsPhonePlain() {
  const [filter, setFilter] = useState<'' | keyof typeof BILL_FILTERS>('');
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const day = today();
  const { open, total30 } = totals(day);
  const lead = open[0] || null;
  const keep = (b: Item) => !filter || BILL_FILTERS[filter](b, day);
  const rest = open.filter((b) => b !== lead && keep(b));
  const soon = rest.filter((b) => b.data.due <= addDays(day, 6));
  const later = rest.filter((b) => b.data.due > addDays(day, 6));
  const paid = !filter || filter === 'hand' || filter === 'auto' ? paidRecently(day).filter(keep) : [];
  const sections = (
    [
      ['soon', soon],
      ['later', later],
      ['paid', paid],
    ] as [string, Item[]][]
  ).filter(([, list]) => list.length);
  return (
    <>
      <nav className="ribbon" aria-label={t('lists.bills.phone.ribbon')}>
        {(Object.keys(BILL_FILTERS) as (keyof typeof BILL_FILTERS)[]).map((k) => (
          <Chip key={k} pressed={filter === k} data-fk={`bills-filter:${k}`} onClick={() => setFilter(filter === k ? '' : k)}>
            {t(`lists.bills.phone.chip_${k}`)}
          </Chip>
        ))}
      </nav>
      {lead ? (
        <section className="bills-lead" id="bills-lead" aria-label={t('lists.bills.phone.lead')}>
          <p className="figure">
            <strong>{fmtMoney(total30)}</strong> {t('lists.bills.due_next_30')}
          </p>
          <p className="tasks-lead-label">{t('lists.bills.phone.next')}</p>
          <ul className="list bills">
            <BillRow item={lead} day={day} />
          </ul>
        </section>
      ) : (
        <p className="empty">{t('lists.bills.empty')}</p>
      )}
      {filter && !sections.length ? <p className="empty">{t('lists.bills.phone.filter_empty')}</p> : null}
      {sections.map(([k, list], n) => (
        <Disclosure
          key={k}
          id={`bills-${k}`}
          className="bills-fold"
          title={t(`lists.bills.phone.fold_${k}`)}
          badge={<span className="meta">{list.length}</span>}
          open={k in folds ? folds[k] : n === 0}
          onToggle={(o) => setFolds((f) => (f[k] === o ? f : { ...f, [k]: o }))}
        >
          <ul className={k === 'paid' ? 'list bills paid' : 'list bills'}>
            {list.map((b) => (k === 'paid' ? <PaidRow key={b.id} item={b} /> : <BillRow key={b.id} item={b} day={day} />))}
          </ul>
        </Disclosure>
      ))}
    </>
  );
}

type Tab = 'open' | 'overdue' | 'autopay' | 'paid';

/** The tiled phone layout: tab chips, three totals, the lead card and folds. */
export function BillsPhoneTiled() {
  const [tab, setTab] = useState<Tab>('open');
  const [folds, setFolds] = useState<Record<string, boolean>>({});
  const day = today();
  const open = openBills(day);
  const paidAll = paidThisMonth(day);
  const keep = (b: Item) => (tab === 'overdue' ? b.data.due < day : tab === 'autopay' ? !!b.data.autopay : true);
  const shown = tab === 'paid' ? [] : open.filter(keep);
  const lead = shown[0] || null;
  const rest = shown.slice(1);
  const soon = rest.filter((b) => b.data.due <= addDays(day, 6));
  const later = rest.filter((b) => b.data.due > addDays(day, 6));
  const paid = tab === 'overdue' ? [] : paidAll.filter((b) => tab !== 'autopay' || b.data.autopay);
  const upTo = (n: number) => open.filter((b) => b.data.due >= day && b.data.due <= addDays(day, n));
  const chips: [Tab, number][] = [
    ['open', open.length],
    ['overdue', open.filter((b) => b.data.due < day).length],
    ['autopay', open.filter((b) => b.data.autopay).length],
    ['paid', paidAll.length],
  ];
  const stats: [string, Item[], string][] = [
    ['overdue', open.filter((b) => b.data.due < day), 'late'],
    ['next7', upTo(6), ''],
    ['next30', upTo(29), ''],
  ];
  const sections = (
    [
      ['soon', soon],
      ['later', later],
      ['paid', paid],
    ] as [string, Item[]][]
  ).filter(([, list]) => list.length);
  return (
    <>
      <nav className="ribbon" aria-label={t('lists.bills.phone.ribbon')}>
        {chips.map(([k, count]) => (
          <Chip
            key={k}
            pressed={tab === k}
            icon={SECTION_ICONS[k]}
            count={count}
            tick={false}
            data-fk={`bills-tab:${k}`}
            onClick={() => setTab(tab === k ? 'open' : k)}
          >
            {t(`lists.bills.phone.${k}`)}
          </Chip>
        ))}
      </nav>
      <div className="bill-stats" role="group" aria-label={t('lists.bills.phone.stats_aria')}>
        {stats.map(([k, list, extra]) => (
          <div key={k} className={`bill-stat ${extra}`.trim()}>
            <span className="bill-stat-label">{t(`lists.bills.phone.${k}`)}</span>
            <strong>{fmtMoney(sumOf(list))}</strong>
          </div>
        ))}
      </div>
      {lead ? (
        <BillLead item={lead} day={day} />
      ) : (
        <p className="empty">{open.length ? t('lists.bills.phone.filter_empty') : t('lists.bills.empty')}</p>
      )}
      {sections.map(([k, list], n) => (
        <Disclosure
          key={k}
          id={`bills-${k}`}
          className="bills-fold"
          title={t(`lists.bills.phone.${k === 'paid' ? 'fold_paid_month' : `fold_${k}`}`)}
          icon={SECTION_ICONS[k]}
          count={k === 'paid' ? fmtMoney(sumOf(list)) : list.length}
          open={k in folds ? folds[k] : n === 0}
          onToggle={(o) => setFolds((f) => (f[k] === o ? f : { ...f, [k]: o }))}
        >
          <ul className={k === 'paid' ? 'list bills paid' : 'list bills'}>
            {list.map((b) =>
              k === 'paid' ? <PaidRow key={b.id} item={b} tiled /> : <BillRow key={b.id} item={b} day={day} tiled />,
            )}
          </ul>
        </Disclosure>
      ))}
    </>
  );
}
