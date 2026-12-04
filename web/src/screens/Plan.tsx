import { useRef, useState } from 'react';
import { PLAN_VARIANTS } from '/js/content.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { PlanCard } from '../plan/PlanCard';
import { PlanDesktop } from '../plan/PlanBoxes';
import { PlanPhoneCard, PlanPhoneEdit } from '../plan/PlanPhone';
import { boxesOf, readView, savedView, sectionsOf, written } from '../plan/model';
import { usePhone } from '../tasks/PhoneList';
import { Button, PlainLink, notify } from '../ui';
import { ribbonLayout, useLook } from '../xo/look';
import { useStore } from '../xo/store';
import { t } from '../xo/text';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });

/** My plan in XOR (/r/#/plan): the relapse prevention plan in the owner's own words. */
export default function Plan({ params }: { params: string[] }) {
  useStore((s) => s.version(), []);
  useLook();
  const phone = usePhone();
  const [, setTick] = useState(0);
  const pin = useRef<'edit' | null>(null);
  const plan = store.plan();
  const card = params[0] === 'card' ? <PlanCard /> : null;

  if (!plan.variant) {
    return (
      <div className="screen screen-fit plan-screen">
        <header className="page-head" data-plan="">
          <h1>{screenName('plan')}</h1>
        </header>
        <p className="note">{t('plan.choose_intro')}</p>
        <div className="stack">
          {Object.entries(PLAN_VARIANTS).map(([k, label]) => (
            <Button
              key={k}
              className="big"
              data-fk={`plan-variant:${k}`}
              onClick={() => {
                store.save('plan', 'plan', { ...plan, variant: k }, { silent: true }).catch(fail);
              }}
            >
              {String(label)}
            </Button>
          ))}
        </div>
        {card}
      </div>
    );
  }

  const tiled = ribbonLayout();
  const count = boxesOf(sectionsOf(plan.variant)).filter((b) => written(plan.answers || {}, b)).length;
  // Once the owner has typed in the Edit view, it stays until they choose Card.
  const view = !tiled ? 'edit' : savedView() || pin.current || readView(count);
  const onView = () => {
    pin.current = null;
    setTick((n) => n + 1);
  };
  let body;
  if (phone && tiled && view === 'card') body = <PlanPhoneCard key={plan.variant} variant={plan.variant} onView={onView} />;
  else if (phone)
    body = (
      <PlanPhoneEdit
        key={plan.variant}
        variant={plan.variant}
        tiled={tiled}
        onView={onView}
        onTouch={() => {
          pin.current = 'edit';
        }}
      />
    );
  else body = <PlanDesktop key={plan.variant} variant={plan.variant} />;
  return (
    <div className="screen screen-fit plan-screen">
      {body}
      <p>
        <PlainLink href="#/workbook" data-fk="plan-workbook">
          {t('plan.r.workbook')}
        </PlainLink>
      </p>
      {card}
    </div>
  );
}
