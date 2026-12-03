import { t } from '../xo/text';
import { useLook } from '../xo/look';
import { Sx } from '../sx/Sx';

/** Gallery section showing line glyphs, done samples and icon tiles for every sx kind. */
export function SxDemoSection() {
  const { L } = useLook();

  return (
    <section className="gal-sec" data-gal="sx">
      <h2>{t('gallery.sections.sx')}</h2>
      <div className="gal-row">
        {Object.entries(L.SX_KINDS).map(([k, spec]) => (
          <div key={k} data-gal-example={`sx-${k}`} data-module={spec.mod} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span>{k}</span>
            <Sx target={`line:${k}`} />
            <Sx target={`line:${k}`} state="done" />
            {spec.tile !== false && <Sx target={`tile:${k}`} icon={spec.icon[1]} />}
          </div>
        ))}
      </div>
    </section>
  );
}
