import { useState } from 'react';
import { t } from '../xo/text';
import { GalSection, Spec } from './Shell';
import { Badge, Button, Chip, IconButton, KeyCaps, PlainLink, PlayRing, Tag } from '../ui';

/** Gallery section for buttons, chips, tags, badges, keycaps and play ring. */
export function ButtonsSection() {
  const [clicks, setClicks] = useState(0);
  const [pressed, setPressed] = useState(false);

  return (
    <GalSection id="buttons" icon="tabler/click">
      <Spec name="button" wide>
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
        <span className="meta" data-gal-clicks="">
          {clicks}
        </span>
      </Spec>
      <Spec name="icon_button">
        <div data-gal-example="icon-button">
          <IconButton icon="tabler/settings" label={t('appearance.preview.samples.icon_button')} />
        </div>
      </Spec>
      <Spec name="plain_link">
        <div data-gal-example="plain-link">
          <PlainLink href="#/gallery">{t('appearance.preview.samples.save')}</PlainLink>
        </div>
      </Spec>
      <Spec name="chip" wide>
        <div data-gal-example="chip">
          <Chip pressed={pressed} kind="filter" icon="tabler/star" count={3} onClick={() => setPressed((p) => !p)}>
            {t('appearance.preview.samples.day')}
          </Chip>
        </div>
      </Spec>
      <Spec name="tag">
        <div data-gal-example="tag">
          <Tag kind="warning">{t('appearance.preview.samples.tag_due')}</Tag>
        </div>
      </Spec>
      <Spec name="badge">
        <div data-gal-example="badge">
          <Badge kind="accent">3</Badge>
        </div>
      </Spec>
      <Spec name="keycaps">
        <div data-gal-example="keycaps">
          <KeyCaps label="Ctrl+K" />
        </div>
      </Spec>
      <Spec name="play_ring">
        <div data-gal-example="play-ring">
          <PlayRing label={t('appearance.preview.samples.play')} progress={0.4} />
        </div>
      </Spec>
    </GalSection>
  );
}
