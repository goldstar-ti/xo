import { useEffect, useRef, useState } from 'react';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { BillForm } from '../bills/BillForm';
import { BillsPhonePlain, BillsPhoneTiled, Totals, billsDesktopParts } from '../bills/parts';
import { ListScreen, useDeleteConfirm } from '../lists/shared';
import { ArrangeButton, ScreenGrid, type CardDef } from '../screen/ScreenGrid';
import { usePhone } from '../tasks/PhoneList';
import { Button, FoldAllButton, notify } from '../ui';
import { ribbonLayout, useLook } from '../xo/look';
import { useStore } from '../xo/store';
import { t } from '../xo/text';

/** Bills screen in XOR (/r/#/bills): open bills, paying by tick, totals and the bill form. */
export default function Bills({ params }: { params: string[] }) {
  useStore((s) => s.version(), []);
  useLook();
  const phone = usePhone();
  const tiled = ribbonLayout();
  const actionsRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [totalsOpen, setTotalsOpen] = useState(false);
  const { askDelete, dialog } = useDeleteConfirm();
  const sub = params[0] || '';

  const editing = sub === 'edit' ? store.get(params[1] || '') : undefined;
  const missing = sub === 'edit' && (!editing || editing.kind !== 'bill');
  useEffect(() => {
    if (missing && store.all().length) {
      notify(t('lists.bills.r.not_found'));
      location.hash = '#/bills';
    }
  }, [missing]);

  const close = () => {
    location.hash = '#/bills';
  };

  const parts = phone ? null : billsDesktopParts();
  const cards: CardDef[] = parts
    ? [
        ...(parts.total ? [{ id: 'total', label: t('screen.cards.bills_total'), node: parts.total, geo: { x: 0, y: 0, w: 24 } }] : []),
        { id: 'list', label: t('screen.cards.bills_list'), node: parts.list, geo: { x: 0, y: 1, w: 24 } },
      ]
    : [];

  return (
    <ListScreen.Provider value={{ askDelete }}>
      <div className="screen screen-fit bills-screen" data-bills-screen="">
        <header className="page-head" data-bills="">
          <h1>{screenName('bills')}</h1>
          <div className="actions" ref={actionsRef}>
            <Button variant="ghost" data-fk="bills-totals" onClick={() => setTotalsOpen(true)}>
              {t('lists.bills.phone.totals_tab')}
            </Button>
            {phone ? <FoldAllButton scopeRef={bodyRef} /> : <ArrangeButton screen="bills" />}
            <Button
              variant="primary"
              data-fk="bills-add"
              onClick={() => {
                location.hash = '#/bills/new';
              }}
            >
              {t('lists.bills.add')}
            </Button>
          </div>
        </header>
        <div ref={bodyRef}>{phone ? tiled ? <BillsPhoneTiled /> : <BillsPhonePlain /> : <ScreenGrid screen="bills" cards={cards} />}</div>
        <Totals open={totalsOpen} anchorRef={actionsRef} onClose={() => setTotalsOpen(false)} />
        {sub === 'new' ? <BillForm key="new" anchorRef={actionsRef} onClose={close} /> : null}
        {editing && editing.kind === 'bill' ? (
          <BillForm key={editing.id} item={editing} anchorRef={actionsRef} onClose={close} />
        ) : null}
        {dialog}
      </div>
    </ListScreen.Provider>
  );
}
