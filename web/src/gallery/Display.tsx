import { useState } from 'react';
import { t } from '../xo/text';
import { GalSection, Spec } from './Shell';
import { Button, Callout, LeadCard, LinkRow, Pager, Progress, SortList, Stat } from '../ui';

/** Gallery section for callouts, progress, stats, link rows, lead cards, sort lists and pagers. */
export function DisplaySection() {
  const [order, setOrder] = useState(['Alpha', 'Beta', 'Gamma']);
  const pageItems = ['One', 'Two', 'Three', 'Four', 'Five'];

  return (
    <GalSection id="display" icon="tabler/layout-rows">
      <Spec name="lead_card" wide>
        <div data-gal-example="lead-card">
          <LeadCard
            icon="tabler/clock-play"
            label={t('appearance.preview.samples.day')}
            pill={t('appearance.preview.samples.tag_due')}
            title={t('appearance.preview.samples.link_title')}
            meta={[{ icon: 'tabler/map-pin', text: t('appearance.preview.samples.link_sub') }]}
            actions={[
              <Button key="a" variant="primary">
                {t('appearance.preview.samples.save')}
              </Button>,
            ]}
            solid
            module="today"
          />
        </div>
      </Spec>
      <Spec name="callout" wide>
        <div data-gal-example="callout">
          <Callout kind="warning" icon="tabler/info-circle">
            {t('appearance.preview.samples.callout')}
          </Callout>
        </div>
      </Spec>
      <Spec name="stat">
        <div data-gal-example="stat">
          <Stat label={t('appearance.preview.samples.figure_label')} value="12" />
        </div>
      </Spec>
      <Spec name="progress">
        <div data-gal-example="progress">
          <Progress value={0.4} label={t('appearance.preview.samples.progress')} />
        </div>
      </Spec>
      <Spec name="link_row" wide>
        <div data-gal-example="link-row">
          <LinkRow
            icon="tabler/calendar"
            title={t('appearance.preview.samples.link_title')}
            sub={t('appearance.preview.samples.link_sub')}
            href="#/gallery"
          />
        </div>
      </Spec>
      <Spec name="sort_list" wide>
        <div data-gal-example="sort-list">
          <SortList
            items={order}
            label={t('appearance.preview.samples.row_one')}
            onMove={(_f, _t, next) => setOrder(next)}
          />
        </div>
      </Spec>
      <Spec name="pager" wide>
        <div data-gal-example="pager">
          <Pager
            items={pageItems}
            perPage={2}
            label={t('appearance.preview.samples.row_one')}
            render={(item) => <li key={item}>{item}</li>}
          />
        </div>
      </Spec>
    </GalSection>
  );
}
