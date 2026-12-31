/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/run-supports-ui.js — FX.1406: the supports part of a picked pipe run's Properties (mep-ui.js calls supportRows): support
 * spacing, distance from ends and bends, reach to a surface; Place supports / Work out again, Remove, and Work out again on
 * every run that has them; and the places nothing was within reach of. The walls, floors, roofs and ceilings are the open
 * model's own, as loaded (mep/run-supports.js). The spacing and the distance from ends start empty: they are the person's figures.
 *
 *   supportRows(run, kit, { A, R, t, L, W, commit })             rows pushed into the Properties kit
 *   supportMarks(scene, { A, R, elevOf, visible, range, color })  a cross on the plan where each support is
 *   placedSupports(w) → readSupports items with a place (takeoff); none, and a console error, when they cannot be read: a fault in
 *       them never takes the pipes with it
 *   seatedSupports(w, runs) → those still on a run and where they were put: what the plan draws as crosses
 */
import { el } from '../ui-util.js';
import { isMetric } from '../model-units.js';
import { toPlanOf } from './autoroute.js';
import { hostsFrom, surfacesNear, MIN_SPACING } from './run-supports.js';
import { ownSupports } from './run-supports-own.js';
import { placeSupports, removeSupports, runSupports, readSupports, otherOptions } from './run-supports-model.js';

const SHOWN = 20;
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

export function supportRows(r, kit, { A, R, t, L, W, commit }) {
  const w = W(), own = ownSupports(w), state = runSupports(w, r, own), has = !!state && (state.n > 0 || state.unsupported.length > 0);
  const drafts = (R.supDrafts ||= new Map()), usual = isMetric(A.units()) ? 1000 : 914.4;   // how far to look: a metre, or 3 ft
  const set = drafts.get(r.guid) || (state ? { spacing: state.spacing, end: state.end, reach: state.reach ?? usual } : { spacing: null, end: null, reach: usual, ...R.supLast });
  const typed = (k) => (mm) => { set[k] = mm; drafts.set(r.guid, set); };

  /** The loaded model's walls, floors, roofs and ceilings near a run. Read when the change is applied, not when it is asked for: a
   *  change made while the model reloads waits for the new meshes. With no model to look at nothing is worked out (else every
   *  support there is would go). */
  function surfaces() {
    let hosts = null;
    return (w2, run, near) => {
      const ifc = A.host.ifc?.(), model = A.host.model?.();
      if (!ifc || !model?.batches) refuse('mep.err.sup.model');
      const isCeiling = (id) => { try { const x = ifc.api.GetLine(model.modelID, id, false); return /^CEILING$/i.test(String(x.PredefinedType?.value ?? '')) || /ceiling/i.test(String(x.Name?.value ?? '')); } catch (e) { return false; } };
      hosts ||= hostsFrom(model.batches, model.classOf, { keyBase: model.keyBase || 0, isCeiling });
      const others = otherOptions(w2, run);
      return surfacesNear(hosts, toPlanOf(ifc.api.GetCoordinationMatrix(model.modelID), w2.storeyWorld(run.storey)), near, (id) => others.has(id));
    };
  }
  const meta = { label: t('mep.sup.title'), verb: t('model.verb.changed') };   // the pipe keeps its parts, so the pick stays as it is
  const place = (runs, settings) => {
    const change = placeSupports({ runs, settings, surfacesOf: surfaces() });
    let done = false;
    commit((ed) => { const out = change(ed); done = true; return out; }, meta);
    if (!done) return;   // refused, or waiting for the model to reload
    for (const g of runs) drafts.delete(g);
    const w2 = W(), own2 = ownSupports(w2), placed = own2.filter((s) => runs.includes(s.run)).length;
    const missed = R.runs.filter((x) => runs.includes(x.guid)).reduce((n, x) => n + (runSupports(w2, x, own2)?.unsupported.length || 0), 0);
    A.host.status(t('mep.sup.placed', { n: placed }) + (missed ? ' ' + t('mep.sup.missed', { n: missed }) : ''), !!missed);
  };

  kit.rows.push(el('dt', {}, t('mep.sup.title')), el('dd', { className: 'bc-muted', 'data-mp-supcount': '' }, has ? t('mep.sup.count', { n: state.n }) : t('mep.sup.none')));
  kit.field(t('mep.sup.spacing'), kit.lenInput(set.spacing, 'data-mp-supspacing', typed('spacing'), { min: MIN_SPACING }));
  kit.field(t('mep.sup.end'), kit.lenInput(set.end, 'data-mp-supend', typed('end'), { allowZero: true }));
  kit.field(t('mep.sup.reach'), kit.lenInput(set.reach, 'data-mp-supreach', typed('reach'), { allowZero: true }));
  kit.field('', kit.button(t(has ? 'mep.sup.again' : 'mep.sup.place'), 'data-mp-supplace', () => { R.supLast = { ...set }; place([r.guid], { ...set }); }),
    has ? kit.button(t('mep.sup.remove'), 'data-mp-supremove', () => commit(removeSupports([r.guid]), meta)) : null);
  if (has && state.stale) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-input-err', 'data-mp-supstale': '' }, t('mep.sup.stale')));
  for (const why of ['none', 'inside']) {
    const at = (state?.unsupported || []).filter((u) => u.why === why).map((u) => L(u.s));
    if (at.length) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-input-err', ['data-mp-sup' + why]: '' }, t('mep.sup.at.' + why, { list: at.slice(0, SHOWN).join(', ') + (at.length > SHOWN ? ' …' : '') })));
  }
  kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub' }, t('mep.sup.basis')));
  // every run that has supports (or places listed), worked out again with its own numbers: after the building changed
  const held = new Set(own.map((s) => s.run));
  const active = R.runs.filter((x) => x.kind === 'pipe' && (held.has(x.guid) || runSupports(w, x, own)?.unsupported.length)).map((x) => x.guid);
  if (active.some((g) => g !== r.guid)) kit.field('', kit.button(t('mep.sup.all', { n: active.length }), 'data-mp-supall', () => place(active, null)));
}

export function placedSupports(w) {
  try { return readSupports(w).filter((s) => s.at && s.storey); } catch (e) { console.error(e); return []; }
}
export function seatedSupports(w, runs) {
  const have = new Set(runs.map((r) => r.guid));
  return have.size ? placedSupports(w).filter((s) => have.has(s.run) && !s.moved) : [];
}

/** One support is one mark: a cross on its run, in the run's colour. A support someone moved is drawn from its body, as any element is. */
export function supportMarks(sc, { A, R, elevOf, visible, range, color }) {
  if (!R.sups?.length || [...range.hidden].some((c) => /^IfcDiscreteAccessory$/i.test(c))) return;
  const k = A.kb(), byRun = new Map(R.runs.map((r) => [r.guid, r]));
  for (const s of R.sups) {
    const r = byRun.get(s.run), z = s.at[2] + elevOf(s.storey);
    if (!r || !visible(r) || z < range.lo || z > range.hi) continue;
    const [x, y] = s.at, h = Math.max(60, (r.sec?.od || 0) * 0.8);
    sc.symbols.push({ key: k + s.id, lines: [[x - h, y - h, x + h, y + h], [x - h, y + h, x + h, y - h]], thin: [], dashed: [], arcs: [], color: color(r), box: [x - h, y - h, x + h, y + h] });
  }
}
