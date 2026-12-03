import { screenName } from '/js/names.js';
import { t } from '../xo/text';
import { useStore } from '../xo/store';
import { BUILT } from '../App';

/** Landing screen for XOR: links to rebuilt screens and shows the loaded entry count. */
export default function Home() {
  const n = useStore((s) => s.all().length);
  const built = Object.keys(BUILT);

  return (
    <>
      <header className="page-head">
        <h1>{t('app.r.home_title')}</h1>
      </header>
      <p className="note">{t('app.r.home')}</p>
      {built.length > 0 && (
        <ul className="list">
          {built.map((k) => (
            <li key={k}>
              <a className="link-row" href={`#/${k}`}>
                <span className="link-row-text">
                  <span className="link-row-title">{k === 'gallery' ? t('gallery.title') : screenName(k)}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className="meta" data-r-items="">
        {t('app.r.items', { n })}
      </p>
    </>
  );
}
