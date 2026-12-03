// The Notifications section of Settings: whether this device receives reminders, a test, and the wording switch.
import { useCallback, useEffect, useState } from 'react';
import * as store from '/js/store.js';
import { t } from '../xo/text';
import { Button, Callout, notify } from '../ui';
import { SwitchRow, useSettings } from './useSettings';

type PushState = 'checking' | 'unsupported' | 'denied' | 'on' | 'off';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });

function urlB64ToBytes(value: string): Uint8Array {
  const padded = (value + '='.repeat((4 - (value.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

async function pushState(): Promise<PushState> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  return sub ? 'on' : 'off';
}

/** Asks for permission and subscribes this device. Only the button below calls it. */
export async function enablePush(): Promise<void> {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error(t('settings.push.not_allowed'));
  const { key } = await store.api('GET', '/api/push/key');
  if (!key) throw new Error(t('settings.push.no_keys'));
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToBytes(key) as BufferSource });
  await store.api('POST', '/api/push/subscribe', sub.toJSON());
}

/** Unsubscribes this device. */
export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = reg && (await reg.pushManager.getSubscription());
  if (sub) {
    await store.api('POST', '/api/push/unsubscribe', { endpoint: sub.endpoint });
    await sub.unsubscribe();
  }
}

/** Notifications: this device's state, turn on or off, send a test, and show titles in notifications. */
export function Notifications() {
  const { s, save } = useSettings();
  const [state, setState] = useState<PushState>('checking');
  const [busy, setBusy] = useState(false);
  const check = useCallback(() => { pushState().catch(() => 'unsupported' as PushState).then(setState); }, []);
  useEffect(check, [check]);
  const toggle = async () => {
    setBusy(true);
    try {
      if (state === 'on') await disablePush();
      else await enablePush();
    } catch (err) { fail(err as Error); }
    setBusy(false);
    check();
  };
  const test = async () => {
    try {
      const r = await store.api('POST', '/api/push/test');
      if (r.devices) notify(r.devices === 1 ? t('settings.push.sent_one') : t('settings.push.sent_many', { n: r.devices }));
      else notify(t('settings.push.unreachable'), { kind: 'bad' });
    } catch (err) { fail(err as Error); }
  };
  const kind = state === 'on' ? 'brand' : state === 'off' || state === 'checking' ? 'neutral' : 'warning';
  return (
    <section>
      <h2>{t('settings.notifications.heading')}</h2>
      <div className="push-status" role="status">
        <Callout kind={kind} icon="tabler/bell">{state === 'checking' ? t('settings.checking') : t(`settings.push.${state}`)}</Callout>
      </div>
      <div className="row">
        {state === 'on' || state === 'off' ? (
          <Button variant="primary" disabled={busy} onClick={() => { void toggle(); }}>
            {state === 'on' ? t('settings.push.turn_off') : t('settings.push.turn_on')}
          </Button>
        ) : null}
        {state === 'on' ? <Button onClick={() => { void test(); }}>{t('settings.push.test')}</Button> : null}
      </div>
      <SwitchRow
        label={t('settings.notifications.details')}
        name="details"
        checked={!!s.details}
        onChange={(on) => { void save({ details: on }); }}
        hint={t('settings.notifications.details_hint')}
      />
    </section>
  );
}
