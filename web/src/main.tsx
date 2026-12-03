import { createRoot } from 'react-dom/client';
import { loadText, t } from '/js/text.js';
import * as store from '/js/store.js';
import '/js/modules.js'; // sets the reminder gate, so a save from XOR sends the same reminders as the current app
import { App, type Boot } from './App';
import { afterSignIn, registerWorker } from './shell/session';

await loadText();
registerWorker();
let boot: Boot = 'failed';
let hasUser = true;
let message = '';
try {
  const status = await store.api('GET', '/api/auth/status');
  hasUser = !!status.has_user;
  if (status.signed_in) {
    try {
      await afterSignIn();
      boot = 'ready';
    } catch {
      message = t('app.r.start_failed');
    }
  } else {
    boot = 'signed-out';
  }
} catch {
  boot = 'failed';
}
createRoot(document.getElementById('app')!).render(<App boot={boot} hasUser={hasUser} message={message} />);
