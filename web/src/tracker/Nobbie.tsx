import { useEffect } from 'react';
import { loadNobbie, nobbieState, NOBBIE_ID } from '/js/tracker/nobbie.js';
import { Button } from '../ui';
import { t } from '../xo/text';

/** Loads NOBBIE's tracker once when the server has it set up, and shows its failure or fetch time. Nothing here writes to NOBBIE. */
export function NobbieBanner({ project }: { project: string }) {
  useEffect(() => {
    if (nobbieState().enabled !== false) void loadNobbie();
  }, []);
  const nb = nobbieState();
  const retry = () => { void loadNobbie({ refresh: true }); };
  return (
    <>
      {nb.error && (project === NOBBIE_ID || project === 'all') ? (
        <p className="guard">
          {t('tracker.nobbie.failed', { why: nb.error })}{' '}
          <Button className="small" onClick={retry}>{t('tracker.nobbie.retry')}</Button>
        </p>
      ) : null}
      {project === NOBBIE_ID && nb.fetchedAt ? (
        <p className="tw:text-muted tw:text-sm tw:flex tw:items-center tw:gap-2">
          {t('tracker.nobbie.fetched', { time: new Date(nb.fetchedAt * 1000).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit' }) })}
          <Button className="small" onClick={retry}>{t('tracker.nobbie.refresh')}</Button>
        </p>
      ) : null}
    </>
  );
}
