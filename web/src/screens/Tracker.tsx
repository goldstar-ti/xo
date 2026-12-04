import { useMemo, useState, type ReactElement } from 'react';
import { screenName } from '/js/names.js';
import * as M from '/js/tracker/model.js';
import { NOBBIE_ID } from '/js/tracker/nobbie.js';
import { Button, TabStrip, Tree, type TreeNode } from '../ui';
import { BoardView } from '../tracker/BoardView';
import { Detail } from '../tracker/Detail';
import { ListView } from '../tracker/ListView';
import { KeysHelp, useTrackerKeys } from '../tracker/keys';
import { NewItem, NewProject, ProjectSettings } from '../tracker/Projects';
import { Activity, Handover, History, NeedsTest, Pivot } from '../tracker/Reports';
import { NobbieBanner } from '../tracker/Nobbie';
import { TABS, useTracker, type Tab } from '../tracker/state';
import { t } from '../xo/text';

/** The Tracker screen in XOR (/r/#/tracker, /r/#/tracker/<REF>): projects, a list with no cap, the board, reports, project dialogs, keys and an item's details. */
export default function Tracker({ params }: { params: string[] }) {
  const ctx = useTracker(params[0]);
  const [help, setHelp] = useState(false);
  useTrackerKeys(ctx, () => setHelp(true));
  const { ui } = ctx;
  const all = M.projects();
  const projectItems = [{ key: 'all', label: t('tracker.all_projects') }, ...all.map((p) => ({ key: p.id, label: p.name }))];
  const nodes = useMemo<TreeNode[]>(() => {
    const entry = (p: M.Project): TreeNode => ({ key: p.id, label: p.name });
    const archived = M.projects({ archived: true }).filter((p) => p.archived);
    const out: TreeNode[] = [{ key: 'all', label: t('tracker.all_projects') }, ...M.projects().map(entry)];
    if (archived.length) out.push({ key: 'group:archived', label: t('tracker.archived'), children: archived.map(entry) });
    return out;
  }, [ctx.rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const open = !!ui.selected;
  const own = all.filter((p) => !p.readOnly);
  const views: Record<Tab, ReactElement> = {
    list: <ListView ctx={ctx} />,
    board: <BoardView ctx={ctx} />,
    'needs-test': <NeedsTest ctx={ctx} />,
    handover: <Handover ctx={ctx} />,
    pivot: <Pivot ctx={ctx} />,
    history: <History ctx={ctx} />,
    activity: <Activity ctx={ctx} />,
  };
  const view = views[ui.tab];
  const close = () => ctx.ask(null);

  return (
    <div className="screen screen-fit tr tw:flex tw:flex-col tw:gap-4">
      <header className="page-head">
        <h1>{screenName('tracker')}</h1>
        <div className="actions">
          <Button variant="primary" disabled={!own.length} onClick={ctx.newItem}>{t('tracker.new_item')}</Button>
          <Button data-fk="tr-new-project" onClick={() => ctx.ask({ kind: 'project' })}>{t('tracker.new_project')}</Button>
          {ui.project !== 'all' && ui.project !== NOBBIE_ID ? (
            <Button data-fk="tr-project-settings" onClick={() => ctx.ask({ kind: 'settings', project: ui.project })}>{t('tracker.project_settings')}</Button>
          ) : null}
        </div>
      </header>
      <TabStrip className="tr-strip" label={t('tracker.projects_aria')} items={projectItems} active={ui.project} onSelect={ctx.setProject} />
      <div className="tr-cols">
        <nav className="tr-side">
          <Tree label={t('tracker.tree_aria')} nodes={nodes} selected={ui.project} onSelect={(k) => { if (k !== 'group:archived') ctx.setProject(k); }} />
        </nav>
        <div className="tr-main tw:flex tw:flex-col tw:gap-4">
          <TabStrip label={t('tracker.views_aria')} items={TABS.map((k) => ({ key: k, label: t(`tracker.tabs.${k}`) }))} active={ui.tab} onSelect={(k) => ctx.setTab(k as Tab)} />
          <div className={open ? 'tw:grid tw:gap-6 tw:items-start tw:lg:grid-cols-[minmax(0,1fr)_minmax(22rem,32rem)]' : undefined}>
            <div className={open ? 'tw:min-w-0 tw:hidden tw:lg:block' : 'tw:min-w-0'}>
              <div className="tw:flex tw:flex-col tw:gap-4">
                <NobbieBanner project={ui.project} />
                {all.length ? view : <p className="empty">{t('tracker.no_projects')}</p>}
              </div>
            </div>
            <aside
              className={open ? 'tw:min-w-0 tw:lg:sticky tw:lg:top-4 tw:lg:max-h-[calc(100dvh-2rem)] tw:lg:overflow-auto tw:rounded-xo tw:border-rule tw:border-line tw:bg-surface tw:p-4' : 'tw:hidden'}
              aria-label={t('tracker.detail_aria')}
            >
              {ui.selected ? <Detail key={ui.selected} id={ui.selected} ctx={ctx} /> : null}
            </aside>
          </div>
        </div>
      </div>
      {ctx.dialog?.kind === 'project' ? <NewProject onClose={close} done={(id) => ctx.setProject(id)} /> : null}
      {ctx.dialog?.kind === 'item' ? <NewItem key={ctx.dialog.project} project={ctx.dialog.project} onClose={close} done={(id) => ctx.select(id, { focus: true })} /> : null}
      {ctx.dialog?.kind === 'settings' ? <ProjectSettings key={ctx.dialog.project} id={ctx.dialog.project} onClose={close} /> : null}
      {help ? <KeysHelp onClose={() => setHelp(false)} /> : null}
    </div>
  );
}
