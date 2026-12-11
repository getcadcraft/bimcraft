/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tekla-open-ui.js — 0.14 CVT.2: a Tekla Structures model folder, opened with the same Open a folder (or drop) as any folder. A panel
 * above the folder report converts it in this browser (convert/tekla.js, cvt-tekla.wasm in a worker): open the IFC in BimCraft, or save
 * the IFC or STEP file. The model is never uploaded; the only thing fetched is the converter itself.
 */
import { teklaDb, unpackedBytes, stepRisk, runTekla, MEASURED } from './convert/tekla.js';
import { canConvert } from './convert/flags.js';
import { openCue } from './convert/cue.js';
import { lossesText } from './tekla-notes.js';
import { el } from './ui-util.js';

/** → the folder's model, { db, name, files, dbBytes }, or null when it is not a Tekla model folder. */
export async function teklaFolder(picked) {
  const db = teklaDb(picked.files);
  if (!db) return null;
  const dbBytes = await unpackedBytes(db.file).catch(() => null);
  if (dbBytes === null) return null;   // a .db1 that is not packed the way Tekla packs it
  return { db, name: db.file.name.replace(/\.db1$/i, ''), files: picked.files, dbBytes };
}

const ask = (t, text) => new Promise((done) => {
  const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-tk-mem', 'data-tekla-warn': '' },
    el('form', { method: 'dialog' },
      el('h2', { className: 'bc-h', id: 'bc-tk-mem' }, t('tekla.warn.title')),
      ...text.map((x) => el('p', {}, x)),
      el('p', { className: 'bc-lib-actions' },
        el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-tekla-warn-go': '' }, t('tekla.warn.go')),
        el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('dialog.cancel')))));
  dlg.addEventListener('close', () => { const ok = dlg.returnValue === 'ok'; dlg.remove(); done(ok); });
  document.body.append(dlg);
  dlg.showModal();
});

/** The panel for one model folder; kept with the folder, so it comes back with its last result. */
export function teklaPanel(model, { t, status, guard, keepEdits, openIfc, download }) {
  const select = (name, label, options) => el('label', { className: 'bc-tekla-schema' }, el('span', {}, label),
    el('select', { className: 'form-select form-select-sm', name }, ...options.map(([v, text]) => el('option', { value: v }, text))));
  const ifcSchema = select('ifc-schema', t('tekla.schema.ifc'), [['ifc2x3', 'IFC2x3'], ['ifc4', 'IFC4']]);   // i18n-ignore: schema names
  const stepSchema = select('step-schema', t('tekla.schema.step'), [['ap214', 'AP214'], ['ap242', 'AP242']]);   // i18n-ignore: schema names
  const button = (what, key, primary) => el('button', { type: 'button', className: (primary ? 'btn-plot' : 'btn-line') + ' btn-sm-cc', ['data-tekla-' + what]: '' }, t(key));
  const bOpen = button('open', 'tekla.open', true), bIfc = button('ifc', 'tekla.save.ifc'), bStep = button('step', 'tekla.save.step');
  const bCancel = button('cancel', 'dialog.cancel');
  bCancel.hidden = true;
  const progress = el('p', { className: 'bc-note', role: 'status', 'data-tekla-progress': '' });
  const result = el('div', { 'data-tekla-result': '' });
  let running = null;

  const say = (text, bad = false) => { progress.textContent = text; status(text, bad); };
  const busy = (on) => { for (const b of [bOpen, bIfc, bStep]) b.disabled = on; bCancel.hidden = !on; };

  function showResult(out, to, seconds) {
    const m = /^IFC: (\d+) parts \((\d+) without a body\), (\d+) openings, (\d+) assemblies, (\d+) bolt groups \((\d+) of holes only/.exec(out.summary[0] || '');   // i18n-ignore: the converter's own line
    const facts = to === 'step'
      ? t('tekla.result.step', { written: out.counts.written, parts: out.counts.parts, holes: out.counts.holes })
      : m ? t('tekla.result.ifc', { parts: m[1], nobody: m[2], openings: m[3], assemblies: m[4], bolts: m[5], holesonly: m[6] }) : out.summary.join(' ');
    const lines = [facts, t('tekla.result.read', { n: out.read, total: model.files.length, s: seconds })];
    result.replaceChildren(...lines.map((x) => el('p', {}, x)));
  }

  /** One conversion → { bytes, name }, or null when cancelled or not wanted. With `keep`, → { …, cue } still up for what the app does next. */
  async function convert(to, { keep = false } = {}) {
    const schema = (to === 'ifc' ? ifcSchema : stepSchema).querySelector('select').value;
    const name = model.name + (to === 'ifc' ? '.ifc' : '.stp');
    result.replaceChildren();
    busy(true);
    const t0 = performance.now();
    const cue = openCue({ t, kind: 'tekla', onCancel: () => running?.cancel() });
    let held = false;
    try {
      say(t('tekla.progress.start'));
      running = runTekla(model.files, { to, schema, file_name: name, timestamp: new Date().toISOString().slice(0, 19) }, {
        onProgress: (p) => {
          if (p.stage === 'read' && p.done !== p.total && p.done % 25 !== 0) return;
          cue.progress({ ...p, to });
        },
      });
      const out = await running.done;
      const seconds = ((performance.now() - t0) / 1000).toFixed(1);
      showResult(out, to, seconds);
      say(t('tekla.progress.done', { name, mb: (out.bytes.length / 1e6).toFixed(1), s: seconds }));
      held = keep;
      return { bytes: out.bytes, name, cue };
    } catch (e) {
      if (e.cancelled) { say(t('tekla.progress.cancelled')); return null; }
      say(e.trap ? t(to === 'step' ? 'tekla.err.memory.step' : 'tekla.err.memory') : t('tekla.err', { why: e.message }), true);
      return null;
    } finally { running = null; busy(false); if (!held) cue.close(); }
  }

  bCancel.addEventListener('click', () => running?.cancel());   // the cue has the same Cancel
  bOpen.addEventListener('click', () => guard(async () => {
    if (await keepEdits()) return;
    const r = await convert('ifc', { keep: true });
    if (!r) return;
    try {
      r.cue.progress({ phase: 'build' });
      await r.cue.paint();
      const file = new File([r.bytes], r.name, { type: 'application/x-step' });   // i18n-ignore: a file type
      await openIfc(r.bytes, file, model.db.path, { transfer: true });
    } finally { r.cue.close(); }
    status(t('tekla.opened', { name: r.name }), false, true);
  }));
  bIfc.addEventListener('click', () => guard(async () => {
    const r = await convert('ifc');
    if (r) download(new Blob([r.bytes], { type: 'application/x-step' }), r.name, 'application/x-step');
  }));
  bStep.addEventListener('click', () => guard(async () => {
    const risk = stepRisk(model.dbBytes);
    if (risk) {
      const text = [];
      if (risk !== 'small-device') text.push(t('tekla.warn.large', { mb: Math.round(model.dbBytes / 1e6) }));
      if (risk !== 'large') text.push(t('tekla.warn.device'));
      text.push(t('tekla.warn.measured', { db1: MEASURED[0].db, mem1: MEASURED[0].memory, db2: MEASURED[1].db, mem2: MEASURED[1].memory }));
      if (!(await ask(t, text))) return;
    }
    const r = await convert('step');
    if (r) download(new Blob([r.bytes], { type: 'application/step' }), r.name, 'application/step');
  }));
  bStep.hidden = !canConvert('tekla', 'step');
  bOpen.hidden = bIfc.hidden = !canConvert('tekla', 'ifc');

  return el('section', { className: 'bc-tekla', 'data-tekla': '', 'aria-labelledby': 'bc-tekla-h' },
    el('h2', { className: 'bc-h', id: 'bc-tekla-h' }, t('tekla.title')),
    el('p', {}, t('tekla.lede', { name: model.db.file.name })),
    el('p', { className: 'bc-note' }, t('tekla.private')),
    el('p', { className: 'bc-tekla-row' }, ifcSchema, bOpen, bIfc),
    el('p', { className: 'bc-tekla-row' }, stepSchema, bStep, bCancel),
    progress, result,
    el('details', { open: true, 'data-tekla-losses': '' }, el('summary', {}, t('tekla.losses.title')),
      el('ul', {}, ...lossesText(t).map((x) => el('li', {}, x)))),
    el('p', { className: 'bc-note' }, t('tekla.tried')));
}
