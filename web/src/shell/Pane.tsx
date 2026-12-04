import { lazy, Suspense, useEffect, useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { screenName } from '/js/names.js';
import { Icon, IconButton } from '../ui';
import { getScreen } from '../screens/registry';
import { t } from '../xo/text';
import { openNoticesTab } from './Notices';
import {
  WIDTH_RANGE, closeTab, launch, openTab, paneOn, pinTitle, pinnable, setLauncher, setMax, setMin, setWidth, showTab, togglePin, usePane,
} from './panestore';

const Dock = lazy(() => import('./Dock').then((m) => ({ default: m.Dock })));

const CHECK_TYPES = ['morning', 'evening', 'weekly'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const zoom = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zoom')) || 1;
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const clamp = (r: number) => Math.min(WIDTH_RANGE[1], Math.max(WIDTH_RANGE[0], r));

/** A screen drawn inside a tab. */
function PageBody({ name, params }: { name: string; params: string[] }) {
  const Screen = getScreen(name);
  return Screen ? <Screen params={params} /> : null;
}

/** The tab a route opens in the pane (Settings, Appearance, a check-in of a known type), or null for any other route. */
export function paneTarget(name: string, params: string[] = []): { key: string; title: string; params: string[] } | null {
  if (name === 'settings' || name === 'appearance') return { key: `page:${name}`, title: screenName(name), params: [] };
  if (name === 'checkin' && CHECK_TYPES.includes(params[0])) {
    const day = DAY.test(params[1] || '') ? params[1] : '';
    return { key: `page:checkin:${params[0]}${day ? `:${day}` : ''}`, title: t(`checkin.title.${params[0]}`), params: [params[0], day].filter(Boolean) };
  }
  return null;
}

/** Opens a route as a pane tab (port of toPane in app.js). Returns false when the pane is off or the route has no tab. */
export function openInPane(name: string, params: string[] = []): boolean {
  const target = paneTarget(name, params);
  if (!target || !paneOn()) return false;
  const node = <PageBody name={name} params={target.params} />;
  openTab({ key: target.key, title: target.title, kind: 'page', render: () => node });
  return true;
}

// A pinned page (a tab key) opens from its key: page:settings, page:appearance, page:checkin:<type>[:<day>] or notices.
setLauncher((key) => {
  if (key === 'notices') { openNoticesTab(); return; }
  const [, name, type, day] = String(key).split(':');
  if (name === 'checkin') openInPane(name, [type, day].filter(Boolean));
  else if (name) openInPane(name);
});

/** The right split: a head of pinned launchers, tabs and tools, then each tab's body, or the dock when no tab is open. */
export function Pane() {
  const p = usePane();
  const asideRef = useRef<HTMLElement>(null);
  const focusKey = useRef<string | null>(null);
  const empty = p.tabs.length === 0;
  const activeTab = p.tabs.find((x) => x.key === p.active);

  // The attributes the stylesheet reads from the root, set only while the pane is in use.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute('data-pane', p.on && !empty);
    root.toggleAttribute('data-pane-dock', p.on && empty);
    root.toggleAttribute('data-pane-min', p.on && !p.max && p.min);
    root.toggleAttribute('data-pane-max', p.on && p.max);
  }, [p.on, empty, p.min, p.max]);
  useEffect(() => () => {
    for (const a of ['data-pane', 'data-pane-dock', 'data-pane-min', 'data-pane-max']) document.documentElement.removeAttribute(a);
  }, []);
  // GridStack boards inside the pane and the dock re-measure when it changes size.
  useEffect(() => { window.dispatchEvent(new Event('resize')); }, [p.on, p.tabs.length, p.active, p.min, p.max, p.width]);
  useLayoutEffect(() => {
    const key = focusKey.current;
    if (!key) return;
    focusKey.current = null;
    asideRef.current?.querySelector<HTMLElement>(`[data-tab-btn="${CSS.escape(key)}"]`)?.focus();
  });

  const onGrip = (e: PointerEvent<HTMLDivElement>) => {
    const aside = asideRef.current;
    if (!aside) return;
    e.preventDefault();
    const grip = e.currentTarget;
    grip.setPointerCapture(e.pointerId);
    const z = zoom();
    const r = rem();
    const startX = e.clientX;
    const startW = aside.getBoundingClientRect().width / z / r;
    let last = startW;
    const move = (ev: globalThis.PointerEvent) => {
      last = clamp(startW + (startX - ev.clientX) / z / r);
      aside.style.setProperty('--pane-w', `${last.toFixed(2)}rem`);
    };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      setWidth(last);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  };
  const onGripKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const now = (asideRef.current?.getBoundingClientRect().width ?? 0) / zoom() / rem();
    setWidth(now + (e.key === 'ArrowLeft' ? 2 : -2));
  };
  const onAsideKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !activeTab || activeTab.kind !== 'form') return;
    e.preventDefault();
    closeTab(activeTab.key);
  };
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, key: string) => {
    const i = p.tabs.findIndex((x) => x.key === key);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const next = p.tabs[(i + (e.key === 'ArrowRight' ? 1 : p.tabs.length - 1)) % p.tabs.length];
      focusKey.current = next.key;
      showTab(next.key);
      e.preventDefault();
    } else if (e.key === 'Delete') {
      closeTab(key);
      e.preventDefault();
    }
  };

  const style = p.width ? ({ '--pane-w': `${p.width}rem` } as CSSProperties) : undefined;
  return (
    <aside ref={asideRef} className="pane" hidden={!p.on} aria-label={t('pane.label')} style={style} onKeyDown={onAsideKey}>
      <div
        className="pane-grip"
        role="separator"
        aria-orientation="vertical"
        aria-label={t('pane.resize')}
        tabIndex={0}
        onPointerDown={onGrip}
        onKeyDown={onGripKey}
      />
      <div className="pane-head">
        <div className="pane-launchers" role="group" aria-label={t('pane.launchers')}>
          {p.pins.map(({ key, icon }) => {
            const title = pinTitle(key);
            const label = key === 'page:settings' ? t('pane.open_settings') : key === 'page:appearance' ? t('pane.open_appearance') : t('pane.open_pinned', { title });
            return (
              <IconButton
                key={key}
                icon={icon}
                label={label}
                className="pane-launch"
                data-pin={key}
                aria-pressed={p.active === key}
                onClick={() => {
                  if (p.tabs.some((x) => x.key === key)) {
                    focusKey.current = key;
                    showTab(key);
                  } else launch(key);
                }}
              />
            );
          })}
        </div>
        <div className="pane-tabs" role="tablist" aria-label={t('pane.label')}>
          {p.tabs.map((tab) => {
            const on = tab.key === p.active;
            return (
              <div key={tab.key} className="pane-tab-wrap">
                <button
                  type="button"
                  role="tab"
                  className="pane-tab"
                  title={tab.title}
                  aria-selected={on}
                  tabIndex={on ? 0 : -1}
                  data-tab-btn={tab.key}
                  onClick={() => showTab(tab.key)}
                  onKeyDown={(e) => onTabKey(e, tab.key)}
                >
                  <Icon value={tab.icon} />
                  <span className="pane-tab-label">{tab.title}</span>
                </button>
                {pinnable(tab.key) ? (
                  <button
                    type="button"
                    className="pane-tab-pin"
                    aria-label={t('pane.pin_tab', { title: tab.title })}
                    title={t('pane.pin_tab', { title: tab.title })}
                    aria-pressed={p.pins.some((x) => x.key === tab.key)}
                    onClick={() => togglePin(tab.key)}
                  >
                    <Icon value="tabler/pin" />
                  </button>
                ) : null}
                <button
                  type="button"
                  className="pane-tab-close"
                  aria-label={t('pane.close_tab', { title: tab.title })}
                  title={t('pane.close_tab', { title: tab.title })}
                  onClick={() => closeTab(tab.key)}
                >
                  <Icon value="tabler/x" />
                </button>
              </div>
            );
          })}
        </div>
        <div className="pane-tools">
          <IconButton
            icon={p.max ? 'tabler/chevrons-down' : 'tabler/chevrons-left'}
            label={p.max ? t('pane.unmax') : t('pane.max')}
            tip={t('tips.pane_max')}
            className="pane-max"
            aria-pressed={p.max}
            onClick={() => setMax(!p.max)}
          />
          <IconButton
            icon="tabler/chevrons-right"
            label={p.min ? t('pane.restore') : t('pane.min')}
            tip={t('tips.pane_min')}
            className="pane-min"
            onClick={() => setMin(!p.min)}
          />
        </div>
      </div>
      <div className="pane-bodies">
        {p.tabs.map((tab) => (
          <div key={tab.key} className="pane-body" role="tabpanel" data-tab-key={tab.key} hidden={tab.key !== p.active}>
            <Suspense fallback={<p className="loading">Opening&hellip;</p>}>{tab.render()}</Suspense>
          </div>
        ))}
      </div>
      <div className="pane-dock" role="region" aria-label={t('pane.dock.label')}>
        {p.on ? <Suspense fallback={null}><Dock /></Suspense> : null}
      </div>
    </aside>
  );
}
