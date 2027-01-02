/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/run-paste.js: pipe and duct runs under Copy, Cut and Paste of the Edit toolbar (ifc-edit.js snapshot / pasteElements). No DOM.
 *
 * A run is what its CadCraft_MepRun says (its points above its level, its size, its valves …); its parts are made from that. The element
 * paste copies the lines of a run and moves them, but not the points in that set, so the copy was laid out on top of the original by the
 * next change of the level. Here the paste makes the run itself (its name, number and typed property sets), its definition is written at
 * the place it was pasted, and the level is laid out as after any copy of a run (copy-to-levels.js, line-elements.js offsetLine).
 *
 *   readCopied(w, snap) → Map(element id → { def, world, level })   the runs in a snapshot, as they are when they are copied
 *   withoutParts(w, snap) → snap        what the element paste writes: a run without its parts, their ports and its definition
 *   pasteRuns(w, snap, all, { keep }) → [ids]   the pasted runs (`all`: the copy of each of snap.elements) written where they were pasted and
 *                                       laid out → their parts and ports. As in every copy of a run, its ends are free, and it has no
 *                                       instruments and no line number. `keep` (no other paste of this copy is in the model), when the
 *                                       original is gone (Cut): it has them, and an end fixed to equipment stays fixed where the run did not
 *                                       move and that equipment is still there.
 */
import { apply4, inv4, mul4, val } from '../ifc-util.js';
import { scaleT } from '../model-write.js';
import { dist3 } from '../geom-vec.js';
import { readEquipment } from './equipment.js';
import { RUN_PSET, readRuns, regenMep, setRunIn, portsOfParts } from '../mep-model.js';
import { ensureNumbers } from '../element-numbers.js';
import { MEMBER_PSET } from '../design-option-read.js';
import { RUN_SUPPORTS_PSET } from './run-supports-own.js';

const isRunLine = (line) => /^IfcElementAssembly$/i.test(line?.constructor?.name || '');

export function readCopied(w, snap) {
  const want = new Set(snap.elements.filter((e) => isRunLine(e.line) && e.world).map((e) => e.id));
  if (!want.size) return null;
  const runs = readRuns(w).filter((r) => want.has(r.id) && r.storey);
  return runs.length ? new Map(runs.map(({ id, guid, storey, parts, ...def }) => [id, { def, world: w.storeyWorld(storey), level: w.guidOf(storey) }])) : null;
}

export function withoutParts(w, snap) {
  if (!snap.runs) return snap;
  const byId = new Map(snap.elements.map((e) => [e.id, e])), gone = new Set();
  const drop = (e) => { for (const id of [...e.parts, ...e.voids, ...(e.projects || [])]) if (!gone.has(id)) { gone.add(id); drop(byId.get(id)); } };
  for (const id of snap.runs.keys()) if (byId.has(id)) drop(byId.get(id));
  const isDef = (ps) => val(w.api.GetLine(w.mid, ps, false)?.Name) === RUN_PSET;
  return { ...snap, elements: snap.elements.filter((e) => !gone.has(e.id)).map((e) => (snap.runs.has(e.id) ? { ...e, parts: [], voids: [], projects: [], psets: e.psets.filter((ps) => !isDef(ps)) } : e)) };
}

export function pasteRuns(w, snap, all, { keep = false } = {}) {
  const so = w.storeyOf(), copies = [], levels = new Set(), here = new Set(readRuns(w).map((r) => r.guid)), eqs = new Set(readEquipment(w).map((x) => x.guid));
  snap.elements.forEach((e, i) => {
    const s = snap.runs.get(e.id), id = all[i], storey = so.get(id);
    if (!s || !storey) return;
    const lp = w.api.GetLine(w.mid, id, false).ObjectPlacement.value;
    // where the paste moved the run, in the axes of the level it is on now
    const moved = mul4(scaleT(w.api.GetWorldTransformMatrix(w.mid, lp), w.unitMm), inv4(scaleT(e.world, w.unitMm)));
    const T = mul4(inv4(w.storeyWorld(storey)), mul4(moved, s.world));
    const points = s.def.points.map((q) => apply4(T, ...q));
    const own = keep && !here.has(val(e.line.GlobalId)), still = own && w.guidOf(storey) === s.level && points.every((q, k) => dist3(q, s.def.points[k]) <= 0.05);
    w.movePlacement(lp, 0, 0, 0, 0);   // a run stands at its level's origin: its points say where it is
    setRunIn(w, { ...s.def, id, points, ends: still ? s.def.ends.map((f) => (f && eqs.has(f.eq) ? f : null)) : [null, null], ...(own ? {} : { instruments: [], instrumentsSet: false, line: '' }) });
    // the support spacing typed for the original stays; its supports, and what was found in working them out, are the original's
    const sup = w.readPset(id, RUN_SUPPORTS_PSET);
    if (sup) w.upsertPset(id, RUN_SUPPORTS_PSET, [['Unsupported', 'IFCTEXT', '[]'], ['From', 'IFCLABEL', '']].filter(([k]) => sup[k] !== undefined));
    copies.push(id); levels.add(storey);
  });
  for (const st of levels) regenMep(w, st);
  const made = [], mine = new Map(readRuns(w).map((r) => [r.id, r.parts]));
  for (const id of copies) {
    const parts = mine.get(id) || [], list = [...parts, ...portsOfParts(w, parts)], opt = w.readPset(id, MEMBER_PSET);
    if (opt?.Set) for (const x of list) w.upsertPset(x, MEMBER_PSET, [['Set', 'IFCLABEL', opt.Set], ['Option', 'IFCLABEL', opt.Option || '']]);   // a copy is in the original's design option, all of it
    made.push(...list);
  }
  try { ensureNumbers(w); } catch (e) { /* MW.492: numbering never stops a change */ }   // here, so Redo gives the parts the same sets
  return made;
}
