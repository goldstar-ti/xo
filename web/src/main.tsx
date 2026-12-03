import { createRoot } from 'react-dom/client';
import { loadText } from '/js/text.js';
import * as store from '/js/store.js';
import '/js/modules.js'; // sets the reminder gate, so a save from XOR sends the same reminders as the current app
import { App, type Boot } from './App';

await loadText();
let boot: Boot = 'failed';
try {
  const status = await store.api('GET', '/api/auth/status');
  if (status.signed_in) {
    await store.load();
    boot = 'ready';
  } else {
    boot = 'signed-out';
  }
} catch {
  boot = 'failed';
}
createRoot(document.getElementById('app')!).render(<App boot={boot} />);
