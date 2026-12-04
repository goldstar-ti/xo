import { useRef, useState } from 'react';
import { fmtLong, today } from '/js/core.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { CheckinCharts } from '../checkin/Charts';
import { CheckinForm } from '../checkin/CheckinForm';
import {
  getLandingView,
  LandingDesktop,
  LandingPhone,
  LandingRibbon,
  setLandingView,
} from '../checkin/Landing';
import { ArrangeButton } from '../screen/ScreenGrid';
import { checkinId, isType } from '../checkin/model';
import { usePhone } from '../tasks/PhoneList';
import { Button, FoldAllButton, Icon, IconButton, Segmented } from '../ui';
import { ribbonLayout, useLook } from '../xo/look';
import { useStore } from '../xo/store';
import { t } from '../xo/text';

/** Check-ins in XOR (/r/#/checkin): the three check-ins as sittings. */
export default function Checkin({ params }: { params: string[] }) {
  useStore((s) => s.version(), []);
  const type = params[0];
  if (isType(type)) {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(params[1] || '') ? params[1] : today();
    const saved = !!store.get(checkinId(type, day));
    return (
      <>
        <header className="page-head">
          <h1>{t(`checkin.title.${type}`)}</h1>
          <p className="meta">{fmtLong(day) + (saved ? t('checkin.saved_suffix') : '')}</p>
        </header>
        <div className="checkin-host">
          <CheckinForm key={`${type}:${day}`} type={type} day={day} />
        </div>
      </>
    );
  }
  if (params[0] === 'history') return <CheckinCharts />;
  return <Landing />;
}

/** The landing: the three check-ins, the days before, and the link to the charts. */
function Landing() {
  useLook();
  const phone = usePhone();
  const tiled = ribbonLayout();
  const bodyRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(getLandingView());
  const charts = () => {
    location.hash = '#/checkin/history';
  };
  const label = t('checkin.r.charts_button');
  return (
    <>
      <header className="page-head" data-checkin-landing="">
        <h1>{screenName('checkin')}</h1>
        <div className="actions">
          {!phone ? <ArrangeButton screen="checkin" /> : null}
          {phone && tiled ? (
            <Segmented
              bare
              fk="ci-view"
              label={t('checkin.phone.view_aria')}
              value={view}
              onChange={(v) => {
                const next = v as 'today' | 'history';
                setLandingView(next);
                setView(next);
              }}
              options={[
                ['today', <ViewLabel key="t" icon="tabler/sun" text={t('checkin.phone.today')} />],
                ['history', <ViewLabel key="h" icon="tabler/history" text={t('checkin.phone.history')} />],
              ]}
            />
          ) : null}
          {phone && !tiled ? <FoldAllButton scopeRef={bodyRef} /> : null}
          {phone ? (
            <IconButton icon="tabler/chart-dots" label={label} data-fk="ci-charts" onClick={charts} />
          ) : (
            <Button variant="ghost" data-fk="ci-charts" onClick={charts}>
              {label}
            </Button>
          )}
        </div>
      </header>
      <div ref={bodyRef} className={phone ? undefined : 'checkin-landing'}>{!phone ? <LandingDesktop /> : tiled ? <LandingRibbon view={view} /> : <LandingPhone />}</div>
    </>
  );
}

/** A view switch option: an icon with its name for screen readers. */
function ViewLabel({ icon, text }: { icon: string; text: string }) {
  return (
    <>
      <Icon value={icon} />
      <span className="xo-sr">{text}</span>
    </>
  );
}
