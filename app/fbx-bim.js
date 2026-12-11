/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: names written into the file ("Building", "Unplaced", "Colour 8a1c1c"), never shown. */
/**
 * fbx-bim.js — Export › FBX: the open IFC models as FBX binary 7.4 (0.13 ORS5.2, lane mw-fbx). DOM-free (Node tests drive it).
 * The file is written by cc-fbx (./fbx-write.js, a copy of lib/fbx/fbx-write.js written by tools/fbx/sync.mjs); this is BimCraft's
 * adapter, reading the IFC the way dae-bim.js does (every element's triangles gathered from the batches it was drawn in).
 *
 *   bimFbx(entries, { name, matrixOf(mi), isHidden(key), lift, date, spaces, progress }) → Promise<{ bytes, report }>
 *   entries = the federated models [{ mi, ifc, model, name, visible }]; matrixOf(mi) = viewer.modelMatrix.
 *
 * Tree: a node per model, its building, a node per storey (elevation order; "Unplaced" for elements on none), a node per element
 * named as in the model (Name, else class + tag). One mesh per element with the viewer's vertex normals; one material per colour
 * (sRGB colour as drawn; alpha below 1 is the material's Opacity), per triangle. No texture coordinates: the viewer's batches
 * carry none, so textures are not written. Units: metres (UnitScaleFactor 100); Y up as the viewer draws, lifted so y = 0 is the
 * first model's own level 0 (dae-bim.js daeLift). Hidden elements and spaces are left out unless asked.
 */
import { daeLift } from './dae-bim.js';
import { writeFbx } from './fbx-write.js';

const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const str = (v) => (v && typeof v === 'object' && 'value' in v ? (v.value === '' || v.value === null || v.value === undefined ? null : v.value) : v ?? null);
const hexOf = (c) => [0, 1, 2].map((k) => Math.round(Math.min(1, Math.max(0, c[k])) * 255).toString(16).padStart(2, '0')).join('');
function findType(node, type) {
  if (!node) return null;
  if (String(node.type || '').toUpperCase() === type) return node;
  for (const c of node.children || []) { const f = findType(c, type); if (f) return f; }
  return null;
}

export async function bimFbx(entries, { name = 'model', matrixOf = () => null, isHidden = null, lift = null, spaces = false, date = new Date(), progress = () => {} } = {}) {
  if (lift === null) { const first = entries.find((e) => e.visible !== false); lift = first ? daeLift(first, matrixOf(first.mi) || ID) : 0; }
  const report = { elements: 0, materials: 0, models: 0, storeys: 0, triangles: 0, skipped: { spaces: 0, hidden: 0, noShape: 0 } };
  const matOf = new Map(), materials = [];
  const material = (color) => {
    const a = Math.round((color[3] ?? 1) * 100) / 100;
    const key = hexOf(color) + (a < 1 ? '_' + Math.round(a * 100) : '');
    if (matOf.has(key)) return matOf.get(key);
    const id = 'mat' + materials.length;
    materials.push({ id, name: 'Colour ' + hexOf(color) + (a < 1 ? ' at ' + Math.round(a * 100) + ' percent' : ''), color: [0, 1, 2].map((k) => Math.min(1, Math.max(0, color[k]))), opacity: a });
    matOf.set(key, id);
    return id;
  };
  const meshes = [], nodes = [];
  const total = entries.reduce((s, e) => s + (e.visible === false ? 0 : (e.model.elements || 0) + (spaces ? e.model.spaces || 0 : 0)), 0) || 1;
  let done = 0;
  for (const e of entries) {
    if (e.visible === false) continue;
    report.models++;
    const { api } = e.ifc, mid = e.model.modelID, M = e.model, keyBase = M.keyBase || 0;
    const line = (id) => { try { return api.GetLine(mid, id, false); } catch { return null; } };
    const P = matrixOf(e.mi) || ID;
    const runs = new Map();
    for (const bt of M.batches) {
      const E = bt.elems;
      for (let k = 0; k < E.ids.length; k++) {
        const key = E.ids[k];
        let r = runs.get(key);
        if (!r) runs.set(key, (r = []));
        r.push({ bt, t0: E.t0[k], tn: E.tn[k], v0: E.v0[k], vn: E.vn[k] });
      }
    }
    const mname = String(e.name || 'model').replace(/^.*[\\/]/, '').replace(/\.ifc$/i, '');
    const bldLine = M.tree ? findType(M.tree, 'IFCBUILDING') : null;
    const bldName = (bldLine && str(line(bldLine.expressID)?.Name)) || 'Building';
    nodes.push({ name: mname, parent: -1 });
    const mIdx = nodes.length - 1;
    nodes.push({ name: bldName, parent: mIdx });
    const bIdx = nodes.length - 1;
    const storeyIdx = new Map();
    const storeyNode = (sid) => {
      if (storeyIdx.has(sid)) return storeyIdx.get(sid);
      const s = (M.storeys || []).find((x) => x.id === sid);
      nodes.push({ name: s ? s.name : 'Unplaced', parent: bIdx });
      if (s) report.storeys++;
      storeyIdx.set(sid, nodes.length - 1);
      return nodes.length - 1;
    };
    const elementNodes = [];
    for (const [key, parts] of runs) {
      const id = key - keyBase;
      const cls = M.classOf.get(id) || 'IfcBuildingElementProxy';
      if (cls === 'IfcSpace' && !spaces) { report.skipped.spaces++; continue; }
      if (isHidden && isHidden(key)) { report.skipped.hidden++; continue; }
      const ln = line(id) || {};
      const nm = str(ln.Name) || cls + (str(ln.Tag) ? ' ' + str(ln.Tag) : '');
      const pos = [], nrm = [], idx = [], triMat = [], used = [];
      let vo = 0;
      for (const r of parts) {
        const { bt } = r, ps = bt.positions, ns = bt.normals, ix = bt.indices;
        for (let v = 0; v < r.vn; v++) {
          const s = (r.v0 + v) * 3, x = ps[s], y = ps[s + 1], z = ps[s + 2];
          pos.push(P[0] * x + P[4] * y + P[8] * z + P[12], P[1] * x + P[5] * y + P[9] * z + P[13] + lift, P[2] * x + P[6] * y + P[10] * z + P[14]);
          const a = ns[s], b = ns[s + 1], c = ns[s + 2];
          const wx = P[0] * a + P[4] * b + P[8] * c, wy = P[1] * a + P[5] * b + P[9] * c, wz = P[2] * a + P[6] * b + P[10] * c;
          const l = Math.hypot(wx, wy, wz) || 1;
          nrm.push(wx / l, wy / l, wz / l);
        }
        const m = material(bt.color);
        if (!used.includes(m)) used.push(m);
        const slot = used.indexOf(m);
        for (let t = 0; t < r.tn; t++) { for (let c = 0; c < 3; c++) idx.push(ix[(r.t0 + t) * 3 + c] - r.v0 + vo); triMat.push(slot); }
        vo += r.vn;
        report.triangles += r.tn;
      }
      if (!vo) { report.skipped.noShape++; continue; }
      const mesh = { id: 'e' + e.mi + '_' + id, name: nm, positions: pos, normals: nrm, indices: idx, triMaterial: used.length > 1 ? triMat : undefined };
      meshes.push(mesh);
      elementNodes.push({ sid: M.storeyOf?.get(id) ?? 'none', node: { name: nm, mesh: mesh.id, materials: used } });
      report.elements++;
      if (++done % 200 === 0) { progress(done, total); await new Promise((r) => setTimeout(r, 0)); }
    }
    // storey nodes in elevation order, then the elements under theirs
    const order = [...(M.storeys || []).map((s) => s.id), 'none'];
    for (const sid of order) {
      const mine = elementNodes.filter((x) => (sid === 'none' ? !(M.storeys || []).some((s) => s.id === x.sid) : x.sid === sid));
      if (!mine.length) continue;
      const si = storeyNode(sid === 'none' ? '__unplaced__' : sid);
      for (const x of mine) nodes.push({ ...x.node, parent: si });
    }
  }
  progress(total, total);
  report.materials = materials.length;
  const out = writeFbx({ name, up: 'Y', unit: { name: 'm', cm: 100 }, materials, meshes, nodes }, { date, creator: 'BimCraft', outUp: 'Y' });
  return { bytes: out.bytes, report: { ...report, nodes: out.report.nodes } };
}
