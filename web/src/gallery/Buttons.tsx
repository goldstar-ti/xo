import { useState } from 'react';
import { t } from '../xo/text';
import { Badge, Button, Chip, IconButton, KeyCaps, PlainLink, PlayRing, Tag } from '../ui';

/** Gallery section for buttons, chips, tags, badges, keycaps and play ring. */
export function ButtonsSection() {
  const [clicks, setClicks] = useState(0);
  const [pressed, setPressed] = useState(false);

  return (
    <section className="gal-sec" data-gal="buttons">
      <h2>{t('gallery.sections.buttons')}</h2>
      <div className="gal-row">
        <div data-gal-example="button-primary">
          <Button variant="primary" onClick={() => setClicks((n) => n + 1)}>
            {t('appearance.preview.samples.save')}
          </Button>
        </div>
        <div data-gal-example="button-ghost">
          <Button variant="ghost">{t('appearance.preview.samples.cancel')}</Button>
        </div>
        <div data-gal-example="button-danger">
          <Button variant="danger">{t('appearance.preview.samples.delete')}</Button>
        </div>
        <div data-gal-example="icon-button">
          <IconButton icon="tabler/settings" label={t('appearance.preview.samples.icon_button')} />
        </div>
        <div data-gal-example="plain-link">
          <PlainLink href="#/gallery">{t('appearance.preview.samples.save')}</PlainLink>
        </div>
        <div data-gal-example="chip">
          <Chip pressed={pressed} kind="filter" icon="tabler/star" count={3} onClick={() => setPressed((p) => !p)}>
            {t('appearance.preview.samples.day')}
          </Chip>
        </div>
        <div data-gal-example="tag">
          <Tag kind="warning">{t('appearance.preview.samples.tag_due')}</Tag>
        </div>
        <div data-gal-example="badge">
          <Badge kind="accent">3</Badge>
        </div>
        <div data-gal-example="keycaps">
          <KeyCaps label="Ctrl+K" />
        </div>
        <div data-gal-example="play-ring">
          <PlayRing label={t('appearance.preview.samples.play')} progress={0.4} />
        </div>
        <span className="meta" data-gal-clicks="">
          {clicks}
        </span>
      </div>
    </section>
  );
}
