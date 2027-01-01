/* SPDX-License-Identifier: Apache-2.0 */
/**
 * object-units-ui.js — 0.13 MU.3: the Units list of picked elements, in Properties (object-units.js has the rule and the store).
 * "Drawing units" is the default. Choosing units that nothing else on the drawing uses asks first, as MU.1 does for one dimension;
 * Unify units takes every element and dimension back to one.
 */
import { UNITS } from './display-units.js';
import { ModelWriter } from './model-write.js';
import { val, ids } from './ifc-util.js';
import { el } from './ui-util.js';
import { t } from './i18n.js';
import { objectUnits } from './object-units.js';
import { setObjectUnits } from './model-ops.js';
import { SWEEP_PSET, readSweeps } from './sweeps-model.js';
import { readAllDims, askMixed, unifyTo } from './dim-units.js';

/** Things that write no lengths of their own, or have a Units list of their own (dimensions and the other annotations). */
const NONE = new Set(['ANNOTATION', 'GRID', 'GRIDAXIS', 'BUILDINGSTOREY', 'BUILDING', 'SITE', 'PROJECT', 'VIRTUALELEMENT'].map((k) => 'IFC' + k));
const name = (u) => t('model.units.' + u);

/**
 * The GlobalIds the choice is stored on: the picked elements, or the element that stands for them where there is one (a pipe
 * run, a roof): its parts follow it, so a picked part gets no set of its own. `picks` = express ids of the picked, `items` =
 * mui-keys.js picked(). A ceiling cove and the light strip in it go together, whichever is picked.
 */
export function unitTargets(w, picks, items) {
  const out = new Set();
  const take = (id) => {
    try {
      const line = w.api.GetLine(w.mid, id, false), cls = line?.GlobalId ? String(w.api.GetNameFromTypeCode(line.type) || '').toUpperCase() : '';
      if (!cls || NONE.has(cls)) return;
      out.add(String(val(line.GlobalId)));
      const sweep = cls === 'IFCCOVERING' ? w.readPset(id, SWEEP_PSET) : null;
      if (sweep?.Role && sweep.Group) for (const s of readSweeps(w)) if (s.role && s.group === String(sweep.Group)) out.add(s.guid);
    } catch (e) { /* not an element */ }
  };
  for (const id of picks) take(id);
  for (const g of [...(items?.walls || []), ...(items?.openings || []), ...(items?.derived || []).map((d) => d.guid), ...(items?.ext || []).map(({ it }) => it.guid)]) {
    const id = w.productByGuid(g);
    if (id !== null && id !== undefined) take(id);
  }
  if (out.size > 1) {
    const guidOf = (h) => String(val(w.api.GetLine(w.mid, h, false)?.GlobalId));
    for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) {
      const r = w.api.GetLine(w.mid, rid, false);
      if (r?.RelatingObject && out.has(guidOf(r.RelatingObject.value))) for (const h of r.RelatedObjects || []) out.delete(guidOf(h.value));
    }
  }
  return [...out];
}

/** The units other elements and dimensions already show (their own ones only), without those of `guids`. */
export function otherUnits(w, guids) {
  const skip = new Set(guids), out = new Set();
  for (const [g, u] of objectUnits(w).byGuid) if (!skip.has(g)) out.add(u);
  for (const d of readAllDims(w)) if (d.units) out.add(d.units);
  return [...out];
}

/**
 * Give the elements `units` ('' = the drawing's). Asks first when nothing else on the drawing shows them yet: `ask` is askMixed
 * (a test passes its own answer).
 */
export async function chooseObjectUnits({ A, guids, units, ask = askMixed }) {
  const w = new ModelWriter(A.ed().W, A.ed().api, A.ed().mid);
  const drawing = A.units(), to = units || drawing;
  const from = [...new Set([drawing, ...otherUnits(w, guids)])];
  if (!from.includes(to)) {
    const v = await ask({ t: A.t, from, to, n: guids.length, ed: A.ed(), words: { text: 'objunits.ask.text', sub: 'objunits.ask.sub', unify: 'objunits.ask.unify' } });
    if (v === 'back') { A.renderProps?.(); return 'back'; }
    if (v === 'unify') { unifyTo({ A, t: A.t, units: to, label: 'objunits.unify.label' }); return 'unify'; }
  }
  A.commit(setObjectUnits(guids, units), { label: t('objunits.label'), verb: t('model.verb.changed'), select: A.selectedKeys?.() });
  return 'set';
}

/** Properties: the Units list of the picked elements, and the line that says when the drawing shows more than one unit. */
export function objectUnitsBlock(ctx) {
  const { kb, selectedKeys, picked, api: A } = ctx;
  const keys = selectedKeys();
  if (!keys.length) return null;
  const e = A?.ed?.();
  if (!e?.api) return null;
  const w = new ModelWriter(e.W, e.api, e.mid);
  const guids = unitTargets(w, keys.map((k) => k - kb()), picked());
  if (!guids.length) return null;
  const own = objectUnits(w).byGuid, drawing = A.units();
  const have = [...new Set(guids.map((g) => own.get(g) || ''))];
  const sel = el('select', { className: 'bc-input', 'data-objunits': '', 'aria-label': t('mixu.units') },
    have.length > 1 ? el('option', { value: '*', disabled: true }, t('objunits.varies')) : null,
    el('option', { value: '' }, t('mixu.drawing', { u: name(drawing) })),
    ...UNITS.map((u) => el('option', { value: u }, name(u))));
  sel.value = have.length > 1 ? '*' : have[0];
  sel.addEventListener('change', () => { chooseObjectUnits({ A, guids, units: sel.value }); });
  const block = el('div', { 'data-model-objunits': '', style: 'margin:.5rem 0' },   // i18n-ignore: CSS
    el('div', { style: 'display:flex;flex-wrap:wrap;gap:.35rem;align-items:center' }, el('span', { className: 'bc-sub' }, t('mixu.units')), sel));   // i18n-ignore: CSS
  const extra = [...new Set([...own.values(), ...readAllDims(w).map((d) => d.units)])].filter((u) => u && u !== drawing);
  if (extra.length && [...own.values()].some((u) => u !== drawing)) {   // only dimensions in other units: their Properties has the line
    const used = [drawing, ...extra];
    const to = el('select', { className: 'bc-input', 'data-objunits-to': '', 'aria-label': t('mixu.go') }, ...used.map((u) => el('option', { value: u }, name(u))));
    to.value = drawing;
    const go = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-objunits-go': '' }, t('mixu.go'));
    go.addEventListener('click', () => unifyTo({ A, t: A.t, units: to.value, label: 'objunits.unify.label' }));
    block.append(el('div', { className: 'bc-mixu-note', 'data-objunits-note': '' },
      el('p', { className: 'bc-sub' }, t('objunits.note', { list: used.map(name).join(', ') })),
      el('span', {}, to, ' ', go)));
  }
  return block;
}
