import { t } from '../xo/text';

/** Shown when XOR has no active session or failed to reach the server. */
export function SignIn({ failed }: { failed?: boolean }) {
  return (
    <div className="form auth">
      <h1>{t('app.r.name')}</h1>
      <p className="note">{failed ? t('common.no_connection') : t('app.r.sign_in')}</p>
      {failed ? (
        <button type="button" className="primary big" onClick={() => location.reload()}>
          {t('common.retry')}
        </button>
      ) : (
        <a className="primary big" href="/">
          {t('app.r.go_sign_in')}
        </a>
      )}
    </div>
  );
}
