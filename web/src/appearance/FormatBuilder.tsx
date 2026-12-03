import { useEffect, useRef, useState } from 'react';
import { strftime } from '/js/strftime.js';
import { t, text } from '../xo/text';
import { Button, IconButton, Popover } from '../ui';

const MAX_ROWS = 20;
const MAX_LENGTH = 120;

const GROUPS: [string, [string, string][]][] = [
  ['day', [['%A', 'weekday'], ['%a', 'short_weekday'], ['%-d', 'day'], ['%d', 'day2'], ['%e', 'day_space'], ['%j', 'day_of_year'], ['%u', 'wd_mon'], ['%w', 'wd_sun']]],
  ['month', [['%B', 'month'], ['%b', 'short_month'], ['%-m', 'month_num'], ['%m', 'month2']]],
  ['year', [['%Y', 'year'], ['%y', 'short_year'], ['%C', 'century'], ['%G', 'iso_year'], ['%Q', 'quarter']]],
  ['week', [['%V', 'iso_week'], ['%U', 'week_sun'], ['%W', 'week_mon'], ['%K', 'weeks_left'], ['%J', 'days_left']]],
  ['time', [['%-I', 'hour12'], ['%I', 'hour12_2'], ['%H', 'hour24'], ['%-H', 'hour24_nopad'], ['%M', 'minute'], ['%S', 'second'], ['%p', 'ampm_upper'], ['%P', 'ampm_lower'], ['%s', 'epoch']]],
  ['zone', [['%Z', 'zone_name'], ['%z', 'offset']]],
  ['ready', [['%F', 'iso_date'], ['%D', 'us_date'], ['%T', 'time24'], ['%R', 'hhmm'], ['%r', 'time12'], ['%c', 'date_time'], ['%x', 'date'], ['%X', 'time']]],
  ['text', [[' ', 'space'], [', ', 'comma'], [' : ', 'colon'], [' / ', 'slash'], [' - ', 'hyphen'], ['%%', 'percent'], ['%n', 'newline']]],
];

const fmt = (key: string, vars?: Record<string, string | number>) => t(`canvas.fmt.${key}`, vars);

export interface FormatBuilderProps {
  /** Current list of strftime format lines. */
  rows: string[];
  /** Maximum rows allowed. */
  max?: number;
  /** Called with the updated list after an edit. */
  onChange: (rows: string[]) => void;
}

/** Interactive strftime line builder with live 1-second preview, token chips, and help popover. */
export function FormatBuilder({ rows, max = MAX_ROWS, onChange }: FormatBuilderProps) {
  const [drafts, setDrafts] = useState<string[]>(rows);
  const [now, setNow] = useState(() => new Date());
  const [helpOpen, setHelpOpen] = useState(false);
  const helpAnchorRef = useRef<HTMLSpanElement>(null);
  const lastIdx = useRef<number>(0);
  const inputsRef = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    setDrafts(rows);
  }, [rows]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const commit = (next: string[]) => {
    setDrafts(next);
    onChange(next);
  };

  const insertToken = (token: string) => {
    const idx = Math.min(Math.max(0, lastIdx.current), Math.max(0, drafts.length - 1));
    if (drafts.length === 0) {
      commit([token]);
      return;
    }
    const el = inputsRef.current[idx];
    const cur = drafts[idx] || '';
    const start = el?.selectionStart ?? cur.length;
    const end = el?.selectionEnd ?? cur.length;
    const nextVal = (cur.slice(0, start) + token + cur.slice(end)).slice(0, MAX_LENGTH);
    const next = drafts.map((r, i) => (i === idx ? nextVal : r));
    commit(next);
    requestAnimationFrame(() => {
      el?.focus();
      const pos = Math.min(start + token.length, MAX_LENGTH);
      el?.setSelectionRange(pos, pos);
    });
  };

  const move = (idx: number, delta: number) => {
    const to = idx + delta;
    if (to < 0 || to >= drafts.length) return;
    const next = drafts.slice();
    const [item] = next.splice(idx, 1);
    next.splice(to, 0, item);
    commit(next);
  };

  const remove = (idx: number) => {
    commit(drafts.filter((_, i) => i !== idx));
  };

  const codes: { c: string; d: string }[] = text('canvas.fmt.code_list') || [];
  const flags: { c: string; d: string }[] = text('canvas.fmt.flag_list') || [];

  return (
    <div className="cw-fmt-builder">
      <div className="cw-fmt-rows">
        {drafts.map((pat, i) => (
          <div key={i} className="cw-fmt-row">
            <input
              ref={(el) => { inputsRef.current[i] = el; }}
              type="text"
              maxLength={MAX_LENGTH}
              value={pat}
              aria-label={`${fmt('pattern')} ${i + 1}`}
              data-fk={`fmt-row-${i}`}
              onFocus={() => { lastIdx.current = i; }}
              onChange={(e) => {
                const v = e.target.value;
                setDrafts((prev) => prev.map((r, j) => (j === i ? v : r)));
              }}
              onBlur={() => commit(drafts)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(drafts); } }}
            />
            <span className="cw-fmt-sample">{strftime(pat, now) || '\u00a0'}</span>
            <span className="cw-fmt-acts">
              <IconButton
                icon="tabler/arrow-up"
                label={fmt('up')}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              />
              <IconButton
                icon="tabler/arrow-down"
                label={fmt('down')}
                disabled={i === drafts.length - 1}
                onClick={() => move(i, 1)}
              />
              <IconButton
                icon="tabler/x"
                label={fmt('remove')}
                disabled={drafts.length <= 1}
                onClick={() => remove(i)}
              />
            </span>
          </div>
        ))}
        <div className="row">
          <Button
            variant="ghost"
            disabled={drafts.length >= max}
            data-fk="fmt-add"
            onClick={() => commit([...drafts, ''])}
          >
            {fmt('add')}
          </Button>
          <span ref={helpAnchorRef}>
            <Button
              variant="ghost"
              data-fk="fmt-help"
              onClick={() => setHelpOpen((o) => !o)}
            >
              {fmt('help')}
            </Button>
          </span>
        </div>
      </div>

      <div className="cw-fmt-palette">
        {GROUPS.map(([g, items]) => (
          <div key={g} className="cw-fmt-group">
            <span className="cw-fmt-group-label">{fmt(`groups.${g}`)}</span>
            <div className="cw-fmt-chips">
              {items.map(([pat, key]) => (
                <button
                  key={pat}
                  type="button"
                  className="cw-fmt-chip"
                  data-fk={`fmt-tok-${key}`}
                  onClick={() => insertToken(pat)}
                >
                  {fmt(`chips.${key}`)}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Popover
        open={helpOpen}
        anchorRef={helpAnchorRef}
        title={fmt('help_title')}
        wide
        onClose={() => setHelpOpen(false)}
      >
        <div className="cw-fmt-help">
          <p className="note">{fmt('help_intro')}</p>
          <p className="note">{fmt('help_extras')}</p>
          <div className="cw-fmt-help-part">
            <h3>{fmt('help_flags')}</h3>
            <dl className="cw-fmt-help-list">
              {flags.map((r) => (
                <div key={r.c}>
                  <dt><code>{r.c}</code></dt>
                  <dd>{r.d}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="cw-fmt-help-part">
            <h3>{fmt('help_codes')}</h3>
            <dl className="cw-fmt-help-list">
              {codes.map((r) => (
                <div key={r.c}>
                  <dt><code>{r.c}</code></dt>
                  <dd>{r.d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </Popover>
    </div>
  );
}
