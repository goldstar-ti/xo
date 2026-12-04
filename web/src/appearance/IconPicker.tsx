import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { PHOSPHOR_WEIGHTS, iconValue, loadCatalogue, loadSet, parseIcon } from '/js/icons.js';
import { t } from '../xo/text';
import { Button, Icon, Popover, SearchBox, Segmented, Select, useVirtualRows } from '../ui';

const PER_ROW = 8;
const formatName = (name: string) => name.replace(/-/g, ' ');

export interface IconPickerProps {
  /** Currently chosen icon value (or empty for default). */
  value: string;
  /** Default icon value to show and revert to. */
  def: string;
  /** Title shown in the popover header. */
  title: string;
  /** Whether the popover is open. */
  open: boolean;
  /** Element the popover anchors to. */
  anchor: HTMLElement | null;
  /** Called when an icon is picked, or null when reset to default. */
  onPick: (value: string | null) => void;
  /** Called when the popover closes. */
  onClose: () => void;
}

/** Popover icon picker supporting Phosphor (6 weights) and Tabler (Regular/Fill + stroke weight). */
export function IconPicker({ value, def, title, open, anchor, onPick, onClose }: IconPickerProps) {
  const parsed = useMemo(() => parseIcon(value || def), [value, def]);
  const [tabler, setTabler] = useState(parsed.tabler);
  const [weight, setWeight] = useState(parsed.weight || 'regular');
  const [stroke, setStroke] = useState<number | null>(parsed.stroke);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('');
  const [catalogue, setCatalogue] = useState<any>(null);
  const [iconMap, setIconMap] = useState<Record<string, string> | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setTabler(parsed.tabler);
    setWeight(parsed.weight || 'regular');
    setStroke(parsed.stroke);
  }, [open, parsed.tabler, parsed.weight, parsed.stroke]);

  const setKey = useMemo(() => {
    const p = parseIcon(iconValue(tabler, parsed.name, weight === 'regular' ? '' : weight, stroke));
    return p.set;
  }, [tabler, parsed.name, weight, stroke]);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setIconMap(null);
    Promise.all([loadCatalogue(), loadSet(setKey)]).then(([c, map]) => {
      if (!alive) return;
      setCatalogue(c);
      setIconMap(map);
    });
    return () => { alive = false; };
  }, [open, setKey]);

  const setInfo = catalogue?.[tabler ? 'tabler' : 'phosphor'];
  const cats: [string, string[]][] = setInfo?.cats || [];
  const tags: Record<string, string[]> = setInfo?.tags || {};

  const filtered = useMemo(() => {
    if (!iconMap) return [];
    let names: string[] = cat ? (cats.find(([k]) => k === cat)?.[1] || []) : Object.keys(iconMap);
    names = names.filter((n) => iconMap[n]);
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length) {
      names = names.filter((n) => words.every((w) => n.includes(w) || (tags[n] || []).some((tg) => tg.includes(w))));
    }
    return names;
  }, [iconMap, cat, cats, query, tags]);

  const currentVal = value || def;
  const rowCount = Math.ceil(filtered.length / PER_ROW);
  const v = useVirtualRows(rowCount, gridRef, 48);
  const firstOn = filtered.includes(parsed.name) ? -1 : 0;

  // Arrow keys move by one cell or one row; a cell outside the drawn rows is reached by scrolling to its row first.
  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const grid = gridRef.current;
    if (!grid) return;
    const at = Number((document.activeElement as HTMLElement | null)?.dataset?.i);
    if (!Number.isFinite(at)) return;
    const deltas: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: PER_ROW,
      ArrowUp: -PER_ROW,
      Home: -at,
      End: filtered.length - 1 - at,
    };
    const delta = deltas[e.key];
    if (delta === undefined) return;
    e.preventDefault();
    const to = Math.max(0, Math.min(filtered.length - 1, at + delta));
    const focusTo = () => grid.querySelector<HTMLButtonElement>(`.ip-cell[data-i="${to}"]`)?.focus();
    if (grid.querySelector(`.ip-cell[data-i="${to}"]`)) { focusTo(); return; }
    grid.scrollTop = Math.floor(to / PER_ROW) * 48;
    requestAnimationFrame(() => requestAnimationFrame(focusTo));
  };

  const weightOpts = tabler ? ['regular', 'fill'] : PHOSPHOR_WEIGHTS;
  const strokeOpts: [string, string][] = [
    ['', t('icons.stroke_theme')],
    ['1', '1'],
    ['1.5', '1.5'],
    ['2', '2'],
    ['2.5', '2.5'],
  ];

  const statusText = !iconMap
    ? t('icons.loading')
    : Object.keys(iconMap).length === 0
      ? t('icons.offline')
      : filtered.length === 0
        ? t('icons.none')
        : t('icons.r.count', { n: filtered.length.toLocaleString('en-AU') });

  const anchorRef = useRef<HTMLElement | null>(anchor);
  anchorRef.current = anchor;

  return (
    <Popover
      open={open}
      anchorRef={anchorRef}
      title={t('icons.picker_label', { name: title })}
      wide
      onClose={onClose}
    >
      <div className="icon-pop-body">
        <div className="ip-head">
          <Icon value={currentVal} cls="ip-preview" />
          <span className="ip-name">{formatName(parsed.name)}</span>
          <Button
            variant="ghost"
            data-fk="ip-default"
            onClick={() => onPick(null)}
          >
            {t('icons.default')}
          </Button>
        </div>

        <div className="ip-controls">
          <Segmented
            label={t('icons.set')}
            options={[['phosphor', t('icons.phosphor')], ['tabler', t('icons.tabler')]]}
            value={tabler ? 'tabler' : 'phosphor'}
            fk="ip-set"
            onChange={(v) => {
              setTabler(v === 'tabler');
              setWeight('regular');
              setCat('');
            }}
          />
          <Segmented
            label={t('icons.weight_label')}
            options={weightOpts.map((w) => [w, t(`icons.weights.${w}`)])}
            value={weightOpts.includes(weight) ? weight : 'regular'}
            fk="ip-weight"
            onChange={(w) => {
              setWeight(w);
              onPick(iconValue(tabler, parsed.name, w === 'regular' ? '' : w, stroke));
            }}
          />
        </div>

        {tabler && weight !== 'fill' ? (
          <div className="ip-controls">
            <Segmented
              label={t('icons.stroke')}
              options={strokeOpts}
              value={stroke ? String(stroke) : ''}
              fk="ip-stroke"
              onChange={(s) => {
                const next = s ? Number(s) : null;
                setStroke(next);
                onPick(iconValue(tabler, parsed.name, '', next));
              }}
            />
          </div>
        ) : null}

        <div className="ip-controls">
          <SearchBox
            value={query}
            onInput={setQuery}
            label={t('icons.search')}
            placeholder={t('icons.search')}
            id="ip-search"
          />
          {cats.length > 0 ? (
            <Select
              id="ip-cat"
              aria-label={t('icons.category')}
              value={cat}
              options={[['', t('icons.all')], ...cats.map(([k, l]): [string, string] => [k, `${k} (${l.length})`])]}
              onChange={(e) => setCat(e.target.value)}
            />
          ) : null}
        </div>

        <div
          ref={gridRef}
          className="ip-grid"
          role="listbox"
          aria-label={t('icons.grid_aria')}
          data-set={setKey}
          data-virtual=""
          onKeyDown={onGridKeyDown}
        >
          {v.top > 0 ? <div aria-hidden="true" style={{ height: v.top }} /> : null}
          {v.items.map((row) => (
            <div key={row.key} className="ip-row" role="presentation" data-index={row.index} ref={v.measure}>
              {filtered.slice(row.index * PER_ROW, row.index * PER_ROW + PER_ROW).map((name, k) => {
                const i = row.index * PER_ROW + k;
                const val = iconValue(tabler, name, weight === 'regular' ? '' : weight, stroke);
                const on = name === parsed.name;
                return (
                  <button
                    key={name}
                    type="button"
                    className="ip-cell"
                    role="option"
                    data-name={name}
                    data-i={i}
                    aria-selected={on}
                    aria-label={formatName(name)}
                    title={formatName(name)}
                    tabIndex={on || i === firstOn ? 0 : -1}
                    onClick={() => onPick(val)}
                  >
                    <Icon value={val} />
                  </button>
                );
              })}
            </div>
          ))}
          {v.bottom > 0 ? <div aria-hidden="true" style={{ height: v.bottom }} /> : null}
        </div>

        <p className="hint ip-status" aria-live="polite">{statusText}</p>
      </div>
    </Popover>
  );
}
