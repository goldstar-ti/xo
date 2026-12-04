import { useRef, useState } from 'react';
import { CHROME } from '/js/icons.js';
import { isOn } from '/js/modules.js';
import { t } from '../xo/text';
import { IconButton, Popover } from '../ui';
import { CaptureButton } from '../inbox/Capture';
import { LookPanel } from './LookPanel';
import { PlanCardBody } from '../plan/PlanCard';
import { BellButton } from './Notices';
import { openTab, paneOn } from './panestore';

/** The plan card: a tab in the side pane on a wide window, else the card over My plan. */
export const openPlanCard = (): void => {
  if (paneOn()) {
    const node = <PlanCardBody />;
    openTab({ key: 'plan-card', title: t('plan.card.title'), kind: 'form', icon: 'tabler/lifebuoy', render: () => node });
    return;
  }
  location.hash = '#/plan/card';
};

/** The header's buttons (place "head") or the side bar's foot buttons (place "side"): Look and the plan card. */
export function HeadActions({ place }: { place: 'head' | 'side' }) {
  const [look, setLook] = useState(false);
  const lookRef = useRef<HTMLElement | null>(null);
  const buttons = (
    <>
      <CaptureButton />
      <BellButton />
      <span
        ref={(el) => {
          lookRef.current = el?.querySelector('button') || null;
        }}
        style={{ display: 'contents' }}
      >
        <IconButton
          icon={CHROME.look}
          label={t('app.look')}
          tip={t('tips.look')}
          className="look-btn"
          aria-expanded={look}
          onClick={() => setLook((v) => !v)}
        />
      </span>
      {isOn('plan') ? (
        <IconButton
          icon={CHROME.plan_card}
          label={t('app.plan_card')}
          tip={t('tips.plan_card')}
          className="plan-btn"
          onClick={openPlanCard}
        />
      ) : null}
      <Popover open={look} title={t('app.look')} anchorRef={lookRef} form={false} wide onClose={() => setLook(false)}>
        <LookPanel onClose={() => setLook(false)} />
      </Popover>
    </>
  );
  return place === 'head' ? <div className="head-actions">{buttons}</div> : buttons;
}

/** The phone's floating plan card button. */
export function PlanFloat() {
  if (!isOn('plan')) return null;
  return (
    <IconButton
      icon={CHROME.plan_card}
      label={t('app.plan_card')}
      tip={t('tips.plan_card')}
      className="plan-float"
      onClick={openPlanCard}
    />
  );
}
