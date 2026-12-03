import { FAMILIES } from '/js/family-themes.js';
import { t, text } from '../xo/text';
import { useLook } from '../xo/look';
import { Button, Segmented } from '../ui';

const HUES = [25, 50, 80, 110, 140, 165, 195, 225, 255, 285, 315, 345];

/** The quick look panel: mode, theme, accent, size, Surprise and Undo, with a link to every option. */
export function LookPanel({ onClose }: { onClose: () => void }) {
  const { L, look, prefs, canUndo } = useLook();
  void prefs;
  const modeNames: Record<string, string> = text('appearance.choices.mode') || {};
  const display: Record<string, string> = text('appearance.display') || {};
  const cur = L.presetOf(look);
  const sizeOpts: [string, string][] = Object.keys(L.SIZE_PRESETS).map((k) => [k, display[k] || k]);
  if (cur === 'custom') sizeOpts.push(['custom', display.custom || 'Custom']);

  const themes = L.THEMES as Record<string, any>;
  const themeHue: number | undefined = themes[look.theme]?.ah;
  const usingTheme = themeHue !== undefined && look.c.ah === themeHue;
  const named = Object.entries(L.THEMES);
  const mine: any[] = (L.state as any).myThemes || [];

  return (
    <div className="panel">
      <Segmented
        label={t('appearance.mode')}
        options={(L.CHOICES.mode || []).map((o) => [o, modeNames[o] || o])}
        value={String(look.mode)}
        fk="mode"
        onChange={(v) => L.change((_s, l) => { l.mode = v; })}
      />
      <div className="opt">
        <span>{t('appearance.colour.theme')}</span>
        <div className="swatches">
          {named.map(([id, theme]) => {
            const c = L.colourOf(id as any) as Record<string, any>;
            const style: Record<string, string> = {};
            for (const [k, v] of Object.entries(c || {})) style[`--${k}`] = String(v);
            const on = look.theme === id;
            return (
              <button
                key={id}
                type="button"
                className={`swatch themed${on ? ' on' : ''}`}
                aria-pressed={on}
                data-fk={`theme:${id}`}
                style={style as any}
                onClick={() => L.change((_s, l) => { l.theme = id; l.c = { ...c } as any; })}
              >
                <span className="swatch-dot" aria-hidden="true" />
                {theme.name || id}
              </button>
            );
          })}
          {mine.map((m) => {
            const id = `my:${m.id}`;
            const on = look.theme === id;
            return (
              <button
                key={id}
                type="button"
                className={`swatch themed${on ? ' on' : ''}`}
                aria-pressed={on}
                data-fk={`theme:${id}`}
                onClick={() =>
                  L.change((_s, l) => {
                    l.theme = id;
                    l.c = { ...m.c };
                    l.strength = m.strength;
                    l.colours = JSON.parse(JSON.stringify(m.colours || { light: {}, dark: {} }));
                  })
                }
              >
                <span className="swatch-dot" aria-hidden="true" />
                {m.name}
              </button>
            );
          })}
        </div>
      </div>
      <div className="opt">
        <span>{t('appearance.colour.accent')}</span>
        <div className="hues" role="group" aria-label={t('appearance.accent.group')}>
          {themeHue !== undefined ? (
            <button
              type="button"
              className={`hue auto${usingTheme ? ' on' : ''}`}
              data-fk="hue:theme"
              onClick={() => L.change((_s, l) => { l.c.ah = themeHue; l.c.ac = themes[l.theme].ac; })}
            >
              {t('appearance.accent.theme')}
            </button>
          ) : null}
          {HUES.map((hue) => (
            <button
              key={hue}
              type="button"
              className={`hue${!usingTheme && Math.abs(look.c.ah - hue) < 8 ? ' on' : ''}`}
              aria-label={t('appearance.accent.hue', { hue })}
              data-fk={`hue:${hue}`}
              style={{ background: `oklch(0.56 0.15 ${hue})` }}
              onClick={() => L.change((_s, l) => { l.c.ah = hue; l.c.ac = Math.max(l.c.ac, 0.12); })}
            />
          ))}
        </div>
      </div>
      <div className="opt">
        <Segmented
          label={t('appearance.display.size')}
          options={sizeOpts}
          value={cur}
          fk="size"
          onChange={(v) => {
            if (v !== 'custom' && L.SIZE_PRESETS[v]) L.change((_s, l) => { Object.assign(l, L.SIZE_PRESETS[v]); });
          }}
        />
        <p className="hint">{t('appearance.display.size_hint')}</p>
      </div>
      <div className="row">
        <Button onClick={() => (L.surprise as any)(FAMILIES.flatMap((f: any) => f.themes.map(({ id, c }: any) => ({ id, c }))))}>
          {t('appearance.quick.surprise')}
        </Button>
        <Button disabled={!canUndo} onClick={() => L.undo()}>
          {t('appearance.quick.undo')}
        </Button>
        <a className="primary" href="#/appearance" onClick={onClose}>
          {t('appearance.quick.all_options')}
        </a>
      </div>
    </div>
  );
}
