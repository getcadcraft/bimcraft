/* SPDX-License-Identifier: Apache-2.0 */
/**
 * copyas-ui.js (MW.1340): three choices of the Save a copy as list (ifc-pack-ui.js): JSON-LD (jsonld-write.js), CityJSON (cityjson-write.js) and 3D model .3dm (bim-3dm-out.js),
 * of all elements of the shown models or of the selection. The writers load when a format is chosen. The open IFC is not changed.
 */
import { t } from './i18n.js';
import { el } from './ui-util.js';

const FORMATS = ['jsonld', 'cityjson', '3dm'];
let last = { format: 'jsonld', scope: 'all', quantities: true, boxes: false, furniture: false };   // the choices of this visit

function ask(picked, format) {
  return new Promise((done) => {
    const scope = picked && last.scope === 'selection' ? 'selection' : 'all';
    if (format) last.format = format;
    const radio = (name, value, label, on, off = false) => el('label', { className: 'bc-dae-opt' }, el('input', { type: 'radio', name, value, checked: on, disabled: off, ['data-copyas-' + name]: value }), el('span', {}, label));
    const box = (key, label, on) => el('label', { className: 'bc-dae-opt' }, el('input', { type: 'checkbox', checked: on, ['data-copyas-' + key]: '' }), el('span', {}, label));
    const notes = FORMATS.map((f) => el('p', { className: 'bc-muted', 'data-copyas-note': f }, t('copyas.note.' + f)));
    const jsonld = el('fieldset', { 'data-copyas-group': 'jsonld' }, el('legend', {}, t('copyas.options')), box('quantities', t('copyas.quantities'), last.quantities), box('boxes', t('copyas.boxes'), last.boxes));
    const city = el('fieldset', { 'data-copyas-group': 'cityjson' }, el('legend', {}, t('copyas.options')), box('furniture', t('copyas.furniture'), last.furniture));
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-copyas-h', 'data-copyas-dialog': '' },
      el('form', { method: 'dialog' },
        el('h2', { className: 'bc-h', id: 'bc-copyas-h' }, t('copyas.title')),
        el('fieldset', {}, el('legend', {}, t('copyas.format')), ...FORMATS.map((f) => radio('format', f, t('copyas.format.' + f), f === last.format))),
        ...notes,
        el('fieldset', {}, el('legend', {}, t('copyas.scope')), radio('scope', 'all', t('copyas.scope.all'), scope === 'all'), radio('scope', 'selection', t('copyas.scope.selection', { n: picked }), scope === 'selection', !picked)),
        jsonld, city,
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'ok', 'data-copyas-ok': '' }, t('copyas.save')),
          el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('dialog.cancel')))));
    const q = (s) => dlg.querySelector(s);
    const sync = () => {
      const f = q('[data-copyas-format]:checked')?.value;
      for (const n of notes) n.hidden = n.getAttribute('data-copyas-note') !== f;
      jsonld.hidden = f !== 'jsonld';
      city.hidden = f !== 'cityjson';
    };
    dlg.addEventListener('change', sync);
    dlg.addEventListener('close', () => {
      dlg.remove();
      if (dlg.returnValue !== 'ok') return done(null);
      last = { format: q('[data-copyas-format]:checked')?.value || 'jsonld', scope: q('[data-copyas-scope]:checked')?.value || 'all', quantities: q('[data-copyas-quantities]').checked, boxes: q('[data-copyas-boxes]').checked, furniture: q('[data-copyas-furniture]').checked };
      done({ ...last });
    });
    document.body.append(dlg);
    sync();
    dlg.showModal();
  });
}

/** ctx: { ST, format, models, status(text, bad), download(name, data, type) } */
export async function saveCopyAs(ctx) {
  const { ST, status } = ctx;
  const shown = ctx.models.filter((m) => m.visible !== false);
  if (!ST.viewer || ST.mode !== 'ifc' || !shown.length) { status(t('copyas.none'), true); return; }
  const selected = new Set(ST.viewer.selection);
  const choice = await ask(selected.size, ctx.format);
  if (!choice) return;
  const picked = choice.scope === 'selection' ? selected : null;
  const base = (ST.ifcName || 'model').replace(/\.(?:ifc|ifczip|ifcxml|rvt|rfa|rte)$/i, '');
  status(t('copyas.making'));
  try {
    const progress = (d, n) => status(t('copyas.progress', { done: d.toLocaleString(), total: n.toLocaleString() }));
    let data, type, file, report, text;
    if (choice.format === 'jsonld') {
      const W = await import('./jsonld-write.js');
      const out = await W.jsonldDoc(shown, { picked, quantities: choice.quantities, boxes: choice.boxes, progress });
      report = out.report; data = W.jsonldText(out.doc); type = 'application/ld+json'; file = base + '.jsonld';
      text = t('copyas.done.jsonld', { name: file, n: report.elements, spaces: report.spaces });
    } else if (choice.format === 'cityjson') {
      const W = await import('./cityjson-write.js');
      const out = await W.cityjsonDoc(shown, { picked, furniture: choice.furniture, progress });
      report = out.report; data = JSON.stringify(out.doc) + '\n'; type = 'application/city+json'; file = base + '.city.json';
      text = t(report.crs ? 'copyas.done.cityjson' : 'copyas.done.cityjson_local', { name: file, storeys: report.storeys, rooms: report.rooms, crs: report.crs });
    } else {
      const W = await import('./bim-3dm-out.js');
      const out = await W.bim3dm(shown, { picked, progress });
      report = out.report; data = out.bytes; type = 'model/vnd.3dm'; file = base + '.3dm';
      text = t(report.moved ? 'copyas.done.3dm_moved' : 'copyas.done.3dm', { name: file, n: report.objects, layers: report.layers });
    }
    await ctx.download(file, data, type);
    status(text);
    window.bimcraftCopyAs = { file, format: choice.format, report };   // for tests
  } catch (err) { console.error(err); status(t('copyas.failed', { why: String(err.message || err) }), true); }
}
