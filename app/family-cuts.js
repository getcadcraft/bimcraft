/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-cuts.js — MW.1647: a family with a void, placed on a floor, roof, ceiling or wall face, cuts that host.
 *
 * Each such element gets a cutting solid of its own (an IfcGroup, CadCraft_Cutter with Derived = the element's GlobalId, shape
 * 'solid', the host as its only target). Its mesh is the family's void solids alone, worked out at the element's values where the
 * element stands, and kept in the group (Mesh, mm in the level's axes) so reading it never writes. The cutter engine
 * (cutters-model.js) does the rest: the IfcOpeningElement on the host, the fill by the element, plan, section, 3D and volume.
 *
 *   syncFamilyCuts(w) → true when a cut was made, changed or taken away (run after syncFamilyHosts, so a moved host is current)
 */
import { evaluateFamily, familyIndex, familyFor, readInstance, evalCtx, solidItem } from './family-model.js';
import { readHost } from './family-host.js';
import { readCutters, removeCutters, syncCutters, addDerivedSync, worldTris, CUTTER_PSET, CUTTER_TYPE } from './cutters-model.js';
import { val, inv4, apply4 } from './ifc-util.js';
import { t as tr } from './i18n.js';
import { voidWords } from './family-void-words.js';

const CUT_KINDS = ['floor', 'roof', 'wall', 'ceiling'];

/** The void solids of one element as triangles in its level's axes (mm), through a throwaway product the engine meshes. */
function voidTris(w, id, storey, solids) {
  const items = solids.map((s) => solidItem(w, s));
  // its own placement on the element's: dropping the throwaway product drops its placement, never the element's
  const lp = w.make('IFCLOCALPLACEMENT', w.H(w.api.GetLine(w.mid, id, false).ObjectPlacement.value), w.H(w.axisFrame([0, 0, 0], [0, 0, 1], [1, 0, 0])));
  const tmp = w.make('IFCBUILDINGELEMENTPROXY', w.guid(), w.ownerHistory(), null, null, null, w.H(lp), null, null, null);
  w.setShape(tmp, [w.rep('body', 'Body', solids.some((s) => s.op === 'sweep') ? 'AdvancedSweptSolid' : solids.every((s) => s.op === 'mesh') ? 'Brep' : solids.some((s) => s.op === 'mesh') ? 'SolidModel' : 'SweptSolid', items)]);
  const I = inv4(w.storeyWorld(storey)), r3 = (v) => Math.round(v * 1000) / 1000 + 0;
  const tris = worldTris(w, tmp).map((t) => t.map((p) => apply4(I, p[0], p[1], p[2]).slice(0, 3).map(r3)));
  w.dropProduct([tmp]);
  return tris;
}

/** What every family element with a void on a host that can be cut should have: element GlobalId → { id, fam, host, storey, solids }. */
function wanted(w) {
  const out = new Map(), idx = familyIndex(w);
  if (![...idx.groups.values()].some((g) => g.fam && (g.fam.solids.some((s) => s.void) || g.fam.parts?.length))) return out;
  for (const [tid, size] of idx.sizes) {
    for (const id of idx.occ.get(tid) || []) {
      if (!w.api.GetLine(w.mid, id, false)) continue;
      const rec = readHost(w, id);
      if (!rec || !rec.hostGuid || !CUT_KINDS.includes(rec.kind)) continue;
      const fam = familyFor(w, size.family);
      if (!fam || fam.host === 'wall') continue;
      const ev = evaluateFamily(fam, { ...size.values, ...readInstance(w, id, fam) }, evalCtx(w));
      const solids = ev.ok ? [...ev.voids.values()] : [];
      const st = w.storeyOf().get(id);
      if (!solids.length || !st) continue;
      const guid = val(w.api.GetLine(w.mid, id, false).GlobalId), storey = val(w.api.GetLine(w.mid, st, false).GlobalId);
      out.set(guid, { id, fam, host: rec.hostGuid, storey, solids });
    }
  }
  return out;
}

export function syncFamilyCuts(w) {
  try {
    voidWords();
    const have = new Map(readCutters(w).filter((c) => c.derived).map((c) => [c.derived, c]));
    w._famIndex = null;
    const want = wanted(w);
    if (!want.size && !have.size) return false;
    let changed = false;
    const gone = [...have].filter(([guid]) => !want.has(guid)).map(([, c]) => c.guid);
    if (gone.length) { removeCutters(w, gone); changed = true; }
    for (const [guid, x] of want) {
      const tris = voidTris(w, x.id, x.storey, x.solids);
      if (!tris.length) continue;
      const mesh = JSON.stringify(tris.flat(2)), name = tr('fam.cut.name', { name: x.fam.name });
      const old = have.get(guid), was = old ? w.readPset(old.id, CUTTER_PSET) : null;
      if (was && String(was.Mesh) === mesh && String(was.Targets) === x.host && String(was.Storey) === x.storey) continue;
      const id = old ? old.id : w.make('IFCGROUP', w.guid(), w.ownerHistory(), w.L(name), null, w.L(CUTTER_TYPE));
      w.upsertPset(id, CUTTER_PSET, [['Shape', 'IFCLABEL', 'solid'], ['Storey', 'IFCIDENTIFIER', x.storey], ['Origin', 'IFCTEXT', '0,0,0'], ['Angles', 'IFCTEXT', '0,0,0'],
        ['Targets', 'IFCTEXT', x.host], ['Mode', 'IFCLABEL', 'cut'], ['Source', 'IFCIDENTIFIER', guid], ['Derived', 'IFCIDENTIFIER', guid], ['Mesh', 'IFCTEXT', mesh]]);
      changed = true;
    }
    if (changed) syncCutters(w);
    return changed;
  } catch (e) { console.error('family cuts', e); return false; }
}
addDerivedSync(syncFamilyCuts);   // after a delete that is not a building-tool step (ifc-edit.js)
