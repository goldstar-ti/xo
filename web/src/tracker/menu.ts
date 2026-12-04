import { useRef, type ReactNode } from 'react';
import * as M from '/js/tracker/model.js';
import { notify, type MenuItem } from '../ui';
import { useRowMenu } from '../tasks/TaskRow';
import { t } from '../xo/text';
import type { Ctx } from './state';

/** The event handlers that open a row's menu (right-click, press and hold). */
export type RowHandlers = ReturnType<typeof useRowMenu>['handlers'];

/** The row menu of a list row or card: Open and Copy text, as the current app's rowMenu gives a tracker item. on(id) goes on the row; node goes once at the end of the view. */
export function useItemMenu(ctx: Ctx): { on: (id: string) => RowHandlers; node: ReactNode } {
  const target = useRef<string | null>(null);
  const { handlers, menu } = useRowMenu((): MenuItem[] => {
    const it = target.current ? M.item(target.current) : undefined;
    if (!it) return [];
    return [
      { label: t('common.menu.open'), icon: 'tabler/arrow-right', run: () => ctx.select(it.id) },
      {
        label: t('common.menu.copy'),
        icon: 'tabler/clipboard',
        run: () => {
          void navigator.clipboard
            .writeText(`${M.ref(it)} ${it.title}`)
            .then(() => notify(t('common.menu.copied')))
            .catch((err: Error) => notify(err.message, { kind: 'bad' }));
        },
      },
    ];
  });
  const on = (id: string): RowHandlers => ({
    ...handlers,
    onContextMenu: (e) => { target.current = id; handlers.onContextMenu(e); },
    onTouchStart: (e) => { target.current = id; handlers.onTouchStart(e); },
  });
  return { on, node: menu };
}
