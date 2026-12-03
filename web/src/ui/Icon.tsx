import { useEffect, useState } from 'react';
import { iconMarkup, loadSet, parseIcon } from '/js/icons.js';

/** Renders a Phosphor or Tabler icon via the shared icon sets. */
export function Icon({ value, cls }: { value: string; cls?: string }) {
  const [, setTick] = useState(0);
  const html = iconMarkup(value);

  useEffect(() => {
    if (html) return;
    let alive = true;
    loadSet(parseIcon(value).set).then(() => {
      if (alive) setTick((n) => n + 1);
    });
    return () => { alive = false; };
  }, [value, html]);

  return (
    <span
      className={cls ? `ico ${cls}` : 'ico'}
      aria-hidden="true"
      data-icon={value}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
