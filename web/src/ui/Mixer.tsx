import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { t } from '../xo/text';
import { Chip } from './Chip';
import { ColourOrTheme } from './ColourOrTheme';
import { IconButton } from './IconButton';
import { PlainLink } from './PlainLink';
import { RangeDial } from './RangeDial';
import { Segmented } from './Segmented';
import { StackGroup } from './Stack';
import { Toggle } from './Toggle';

export type MixAttr = {
  id: string;
  label: string;
  type: 'range' | 'colour' | 'choice' | 'toggle' | 'custom';
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  factor?: number;
  def?: number;
  options?: [value: string, label: string, icon?: string][];
  fallback?: string;
  render?: (p: { value: unknown; label: string; fk: string; set: (v: unknown) => void }) => ReactNode;
  tip?: string;
};

export type MixPart = { id: string; label: string; group?: string; groupLabel?: string; attrs: MixAttr[]; tip?: string };
export type MixTarget = { id: string; label: string; name?: string; icon?: string; group?: string; tip?: string };
export type MixStep = { title: string; hint: string; tip: string };
export type MixGuide = {
  intro: string;
  steps: { target: MixStep; part: MixStep; attr: MixStep; value: MixStep };
  legend: string;
  /** Show the target chip rows in step 1 (default true); false when the stage is the picker. */
  targetChips?: boolean;
};
export type ChangeOpts = { quiet?: boolean; sameStep?: boolean; inPlace?: boolean };

export type MixerProps = {
  id: string;
  label: string;
  targets?: MixTarget[];
  parts: (target: string | null) => MixPart[];
  get: (target: string | null, part: string, attr: string) => unknown;
  set: (target: string | null, part: string, attr: string, value: unknown, opts: ChangeOpts) => void;
  isChanged?: (target: string | null, part?: string, attr?: string) => boolean;
  reset?: (target: string | null, part?: string) => void;
  stage?: (p: { target: string | null; part: string | null; select: (target?: string, part?: string) => void }) => ReactNode;
  /** Opt in to numbered steps, hints, info buttons and a changed legend. */
  guide?: MixGuide;
};

interface SavedSel {
  target: string | null;
  part: string | null;
  attr: string | null;
}

const remembered = new Map<string, SavedSel>();

/** Compact "pick target, pick part, pick attribute, edit one value" control with live clickable stage. */
export function Mixer({ id, label, targets, parts, get, set, isChanged, reset, stage, guide }: MixerProps) {
  const [sel, setSel] = useState<SavedSel>(() => remembered.get(id) ?? { target: null, part: null, attr: null });
  const stageRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const [openStep, setOpenStep] = useState<number | null>(null);

  const updateSel = (next: SavedSel) => {
    remembered.set(id, next);
    setSel(next);
  };

  const activeTarget = targets?.length
    ? targets.some((x) => x.id === sel.target)
      ? sel.target
      : targets[0].id
    : null;

  const partList = parts(activeTarget);
  const activePart = partList.find((p) => p.id === sel.part) ?? partList[0] ?? null;
  const partGroups: { id: string; label: string; parts: MixPart[] }[] = [];
  const hasPartGroups = partList.some((p) => !!p.group);
  if (hasPartGroups) {
    for (const p of partList) {
      const gid = p.group || '';
      const existing = partGroups.find((g) => g.id === gid);
      if (existing) existing.parts.push(p);
      else partGroups.push({ id: gid, label: p.groupLabel || gid, parts: [p] });
    }
  }
  const activePartGroup = hasPartGroups ? (activePart?.group || partGroups[0]?.id || '') : '';
  const visibleParts = hasPartGroups
    ? partGroups.find((g) => g.id === activePartGroup)?.parts ?? partList
    : partList;
  const attrList = activePart?.attrs ?? [];
  const activeAttr = attrList.find((a) => a.id === sel.attr) ?? attrList[0] ?? null;

  const selectFromStage = (nextTarget?: string, nextPart?: string) => {
    const tId = nextTarget !== undefined ? nextTarget : activeTarget;
    const pList = parts(tId);
    const pId = nextPart !== undefined ? nextPart : (pList.some((p) => p.id === sel.part) ? sel.part : pList[0]?.id ?? null);
    const pObj = pList.find((p) => p.id === pId) ?? pList[0];
    const aId = pObj?.attrs.some((a) => a.id === sel.attr) ? sel.attr : pObj?.attrs[0]?.id ?? null;
    updateSel({ target: tId, part: pId, attr: aId });
  };

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    el.querySelectorAll<HTMLElement>('[data-mx-target], [data-mx-part]').forEach((node) => {
      const mt = node.dataset.mxTarget;
      const mp = node.dataset.mxPart;
      const on = (mt !== undefined ? mt === activeTarget : true) && (mp !== undefined ? mp === activePart?.id : true);
      node.classList.toggle('mx-on', on);
      if (node.localName === 'button') node.setAttribute('aria-pressed', String(on));
    });
  });

  const onStageClick = (e: MouseEvent<HTMLDivElement>) => {
    const hit = (e.target as HTMLElement).closest<HTMLElement>('[data-mx-target], [data-mx-part]');
    if (!hit || !stageRef.current?.contains(hit)) return;
    selectFromStage(hit.dataset.mxTarget, hit.dataset.mxPart);
  };

  const targetGroups: [string, MixTarget[]][] = [];
  if (targets?.length) {
    for (const tg of targets) {
      const g = tg.group || '';
      const existing = targetGroups.find(([name]) => name === g);
      if (existing) existing[1].push(tg);
      else targetGroups.push([g, [tg]]);
    }
  }

  const tipAttrs = (title: string, tip?: string) => (tip ? { 'data-tip-title': title, 'data-tip': tip } : {});

  const fkBase = `mx-${id}`;
  const editorFk = `${fkBase}-v`;
  const editorLabel =
    activePart && activeAttr ? t('common.mixer.editor_label', { part: activePart.label, attr: activeAttr.label }) : '';
  const currentVal = activePart && activeAttr ? get(activeTarget, activePart.id, activeAttr.id) : undefined;

  const targetObj = targets?.find((x) => x.id === activeTarget);
  const partChanged = !!(activePart && isChanged?.(activeTarget, activePart.id));
  const targetChanged = !!isChanged?.(activeTarget);

  let editor: ReactNode = null;
  if (activePart && activeAttr) {
    const pId = activePart.id;
    const aId = activeAttr.id;
    if (activeAttr.type === 'range') {
      editor = (
        <RangeDial
          label={editorLabel}
          min={activeAttr.min ?? 0}
          max={activeAttr.max ?? 100}
          step={activeAttr.step ?? 1}
          value={Number(currentVal ?? activeAttr.def ?? 0)}
          def={activeAttr.def ?? activeAttr.min ?? 0}
          unit={activeAttr.unit ?? ''}
          factor={activeAttr.factor ?? 1}
          fk={editorFk}
          onInput={(v) => {
            set(activeTarget, pId, aId, v, { quiet: true, sameStep: dragging.current });
            dragging.current = true;
          }}
          onChange={(v) => {
            set(activeTarget, pId, aId, v, { quiet: true, sameStep: dragging.current });
            dragging.current = false;
          }}
        />
      );
    } else if (activeAttr.type === 'colour') {
      editor = (
        <ColourOrTheme
          label={editorLabel}
          value={String(currentVal || '')}
          fallback={activeAttr.fallback || '#808080'}
          fk={editorFk}
          clearLabel={t('common.mixer.use_theme')}
          note={t('common.mixer.theme')}
          onChange={(v) => set(activeTarget, pId, aId, v, { inPlace: true })}
          onClear={() => set(activeTarget, pId, aId, '', { inPlace: true })}
        />
      );
    } else if (activeAttr.type === 'choice') {
      const opts = activeAttr.options ?? [];
      const hasIcons = opts.some((o) => !!o[2]);
      if (hasIcons) {
        editor = (
          <StackGroup
            label={editorLabel}
            options={opts.map(([value, lbl, icon]) => ({ value, label: lbl, icon }))}
            value={String(currentVal ?? '')}
            columns={Math.min(4, Math.max(1, opts.length))}
            size="sm"
            fk={editorFk}
            onChange={(v) => set(activeTarget, pId, aId, v, { inPlace: true })}
          />
        );
      } else {
        editor = (
          <Segmented
            label={editorLabel}
            options={opts.map(([value, lbl]) => [value, lbl])}
            value={String(currentVal ?? '')}
            fk={editorFk}
            onChange={(v) => set(activeTarget, pId, aId, v, { inPlace: true })}
          />
        );
      }
    } else if (activeAttr.type === 'toggle') {
      editor = (
        <Toggle
          label={editorLabel}
          checked={!!currentVal}
          data-fk={editorFk}
          onChange={(v) => set(activeTarget, pId, aId, v, { inPlace: true })}
        />
      );
    } else if (activeAttr.type === 'custom' && activeAttr.render) {
      editor = activeAttr.render({
        value: currentVal,
        label: editorLabel,
        fk: editorFk,
        set: (v) => set(activeTarget, pId, aId, v, { inPlace: true }),
      });
    }
  }

  const stageNode = stage ? (
    <div ref={stageRef} className="mx-stage" aria-label={t('common.mixer.stage')} onClick={onStageClick}>
      {stage({ target: activeTarget, part: activePart?.id ?? null, select: selectFromStage })}
    </div>
  ) : null;
  const targetsNode = targetGroups.length > 0 ? (
    <div className="mx-targets" role="group" aria-label={t('common.mixer.targets')}>
      {targetGroups.map(([grp, list]) => (
        <div key={grp} className="mx-row">
          {grp ? <span className="mx-row-label">{grp}</span> : null}
          {list.map((tg) => {
            const chg = !!isChanged?.(tg.id);
            return (
              <Chip
                key={tg.id}
                kind="filter"
                pressed={tg.id === activeTarget}
                icon={tg.icon}
                className={chg ? 'mx-changed' : undefined}
                aria-label={chg ? t('common.mixer.changed_name', { name: tg.name || tg.label }) : tg.name}
                {...tipAttrs(tg.name || tg.label, tg.tip)}
                data-fk={`${fkBase}-t-${tg.id}`}
                onClick={() => selectFromStage(tg.id, undefined)}
              >
                {tg.label}
              </Chip>
            );
          })}
        </div>
      ))}
    </div>
  ) : null;
  const groupsNode = hasPartGroups && partGroups.length > 1 ? (
    <div className="mx-row mx-part-groups" role="group" aria-label={t('common.mixer.groups')}>
      {partGroups.map((g) => {
        const chg = g.parts.some((p) => !!isChanged?.(activeTarget, p.id));
        return (
          <Chip
            key={g.id}
            kind="filter"
            pressed={g.id === activePartGroup}
            className={chg ? 'mx-changed' : undefined}
            aria-label={chg ? t('common.mixer.changed_name', { name: g.label }) : undefined}
            data-fk={`${fkBase}-g-${g.id}`}
            onClick={() => {
              const first = g.parts[0];
              if (first) selectFromStage(undefined, first.id);
            }}
          >
            {g.label}
          </Chip>
        );
      })}
    </div>
  ) : null;
  const partsNode = visibleParts.length > (guide ? 0 : 1) ? (
    <div className="mx-row mx-parts" role="group" aria-label={t('common.mixer.parts')}>
      {visibleParts.map((p) => {
        const chg = !!isChanged?.(activeTarget, p.id);
        return (
          <Chip
            key={p.id}
            kind="filter"
            pressed={p.id === activePart?.id}
            className={chg ? 'mx-changed' : undefined}
            aria-label={chg ? t('common.mixer.changed_name', { name: p.label }) : undefined}
            {...tipAttrs(p.label, p.tip)}
            data-fk={`${fkBase}-p-${p.id}`}
            onClick={() => selectFromStage(undefined, p.id)}
          >
            {p.label}
          </Chip>
        );
      })}
    </div>
  ) : null;
  const attrsNode = attrList.length > (guide ? 0 : 1) && activePart ? (
    <div className="mx-row mx-attrs" role="group" aria-label={t('common.mixer.attrs')}>
      {attrList.map((a) => {
        const chg = !!isChanged?.(activeTarget, activePart.id, a.id);
        return (
          <Chip
            key={a.id}
            kind="filter"
            pressed={a.id === activeAttr?.id}
            className={chg ? 'mx-changed' : undefined}
            aria-label={chg ? t('common.mixer.changed_name', { name: a.label }) : undefined}
            {...tipAttrs(a.label, a.tip)}
            data-fk={`${fkBase}-a-${a.id}`}
            onClick={() => updateSel({ target: activeTarget, part: activePart.id, attr: a.id })}
          >
            {a.label}
          </Chip>
        );
      })}
    </div>
  ) : null;
  const resetsNode = reset && (partChanged || targetChanged) ? (
    <div className="mx-resets">
      {partChanged && activePart ? (
        <PlainLink
          data-fk={`${fkBase}-reset-part`}
          onClick={() => reset(activeTarget, activePart.id)}
        >
          {t('common.mixer.reset_one', { name: activePart.label })}
        </PlainLink>
      ) : null}
      {targetChanged ? (
        <PlainLink
          data-fk={`${fkBase}-reset-target`}
          onClick={() => reset(activeTarget)}
        >
          {t('common.mixer.reset_one', { name: targetObj?.name || targetObj?.label || label })}
        </PlainLink>
      ) : null}
    </div>
  ) : null;

  const nowNode =
    guide && activePart && activeAttr ? (
      <p className="mx-now">
        {t('common.mixer.now', {
          target: targetObj ? targetObj.name || targetObj.label : label,
          part: activePart.label,
          attr: activeAttr.label,
        })}
      </p>
    ) : null;

  if (!guide) {
    return (
      <div className="mx-host">
        <div className="xo-mixer" data-mixer={id} role="group" aria-label={label}>
          {stageNode}
          <div className="mx-side">
            {targetsNode}
            {groupsNode}
            {partsNode}
            {attrsNode}
            <div className="mx-editor">{editor}</div>
            {resetsNode}
          </div>
        </div>
      </div>
    );
  }

  const stepHead = (n: number, step: MixStep) => (
    <>
      <div className="mx-step-head">
        <span className="mx-step-n" aria-hidden="true">{n}</span>
        <h4 id={`${fkBase}-h${n}`}>{step.title}</h4>
        <IconButton
          icon="tabler/info-circle"
          label={t('common.mixer.more', { step: step.title })}
          tip={step.tip}
          aria-expanded={openStep === n}
          data-fk={`${fkBase}-i${n}`}
          onClick={() => setOpenStep(openStep === n ? null : n)}
        />
      </div>
      <p className="mx-step-hint">{step.hint}</p>
      {openStep === n ? <p className="mx-step-more">{step.tip}</p> : null}
    </>
  );

  return (
    <div className="mx-host">
      <div className="xo-mixer mx-guided" data-mixer={id} role="group" aria-label={label}>
        <p className="mx-intro">{guide.intro}</p>
        <section className="mx-step" data-step="1" aria-labelledby={`${fkBase}-h1`}>
          {stepHead(1, guide.steps.target)}
          {stageNode}
          {guide.targetChips !== false ? targetsNode : null}
        </section>
        <div className="mx-side">
          <section className="mx-step" data-step="2" aria-labelledby={`${fkBase}-h2`}>
            {stepHead(2, guide.steps.part)}
            {groupsNode}
            {partsNode}
          </section>
          <section className="mx-step" data-step="3" aria-labelledby={`${fkBase}-h3`}>
            {stepHead(3, guide.steps.attr)}
            {attrsNode}
          </section>
          <section className="mx-step" data-step="4" aria-labelledby={`${fkBase}-h4`}>
            {stepHead(4, guide.steps.value)}
            {nowNode}
            <div className="mx-editor">{editor}</div>
            {resetsNode}
          </section>
          <p className="mx-legend">{guide.legend}</p>
        </div>
      </div>
    </div>
  );
}
