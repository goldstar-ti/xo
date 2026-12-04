import { useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import type { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import HardBreak from '@tiptap/extension-hard-break';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import { t } from '../xo/text';
import { Button, Field, IconButton, Input, Popover, Textarea } from '../ui';
import { MicButton } from './MicButton';
import { Suggest, type SuggestState } from './suggest';
import { SuggestMenu } from './SuggestMenu';
import { registerSource } from './sources';

export { toggleAllSource } from './sources';

/** What a parent can do with an editor through its ref. */
export interface MdEditorHandle {
  focus(): void;
  markdown(): string;
}

/** Props of MdEditor. */
export interface MdEditorProps {
  /** Read once, when the editor mounts; give the editor a new key to load other text. */
  value: string;
  /** Called only after the owner changes something. */
  onChange: (markdown: string) => void;
  /** Aria-label of the writing area. */
  label: string;
  /** Id of the writing area (the ProseMirror element); the source text area is `${id}-source`. */
  id?: string;
  /** Minimum height in lines, default 6. */
  rows?: number;
  /** Short toolbar: bold, italic, bullets, checklist, source, dictate. */
  compact?: boolean;
  /** [[ opens the note picker; the slash menu gets "Link to a note". */
  noteLinks?: boolean;
  placeholder?: string;
  /** data-fk on the wrapper; toolbar buttons get data-fk `${fk}-<tool>`. */
  fk?: string;
  ref?: Ref<MdEditorHandle>;
}

// The current app reads a single line break inside a paragraph as a break (marked, breaks: true),
// so a break is written back as one newline, never as two trailing spaces or a backslash.
const LineBreak = HardBreak.extend({ renderMarkdown: () => '\n' });

const openLink = (_view: unknown, event: Event) => {
  const e = event as MouseEvent;
  const a = (e.target as HTMLElement).closest('a');
  if (!a || !(e.ctrlKey || e.metaKey)) return false;
  e.preventDefault();
  const href = a.getAttribute('href') || '';
  if (href.startsWith('#/')) location.hash = href;
  else window.open(href, '_blank', 'noopener,noreferrer');
  return true;
};

type Tool = {
  name: string;
  icon: string;
  label: string;
  active?: (e: Editor) => boolean;
  run: (e: Editor) => void;
};

const TOOLS: Tool[] = [
  { name: 'bold', icon: 'tabler/bold', label: 'notes.editor.bold', active: (e) => e.isActive('bold'), run: (e) => e.chain().focus().toggleBold().run() },
  { name: 'italic', icon: 'tabler/italic', label: 'notes.editor.italic', active: (e) => e.isActive('italic'), run: (e) => e.chain().focus().toggleItalic().run() },
  { name: 'heading', icon: 'tabler/heading', label: 'notes.editor.heading', active: (e) => e.isActive('heading'), run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { name: 'quote', icon: 'tabler/quote', label: 'notes.editor.quote', active: (e) => e.isActive('blockquote'), run: (e) => e.chain().focus().toggleBlockquote().run() },
  { name: 'bullets', icon: 'tabler/list', label: 'notes.editor.bullets', active: (e) => e.isActive('bulletList'), run: (e) => e.chain().focus().toggleBulletList().run() },
  { name: 'numbers', icon: 'tabler/list-numbers', label: 'notes.editor.numbers', active: (e) => e.isActive('orderedList'), run: (e) => e.chain().focus().toggleOrderedList().run() },
  { name: 'checklist', icon: 'tabler/checkbox', label: 'notes.editor.checklist', active: (e) => e.isActive('taskList'), run: (e) => e.chain().focus().toggleTaskList().run() },
  { name: 'link', icon: 'tabler/link', label: 'notes.editor.link', active: (e) => e.isActive('link'), run: () => {} },
  { name: 'table', icon: 'tabler/table', label: 'notes.editor.table', run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { name: 'code', icon: 'tabler/code', label: 'notes.editor.code', active: (e) => e.isActive('codeBlock'), run: (e) => e.chain().focus().toggleCodeBlock().run() },
  { name: 'source', icon: 'tabler/markdown', label: '', run: () => {} },
  { name: 'undo', icon: 'tabler/arrow-back-up', label: 'notes.editor.undo', run: (e) => e.chain().focus().undo().run() },
  { name: 'redo', icon: 'tabler/arrow-forward-up', label: 'notes.editor.redo', run: (e) => e.chain().focus().redo().run() },
];
const COMPACT = ['bold', 'italic', 'bullets', 'checklist', 'source'];

/** Any box for the owner's own words: Tiptap with Markdown in and out, a toolbar, a source view, / and [[ menus, dictation. */
export function MdEditor({
  value,
  onChange,
  label,
  id: idProp,
  rows = 6,
  compact = false,
  noteLinks = false,
  placeholder,
  fk,
  ref,
}: MdEditorProps) {
  const auto = useId();
  const id = idProp || `md-${auto.replace(/:/g, '')}`;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [suggest, setSuggest] = useState<SuggestState | null>(null);
  const [source, setSource] = useState(false);
  const [sourceText, setSourceText] = useState('');
  const sourceRef = useRef({ on: false, text: '' });
  sourceRef.current = { on: source, text: sourceText };
  const [linkOpen, setLinkOpen] = useState(false);
  const [url, setUrl] = useState('');
  const toolsRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<() => void>(() => {});
  useEffect(() => registerSource(() => toggleRef.current()), []);

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        hardBreak: false,
        link: { openOnClick: false, autolink: true, HTMLAttributes: { rel: 'noopener', target: null } },
      }),
      LineBreak,
      TaskList,
      TaskItem.configure({ nested: true }),
      TableKit.configure({ table: { resizable: false } }),
      Placeholder.configure({ placeholder: placeholder || '' }),
      Markdown.configure({ markedOptions: { gfm: true, breaks: true } }),
      Suggest.configure({ noteLinks, onState: setSuggest }),
    ],
    [placeholder, noteLinks],
  );

  const editor = useEditor({
    extensions,
    content: value,
    contentType: 'markdown',
    immediatelyRender: true,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: 'md',
        id,
        'aria-label': label,
        role: 'textbox',
        'aria-multiline': 'true',
        style: `--rows: ${rows}`,
      },
      handleDOMEvents: { click: openLink },
    },
    onUpdate: ({ editor: ed, transaction }) => {
      if (transaction.docChanged) onChangeRef.current(ed.getMarkdown());
    },
  });

  const pressed = useEditorState({
    editor,
    selector: ({ editor: ed }) => {
      const out: Record<string, boolean> = {};
      if (ed) for (const tl of TOOLS) if (tl.active) out[tl.name] = tl.active(ed);
      return out;
    },
  });

  const insertSpoken = useCallback(
    (text: string) => {
      const ed = editor;
      if (!ed) return;
      const s = sourceRef.current;
      if (s.on) {
        const next = s.text + (s.text && !/\s$/.test(s.text) ? ' ' : '') + text;
        setSourceText(next);
        onChangeRef.current(next);
        return;
      }
      const { from } = ed.state.selection;
      const before = ed.state.doc.textBetween(Math.max(0, from - 1), from, '\n', '\n');
      ed.chain().focus().insertContent((before && !/\s/.test(before) ? ' ' : '') + text).run();
    },
    [editor],
  );

  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        editor?.commands.focus('end');
      },
      markdown: () => (sourceRef.current.on ? sourceRef.current.text : (editor?.getMarkdown() ?? '')),
    }),
    [editor],
  );

  if (!editor) return null;

  const toggleSource = () => {
    if (!source) {
      setSourceText(editor.getMarkdown());
      setSource(true);
    } else {
      editor.commands.setContent(sourceText, { contentType: 'markdown', emitUpdate: false });
      setSource(false);
    }
  };
  toggleRef.current = toggleSource;
  const openLinkPopover = () => {
    setUrl(String(editor.getAttributes('link').href || ''));
    setLinkOpen(true);
  };
  const setLink = () => {
    const href = url.trim();
    if (!href) return;
    const chain = editor.chain().focus();
    if (editor.state.selection.empty && !editor.isActive('link')) {
      chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run();
    } else {
      chain.extendMarkRange('link').setLink({ href }).run();
    }
    setLinkOpen(false);
  };
  const removeLink = () => {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    setLinkOpen(false);
  };

  const tools = TOOLS.filter((tl) => !compact || COMPACT.includes(tl.name));
  const fkOf = (name: string) => (fk ? `${fk}-${name}` : undefined);

  return (
    <div className="md-editor md-rich" data-fk={fk}>
      <div className="md-tools" role="toolbar" aria-label={t('notes.editor.tools_aria')} ref={toolsRef}>
        {tools.map((tl) => {
          const isSource = tl.name === 'source';
          const label = isSource ? t(source ? 'notes.editor.r.rich' : 'notes.editor.r.source') : t(tl.label);
          const onClick = isSource ? toggleSource : tl.name === 'link' ? openLinkPopover : () => tl.run(editor);
          return (
            <IconButton
              key={tl.name}
              icon={tl.icon}
              label={label}
              data-fk={fkOf(tl.name)}
              aria-pressed={isSource ? source : tl.active ? !!pressed?.[tl.name] : undefined}
              onMouseDown={(e) => e.preventDefault()}
              onClick={onClick}
            />
          );
        })}
        <MicButton fk={fkOf('mic')} onText={insertSpoken} />
      </div>
      <div className="md-body" hidden={source}>
        <EditorContent editor={editor} />
      </div>
      {source ? (
        <Textarea
          className="md-text"
          id={`${id}-source`}
          rows={rows}
          aria-label={label}
          value={sourceText}
          onChange={(e) => {
            setSourceText(e.target.value);
            onChangeRef.current(e.target.value);
          }}
        />
      ) : null}
      <SuggestMenu state={suggest} id={`${id}-suggest`} />
      <Popover open={linkOpen} title={t('notes.editor.r.link_title')} anchorRef={toolsRef} form onClose={() => setLinkOpen(false)}>
        <Field label={t('notes.editor.r.link_url')} htmlFor={`${id}-url`}>
          <Input type="url" id={`${id}-url`} value={url} onChange={(e) => setUrl(e.target.value)} />
        </Field>
        <div className="form-actions">
          <Button variant="primary" data-fk={fkOf('link-set')} onClick={setLink}>
            {t('notes.editor.r.link_set')}
          </Button>
          {editor.isActive('link') ? (
            <Button variant="ghost" onClick={removeLink}>
              {t('notes.editor.r.link_remove')}
            </Button>
          ) : null}
        </div>
      </Popover>
    </div>
  );
}
