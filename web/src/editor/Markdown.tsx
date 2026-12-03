import { Fragment } from 'react';
import { phoneSplit, renderMarkdown } from '../xo/markdown';

/** Markdown shown as formatted text: div.md, or div.md.compact. */
export function Markdown({ text, compact = false }: { text: string; compact?: boolean }) {
  return <div className={compact ? 'md compact' : 'md'} dangerouslySetInnerHTML={{ __html: renderMarkdown(text) }} />;
}

/** Plain text with each phone number as a tel: link. */
export function PhoneText({ text }: { text: string }) {
  return (
    <>
      {phoneSplit(text).map((p, i) =>
        p.tel ? (
          <a key={i} href={`tel:${p.tel}`}>
            {p.text}
          </a>
        ) : (
          <Fragment key={i}>{p.text}</Fragment>
        ),
      )}
    </>
  );
}
