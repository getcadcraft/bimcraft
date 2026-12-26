/* SPDX-License-Identifier: Apache-2.0 */
/**
 * dim-units.js: units per dimension (0.13 MU.1, owner 2026-12-04: "objectA = Feet and inches, objectB = centimeters"). DOM-light: the
 * numbers and the model op work in Node; askMixed and unifyButton are the browser half.
 *
 * A dimension (plan-annos.js dim / chain / spot, wall-dimensions.js) may carry `units` in its Spec: one of display-units.js UNITS.
 * None (or '') = the drawing's units (Settings › Entry units), as every dimension was before. The model stays in mm and the scale is
 * untouched: units only change the words a dimension writes. A dimension in other units than the drawing always prints its unit
 * mark (381 cm, 12.5 ft), so a mixed sheet cannot be misread; feet and inches marks itself (12'-6").
 *
 *   cleanUnits(u) → a unit | ''                      dimFmt(units, drawing) → (mm → text)
 *   unitsOf(rec, drawing) → the unit it shows         usedUnits(recs, drawing) → [{ units, n }] most used first
 *   readAllDims(w) → [{ guid, kind: 'anno' | 'wall', units, view, spec }]
 *   unifyDims(units | '') → op (ONE undo step): every dimension of the file shows `units` ('' = the drawing's units)
 *   unifyTo({ A, t, units }) → every dimension on ONE unit: the per-dimension settings come off (one undo step) and, when `units` is not the
 *                            drawing's, the drawing's units (Entry units) change to it, so the view's own wall dimensions, tags and areas match too
 *   askMixed({ t, from: [units…], to, n }) → Promise<'mix' | 'unify' | 'back'>   the question when a change starts mixing units
 *   saveDrawingAlt(unit | '') → op (ONE undo step): the drawing's second unit, written in brackets (0.13 MU.2, dim-alt.js)
 *   altFields({ A, t, k, rec, drawingAlt, save }) → the two Second unit lists in Properties: this dimension's and the drawing's
 *   mixedNote({ A, t, el, recs }) → a line + Unify units… button for Properties, or null when the drawing has one unit
 */
import { UNITS, fmtLen, lenMark } from './display-units.js';
import { getDisplayUnits, setDisplayUnits } from './model-units.js';
import { ModelWriter } from './model-write.js';
import { readPlanAnnos, ANNO_PSET } from './plan-annos.js';
import { readWallDimensions, DIMENSION_PSET } from './wall-dimensions.js';
import { cleanAlt, withAlt, DIM_STYLE_PSET } from './dim-alt.js';   // 0.13 MU.2: the second unit in brackets
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';

export const DIM_UNITS = UNITS;
export const cleanUnits = (u) => (UNITS.includes(u) ? u : '');
/** The words for a length: the drawing's units as before; other units with their mark; then the second unit `alt` in brackets. */
export const dimFmt = (units, drawing, alt = '') => { const u = cleanUnits(units); return withAlt(!u || u === drawing ? (mm) => fmtLen(mm, drawing) : (mm) => lenMark(mm, u), alt); };
export const unitsOf = (rec, drawing) => cleanUnits(rec?.units) || drawing;
/** The units the dimensions of `recs` show, most used first: [{ units, n }]. */
export function usedUnits(recs, drawing) {
  const m = new Map();
  for (const r of recs) { const u = unitsOf(r, drawing); m.set(u, (m.get(u) || 0) + 1); }
  return [...m].map(([units, n]) => ({ units, n })).sort((a, b) => b.n - a.n);
}

/** Every length dimension of the file (angles and text have no units). */
export function readAllDims(w) {
  const out = [];
  for (const a of readPlanAnnos(w)) if (!a.issue && (a.kind === 'dim' || a.kind === 'chain' || a.kind === 'spot')) out.push({ guid: a.guid, id: a.id, kind: 'anno', units: cleanUnits(a.units), view: a.view, spec: a });
  for (const d of readWallDimensions(w)) if (!d.issue) out.push({ guid: d.guid, id: d.id, kind: 'wall', units: cleanUnits(d.units), view: d.view, spec: d });
  return out;
}
const specText = (s) => { const o = { ...s }; for (const k of ['id', 'guid', 'storey', 'geometry', 'issue', 'raw']) delete o[k]; return o; };
/** ONE undo step: every dimension shows `units` ('' = the drawing's units: the setting is taken off). */
export const unifyDims = (units) => (ed) => new ModelWriter(ed.W, ed.api, ed.mid).run((w) => {
  const u = cleanUnits(units);
  let n = 0;
  for (const d of readAllDims(w)) {
    if (d.units === u) continue;
    const s = specText(d.spec);
    if (u) s.units = u; else delete s.units;
    w.upsertPset(d.id, d.kind === 'anno' ? ANNO_PSET : DIMENSION_PSET, [['Spec', 'IFCTEXT', JSON.stringify(s)]]);
    n++;
  }
  return { id: null, ids: [], changed: n };
});

/** ONE undo step: the drawing's second unit ('' = none). Dimensions with a choice of their own keep it. */
export const saveDrawingAlt = (unit) => op((w) => {
  const project = ids(w.api, w.mid, 'IFCPROJECT')[0], alt = UNITS.includes(unit) ? unit : '';
  w.upsertPset(project, DIM_STYLE_PSET, [['AltUnits', 'IFCLABEL', alt]]);
  return { id: project, ids: [], alt };
});

// ---------------------------------------------------------------------------------------------------------- the browser half
/** Properties: this dimension's second unit ('' = as the drawing), and the drawing's. `save(alt)` = the dimension's own save. */
export function altFields({ A, t, k, rec, drawingAlt, save }) {
  const units = UNITS.map((u) => [u, t('model.units.' + u)]), none = t('mixu.alt.none');
  const as = t('mixu.alt.drawing', { u: drawingAlt ? t('model.units.' + drawingAlt) : none });
  k.field(t('mixu.alt.this'), k.select([['', as], ['none', none], ...units], cleanAlt(rec.alt), 'data-mixu-alt', save));
  k.field(t('mixu.alt.all'), k.select([['', none], ...units], drawingAlt, 'data-mixu-alt-all', (v) => A.commit(saveDrawingAlt(v), { label: t('mixu.alt.label'), verb: A.t('model.verb.changed') })));
}
/** Every dimension on one unit (see the header). The Entry units list is changed the way a person changes it. */
export function unifyTo({ A, t, units }) {
  const u = cleanUnits(units) || A.units();
  A.commit(unifyDims(''), { label: t('mixu.label'), verb: A.t('model.verb.changed') });
  if (u === A.units()) return;
  const us = A.root?.querySelector('[data-model-units]');
  if (us && [...us.options].some((o) => o.value === u)) { us.value = u; us.dispatchEvent(new Event('change')); }
  if (getDisplayUnits() !== u) setDisplayUnits(u);
}
/** The units the drawing shows: the dimensions', plus the drawing's own while the view draws its wall dimensions (Dimensions on). */
const shown = (A, recs) => { const d = A.units(), list = usedUnits(recs, d); if (A.S?.dims && !list.some((x) => x.units === d)) list.push({ units: d, n: 0, view: true }); return list; };
/** The units' names as the Entry units list says them (model.units.<u>). */
const name = (t, u) => t('model.units.' + u);
/** Files the person said "yes, mix units" for: asked once per open file. */
const mixOk = new WeakSet();
export const mixAllowed = (ed) => !!ed && mixOk.has(ed);

/**
 * The question when a change would make the drawing show more than one unit: are you meaning to? → 'mix' (keep the change; not
 * asked again for this file), 'unify' (this unit for every dimension), 'back' (leave the dimension as it was).
 */
export function askMixed({ t, from, to, n, ed }) {
  if (mixAllowed(ed)) return Promise.resolve('mix');
  const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'className') e.className = v; else e.setAttribute(k, v); } e.append(...kids.filter((x) => x != null)); return e; };
  return new Promise((done) => {
    const others = from.filter((u) => u !== to).map((u) => name(t, u)).join(', ');
    const dlg = el('dialog', { className: 'bc-dialog', 'aria-labelledby': 'bc-mixu-h', 'data-mixed-units': '' },
      el('form', { method: 'dialog' },
        el('h2', { className: 'bc-h', id: 'bc-mixu-h' }, t('mixu.title')),
        el('p', {}, t('mixu.text', { to: name(t, to), others })),
        el('p', { className: 'bc-sub' }, t('mixu.sub')),
        el('p', { className: 'bc-lib-actions' },
          el('button', { type: 'submit', className: 'btn-plot btn-sm-cc', value: 'unify', 'data-mixu-unify': '' }, t('mixu.unify', { to: name(t, to), n: n + 1 })),
          el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'mix', 'data-mixu-mix': '' }, t('mixu.mix')),
          el('button', { type: 'submit', className: 'btn-line btn-sm-cc', value: 'back', 'data-mixu-back': '' }, t('mixu.back')))));
    dlg.addEventListener('close', () => { dlg.remove(); const v = dlg.returnValue || 'back'; if (v === 'mix' && ed) mixOk.add(ed); done(v); });
    document.body.append(dlg);
    dlg.showModal();
    dlg.querySelector('[data-mixu-unify]').focus();
  });
}

/**
 * Units for one dimension, from Properties: asks first when it starts mixing units. `recs` = every dimension of the file,
 * `rec` = this one, `save(units)` = the dimension's own save. A unit equal to the drawing's is stored as none.
 */
export async function setDimUnits({ A, t, recs, rec, units, save }) {
  const drawing = A.units(), u = cleanUnits(units) === drawing ? '' : cleanUnits(units), to = u || drawing;
  const others = recs.filter((r) => r.guid !== rec.guid);
  const from = shown(A, others).map((x) => x.units);
  if (from.length && !from.includes(to)) {
    const v = await askMixed({ t, from, to, n: others.length, ed: A.ed() });
    if (v === 'back') { A.renderProps?.(); return; }
    if (v === 'unify') { unifyTo({ A, t, units: to }); return; }
  }
  save(u);
}

/** Properties: "This drawing shows dimensions in 2 units: … [Unify units…]" when it does, else null. */
export function mixedNote({ A, t, el, recs }) {
  const drawing = A.units(), used = shown(A, recs);
  if (used.length < 2) return null;
  const sel = el('select', { className: 'bc-input', 'data-mixu-to': '' }, ...used.map((x) => el('option', { value: x.units }, name(t, x.units))));
  sel.value = used.some((x) => x.units === drawing) ? drawing : used[0].units;
  const go = el('button', { type: 'button', className: 'btn-line btn-sm-cc', 'data-mixu-go': '' }, t('mixu.go'));
  go.addEventListener('click', () => unifyTo({ A, t, units: sel.value }));
  return el('div', { className: 'bc-mixu-note', 'data-mixu-note': '' },
    el('p', { className: 'bc-sub' }, t('mixu.note', { n: used.length, list: used.map((x) => name(t, x.units) + (x.view ? ' (' + t('mixu.viewdims') + ')' : ' ' + x.n)).join(', ') })),
    el('span', {}, sel, ' ', go));
}
