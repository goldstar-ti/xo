import { Fragment, type ReactNode } from 'react';
import { Callout } from '../ui';
import { Icon } from '../ui/Icon';
import { t } from '../xo/text';
import type { Block } from './model';

const CALL_ICONS: Record<string, string> = {
  do: 'tabler/bulb',
  trap: 'tabler/alert-circle',
  warn: 'tabler/alert-triangle',
  note: 'tabler/info-circle',
};

/** A chapter's blocks in order. Text is shown as written (plain text). */
export function BlockList({ blocks, renderPrompt }: { blocks: Block[]; renderPrompt?: (b: Block) => ReactNode }) {
  const out: ReactNode[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.t === 'li' || b.t === 'check') {
      const run: Block[] = [];
      while (i < blocks.length && blocks[i].t === b.t) run.push(blocks[i++]);
      i--;
      out.push(
        b.t === 'li' ? (
          <ul key={i} className="wb-list">
            {run.map((r, j) => (
              <li key={j}>{r.x}</li>
            ))}
          </ul>
        ) : (
          <ul key={i} className="wb-checklist">
            {run.map((r, j) => (
              <li key={j}>
                <Icon value="tabler/check" />
                <span>{r.x}</span>
              </li>
            ))}
          </ul>
        ),
      );
      continue;
    }
    out.push(<Fragment key={i}>{one(b, renderPrompt)}</Fragment>);
  }
  return <>{out}</>;
}

function one(b: Block, renderPrompt?: (b: Block) => ReactNode): ReactNode {
  switch (b.t) {
    case 'lead':
      return <p className="wb-lead">{b.x}</p>;
    case 'h':
      return <h2>{b.x}</h2>;
    case 'sub':
      return <h3>{b.x}</h3>;
    case 'p':
      return <p>{b.x}</p>;
    case 'cap':
      return <p className="hint">{b.x}</p>;
    case 'stem':
      return <p className="wb-stem">{b.x}</p>;
    case 'warn':
      return (
        <Callout kind="warning" icon="tabler/alert-triangle">
          <p>{b.x}</p>
        </Callout>
      );
    case 'call':
      return (
        <Callout kind={b.tone === 'warn' ? 'warning' : 'neutral'} icon={CALL_ICONS[b.tone || 'note'] || CALL_ICONS.note}>
          {b.head ? <strong>{b.head}</strong> : null}
          <p>{b.x}</p>
        </Callout>
      );
    case 'eg':
      return (
        <div className="wb-eg">
          <p className="wb-eg-label">{b.label || t(b.good ? 'workbook.eg_good' : 'workbook.eg_other')}</p>
          <p>{b.x}</p>
          {b.why ? <p className="hint">{b.why}</p> : null}
        </div>
      );
    case 'prompt':
      return renderPrompt ? renderPrompt(b) : null;
    default:
      return null;
  }
}
