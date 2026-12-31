/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/run-supports-own.js — FX.1406: which pipe supports in a model are the ones BimCraft wrote (mep/run-supports-model.js). No DOM.
 * Everything that reads, changes or deletes a support asks here, so nothing else in the file is ever taken for one:
 *   - an IfcDiscreteAccessory with BimCraft's own set, CadCraft_BimRunSupport, that names its run;
 *   - whose set also names the element itself (Support = its GlobalId). A pasted copy carries the set but has another GlobalId: it
 *     is the person's own element, not the run's;
 *   - and that no add-on has taken over (OTHERS: sets of that name belong to add-ons; they are never read, only seen to be there).
 *
 *   ownSupports(w) → [{ id, guid, run, ps }]      ps = the values of its set
 *   supportIdsOf(w, runs, own?) → [id]            the supports of these runs (readRuns items)
 */
import { ids } from '../ifc-util.js';

export const SUPPORT_PSET = 'CadCraft_BimRunSupport';
const OTHERS = ['CadCraft_PipeSupport'];

export function ownSupports(w) {
  const out = [];
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCDISCRETEACCESSORY'); } catch (e) { return out; }
  for (const id of list) {
    const ps = w.readPset(id, SUPPORT_PSET);
    if (!ps?.Run) continue;
    const guid = w.guidOf(id);
    if (ps.Support !== guid || OTHERS.some((name) => w.defNamed(id, name))) continue;
    out.push({ id, guid, run: String(ps.Run), ps });
  }
  return out;
}

export function supportIdsOf(w, runs, own = null) {
  const want = new Set(runs.map((r) => r.guid));
  return want.size ? (own || ownSupports(w)).filter((s) => want.has(s.run)).map((s) => s.id) : [];
}
