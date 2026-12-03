import { screenIcon } from '/js/icons.js';
import { isOn } from '/js/modules.js';
import { screenName } from '/js/names.js';
import { t, text } from '../xo/text';
import { useLook } from '../xo/look';
import { Icon } from '../ui/Icon';

/** List of all enabled sections for phone navigation. */
export default function More() {
  const { prefs } = useLook();
  const navKeys = Object.keys(text('app.nav') || {}).filter(isOn);
  const order = prefs.nav?.order || [];
  const hidden = new Set(prefs.nav?.hidden || []);
  const ordered = [
    ...order.filter((k) => navKeys.includes(k) && !hidden.has(k)),
    ...navKeys.filter((k) => !order.includes(k) && !hidden.has(k)),
  ];
  const subs: Record<string, string> = text('app.more_sub') || {};

  return (
    <>
      <header className="page-head">
        <h1>{t('app.more')}</h1>
      </header>
      <ul className="list">
        {ordered.map((k) => (
          <li key={k}>
            <a className="link-row" href={`#/${k}`}>
              <Icon value={screenIcon(k)} cls="link-row-ico" />
              <span className="link-row-text">
                <span className="link-row-title">{screenName(k)}</span>
                {subs[k] && <span className="link-row-sub">{subs[k]}</span>}
              </span>
              <Icon value="tabler/chevron-right" cls="link-row-go" />
            </a>
          </li>
        ))}
        <li data-more="workbook">
          <a className="link-row" href="#/workbook">
            <Icon value="tabler/book" cls="link-row-ico" />
            <span className="link-row-text">
              <span className="link-row-title">{t('workbook.title')}</span>
              <span className="link-row-sub">{t('workbook.more_sub')}</span>
            </span>
            <Icon value="tabler/chevron-right" cls="link-row-go" />
          </a>
        </li>
      </ul>
    </>
  );
}
