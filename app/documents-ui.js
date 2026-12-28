/* SPDX-License-Identifier: Apache-2.0 */
/**
 * documents-ui.js: bimcraft.js's 3 bindings for this topic, moved out of init() unchanged (0.11 PERF.71 round two, perf-finish-11 bimcraft; no behaviour change).
 * mountDocumentsPanel(ctx) is called once by init(); ctx carries what the closure shared with this code: values by name, and
 * accessors for the variables init() assigns (read and written as ctx.<name>, exactly as the closure's own variable was).
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { stampIfc } from './checksum/checksum.js';

export function mountDocumentsPanel(ctx) {
  const { ST, ui, status, guard, renderChanges, open, fileHost, root } = ctx;

  async function openVault() {
    if (!ST.vaultUi) {
      const { installBimDocuments } = await import('./documents-revnew.js');   // MW.1715: the vault panel, with New project from this revision
      const { vaultFacts } = await import('./vault-facts.js');   // 0.16 MW.1310: the sheets of a file, for the file list
      ST.vaultUi = installBimDocuments({
        tabs: ST.tabs, guard,
        stage: root.querySelector('.bc-stage'), el, t, print: (m) => status(m), focusCommandLine: () => {}, fileHost, kinds: ['ifc'],
        facts: vaultFacts,
        openFile: (f) => guard(() => open(f)),
        currentFile: () => (ST.editor ? { bytes: stampIfc(ST.editor.save()) } : { wrong: true }),   // MW.1726: the vault keeps the stamped bytes
        getRef: () => ST.vaultRef, setRef: (r) => { ST.vaultRef = r && { ...r, tag: ST.modelTag }; },   // 0.15: which open model it is (revisions-ui.js)
        afterCheckin: () => { ST.editor.markSaved(); renderChanges(); },   // MW.531: checked in = saved; undo is kept
        saveBlob: (name, text, mime) => fileHost.download(new Blob([text], { type: mime }), name, mime),
      });
    }
    await ST.vaultUi.open();
  }

  function section(title, rows) {
    const shown = rows.filter(([, v]) => v !== null && v !== undefined && v !== '');
    if (!shown.length) return null;
    return el('section', { className: 'bc-card-sec' }, el('h2', {}, title),
      el('table', {}, el('tbody', {}, ...shown.map(([k, v]) => el('tr', {}, el('th', { scope: 'row' }, k), el('td', {}, String(v)))))));
  }

  function clearBlankNote() {
    if (ST.blankNote && ui.status.textContent === ST.blankNote) status('');
    ST.blankNote = '';
  }

  return { openVault, section, clearBlankNote };
}
