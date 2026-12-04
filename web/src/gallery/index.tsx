import { useCallback, useMemo, useState } from 'react';
import { t } from '../xo/text';
import { useLook } from '../xo/look';
import { Button, Chip, SearchBox, Tag } from '../ui';
import { GAL_SECTIONS, GalContext } from './Shell';
import { ButtonsSection } from './Buttons';
import { FieldsSection } from './Fields';
import { DialsSection } from './Dials';
import { DisplaySection } from './Display';
import { FoldsSection } from './Folds';
import { OverlaysSection } from './Overlays';
import { StackSection } from './Stack';
import { SxDemoSection } from './SxDemo';
import { MixerDemoSection } from './MixerDemo';
import { FormSection } from './Form';
import { EditorSection } from './Editor';
import { ListsSection } from './Lists';

/** Live catalogue of every XOR component, following the active look. */
export default function Gallery() {
  const { look } = useLook();
  const [query, setQuery] = useState('');
  const [pick, setPick] = useState('all');
  const [folded, setFolded] = useState<Set<string>>(new Set());
  const [counts, setCounts] = useState<Record<string, { total: number; shown: number }>>({});

  const toggleFold = useCallback((id: string) => {
    setFolded((f) => {
      const n = new Set(f);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }, []);
  const report = useCallback((id: string, total: number, shown: number) => {
    setCounts((c) => (c[id] && c[id].total === total && c[id].shown === shown ? c : { ...c, [id]: { total, shown } }));
  }, []);
  const ctx = useMemo(() => ({ query, pick, folded, toggleFold, report }), [query, pick, folded, toggleFold, report]);

  const allFolded = GAL_SECTIONS.every((s) => folded.has(s.id));
  const shownTotal = GAL_SECTIONS.reduce((n, s) => n + (counts[s.id]?.shown ?? 0), 0);
  const kit = (look as { kit?: string }).kit || 'xo';

  return (
    <GalContext.Provider value={ctx}>
      <header className="page-head gal-head">
        <div className="gal-head-text">
          <h1>{t('gallery.title')}</h1>
          <p className="note">{t('gallery.intro')}</p>
        </div>
        <div className="gal-tools">
          <SearchBox label={t('gallery.find')} placeholder={t('gallery.find')} value={query} onInput={setQuery} />
          <Button
            variant="ghost"
            data-gal-fold-all=""
            onClick={() => setFolded(allFolded ? new Set() : new Set(GAL_SECTIONS.map((s) => s.id)))}
          >
            {t(allFolded ? 'gallery.open_all' : 'gallery.fold_all')}
          </Button>
          <Tag kind="neutral">{t('gallery.kit_tag', { kit: t(`appearance.kit.${kit}`) })}</Tag>
        </div>
      </header>
      <nav className="gal-nav" aria-label={t('gallery.sections_nav')}>
        <Chip kind="filter" tick={false} pressed={pick === 'all'} count={shownTotal} onClick={() => setPick('all')} data-gal-pick="all">
          {t('gallery.all')}
        </Chip>
        {GAL_SECTIONS.map((s) => (
          <Chip
            key={s.id}
            kind="filter"
            tick={false}
            pressed={pick === s.id}
            count={counts[s.id]?.shown ?? ''}
            onClick={() => setPick(s.id)}
            data-gal-pick={s.id}
          >
            {t(`gallery.short.${s.id}`)}
          </Chip>
        ))}
      </nav>
      {query.trim() && shownTotal === 0 ? (
        <p className="note" data-gal-none="">
          {t('gallery.no_match')}
        </p>
      ) : null}
      <div className="gal-grid">
        <ButtonsSection />
        <FieldsSection />
        <DialsSection />
        <DisplaySection />
        <FoldsSection />
        <OverlaysSection />
        <StackSection />
        <SxDemoSection />
        <MixerDemoSection />
        <FormSection />
        <EditorSection />
        <ListsSection />
      </div>
    </GalContext.Provider>
  );
}
