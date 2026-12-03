import { fmtLong, today } from '/js/core.js';
import { kindIconValue } from '/js/icons.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { CheckinForm } from '../checkin/CheckinForm';
import { checkinId, isType, TYPES } from '../checkin/model';
import { Icon } from '../ui';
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
  return (
    <>
      <header className="page-head">
        <h1>{screenName('checkin')}</h1>
      </header>
      <div className="checkin-cards">
        {TYPES.map((k) => {
          const done = !!store.get(checkinId(k, today()));
          return (
            <a key={k} className="checkin-card" data-type={k} href={`#/checkin/${k}`}>
              <Icon value={kindIconValue(`checkin_${k}`)} />
              <strong>{t(`checkin.landing.${k}`)}</strong>
              <span className="checkin-card-sub">{t(done ? 'checkin.landing.done_today' : 'checkin.landing.start')}</span>
            </a>
          );
        })}
      </div>
    </>
  );
}
