// The quick add box, ported from quickAdd() in static/js/views/tasks.js.
import { useState } from 'react';
import { fmtDuration, relDay, today } from '/js/core.js';
import { parseQuick } from '/js/tasks.js';
import { Button, Input, notify } from '../ui';
import { t, text } from '../xo/text';
import { quickTask, taskMeta } from './actions';
import { names } from './model';

/** What the typed line reads as, for the hint under the box. */
function previewText(raw: string): string {
  const meta = taskMeta();
  const r = parseQuick(raw, { today: today(), tags: meta.tags, places: meta.places });
  const parts: string[] = [];
  if (r.due) parts.push(relDay(r.due));
  if (r.priority) parts.push((text('forms.task.priorities') as Record<string, string>)[r.priority]);
  parts.push(...names(meta.tags, r.tags), ...r.newTags, ...names(meta.places, r.places), ...r.newPlaces);
  if (r.est > 0) parts.push(fmtDuration(r.est));
  return parts.filter(Boolean).length ? t('lists.tasks.preview', { parts: parts.filter(Boolean).join(', ') }) : '';
}

/** One line of text read by parseQuick, with a hint of what it reads as. */
export function QuickAdd({
  preview = true,
  placeholder,
  extra,
}: {
  preview?: boolean;
  placeholder?: string;
  extra?: Record<string, unknown>;
}) {
  const hold = placeholder ?? t('lists.tasks.add_placeholder');
  const [value, setValue] = useState('');
  const hint = preview && value ? previewText(value) : '';
  return (
    <div>
      <form
        className="quick"
        onSubmit={(e) => {
          e.preventDefault();
          const raw = value;
          setValue('');
          quickTask(raw, extra).catch((err) => notify(err instanceof Error ? err.message : String(err), { kind: 'bad' }));
        }}
      >
        <Input
          type="text"
          placeholder={hold}
          aria-label={hold}
          autoComplete="off"
          data-focus="task"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button variant="primary" type="submit">
          {t('lists.shared.add')}
        </Button>
      </form>
      {preview ? (
        <p className="hint" hidden={!hint}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
