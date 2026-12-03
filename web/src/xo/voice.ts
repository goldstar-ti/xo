import * as store from '/js/store.js';
import { notify } from '../ui';
import { t } from './text';

type Hooks = { state: (on: boolean) => void; live: (text: string) => void };

const Recognition = (): any => (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;

/** True when this browser can recognise speech. */
export const voiceSupported = () => !!Recognition();

/** True when dictation is supported and the owner has not turned it off. */
export const voiceEnabled = () => voiceSupported() && (store.settings() as any).voice !== false;

const ERRORS: Record<string, string> = { 'not-allowed': 'denied', 'service-not-allowed': 'denied', network: 'offline', 'no-speech': 'nothing' };

let session: { rec: any; owner: object } | null = null;

/** Stops the dictation running now, if any. */
export function stopDictation(): void {
  session?.rec.stop();
}

/** Starts dictation for owner (any stable object), or stops it when that owner's dictation is running. Final text goes to onText. Returns false when dictation is off. */
export function dictate(owner: object, onText: (text: string) => void, hooks: Hooks): boolean {
  if (!voiceEnabled()) return false;
  if (session) {
    const same = session.owner === owner;
    session.rec.stop();
    if (same) return true;
  }
  const rec = new (Recognition())();
  rec.lang = (store.settings() as any).voiceLang || 'en-AU';
  rec.interimResults = true;
  rec.continuous = false;
  const mine = { rec, owner };
  let failed = false;
  const finish = () => {
    if (session === mine) session = null;
    hooks.state(false);
    hooks.live('');
  };
  rec.onresult = (e: any) => {
    let interim = '';
    let final = '';
    for (let i = e.resultIndex || 0; i < e.results.length; i++) {
      const r = e.results[i];
      const said = r[0]?.transcript || '';
      if (r.isFinal) final += said; else interim += said;
    }
    if (final.trim()) onText(final.trim());
    hooks.live(interim.trim());
  };
  rec.onerror = (e: any) => {
    if (e.error === 'aborted') return;
    failed = true;
    notify(t(`voice.${ERRORS[e.error] || 'failed'}`), { kind: 'bad' });
  };
  rec.onend = () => { if (!failed) hooks.live(''); finish(); };
  try {
    rec.start();
  } catch {
    notify(t('voice.failed'), { kind: 'bad' });
    return true;
  }
  session = mine;
  hooks.state(true);
  hooks.live(t('voice.listening'));
  return true;
}
