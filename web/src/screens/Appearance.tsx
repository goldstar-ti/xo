import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { fmtTime } from '/js/core.js';
import { screenName } from '/js/names.js';
import { t, text } from '../xo/text';
import { useLook } from '../xo/look';
import {
  Badge,
  Button,
  Disclosure,
  FoldAllButton,
  IconButton,
  SearchBox,
  Segmented,
  Tree,
  type TreeNode,
} from '../ui';
import { PV_FOR_TAB, PreviewPane } from '../appearance/PreviewPane';
import { GROUPS, type GroupId } from '../appearance/registry';
import { useAppearanceRegistry } from '../appearance/tabs';

const WIDE_MQ = '(min-width: 68rem)';

/** State-driven Appearance screen in XOR (/r/#/appearance). */
export default function Appearance() {
  const { L, prefs, item: activeSched, canUndo } = useLook();
  const { items, accs, overlays } = useAppearanceRegistry();

  const [query, setQuery] = useState('');
  const [pvSection, setPvSection] = useState(() => PV_FOR_TAB[prefs.lookTab] || 'controls');
  const [pvPopped, setPvPopped] = useState(false);
  const [wide, setWide] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(WIDE_MQ).matches : true));
  const [accOpen, setAccOpen] = useState<Record<string, boolean>>({});
  const [narrowOpen, setNarrowOpen] = useState(false);
  const accordionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia(WIDE_MQ);
    const onChange = (e: MediaQueryListEvent) => setWide(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const view: 'standard' | 'advanced' = prefs.view === 'advanced' ? 'advanced' : 'standard';
  const curTab: GroupId = GROUPS.includes(prefs.lookTab as GroupId) ? (prefs.lookTab as GroupId) : 'theme';
  const groupNames: Record<string, string> = text('appearance.groups') || {};

  const isShown = (it: (typeof items)[number]) => view === 'advanced' || !it.adv || !!it.changed;
  const advChanged = items.filter((i) => i.adv && i.changed).length;
  const changedIn = (g: GroupId) => items.filter((i) => i.group === g && i.changed).length;
  const accChanged = (k: string) => items.filter((i) => i.acc === k && i.changed).length;

  const accKeysFor = (g: GroupId) => {
    const seen: string[] = [];
    for (const it of items) {
      if (it.group === g && isShown(it) && it.acc && !seen.includes(it.acc)) seen.push(it.acc);
    }
    return seen;
  };

  const q = query.trim().toLowerCase();

  const treeNodes: TreeNode[] = useMemo(() => {
    return GROUPS.map((g) => {
      const kids = accKeysFor(g).map((k) => {
        const n = accChanged(k);
        return {
          key: `${g}/${k}`,
          label: accs[k]?.title || k,
          extra: n ? <Badge kind="accent">{String(n)}</Badge> : undefined,
        };
      });
      const n = changedIn(g);
      return {
        key: g,
        label: groupNames[g] || g,
        open: g === curTab,
        extra: n ? <Badge kind="accent">{String(n)}</Badge> : undefined,
        children: kids.length ? kids : undefined,
      };
    });
  }, [items, accs, view, groupNames]);

  const onTreeSelect = (key: string) => {
    const [g, k] = key.split('/') as [GroupId, string | undefined];
    L.change((s) => { s.prefs.lookTab = g; }, { quiet: true, sameStep: true });
    setQuery('');
    if (PV_FOR_TAB[g]) setPvSection(PV_FOR_TAB[g]);
    if (k) {
      setAccOpen((prev) => ({ ...prev, [k]: true }));
      requestAnimationFrame(() => {
        const el = document.getElementById(`acc-${k.replace(':', '-')}`);
        el?.scrollIntoView({ block: 'nearest' });
      });
    }
    setNarrowOpen(false);
  };

  const renderGroup = (g: GroupId) => {
    const mine = items.filter((i) => i.group === g && isShown(i));
    const always = mine.filter((i) => !i.acc);
    const keys = accKeysFor(g);

    const accEls = keys.map((k) => {
      const def = accs[k];
      const n = accChanged(k);
      const list = mine.filter((i) => i.acc === k);
      let lastSub: string | undefined;
      return (
        <Disclosure
          key={k}
          id={`acc-${k.replace(':', '-')}`}
          title={def?.title || k}
          open={!!accOpen[k]}
          badge={n ? <Badge kind="accent">{t('appearance.acc.changed', { n })}</Badge> : undefined}
          onToggle={(o) => setAccOpen((prev) => ({ ...prev, [k]: o }))}
        >
          <div className="look-acc">
            {list.map((it) => {
              const showSub = it.sub && it.sub !== lastSub;
              if (it.sub) lastSub = it.sub;
              return (
                <Fragment key={it.id}>
                  {showSub ? <h3 className="look-sub">{it.sub}</h3> : null}
                  <div
                    className="look-item"
                    data-level={it.adv ? 'advanced' : undefined}
                    data-changed={it.adv && it.changed ? '' : undefined}
                  >
                    {it.node}
                  </div>
                </Fragment>
              );
            })}
            {def?.reset ? (
              <div className="look-reset acc-reset">
                <Button className="small" data-fk={`reset-${k}`} onClick={def.reset}>
                  {t('appearance.acc.reset_one', { name: def.title })}
                </Button>
              </div>
            ) : null}
          </div>
        </Disclosure>
      );
    });

    return (
      <>
        {always.length > 0 ? (
          <div className="look-acc">
            {always.map((it) => (
              <div
                key={it.id}
                className="look-item"
                data-level={it.adv ? 'advanced' : undefined}
                data-changed={it.adv && it.changed ? '' : undefined}
              >
                {it.node}
              </div>
            ))}
          </div>
        ) : null}
        {accEls.length >= 2 ? (
          <div className="fold-row">
            <FoldAllButton scopeRef={accordionRef} data-fk={`fold-all:${g}`} />
          </div>
        ) : null}
        {accEls.length > 0 ? (
          <div ref={accordionRef} className="xo-accordion">
            {accEls}
          </div>
        ) : null}
      </>
    );
  };

  const renderSearch = () => {
    const hits = items.filter((i) => i.search.includes(q));
    if (hits.length === 0) {
      return <p className="hint">{t('appearance.search.none')}</p>;
    }
    return (
      <div className="look-acc look-results">
        {hits.map((it) => (
          <div key={it.id} className="look-item">
            <p className="hint look-crumb">
              {groupNames[it.group] || it.group}
              {it.acc && accs[it.acc] ? ` / ${accs[it.acc].title}` : ''}
            </p>
            {it.node}
          </div>
        ))}
      </div>
    );
  };

  const treeEl = (
    <Tree
      label={t('appearance.tree.label')}
      nodes={treeNodes}
      selected={q ? null : curTab}
      selectParents
      onSelect={onTreeSelect}
    />
  );

  const viewOpts: [string, string][] = [
    ['standard', t('appearance.view.standard')],
    ['advanced', advChanged > 0 ? t('appearance.view.advanced_changed', { n: advChanged }) : t('appearance.view.advanced')],
  ];

  const previewNode = (
    <PreviewPane
      section={pvSection}
      onSection={setPvSection}
      popped={pvPopped}
      onPopToggle={() => setPvPopped((p) => !p)}
    />
  );

  return (
    <div className="screen screen-fit look-screen" data-view={view}>
      <header className="page-head">
        <h1>{screenName('appearance')}</h1>
      </header>

      {activeSched ? (
        <div className="banner">
          <span>
            {t('appearance.banner', {
              name: activeSched.name,
              from: fmtTime(activeSched.from),
              to: fmtTime(activeSched.to),
            })}
          </span>
          {L.editing ? (
            <Button className="small" data-fk="stop-editing" onClick={() => L.setEditing(null)}>
              {t('appearance.stop_editing')}
            </Button>
          ) : null}
        </div>
      ) : null}

      <p className="note">{t('appearance.device_only')}</p>

      <div className="look-bar">
        <Segmented
          label={t('appearance.view.label')}
          options={viewOpts}
          value={view}
          fk="view"
          onChange={(v) => L.change((s) => { s.prefs.view = v; })}
        />
        <SearchBox
          id="look-search"
          value={query}
          label={t('appearance.search.label')}
          placeholder={t('appearance.search.placeholder')}
          onInput={setQuery}
        />
        <IconButton
          icon="tabler/arrow-back-up"
          label={t('appearance.quick.undo')}
          disabled={!canUndo}
          data-fk="undo"
          onClick={() => L.undo()}
        />
      </div>

      <p className="hint">{t('appearance.view.hint')}</p>

      {!wide ? (
        pvPopped ? (
          <p className="hint">{t('appearance.preview.popped')}</p>
        ) : (
          <Disclosure id="acc-preview" title={t('appearance.preview_label')}>
            {previewNode}
          </Disclosure>
        )
      ) : null}

      <div className={wide ? `look-cols look-wide${pvPopped ? ' pv-out' : ''}` : 'look-cols'}>
        {wide ? (
          treeEl
        ) : (
          <Disclosure
            id="acc-sections"
            title={t('appearance.tree.sections')}
            open={narrowOpen}
            onToggle={setNarrowOpen}
          >
            {treeEl}
          </Disclosure>
        )}

        <div
          id="look-panel"
          className="look-panel"
          role="region"
          aria-label={t('appearance.heading')}
        >
          {q ? renderSearch() : renderGroup(curTab)}
        </div>

        {wide && !pvPopped ? (
          <aside className="look-preview" aria-label={t('appearance.preview_label')}>
            <h2>{t('appearance.preview_label')}</h2>
            {previewNode}
          </aside>
        ) : null}
      </div>

      {pvPopped ? previewNode : null}
      {overlays}
    </div>
  );
}
