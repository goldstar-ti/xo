// Settings, My data: download, import, delete entries and sign out. Port of the data section of views/settings.js.
import { useState } from 'react';
import { today } from '/js/core.js';
import * as store from '/js/store.js';
import { t } from '../xo/text';
import { Button, Dialog, Field, Input, Menu, notify } from '../ui';
import { Cleanup } from './Cleanup';
import { buildExportHtml } from './exportHtml';

function saveFile(content: string, type: string, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

/** Downloads the data as JSON and, unless only the backup is wanted, a readable page. */
export async function exportAll({ page = true }: { page?: boolean } = {}): Promise<void> {
  const data = await store.api('GET', '/api/export');
  saveFile(JSON.stringify(data, null, 2), 'application/json', `xo-export-${today()}.json`);
  if (page) saveFile(buildExportHtml(data), 'text/html', `xo-export-${today()}.html`);
}

interface Pending { items: { kind: string }[]; now: number }

/** Picks a file, checks it, then returns what the import dialog needs; null when the file is not an XO export. */
function pickImport(onPicked: (p: Pending) => void) {
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.json,application/json';
  file.hidden = true;
  file.addEventListener('change', async () => {
    const f = file.files && file.files[0];
    file.remove();
    if (!f) return;
    let data: { app?: string; items?: { kind: string }[] } | null = null;
    try { data = JSON.parse(await f.text()); } catch { /* not JSON */ }
    if (!data || data.app !== 'xo' || !Array.isArray(data.items)) { notify(t('settings.data.import_bad'), { kind: 'bad' }); return; }
    try {
      const now = (await store.api('GET', '/api/export')).items.filter((i: { deleted?: boolean }) => !i.deleted).length;
      onPicked({ items: data.items, now });
    } catch (err) { notify((err as Error).message, { kind: 'bad' }); }
  });
  document.body.append(file);
  file.click();
}

function ImportDialog({ pending, onClose }: { pending: Pending; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async (mode: 'merge' | 'replace') => {
    setBusy(true);
    try {
      notify(t('settings.data.import_backup'));
      await exportAll({ page: false });
      const r = await store.api('POST', '/api/import', { mode, items: pending.items });
      await store.load();
      await store.resyncReminders([...new Set(pending.items.map((i) => i.kind))]);
      onClose();
      notify(t('settings.data.import_done', { added: r.added, replaced: r.replaced, removed: r.removed }));
    } catch (err) {
      setBusy(false);
      notify(t('settings.data.import_failed', { error: (err as Error).message }), { kind: 'bad' });
    }
  };
  return (
    <Dialog open title={t('settings.data.import_heading')} onClose={onClose}>
      <div className="sheet-body">
        <p>{t('settings.data.import_counts', { file: pending.items.length, now: pending.now })}</p>
        <div className="opt">
          <Button id="import-merge" variant="primary" disabled={busy} onClick={() => { void go('merge'); }}>{t('settings.data.import_merge')}</Button>
          <p className="hint">{t('settings.data.import_merge_hint')}</p>
        </div>
        <div className="opt">
          <Field label={t('settings.data.import_type')} htmlFor="import-type" hint={t('settings.data.import_replace_hint')}>
            <Input
              id="import-type"
              aria-label={t('settings.data.import_type')}
              placeholder={t('settings.data.import_type')}
              autoComplete="off"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </Field>
          <Button id="import-replace" variant="danger" disabled={busy || typed !== 'REPLACE'} onClick={() => { void go('replace'); }}>
            {t('settings.data.import_replace')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** The My data section. */
export function Data() {
  const [pending, setPending] = useState<Pending | null>(null);
  const [cleaning, setCleaning] = useState(false);
  return (
    <section>
      <h2>{t('settings.data.heading')}</h2>
      <p className="note">{t('settings.data.note')}</p>
      <div className="row">
        <Menu
          label={t('settings.data.actions')}
          items={[
            { label: t('settings.data.download'), icon: 'tabler/download', run: () => { exportAll().catch((err: Error) => notify(err.message, { kind: 'bad' })); } },
            { label: t('settings.data.import'), icon: 'tabler/upload', run: () => pickImport(setPending) },
            { label: t('settings.data.review'), icon: 'tabler/trash', run: () => setCleaning(true) },
            { label: t('settings.data.sign_out'), icon: 'tabler/logout', run: () => window.dispatchEvent(new Event('xo:sign-out')) },
          ]}
        />
      </div>
      <p className="hint">{t('settings.data.hint')}</p>
      <p className="hint">{t('settings.data.download_hint')}</p>
      {pending ? <ImportDialog pending={pending} onClose={() => setPending(null)} /> : null}
      {cleaning ? <Cleanup onClose={() => setCleaning(false)} download={() => exportAll()} /> : null}
    </section>
  );
}
