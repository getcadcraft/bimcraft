/* SPDX-License-Identifier: Apache-2.0 */
/**
 * delete-guard-ui.js — "are you sure" before an add-on's thing is deleted (0.12.1 DOME.27). plan-group-hook.js `deleteGuard(guids)` says when something has to be said (the Dome
 * generator's stem wall); this asks, in a dialog (never the browser's confirm), and says the answer.
 *
 *   askFirst({ title, lines: [text…], yes }) → Promise<boolean>   Enter or the "Keep it" button keep it; Escape keeps it; only the red button deletes.
 */
import { t } from './i18n.js';

export function askFirst({ title, lines = [], yes }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'bc-dialog'; dlg.setAttribute('data-delete-guard', ''); dlg.setAttribute('aria-labelledby', 'bc-delete-guard-h');
    const form = document.createElement('form'); form.method = 'dialog';
    const h = document.createElement('h2'); h.className = 'bc-h'; h.id = 'bc-delete-guard-h'; h.textContent = title;
    form.append(h);
    for (const line of lines) { const p = document.createElement('p'); p.textContent = line; form.append(p); }
    const row = document.createElement('p'); row.className = 'bc-lib-actions';
    const mk = (value, label, cls, attr) => { const b = document.createElement('button'); b.type = 'submit'; b.value = value; b.className = cls + ' btn-sm-cc'; b.textContent = label; b.setAttribute(attr, ''); return b; };
    const keep = mk('keep', t('model.delguard.keep'), 'btn-plot', 'data-delete-guard-keep'), del = mk('delete', yes || t('model.delguard.yes'), 'btn-line btn-danger', 'data-delete-guard-yes');
    row.append(keep, del); form.append(row); dlg.append(form);
    let answer = false;
    form.addEventListener('submit', (e) => { answer = e.submitter && e.submitter.value === 'delete'; });
    dlg.addEventListener('close', () => { dlg.remove(); resolve(answer); });
    dlg.addEventListener('keydown', (e) => e.stopPropagation());   // the app's one-letter commands stay out while the question is open
    document.body.append(dlg);
    dlg.showModal();
    keep.focus();
  });
}
