// The filters above the task views, ported from filterBar() in static/js/views/tasks.js.
import { isOn } from '/js/modules.js';
import { ALL_ICON, focusIcon, placeIcon, tagIcon } from '/js/taskicons.js';
import { Chip, IconButton, StackGroup, Toggle } from '../ui';
import { t } from '../xo/text';
import { categoryCounts, anyFilter, EMPTY_FILTERS, type Ctx, type Filters } from './model';
import { taskDefs } from './custom';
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

/** The desktop filter bar: categories, focus, where, deferred, ready only and custom fields. */
export function FilterBar({ p, ctx, set }: FilterBarProps) {
  const { all, counts } = categoryCounts(ctx, p);
  const tags = ctx.meta.tags;
  const places = ctx.meta.places;
  return (
    <div className="tasks-filters">
      <div className="task-filters">
        {tags.length > 0 ? (
          <div className="tf-group tf-cats" role="group" aria-label={t('lists.tasks.filter.tags')}>
            <small className="tf-label">{t('lists.tasks.filter.tags')}</small>
            <div className="chips">
              <Chip
                kind="tag"
                icon={ALL_ICON}
                count={all}
                pressed={p.tags.length === 0}
                data-fk="tf-tag:all"
                onClick={() => set({ tags: [] })}
              >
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
          </div>
        ) : null}
        <div className="tf-group" role="group" aria-label={t('lists.tasks.filter.focus')}>
          <small className="tf-label">{t('lists.tasks.filter.focus')}</small>
          <StackGroup
            size="sm"
            fk="tf-focus"
            label={t('lists.tasks.filter.focus')}
            options={FOCUS.map(([v, k]) => ({
              value: v,
              label: t(`lists.tasks.filter.focus_${k}`),
              icon: focusIcon(v),
            }))}
            value={p.focus}
            onChange={(v) => set({ focus: v as Filters['focus'] })}
          />
        </div>
        {places.length > 0 ? (
          <div className="tf-group" role="group" aria-label={t('lists.tasks.filter.places')}>
            <small className="tf-label">{t('lists.tasks.filter.places')}</small>
            {places.length > WHERE_MAX ? (
              <StackGroup
                multi
                size="sm"
                fk="tf-where"
                label={t('lists.tasks.filter.places')}
                options={places.map((x) => ({ value: x.id, label: x.name, icon: placeIcon(x.id, places) }))}
                value={p.places}
                onChange={(v) => set({ places: v })}
              />
            ) : (
              <StackGroup
                size="sm"
                fk="tf-where"
                label={t('lists.tasks.filter.places')}
                options={[
                  { value: '', label: t('lists.tasks.filter.anywhere'), icon: 'tabler/map-pin' },
                  ...places.map((x) => ({ value: x.id, label: x.name, icon: placeIcon(x.id, places) })),
                ]}
                value={p.places[0] || ''}
                onChange={(v) => set({ places: v ? [v] : [] })}
              />
            )}
          </div>
        ) : null}
        <div className="tf-end">
          <Chip
            kind="other"
            pressed={p.deferred}
            data-filter="deferred"
            data-fk="tf-deferred"
            onClick={() => set({ deferred: !p.deferred })}
          >
            {t('lists.tasks.filter.deferred')}
          </Chip>
          {isOn('tasks.dependencies') ? (
            <Toggle
              id="tf-ready"
              label={t('lists.tasks.filter.ready_only')}
              checked={p.readyOnly}
              onChange={(on) => set({ readyOnly: on })}
            />
          ) : null}
          {anyFilter(p) ? (
            <IconButton
              icon="tabler/filter-off"
              label={t('lists.tasks.filter.clear')}
              data-fk="tf-clear"
              onClick={() => set({ ...EMPTY_FILTERS })}
            />
          ) : null}
        </div>
      </div>
      <CustomRows p={p} set={set} />
      <RuleFilter p={p} ctx={ctx} set={set} />
    </div>
  );
}
