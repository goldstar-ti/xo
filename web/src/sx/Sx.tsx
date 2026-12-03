import { useId, type HTMLAttributes } from 'react';
import { iconFor } from '/js/icons.js';
import { useLook } from '../xo/look';
import { Icon } from '../ui/Icon';
import { SHAPES } from './shapes';

export interface SxProps extends HTMLAttributes<HTMLSpanElement> {
  target: string;
  icon?: string;
  state?: 'done' | 'missed';
}

/**
 * A graphic for one sx target such as 'line:routine' or 'tile:appt'. icon: the entry's own icon, drawn when the spec shows it.
 * state: 'done' or 'missed' for a sample outside a day line. Colours, sizes and weights come from the variables boot.js writes;
 * the shape and the icon are drawn here and follow the look through useLook().
 */
export function Sx({ target, icon, state, className, ...rest }: SxProps) {
  const { L } = useLook();
  const clip = useId();
  const s = L.sxSpec(target);
  const k = L.SX_KINDS[target.split(':')[1]];
  const kindIcon = iconFor(`k:${k.icon[0]}`, k.icon[1]);
  const ico = s.content.show === 'own' ? icon || kindIcon : s.content.show === 'kind' ? kindIcon : '';
  const d = SHAPES[s.shape.kind](s.shape.corner);

  return (
    <span {...rest} className={className ? `sx ${className}` : 'sx'} data-sx={target} data-sx-state={state} aria-hidden="true">
      <svg className="sx-art" viewBox="0 0 24 24" focusable="false">
        {d && <path className="sx-bg" d={d} />}
        {d && <path className="sx-shape" d={d} />}
        {d && s.fx.kind === 'inner' && (
          <>
            <clipPath id={clip}>
              <path d={d} clipRule="evenodd" />
            </clipPath>
            <g clipPath={`url(#${CSS.escape(clip)})`}>
              <path className="sx-inner" d={d} />
            </g>
          </>
        )}
      </svg>
      {ico && <Icon value={ico} cls="sx-ico" />}
    </span>
  );
}
