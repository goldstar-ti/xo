import { useEffect, useState, type CSSProperties } from 'react';
import { DEFAULT_ICONS } from '/js/icons.js';
import { fmtTime } from '/js/core.js';
import { WIDGET_META } from '/js/widget-meta.js';
import { t, text } from '../xo/text';
import { useLook } from '../xo/look';
import {
  Badge,
  Button,
  Callout,
  Checkbox,
  Chip,
  Dialog,
  Field,
  Icon,
  IconButton,
  Input,
  LinkRow,
  Menu,
  NumStep,
  PlainLink,
  PlayRing,
  Progress,
  SearchBox,
  Segmented,
  Select,
  Stat,
  StepScale,
  TabStrip,
  Tag,
  Textarea,
  TickBox,
  Toggle,
} from '../ui';

export const PV_FOR_TAB: Record<string, string> = {
  theme: 'controls',
  text: 'text',
  layout: 'frames',
  effects: 'rows',
  modules: 'frames',
  screens: 'widgets',
};

const PV_SECTIONS = ['text', 'controls', 'rows', 'today', 'frames', 'widgets'] as const;
const noop = () => {};
const pvs = (k: string, vars?: Record<string, string | number>) => t(`appearance.preview.samples.${k}`, vars);

export interface PreviewPaneProps {
  /** Active preview tab key. */
  section: string;
  /** Called when the user switches preview tabs. */
  onSection: (key: string) => void;
  /** Whether the preview is popped out into a dialog. */
  popped: boolean;
  /** Toggle pop-out dialog mode. */
  onPopToggle: () => void;
}

/** Live preview of typography, controls, rows, Today, frames, and a styled mock widget card. */
export function PreviewPane({ section, onSection, popped, onPopToggle }: PreviewPaneProps) {
  const { L } = useLook();
  const [stripKey, setStripKey] = useState('a');
  const [widgetPick, setWidgetPick] = useState(() => {
    try {
      const saved = localStorage.getItem('xo-pv-widget');
      if (saved && WIDGET_META.some((w) => w.id === saved)) return saved;
    } catch { /* ignore */ }
    return WIDGET_META.some((w) => w.id === 'clock') ? 'clock' : WIDGET_META[0]?.id || 'today';
  });

  useEffect(() => {
    try { localStorage.setItem('xo-pv-widget', widgetPick); } catch { /* ignore */ }
  }, [widgetPick]);

  const T = text('appearance.text_styles') || { roles: {} };
  const NAV: Record<string, string> = text('app.nav') || {};
  const mods = Object.keys(NAV).filter((k) => k !== 'more' && DEFAULT_ICONS[k]);
  const chosenWidget = WIDGET_META.find((w) => w.id === widgetPick) || WIDGET_META[0];

  const tabs = PV_SECTIONS.map((k) => ({ key: k, label: t(`appearance.preview.sections.${k}`) }));

  const content = (
    <div className="look-preview-body">
      <div className="row pv-bar">
        <TabStrip
          label={t('appearance.preview.tabs_aria')}
          items={tabs}
          active={section}
          onSelect={onSection}
        />
        <IconButton
          icon={popped ? 'tabler/picture-in-picture-off' : 'tabler/external-link'}
          label={popped ? t('appearance.preview.pop_in') : t('appearance.preview.pop_out')}
          data-fk="pv-pop"
          onClick={onPopToggle}
        />
      </div>

      <div className="preview" aria-label={t('appearance.preview.aria')}>
        {section === 'text' ? (
          <section className="pv-sec" data-pv="text">
            <h3 className="pv-head">{t('appearance.preview.sections.text')}</h3>
            <div className="pv-roles">
              {(L.TYPE_GROUPS || []).flatMap(([, roles]: [string, string[]]) =>
                roles.map((k) => {
                  const v = k.replace(/_/g, '-');
                  const style: CSSProperties = {
                    fontFamily: k === 'code' ? 'var(--font-mono)' : undefined,
                    fontSize: `var(--fs-${v})`,
                    fontWeight: `var(--fw-${v})` as any,
                    lineHeight: `var(--lh-${v})`,
                    letterSpacing: `var(--ls-${v})`,
                  };
                  return (
                    <p key={k} className="pv-role" data-role={k} style={style}>
                      {T.roles?.[k] || k}
                    </p>
                  );
                }),
              )}
            </div>
            <p className="pv-code"><code>{pvs('code')}</code></p>
            <p>{t('appearance.preview.body')} <a href="#/appearance" onClick={(e) => e.preventDefault()}>{t('appearance.preview.link')}</a></p>
            <p className="num">{t('appearance.preview.money')}</p>
          </section>
        ) : null}

        {section === 'controls' ? (
          <section className="pv-sec" data-pv="controls">
            <h3 className="pv-head">{t('appearance.preview.sections.controls')}</h3>
            <div className="row">
              <Button variant="primary" onClick={noop}>{pvs('save')}</Button>
              <Button onClick={noop}>{pvs('cancel')}</Button>
              <Button variant="danger" onClick={noop}>{pvs('delete')}</Button>
              <IconButton icon="tabler/pencil" label={pvs('icon_button')} onClick={noop} />
            </div>
            <Field label={pvs('name')}>
              <Input id="pv-name" defaultValue={pvs('name')} />
            </Field>
            <Field label={pvs('notes')}>
              <Textarea id="pv-notes" rows={2} defaultValue={pvs('notes')} />
            </Field>
            <Field label={pvs('select_label')}>
              <Select
                id="pv-select"
                defaultValue="a"
                options={[['m', pvs('morning')], ['a', pvs('afternoon')], ['e', pvs('evening')]]}
              />
            </Field>
            <Field label={pvs('check')}>
              <Checkbox id="pv-check" defaultChecked />
            </Field>
            <Toggle label={pvs('toggle')} checked onChange={noop} />
            <Segmented
              label={pvs('seg_label')}
              options={[['d', pvs('day')], ['w', pvs('week')], ['m', pvs('month')]]}
              value="w"
              onChange={noop}
            />
            <div className="row">
              <Chip kind="tag" pressed onClick={noop}>{t('appearance.preview.chosen')}</Chip>
              <Chip kind="tag" pressed={false} onClick={noop}>{t('appearance.preview.not_chosen')}</Chip>
              <Chip kind="place" pressed={false} onClick={noop}>{t('appearance.preview.other_choice')}</Chip>
            </div>
            <SearchBox value="" onInput={noop} placeholder={pvs('search')} id="pv-search" />
            <NumStep
              label={pvs('stepper')}
              value={13}
              min={9}
              max={48}
              step={1}
              format={(v) => t('appearance.text_styles.px', { n: v })}
              onChange={noop}
            />
            <StepScale
              label={pvs('scale')}
              value={3}
              steps={[
                { value: 1, label: pvs('tiny') },
                { value: 2, label: pvs('small') },
                { value: 3, label: pvs('medium') },
                { value: 4, label: pvs('large') },
                { value: 5, label: pvs('huge') },
              ]}
              onChange={noop}
            />
          </section>
        ) : null}

        {section === 'rows' ? (
          <section className="pv-sec" data-pv="rows">
            <h3 className="pv-head">{t('appearance.preview.sections.rows')}</h3>
            <LinkRow icon="tabler/calendar" title={pvs('link_title')} sub={pvs('link_sub')} href="#/appearance" onClick={(e) => e.preventDefault()} />
            <ul className="list">
              <li>
                <TickBox checked={false} label={pvs('tick')} onChange={noop} />
                <span className="row-main"><span>{pvs('row_one')}</span></span>
              </li>
              <li className="late">
                <LinkRow title={pvs('row_late')} sub={pvs('row_late_sub')} href="#/appearance" onClick={(e) => e.preventDefault()} />
              </li>
            </ul>
            <div className="row">
              <PlayRing label={pvs('play')} progress={0.25} onClick={noop} />
              <Tag kind="warning">{pvs('tag_due')}</Tag>
              <Tag>{pvs('tag_paid')}</Tag>
              <Badge kind="accent">3</Badge>
              <Badge kind="bad">1</Badge>
            </div>
            <Progress value={0.4} label={pvs('progress')} />
            <Callout kind="warning" icon="tabler/info-circle">{pvs('callout')}</Callout>
            <p className="nudge">
              {pvs('nudge')}{' '}
              <PlainLink href="#/appearance" onClick={(e) => e.preventDefault()}>{pvs('nudge_link')}</PlainLink>
            </p>
            <p className="guard">{pvs('guard')}</p>
            <Stat label={pvs('figure_label')} value="12" />
          </section>
        ) : null}

        {section === 'today' ? (
          <section className="pv-sec" data-pv="today">
            <h3 className="pv-head">{t('appearance.preview.sections.today')}</h3>
            <section className="next" data-module="today">
              <p className="next-head">{t('appearance.preview.next_head')}</p>
              <p className="next-title">{t('appearance.preview.next_title')}</p>
              <p className="next-sub">{t('appearance.preview.next_sub', { time: fmtTime('14:30') })}</p>
            </section>
            <section className="next urgent" data-module="today">
              <p className="next-head">{pvs('urgent_head')}</p>
              <p className="next-title">{pvs('urgent_title')}</p>
              <p className="next-sub">{t('appearance.preview.next_sub', { time: fmtTime('14:30') })}</p>
            </section>
            <ol className="dayline">
              <li className="entry k-tick done past" data-module="routine">
                <span className="t">{fmtTime('08:30')}</span>
                <span className="what">{t('appearance.preview.breakfast')}</span>
                <TickBox checked label={t('appearance.preview.breakfast')} onChange={noop} />
              </li>
              <li className="now">
                <span className="t">{fmtTime('11:05')}</span>
                <span className="now-rule">{t('appearance.preview.now')}</span>
              </li>
              <li className="entry k-task past missed" data-module="tasks">
                <span className="t">{fmtTime('10:00')}</span>
                <span className="what">{pvs('row_one')}</span>
                <TickBox checked={false} label={pvs('row_one')} onChange={noop} />
              </li>
              <li className="entry k-appt" data-module="diary">
                <span className="t">{fmtTime('14:30')}</span>
                <span className="what">{pvs('appt_title')}</span>
                <PlainLink onClick={noop}>{pvs('appt_edit')}</PlainLink>
              </li>
            </ol>
          </section>
        ) : null}

        {section === 'frames' ? (
          <section className="pv-sec" data-pv="frames">
            <h3 className="pv-head">{t('appearance.preview.sections.frames')}</h3>
            <section className="xo-w look-w" data-module="today" aria-label={pvs('widget')}>
              <div className="xo-w-head">
                <span className="xo-w-ico" aria-hidden="true"><Icon value={DEFAULT_ICONS.today} /></span>
                <h2 className="xo-w-title">{pvs('widget')}</h2>
                <span className="xo-w-actions">
                  <Menu label={pvs('widget_menu')} items={[{ label: pvs('appt_edit'), run: noop }]} />
                </span>
              </div>
              <div className="xo-w-body">{pvs('widget_body')}</div>
            </section>
            <TabStrip
              label={pvs('tabs_label')}
              items={[{ key: 'a', label: pvs('tab_one') }, { key: 'b', label: pvs('tab_two') }]}
              active={stripKey}
              onSelect={setStripKey}
            />
            <div className="pv-box pv-pop">
              <div className="xo-pop-head"><h2>{pvs('popover_title')}</h2></div>
              <p>{pvs('popover_body')}</p>
            </div>
            <div className="pv-box pv-dialog">
              <div className="sheet-head"><h2>{pvs('dialog_title')}</h2></div>
              <p>{pvs('dialog_body')}</p>
            </div>
            <div className="pv-modules">
              {mods.map((k) => (
                <div key={k} className="pv-module" data-module={k}>
                  <Icon value={DEFAULT_ICONS[k]} />
                  <span>{NAV[k]}</span>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        {section === 'widgets' ? (
          <section className="pv-sec" data-pv="widgets">
            <h3 className="pv-head">{t('appearance.preview.sections.widgets')}</h3>
            <Field label={t('appearance.preview.pick_widget')}>
              <Select
                id="pv-widget"
                data-fk="pv-widget"
                value={widgetPick}
                options={WIDGET_META.map((w): [string, string] => [w.id, t(w.title)])}
                onChange={(e) => setWidgetPick(e.target.value)}
              />
            </Field>
            {chosenWidget ? (
              <section className="xo-w look-w" data-widget={chosenWidget.id} data-module="today">
                <div className="xo-w-head">
                  <span className="xo-w-ico" aria-hidden="true"><Icon value={chosenWidget.icon} /></span>
                  <h2 className="xo-w-title">{t(chosenWidget.title)}</h2>
                </div>
                <div className="xo-w-body">
                  <p className="hint">{t(`canvas.about.${chosenWidget.id}`) !== `canvas.about.${chosenWidget.id}` ? t(`canvas.about.${chosenWidget.id}`) : pvs('widget_body')}</p>
                  <Stat label={pvs('figure_label')} value="12" />
                </div>
              </section>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );

  if (popped) {
    return (
      <Dialog open title={t('appearance.preview_label')} wide onClose={onPopToggle}>
        {content}
      </Dialog>
    );
  }
  return content;
}
