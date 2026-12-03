import { useRef, useState } from 'react';
import { t } from '../xo/text';
import { Button, ConfirmDialog, Menu, notify, Popover } from '../ui';

/** Gallery section for menus, dialogs, popovers, toasts and tooltips. */
export function OverlaysSection() {
  const [ran, setRan] = useState('');
  const [dlgOpen, setDlgOpen] = useState(false);
  const [popOpen, setPopOpen] = useState(false);
  const popBtnRef = useRef<HTMLButtonElement>(null);

  return (
    <section className="gal-sec" data-gal="overlays">
      <h2>{t('gallery.sections.overlays')}</h2>
      <div className="gal-row">
        <div data-gal-example="menu">
          <Menu
            label={t('gallery.samples.open_menu')}
            items={[
              { id: 'one', label: t('appearance.preview.samples.tab_one'), run: () => setRan('one') },
              { id: 'two', label: t('appearance.preview.samples.tab_two'), run: () => setRan('two') },
            ]}
          />
        </div>
        <span className="meta" data-gal-menu-ran="">
          {ran}
        </span>
        <div data-gal-example="dialog">
          <Button variant="ghost" onClick={() => setDlgOpen(true)}>
            {t('gallery.samples.open_dialog')}
          </Button>
          <ConfirmDialog
            open={dlgOpen}
            title={t('gallery.samples.confirm_title')}
            body={t('gallery.samples.confirm_body')}
            confirmLabel={t('appearance.preview.samples.delete')}
            onConfirm={() => setRan('deleted')}
            onClose={() => setDlgOpen(false)}
          />
        </div>
        <div data-gal-example="popover">
          <span ref={popBtnRef as unknown as React.RefObject<HTMLSpanElement>}>
            <Button variant="ghost" onClick={() => setPopOpen((o) => !o)}>
              {t('gallery.samples.open_popover')}
            </Button>
          </span>
          <Popover
            open={popOpen}
            title={t('appearance.preview.samples.popover_title')}
            anchorRef={popBtnRef}
            form={false}
            onClose={() => setPopOpen(false)}
          >
            <p>{t('appearance.preview.samples.popover_body')}</p>
          </Popover>
        </div>
        <div data-gal-example="toast">
          <Button
            variant="ghost"
            onClick={() => notify(t('appearance.preview.samples.notice'), { kind: 'done' })}
          >
            {t('gallery.samples.show_toast')}
          </Button>
        </div>
      </div>
    </section>
  );
}
