// The filters above the task views, ported from filterBar() in static/js/views/tasks.js.
import { isOn } from '/js/modules.js';
import { ALL_ICON, focusIcon, placeIcon, tagIcon } from '/js/taskicons.js';
import { Button, Chip, Icon, IconButton, StackGroup, Toggle } from '../ui';
import { t } from '../xo/text';
import { categoryCounts, anyFilter, summaryText, EMPTY_FILTERS, type Ctx, type Filters } from './model';
import { taskDefs } from './custom';
import type { MetaRow } from './actions';
import { RuleFilter } from './RuleFilter';

const WHERE_MAX = 5;
const FOCUS: ['' | 'low' | 'medium' | 'high', string][] = [
  ['', 'any'],
  ['low', 'low'],
  ['medium', 'medium'],
  ['high', 'high'],
];
const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export interface FilterBarProps {
  p: Filters;
  ctx: Ctx;
  set: (patch: Partial<Filters>) => void;
  variant?: 'desktop' | 'phone' | 'c3';
  onSummary?: () => void;
}

/** Chips for the custom choice and yes/no fields, one row per field. */
function CustomRows({ p, set }: Pick<FilterBarProps, 'p' | 'set'>) {
  const defs = taskDefs().filter((d) => d.show !== false && (d.type === 'choice' || d.type === 'yesno'));
  if (!defs.length) return null;
  return (
    <div className="tw:grid tw:gap-2 tw:mt-2">
      {defs.map((def) => {
        const options: [string, string][] =
          def.type === 'yesno'
            ? [
                ['yes', t('fields.yes')],
                ['no', t('fields.no')],
              ]
            : (def.options || []).map((o: string) => [o, o]);
        const chosen = p.custom[def.id] || [];
        return (
          <div key={def.id} role="group" aria-label={def.name} className="tw:flex tw:flex-wrap tw:items-center tw:gap-2">
            <small className="tw:text-muted">{def.name}</small>
            <div className="chips">
              {options.map(([value, label]) => (
                <Chip
                  key={value}
                  kind="filter"
                  pressed={chosen.includes(value)}
                  onClick={() => {
                    const next = flip(chosen, value);
                    const custom = { ...p.custom, [def.id]: next };
                    if (!next.length) delete custom[def.id];
                    set({ custom });
                  }}
                >
                  {label}
                </Chip>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** The Focus choice (any, low, medium, high) as a stack group. */
export function FocusStack({ value, onChange, fk }: { value: Filters['focus']; onChange: (v: Filters['focus']) => void; fk: string }) {
  return (
    <StackGroup
      size="sm"
      fk={fk}
      label={t('lists.tasks.filter.focus')}
      options={FOCUS.map(([v, k]) => ({
        value: v,
        label: t(`lists.tasks.filter.focus_${k}`),
        icon: focusIcon(v),
      }))}
      value={value}
      onChange={(v) => onChange(v as Filters['focus'])}
    />
  );
}

/** The Where choice: one place or anywhere, or several at once when there are many places. */
export function WhereStack({
  value,
  places,
  onChange,
  fk,
}: {
  value: string[];
  places: MetaRow[];
  onChange: (v: string[]) => void;
  fk: string;
}) {
  if (places.length > WHERE_MAX) {
    return (
      <StackGroup
        multi
        size="sm"
        fk={fk}
        label={t('lists.tasks.filter.places')}
        options={places.map((x) => ({ value: x.id, label: x.name, icon: placeIcon(x.id, places) }))}
        value={value}
        onChange={onChange}
      />
    );
  }
  return (
    <StackGroup
      size="sm"
      fk={fk}
      label={t('lists.tasks.filter.places')}
      options={[
        { value: '', label: t('lists.tasks.filter.anywhere'), icon: 'tabler/map-pin' },
        ...places.map((x) => ({ value: x.id, label: x.name, icon: placeIcon(x.id, places) })),
      ]}
      value={value[0] || ''}
      onChange={(v) => onChange(v ? [v] : [])}
    />
  );
}

/** The category chips (All and one per tag). */
function CategoryChips({ p, ctx, set }: FilterBarProps) {
  const { all, counts } = categoryCounts(ctx, p);
  const tags = ctx.meta.tags;
  return (
    <div className="chips">
      <Chip kind="tag" icon={ALL_ICON} count={all} pressed={p.tags.length === 0} data-fk="tf-tag:all" onClick={() => set({ tags: [] })}>
        {t('lists.tasks.filter.all')}
      </Chip>
      {tags.map((x) => (
        <Chip
          key={x.id}
          kind="tag"
          icon={tagIcon(x.id, tags)}
          count={counts[x.id] || 0}
          pressed={p.tags.includes(x.id)}
          data-fk={`tf-tag:${x.id}`}
          onClick={() => set({ tags: flip(p.tags, x.id) })}
        >
          {x.name}
        </Chip>
      ))}
    </div>
  );
}

/** The Deferred chip, the Ready toggle and the clear button. */
function EndControls({ p, set }: Pick<FilterBarProps, 'p' | 'set'>) {
  return (
    <>
      <Chip kind="other" pressed={p.deferred} data-filter="deferred" data-fk="tf-deferred" onClick={() => set({ deferred: !p.deferred })}>
        {t('lists.tasks.filter.deferred')}
      </Chip>
      {isOn('tasks.dependencies') ? (
        <Toggle id="tf-ready" label={t('lists.tasks.filter.ready_only')} checked={p.readyOnly} onChange={(on) => set({ readyOnly: on })} />
      ) : null}
      {anyFilter(p) ? (
        <IconButton icon="tabler/filter-off" label={t('lists.tasks.filter.clear')} data-fk="tf-clear" onClick={() => set({ ...EMPTY_FILTERS })} />
      ) : null}
    </>
  );
}

/** The filter bar: desktop, the phone in the xo kit (design B) or the phone in Ribbon (design C3). */
export function FilterBar({ p, ctx, set, variant = 'desktop', onSummary }: FilterBarProps) {
  const tags = ctx.meta.tags;
  const places = ctx.meta.places;
  if (variant === 'phone') {
    return (
      <div className="tasks-filters tf-phone">
        {tags.length > 0 ? (
          <div className="tf-scroll" role="group" aria-label={t('lists.tasks.filter.tags')}>
            <CategoryChips p={p} ctx={ctx} set={set} />
          </div>
        ) : null}
        <div className="tf-phone-row" role="group" aria-label={t('lists.tasks.filter.focus')}>
          <small className="tf-label">{t('lists.tasks.filter.focus')}</small>
          <FocusStack fk="tf-focus" value={p.focus} onChange={(v) => set({ focus: v })} />
        </div>
        {places.length > 0 ? (
          <div className="tf-phone-row" role="group" aria-label={t('lists.tasks.filter.places')}>
            <small className="tf-label">{t('lists.tasks.filter.places')}</small>
            <WhereStack fk="tf-where" value={p.places} places={places} onChange={(v) => set({ places: v })} />
          </div>
        ) : null}
        <div className="tf-phone-ready">
          <EndControls p={p} set={set} />
        </div>
        <CustomRows p={p} set={set} />
        <RuleFilter p={p} ctx={ctx} set={set} />
      </div>
    );
  }
  if (variant === 'c3') {
    return (
      <div className="tasks-filters tf-c3">
        {tags.length > 0 ? (
          <div className="tf-scroll" role="group" aria-label={t('lists.tasks.filter.tags')}>
            <CategoryChips p={p} ctx={ctx} set={set} />
          </div>
        ) : null}
        <Button
          className="tf-summary"
          aria-label={t('lists.tasks.phone.summary_aria')}
          aria-haspopup="dialog"
          data-fk="tf-summary"
          onClick={onSummary}
        >
          <Icon value="tabler/adjustments-horizontal" />
          <span className="tf-summary-text">{summaryText(p, ctx)}</span>
          <Icon value="tabler/chevron-down" />
        </Button>
        <CustomRows p={p} set={set} />
        <RuleFilter p={p} ctx={ctx} set={set} />
      </div>
    );
  }
  return (
    <div className="tasks-filters">
      <div className="task-filters">
        {tags.length > 0 ? (
          <div className="tf-group tf-cats" role="group" aria-label={t('lists.tasks.filter.tags')}>
            <small className="tf-label">{t('lists.tasks.filter.tags')}</small>
            <CategoryChips p={p} ctx={ctx} set={set} />
          </div>
        ) : null}
        <div className="tf-group" role="group" aria-label={t('lists.tasks.filter.focus')}>
          <small className="tf-label">{t('lists.tasks.filter.focus')}</small>
          <FocusStack fk="tf-focus" value={p.focus} onChange={(v) => set({ focus: v })} />
        </div>
        {places.length > 0 ? (
          <div className="tf-group" role="group" aria-label={t('lists.tasks.filter.places')}>
            <small className="tf-label">{t('lists.tasks.filter.places')}</small>
            <WhereStack fk="tf-where" value={p.places} places={places} onChange={(v) => set({ places: v })} />
          </div>
        ) : null}
        <div className="tf-end">
          <EndControls p={p} set={set} />
        </div>
      </div>
      <CustomRows p={p} set={set} />
      <RuleFilter p={p} ctx={ctx} set={set} />
    </div>
  );
}
