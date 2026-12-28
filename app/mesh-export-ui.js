/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mesh-export-ui.js — Export › OBJ and Export › STL (MW.668), Export › U3D and Export › 3D PDF (MW.1681): the choice dialog, then mesh-export-bim.js writes, then the
 * export review (export-review-flow.js) saves the very bytes that were written. Imported on first use by render-export-ui.js.
 *
 *   exportMesh(ctx, format 'obj' | 'stl' | 'u3d' | 'pdf3d', status) — ctx = bimcraft.js's (ST, models, settings, saveSettings, fileHost)
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';
import { isMetric } from './model-units.js';
import { gatherMesh, objZip, stlFile } from './mesh-export-bim.js';
import { UP } from './u3d-pdf-strings.js';

const HIDDEN = 0;
let last = { scope: 'view', unit: 'm', up: 'y', scale: '1', paper: '', orient: 'landscape', onopen: false };   // the choices of this visit

/** "200", "1:200" or "1 / 200" → 200; anything else → null. */
export function readScale(text) {
  const m = /^\s*(?:1\s*[:/]\s*)?(\d+(?:[.,]\d+)?)\s*$/.exec(String(text));
  const v = m ? Number(m[1].replace(',', '.')) : NaN;
  return v > 0 && Number.isFinite(v) ? v : null;
}

function askChoices(format, picked, metric = true) {
  return new Promise((done) => {
    const option = (value, label, on) => el('option', { value, selected: on, disabled: value === 'selection' && !picked }, label);
    const scope = picked && last.scope === 'selection' ? 'selection' : last.scope === 'all' ? 'all' : 'view';
    const field = (label, control) => el('p', {}, el('label', {}, label + ' ', control));
    const select = (name, rows, now) => el('select', { name, className: 'field-cc', ['data-mesh-' + name]: '' }, ...rows.map(([v, l]) => option(v, l, v === now)));
    const scale = el('input', { type: 'text', name: 'scale', className: 'field-cc', inputMode: 'decimal', size: 8, value: last.scale, 'data-mesh-scale': '' });
    const bad = el('p', { className: 'shell-hint-text', role: 'alert', hidden: true }, t('mesh.scale.bad'));
    const u3d = format === 'u3d' || format === 'pdf3d', W = u3d ? UP : t;
    const onopen = el('input', { type: 'checkbox', name: 'onopen', checked: last.onopen, 'data-mesh-onopen': '' });
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-mesh-h', 'data-mesh-dialog': format },
      el('form', { method: 'dialog' },
        el('h2', { className: 'bc-h', id: 'bc-mesh-h' }, W('mesh.dialog.' + format)),
        el('p', {}, W('mesh.dialog.' + format + '.note')),
        field(t('mesh.dialog.scope'), select('scope', [['all', t('mesh.scope.all')], ['view', t('mesh.scope.view')], ['selection', t('mesh.scope.selection', { n: picked })]], scope)),
        ...(format === 'obj'
          ? [field(t('mesh.dialog.unit'), select('unit', [['m', t('mesh.unit.m')], ['mm', t('mesh.unit.mm')]], last.unit)),
            field(t('mesh.dialog.up'), select('up', [['y', t('mesh.up.y')], ['z', t('mesh.up.z')]], last.up))]
          : format === 'stl' ? [field(t('mesh.dialog.scale'), scale), bad]
            : format === 'pdf3d' ? [field(UP('u3dpdf.paper'), select('paper', ['letter', 'a4', 'tabloid', 'a3'].map((v) => [v, UP('u3dpdf.paper.' + v)]), last.paper || (metric ? 'a4' : 'letter'))),
              field(UP('u3dpdf.orient'), select('orient', [['landscape', UP('u3dpdf.orient.landscape')], ['portrait', UP('u3dpdf.orient.portrait')]], last.orient)),
              el('p', {}, el('label', {}, onopen, ' ' + UP('u3dpdf.onopen')))]
              : []),
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'export', 'data-mesh-go': '' }, t('mesh.dialog.export')),
          el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel', formNoValidate: true }, t('dialog.cancel')))));
    dlg.querySelector('form').addEventListener('submit', (ev) => {
      if (format === 'stl' && ev.submitter?.value === 'export' && readScale(scale.value) === null) { ev.preventDefault(); bad.hidden = false; scale.focus(); }
    });
    dlg.addEventListener('close', () => {
      dlg.remove();
      if (dlg.returnValue !== 'export') { done(null); return; }
      const v = (name) => dlg.querySelector('[name="' + name + '"]')?.value;
      last = { scope: v('scope'), unit: v('unit') ?? last.unit, up: v('up') ?? last.up, scale: v('scale') ?? last.scale, paper: v('paper') ?? last.paper, orient: v('orient') ?? last.orient, onopen: format === 'pdf3d' ? onopen.checked : last.onopen };
      done(last);
    });
    document.body.append(dlg);
    dlg.showModal();
  });
}

export async function exportMesh(ctx, format, status) {
  const { ST } = ctx, viewer = ST.viewer, models = ctx.models;
  const FORMAT = format === 'pdf3d' ? '3D PDF' : format.toUpperCase();   // i18n-ignore: file format words
  if (!viewer || ST.mode !== 'ifc' || !models.some((m) => m.visible !== false)) { status(t('mesh.none'), true); return null; }
  ST.modelUi?.need3d();
  const picked = new Set(viewer.selection || []);
  const choice = await askChoices(format, picked.size, isMetric(ST.units));
  if (!choice) return null;
  status(t('mesh.making', { format: FORMAT }));
  try {
    const shownKeys = viewer.shownKeys();
    const isOut = choice.scope === 'selection' ? (key) => (picked.has(key) ? null : 'unpicked')
      : choice.scope === 'view' ? (key) => (viewer.vis.state(key) === HIDDEN ? 'hidden' : shownKeys.has(key) ? null : 'level')
        : () => null;
    const { elements, report } = await gatherMesh(models, {
      matrixOf: (mi) => viewer.modelMatrix(mi), isOut,
      progress: (d, n) => status(t('dae.progress', { done: d.toLocaleString(), total: n.toLocaleString() })),
    });
    if (!elements.length) { status(t('mesh.empty'), true); return null; }
    const base = (ST.ifcName || 'model').replace(/\.(?:ifc|rvt|rfa|rte)$/i, '');
    let bytes, name, mime, doneText, meta;
    if (format === 'u3d' || format === 'pdf3d') {   // MW.1681: u3d-export-bim.js (writer, still picture, views, page)
      const M = await import('./u3d-export-bim.js');
      const out = format === 'u3d' ? M.u3dExport(elements, { base }) : await M.pdf3dExport(elements, { base, ctx, lift: report.lift, paper: choice.paper || (isMetric(ST.units) ? 'a4' : 'letter'), portrait: choice.orient === 'portrait', onOpen: choice.onopen });
      ({ bytes, name, mime, doneText, meta } = out);
    } else if (format === 'obj') {
      const out = objZip(elements, { base, unit: choice.unit, up: choice.up });
      bytes = out.bytes; name = base + '-obj.zip'; mime = 'application/zip';
      meta = { format: 'OBJ', version: 'with MTL, zipped', units: choice.unit, up: choice.up.toUpperCase(), materials: out.materials, meshes: elements.length };   // i18n-ignore: file format words
      doneText = t('obj.done', { name, n: report.elements, mats: out.materials, tris: report.triangles.toLocaleString() });
    } else {
      const out = stlFile(elements, { scale: readScale(choice.scale) });
      bytes = out.bytes; name = base + (out.scale === 1 ? '' : '-1-' + out.scale) + '.stl'; mime = 'model/stl';
      meta = { format: 'STL', version: 'binary', units: 'mm', up: 'Z', meshes: 1 };
      const mm = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });
      doneText = t('stl.done', { name, tris: out.triangles.toLocaleString(), x: mm(out.size[0]), y: mm(out.size[1]), z: mm(out.size[2]), scale: out.scale });
    }
    const full = { ...meta, objects: report.elements, triangles: report.triangles };
    const { reviewFlow } = await import('./export-review-flow.js');   // MW.329: prepare, review, then download the same bytes
    const res = await reviewFlow({ format, name, mime, bytes, report: full, models, viewer, settings: ctx.settings, saveSettings: ctx.saveSettings, fileHost: ctx.fileHost, status, spaces: false, isOut, doneText });
    ST.exportLast = { file: name, report: full, bytes: bytes.length, review: res };
    return res;
  } catch (err) {
    if (err.code === 'too_big') status(t('mesh.too_big', { n: err.triangles.toLocaleString(), max: err.max.toLocaleString() }), true);
    else status(t('mesh.failed', { format: FORMAT, why: String(err.message || err) }), true);
    return null;
  }
}
