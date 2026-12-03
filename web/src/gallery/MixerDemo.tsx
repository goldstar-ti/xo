import { t } from '../xo/text';
import { GlyphMixer } from '../sx/GlyphMixer';

/** Gallery section showcasing the live GlyphMixer. */
export function MixerDemoSection() {
  return (
    <section className="gal-sec" data-gal="mixer">
      <h2>{t('gallery.sections.mixer')}</h2>
      <div className="gal-row">
        <div data-gal-example="glyph-mixer" style={{ width: '100%' }}>
          <GlyphMixer />
        </div>
      </div>
    </section>
  );
}
