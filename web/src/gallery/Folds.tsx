import { useRef, useState } from 'react';
import { t } from '../xo/text';
import { GalSection, Spec } from './Shell';
import { Disclosure, FoldAllButton, TabStrip, Tree } from '../ui';

/** Gallery section for disclosures, fold-all button, tab strip and tree. */
export function FoldsSection() {
  const scopeRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState('one');
  const [sel, setSel] = useState('a');

  return (
    <GalSection id="folds" icon="tabler/fold">
      <Spec name="disclosure" full>
        <div
          ref={scopeRef}
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: '0.5rem', width: '100%' }}
        >
          <div data-gal-example="fold-all">
            <FoldAllButton scopeRef={scopeRef} />
        </div>
          <div data-gal-example="disclosure">
            <Disclosure title={t('appearance.preview.samples.tab_one')} icon="tabler/calendar-due" count={4}>
              <p>{t('appearance.preview.samples.notice')}</p>
            </Disclosure>
        </div>
          <div data-gal-example="disclosure-two">
            <Disclosure title={t('appearance.preview.samples.tab_two')}>
              <p>{t('appearance.preview.samples.callout')}</p>
            </Disclosure>
        </div>
        </div>
      </Spec>
      <Spec name="tab_strip" wide>
        <div data-gal-example="tab-strip">
          <TabStrip
            label={t('appearance.preview.samples.tabs_label')}
            active={tab}
            onSelect={setTab}
            items={[
              { key: 'one', label: t('appearance.preview.samples.tab_one') },
              { key: 'two', label: t('appearance.preview.samples.tab_two') },
            ]}
          />
        </div>
      </Spec>
      <Spec name="tree" wide>
        <div data-gal-example="tree">
          <Tree
            label={t('appearance.preview.samples.tabs_label')}
            selected={sel}
            onSelect={setSel}
            nodes={[
              {
                key: 'g1',
                label: t('appearance.preview.samples.tab_one'),
                open: true,
                children: [
                  { key: 'a', label: t('appearance.preview.samples.day') },
                  { key: 'b', label: t('appearance.preview.samples.week') },
                ],
              },
            ]}
          />
        </div>
      </Spec>
    </GalSection>
  );
}
