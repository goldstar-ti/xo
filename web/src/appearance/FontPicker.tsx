import { useEffect, useMemo, useState } from 'react';
import { t, text } from '../xo/text';
import { useLook } from '../xo/look';
import { Chip, RangeDial, SearchBox } from '../ui';

export interface FontEntry {
  id: string;
  name: string;
  cat: string;
  var?: boolean;
}

type AxisRanges = Record<string, Record<string, [number, number, number]>>;

let cachedCatalogue: FontEntry[] | null = null;
let cachedAxes: AxisRanges = {};
let loadingPromise: Promise<void> | null = null;

function ensureCatalogue(): Promise<void> {
  if (cachedCatalogue) return Promise.resolve();
  if (!loadingPromise) {
    loadingPromise = Promise.all([
      fetch('/vendor/fonts/axes.json')
        .then((r) => (r.ok ? r.json() : {}))
        .then((a) => { cachedAxes = a && typeof a === 'object' ? (a as AxisRanges) : {}; })
        .catch(() => {}),
      fetch('/vendor/fonts/catalogue.json')
        .then((r) => (r.ok ? r.json() : []))
        .then((list) => { cachedCatalogue = Array.isArray(list) ? list : []; })
        .catch(() => { cachedCatalogue = []; }),
    ]).then(() => {});
  }
  return loadingPromise;
}

/** Shared hook that loads the local font catalogue and variable-axis metadata once. */
export function useFontCatalogue() {
  const [ready, setReady] = useState(!!cachedCatalogue);
  useEffect(() => {
    if (cachedCatalogue) return;
    let alive = true;
    ensureCatalogue().then(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  return { ready, catalogue: cachedCatalogue || [], axes: cachedAxes };
}

export interface FontPickerProps {
  /** Look field key, e.g. 'fontBody', 'fontHead', 'fontSub', 'fontNum', 'fontMono'. */
  field: string;
  /** Accessible label for the font picker. */
  label: string;
  /** Category filter default ('', 'sans', 'serif', 'mono', 'display'). */
  defaultCat?: string;
}

/** Searchable font picker backed by the local font catalogue and XOLook.ensureFont. */
export function FontPicker({ field, label, defaultCat = '' }: FontPickerProps) {
  const { L, look, defaults } = useLook();
  const { ready, catalogue, axes } = useFontCatalogue();
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState(defaultCat);
  const current = String(look[field] || defaults[field] || 'system');

  const curated = useMemo(() => {
    const map = L.FONTS || {};
    return Object.entries(map).map(([id, def]: [string, any]) => ({
      id,
      name: String(def?.name || id),
      cat: String(def?.cat || 'sans'),
      curated: true,
    }));
  }, [L.FONTS]);

  const list = useMemo(() => {
    const seen = new Set<string>();
    const all: { id: string; name: string; cat: string }[] = [];
    for (const f of curated) {
      seen.add(f.id);
      all.push(f);
    }
    for (const f of catalogue) {
      if (!seen.has(f.id)) {
        seen.add(f.id);
        all.push(f);
      }
    }
    const q = query.trim().toLowerCase();
    return all
      .filter((f) => (!cat || f.cat === cat) && (!q || f.name.toLowerCase().includes(q) || f.id.toLowerCase().includes(q)))
      .slice(0, 60);
  }, [curated, catalogue, cat, query]);

  const cats = [
    ['', t('appearance.font.all')],
    ['sans', t('appearance.font.cats.sans')],
    ['serif', t('appearance.font.cats.serif')],
    ['mono', t('appearance.font.cats.mono')],
    ['display', t('appearance.font.cats.display')],
  ];

  const pick = (id: string) => {
    L.ensureFont?.(id);
    L.change((_s, l) => { l[field] = id; });
  };

  const slug = current.startsWith('g:') ? current.slice(2) : current;
  const fontAxes = axes[slug] || {};
  const axisNames: Record<string, string> = text('appearance.type.axes') || {};
  const savedAxes: Record<string, number> = (look.axes && look.axes[field]) || {};

  return (
    <div className="font-picker" data-fk={`font-${field}`} role="group" aria-label={label}>
      <div className="font-picker-bar">
        <SearchBox
          value={query}
          onInput={setQuery}
          label={t('appearance.font.search')}
          placeholder={t('appearance.font.search')}
          id={`font-q-${field}`}
        />
        <div className="row" role="group" aria-label={t('appearance.font.category')}>
          {cats.map(([id, lbl]) => (
            <Chip
              key={id || 'all'}
              kind="filter"
              pressed={cat === id}
              data-fk={`font-cat-${field}:${id || 'all'}`}
              onClick={() => setCat(id)}
            >
              {lbl}
            </Chip>
          ))}
        </div>
      </div>

      <div className="font-list" role="listbox" aria-label={label}>
        {list.map((f) => {
          const on = f.id === current;
          return (
            <button
              key={f.id}
              type="button"
              role="option"
              aria-selected={on}
              className={`font-opt${on ? ' on' : ''}`}
              data-fk={`font-${field}:${f.id}`}
              style={{ fontFamily: L.stackOf ? L.stackOf(f.id) : undefined }}
              onClick={() => pick(f.id)}
            >
              <span>{f.name}</span>
            </button>
          );
        })}
        {!ready && list.length === 0 ? <p className="hint">{t('appearance.font.loading')}</p> : null}
      </div>

      {Object.keys(fontAxes).length > 0 ? (
        <div className="font-axes">
          {Object.entries(fontAxes).map(([tag, [min, def, max]]) => {
            const val = savedAxes[tag] ?? def;
            const step = max - min <= 10 ? 0.1 : 1;
            return (
              <RangeDial
                key={tag}
                label={axisNames[tag] || tag}
                min={min}
                max={max}
                step={step}
                value={val}
                def={def}
                fk={`axis-${field}-${tag}`}
                onInput={(v) =>
                  L.change(
                    (_s, l) => {
                      l.axes = { ...(l.axes || {}), [field]: { ...(l.axes?.[field] || {}), [tag]: v } };
                    },
                    { quiet: true, sameStep: true },
                  )
                }
                onChange={(v) =>
                  L.change(
                    (_s, l) => {
                      l.axes = { ...(l.axes || {}), [field]: { ...(l.axes?.[field] || {}), [tag]: v } };
                    },
                    { quiet: true, sameStep: false },
                  )
                }
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
