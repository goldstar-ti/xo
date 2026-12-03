import { screenName } from '/js/names.js';
import { t } from '../xo/text';

/** Fallback screen for routes not yet rebuilt in XOR, linking back to the current app. */
export default function NotBuilt({ routeKey }: { routeKey: string }) {
  const name = screenName(routeKey);
  return (
    <>
      <header className="page-head">
        <h1>{t('app.r.not_built_title', { name })}</h1>
      </header>
      <p className="note">{t('app.r.not_built')}</p>
      <a className="primary" href={`/#/${routeKey}`}>
        {t('app.r.open_current', { name })}
      </a>
    </>
  );
}
