import { Extension, type Editor, type Range } from '@tiptap/core';
import { PluginKey } from '@tiptap/pm/state';
import Suggestion, { type SuggestionKeyDownProps, type SuggestionProps } from '@tiptap/suggestion';
import * as store from '/js/store.js';
import { t } from '../xo/text';

/** One entry in a suggestion menu. */
export interface SuggestItem {
  key: string;
  label: string;
  icon: string;
  run: (editor: Editor, range: Range) => void;
}
/** What the open menu shows; null when no menu is open. */
export interface SuggestState {
  kind: 'slash' | 'note';
  items: SuggestItem[];
  index: number;
  rect: DOMRect | null;
  pick: (i: number) => void;
}
/** Options for the Suggest extension. */
export interface SuggestOptions {
  noteLinks: boolean;
  onState: (s: SuggestState | null) => void;
}

const SLASH: [key: string, icon: string, run: (e: Editor, r: Range) => void][] = [
  ['h1', 'tabler/h-1', (e, r) => e.chain().focus().deleteRange(r).setNode('heading', { level: 1 }).run()],
  ['h2', 'tabler/h-2', (e, r) => e.chain().focus().deleteRange(r).setNode('heading', { level: 2 }).run()],
  ['bullets', 'tabler/list', (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run()],
  ['numbers', 'tabler/list-numbers', (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run()],
  ['checklist', 'tabler/checkbox', (e, r) => e.chain().focus().deleteRange(r).toggleTaskList().run()],
  ['quote', 'tabler/quote', (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run()],
  ['code', 'tabler/code', (e, r) => e.chain().focus().deleteRange(r).toggleCodeBlock().run()],
  [
    'table',
    'tabler/table',
    (e, r) => e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  ],
  ['divider', 'tabler/separator', (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run()],
  ['note', 'tabler/link', (e, r) => e.chain().focus().deleteRange(r).insertContent('[[').run()],
];

/** Slash entries whose label holds the query (the note entry only where note links are on). */
export function slashItems(query: string, noteLinks: boolean): SuggestItem[] {
  const q = query.trim().toLowerCase();
  return SLASH.filter(([k]) => noteLinks || k !== 'note')
    .map(([key, icon, run]) => ({ key, icon, run, label: t(`notes.editor.r.slash.${key}`) }))
    .filter((i) => !q || i.label.toLowerCase().includes(q));
}

/** Notes whose title holds the query, newest first, eight at most; picking one writes a link to it. */
export function noteItems(query: string): SuggestItem[] {
  const q = query.trim().toLowerCase();
  return store
    .byKind('note')
    .sort((a, b) => String(b.data.updated || '').localeCompare(String(a.data.updated || '')))
    .filter((n) => !q || String(n.data.title || '').toLowerCase().includes(q))
    .slice(0, 8)
    .map((n) => {
      const label = String(n.data.title || '') || t('notes.untitled');
      return {
        key: n.id,
        label,
        icon: 'tabler/note',
        run: (e: Editor, r: Range) =>
          e
            .chain()
            .focus()
            .deleteRange(r)
            .insertContent([
              { type: 'text', text: label, marks: [{ type: 'link', attrs: { href: `#/notes/${n.id}` } }] },
              { type: 'text', text: ' ' },
            ])
            .run(),
      };
    });
}

function bridge(kind: SuggestState['kind'], onState: SuggestOptions['onState']) {
  let index = 0;
  let props: SuggestionProps<SuggestItem, SuggestItem> | null = null;
  const emit = () => {
    const p = props;
    if (!p) return;
    onState({ kind, items: p.items, index, rect: p.clientRect?.() ?? null, pick: (i) => p.command(p.items[i]) });
  };
  return {
    onStart: (p: SuggestionProps<SuggestItem, SuggestItem>) => {
      props = p;
      index = 0;
      emit();
    },
    onUpdate: (p: SuggestionProps<SuggestItem, SuggestItem>) => {
      props = p;
      index = Math.min(index, Math.max(0, p.items.length - 1));
      emit();
    },
    onKeyDown: ({ event }: SuggestionKeyDownProps) => {
      if (!props) return false;
      if (event.key === 'Escape') {
        props = null;
        onState(null);
        return true;
      }
      const n = props.items.length;
      if (!n) return false;
      if (event.key === 'ArrowDown') {
        index = (index + 1) % n;
        emit();
        return true;
      }
      if (event.key === 'ArrowUp') {
        index = (index + n - 1) % n;
        emit();
        return true;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        props.command(props.items[index]);
        return true;
      }
      return false;
    },
    onExit: () => {
      props = null;
      onState(null);
    },
  };
}

/** Slash commands, and [[ note links when noteLinks is on. */
export const Suggest = Extension.create<SuggestOptions>({
  name: 'xoSuggest',
  addOptions: () => ({ noteLinks: false, onState: () => {} }),
  addProseMirrorPlugins() {
    const { noteLinks, onState } = this.options;
    const plugins = [
      Suggestion<SuggestItem, SuggestItem>({
        editor: this.editor,
        pluginKey: new PluginKey('xoSlash'),
        char: '/',
        items: ({ query }) => slashItems(query, noteLinks),
        command: ({ editor, range, props }) => props.run(editor, range),
        render: () => bridge('slash', onState),
      }),
    ];
    if (noteLinks) {
      plugins.push(
        Suggestion<SuggestItem, SuggestItem>({
          editor: this.editor,
          pluginKey: new PluginKey('xoNote'),
          char: '[[',
          allowSpaces: true,
          items: ({ query }) => noteItems(query),
          command: ({ editor, range, props }) => props.run(editor, range),
          render: () => bridge('note', onState),
        }),
      );
    }
    return plugins;
  },
});
