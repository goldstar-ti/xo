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

/** One row of static/vendor/fonts/catalogue.json, as scripts write it. */
interface RawFont {
  family?: unknown;
  slug?: unknown;
  group?: unknown;
  mono?: unknown;
  variable?: unknown;
}

// The same id rule as CATALOGUE_FONT in static/js/boot.js: cleanLook() drops any other value.
const FONT_ID = /^g:[a-z0-9-]{1,60}\|[A-Za-z0-9 ]{1,60}$/;
const BUILT_IN_CATS: Record<string, string> = { fraunces: 'serif', serif: 'serif', mono: 'mono' };

/** Turns a catalogue row into a picker entry with the g:<slug>|<Family> id the look stores, or null if it is not valid. */
function toEntry(raw: RawFont): FontEntry | null {
  const slug = String(raw.slug ?? '');
  const family = String(raw.family ?? '');
  const id = `g:${slug}|${family}`;
  if (!FONT_ID.test(id)) return null;
  const group = String(raw.group ?? '');
  const cat = raw.mono === true ? 'mono'
    : /(^|: )Serif$/.test(group) ? 'serif'
      : /Sans Serif$/.test(group) ? 'sans'
        : 'display';
  return { id, name: family, cat, var: raw.variable === true };
}

/** The catalogue slug of a font id (g:<slug>|<Family>), or '' for a built-in font. */
export function fontSlug(id: string): string {
  return FONT_ID.test(id) ? id.slice(2).split('|')[0] : '';
}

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
        .then((list) => {
          cachedCatalogue = Array.isArray(list)
            ? list.map((raw: RawFont) => toEntry(raw)).filter((e): e is FontEntry => e !== null)
            : [];
        })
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
      cat: String(def?.cat || BUILT_IN_CATS[id] || 'sans'),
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

  // Axes are kept per font, not per role, as in XO: look.axes[<slug>][<tag>]. boot.js reads them there for --fvs-*.
  const slug = fontSlug(current);
  const fontAxes = (slug && axes[slug]) || {};
  const axisNames: Record<string, string> = text('appearance.type.axes') || {};
  const savedAxes: Record<string, number> = (slug && look.axes && look.axes[slug]) || {};
  // A value at the font's default is dropped, so the look keeps only what the owner changed.
  const setAxis = (tag: string, v: number, def: number, sameStep: boolean) =>
    L.change(
      (_s, l) => {
        const cur = { ...((l.axes || {})[slug] || {}) };
        if (Math.abs(v - def) < 1e-9) delete cur[tag]; else cur[tag] = v;
        l.axes = { ...(l.axes || {}) };
        if (Object.keys(cur).length) l.axes[slug] = cur; else delete l.axes[slug];
      },
      { quiet: true, sameStep },
    );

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
                onInput={(v) => setAxis(tag, v, def, true)}
                onChange={(v) => setAxis(tag, v, def, false)}
              />
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
