// A readable, printable page built from an /api/export result. Self-contained: styles inline, no outside links.
// Port of static/js/exporthtml.js.
import { t } from '../xo/text';
import { renderMarkdown } from '../xo/markdown';

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TITLE_KEYS = ['title', 'label', 'name', 'what'];
const KIND_ORDER = ['appointment', 'task', 'routine', 'bill', 'obligation', 'note', 'report', 'checkin', 'plan', 'project', 'pm_item', 'tracker', 'taskmeta', 'fields', 'lkp', 'canvas', 'dock', 'settings', 'tick'];

const STYLE = `
body{font:15px/1.5 system-ui,sans-serif;max-width:52rem;margin:2rem auto;padding:0 1rem;color:#222;background:#fff}
h1{font-size:1.6rem}h2{font-size:1.2rem;margin-top:2rem;border-bottom:1px solid #ccc;padding-bottom:.2rem}
article{margin:1rem 0;padding:.6rem .8rem;border:1px solid #ddd;border-radius:6px;break-inside:avoid}
article h3{margin:0 0 .3rem;font-size:1rem}.day{color:#666;font-size:.85rem}
dl{margin:.3rem 0;display:grid;grid-template-columns:max-content 1fr;gap:.15rem .8rem}dt{color:#555}dd{margin:0}
ul{margin:0;padding-left:1.2rem}.md{margin:.3rem 0}nav ul{columns:2}
@media print{body{margin:0}}`;

interface ExportItem { id: string; kind: string; day?: string | null; payload: unknown; deleted?: boolean }

/** The readable name of a kind of entry. */
export const kindName = (kind: string): string => {
  const key = `settings.data.kinds.${kind}`;
  const v = t(key);
  return v === key ? kind : v;
};

function value(v: unknown): string {
  if (v === null || v === undefined || v === '') return '';
  if (Array.isArray(v)) {
    if (v.every((x) => x === null || typeof x !== 'object')) return esc(v.join(', '));
    return `<ul>${v.map((x) => `<li>${value(x)}</li>`).join('')}</ul>`;
  }
  if (typeof v === 'object') {
    return `<ul>${Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== null && x !== '').map(([k, x]) => `<li><strong>${esc(k)}</strong>: ${value(x)}</li>`).join('')}</ul>`;
  }
  return esc(v);
}

function itemHtml(it: ExportItem): string {
  const p = it.payload;
  const obj = p && typeof p === 'object' && !Array.isArray(p) ? (p as Record<string, unknown>) : null;
  const titleKey = obj ? TITLE_KEYS.find((k) => typeof obj[k] === 'string' && obj[k]) : undefined;
  const title = titleKey && obj ? obj[titleKey] : it.id;
  const rows: string[] = [];
  let body = '';
  if (obj) {
    for (const [k, v] of Object.entries(obj)) {
      if (k === titleKey || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
      if (it.kind === 'note' && k === 'body' && typeof v === 'string') { body = `<div class="md">${renderMarkdown(v)}</div>`; continue; }
      rows.push(`<dt>${esc(k)}</dt><dd>${value(v)}</dd>`);
    }
  } else if (p !== null && p !== undefined) {
    rows.push(`<dt></dt><dd>${value(p)}</dd>`);
  }
  return `<article><h3>${esc(title)}</h3>${it.day ? `<div class="day">${esc(it.day)}</div>` : ''}${body}${rows.length ? `<dl>${rows.join('')}</dl>` : ''}</article>`;
}

/** The whole export as one HTML document string. */
export function buildExportHtml(data: { items?: ExportItem[]; exported?: string }): string {
  const items = data.items || [];
  const live = items.filter((i) => !i.deleted);
  const gone = items.filter((i) => i.deleted);
  const kinds = [...new Set(live.map((i) => i.kind))].sort((a, b) => {
    const ia = KIND_ORDER.indexOf(a);
    const ib = KIND_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });
  const date = String(data.exported || '').slice(0, 10);
  const contents = kinds.map((k) => `<li><a href="#k-${esc(k)}">${esc(kindName(k))}</a> (${live.filter((i) => i.kind === k).length})</li>`).join('');
  const sections = kinds.map((k) => `<section id="k-${esc(k)}"><h2>${esc(kindName(k))}</h2>${live.filter((i) => i.kind === k).map(itemHtml).join('')}</section>`).join('');
  const deleted = gone.length ? `<section id="k-deleted"><h2>${esc(t('settings.data.html_deleted'))} (${gone.length})</h2>${gone.map(itemHtml).join('')}</section>` : '';
  const heading = 'XO';
  return `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${heading} ${esc(date)}</title><style>${STYLE}</style></head><body><h1>${heading}</h1><p>${esc(t('settings.data.html_built', { date }))}</p><nav><h2>${esc(t('settings.data.html_contents'))}</h2><ul>${contents}${gone.length ? `<li><a href="#k-deleted">${esc(t('settings.data.html_deleted'))}</a> (${gone.length})</li>` : ''}</ul></nav>${sections}${deleted}</body></html>`;
}
