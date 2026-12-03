import { lazy, Suspense, useEffect, useState, type ComponentType, type CSSProperties } from 'react';
import { screenIcon } from '/js/icons.js';
import { isOn } from '/js/modules.js';
import { screenName } from '/js/names.js';
import * as store from '/js/store.js';
import { t, text } from './xo/text';
import { useLook } from './xo/look';
import { route, useHash } from './router';
import { Icon } from './ui/Icon';
import { Toasts } from './ui/Toasts';
import { Tips } from './ui/Tips';
import { SignIn } from './screens/SignIn';

export type Boot = 'ready' | 'signed-out' | 'failed';

const Home = lazy(() => import('./screens/Home'));
const More = lazy(() => import('./screens/More'));
const NotBuilt = lazy(() => import('./screens/NotBuilt'));

/** Registry of screens rebuilt in XOR; later steps add gallery, appearance, etc. */
export const BUILT: Record<string, () => Promise<{ default: ComponentType<any> }>> = {
  gallery: () => import('./gallery'),
  appearance: () => import('./screens/Appearance'),
  today: () => import('./screens/Today'),
  routine: () => import('./screens/Routine'),
  tasks: () => import('./screens/Tasks'),
  diary: () => import('./screens/Diary'),
  bills: () => import('./screens/Bills'),
  obligations: () => import('./screens/Duties'),
  notes: () => import('./screens/Notes'),
  checkin: () => import('./screens/Checkin'),
  plan: () => import('./screens/Plan'),
  workbook: () => import('./screens/Workbook'),
};

const lazyCache = new Map<string, ComponentType<any>>();
function getBuilt(name: string): ComponentType<any> | null {
  if (!(name in BUILT)) return null;
  let Comp = lazyCache.get(name);
  if (!Comp) {
    Comp = lazy(BUILT[name]);
    lazyCache.set(name, Comp);
  }
  return Comp;
}

const conceptVar = (k: string): CSSProperties =>
  ({ '--concept': `var(--concept-${k === 'inbox' ? 'tasks' : k})` }) as CSSProperties;

/** Root shell for XOR: shared look, shared store, hash routes. */
export function App({ boot: initialBoot }: { boot: Boot }) {
  const [boot, setBoot] = useState<Boot>(initialBoot);
  const hash = useHash();
  const { prefs } = useLook();
  const current = route(hash);

  useEffect(() => {
    const onSignedOut = () => setBoot('signed-out');
    window.addEventListener('xo:signed-out', onSignedOut);
    return () => window.removeEventListener('xo:signed-out', onSignedOut);
  }, []);

  useEffect(() => {
    document.body.dataset.view = current.name;
  }, [current.name]);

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

  if (boot === 'signed-out') return <SignIn />;
  if (boot === 'failed') return <SignIn failed />;

  const allNav = Object.keys(text('app.nav') || {}).filter(isOn);
  const order = prefs.nav?.order || [];
  const hidden = new Set(prefs.nav?.hidden || []);
  const nav = [
    ...order.filter((k) => allNav.includes(k) && !hidden.has(k)),
    ...allNav.filter((k) => !order.includes(k) && !hidden.has(k)),
  ];
  const tabKeys = (prefs.tabs || []).filter(isOn);

  const navLink = (k: string) => {
    const on = k === current.name || (k === 'more' && current.name === 'more');
    return (
      <a
        key={k}
        href={`#/${k}`}
        data-nav={k}
        style={conceptVar(k)}
        className={on ? 'on' : undefined}
        aria-current={on ? 'page' : undefined}
      >
        <Icon value={screenIcon(k)} />
        <span className="nav-label">{k === 'more' ? t('app.more') : screenName(k)}</span>
      </a>
    );
  };

  const brand = (
    <p className="brand">
      <span className="brand-mark">
        <span className="brand-text">{t('app.r.name')}</span>
      </span>
    </p>
  );

  const BuiltScreen = getBuilt(current.name);
  let screen = <NotBuilt routeKey={current.name} />;
  if (current.name === 'home') screen = <Home />;
  else if (current.name === 'more') screen = <More />;
  else if (BuiltScreen) screen = <BuiltScreen params={current.params} />;

  return (
    <>
      <aside className="side">
        <div className="side-head">{brand}</div>
        <nav aria-label={t('app.sections_aria')}>{nav.map(navLink)}</nav>
        <div className="side-foot">
          <a className="xo-link" href="/" data-r-back="">
            {t('app.r.back')}
          </a>
        </div>
      </aside>
      <div className="main">
        <header className="top">
          {brand}
          <div className="head-actions">
            <a className="xo-link" href="/">
              {t('app.r.back')}
            </a>
          </div>
        </header>
        <main id="view" tabIndex={-1}>
          <Suspense fallback={<p className="loading">Opening&hellip;</p>}>{screen}</Suspense>
        </main>
      </div>
      <nav className="tabs" aria-label={t('app.sections_aria')}>
        {tabKeys.map(navLink)}
        {navLink('more')}
      </nav>
      <Toasts />
      <Tips />
    </>
  );
}
