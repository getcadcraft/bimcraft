/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/loose-fittings.js — MW.533: elbows, tees and reducers an opened model carries that nothing is joined to.
 * No DOM: bin/test-bimcraft-connectors.mjs runs it.
 *
 *   findLoose(fittings, anchors) → ids of the loose fittings (pure; the test)
 *     fittings  [{ id, storey, ports: [{ at, size, connected }], at, size }]  (at = plan mm [x, y, z]; ports empty → `at` is the box)
 *     anchors   [{ owner, storey, at }]  every port of another element (run ends, equipment ports, other fittings' ports)
 *   A fitting is loose when (a) none of its ports is connected in the file, and (b) no anchor of another element lies within
 *   the fitting's own largest size of any of its ports (a fitting without ports: of its placement point). With no connection
 *   at all in the model only (b) decides, so a model exported without port links is not emptied (a is then true for every fitting).
 *   readLoose(w) → [{ id, guid, cls, kind, storey, at }] for the open model; removeLoose(ids) → op (one undo step).
 *   Left out: fittings of runs drawn here (they are rebuilt with their run), manifolds, valves, caps and any other class.
 *   Not checked: a fitting's real shape (a portless fitting is judged at its placement point, at the default size below).
 */
import { ids, val } from '../ifc-util.js';
import { op } from '../model-ops.js';
import { readPorts } from './ports.js';
import { readRuns } from '../mep-model.js';
import { readEquipment } from './equipment.js';

export const LOOSE_CLASSES = ['IFCPIPEFITTING', 'IFCDUCTFITTING'];
export const LOOSE_TYPES = new Set(['BEND', 'JUNCTION', 'TRANSITION']);
export const DEFAULT_SIZE = 100;   // mm: the reach of a fitting whose size the file does not give

export function findLoose(fittings, anchors) {
  const out = [];
  for (const f of fittings) {
    const pts = f.ports.length ? f.ports : [{ at: f.at, size: f.size }];
    if (f.ports.some((p) => p.connected)) continue;
    const reach = Math.max(f.size || 0, ...pts.map((p) => p.size || 0)) || DEFAULT_SIZE;
    let touched = false;
    for (const p of pts) {
      if (!p.at) continue;
      for (const a of anchors) {
        if (a.owner === f.id || !a.at || (a.storey ?? null) !== (f.storey ?? null)) continue;
        if (Math.hypot(a.at[0] - p.at[0], a.at[1] - p.at[1], (a.at[2] || 0) - (p.at[2] || 0)) <= reach) { touched = true; break; }
      }
      if (touched) break;
    }
    if (!touched) out.push(f.id);
  }
  return out;
}

const lineOf = (w, id) => { try { return w.api.GetLine(w.mid, id, false); } catch (e) { return null; } };

export function readLoose(w) {
  const ports = readPorts(w);
  const drawn = new Set(readRuns(w).flatMap((r) => r.parts));
  const eq = new Set(readEquipment(w).map((e) => e.id));
  const so = w.storeyOf();
  const byOwner = new Map();
  for (const p of ports) if (p.owner != null) { if (!byOwner.has(p.owner)) byOwner.set(p.owner, []); byOwner.get(p.owner).push(p); }
  const items = [];
  for (const cls of LOOSE_CLASSES) {
    let list = [];
    try { list = ids(w.api, w.mid, cls); } catch (e) { continue; }
    for (const id of list) {
      if (drawn.has(id) || eq.has(id)) continue;
      const l = lineOf(w, id);
      if (!l) continue;
      const t = l.PredefinedType ? String(val(l.PredefinedType) ?? '') : '';
      if (!LOOSE_TYPES.has(t)) continue;
      if (/manifold/i.test(String(val(l.ObjectType) ?? ''))) continue;
      const mine = byOwner.get(id) || [];
      const storey = so.get(id) ?? mine[0]?.storey ?? null;
      let at = mine.find((p) => p.at)?.at || null;
      if (!mine.length) at = originOf(w, l, storey);
      items.push({ id, guid: val(l.GlobalId), cls, kind: t, storey, at, size: 0,
        ports: mine.map((p) => ({ at: p.at, size: Math.max(p.w || 0, p.h || 0), connected: !!p.connectedTo })) });
    }
  }
  const anchors = ports.filter((p) => p.at).map((p) => ({ owner: p.owner, storey: p.storey, at: p.at }));
  const bad = new Set(findLoose(items, anchors));
  return items.filter((f) => bad.has(f.id)).map((f) => ({ id: f.id, guid: f.guid, cls: f.cls, kind: f.kind, storey: f.storey, at: f.at }));
}

function originOf(w, l, storey) {
  try {
    const lp = l.ObjectPlacement?.value;
    if (!lp) return null;
    const M = w.api.GetWorldTransformMatrix(w.mid, lp), k = w.unitMm;
    return [M[12] * k, M[13] * k, M[14] * k];
  } catch (e) { return null; }
}

/** Delete these fittings (and their ports) in one undo step. Fittings of drawn runs and manifolds are refused silently. */
export function removeLoose(want) {
  return op((w) => {
    const ok = new Set(readLoose(w).map((f) => f.id));
    const list = want.filter((id) => ok.has(id));
    const drop = [];
    const all = readPorts(w);
    for (const id of list) { drop.push(id); for (const p of all) if (p.owner === id) drop.push(p.id); }
    if (drop.length) w.dropProduct([...new Set(drop)]);
    return { id: null, ids: [] };
  });
}
