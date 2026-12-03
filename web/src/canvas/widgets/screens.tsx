import { Suspense, useLayoutEffect, useRef } from 'react';
import { getScreen } from '../../screens/registry';
import { t } from '../../xo/text';
import { EmbedContext } from '../embed';
import { registerWidget, type WidgetCtx } from '../registry';

const norm = (s: string) => String(s || '').replace(/[‘’ʼ`]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();

/** Marks a screen heading that repeats the widget's name, so the Appearance option can hide it (port of watchHeadings). */
function useDupHeads(ref: { current: HTMLElement | null }, names: string[]): void {
  const key = names.join('|');
  useLayoutEffect(() => {
    const body = ref.current;
    if (!body) return;
    const set = new Set(names.map(norm));
    const mark = () => {
      for (const el of body.querySelectorAll('h1, h2, h3, .section-head')) el.classList.toggle('xo-dup-head', set.has(norm(el.textContent || '')));
    };
    mark();
    const mo = new MutationObserver(mark);
    mo.observe(body, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

function ScreenBody({ ctx, screen, params }: { ctx: WidgetCtx; screen: string; params: string[] }) {
  const Screen = getScreen(screen);
  const ref = useRef<HTMLDivElement>(null);
  const embed = { embedded: true, widgetId: ctx.id };
  useDupHeads(ref, [ctx.opts.title || '', t(`canvas.widgets.${ctx.type}`)]);
  return (
    <div ref={ref} className="xo-w-screen" data-heading={ctx.opts.heading === false ? 'off' : undefined}>
      <EmbedContext.Provider value={embed}>
        <Suspense fallback={null}>{Screen ? <Screen params={params} /> : null}</Suspense>
      </EmbedContext.Provider>
    </div>
  );
}

// [id, screen, params, w, h]: the 15 screens of widgets.js, in the side bar's order, then the check-ins one by one.
const SCREENS: [string, string, string[], number, number][] = [
  ['today', 'today', [], 12, 24],
  ['diary', 'diary', [], 8, 16],
  ['tasks', 'tasks', [], 8, 16],
  ['tasks-board', 'tasks', ['board'], 16, 16],
  ['tasks-table', 'tasks', ['table'], 16, 16],
  ['obligations', 'obligations', [], 8, 16],
  ['routine', 'routine', [], 8, 16],
  ['bills', 'bills', [], 8, 16],
  ['checkin', 'checkin', [], 8, 16],
  ['checkin-morning', 'checkin', ['morning'], 10, 22],
  ['checkin-evening', 'checkin', ['evening'], 10, 22],
  ['checkin-weekly', 'checkin', ['weekly'], 10, 22],
  ['plan', 'plan', [], 12, 24],
  ['settings', 'settings', [], 12, 20],
  ['appearance', 'appearance', [], 12, 24],
];
for (const [id, screen, params, w, h] of SCREENS) {
  registerWidget({
    id, w, h, group: 'screens',
    opts: [{ k: 'heading', type: 'bool', def: true, label: 'canvas.opts.heading' }],
    Body: ({ ctx }) => <ScreenBody ctx={ctx} screen={screen} params={params} />,
  });
}
registerWidget({ id: 'tracker', w: 16, h: 28, group: 'screens', Body: ({ ctx }) => <ScreenBody ctx={ctx} screen="tracker" params={[]} /> });
registerWidget({ id: 'notes', w: 16, h: 24, group: 'screens', Body: ({ ctx }) => <ScreenBody ctx={ctx} screen="notes" params={[]} /> });
