import { SERVICES } from '/js/content.js';
import * as store from '/js/store.js';
import { PhoneText } from '../editor/Markdown';
import { Dialog, Disclosure, PlainLink } from '../ui';
import { plainText } from '../xo/markdown';
import { useStore } from '../xo/store';
import { t } from '../xo/text';

/** One block of the card: the owner's words as written, or a line saying nothing is written yet. */
function Block({ title, text, phones = false }: { title: string; text: string; phones?: boolean }) {
  const own = plainText(text).trim();
  return (
    <section>
      <h3>{title}</h3>
      {own ? <p className="own">{phones ? <PhoneText text={own} /> : own}</p> : <p className="empty">{t('plan.card.empty')}</p>}
    </section>
  );
}

/** The card's contents: what the owner carries, with the link back to My plan. Shown in the dialog or in a side tab. */
export function PlanCardBody() {
  useStore((s) => s.version(), []);
  const a = store.plan().answers || {};
  return (
    <div className="card-body">
      <Block title={t('plan.card.signs')} text={a.signs || ''} />
      <Block title={t('plan.card.instead')} text={a.instead || ''} />
      <Block title={t('plan.card.team')} text={a.team || ''} phones />
      <Block title={t('plan.card.slip')} text={a.slip || ''} />
      <Block title={t('plan.card.matters')} text={a.good_matters || ''} />
      <Disclosure title={t('plan.card.services_title', { n: SERVICES.length })}>
        <ul className="services">
          {SERVICES.map((s: { name: string; number: string; note?: string }) => (
            <li key={s.name + s.number}>
              <a href={`tel:${s.number.replace(/\s+/g, '')}`}>{`${s.name} ${s.number}`}</a>
              {s.note ? <small>{s.note}</small> : null}
            </li>
          ))}
        </ul>
      </Disclosure>
      <p>
        <PlainLink href="#/plan">{t('plan.card.edit')}</PlainLink>
      </p>
    </div>
  );
}

/** The plan card: the part you carry, over My plan at #/plan/card. */
export function PlanCard() {
  return (
    <Dialog
      open
      wide
      title={t('plan.card.title')}
      onClose={() => {
        location.hash = '#/plan';
      }}
    >
      <PlanCardBody />
    </Dialog>
  );
}
