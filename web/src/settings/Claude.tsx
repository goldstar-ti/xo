// The Claude section: the switch, the model and effort for each use, the limit and balance, and the cost table.
// Port of claudeSection() in views/settings.js. It reads the same /api/ai/* GET endpoints.
import { useCallback, useEffect, useState } from 'react';
import { today } from '/js/core.js';
import * as store from '/js/store.js';
import { t, text } from '../xo/text';
import { Button, Callout, Field, Input, Select, Tag, Textarea } from '../ui';
import { CommitInput, SwitchRow, useSettings } from './useSettings';

/** The defaults of the `ai` setting. */
export const AI_DEFAULTS = { on: false, askModel: 'claude-opus-5-5', askEffort: 'high', writeModel: 'claude-opus-5-5', writeEffort: 'high', monthlyCap: 50, balance: null as number | null, balanceAsOf: '', voiceNote: '' };
type Ai = typeof AI_DEFAULTS;

interface PriceRow { model: string; effort: string; ask: number; write: number; sitting: number; sittings_left: number | null; basis: string; n?: number }
interface Prices { table: PriceRow[]; fetched?: string }

// Money in the cost table: three decimals below ten cents, two above.
const money = (v: number) => `$${v < 0.1 ? v.toFixed(3) : v.toFixed(2)}`;
const slow = (a: Ai) => ['xhigh', 'max'].includes(a.askEffort) || ['xhigh', 'max'].includes(a.writeEffort);

/** The Claude settings section. */
export function Claude() {
  const { s, save } = useSettings();
  const ai: Ai = { ...AI_DEFAULTS, ...(s.ai || {}) };
  const [status, setStatus] = useState('');
  const [prices, setPrices] = useState<Prices | null>(null);
  const [priceError, setPriceError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const saveAi = (patch: Partial<Ai>) => save({ ai: { ...ai, ...patch } });

  const drawStatus = useCallback(async () => {
    try {
      const st = await store.api('GET', '/api/ai/status');
      if (!st.key) { setStatus(t('settings.claude.no_key')); return; }
      setStatus(t('settings.claude.remaining', {
        remaining: st.remaining == null ? '-' : Number(st.remaining).toFixed(2),
        spent: Number(st.spent).toFixed(2),
        cap: Number(st.cap).toFixed(2),
      }));
    } catch (err) { setStatus((err as Error).message); }
  }, []);
  const drawTable = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    try {
      setPrices(await store.api('GET', `/api/ai/prices?refresh=${refresh ? 'true' : 'false'}`));
      setPriceError('');
    } catch (err) { setPriceError((err as Error).message); }
    setRefreshing(false);
  }, []);
  useEffect(() => { void drawStatus(); void drawTable(); }, [drawStatus, drawTable]);

  const models = text('settings.claude.models') as Record<string, string>;
  const efforts = text('settings.claude.efforts') as Record<string, string>;
  const inUse = (r: PriceRow) => (r.model === ai.askModel && r.effort === ai.askEffort) || (r.model === ai.writeModel && r.effort === ai.writeEffort);
  const choice = (use: 'ask' | 'write') => {
    const label = t(`ai.uses.${use}`);
    const change = async (patch: Partial<Ai>) => { await saveAi(patch); void drawStatus(); };
    return (
      <div className="fields">
        <Field label={t('settings.claude.use_model', { use: label })} htmlFor={`s-ai-${use}-model`} half>
          <Select id={`s-ai-${use}-model`} options={Object.entries(models)} value={ai[`${use}Model`]} onChange={(e) => { void change({ [`${use}Model`]: e.target.value }); }} />
        </Field>
        <Field label={t('settings.claude.use_effort', { use: label })} htmlFor={`s-ai-${use}-effort`} half>
          <Select id={`s-ai-${use}-effort`} options={Object.entries(efforts)} value={ai[`${use}Effort`]} onChange={(e) => { void change({ [`${use}Effort`]: e.target.value }); }} />
        </Field>
      </div>
    );
  };

  let last: string | null = null;
  return (
    <section>
      <h2>{t('settings.claude.heading')}</h2>
      <p className="meta" role="status">{status}</p>
      <div className="fields">
        <div className="field half">
          <SwitchRow label={t('settings.claude.on')} name="aiOn" checked={!!ai.on} onChange={(on) => { void saveAi({ on }).then(drawStatus); }} hint={t('settings.claude.on_hint')} />
        </div>
      </div>
      {choice('ask')}
      {choice('write')}
      <Callout kind="warning" icon="tabler/clock" hidden={!slow(ai)}>{t('settings.claude.slow_warning')}</Callout>
      <div className="fields">
        <Field label={t('settings.claude.cap')} htmlFor="s-ai-cap" hint={t('settings.claude.cap_hint')} half>
          <CommitInput
            id="s-ai-cap"
            type="number"
            min="1"
            max="500"
            value={String(ai.monthlyCap)}
            format={(v) => String(Math.min(500, Math.max(1, Number(v) || AI_DEFAULTS.monthlyCap)))}
            onCommit={(v) => { void saveAi({ monthlyCap: Number(v) }).then(drawStatus); }}
          />
        </Field>
        <Field label={t('settings.claude.balance')} htmlFor="s-ai-balance" hint={t('settings.claude.balance_hint')} half>
          <CommitInput
            id="s-ai-balance"
            type="number"
            min="0"
            step="0.01"
            value={ai.balance == null ? '' : String(ai.balance)}
            format={(v) => (v === '' ? '' : String(Math.max(0, Number(v) || 0)))}
            onCommit={(raw) => {
              const v = raw === '' ? null : Number(raw);
              const patch: Partial<Ai> = { balance: v };
              if (v != null && !ai.balanceAsOf) patch.balanceAsOf = today();
              void saveAi(patch).then(drawStatus);
            }}
          />
        </Field>
        <Field label={t('settings.claude.balance_as_of')} htmlFor="s-ai-asof" half>
          <Input id="s-ai-asof" type="date" value={ai.balanceAsOf || ''} onChange={(e) => { void saveAi({ balanceAsOf: e.target.value }).then(drawStatus); }} />
        </Field>
      </div>
      <p><a href="https://console.anthropic.com/" target="_blank" rel="noopener">{t('settings.claude.console')}</a></p>
      <Field label={t('settings.claude.voice')} htmlFor="s-aiVoice" hint={t('settings.claude.voice_hint')}>
        <Textarea
          key={ai.voiceNote}
          id="s-aiVoice"
          rows={2}
          maxLength={500}
          defaultValue={ai.voiceNote || ''}
          onBlur={(e) => { if (e.target.value !== (ai.voiceNote || '')) void saveAi({ voiceNote: e.target.value.slice(0, 500) }); }}
        />
      </Field>
      <p className="hint">{t('settings.claude.learns')}</p>
      <h3>{t('settings.claude.table_heading')}</h3>
      <p className="hint">{t('settings.claude.table_intro')}</p>
      <div className="ai-cost">
        {prices ? (
          <table>
            <thead>
              <tr>{['col_model', 'col_effort', 'col_ask', 'col_write', 'col_sitting', 'col_left', 'col_basis'].map((k) => <th key={k} scope="col">{t(`settings.claude.${k}`)}</th>)}</tr>
            </thead>
            <tbody>
              {prices.table.map((r) => {
                const first = r.model !== last;
                last = r.model;
                const cur = inUse(r);
                return (
                  <tr key={`${r.model}-${r.effort}`} className={cur ? 'current' : ''} data-model={r.model} data-effort={r.effort}>
                    <td>{first ? (models[r.model] || r.model) : ''}{cur ? ' ' : null}{cur ? <Tag>{t('settings.claude.current')}</Tag> : null}</td>
                    <td>{efforts[r.effort] || r.effort}</td>
                    <td>{money(r.ask)}</td>
                    <td>{money(r.write)}</td>
                    <td>{money(r.sitting)}</td>
                    <td>{r.sittings_left == null ? '-' : String(r.sittings_left)}</td>
                    <td className="basis">{r.basis === 'measured' ? t('settings.claude.basis_measured', { n: r.n }) : t('settings.claude.basis_estimate')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
      </div>
      <p className="meta">
        {priceError || (prices ? (prices.fetched ? t('settings.claude.prices_from', { date: new Date(prices.fetched).toLocaleDateString('en-AU') }) : t('settings.claude.prices_builtin')) : '')}
      </p>
      <div className="row"><Button disabled={refreshing} onClick={() => { void drawTable(true); }}>{t('settings.claude.refresh')}</Button></div>
    </section>
  );
}
