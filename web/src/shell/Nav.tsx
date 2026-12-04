import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { screenIcon, DEFAULT_ICONS } from '/js/icons.js';
import { screenName } from '/js/names.js';
import { t } from '../xo/text';
import { useLook } from '../xo/look';
import { useStore } from '../xo/store';
import { IconPicker } from '../appearance/IconPicker';
import { Icon, MenuList, type MenuItem } from '../ui';
import { openInPane } from './Pane';
import { usePane } from './panestore';
import { tabKeys, visibleNav } from './start';

const LONG_PRESS_MS = 550;
/** Screens that open in the side pane on a wide window. */
const PANE_NAV = ['appearance', 'settings'];

const conceptVar = (k: string): CSSProperties =>
  k === 'more' ? {} : ({ '--concept': `var(--concept-${k === 'inbox' ? 'tasks' : k})` } as CSSProperties);

/** One screen's link: icon and name, the Inbox count, and the right-click or long-press menu. */
export function NavLink({ k, current, side }: { k: string; current: string; side: boolean }) {
  const { L, prefs } = useLook();
  const waiting = useStore((s) => s.byKind('inbox').length);
  const ref = useRef<HTMLAnchorElement>(null);
  const press = useRef<{ timer: number; fired: boolean }>({ timer: 0, fired: false });
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [picking, setPicking] = useState(false);
  const on = k === current || (k === 'more' && !tabKeys(prefs).includes(current));
  const label = k === 'more' ? t('app.more') : screenName(k);
  const collapsed = side && prefs.side === 'icons';
  const paneState = usePane();
  const inPane = PANE_NAV.includes(k) && paneState.on;
  const tip = [collapsed ? label : '', inPane ? t('canvas.rail_pane') : ''].filter(Boolean).join('. ');

  const items: MenuItem[] = [
    { id: 'open', label: t('common.menu.open'), icon: 'tabler/external-link', run: () => { location.hash = `#/${k}`; } },
    ...(inPane ? [{ id: 'pane', label: t('common.menu.pane'), icon: 'tabler/layout-sidebar-right', run: () => { openInPane(k); } }] : []),
    { id: 'icon', label: t('common.menu.icon'), icon: 'tabler/icons', run: () => setPicking(true) },
    ...(k !== 'appearance' && k !== 'more'
      ? [{
          id: 'hide',
          label: t('common.menu.hide'),
          icon: 'tabler/eye-off',
          run: () => L.change((st) => {
            if (!st.prefs.nav.hidden.includes(k)) st.prefs.nav.hidden = [...st.prefs.nav.hidden, k];
          }),
        }]
      : []),
  ];

  const onContext = (e: MouseEvent) => {
    if (e.shiftKey) return; // Shift+right-click keeps the browser's own menu
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY });
  };
  const onDown = (e: PointerEvent<HTMLAnchorElement>) => {
    if (e.pointerType === 'mouse') return;
    const { clientX: x, clientY: y } = e;
    window.clearTimeout(press.current.timer);
    press.current.fired = false;
    press.current.timer = window.setTimeout(() => {
      press.current.fired = true;
      setMenu({ x, y });
    }, LONG_PRESS_MS);
  };
  const stop = () => window.clearTimeout(press.current.timer);

  return (
    <>
      <a
        ref={ref}
        href={`#/${k}`}
        data-nav={k}
        className={on ? 'on' : undefined}
        aria-current={on ? 'page' : undefined}
        title={tip || undefined}
        style={inPane ? { ...conceptVar(k), position: 'relative' } : conceptVar(k)}
        onContextMenu={onContext}
        onPointerDown={onDown}
        onPointerUp={stop}
        onPointerCancel={stop}
        onPointerMove={stop}
        onClick={(e) => {
          if (press.current.fired) {
            e.preventDefault();
            press.current.fired = false;
          }
        }}
      >
        <Icon value={screenIcon(k)} />
        <span className="nav-label">{label}</span>
        {inPane ? (
          <span
            className="nav-dot"
            aria-hidden="true"
            style={{ position: 'absolute', top: '0.4rem', right: '0.5rem', width: '0.5rem', height: '0.5rem', borderRadius: '50%', background: 'var(--leaf)' }}
          />
        ) : null}
        {k === 'inbox' ? (
          <span
            className="nav-count tw:ml-auto tw:text-xs tw:rounded-pill tw:bg-leaf-soft tw:text-leaf-ink tw:px-2"
            data-inbox-count=""
            hidden={!waiting}
            aria-label={t('inbox.count', { n: waiting })}
          >
            {waiting}
          </span>
        ) : null}
      </a>
      {menu ? (
        <MenuList
          items={items}
          label={label}
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
        />
      ) : null}
      <IconPicker
        open={picking}
        anchor={ref.current}
        value={prefs.icons?.[k] || ''}
        def={DEFAULT_ICONS[k] || 'tabler/circle'}
        title={label}
        onPick={(v) =>
          L.change((st) => {
            const next = { ...st.prefs.icons };
            if (v) next[k] = v;
            else delete next[k];
            st.prefs.icons = next;
          })
        }
        onClose={() => setPicking(false)}
      />
    </>
  );
}

/** The side bar's list of screens. */
export function SideNav({ current }: { current: string }) {
  const { prefs } = useLook();
  const keys = visibleNav(prefs);
  return (
    <nav aria-label={t('app.sections_aria')} data-mods={keys.join(',')}>
      {keys.map((k) => (
        <NavLink key={k} k={k} current={current} side />
      ))}
    </nav>
  );
}

/** The phone's bottom bar: the chosen sections, then More. */
export function BottomTabs({ current }: { current: string }) {
  const { prefs } = useLook();
  const keys = tabKeys(prefs);
  return (
    <nav className="tabs" aria-label={t('app.sections_aria')} data-tabs={keys.join(',')}>
      {keys.map((k) => (
        <NavLink key={k} k={k} current={current} side={false} />
      ))}
      <NavLink k="more" current={current} side={false} />
    </nav>
  );
}
