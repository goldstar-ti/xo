import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { t } from '../xo/text';
import { Badge, Icon, IconButton } from '../ui';

export interface GalState {
  query: string;
  pick: string;
  folded: Set<string>;
  toggleFold: (id: string) => void;
  report: (id: string, total: number, shown: number) => void;
}

/** Search text, section filter and fold state shared by the gallery page and its cards. */
export const GalContext = createContext<GalState>({
  query: '',
  pick: 'all',
  folded: new Set(),
  toggleFold() {},
  report() {},
});

/** The gallery sections in page order, with the icon on each card head. */
export const GAL_SECTIONS: { id: string; icon: string; full?: boolean }[] = [
  { id: 'buttons', icon: 'tabler/click' },
  { id: 'fields', icon: 'tabler/forms' },
  { id: 'dials', icon: 'tabler/adjustments-horizontal' },
  { id: 'display', icon: 'tabler/layout-rows' },
  { id: 'folds', icon: 'tabler/fold' },
  { id: 'overlays', icon: 'tabler/message' },
  { id: 'stack', icon: 'tabler/layout-grid' },
  { id: 'sx', icon: 'tabler/triangle' },
  { id: 'mixer', icon: 'tabler/palette', full: true },
  { id: 'form', icon: 'tabler/checklist' },
  { id: 'editor', icon: 'tabler/markdown', full: true },
  { id: 'virtual', icon: 'tabler/list-details', full: true },
];

export interface SpecProps {
  name: string;
  kind?: string;
  wide?: boolean;
  full?: boolean;
  children?: ReactNode;
}

/** One tile: the live example on a stage with a monospace caption. `name` is a key under gallery.specs. */
export function Spec({ name, kind, wide, full, children }: SpecProps) {
  const { query } = useContext(GalContext);
  const title = t(`gallery.specs.${name}.name`);
  const note = t(`gallery.specs.${name}.note`, { kind });
  const q = query.trim().toLowerCase();
  const match = !q || `${title} ${note}`.toLowerCase().includes(q);
  const cls = ['gal-spec', full ? 'gal-full' : wide ? 'gal-wide' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls} data-gal-spec={name} hidden={!match}>
      <div className="gal-stage">{children}</div>
      <span className="gal-name">
        <b>{title}</b>
        {note ? ` ${note}` : null}
      </span>
    </div>
  );
}

export interface GalSectionProps {
  id: string;
  icon: string;
  full?: boolean;
  children?: ReactNode;
}

/** A gallery card: icon tile, title, count of shown tiles and a fold button. Folds without `details`. */
export function GalSection({ id, icon, full, children }: GalSectionProps) {
  const { query, pick, folded, toggleFold, report } = useContext(GalContext);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const open = !folded.has(id);
  const hiddenByPick = pick !== 'all' && pick !== id;
  const name = t(`gallery.sections.${id}`);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const total = body.querySelectorAll('.gal-spec').length;
    const now = body.querySelectorAll('.gal-spec:not([hidden])').length;
    setShown(now);
    report(id, total, now);
  }, [query, children, id, report]);

  return (
    <section
      className={full ? 'gal-card gal-card-full' : 'gal-card'}
      data-gal={id}
      hidden={hiddenByPick || (!!query.trim() && shown === 0)}
    >
      <div className="gal-card-head">
        <span className="gal-tile">
          <Icon value={icon} />
        </span>
        <h2>{name}</h2>
        <Badge kind="accent">{shown}</Badge>
        <IconButton
          icon={open ? 'tabler/chevron-up' : 'tabler/chevron-down'}
          label={t(open ? 'gallery.fold_section' : 'gallery.open_section', { name })}
          aria-expanded={open}
          className="gal-fold"
          onClick={() => toggleFold(id)}
          data-gal-fold={id}
        />
      </div>
      <div className="gal-body" ref={bodyRef} hidden={!open}>
        {children}
      </div>
    </section>
  );
}
