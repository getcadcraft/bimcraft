/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/run-supports-ui.js — FX.1406: the supports part of a picked pipe run's Properties (mep-ui.js calls supportRows): support
 * spacing, distance from ends and bends, reach to a surface; Place supports / Work out again, Remove, and Work out again on
 * every run that has them; and the places nothing was within reach of. The walls, floors, roofs and ceilings are the open
 * model's own, as loaded (mep/run-supports.js surfacesFrom).
 *
 *   supportRows(run, kit, { A, R, t, L, W, partKeys, commit })   rows pushed into the Properties kit
 */
import { el } from '../ui-util.js';
import { toPlanOf } from './autoroute.js';
import { surfacesFrom, SUPPORT_DEFAULTS, MIN_SPACING } from './run-supports.js';
import { placeSupports, removeSupports, runSupports, readSupports } from './run-supports-model.js';

const SHOWN = 20;

export function supportRows(r, kit, { A, R, t, L, W, partKeys, commit }) {
  const state = runSupports(W(), r), has = !!state && (state.n > 0 || state.unsupported.length > 0);
  const drafts = (R.supDrafts ||= new Map());
  const set = drafts.get(r.guid) || (state ? { spacing: state.spacing, end: state.end, reach: state.reach } : { ...(R.supLast || SUPPORT_DEFAULTS) });
  const typed = (k) => (mm) => { set[k] = mm; drafts.set(r.guid, set); };

  // read when the change is applied, not when it is asked for: a change made while the model reloads waits for the new meshes
  const surfacesOf = (storey, w) => {
    const ifc = A.host.ifc?.(), model = A.host.model?.();
    if (!ifc || !model?.batches) return [];
    const isCeiling = (id) => { try { const x = ifc.api.GetLine(model.modelID, id, false); return /^CEILING$/i.test(String(x.PredefinedType?.value ?? '')) || /ceiling/i.test(String(x.Name?.value ?? '')); } catch (e) { return false; } };
    return surfacesFrom(model.batches, model.classOf, toPlanOf(ifc.api.GetCoordinationMatrix(model.modelID), w.storeyWorld(storey)), { keyBase: model.keyBase || 0, isCeiling });
  };
  const meta = { label: t('mep.sup.title'), verb: t('model.verb.changed'), reselect: partKeys(r.guid) };
  const place = (runs, settings) => {
    const change = placeSupports({ runs, settings, surfacesOf });
    let done = false;
    commit((ed) => { const out = change(ed); done = true; return out; }, meta);
    if (!done) return;
    for (const g of runs) drafts.delete(g);
    const w = W(), placed = readSupports(w).filter((s) => runs.includes(s.run)).length;
    const missed = R.runs.filter((x) => runs.includes(x.guid)).reduce((n, x) => n + (runSupports(w, x)?.unsupported.length || 0), 0);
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
  if (has) kit.rows.push(el('dt', {}, ''), el('dd', { className: 'bc-sub' }, t('mep.sup.basis')));
  // every run that has supports (or places listed), worked out again with its own numbers: after the building changed
  const w = W(), held = new Set(readSupports(w).map((s) => s.run));
  const active = R.runs.filter((x) => x.kind === 'pipe' && (held.has(x.guid) || runSupports(w, x)?.unsupported.length)).map((x) => x.guid);
  if (active.some((g) => g !== r.guid)) kit.field('', kit.button(t('mep.sup.all', { n: active.length }), 'data-mp-supall', () => place(active, null)));
}
