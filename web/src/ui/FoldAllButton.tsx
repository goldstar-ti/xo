import { useEffect, useState, type RefObject } from 'react';
import { t } from '../xo/text';
import { IconButton, type IconButtonProps } from './IconButton';

export interface FoldAllButtonProps extends Omit<IconButtonProps, 'icon' | 'label' | 'tip'> {
  scopeRef?: RefObject<HTMLElement | null>;
  allOpen?: boolean;
  count?: number;
  onToggleAll?: (open: boolean) => void;
}

/** Button that expands or collapses all disclosures in a scope, matching foldAllButton() in ui.js. */
export function FoldAllButton({
  scopeRef,
  allOpen: controlledOpen,
  count: controlledCount,
  onToggleAll,
  className,
  ...rest
}: FoldAllButtonProps) {
  const [domState, setDomState] = useState({ count: 0, allOpen: false });

  useEffect(() => {
    const scope = scopeRef?.current;
    if (!scope) return;
    const sync = () => {
      const items = Array.from(scope.querySelectorAll<HTMLDetailsElement>('details.xo-disc, details'));
      setDomState({ count: items.length, allOpen: items.length > 0 && items.every((el) => el.open) });
    };
    const onToggle = () => queueMicrotask(sync);
    scope.addEventListener('toggle', onToggle, true);
    sync();
    return () => scope.removeEventListener('toggle', onToggle, true);
  }, [scopeRef]);

  const count = controlledCount ?? domState.count;
  const many = count >= 2;
  const open = many && (controlledOpen ?? domState.allOpen);

  const handleClick = () => {
    const next = !open;
    if (onToggleAll) {
      onToggleAll(next);
    } else if (scopeRef?.current) {
      const items = Array.from(scopeRef.current.querySelectorAll<HTMLDetailsElement>('details.xo-disc, details'));
      items.forEach((el) => { el.open = next; });
      setDomState({ count: items.length, allOpen: next });
    }
  };

  const cls = className ? `xo-fold ${className}` : 'xo-fold';

  return (
    <IconButton
      {...rest}
      icon={open ? 'tabler/fold-up' : 'tabler/fold-down'}
      label={open ? t('common.collapse_all') : t('common.expand_all')}
      tip={t('tips.fold')}
      className={cls}
      hidden={!many}
      onClick={handleClick}
    />
  );
}
