// The "More filters" disclosure: an and/or rule builder over the task fields (react-querybuilder).
import { useState } from 'react';
import { QueryBuilder } from 'react-querybuilder';
import { Button, Disclosure } from '../ui';
import { t } from '../xo/text';
import type { Ctx, Filters } from './model';
import { hasRules, ruleFields } from './rules';

export interface RuleFilterProps {
  p: Filters;
  ctx: Ctx;
  set: (patch: Partial<Filters>) => void;
}

const EMPTY = { combinator: 'and', rules: [] };

/** The rule builder inside a disclosure; the rules are kept in the filters as `rule`. */
export function RuleFilter({ p, ctx, set }: RuleFilterProps) {
  const [open, setOpen] = useState(hasRules(p.rule));
  const w = (k: string) => t(`lists.tasks.r.rules.${k}`);
  return (
    <Disclosure
      id="tasks-rules"
      icon="tabler/filter"
      title={w('title')}
      count={p.rule?.rules.length || null}
      open={open}
      onToggle={setOpen}
    >
      <p className="note">{w('note')}</p>
      <QueryBuilder
        fields={ruleFields(ctx.meta)}
        query={p.rule ?? EMPTY}
        onQueryChange={(q) => set({ rule: q as Filters['rule'] })}
        combinators={[
          { name: 'and', label: w('all') },
          { name: 'or', label: w('any') },
        ]}
        translations={{
          fields: { title: w('field') },
          operators: { title: w('test') },
          value: { title: w('value') },
          combinators: { title: w('all') },
          addRule: { label: w('add_rule'), title: w('add_rule') },
          addGroup: { label: w('add_group'), title: w('add_group') },
          removeRule: { label: w('remove_rule'), title: w('remove_rule') },
          removeGroup: { label: w('remove_group'), title: w('remove_group') },
        }}
        controlClassnames={{
          addRule: 'ghost small',
          addGroup: 'ghost small',
          removeRule: 'ghost small',
          removeGroup: 'ghost small',
        }}
      />
      {hasRules(p.rule) ? (
        <Button variant="ghost" className="small" data-fk="rules-clear" onClick={() => set({ rule: null })}>
          {w('clear')}
        </Button>
      ) : null}
    </Disclosure>
  );
}
