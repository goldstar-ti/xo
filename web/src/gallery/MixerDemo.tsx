import { GlyphMixer } from '../sx/GlyphMixer';
import { GalSection, Spec } from './Shell';

/** Gallery section showcasing the live GlyphMixer. */
export function MixerDemoSection() {
  return (
    <GalSection id="mixer" icon="tabler/palette" full>
      <Spec name="glyph_mixer" full>
        <div data-gal-example="glyph-mixer" style={{ width: '100%' }}>
          <GlyphMixer />
        </div>
      </Spec>
    </GalSection>
  );
}
