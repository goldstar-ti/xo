import { useEffect, useRef, useState } from 'react';
import { loadSvgDraw } from '/js/svgdraw.js';
import { uid } from '/js/core.js';
import * as store from '/js/store.js';
import { t, text } from '../xo/text';
import { useLook } from '../xo/look';
import { useStore } from '../xo/store';
import { Button, ConfirmDialog, Field, Input, Menu, Popover, Select, notify } from '../ui';

const TOOLS = ['rect', 'ellipse', 'polygon'] as const;

/** Wordmark shape designer backed by SVG.js draw plugin and synced mark_shape items. */
export function WordmarkEditor() {
  const { L, look, defaults, prefs } = useLook();
  const savedShapes = useStore(
    (s) =>
      s
        .byKind('mark_shape')
        .filter((i) => i.data && i.data.draw)
        .sort((x, y) => String(y.data.saved).localeCompare(String(x.data.saved))),
    [],
  );
  const mk = look.mark;
  const stageRef = useRef<HTMLDivElement>(null);
  const renameAnchorRef = useRef<HTMLElement | null>(null);
  const [tool, setTool] = useState<(typeof TOOLS)[number]>('rect');
  const [shapeName, setShapeName] = useState('');
  const [renameItem, setRenameItem] = useState<any>(null);
  const [renameVal, setRenameVal] = useState('');
  const [confirmState, setConfirmState] = useState<{
    title: string;
    body: string;
    label: string;
    variant: 'primary' | 'danger';
    run: () => void;
  } | null>(null);

  useEffect(() => {
    const host = stageRef.current;
    if (!host) return;
    let alive = true;
    host.replaceChildren();
    loadSvgDraw()
      .then((SVG) => {
        if (!alive || !host) return;
        const draw = SVG().addTo(host).viewbox(0, 0, 100, 100).size('100%', '100%');
        if (mk.shape === 'drawn' && mk.draw?.pts?.length) {
          const pts = mk.draw.pts;
          if (mk.draw.kind === 'rect' && pts.length >= 2) {
            draw.rect(Math.abs(pts[1][0] - pts[0][0]), Math.abs(pts[1][1] - pts[0][1]))
              .move(Math.min(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1]))
              .fill(mk.draw.fill || 'var(--leaf)')
              .stroke({ color: mk.draw.stroke || 'var(--ink)', width: 1.5 });
          } else if (mk.draw.kind === 'ellipse' && pts.length >= 2) {
            draw.ellipse(Math.abs(pts[1][0] - pts[0][0]), Math.abs(pts[1][1] - pts[0][1]))
              .move(Math.min(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1]))
              .fill(mk.draw.fill || 'var(--leaf)')
              .stroke({ color: mk.draw.stroke || 'var(--ink)', width: 1.5 });
          } else {
            draw.polygon(pts.map((p: number[]) => p.join(',')).join(' '))
              .fill(mk.draw.fill || 'var(--leaf)')
              .stroke({ color: mk.draw.stroke || 'var(--ink)', width: 1.5 });
          }
        }
        let shape: any = null;
        const startDraw = (e: PointerEvent) => {
          if (e.button !== 0) return;
          draw.clear();
          shape = tool === 'rect' ? draw.rect() : tool === 'ellipse' ? draw.ellipse() : draw.polygon();
          shape.fill(mk.draw?.fill || 'var(--leaf)').stroke({ color: mk.draw?.stroke || 'var(--ink)', width: 1.5 });
          shape.draw(e);
          shape.on('drawstop', () => {
            const box = shape.bbox();
            const pts =
              tool === 'polygon'
                ? shape.array().valueOf().map((p: number[]) => [Math.round(p[0]), Math.round(p[1])])
                : [[Math.round(box.x), Math.round(box.y)], [Math.round(box.x2), Math.round(box.y2)]];
            L.change((_s, l) => {
              l.mark.shape = 'drawn';
              Object.assign(l.mark.draw, { kind: tool, pts });
            });
          });
        };
        const svgEl = draw.node as SVGSVGElement;
        svgEl.addEventListener('pointerdown', startDraw);
        return () => svgEl.removeEventListener('pointerdown', startDraw);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [L, mk.shape, mk.draw, tool]);

  const offline = () => notify(t('appearance.mark.my_shapes.offline'), { kind: 'bad' });
  const useShape = (it: any) =>
    L.change((_s, l) => {
      l.mark.shape = 'drawn';
      l.mark.draw = L.cleanMarkDraw(it.data.draw);
    });
  const writeShape = (id: string, data: any, msg?: string) =>
    store.save('mark_shape', id, data).then(() => { if (msg) notify(msg); }, offline);

  const tplLabels: Record<string, string> = text('appearance.mark.templates') || {};
  const tplKeys = ['none', ...Object.keys(L.MARK_TEMPLATES || {})];
  const activeTpl =
    mk.shape === 'none'
      ? 'none'
      : Object.keys(L.MARK_TEMPLATES || {}).find(
          (k) =>
            mk.draw.kind === L.MARK_TEMPLATES[k].kind &&
            JSON.stringify(mk.draw.pts) === JSON.stringify(L.MARK_TEMPLATES[k].pts),
        ) || '';

  const my = 'appearance.mark.my_shapes';
  const many = savedShapes.length > 8;

  const saveCurrent = () => {
    const nm = shapeName.trim().slice(0, 40);
    if (!nm) {
      notify(t(`${my}.need_name`));
      return;
    }
    setShapeName('');
    writeShape(
      `mark_shape:${uid().slice(0, 8)}`,
      { name: nm, saved: new Date().toISOString(), draw: L.cleanMarkDraw(mk.draw) },
      t(`${my}.saved`, { name: nm }),
    );
  };

  return (
    <div className="mark-editor">
      <div className="mark-sample">
        <p className="brand">
          <span className="brand-mark">
            <span className="brand-text">{prefs.title}</span>
          </span>
        </p>
      </div>

      <p className="hint">{t('appearance.mark.editor_hint')}</p>

      <div className="row mark-tools" role="group" aria-label={t('appearance.mark.editor')}>
        {TOOLS.map((k) => (
          <Button
            key={k}
            variant={tool === k ? 'primary' : 'ghost'}
            aria-pressed={tool === k}
            data-fk={`mark-tool:${k}`}
            onClick={() => setTool(k)}
          >
            {t(`appearance.mark.tools.${k}`)}
          </Button>
        ))}
        <Button
          variant="ghost"
          disabled={mk.shape !== 'drawn'}
          data-fk="mark-clear"
          onClick={() =>
            L.change((_s, l) => {
              l.mark.shape = 'none';
              l.mark.draw = JSON.parse(JSON.stringify(defaults.mark.draw));
            })
          }
        >
          {t('appearance.mark.clear')}
        </Button>
      </div>

      <div ref={stageRef} className="mark-stage" aria-label={t('appearance.mark.editor')} />

      <div className="opt mark-start">
        <span>{t('appearance.mark.start')}</span>
        <div className="mark-start-row" role="group" aria-label={t('appearance.mark.start')}>
          {tplKeys.map((k) => (
            <Button
              key={k}
              variant={k === activeTpl ? 'primary' : 'ghost'}
              aria-pressed={k === activeTpl}
              data-fk={`mark-start:${k}`}
              onClick={() => {
                if (k === 'none') {
                  L.change((_s, l) => { l.mark.shape = 'none'; });
                } else {
                  L.change((_s, l) => {
                    l.mark.shape = 'drawn';
                    Object.assign(l.mark.draw, JSON.parse(JSON.stringify(L.MARK_TEMPLATES[k])));
                  });
                }
              }}
            >
              {tplLabels[k] || k}
            </Button>
          ))}
          {!many &&
            savedShapes.map((it) => (
              <Button
                key={it.id}
                variant="ghost"
                data-fk={`mark-start:saved:${it.id}`}
                onClick={() => useShape(it)}
              >
                {it.data.name}
              </Button>
            ))}
        </div>
        {many ? (
          <Field label={t(`${my}.pick`)} half>
            <Select
              id="mark-pick"
              data-fk="markshape-pick"
              value=""
              options={[['', t(`${my}.pick`)], ...savedShapes.map((it): [string, string] => [it.id, it.data.name])]}
              onChange={(e) => {
                const it = savedShapes.find((x) => x.id === e.target.value);
                if (it) useShape(it);
              }}
            />
          </Field>
        ) : null}
      </div>

      <div className="opt mark-shapes">
        <span>{t(`${my}.heading`)}</span>
        <div className="mark-shape-save">
          <Input
            id="mark-shape-name"
            type="text"
            maxLength={40}
            value={shapeName}
            placeholder={t(`${my}.placeholder`)}
            aria-label={t(`${my}.heading`)}
            data-fk="markshape-name"
            onChange={(e) => setShapeName(e.target.value)}
          />
          <Button
            variant="primary"
            disabled={mk.shape === 'none'}
            data-fk="markshape-save"
            onClick={saveCurrent}
          >
            {t(`${my}.save`)}
          </Button>
        </div>

        {savedShapes.length > 0 ? (
          <ul className="mark-shape-list">
            {savedShapes.map((it) => {
              const nm = it.data.name;
              const dr = L.cleanMarkDraw(it.data.draw);
              const src = `data:image/svg+xml;utf8,${encodeURIComponent(
                L.markSvg(dr, { fill: dr.fill || '#808080', stroke: dr.stroke || '#1a1a1a', inner: '' }),
              )}`;
              return (
                <li key={it.id} className="mark-shape-row">
                  <img className="mark-shape-thumb" src={src} alt={nm} width={40} height={40} />
                  <span className="mark-shape-name">{nm}</span>
                  <Menu
                    label={t(`${my}.actions`, { name: nm })}
                    data-fk={`markshape-menu:${it.id}`}
                    items={[
                      { label: t(`${my}.use`), run: () => useShape(it) },
                      {
                        label: t(`${my}.update`),
                        disabled: mk.shape === 'none',
                        run: () =>
                          setConfirmState({
                            title: t(`${my}.update`),
                            body: t(`${my}.update_confirm`, { name: nm }),
                            label: t(`${my}.update`),
                            variant: 'primary',
                            run: () => writeShape(it.id, { ...it.data, saved: new Date().toISOString(), draw: L.cleanMarkDraw(mk.draw) }),
                          }),
                      },
                      {
                        label: t(`${my}.rename`),
                        run: () => {
                          setRenameItem(it);
                          setRenameVal(nm);
                          renameAnchorRef.current = document.activeElement as HTMLElement;
                        },
                      },
                      {
                        label: t(`${my}.delete`),
                        run: () =>
                          setConfirmState({
                            title: t(`${my}.delete`),
                            body: t(`${my}.delete_confirm`, { name: nm }),
                            label: t(`${my}.delete`),
                            variant: 'danger',
                            run: () => store.remove(it.id).catch(offline),
                          }),
                      },
                    ]}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="hint">{t(`${my}.none`)}</p>
        )}
      </div>

      <Popover
        open={!!renameItem}
        anchorRef={renameAnchorRef}
        title={t(`${my}.rename`)}
        onClose={() => setRenameItem(null)}
      >
        <div className="panel">
          <Input
            type="text"
            maxLength={40}
            value={renameVal}
            aria-label={t(`${my}.rename`)}
            data-fk="markshape-rename"
            onChange={(e) => setRenameVal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && renameItem) {
                e.preventDefault();
                const nm = renameVal.trim().slice(0, 40);
                if (nm) {
                  writeShape(renameItem.id, { ...renameItem.data, name: nm });
                  setRenameItem(null);
                }
              }
            }}
          />
          <div className="row">
            <Button
              variant="primary"
              data-fk="markshape-rename-ok"
              onClick={() => {
                const nm = renameVal.trim().slice(0, 40);
                if (nm && renameItem) {
                  writeShape(renameItem.id, { ...renameItem.data, name: nm });
                  setRenameItem(null);
                }
              }}
            >
              {t(`${my}.rename`)}
            </Button>
            <Button onClick={() => setRenameItem(null)}>{t('common.cancel')}</Button>
          </div>
        </div>
      </Popover>

      <ConfirmDialog
        open={!!confirmState}
        title={confirmState?.title || ''}
        body={confirmState?.body || ''}
        confirmLabel={confirmState?.label || ''}
        variant={confirmState?.variant || 'danger'}
        onConfirm={() => {
          confirmState?.run();
          setConfirmState(null);
        }}
        onClose={() => setConfirmState(null)}
      />
    </div>
  );
}
