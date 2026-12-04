// Settings: the tree of sections beside the section on show (a list on a narrow screen).
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { screenName } from '/js/names.js';
import { t } from '../xo/text';
import { Select, Tree, type TreeNode } from '../ui';
import { Claude } from '../settings/Claude';
import { Data } from '../settings/Data';
import { Fields } from '../settings/Fields';
import { Keys } from '../settings/Keys';
import { Evening, Guard, Lines, TaskSettings, Times } from '../settings/General';
import { Lists } from '../settings/Lists';
import { Notifications } from '../settings/Push';
import { resetStatus, useSettings } from '../settings/useSettings';
import { Voice } from '../settings/Voice';

const GROUPS: [string, string, string[]][] = [
  ['daily', 'tabler/sun', ['times', 'tasks', 'evening']],
  ['checkins', 'tabler/checklist', ['lookups', 'guard', 'lines']],
  ['typing', 'tabler/keyboard', ['voice', 'keys']],
  ['records', 'tabler/forms', ['fields']],
];
const LEAF_ICONS: Record<string, string> = { data: 'tabler/database', notifications: 'tabler/bell', claude: 'tabler/message-chatbot' };
const WIDE_REM = 40;
const NODE_KEY = 'xo-settings-node';

// Each node maps to the section it draws.
const SECTIONS: Record<string, (() => ReactNode) | null> = {
  times: () => <Times />,
  tasks: () => <TaskSettings />,
  evening: () => <Evening />,
  lookups: () => <Lists />,
  guard: () => <Guard />,
  lines: () => <Lines />,
  voice: () => <Voice />,
  notifications: () => <Notifications />,
  keys: () => <Keys />,
  fields: () => <Fields />,
  data: () => <Data />,
  claude: () => <Claude />,
};
const GROUP_KIDS = Object.fromEntries(GROUPS.map(([k, , kids]) => [k, kids]));
const VALID = new Set([...Object.keys(GROUP_KIDS), ...Object.keys(SECTIONS)]);
const label = (k: string) => (GROUP_KIDS[k] ? t(`settings.groups.${k}`) : t(`settings.${k}.heading`));

function startNode(): string {
  try {
    const saved = localStorage.getItem(NODE_KEY);
    if (saved && VALID.has(saved)) return saved;
  } catch { /* storage unavailable */ }
  return 'daily';
}

/** The Settings screen. */
export default function Settings() {
  const { status } = useSettings();
  const box = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(() => window.innerWidth >= WIDE_REM * 16);
  const [current, setCurrent] = useState(startNode);

  useEffect(() => { resetStatus(); }, []);
  // Wide when the screen's own box (not the window) has room for the tree beside the sections.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWide(el.clientWidth >= WIDE_REM * 16);
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const choose = (key: string) => {
    if (!VALID.has(key)) return;
    setCurrent(key);
    try { localStorage.setItem(NODE_KEY, key); } catch { /* storage unavailable */ }
  };
  const nodes: TreeNode[] = [
    ...GROUPS.map(([k, icon, kids]) => ({ key: k, label: label(k), icon, open: true, children: kids.map((c) => ({ key: c, label: label(c) })) })),
    { key: 'data', label: label('data'), icon: LEAF_ICONS.data },
    { key: 'claude', label: label('claude'), icon: LEAF_ICONS.claude },
    { key: 'notifications', label: label('notifications'), icon: LEAF_ICONS.notifications },
  ];
  const options = nodes.flatMap((n) => [
    [n.key, n.label] as [string, string],
    ...(n.children || []).map((c) => [c.key, `  ${c.label}`] as [string, string]),
  ]);
  const shown = (GROUP_KIDS[current] || [current]).map((k) => {
    const draw = SECTIONS[k];
    return draw ? <Fragment key={k}>{draw()}</Fragment> : null;
  });
  // Leaves of a group sit under it in the list; data, notifications and claude stand alone.
  return (
    <div ref={box} className="screen screen-fit settings-screen">
      <header className="page-head">
        <h1>{screenName('settings')}</h1>
        <div className="actions">
          <span className="meta" role="status">{status}</span>
          <a className="ghost" href="#/appearance">{t('settings.appearance_link')}</a>
        </div>
      </header>
      {wide ? (
        <div className="settings-layout settings-cols">
          <nav className="settings-nav">
            <Tree label={t('settings.tree_aria')} nodes={nodes} selected={current} selectParents onSelect={choose} />
          </nav>
          <div className="settings-body">{shown}</div>
        </div>
      ) : (
        <div className="settings-layout settings-narrow">
          <div className="settings-pick">
            <Select id="s-settings-node" options={options} value={current} aria-label={t('settings.tree_aria')} onChange={(e) => choose(e.target.value)} />
          </div>
          <div className="settings-body">{shown}</div>
        </div>
      )}
    </div>
  );
}
