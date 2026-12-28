/* SPDX-License-Identifier: Apache-2.0 */
/**
 * element-sheet-ui.js — "Sheet for the selection" (MW.1649): the command (typed, and on the right-click of a selection) and its
 * dialog. The sheet itself is element-sheet.js (one undo step). The command's button is kept off the screen.
 */
import { registerRclick } from './rclick-context.js';
import { makeElementSheet, PARTS, onlySet, categoryWords, partsWords } from './element-sheet.js';
import { modelTriangles } from './res-views.js';
import { viewerToPlan } from './model-plan.js';
import { ModelWriter } from './model-write.js';
import { isMetric } from './model-units.js';
import { layElementSheetWords } from './element-sheet-words.js';

/** The GlobalIds of the picked elements (spaces and annotations are not elements to draw). */
export function chosenGuids(A) {
  const model = A.host.model(), api = A.host.ifc?.()?.api, out = [];
  if (!model || !api) return out;
  const base = model.keyBase || 0;
  for (const key of A.host.viewer?.()?.selection || []) {
    const id = Number(String(key).split('/')[0]) - base;
    if (!(id > 0)) continue;
    const cls = String(model.classOf?.get(id) || '');
    if (/^IfcSpace|^IfcAnnotation|^IfcGrid/i.test(cls)) continue;
    try { const g = api.GetLine(model.modelID, id, false)?.GlobalId?.value; if (g && !out.includes(g)) out.push(g); } catch (e) { /* a key with no line */ }
  }
  return out;
}
/** The loaded model's elements in the ground level's plan axes (mm, z up from that level). */
export function planTriangles(A, ground) {
  const model = A.host.model(), ifc = A.host.ifc(), ed = A.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid);
  return modelTriangles(model, viewerToPlan(ifc.api.GetCoordinationMatrix(model.modelID), w.storeyWorld(ground.id)));
}
/** What element-sheet.js needs from the open model for these chosen elements. */
export function sheetSpec(A, chosen, t, fmt) {
  const data = A.S.data, ground = (data?.levels || []).find((l) => l.elevation > -1) || data?.levels?.[0];
  if (!ground) return null;
  return { chosen, triangles: planTriangles(A, ground), keyBase: A.host.model().keyBase || 0, ground: ground.id, walls: data.walls || [], units: A.units(), fmt, words: partsWords(t), categoryName: categoryWords(t) };
}
/** The sheet's title from what was chosen: "Stair, Railing". */
export function defaultTitle(A, chosen, t) {
  const ed = A.ed(), w = new ModelWriter(ed.W, ed.api, ed.mid), name = categoryWords(t), seen = [];
  for (const g of chosen) {
    const id = w.productByGuid(g);
    if (!id) continue;
    const cls = String(ed.api.GetNameFromTypeCode(ed.api.GetLine(ed.mid, id, false).type) || '').replace(/(STANDARDCASE|ELEMENTEDCASE)$/i, '');
    const nice = 'Ifc' + cls.slice(3, 4).toUpperCase() + cls.slice(4).toLowerCase();
    const word = name(nice);
    if (!seen.includes(word)) seen.push(word);
  }
  return seen.slice(0, 4).join(', ').slice(0, 100);
}

export function mountElementSheetUi(A, { el, t, fmt, labelPapers, papers, blocks }) {
  layElementSheetWords();
  const open = el('button', { type: 'button', tabIndex: -1, 'data-es-open': '' }, t('input.cmd.sheet.selection'));
  open.addEventListener('click', () => dialog());
  A.root.append(el('span', { className: 'visually-hidden' }, open));
  registerRclick('elementsheet', (c) => (!c.empty && chosenGuids(A).length ? { group: 'context', ids: ['sheet.selection'] } : null), { order: 35 });

  function dialog() {
    const chosen = chosenGuids(A);
    if (!chosen.length) { A.host.status(t('model.err.es.none'), true); return null; }
    if (!A.S.data) A.prepareWorkspace?.();
    const paperNow = A.ask('sheetOpts')?.paper || 'tabloid', metric = isMetric(A.units());
    const paper = el('select', { className: 'select-cc', 'data-es-paper': '' }, ...papers().map(([p, name]) => el('option', { value: p, selected: p === paperNow }, name)));
    labelPapers(paper, A.units());
    const block = el('select', { className: 'select-cc', 'data-es-block': '' }, ...blocks().map((b) => el('option', { value: b.id }, b.name)));
    const scales = metric ? [5, 10, 20, 25, 50, 100, 200] : [4, 8, 12, 16, 24, 48, 96];
    const scale = el('select', { className: 'select-cc', 'data-es-scale': '' }, el('option', { value: '0' }, t('model.es.scale.fit')), ...scales.map((r) => el('option', { value: String(r) }, '1:' + r)));
    const title = el('input', { type: 'text', className: 'bc-input', maxLength: 120, 'data-es-title': '', value: defaultTitle(A, chosen, t) });
    const names = { plan: t('model.es.plan.part'), front: t('model.es.front'), side: t('model.es.side'), section: t('model.es.section'), axon: t('model.es.axon.part'), parts: t('model.es.list') };
    const boxes = PARTS.map((p) => el('input', { type: 'checkbox', className: 'form-check-input', checked: true, 'data-es-part': p }));
    const field = (label, input) => el('label', { className: 'bc-dlg-field' }, el('span', {}, label), input);
    const err = el('p', { className: 'bc-input-err', role: 'alert', 'data-es-err': '' });
    const dlg = el('dialog', { className: 'bc-dialog bc-dlg-parts', 'data-es-dialog': '', 'aria-labelledby': 'bc-es-h' },
      el('form', { method: 'dialog' },
        el('div', { className: 'dlg-head-cc' }, el('h2', { className: 'bc-h', id: 'bc-es-h' }, t('model.es.dialog')), el('button', { type: 'button', className: 'btn-icon-cc', 'aria-label': t('dialog.close'), title: t('dialog.close'), onClick: () => dlg.close() }, el('i', { className: 'bi bi-x-lg', 'aria-hidden': 'true' }))),
        el('div', { className: 'dlg-body-cc' },
          el('p', { className: 'bc-muted' }, t('model.es.count', { n: chosen.length })),
          field(t('model.es.title'), title), field(t('model.es.paper'), paper), field(t('model.es.block'), block), field(t('model.es.scale'), scale),
          el('fieldset', {}, el('legend', { className: 'bc-sub' }, t('model.es.include')), ...PARTS.map((p, i) => el('label', { className: 'form-check' }, boxes[i], ' ', el('span', { className: 'form-check-label' }, names[p])))),
          err),
        el('div', { className: 'dlg-foot-cc' }, el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'cancel' }, t('dialog.cancel')), el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'make', 'data-es-make': '' }, t('model.es.make')))));
    dlg.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'make') return;
      const why = make({ chosen, title: title.value.trim(), paper: paper.value, titleBlock: block.value, scale: Number(scale.value), parts: Object.fromEntries(PARTS.map((p, i) => [p, boxes[i].checked])) });
      if (why) { e.preventDefault(); err.textContent = why; }
    });
    dlg.addEventListener('close', () => dlg.remove());
    A.root.append(dlg);
    dlg.showModal();
    return dlg;
  }
  /** Make the sheet and open it; a refusal comes back as its message. */
  function make({ chosen, title, paper, titleBlock, scale, parts }) {
    let why = null;
    try {
      const spec = sheetSpec(A, chosen, t, fmt);
      if (!spec) return t('model.err.nolevel');
      const op = makeElementSheet({ ...spec, title, paper, titleBlock, scale, parts, planName: t('model.es.plan', { name: title }) });
      A.commit((ed) => { const r = op(ed); setTimeout(() => A.ask('openSheetById', r.sheet), 0); return r; }, { label: t('model.es.dialog'), verb: t('model.verb.added'), onError: (e, w) => { why = w; } });
    } catch (e) { console.error(e); why = e.key ? t(e.key) : String(e.message || e); }
    return why;
  }
  /** For the assistant tool sheet_for_elements: what element-sheet.js needs, or null. */
  function toolSpec(guids) {
    if (!A.host.model() || !A.host.ifc() || !A.ed()) return null;
    if (!A.S.data) A.prepareWorkspace?.();
    const spec = sheetSpec(A, guids, t, fmt);
    return spec && { ...spec, title: defaultTitle(A, guids, t), planName: (name) => t('model.es.plan', { name }) };
  }
  return { dialog, make, toolSpec };
}
