/* SPDX-License-Identifier: Apache-2.0 */
/**
 * analysis-aster-ui.js — BimCraft's "Code_Aster case (.zip)" beside the frame analysis exports: the analytical frame model (made from
 * the beams, or read from the file's IFC structural analysis records) written by frame/frame-aster.js into one zip, then a window
 * saying what the case holds and what was left out. Nothing is run here: the solver is a separate program the person installs.
 *
 *   asterExport({ frame, readerLeftOut, fileName, download }) → the case { name, files, report } (also shown in a dialog)
 */
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { zipStored } from './print3d.js';
import { asterFrameCase } from './frame/frame-aster.js';

/** Members and elements the model builder did not put in the analytical model, one line a reason. */
function builderLeft(frame) {
  const by = new Map();
  for (const x of frame.skipped || []) { const why = String(x.why || 'other'); by.set(why, (by.get(why) || 0) + 1); }
  const out = [...by].map(([why, n]) => ({ what: 'element', why: 'element not put in the analytical model (' + why + ')', n }));
  if (frame.leftOut?.length) out.push({ what: 'by-you', why: 'member you left out of the analysis', n: frame.leftOut.length });
  return out;
}

export function asterExport({ frame, readerLeftOut = [], fileName, download }) {
  const c = asterFrameCase(frame.model, { name: fileName, readerLeftOut, alsoLeft: builderLeft(frame) });
  const zipName = c.name + '-code-aster.zip';
  download(zipName, zipStored(c.files.map((f) => ({ name: f.name, data: f.text }))), 'application/zip');
  report(c, zipName);
  return c;
}

function report(c, zipName) {
  document.querySelector('dialog[data-aster-report]')?.remove();
  const n = c.report.counts, left = c.report.leftOut;
  const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-aster-h', 'data-aster-report': '' },
    el('h2', { className: 'bc-h', id: 'bc-aster-h' }, t('aster.title')),
    el('p', {}, t('aster.saved', { file: zipName })),
    el('p', { 'data-aster-counts': '' }, t('aster.counts', { nodes: n.nodes, beams: n.beams, plates: n.plates, springs: n.springs, releases: n.releases, floors: n.floors, cases: n.cases, combos: n.combos })),
    el('p', { className: 'bc-note' }, t('aster.not-run')),
    el('h3', {}, t('aster.left-h')),
    left.length
      ? el('ul', { className: 'bc-sub', 'data-aster-left': '' }, ...left.map((l) => el('li', { 'data-aster-what': l.what }, t('aster.left.' + l.what, { n: l.n }), l.what === 'ifc-reader' || l.what === 'element' || l.what === 'load-kind' ? ' ' + l.why.replace(/^[^(:]*[(:]\s*/, '').replace(/\)$/, '') : '')))
      : el('p', { 'data-aster-left': '' }, t('aster.left-none')),
    el('p', { className: 'bc-note' }, t('aster.left-readme')),
    el('form', { method: 'dialog', className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'close', 'data-aster-close': '' }, t('dialog.close'))));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
