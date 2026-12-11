/* SPDX-License-Identifier: Apache-2.0 */
/**
 * analytical-ifc.js — the analytical model inside the IFC file (0.14 MW.388). No DOM: tools/frame/test-analytical-ifc.mjs runs it in Node.
 * The model the panel shows (frame-analytical.js) is written as the structural analysis records of IFC4 and read back from them:
 *
 *   IfcStructuralAnalysisModel "CadCraft analytical model" (LOADING_3D), its members and connections grouped to it by IfcRelAssignsToGroup
 *   IfcStructuralPointConnection per node (Name = the node id, its position as an IfcVertexPoint of an IfcTopologyRepresentation; a
 *     support's held degrees of freedom as an IfcBoundaryNodeCondition on the connection: TRUE = held)
 *   IfcStructuralCurveMember per member (Name = the member id, its line as an IfcEdge; RIGID_JOINED_MEMBER, PIN_JOINED_MEMBER when both ends
 *     are pinned, the section, material and roll in the set CadCraft_Analytical), joined to its two connections by IfcRelConnectsStructuralMember
 *     whose boundary condition frees the released actions (FALSE = free)
 *   IfcRelAssignsToProduct: each member to the beam, column or member it came from
 * Positions are written in the file's length unit, read back to mm. Springs, load cases, slabs and walls are not written.
 *
 *   writeAnalyticalIfc(frame, analysis?) → an op for IfcEditor.modelChange (one undo step; earlier records of ours are replaced)
 *   readAnalyticalIfc(W, api, mid) → null | { name, nodes: [{ id, x, y, z }], members: [{ id, i, j, rel: { i, j }, gid, section: {…}, material: {…}, roll }], supports: [{ node, fix }], model: frame model }
 *   analyticalIfcInfo(W, api, mid) → null | { nodes, members, supports }   what the file holds (cheap)
 *   removeAnalyticalIfc() → an op that takes our records out
 */
import { op } from './model-ops.js';
import { val, ids, lengthUnitMm } from './ifc-util.js';
import { cleanFrame, FORMAT, VERSION } from './frame/frame-model.js';

export const MODEL_NAME = 'CadCraft analytical model';
export const AN_PSET = 'CadCraft_Analytical';
const ours = (api, mid, W) => {
  const out = [];
  for (const id of api.GetLineIDsWithType(mid, W.IFCSTRUCTURALANALYSISMODEL) ? vec(api.GetLineIDsWithType(mid, W.IFCSTRUCTURALANALYSISMODEL)) : []) { const l = api.GetLine(mid, id, false); if (val(l.Name) === MODEL_NAME) out.push(id); }
  return out;
};
const vec = (v) => { const a = []; for (let i = 0; i < v.size(); i++) a.push(v.get(i)); return a; };
const isH = (v) => v && typeof v === 'object' && typeof v.value === 'number' && v.type === 5;
const flagsOf = (api, mid, ref, held) => {   // a boundary condition → [6] of booleans (held / free), or null
  if (!isH(ref)) return null;
  const c = api.GetLine(mid, ref.value, false);
  const keys = ['TranslationalStiffnessX', 'TranslationalStiffnessY', 'TranslationalStiffnessZ', 'RotationalStiffnessX', 'RotationalStiffnessY', 'RotationalStiffnessZ'];
  return keys.map((k) => { const v = c[k]; if (v === null || v === undefined) return held === false ? false : false; const x = val(v); return x === true || x === 'T' || x === '.T.' || (typeof x === 'number' && x > 0); });
};

/** Our records' ids: the analysis model and everything grouped to it. */
function ourIds(w) {
  const { W, api, mid } = w, models = ours(api, mid, W), all = new Set(models);
  for (const rid of vec(api.GetLineIDsWithType(mid, W.IFCRELASSIGNSTOGROUP))) {
    const l = api.GetLine(mid, rid, false);
    if (models.includes(l.RelatingGroup?.value)) for (const h of l.RelatedObjects || []) all.add(h.value);
  }
  return [...all];
}

export function removeAnalyticalIfc() {
  return op((w) => { const list = ourIds(w); if (list.length) w.dropProduct(list); return { id: list[0] ?? 0, ids: list, made: new Map() }; });
}

export function writeAnalyticalIfc(frame) {
  const m = frame.model;
  return op((w) => {
    const list = ourIds(w);
    if (list.length) w.dropProduct(list);
    const un = w.unitMm || 1, u = (mm) => mm / un;
    const H = (id) => w.H(id), oh = w.ownerHistory();
    const bool = (v) => w.T('IFCBOOLEAN', !!v);
    const cond = (name, fix) => w.make('IFCBOUNDARYNODECONDITION', w.L(name), ...fix.map(bool));
    const at = new Map(m.nodes.map((n) => [n.id, n]));
    const vertex = new Map();
    const vp = (n) => { if (!vertex.has(n.id)) vertex.set(n.id, w.make('IFCVERTEXPOINT', H(w.point3(u(n.x), u(n.y), u(n.z))))); return vertex.get(n.id); };
    const shape = (kind, item) => w.make('IFCPRODUCTDEFINITIONSHAPE', null, null, [H(w.make('IFCTOPOLOGYREPRESENTATION', H(w.ctxOf('axis')), w.L('Reference'), w.L(kind), [H(item)]))]);
    const model = w.make('IFCSTRUCTURALANALYSISMODEL', w.guid(), oh, w.L(MODEL_NAME), null, null, 'LOADING_3D', null, null, null, null);
    const fixOf = new Map(m.supports.map((s) => [s.node, s.fix]));
    const conn = new Map(), grouped = [];
    for (const n of m.nodes) {
      const id = w.make('IFCSTRUCTURALPOINTCONNECTION', w.guid(), oh, w.L(n.id), null, null, null, H(shape('Vertex', vp(n))), fixOf.has(n.id) ? H(cond(n.id + ' support', fixOf.get(n.id))) : null, null);
      conn.set(n.id, id); grouped.push(id);
    }
    const sec = new Map(m.sections.map((s) => [s.id, s])), mat = new Map(m.materials.map((s) => [s.id, s]));
    const made = new Map();
    for (const b of m.members) {
      const a = at.get(b.i), z = at.get(b.j);
      const pinned = [b.rel.i, b.rel.j].every((r) => r[4] || r[5]);
      const edge = w.make('IFCEDGE', H(vp(a)), H(vp(z)));
      const id = w.make('IFCSTRUCTURALCURVEMEMBER', w.guid(), oh, w.L(b.id), null, null, null, H(shape('Edge', edge)), pinned ? 'PIN_JOINED_MEMBER' : 'RIGID_JOINED_MEMBER', H(w.dir(1, 0, 0)));
      grouped.push(id); made.set(b.id, id);
      for (const [end, node] of [['i', b.i], ['j', b.j]]) {
        const free = b.rel[end], hasFree = free.some(Boolean);
        w.make('IFCRELCONNECTSSTRUCTURALMEMBER', w.guid(), oh, null, null, H(id), H(conn.get(node)), hasFree ? H(cond(b.id + ' end ' + end, free.map((f) => !f))) : null, null, null, null);
      }
      const s = sec.get(b.section), g = mat.get(b.material);
      w.upsertPset(id, AN_PSET, [['Section', 'IFCLABEL', s.name], ['A', 'IFCREAL', s.A], ['Iy', 'IFCREAL', s.Iy], ['Iz', 'IFCREAL', s.Iz], ['J', 'IFCREAL', s.J], ['Material', 'IFCLABEL', g.name], ['E', 'IFCREAL', g.E], ['G', 'IFCREAL', g.G], ['Rho', 'IFCREAL', g.rho], ['Roll', 'IFCREAL', b.roll || 0], ['Element', 'IFCLABEL', frame.gidOf ? frame.gidOf(b) : String(b.id).replace(/\.\d+$/, '')]]);
      const gid = String(b.id).replace(/\.\d+$/, ''), phys = w.byGuid(gid) || w.productByGuid?.(gid);
      if (phys) w.make('IFCRELASSIGNSTOPRODUCT', w.guid(), oh, null, null, [H(id)], null, H(phys));
    }
    w.make('IFCRELASSIGNSTOGROUP', w.guid(), oh, null, null, grouped.map(H), null, H(model));
    return { id: model, ids: [model], made: new Map() };
  });
}

/** The records of ours (or another program's) → a frame model; null when the file has none. */
export function readAnalyticalIfc(W, api, mid) {
  const mids = vec(api.GetLineIDsWithType(mid, W.IFCSTRUCTURALCURVEMEMBER));
  if (!mids.length) return null;
  const unit = lengthUnitMm(api, mid) || 1;
  const pointOf = (line) => {   // a connection's position: its vertex point, else its placement
    for (const r of line.Representation ? api.GetLine(mid, line.Representation.value, false).Representations || [] : []) {
      const rep = api.GetLine(mid, r.value, false);
      for (const it of rep.Items || []) { const v = api.GetLine(mid, it.value, false); if (v.VertexGeometry) { const c = api.GetLine(mid, v.VertexGeometry.value, false).Coordinates.map((x) => val(x)); return [c[0] * unit, c[1] * unit, (c[2] ?? 0) * unit]; } }
    }
    if (line.ObjectPlacement) { const M = api.GetWorldTransformMatrix(mid, line.ObjectPlacement.value); return [M[12] * unit, M[13] * unit, M[14] * unit]; }
    return null;
  };
  const nodes = [], nodeOf = new Map(), supports = [];
  for (const cid of vec(api.GetLineIDsWithType(mid, W.IFCSTRUCTURALPOINTCONNECTION))) {
    const l = api.GetLine(mid, cid, false), p = pointOf(l);
    if (!p) continue;
    const id = val(l.Name) || 'n' + (nodes.length + 1);
    nodes.push({ id, x: p[0], y: p[1], z: p[2] }); nodeOf.set(cid, id);
    const fix = flagsOf(api, mid, l.AppliedCondition, true);
    if (fix && fix.some(Boolean)) supports.push({ node: id, fix });
  }
  const members = new Map();
  for (const sid of mids) {
    const l = api.GetLine(mid, sid, false);
    const props = {};
    for (const rid of vec(api.GetLineIDsWithType(mid, W.IFCRELDEFINESBYPROPERTIES))) {
      const r = api.GetLine(mid, rid, false);
      if (!(r.RelatedObjects || []).some((o) => o.value === sid)) continue;
      const ps = api.GetLine(mid, r.RelatingPropertyDefinition?.value, false);
      if (val(ps?.Name) !== AN_PSET) continue;
      for (const h of ps.HasProperties || []) { const p = api.GetLine(mid, h.value, false); props[val(p.Name)] = val(p.NominalValue); }
    }
    members.set(sid, { id: val(l.Name) || 'm' + sid, props, ends: [], rel: { i: Array(6).fill(false), j: Array(6).fill(false) } });
  }
  for (const rid of vec(api.GetLineIDsWithType(mid, W.IFCRELCONNECTSSTRUCTURALMEMBER))) {
    const r = api.GetLine(mid, rid, false), mb = members.get(r.RelatingStructuralMember?.value);
    if (!mb) continue;
    const node = nodeOf.get(r.RelatedStructuralConnection?.value);
    const k = mb.ends.length;
    mb.ends.push(node);
    const held = flagsOf(api, mid, r.AppliedCondition, true);
    if (held && k < 2) mb.rel[k ? 'j' : 'i'] = held.map((h) => !h);
  }
  const sections = new Map(), materials = new Map(), list = [];
  for (const mb of members.values()) {
    if (mb.ends.length !== 2 || mb.ends.includes(undefined)) continue;
    const p = mb.props, num = (k, d) => (Number.isFinite(Number(p[k])) && p[k] !== undefined ? Number(p[k]) : d);
    const sec = { name: String(p.Section ?? 'Section'), A: num('A', 1e4), Iy: num('Iy', 1e8), Iz: num('Iz', 1e8), J: num('J', 1e6) };
    const mat = { name: String(p.Material ?? 'Steel'), E: num('E', 200000), G: num('G', 77000), rho: num('Rho', 7850) };
    const sk = Object.values(sec).join('|'), mk = Object.values(mat).join('|');
    if (!sections.has(sk)) sections.set(sk, { id: 's' + (sections.size + 1), ...sec });
    if (!materials.has(mk)) materials.set(mk, { id: 'g' + (materials.size + 1), ...mat });
    list.push({ id: mb.id, i: mb.ends[0], j: mb.ends[1], section: sections.get(sk).id, material: materials.get(mk).id, roll: num('Roll', 0), rel: mb.rel, gid: String(p.Element ?? '') });
  }
  const mod = ours(api, mid, W)[0];
  const name = mod ? val(api.GetLine(mid, mod, false).Name) : '';
  const { model, warnings } = cleanFrame({ format: FORMAT, version: VERSION, name, nodes, materials: [...materials.values()], sections: [...sections.values()],
    members: list.map((b) => ({ id: b.id, i: b.i, j: b.j, section: b.section, material: b.material, roll: b.roll, rel: b.rel, from: { app: 'ifc', ref: b.gid } })),
    supports, cases: [{ id: 'D', name: 'Dead', kind: 'dead', selfWeight: 1, loads: [] }], combos: [{ id: 'C1', name: 'Dead', factors: [{ case: 'D', f: 1 }] }] });
  return { name, nodes: model.nodes, members: list, supports: model.supports, model, warnings, ours: !!mod };
}

export function analyticalIfcInfo(W, api, mid) {
  const r = readAnalyticalIfc(W, api, mid);
  return r ? { nodes: r.model.nodes.length, members: r.model.members.length, supports: r.model.supports.length, ours: r.ours } : null;
}

/** A frame the panel can run from the records of a file that has no beams, columns or braces of its own: the settings' cases (own weight, kind) and combinations are kept, loads typed on drawn members are not. */
export function frameFromFile(file, analysis, { name = '' } = {}) {
  const m = file.model, A = analysis;
  const lens = new Map(m.members.map((b) => { const a = m.nodes.find((n) => n.id === b.i), z = m.nodes.find((n) => n.id === b.j); return [b.id, Math.hypot(z.x - a.x, z.y - a.y, z.z - a.z)]; }));
  const { model, warnings } = cleanFrame({ ...m, name, cases: (A.cases || []).map((c) => ({ id: c.id, name: c.name, kind: c.kind, selfWeight: c.selfWeight, loads: [] })), combos: A.combos });
  const parts = new Map();
  for (const b of file.members) { const k = model.members.findIndex((x) => x.id === b.id); if (k >= 0 && b.gid) parts.set(b.gid, [...(parts.get(b.gid) || []), { k, s0: 0, s1: lens.get(b.id) }]); }
  return { model, parts, nodes: [], skipped: [], notes: [{ key: 'frame.note.from-file', n: model.members.length }], warnings: [...warnings, ...file.warnings], snapped: 0, totals: [], moves: [], leftOut: [], locks: [], fromFile: true };
}
