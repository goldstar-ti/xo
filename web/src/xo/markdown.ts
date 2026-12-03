import { Marked, Renderer } from '/vendor/marked/marked.esm.js';

const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SAFE = /^(https?:|mailto:|tel:|\/|#)/i;

const marked = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html: ({ text }: { text: string }) => esc(text),
    image({ href, title, text }: { href: string; title?: string | null; text: string }) {
      const label = esc(text || href);
      if (!SAFE.test(href || '')) return label;
      return `<a href="${esc(href)}"${title ? ` title="${esc(title)}"` : ''} target="_blank" rel="noopener">${label}</a>`;
    },
    link(this: unknown, token: { href: string }) {
      const html = Renderer.prototype.link.call(this, token);
      // Links inside XO (#/notes/...) open in place; any other link opens a new tab.
      return token.href.startsWith('#/') ? html : html.replace(/^<a /, '<a target="_blank" rel="noopener" ');
    },
  },
});

/** The Markdown text as HTML, with raw HTML shown as text. */
export const renderMarkdown = (text: unknown): string => marked.parse(String(text ?? ''), { async: false });

/** The text without Markdown marks, for a one-line display or a search: headings, emphasis, quotes, list marks, code ticks and link addresses go. */
export function plainText(text: unknown): string {
  return String(text ?? '').split('\n').map((line) => line
    .replace(/^\s*#{1,6}\s+/, '')
    .replace(/^\s*>+\s?/, '')
    .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|\*|_|`)/g, '')
    .replace(/\s+/g, ' ').trim()).join('\n');
}

const MARKER_RE = /^\s*(?:[-*+]|\d+[.)])\s+/;

/** One line per row: blank lines go, a list marker at the start goes; the words stay as written. */
export function answerLines(text: unknown): string[] {
  return String(text || '').split(/\r?\n/).map((l) => plainText(l.replace(MARKER_RE, '')).trim()).filter(Boolean);
}

/** A phone number inside a line of text. */
export const PHONE_RE = /\+?\d[\d \-]{6,}\d/;

/** Text cut into plain parts and phone numbers, for tel: links. */
export function phoneSplit(text: string): { text: string; tel?: string }[] {
  const out: { text: string; tel?: string }[] = [];
  const re = /(\+?\d[\d ]{6,}\d)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[1], tel: m[1].replace(/\s+/g, '') });
    last = m.index + m[1].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
