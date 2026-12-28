/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outside-shell-ui.js — the "Meant to stick out" box in an element's Properties (0.16 MW.1586), for beams, members, ceilings and floors.
 *   mountShellMark({ editor(), edit(op, label), status(text) }) → { decorate(container, ids) }
 */
import { el } from './ui-util.js';
import { ModelWriter } from './model-write.js';
import { isMeant, setMeant } from './outside-shell-read.js';
import { say } from './outside-words.js';

const CLASSES = ['IFCBEAM', 'IFCBEAMSTANDARDCASE', 'IFCMEMBER', 'IFCMEMBERSTANDARDCASE', 'IFCSLAB', 'IFCSLABSTANDARDCASE', 'IFCSLABELEMENTEDCASE', 'IFCCOVERING'];

export function mountShellMark({ editor, edit, status }) {
  function decorate(container, ids) {
    container.querySelector('[data-shell-mark]')?.remove();
    const ed = editor();
    if (!ed || !ids?.length) return;
    try {
      const w = new ModelWriter(ed.W, ed.api, ed.mid), codes = new Set(CLASSES.map((c) => ed.api.GetTypeCodeFromName(c)));
      const mine = ids.filter((id) => codes.has(ed.api.GetLine(ed.mid, id, false)?.type));
      if (!mine.length || mine.length !== ids.length) return;
      const marked = mine.filter((id) => isMeant(w, id)).length;
      const box = el('input', { type: 'checkbox', className: 'form-check-input', 'data-shell-mark-box': '' });
      box.checked = marked === mine.length; box.indeterminate = marked > 0 && marked < mine.length;
      box.addEventListener('change', () => {
        const guids = mine.map((id) => String(ed.api.GetLine(ed.mid, id, false).GlobalId?.value || ''));
        try { edit(setMeant(guids, box.checked), say('dc.shell.prop')); } catch (e) { console.error(e); status(String(e.message || e), true); }
      });
      const row = el('div', { 'data-shell-mark': '', className: 'my-2' }, el('label', { className: 'bc-check d-flex gap-2 align-items-center' }, box, el('span', {}, say('dc.shell.prop'))), el('small', { className: 'bc-muted d-block' }, say('dc.shell.prop.help')));
      const at = container.querySelector('.bc-prop-name, [data-pick-count]');
      if (at) at.after(row); else container.prepend(row);
    } catch (e) { console.error(e); }
  }
  return { decorate };
}
