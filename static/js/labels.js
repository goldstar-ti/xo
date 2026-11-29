// The question after typing a label that is not in a list: add it, keep it on this record only, or drop it.
import { openPopover } from './popover.js';
import { t } from './text.js';
import { button } from './ui.js';
import { h, openDialog } from './util.js';

/**
 * Asks "Add to the list?" beside a field.
 * name: the new text. anchor: the field's text box. listName: the list's name in words, such as "projects".
 * Resolves to 'add' (the caller stores it in the list), 'once' (keep it on this record only) or 'cancel' (drop it).
 */
export function askAddLabel(name, { anchor, listName } = {}) {
  return new Promise((resolve) => {
    let answer = 'cancel';
    let dlg;
    const pick = (a) => () => { answer = a; dlg.close(); };
    const body = h('div', { class: 'form' },
      h('p', {}, t('common.labels.ask', { name, list: listName })),
      h('div', { class: 'form-actions' },
        button(t('common.labels.cancel'), { onclick: pick('cancel'), 'data-answer': 'cancel' }),
        button(t('common.labels.once'), { onclick: pick('once'), 'data-answer': 'once' }),
        button(t('common.labels.add'), { variant: 'primary', onclick: pick('add'), 'data-answer': 'add' })));
    const title = t('common.labels.title');
    // A non-modal popover cannot be used while a modal form is open, so over one it is a modal sheet.
    if (anchor?.closest?.('dialog')?.matches(':modal')) {
      dlg = openDialog(title, body, { form: true });
      dlg.addEventListener('close', () => resolve(answer));
    } else {
      dlg = openPopover({ title, body, anchor, form: true, sizeKey: 'xo-pop-size:add-label', onClose: () => resolve(answer) });
    }
  });
}
