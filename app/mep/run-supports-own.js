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
 *   shareSupports(w, first, second)               a run cut in two (Split; a unit or a reducer put in it), both { id, guid, verts }: the
 *       supports along the second part are the second run's from here on, with the figures typed. Only whose they are is written: each stays
 *       as it is, and both runs' Properties say they are of an earlier shape until they are worked out again
 */
import { ids } from '../ifc-util.js';
import { add3 as add, sub3 as sub, scale3 as mul, dot3 as dot, dist3 as dist } from '../geom-vec.js';

export const SUPPORT_PSET = 'CadCraft_BimRunSupport', RUN_SUPPORTS_PSET = 'CadCraft_BimRunSupportSettings';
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

/** Where a support was put, plan mm in its run's level, or null. */
export function pointOf(ps) {
  try { const at = JSON.parse(String(ps.AtMm || '')); return Array.isArray(at) && at.length === 3 && at.every(Number.isFinite) ? at : null; } catch (e) { return null; }
}

/** How far q is from a path (mm). */
const offPath = (verts, q) => Math.min(...verts.slice(1).map((b, i) => {
  const a = verts[i], v = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(q, a), v) / (dot(v, v) || 1)));
  return dist(q, add(a, mul(v, t)));
}));

export function shareSupports(w, first, second) {
  for (const s of ownSupports(w)) {
    const at = s.run === first.guid && pointOf(s.ps);
    if (at && offPath(second.verts, at) < offPath(first.verts, at)) w.upsertPset(s.id, SUPPORT_PSET, [['Run', 'IFCLABEL', second.guid]]);
  }
  const typed = w.readPset(first.id, RUN_SUPPORTS_PSET);
  if (typed) w.upsertPset(second.id, RUN_SUPPORTS_PSET, ['SpacingMm', 'EndMm', 'ReachMm'].filter((k) => Number.isFinite(typed[k])).map((k) => [k, 'IFCREAL', typed[k]]));
}

export function supportIdsOf(w, runs, own = null) {
  const want = new Set(runs.map((r) => r.guid));
  return want.size ? (own || ownSupports(w)).filter((s) => want.has(s.run)).map((s) => s.id) : [];
}
