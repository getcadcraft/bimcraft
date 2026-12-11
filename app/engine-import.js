/* SPDX-License-Identifier: Apache-2.0 */
/**
 * engine-import.js — 0.14 CVT.1: Open through the conversion engine (lib/convert, synced to ./convert/) for the part CAD formats BimCraft
 * has no reader of its own for. The engine (in a Worker, one wasm per format from the CDN) hands the file over as STEP, and BimCraft's
 * own STEP open (step-ifc.js: each solid a proxy element of a small IFC) takes it from there. Afterwards the report says what was lost.
 */
import { toStep, reportNotes, lossReport, modulesOfName } from './convert/host.js';
import { openCue } from './convert/cue.js';
import { rememberSource, findSource, saveIfc } from './convert/ifc-out.js';
import { t as tr } from './i18n.js';
import { el } from './ui-util.js';

/**
 * → { got, read, step, cue } (step = a File of the engine's STEP); throws an Error with words for the person (or `cancelled`). The cue
 * stays up, saying "building the shapes": the caller closes it once the model is open.
 */
export async function readViaEngine(file, { t }) {
  const cue = openCue({ t, module: modulesOfName(file.name)[0] });
  try {
    const r = await read1(file, t, cue);
    return { ...r, cue };
  } catch (e) { cue.close(); throw e; }
}

async function read1(file, t, cue) {
  const words = (msg) => Object.assign(new Error(msg), { userFacing: true });
  let got;
  try { got = await toStep(file, { onProgress: cue.progress, signal: cue.signal }); } catch (e) {
    if (e.code === 'too_big') throw words(t('convert.err.too_big', e.vars));
    if (e.code === 'unknown_asm') throw words(t('convert.err.asm_unknown', e.vars));
    if (e.code === 'refused') throw words(t('convert.err.refused', e.vars));
    throw e;
  }
  await cue.paint();
  const { readStep } = await import('./step/read.js');
  const counts = got.summary.counts || {};
  let read = null;
  try { read = readStep(got.stepBytes); } catch { read = null; }
  if (!read || !read.solids.length) throw words(t('convert.err.none', { name: got.label, bodies: counts.bodies || 0, faces: counts.faces || 0 }));
  const step = new File([got.stepBytes], file.name.replace(/(\.(prt|asm))?\.[^.]+$/i, '') + '.step', { type: 'application/x-step' });   // i18n-ignore: a file name
  return { got, read, step };
}

export function showReport(file, { got, read }, { t, download }) {   // download(name, content, type): BimCraft's order
  const lines = reportNotes(got, read).map(([key, vars]) => t('convert.report.' + key, vars));
  const dlg = el('dialog', { className: 'bc-dialog', 'data-convert-report': got.module },
    el('form', { method: 'dialog' },
      el('h2', { className: 'bc-h' }, t('convert.report.title', { file: file.name })),
      el('ul', {}, ...lines.map((x) => el('li', {}, x))),
      el('p', { className: 'bc-lib-actions' },
        el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'save' }, t('convert.report.save')),
        el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'close' }, t('dialog.close')))));
  dlg.addEventListener('close', () => {
    if (dlg.returnValue === 'save') download(file.name.replace(/\.[^.]+$/, '') + ' - conversion report.txt', lossReport(file.name, got.module, got.summary, ['', ...lines]), 'text/plain');   // i18n-ignore: a file name
    dlg.remove();
  });
  document.body.append(dlg);
  dlg.showModal();
}

/** Export > IFC from the opened file: `tag` is the open model's (a new one per open). */
export const keepSource = (file, got, tag) => rememberSource(file, got.module, tag);

/** The engine's own model of the CAD file as IFC 4 (exact faces where it can), not the triangles BimCraft holds. */
export async function exportEngineIfc({ ST, status, download }) {
  const source = findSource((s) => s.key === ST.active?.tag);
  if (!source) { status(tr('convert.ifc.none')); return; }
  let done;
  try { done = await saveIfc(source, { t: tr, download: (bytes, name, type) => download(name, new Blob([bytes], { type }), type) }); } catch (e) { status(String((e && e.message) || e)); return; }
  if (!done) { status(tr('convert.cue.stopped')); return; }
  status(tr('convert.ifc.title', { file: done.file }));
  const dlg = el('dialog', { className: 'bc-dialog', 'data-engine-ifc-report': source.module },
    el('form', { method: 'dialog' },
      el('h2', { className: 'bc-h' }, tr('convert.ifc.title', { file: done.file })),
      el('ul', {}, ...done.lines.map((x) => el('li', {}, x))),
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-plot btn-sm-cc' }, tr('dialog.close')))));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
