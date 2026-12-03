import { useState } from 'react';
import { t, text } from '../xo/text';
import { MdEditor } from '../editor/MdEditor';

/** Gallery section for the Markdown editor. */
export function EditorSection() {
  const sample = String(text('gallery.samples.md_value'));
  const [out, setOut] = useState(sample);
  return (
    <section className="gal-sec" data-gal="editor">
      <h2>{t('gallery.sections.editor')}</h2>
      <div className="gal-row">
        <div data-gal-example="md-editor">
          <MdEditor
            value={sample}
            label={t('gallery.samples.md_label')}
            id="gal-md"
            fk="gal-md"
            noteLinks
            placeholder={t('notes.editor.r.placeholder')}
            onChange={setOut}
          />
          <pre className="gal-md-out" data-fk="gal-md-out" aria-label={t('gallery.samples.md_out')}>
            {out}
          </pre>
        </div>
        <div data-gal-example="md-compact">
          <MdEditor compact value="" label={t('gallery.samples.md_compact')} id="gal-mdc" fk="gal-mdc" rows={3} onChange={() => {}} />
        </div>
      </div>
    </section>
  );
}
