/* SPDX-License-Identifier: Apache-2.0 */
/**
 * gbxml-ui.js — Save as gbXML (MW.1360): gbxml-write.js writes the open model, the export review (export-review-flow.js) saves those bytes,
 * then a dialog says what went in and what was left out. Imported on first use by render-export-ui.js.
 *   exportGbxml(ctx, status, cur) — ctx = bimcraft.js's, cur() = the model the pane works on
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { busy } from './app-busy.js';
import { gbxmlFromModel } from './gbxml-write.js';
import { ENERGY } from './energy-bim-ui.js';

const KINDS = ['ExteriorWall', 'InteriorWall', 'Roof', 'InteriorFloor', 'Ceiling', 'SlabOnGrade', 'UndergroundWall', 'RaisedFloor', 'Shade', 'Air'];

/** The conductivities typed on the Energy tab (this browser's). */
function typedLambdas() {
  if (ENERGY.inputs) return ENERGY.lambdas;
  try { return JSON.parse(localStorage.getItem('bimcraft.energy') || 'null')?.lambdas || {}; } catch { return {}; }
}

export function reportLines(r) {
  const list = (names) => names.slice(0, 12).join(', ') + (names.length > 12 ? ', …' : '');
  const lines = [t('gbxmlout.rep.spaces', { n: r.spaces })];
  lines.push(t('gbxmlout.rep.surfaces', { list: KINDS.filter((k) => r.surfaces[k]).map((k) => t('gbxmlout.kind.' + k.toLowerCase()) + ' ' + r.surfaces[k]).join(', ') }));
  lines.push(t('gbxmlout.rep.openings', { n: r.openings }));
  if (r.skipped.length) lines.push(t('gbxmlout.rep.skipped', { n: r.skipped.length, list: list(r.skipped) }));
  if (r.unplaced.length) lines.push(t('gbxmlout.rep.unplaced', { n: r.unplaced.length, list: list(r.unplaced) }));
  lines.push(t('gbxmlout.rep.unroomed', { n: r.unroomed }));
  lines.push(t('gbxmlout.rep.nocons', { n: r.noConstruction }));
  if (r.typical) lines.push(t('gbxmlout.rep.typical', { n: r.typical }));
  if (r.curved) lines.push(t('gbxmlout.rep.curved', { n: r.curved }));
  return lines;
}

function showReport(name, r) {
  const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-gbxml-h', 'data-gbxml-report': '' },
    el('form', { method: 'dialog' },
      el('h2', { className: 'bc-h', id: 'bc-gbxml-h' }, t('gbxmlout.rep.title', { name })),
      el('ul', {}, ...reportLines(r).map((x) => el('li', {}, x))),
      el('p', { className: 'bc-lib-actions' }, el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', 'data-gbxml-close': '' }, t('gbxmlout.rep.close')))));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

const painted = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));

export async function exportGbxml(ctx, status, cur) {
  const { ST } = ctx, ed = ST.mode === 'ifc' ? ST.editor : null, ent = cur();
  if (!ed || !ent) { status(t('gbxmlout.none'), true); return null; }
  try {
    const name = (ST.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, '');
    // the writer runs on this thread: the card is painted first, then the work
    const out = await busy({ title: t('gbxmlout.making'), delayMs: 0, stop: false }, async () => {
      await painted();
      return gbxmlFromModel(ed.W, ed.api, ed.mid, { lambdas: typedLambdas(), name });
    });
    if (!out.ok) { status(t(out.key), true); return null; }
    const file = name + '.xml', bytes = new TextEncoder().encode(out.text), r = out.report;
    const report = { format: 'gbXML', version: '6.01', units: 'm', up: 'Z', objects: r.spaces + Object.values(r.surfaces).reduce((s, n) => s + n, 0) + r.openings };
    const { reviewFlow } = await import('./export-review-flow.js');
    const res = await reviewFlow({ format: 'gbxml', name: file, mime: 'application/xml', bytes, report, models: ctx.models, viewer: ST.viewer, settings: ctx.settings, saveSettings: ctx.saveSettings, fileHost: ctx.fileHost, status, spaces: true, isOut: null, writesHidden: true, doneText: t('gbxmlout.done', { name: file }) });
    ST.exportLast = { file, report: r, bytes: bytes.length, review: res };
    if (res === 'skipped' || res === 'download') showReport(file, r);
    return res;
  } catch (err) {
    status(t('gbxmlout.failed', { why: String(err.message || err) }), true);
    return null;
  }
}
