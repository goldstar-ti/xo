// The Right now sheet on a phone in the Ribbon kit: Focus I have now, Where I am, Ready only.
// Ported from openRightNow() in static/js/views/tasks.js. It holds a draft until Show or Clear.
import { useState, type RefObject } from 'react';
import { isOn } from '/js/modules.js';
import { Button, Popover, Toggle } from '../ui';
import { t } from '../xo/text';
import type { Task } from './actions';
import { FocusStack, WhereStack } from './FilterBar';
import { matches, type Ctx, type Filters } from './model';

interface Draft {
  focus: Filters['focus'];
  places: string[];
  readyOnly: boolean;
}

interface Props {
  open: boolean;
  p: Filters;
  ctx: Ctx;
  base: Task[];
  anchorRef?: RefObject<HTMLElement | null>;
  set: (patch: Partial<Filters>) => void;
  onClose: () => void;
}

function Body({ p, ctx, base, set, onClose }: Omit<Props, 'open' | 'anchorRef'>) {
  const [draft, setDraft] = useState<Draft>({ focus: p.focus, places: p.places, readyOnly: p.readyOnly });
  const now = { ...p, ...draft };
  const n = base.filter((i) => matches(i.data, now, ctx)).length;
  return (
    <div className="rn-body">
      <div className="tf-phone-row" role="group" aria-label={t('lists.tasks.phone.focus_now')}>
        <small className="tf-label">{t('lists.tasks.phone.focus_now')}</small>
        <FocusStack fk="rn-focus" value={draft.focus} onChange={(focus) => setDraft({ ...draft, focus })} />
      </div>
      {ctx.meta.places.length > 0 ? (
        <div className="tf-phone-row" role="group" aria-label={t('lists.tasks.phone.where_now')}>
          <small className="tf-label">{t('lists.tasks.phone.where_now')}</small>
          <WhereStack
            fk="rn-where"
            value={draft.places}
            places={ctx.meta.places}
            onChange={(places) => setDraft({ ...draft, places })}
          />
        </div>
      ) : null}
      {isOn('tasks.dependencies') ? (
        <Toggle
          id="rn-ready"
          label={t('lists.tasks.filter.ready_only')}
          checked={draft.readyOnly}
          onChange={(readyOnly) => setDraft({ ...draft, readyOnly })}
        />
      ) : null}
      <div className="rn-actions">
        <Button
          data-fk="rn-clear"
          onClick={() => {
            set({ focus: '', places: [], readyOnly: false });
            onClose();
          }}
        >
          {t('lists.tasks.phone.clear')}
        </Button>
        <Button
          variant="primary"
          className="rn-show"
          data-fk="rn-show"
          onClick={() => {
            set(draft);
            onClose();
          }}
        >
          {t('lists.tasks.phone.show_n', { n })}
        </Button>
      </div>
    </div>
  );
}

/** The Right now sheet. Its draft starts from the current filters each time it opens. */
export function RightNow({ open, p, ctx, base, anchorRef, set, onClose }: Props) {
  return (
    <Popover open={open} form={false} title={t('lists.tasks.phone.right_now')} anchorRef={anchorRef} onClose={onClose}>
      <Body p={p} ctx={ctx} base={base} set={set} onClose={onClose} />
    </Popover>
  );
}
