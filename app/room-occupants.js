/* SPDX-License-Identifier: Apache-2.0 */
/**
 * room-occupants.js — what stands or hangs on a level, as plan boxes (MW.1283): what a room tag keeps clear of and what a
 * grid of ceiling items keeps its distance from. Read from the model; no DOM.
 *   levelItems(w, storey) → [{ kind, at: [x, y], box: [x0, y0, x1, y1], z }]     storey = the level's express id; mm in its axes
 *       kind  'family' (placed unhosted families: furniture, fixtures, light families …), 'equipment' (mep/equipment.js),
 *             'light' | 'sprinkler' | 'terminal' (other IfcLightFixture, IfcFireSuppressionTerminal, IfcAirTerminal elements)
 *       z     the height above the level of the element's origin
 * Library items placed without a family are not read.
 */
import { readFamilyElements } from './family-ops.js';
import { familyFor, evaluateFamily, planBounds, evalCtx } from './family-model.js';
import { readEquipment, buildEquipment } from './mep/equipment.js';
import { ids } from './ifc-util.js';

const OTHER = [['IFCLIGHTFIXTURE', 'light'], ['IFCFIRESUPPRESSIONTERMINAL', 'sprinkler'], ['IFCAIRTERMINAL', 'terminal']];

/** A box [x0, y0, x1, y1] turned by rot degrees about the origin and put at x, y. */
function placed(b, x, y, rot) {
  const a = (rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const pts = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]);
  return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
}
const union = (list) => list.reduce((b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])], [Infinity, Infinity, -Infinity, -Infinity]);

export function levelItems(w, storey) {
  const out = [], seen = new Set(), sizes = new Map();
  for (const e of readFamilyElements(w)) {
    seen.add(e.id);
    if (e.storey !== storey) continue;
    const key = e.typeId + ':' + JSON.stringify(e.instance || {});
    if (!sizes.has(key)) {
      let box = null;
      try {
        const fam = familyFor(w, e.family), ev = fam && evaluateFamily(fam, { ...e.values, ...e.instance }, evalCtx(w));
        if (ev?.ok) { const list = [...ev.solids.values()].filter((s) => s.visible).map((s) => planBounds(s)).filter(Boolean); if (list.length) box = union(list); }
      } catch (err) { console.error(err); }
      sizes.set(key, box || [-150, -150, 150, 150]);
    }
    out.push({ kind: 'family', at: [e.x, e.y], box: placed(sizes.get(key), e.x, e.y, e.rot), z: e.z || 0 });
  }
  for (const e of readEquipment(w)) {
    seen.add(e.id);
    if (e.storey !== storey) continue;
    let b = null;
    try { b = buildEquipment(e.kind, e.values).built; } catch (err) { b = null; }
    const hw = (b?.w || 300) / 2, hd = (b?.d || 300) / 2;
    out.push({ kind: 'equipment', at: [e.x, e.y], box: placed([-hw, -hd, hw, hd], e.x, e.y, e.rot), z: e.z || 0 });
  }
  const so = w.storeyOf();
  let st = null;
  for (const [cls, kind] of OTHER) {
    let list = [];
    try { list = ids(w.api, w.mid, cls); } catch (err) { continue; }
    for (const id of list) {
      if (seen.has(id) || so.get(id) !== storey) continue;
      const l = w.api.GetLine(w.mid, id, false);
      st ||= w.api.GetLine(w.mid, storey, false);
      if (!l?.ObjectPlacement || !st?.ObjectPlacement) continue;
      const M = w.relMatrix(st.ObjectPlacement.value, l.ObjectPlacement.value);
      out.push({ kind, at: [M[12], M[13]], box: [M[12] - 150, M[13] - 150, M[12] + 150, M[13] + 150], z: M[14] });
    }
  }
  return out;
}
