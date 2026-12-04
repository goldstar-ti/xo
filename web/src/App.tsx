import { Suspense, useEffect, useRef, useState } from 'react';
import { CHROME } from '/js/icons.js';
import * as store from '/js/store.js';
import { strftime } from '/js/strftime.js';
import { t } from './xo/text';
import { useLook } from './xo/look';
import { useHash } from './router';
import { IconButton } from './ui/IconButton';
import { isOn } from '/js/modules.js';
import { Toasts } from './ui/Toasts';
import { Tips } from './ui/Tips';
import { SignIn } from './screens/SignIn';
import { getScreen } from './screens/registry';
import { BottomTabs, SideNav } from './shell/Nav';
import { SideGrip } from './shell/SideGrip';
import { HeadActions, PlanFloat } from './shell/HeadActions';
import { installKeys, registerGlobal, useShellKeys } from './shell/keys';
import { captureText } from './inbox/model';
import { openCapture } from './inbox/Capture';
import { Palette } from './shell/Palette';
import { Shortcuts } from './shell/Shortcuts';
import { signOut } from './shell/session';
import { resolve } from './shell/start';
import { Pane, openInPane, paneTarget } from './shell/Pane';
import { usePane } from './shell/panestore';
import { setDetailColumn } from './shell/detail';

export type Boot = 'ready' | 'signed-out' | 'failed';

const HIDDEN_RELOAD_MS = 60000;

/** The line under the wordmark, from the saved date pattern. */
function useMarkDate(): string {
  const { prefs } = useLook();
  const pattern: string = prefs.dateLines?.mark || '';
  const [, tick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => tick((n) => n + 1), 30000);
    return () => window.clearInterval(id);
  }, []);
  return pattern ? strftime(pattern, new Date()) : '';
}

function Brand({ date }: { date: string }) {
  const { prefs } = useLook();
  return (
    <p className="brand">
      <span className="brand-mark">
        <span className="brand-text">{prefs.title}</span>
      </span>
      {date ? <span className="brand-date">{date}</span> : null}
    </p>
  );
}

/** Root shell for XOR: shared look, shared store, hash routes, side bar, header and bottom bar. */
export function App({
  boot: initialBoot,
  hasUser = true,
  message = '',
}: {
  boot: Boot;
  hasUser?: boolean;
  message?: string;
}) {
  const [boot, setBoot] = useState<Boot>(initialBoot);
  const [notice, setNotice] = useState(message);
  const hash = useHash();
  const { prefs, L } = useLook();
  const pane = usePane();
  // On a wide window Settings, Appearance and a check-in open as tabs in the side pane, and the address goes back to the
  // main screen's hash, so the screen behind is never left. The first draw of such an address shows Today behind the pane.
  const mainHash = useRef('#/today');
  const routed = resolve(hash, prefs);
  const toPane = boot === 'ready' && pane.on && !!paneTarget(routed.name, routed.params);
  const current = toPane ? resolve(mainHash.current, prefs) : routed;
  const date = useMarkDate();
  const shown = useRef('');
  const hiddenAt = useRef(0);

  useShellKeys();
  useEffect(() => {
    installKeys();
  }, []);

  useEffect(
    () =>
      registerGlobal('global.capture', () => {
        if (!isOn('tasks.inbox')) return false;
        openCapture();
      }),
    [],
  );

  // A share or capture link (#/inbox?share=text or #/inbox?capture=1) is handled, then the address is tidied.
  useEffect(() => {
    if (boot !== 'ready' || !location.hash.startsWith('#/inbox?')) return;
    const q = new URLSearchParams(location.hash.slice(location.hash.indexOf('?') + 1));
    history.replaceState(null, '', '#/inbox');
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    const share = q.get('share');
    if (share) void captureText(share, 'share');
    else if (q.get('capture')) openCapture();
  }, [boot, hash]);

  useEffect(() => {
    const onSignedOut = () => {
      setNotice(t('common.signed_out'));
      setBoot('signed-out');
    };
    const onSignOut = () => {
      signOut().catch(() => {});
    };
    window.addEventListener('xo:signed-out', onSignedOut);
    window.addEventListener('xo:sign-out', onSignOut);
    return () => {
      window.removeEventListener('xo:signed-out', onSignedOut);
      window.removeEventListener('xo:sign-out', onSignOut);
    };
  }, []);

  useEffect(() => {
    if (boot !== 'ready') return;
    if (toPane) {
      openInPane(routed.name, routed.params);
      history.replaceState(null, '', mainHash.current);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else {
      mainHash.current = hash || `#/${routed.name}`;
    }
  }, [boot, hash, toPane]); // eslint-disable-line react-hooks/exhaustive-deps

  // An unknown or switched-off screen, or an empty address, shows the screen drawn in the address bar.
  useEffect(() => {
    if (boot === 'ready' && current.replaced) history.replaceState(null, '', `#/${current.name}`);
  }, [boot, hash, current.replaced, current.name]);

  useEffect(() => {
    document.body.dataset.view = current.name;
    const root = document.getElementById('view');
    if (!root || shown.current === current.name) return;
    shown.current = current.name;
    root.classList.remove('xo-enter');
    void root.offsetWidth; // restart the animation when screens change in quick succession
    root.classList.add('xo-enter');
    window.scrollTo(0, 0);
    const refocus = sessionStorage.getItem('refocus');
    if (refocus) {
      sessionStorage.removeItem('refocus');
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>(`[data-focus="${CSS.escape(refocus)}"]`)?.focus();
      });
    }
  }, [boot, current.name]);

  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === 'go' && /^#\/[a-z/0-9-]*(\?[A-Za-z0-9=&%._~+-]*)?$/.test(e.data.hash || '')) {
        location.hash = e.data.hash;
        return;
      }
      if (e.data?.type === 'changed') {
        store.load().catch(() => {});
      }
    };
    sw.addEventListener('message', onMsg);
    return () => sw.removeEventListener('message', onMsg);
  }, []);

  // Pick up changes made on another device when the page comes back after a minute away.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAt.current = Date.now();
        return;
      }
      if (!hiddenAt.current || Date.now() - hiddenAt.current < HIDDEN_RELOAD_MS) return;
      hiddenAt.current = 0;
      if (document.querySelector('dialog[open]')) return;
      store.load().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  if (boot === 'signed-out') {
    return <SignIn hasUser={hasUser || !!notice} message={notice} onDone={() => { setNotice(''); setBoot('ready'); }} />;
  }
  if (boot === 'failed') return <SignIn failed message={message} />;

  const Screen = getScreen(current.name);
  const screen = Screen ? <Screen params={current.params} /> : null;
  const collapsed = prefs.side === 'icons';
  const toggleLabel = collapsed ? t('app.side.expand') : t('app.side.collapse');

  return (
    <>
      <aside className="side">
        <div className="side-head">
          <Brand date={date} />
        </div>
        <SideNav current={current.name} />
        <div className="side-foot">
          <IconButton
            icon={collapsed ? CHROME.expand : CHROME.collapse}
            label={toggleLabel}
            tip={t('tips.side')}
            className="side-toggle"
            aria-expanded={!collapsed}
            onClick={() => L.change((s) => { s.prefs.side = s.prefs.side === 'icons' ? 'open' : 'icons'; }, { quiet: true })}
          />
          <HeadActions place="side" />
          <a className="xo-link" href="/" data-r-back="">
            {t('app.r.back')}
          </a>
        </div>
        <SideGrip />
      </aside>
      <div className="main">
        <header className="top">
          <Brand date={date} />
          <HeadActions place="head" />
        </header>
        <main id="view" tabIndex={-1}>
          <Suspense fallback={<p className="loading">Opening&hellip;</p>}>{screen}</Suspense>
        </main>
        <aside id="detail" className="detail-col" aria-label={t('common.details')} ref={setDetailColumn} />
      </div>
      <Pane />
      <PlanFloat />
      <BottomTabs current={current.name} />
      <Palette />
      <Shortcuts />
      <Toasts />
      <Tips />
    </>
  );
}
