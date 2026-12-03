import { t } from '../xo/text';
import { Icon } from '../ui';
import type { SuggestState } from './suggest';

/** The slash and note-link menu, placed under the caret. */
export function SuggestMenu({ state, id }: { state: SuggestState | null; id: string }) {
  if (!state || !state.rect) return null;
  const label = t(state.kind === 'slash' ? 'notes.editor.r.slash_aria' : 'notes.editor.r.note_aria');
  return (
    <div className="md-suggest" style={{ left: state.rect.left, top: state.rect.bottom + 4 }}>
      <ul className="xo-menu" role="listbox" id={id} aria-label={label}>
        {state.items.map((it, i) => (
          <li
            key={it.key}
            role="option"
            id={`${id}-opt-${i}`}
            aria-selected={i === state.index}
            onMouseDown={(e) => {
              e.preventDefault();
              state.pick(i);
            }}
          >
            <Icon value={it.icon} />
            <span>{it.label}</span>
          </li>
        ))}
        {!state.items.length && state.kind === 'note' ? (
          <li className="md-suggest-empty" role="option" aria-disabled="true" aria-selected="false">
            {t('notes.editor.r.no_notes')}
          </li>
        ) : null}
      </ul>
    </div>
  );
}
