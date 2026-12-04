import { useMemo } from 'react';
import { t } from '../xo/text';
import { VirtualList } from '../ui';

/** Gallery section for the virtual list. */
export function ListsSection() {
  const rows = useMemo(() => Array.from({ length: 5000 }, (_, i) => i + 1), []);
  return (
    <section className="gal-sec" data-gal="virtual">
      <h2>{t('gallery.sections.virtual')}</h2>
      <div data-gal-example="virtual-list">
        <VirtualList
          items={rows}
          getKey={(n) => String(n)}
          label={t('gallery.samples.virtual_label')}
          maxHeight="16rem"
          render={(n) => t('gallery.samples.virtual_row', { n })}
        />
      </div>
    </section>
  );
}
