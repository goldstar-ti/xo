// Pieces the Diary, Bills and Duties screens share: fold jumps, delete confirmation, copy and jump chips.
import { createContext, useContext, useState, type ReactNode } from 'react';
import { motionStill } from '/js/core.js';
import * as store from '/js/store.js';
import { Chip, ConfirmDialog, notify } from '../ui';
import { t } from '../xo/text';

const fail = (err: Error) => notify(err.message, { kind: 'bad' });

/** Opens a fold by id (a details element) and scrolls to it, without smooth scrolling when motion is still or reduced. */
export function jump(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  if (el instanceof HTMLDetailsElement) el.open = true;
  const calm = motionStill() || matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
}

/** What a row asks the screen to delete. */
export type AskDelete = (item: store.Item, name: string) => void;

/** Delete confirmation for any row: askDelete(item, name) opens one ConfirmDialog. */
export function useDeleteConfirm(): { askDelete: AskDelete; dialog: ReactNode } {
  const [target, setTarget] = useState<{ item: store.Item; name: string } | null>(null);
  const dialog = (
    <ConfirmDialog
      open={!!target}
      title={t('lists.shared.r.delete_title')}
      body={t('lists.shared.r.delete_body', { name: target?.name || '' })}
      confirmLabel={t('common.delete')}
      onConfirm={() => {
        if (target) {
          store
            .remove(target.item.id)
            .then(() => notify(t('forms.deleted')))
            .catch(fail);
        }
      }}
      onClose={() => setTarget(null)}
    />
  );
  return { askDelete: (item, name) => setTarget({ item, name }), dialog };
}

/** Context that gives rows the screen's askDelete. */
export const ListScreen = createContext<{ askDelete: AskDelete }>({ askDelete: () => {} });
/** The screen's askDelete, for a row. */
export const useListScreen = () => useContext(ListScreen);

/** Copies text and says so. */
export const copyText = (s: string) =>
  navigator.clipboard
    .writeText(s)
    .then(() => notify(t('common.menu.copied')))
    .catch(fail);

/** One chip of JumpChips. */
export interface JumpChip {
  key: string;
  label: string;
  target: string | null;
  icon?: string;
  count?: number | null;
}

/** A ribbon of chips that jump to folds: one Chip per entry, disabled with no target, no aria-pressed. */
export function JumpChips({ label, chips }: { label: string; chips: JumpChip[] }) {
  return (
    <nav className="ribbon" aria-label={label}>
      {chips.map((c) => (
        <Chip
          key={c.key}
          pressed={null}
          icon={c.icon}
          count={c.count ?? null}
          disabled={!c.target}
          data-fk={`jump:${c.key}`}
          onClick={() => c.target && jump(c.target)}
        >
          {c.label}
        </Chip>
      ))}
    </nav>
  );
}
