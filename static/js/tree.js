// A keyboard-friendly tree (ARIA role=tree) with optional tick marks on its leaves.
//
// tree({ label, nodes, selected, onSelect, checkable, onCheck, selectParents }) -> { el, select, expand, expandAll, setChecked, filter, all, set, onChange }
//   label:      accessible name of the tree.
//   nodes:      [{ key, label, icon, children, checked, open, extra, attrs }]. A node with `children` is a parent and starts
//               collapsed unless `open` is set. `extra` is an element drawn at the end of the row (clicks in it do not select).
//               `attrs` are extra attributes for the node's li (for example a data-widget id).
//   checkable:  leaves carry a tick; a click, Enter or Space toggles it and calls onCheck(key, on).
//   Otherwise a click, Enter or Space on a leaf selects it and calls onSelect(key).
//   selectParents: a click, Enter or Space on a parent calls onSelect(key) instead of toggling it; the caller opens or closes it with expand().
// filter(q) takes a string or a predicate (node => bool); openKeys() lists the keys of the open parents.
// The returned object also fits foldAllButton() in ui.js: all(), set(open) and onChange(cb).
// Keys: Up and Down move, Right opens or goes to the first child, Left closes or goes to the parent,
// Home and End jump, `*` opens every sibling.
import { icon } from './icons.js';
import { h } from './util.js';

export function tree({ label, nodes = [], selected = null, onSelect, checkable = false, onCheck, selectParents = false } = {}) {
  const items = new Map(); // key -> { node, li, row, group, parent, kids, open, checked, leaf, labelText }
  const listeners = [];
  let query = '';
  let focusKey = null;

  const root = h('ul', { class: 'xo-tree', role: 'tree', 'aria-label': label || null });

  function build(node, parent, level) {
    const leaf = !node.children?.length;
    const li = h('li', {
      role: 'treeitem', 'aria-level': String(level), 'aria-label': node.label, tabindex: '-1', 'data-key': node.key, ...(node.attrs || {}),
    });
    const row = h('div', { class: 'tree-row', style: `--level: ${level}` });
    const rec = { node, li, row, group: null, parent, kids: [], open: !leaf && !!node.open, checked: !!node.checked, leaf, labelText: String(node.label || '') };
    items.set(node.key, rec);
    if (!leaf) row.append(icon('tabler/chevron-right', 'tree-chev'));
    else row.append(h('span', { class: 'tree-chev-gap', 'aria-hidden': 'true' }));
    if (node.icon) row.append(icon(node.icon, 'tree-ico'));
    row.append(h('span', { class: 'tree-label' }, node.label));
    if (checkable && leaf) row.append(h('span', { class: 'tree-tick', 'aria-hidden': 'true' }, icon('tabler/check')));
    if (node.extra) row.append(h('span', { class: 'tree-extra' }, node.extra));
    li.append(row);
    if (!leaf) {
      rec.group = h('ul', { role: 'group', class: 'tree-group' });
      for (const c of node.children) {
        const child = build(c, rec, level + 1);
        rec.kids.push(child);
        rec.group.append(child.li);
      }
      li.append(rec.group);
    }
    row.addEventListener('click', (e) => {
      if (e.target.closest('.tree-extra')) return;
      activate(rec);
      focusItem(rec);
    });
    return rec;
  }
  const tops = nodes.map((n) => build(n, null, 1));
  for (const r of tops) root.append(r.li);

  // ---- state to attributes ----
  const effectiveOpen = (rec) => (query ? true : rec.open);
  function paint() {
    for (const rec of items.values()) {
      if (!rec.leaf) {
        const open = effectiveOpen(rec);
        rec.li.setAttribute('aria-expanded', String(open));
        rec.group.hidden = !open;
      } else if (checkable) {
        rec.li.setAttribute('aria-checked', String(rec.checked));
      } else {
        rec.li.setAttribute('aria-selected', String(rec.node.key === selected));
      }
    }
  }
  function visibleItems() {
    const out = [];
    const walk = (rec) => {
      if (rec.li.hidden) return;
      out.push(rec);
      if (!rec.leaf && effectiveOpen(rec)) rec.kids.forEach(walk);
    };
    tops.forEach(walk);
    return out;
  }
  function focusItem(rec) {
    if (!rec) return;
    if (focusKey && items.has(focusKey)) items.get(focusKey).li.tabIndex = -1;
    focusKey = rec.node.key;
    rec.li.tabIndex = 0;
    rec.li.focus();
  }
  function fire() { listeners.forEach((cb) => cb()); }
  function setOpen(rec, open) {
    if (rec.leaf || rec.open === open) return;
    rec.open = open;
    paint();
    fire();
  }
  function activate(rec) {
    if (!rec.leaf) {
      if (selectParents) onSelect?.(rec.node.key);
      else setOpen(rec, !rec.open);
      return;
    }
    if (checkable) {
      rec.checked = !rec.checked;
      paint();
      onCheck?.(rec.node.key, rec.checked);
    } else {
      selected = rec.node.key;
      paint();
      onSelect?.(rec.node.key);
    }
  }

  root.addEventListener('keydown', (e) => {
    const li = e.target.closest?.('li[role=treeitem]');
    if (!li || li !== e.target || e.ctrlKey || e.metaKey || e.altKey) return;
    const rec = items.get(li.dataset.key);
    const list = visibleItems();
    const i = list.indexOf(rec);
    let handled = true;
    if (e.key === 'ArrowDown') focusItem(list[Math.min(i + 1, list.length - 1)]);
    else if (e.key === 'ArrowUp') focusItem(list[Math.max(i - 1, 0)]);
    else if (e.key === 'Home') focusItem(list[0]);
    else if (e.key === 'End') focusItem(list[list.length - 1]);
    else if (e.key === 'ArrowRight') {
      if (rec.leaf) handled = false;
      else if (!effectiveOpen(rec)) setOpen(rec, true);
      else focusItem(rec.kids.find((k) => !k.li.hidden));
    } else if (e.key === 'ArrowLeft') {
      if (!rec.leaf && effectiveOpen(rec) && !query) setOpen(rec, false);
      else if (rec.parent) focusItem(rec.parent);
      else handled = false;
    } else if (e.key === 'Enter' || e.key === ' ') activate(rec);
    else if (e.key === '*') {
      for (const sib of rec.parent ? rec.parent.kids : tops) setOpen(sib, true);
    } else handled = false;
    if (handled) e.preventDefault();
  });

  // ---- public ----
  function expand(key, open = true) {
    const rec = items.get(key);
    if (rec) setOpen(rec, open);
  }
  function expandAll(open = true) {
    for (const rec of items.values()) if (!rec.leaf) rec.open = open;
    paint();
    fire();
  }
  function select(key) {
    selected = key;
    for (let p = items.get(key)?.parent; p; p = p.parent) p.open = true;
    paint();
    fire();
  }
  function setChecked(key, on) {
    const rec = items.get(key);
    if (!rec || rec.checked === !!on) return;
    rec.checked = !!on;
    paint();
  }
  // Hides leaves whose label lacks q (a string) or that fn rejects (a function given the node), and parents with no
  // visible child. While a filter is set every parent shows open. Returns how many leaves show.
  function filter(q = '') {
    const fn = typeof q === 'function' ? q : null;
    query = fn ? '*' : String(q).trim().toLowerCase();
    let shown = 0;
    const walk = (rec) => {
      let vis;
      if (rec.leaf) {
        vis = fn ? !!fn(rec.node) : !query || rec.labelText.toLowerCase().includes(query);
        if (vis) shown++;
      } else {
        vis = false;
        for (const k of rec.kids) if (walk(k)) vis = true;
      }
      rec.li.hidden = !vis;
      return vis;
    };
    tops.forEach(walk);
    paint();
    fire();
    return shown;
  }
  const openKeys = () => parents().filter((r) => r.open).map((r) => r.node.key);
  const parents = () => [...items.values()].filter((r) => !r.leaf);

  // Roving tabindex: the first item takes the tab stop.
  if (tops[0]) { tops[0].li.tabIndex = 0; focusKey = tops[0].node.key; }
  paint();

  return {
    el: root, select, expand, expandAll, setChecked, filter, openKeys,
    all: () => parents().length > 0 && parents().every((r) => r.open),
    set: expandAll,
    onChange: (cb) => { listeners.push(cb); },
  };
}
