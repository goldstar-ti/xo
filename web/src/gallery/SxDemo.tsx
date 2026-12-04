import { GalSection, Spec } from './Shell';
import { useLook } from '../xo/look';
import { Sx } from '../sx/Sx';

/** Gallery section showing line glyphs, done samples and icon tiles for every sx kind. */
export function SxDemoSection() {
  const { L } = useLook();

  return (
    <GalSection id="sx" icon="tabler/triangle">
      {Object.entries(L.SX_KINDS).map(([k, spec]) => (
        <Spec key={k} name="sx" kind={k}>
          <div data-gal-example={`sx-${k}`} data-module={spec.mod} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <span>{k}</span>
            <Sx target={`line:${k}`} />
            <Sx target={`line:${k}`} state="done" />
            {spec.tile !== false && <Sx target={`tile:${k}`} icon={spec.icon[1]} />}
          </div>
        </Spec>
      ))}
    </GalSection>
  );
}
