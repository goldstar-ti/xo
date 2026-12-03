import { t } from '../xo/text';
import { ButtonsSection } from './Buttons';
import { FieldsSection } from './Fields';
import { DialsSection } from './Dials';
import { DisplaySection } from './Display';
import { FoldsSection } from './Folds';
import { OverlaysSection } from './Overlays';
import { StackSection } from './Stack';
import { SxDemoSection } from './SxDemo';
import { MixerDemoSection } from './MixerDemo';
import { FormSection } from './Form';
import { EditorSection } from './Editor';
import { ListsSection } from './Lists';

/** Live catalogue of every XOR component, following the active look. */
export default function Gallery() {
  return (
    <>
      <header className="page-head">
        <h1>{t('gallery.title')}</h1>
      </header>
      <p className="note">{t('gallery.intro')}</p>
      <ButtonsSection />
      <FieldsSection />
      <DialsSection />
      <DisplaySection />
      <FoldsSection />
      <OverlaysSection />
      <StackSection />
      <SxDemoSection />
      <MixerDemoSection />
      <FormSection />
      <EditorSection />
      <ListsSection />
    </>
  );
}
