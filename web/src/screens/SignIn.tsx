import { useEffect, useState, type FormEvent } from 'react';
import * as store from '/js/store.js';
import { t } from '../xo/text';
import { kvSet } from '../xo/kv';
import { Button, Callout, Field, Input } from '../ui';
import { afterSignIn, seed } from '../shell/session';

export interface SignInProps {
  hasUser?: boolean;
  message?: string;
  failed?: boolean;
  onDone?: () => void;
}

/** Sign-in and first-account form, or the no-connection panel when `failed`. */
export function SignIn({ hasUser = true, message = '', failed = false, onDone }: SignInProps) {
  const isNew = !hasUser;
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.getElementById('a-name')?.focus();
  }, []);

  if (failed) {
    return (
      <div className="form auth">
        <h1>{t('app.name')}</h1>
        <p className="note">{message || t('common.no_connection')}</p>
        <Button variant="primary" onClick={() => location.reload()}>
          {t('common.reload')}
        </Button>
      </div>
    );
  }

  const label = isNew ? t('common.create_and_open') : t('common.sign_in');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const username = name.trim().toLowerCase();
    if (isNew && pass !== again) {
      setError(t('common.passwords_differ'));
      return;
    }
    setBusy(true);
    try {
      if (isNew) {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Australia/Perth';
        await store.api('POST', '/api/auth/register', { username, password: pass, tz });
      } else {
        await store.api('POST', '/api/auth/login', { username, password: pass });
      }
      await kvSet('details', false);
      if (isNew) await seed();
      if (!location.hash.startsWith('#/inbox?')) history.replaceState(null, '', '#/today');
      await afterSignIn();
      onDone?.();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form className="form auth" onSubmit={submit}>
      <h1>{t('app.name')}</h1>
      {message ? (
        <Callout kind="neutral" icon="tabler/info-circle">
          {message}
        </Callout>
      ) : null}
      <p className="note">{isNew ? t('app.auth.intro_new') : t('app.auth.intro_existing')}</p>
      <Field label={t('app.auth.name')} htmlFor="a-name">
        <Input
          id="a-name"
          type="text"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          pattern="[A-Za-z0-9._\-]{2,40}"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label={t('app.auth.password')} htmlFor="a-pass" hint={isNew ? t('app.auth.password_hint') : undefined}>
        <Input
          id="a-pass"
          type="password"
          autoComplete={isNew ? 'new-password' : 'current-password'}
          required
          minLength={8}
          value={pass}
          onChange={(e) => setPass(e.target.value)}
        />
      </Field>
      {isNew ? (
        <Field label={t('app.auth.password_again')} htmlFor="a-again">
          <Input
            id="a-again"
            type="password"
            autoComplete="new-password"
            required
            value={again}
            onChange={(e) => setAgain(e.target.value)}
          />
        </Field>
      ) : null}
      {isNew ? (
        <Callout kind="warning" icon="tabler/alert-triangle">
          {t('app.auth.no_reset')}
        </Callout>
      ) : null}
      <p className="form-error" role="alert">
        {error}
      </p>
      <Button variant="primary" type="submit" className="big" disabled={busy}>
        {busy ? t('common.working') : label}
      </Button>
    </form>
  );
}
