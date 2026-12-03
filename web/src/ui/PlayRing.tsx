import type { ButtonHTMLAttributes } from 'react';

export interface PlayRingProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  progress?: number;
}

/** Round play button with a progress ring matching playRing() in ui.js. */
export function PlayRing({ label, progress = 0, className, type = 'button', ...rest }: PlayRingProps) {
  const pct = Math.min(1, Math.max(0, Number(progress) || 0));
  const cls = className ? `xo-play ${className}` : 'xo-play';
  return (
    <button {...rest} type={type} className={cls} aria-label={label} title={label}>
      <svg className="xo-ring" viewBox="0 0 36 36" aria-hidden="true" focusable="false">
        <circle className="xo-ring-track" cx={18} cy={18} r={16} pathLength={100} fill="none" strokeWidth={3} />
        <circle
          className="xo-ring-bar"
          cx={18}
          cy={18}
          r={16}
          pathLength={100}
          fill="none"
          strokeWidth={3}
          strokeDasharray={`${(pct * 100).toFixed(1)} 100`}
          transform="rotate(-90 18 18)"
        />
        <polygon className="xo-ring-play" points="14.5,12 14.5,24 25,18" fill="currentColor" />
      </svg>
    </button>
  );
}
