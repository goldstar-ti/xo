import { useRef, useState, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from './Icon';

export interface TreeNode {
  key: string;
  label: string;
  icon?: string;
  children?: TreeNode[];
  checked?: boolean;
  open?: boolean;
  extra?: ReactNode;
}

export interface TreeProps extends Omit<HTMLAttributes<HTMLUListElement>, 'onSelect'> {
  label?: string;
  nodes: TreeNode[];
  selected?: string | null;
  onSelect?: (key: string) => void;
  checkable?: boolean;
  onCheck?: (key: string, checked: boolean) => void;
  selectParents?: boolean;
}

function collectInitialOpen(nodes: TreeNode[], out = new Set<string>()): Set<string> {
  for (const n of nodes) {
    if (n.children?.length && n.open) out.add(n.key);
    if (n.children?.length) collectInitialOpen(n.children, out);
  }
  return out;
}

function flattenVisible(nodes: TreeNode[], openSet: Set<string>, parentKey: string | null = null): { node: TreeNode; parentKey: string | null }[] {
  const out: { node: TreeNode; parentKey: string | null }[] = [];
  for (const n of nodes) {
    out.push({ node: n, parentKey });
    if (n.children?.length && openSet.has(n.key)) {
      out.push(...flattenVisible(n.children, openSet, n.key));
    }
  }
  return out;
}

/** Keyboard-accessible ARIA tree matching tree() in tree.js. */
export function Tree({
  label,
  nodes,
  selected = null,
  onSelect,
  checkable = false,
  onCheck,
  selectParents = false,
  className,
  ...rest
}: TreeProps) {
  const [openKeys, setOpenKeys] = useState<Set<string>>(() => collectInitialOpen(nodes));
  const [focusKey, setFocusKey] = useState<string | null>(() => nodes[0]?.key ?? null);
  const rootRef = useRef<HTMLUListElement>(null);

  const focusNode = (key: string | null) => {
    if (!key) return;
    setFocusKey(key);
    const el = rootRef.current?.querySelector<HTMLElement>(`li[role="treeitem"][data-key="${CSS.escape(key)}"]`);
    if (el) {
      el.tabIndex = 0;
      el.focus();
    }
  };

  const toggleOpen = (key: string, nextOpen?: boolean) => {
    setOpenKeys((prev) => {
      const next = new Set(prev);
      const shouldOpen = nextOpen ?? !next.has(key);
      if (shouldOpen) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const activate = (node: TreeNode) => {
    const leaf = !node.children?.length;
    if (!leaf) {
      if (selectParents) onSelect?.(node.key);
      else toggleOpen(node.key);
      return;
    }
    if (checkable) onCheck?.(node.key, !node.checked);
    else onSelect?.(node.key);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const li = (e.target as HTMLElement).closest<HTMLElement>('li[role="treeitem"]');
    if (!li || li !== e.target || e.ctrlKey || e.metaKey || e.altKey) return;
    const key = li.dataset.key || '';
    const vis = flattenVisible(nodes, openKeys);
    const idx = vis.findIndex((v) => v.node.key === key);
    if (idx < 0) return;
    const { node, parentKey } = vis[idx];
    const leaf = !node.children?.length;

    let handled = true;
    if (e.key === 'ArrowDown') focusNode(vis[Math.min(idx + 1, vis.length - 1)]?.node.key ?? null);
    else if (e.key === 'ArrowUp') focusNode(vis[Math.max(idx - 1, 0)]?.node.key ?? null);
    else if (e.key === 'Home') focusNode(vis[0]?.node.key ?? null);
    else if (e.key === 'End') focusNode(vis[vis.length - 1]?.node.key ?? null);
    else if (e.key === 'ArrowRight') {
      if (leaf) handled = false;
      else if (!openKeys.has(node.key)) toggleOpen(node.key, true);
      else focusNode(node.children?.[0]?.key ?? null);
    } else if (e.key === 'ArrowLeft') {
      if (!leaf && openKeys.has(node.key)) toggleOpen(node.key, false);
      else if (parentKey) focusNode(parentKey);
      else handled = false;
    } else if (e.key === 'Enter' || e.key === ' ') {
      activate(node);
    } else {
      handled = false;
    }
    if (handled) e.preventDefault();
  };

  const renderNode = (node: TreeNode, level: number) => {
    const leaf = !node.children?.length;
    const open = !leaf && openKeys.has(node.key);
    return (
      <li
        key={node.key}
        role="treeitem"
        aria-level={level}
        aria-label={node.label}
        aria-expanded={!leaf ? open : undefined}
        aria-checked={leaf && checkable ? !!node.checked : undefined}
        aria-selected={leaf && !checkable ? node.key === selected : undefined}
        tabIndex={focusKey === node.key ? 0 : -1}
        data-key={node.key}
      >
        <div
          className="tree-row"
          style={{ '--level': level } as CSSProperties}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('.tree-extra')) return;
            activate(node);
            focusNode(node.key);
          }}
        >
          {!leaf ? <Icon value="tabler/chevron-right" cls="tree-chev" /> : <span className="tree-chev-gap" aria-hidden="true" />}
          {node.icon ? <Icon value={node.icon} cls="tree-ico" /> : null}
          <span className="tree-label">{node.label}</span>
          {checkable && leaf ? (
            <span className="tree-tick" aria-hidden="true">
              <Icon value="tabler/check" />
            </span>
          ) : null}
          {node.extra ? <span className="tree-extra">{node.extra}</span> : null}
        </div>
        {!leaf ? (
          <ul role="group" className="tree-group" hidden={!open}>
            {node.children!.map((c) => renderNode(c, level + 1))}
          </ul>
        ) : null}
      </li>
    );
  };

  const cls = className ? `xo-tree ${className}` : 'xo-tree';

  return (
    <ul {...rest} ref={rootRef} className={cls} role="tree" aria-label={label || undefined} onKeyDown={onKeyDown}>
      {nodes.map((n) => renderNode(n, 1))}
    </ul>
  );
}
