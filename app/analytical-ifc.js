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
 *   (0.15 MW.634) springs: the stiffness of a dof that is not held, as a number in the boundary condition (force / length unit)
 *   IfcStructuralLoadCase per case (self weight in SelfWeightCoefficients and the set), grouped to the model by LoadedBy; IfcStructuralLoadGroup
 *     LOAD_COMBINATION per combination, its cases attached by IfcRelAssignsToGroupByFactor
 *   IfcStructuralPointAction (node forces and moments, point loads on a member at their distance) and IfcStructuralCurveAction (full or partial
 *     line loads, constant or linear) in the case, joined to the connection or member by IfcRelConnectsStructuralActivity; GLOBAL or LOCAL coords
 *   IfcStructuralSurfaceMember (SHELL) per plate: thickness, outline as an IfcFace, joined to its four connections; IfcRelAssignsToProduct to the slab or wall
 *   IfcStructuralPlanarAction (uniform area loads on a plate, global or the plate's own z) in the case, joined to the surface member
 * Positions are written in the file's length unit, read back to mm; forces in the file's force unit.
 * A load kind the reader does not know (temperature, varying surface loads, moments per length) is listed in `leftOut`, never invented.
 * A file with beams of its own and these records: the app asks which to analyse (records by default). An answer, and the loads changed while
 * working from the records, are kept on the project in the set CadCraft_AnalysisRecords; writing or removing the records clears it.
 *
 *   writeAnalyticalIfc(frame, analysis?) → an op for IfcEditor.modelChange (one undo step; earlier records of ours are replaced)
 *   readAnalyticalIfc(W, api, mid) → null | { name, nodes: [{ id, x, y, z }], members: [{ id, i, j, rel: { i, j }, gid, section: {…}, material: {…}, roll }], supports: [{ node, fix }], model: frame model }
 *   analyticalIfcInfo(W, api, mid) → null | { nodes, members, supports }   what the file holds (cheap)
 *   removeAnalyticalIfc() → an op that takes our records out
 */
import { op } from './model-ops.js';
import { val, ids, lengthUnitMm } from './ifc-util.js';
import { cleanFrame, expandTotals, totalLines, FORMAT, VERSION } from './frame/frame-model.js';
import { floorLoadCases } from './frame/plate-bim.js';
import { plateAxes } from './frame/plate.js';
import { diaphragmsOf } from './frame/frame-concrete.js';

export const MODEL_NAME = 'CadCraft analytical model';
export const AN_PSET = 'CadCraft_Analytical';
export const CHOICE_PSET = 'CadCraft_AnalysisRecords';

/** → { source: '' | 'beams' | 'records', settings: JSON text or '' } kept on the project (untrusted). */
export function readRecordsChoice(W, api, mid) {
  const out = { source: '', settings: '' };
  const proj = vec(api.GetLineIDsWithType(mid, W.IFCPROJECT))[0];
  for (const rid of proj === undefined ? [] : vec(api.GetLineIDsWithType(mid, W.IFCRELDEFINESBYPROPERTIES))) {
    const r = api.GetLine(mid, rid, false);
    if (!(r.RelatedObjects || []).some((o) => o.value === proj)) continue;
    const ps = api.GetLine(mid, r.RelatingPropertyDefinition?.value, false);
    if (val(ps?.Name) !== CHOICE_PSET) continue;
    for (const h of ps.HasProperties || []) {
      const p = api.GetLine(mid, h.value, false), name = val(p.Name), v = String(val(p.NominalValue) ?? '');
      if (name === 'Source' && (v === 'beams' || v === 'records')) out.source = v;
      if (name === 'Settings') out.settings = v;
    }
  }
  return out;
}
/** Inside an op: keep the answer and the records' own settings on the project. */
export function putRecordsChoice(w, { source = '', settings = '' }) {
  const proj = vec(w.api.GetLineIDsWithType(w.mid, w.W.IFCPROJECT))[0];
  if (proj !== undefined) w.upsertPset(proj, CHOICE_PSET, [['Source', 'IFCLABEL', source], ['Settings', 'IFCTEXT', settings]]);
}
const clearRecordsChoice = (w) => { const c = readRecordsChoice(w.W, w.api, w.mid); if (c.source || c.settings) putRecordsChoice(w, {}); };
const ours = (api, mid, W) => {
  const out = [];
  for (const id of api.GetLineIDsWithType(mid, W.IFCSTRUCTURALANALYSISMODEL) ? vec(api.GetLineIDsWithType(mid, W.IFCSTRUCTURALANALYSISMODEL)) : []) { const l = api.GetLine(mid, id, false); if (val(l.Name) === MODEL_NAME) out.push(id); }
  return out;
};
const AX = ['X', 'Y', 'Z'];
/** +1 or −1: the normal of the outline as written (its corners in order, the file's own z of that surface) against the plate's own z of the solver. */
const zSign = (P) => {
  const d = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], e = d(P[2], P[0]), f = d(P[3], P[1]), ez = plateAxes(P).ez;
  return (e[1] * f[2] - e[2] * f[1]) * ez[0] + (e[2] * f[0] - e[0] * f[2]) * ez[1] + (e[0] * f[1] - e[1] * f[0]) * ez[2] < 0 ? -1 : 1;
};
const PREFIXN = { KILO: 1e3, MEGA: 1e6, GIGA: 1e9, HECTO: 100, DECA: 10, MILLI: 1e-3 };
/** N per force unit of the file (N when it states none). */
const forceUnitN = (api, mid, W) => {
  for (const id of vec(api.GetLineIDsWithType(mid, W.IFCSIUNIT))) { const u = api.GetLine(mid, id, false); if (val(u.UnitType) === 'FORCEUNIT') return PREFIXN[val(u.Prefix)] ?? 1; }
  return 1;
};
const KIND_ACTION = { dead: ['PERMANENT_G', 'DEAD_LOAD_G'], live: ['VARIABLE_Q', 'LIVE_LOAD_Q'], roof: ['VARIABLE_Q', 'LIVE_LOAD_Q'], wind: ['VARIABLE_Q', 'WIND_W'], snow: ['VARIABLE_Q', 'SNOW_S'], seismic: ['EXTRAORDINARY_A', 'EARTHQUAKE_E'], other: ['NOTDEFINED', 'NOTDEFINED'] };
const vec = (v) => { const a = []; for (let i = 0; i < v.size(); i++) a.push(v.get(i)); return a; };
const isH = (v) => v && typeof v === 'object' && typeof v.value === 'number' && v.type === 5;
const flagsOf = (api, mid, ref, held) => {   // a boundary condition → [6] of booleans (held / free), or null
  if (!isH(ref)) return null;
  const c = api.GetLine(mid, ref.value, false);
  const keys = ['TranslationalStiffnessX', 'TranslationalStiffnessY', 'TranslationalStiffnessZ', 'RotationalStiffnessX', 'RotationalStiffnessY', 'RotationalStiffnessZ'];
  return keys.map((k) => { const v = c[k]; if (v === null || v === undefined) return held === false ? false : false; const x = val(v); return x === true || x === 'T' || x === '.T.' || (typeof x === 'number' && x > 0); });
};

/** A boundary condition → { fix: [6] booleans (TRUE = held), k: [6] stiffness in N/mm and N·mm/rad (0 = none) }, or null. */
const springsOf = (api, mid, ref, unit, fN) => {
  if (!isH(ref)) return null;
  const c = api.GetLine(mid, ref.value, false);
  const keys = ['TranslationalStiffnessX', 'TranslationalStiffnessY', 'TranslationalStiffnessZ', 'RotationalStiffnessX', 'RotationalStiffnessY', 'RotationalStiffnessZ'];
  const fix = [], k = [];
  keys.forEach((key, i) => {
    const x = c[key] === null || c[key] === undefined ? false : val(c[key]);
    const held = x === true || x === 'T' || x === '.T.';
    fix.push(held);
    k.push(typeof x === 'number' && x > 0 ? (i < 3 ? x * fN / unit : x * fN * unit) : 0);
  });
  return { fix, k };
};

/** Our records' ids: the analysis model and everything grouped to it. */
function ourIds(w) {
  const { W, api, mid } = w, models = ours(api, mid, W), all = new Set(models);
  for (const rid of vec(api.GetLineIDsWithType(mid, W.IFCRELASSIGNSTOGROUP))) {
    const l = api.GetLine(mid, rid, false);
    if (models.includes(l.RelatingGroup?.value)) for (const h of l.RelatedObjects || []) all.add(h.value);
  }
  const groups = new Set();
  for (const mid0 of models) for (const h of api.GetLine(mid, mid0, false).LoadedBy || []) { groups.add(h.value); all.add(h.value); }
  for (const rid of vec(api.GetLineIDsWithType(mid, W.IFCRELASSIGNSTOGROUP))) {   // the actions of our cases
    const l = api.GetLine(mid, rid, false);
    if (groups.has(l.RelatingGroup?.value)) for (const h of l.RelatedObjects || []) all.add(h.value);
  }
  return [...all];
}

export function removeAnalyticalIfc() {
  return op((w) => { clearRecordsChoice(w); const list = ourIds(w); if (list.length) w.dropProduct(list); return { id: list[0] ?? 0, ids: list, made: new Map() }; });
}

export function writeAnalyticalIfc(frame) {
  const m = frame.model, wrote = { leftOut: [] };
  const run = op((w) => {
    clearRecordsChoice(w);
    const list = ourIds(w);
    const loose = list.map((id) => { const l = w.api.GetLine(w.mid, id, false); return [l?.AppliedLoad?.value, l?.AppliedCondition?.value]; }).flat().filter(Boolean);   // loads and conditions the records pointed at
    if (list.length) w.dropProduct(list);
    for (const id of loose) w.dropTree(id);
    const un = w.unitMm || 1, u = (mm) => mm / un, fN = forceUnitN(w.api, w.mid, w.W);
    const sF = (v) => w.T('IFCFORCEMEASURE', v / fN), sM = (v) => w.T('IFCTORQUEMEASURE', v / (fN * un));
    const sLF = (v) => w.T('IFCLINEARFORCEMEASURE', v * un / fN);
    const sPF = (v) => w.T('IFCPLANARFORCEMEASURE', v * un * un / fN);
    const H = (id) => w.H(id), oh = w.ownerHistory();
    const bool = (v) => w.T('IFCBOOLEAN', !!v);
    const cond = (name, fix, k) => w.make('IFCBOUNDARYNODECONDITION', w.L(name), ...fix.map((f, i) => (!f && k && k[i] > 0 ? (i < 3 ? w.T('IFCLINEARSTIFFNESSMEASURE', k[i] * un / fN) : w.T('IFCROTATIONALSTIFFNESSMEASURE', k[i] / (fN * un))) : bool(f))));
    const at = new Map(m.nodes.map((n) => [n.id, n]));
    const vertex = new Map();
    const vp = (n) => { if (!vertex.has(n.id)) vertex.set(n.id, w.make('IFCVERTEXPOINT', H(w.point3(u(n.x), u(n.y), u(n.z))))); return vertex.get(n.id); };
    const shape = (kind, item) => w.make('IFCPRODUCTDEFINITIONSHAPE', null, null, [H(w.make('IFCTOPOLOGYREPRESENTATION', H(w.ctxOf('axis')), w.L('Reference'), w.L(kind), [H(item)]))]);
    const fixOf = new Map(m.supports.map((s) => [s.node, s.fix])), kOf = new Map(m.supports.map((s) => [s.node, s.k]));
    const conn = new Map(), grouped = [];
    for (const n of m.nodes) {
      const id = w.make('IFCSTRUCTURALPOINTCONNECTION', w.guid(), oh, w.L(n.id), null, null, null, H(shape('Vertex', vp(n))), fixOf.has(n.id) ? H(cond(n.id + ' support', fixOf.get(n.id), kOf.get(n.id))) : null, null);
      conn.set(n.id, id); grouped.push(id);
    }
    const sec = new Map(m.sections.map((s) => [s.id, s])), mat = new Map(m.materials.map((s) => [s.id, s]));
    const made = new Map(), memGeom = new Map();
    for (const b of m.members) {
      const a = at.get(b.i), z = at.get(b.j);
      const pinned = [b.rel.i, b.rel.j].every((r) => r[4] || r[5]);
      const edge = w.make('IFCEDGE', H(vp(a)), H(vp(z)));
      const id = w.make('IFCSTRUCTURALCURVEMEMBER', w.guid(), oh, w.L(b.id), null, null, null, H(shape('Edge', edge)), pinned ? 'PIN_JOINED_MEMBER' : 'RIGID_JOINED_MEMBER', H(w.dir(1, 0, 0)));
      grouped.push(id); made.set(b.id, id); memGeom.set(b.id, { a, z, L: Math.hypot(z.x - a.x, z.y - a.y, z.z - a.z) });
      for (const [end, node] of [['i', b.i], ['j', b.j]]) {
        const free = b.rel[end], hasFree = free.some(Boolean);
        w.make('IFCRELCONNECTSSTRUCTURALMEMBER', w.guid(), oh, null, null, H(id), H(conn.get(node)), hasFree ? H(cond(b.id + ' end ' + end, free.map((f) => !f))) : null, null, null, null);
      }
      const s = sec.get(b.section), g = mat.get(b.material);
      w.upsertPset(id, AN_PSET, [['Section', 'IFCLABEL', s.name], ['A', 'IFCREAL', s.A], ['Iy', 'IFCREAL', s.Iy], ['Iz', 'IFCREAL', s.Iz], ['J', 'IFCREAL', s.J], ['Material', 'IFCLABEL', g.name], ['E', 'IFCREAL', g.E], ['G', 'IFCREAL', g.G], ['Rho', 'IFCREAL', g.rho], ['Roll', 'IFCREAL', b.roll || 0], ['Element', 'IFCLABEL', frame.gidOf ? frame.gidOf(b) : String(b.id).replace(/\.\d+$/, '')]]);
      const gid = String(b.id).replace(/\.\d+$/, ''), phys = w.byGuid(gid) || w.productByGuid?.(gid);
      if (phys) w.make('IFCRELASSIGNSTOPRODUCT', w.guid(), oh, null, null, [H(id)], null, H(phys));
    }
    // slabs and walls: one surface member per plate (its outline as a face), joined to its four connections
    const mat2 = new Map(m.materials.map((g) => [g.id, g])), surfaces = new Map();
    for (const p of m.plates || []) {
      const pts = p.nodes.map((n) => w.point3(u(at.get(n).x), u(at.get(n).y), u(at.get(n).z)));
      const face = w.make('IFCFACE', [H(w.make('IFCFACEOUTERBOUND', H(w.make('IFCPOLYLOOP', pts.map(H))), w.T('IFCBOOLEAN', true)))]);
      const id = w.make('IFCSTRUCTURALSURFACEMEMBER', w.guid(), oh, w.L(p.id), null, null, null, H(shape('Face', face)), 'SHELL', w.T('IFCPOSITIVELENGTHMEASURE', u(p.t)));
      grouped.push(id); surfaces.set(p.id, { id, pts, sign: zSign(p.nodes.map((n) => [at.get(n).x, at.get(n).y, at.get(n).z])) });
      for (const n of p.nodes) w.make('IFCRELCONNECTSSTRUCTURALMEMBER', w.guid(), oh, null, null, H(id), H(conn.get(n)), null, null, null, null);
      const g = mat2.get(p.material);
      w.upsertPset(id, AN_PSET, [['Material', 'IFCLABEL', g.name], ['E', 'IFCREAL', g.E], ['G', 'IFCREAL', g.G], ['Rho', 'IFCREAL', g.rho], ['Element', 'IFCLABEL', p.from?.ref || '']]);
      const phys = p.from?.ref ? w.byGuid(p.from.ref) || w.productByGuid?.(p.from.ref) : null;
      if (phys) w.make('IFCRELASSIGNSTOPRODUCT', w.guid(), oh, null, null, [H(id)], null, H(phys));
    }
    // load cases, their loads, and the combinations
    const loadGroups = [], caseId = new Map();
    const dirOf = (dir) => ({ ax: Math.max(0, 'XYZ'.indexOf(String(dir).toUpperCase())), local: dir === String(dir).toLowerCase() });
    const coords = (local) => (local ? 'LOCAL_COORDS' : 'GLOBAL_COORDS');
    const act = (cid, name, kind, load, local, rep, onto) => {
      const base = [w.guid(), oh, w.L(name), null, null, null, rep ? H(shape(rep.kind, rep.item)) : null, H(load), coords(local), null];
      const id = kind === 'point' ? w.make('IFCSTRUCTURALPOINTACTION', ...base)
        : kind === 'area' ? w.make('IFCSTRUCTURALPLANARACTION', ...base, 'TRUE_LENGTH', 'CONST')
          : w.make('IFCSTRUCTURALCURVEACTION', ...base, null, kind === 'const' ? 'CONST' : 'LINEAR');
      w.make('IFCRELCONNECTSSTRUCTURALACTIVITY', w.guid(), oh, null, null, H(onto), H(id));
      return id;
    };
    const along = (g, a) => { const t = g.L > 0 ? a / g.L : 0; return [g.a.x + (g.z.x - g.a.x) * t, g.a.y + (g.z.y - g.a.y) * t, g.a.z + (g.z.z - g.a.z) * t]; };
    const vpt = (P) => w.make('IFCVERTEXPOINT', H(w.point3(u(P[0]), u(P[1]), u(P[2]))));
    const six = (ax, v, mom) => { const o = [0, 0, 0, 0, 0, 0]; o[ax + (mom ? 3 : 0)] = v; return o; };
    const lin = (ax, v) => { const o = [0, 0, 0, 0, 0, 0]; o[ax] = v; return o; };
    const linForce = (name, o) => w.make('IFCSTRUCTURALLOADLINEARFORCE', w.L(name), ...o.slice(0, 3).map(sLF), ...[0, 0, 0].map((v) => w.T('IFCLINEARMOMENTMEASURE', v)));
    const leftOut = [];
    for (const c of expandTotals(m).cases) {
      const [at0, src] = KIND_ACTION[c.kind] || KIND_ACTION.other;
      const gid = w.make('IFCSTRUCTURALLOADCASE', w.guid(), oh, w.L(c.name), null, null, 'LOAD_CASE', at0, src, null, null, [0, 0, -(c.selfWeight || 0)].map((v) => w.T('IFCRATIOMEASURE', v)));
      caseId.set(c.id, gid); loadGroups.push(gid);
      w.upsertPset(gid, AN_PSET, [['Id', 'IFCLABEL', c.id], ['Kind', 'IFCLABEL', c.kind], ['SelfWeight', 'IFCREAL', c.selfWeight || 0]]);
      const acts = [];
      for (const l of c.loads) {
        if (l.type === 'node' && conn.has(l.node)) {
          const F = l.F;
          const load = w.make('IFCSTRUCTURALLOADSINGLEFORCE', w.L(c.id + ' ' + l.node), ...F.slice(0, 3).map(sF), ...F.slice(3).map(sM));
          const n = at.get(l.node);
          acts.push(act(c.id, l.node + ' load', 'point', load, false, { kind: 'Vertex', item: vpt([n.x, n.y, n.z]) }, conn.get(l.node)));
        } else if (l.type === 'point' && made.has(l.member)) {
          const { ax, local } = dirOf(l.dir), g = memGeom.get(l.member);
          const load = w.make('IFCSTRUCTURALLOADSINGLEFORCE', w.L(c.id + ' ' + l.member), ...six(ax, l.P).slice(0, 3).map(sF), ...[0, 0, 0].map(sM));
          acts.push(act(c.id, l.member + ' point', 'point', load, local, { kind: 'Vertex', item: vpt(along(g, l.a)) }, made.get(l.member)));
        } else if (l.type === 'udl' && made.has(l.member)) {
          const { ax, local } = dirOf(l.dir), g = memGeom.get(l.member);
          const a = Math.max(0, l.a ?? 0), b = Math.min(g.L, l.b ?? g.L), w2 = l.w2 ?? l.w, flat = Math.abs(w2 - l.w) < 1e-12;
          const load = flat ? linForce(c.id + ' ' + l.member, lin(ax, l.w))
            : w.make('IFCSTRUCTURALLOADCONFIGURATION', w.L(c.id + ' ' + l.member), [H(linForce('start', lin(ax, l.w))), H(linForce('end', lin(ax, w2)))], [[w.T('IFCLENGTHMEASURE', 0)], [w.T('IFCLENGTHMEASURE', u(b - a))]]);
          const edge = w.make('IFCEDGE', H(vpt(along(g, a))), H(vpt(along(g, b))));
          acts.push(act(c.id, l.member + ' line', flat ? 'const' : 'linear', load, local, { kind: 'Edge', item: edge }, made.get(l.member)));
        } else if (l.type === 'area' && surfaces.has(l.plate)) {
          const s = surfaces.get(l.plate), local = l.dir === 'n', ax = local ? 2 : Math.max(0, 'XYZ'.indexOf(l.dir));
          const load = w.make('IFCSTRUCTURALLOADPLANARFORCE', w.L(c.id + ' ' + l.plate), ...lin(ax, local ? l.p * s.sign : l.p).slice(0, 3).map(sPF));
          const face = w.make('IFCFACE', [H(w.make('IFCFACEOUTERBOUND', H(w.make('IFCPOLYLOOP', s.pts.map(H))), w.T('IFCBOOLEAN', true)))]);
          acts.push(act(c.id, l.plate + ' area', 'area', load, local, { kind: 'Face', item: face }, s.id));
        } else leftOut.push({ kind: String(l.type), case: c.id });
      }
      if (acts.length) w.make('IFCRELASSIGNSTOGROUP', w.guid(), oh, null, null, acts.map(H), null, H(gid));
    }
    for (const k of m.combos) {
      const cg = w.make('IFCSTRUCTURALLOADGROUP', w.guid(), oh, w.L(k.name), null, null, 'LOAD_COMBINATION', 'NOTDEFINED', 'NOTDEFINED', null, null);
      loadGroups.push(cg);
      w.upsertPset(cg, AN_PSET, [['Id', 'IFCLABEL', k.id], ['Limit', 'IFCLABEL', k.limit || ''], ['Clause', 'IFCLABEL', k.clause || '']]);
      for (const f of k.factors) if (caseId.has(f.case)) w.make('IFCRELASSIGNSTOGROUPBYFACTOR', w.guid(), oh, null, null, [H(caseId.get(f.case))], null, H(cg), w.T('IFCRATIOMEASURE', f.f));
    }
    const model = w.make('IFCSTRUCTURALANALYSISMODEL', w.guid(), oh, w.L(MODEL_NAME), null, null, 'LOADING_3D', null, loadGroups.map(H), null, null);
    w.make('IFCRELASSIGNSTOGROUP', w.guid(), oh, null, null, grouped.map(H), null, H(model));
    wrote.leftOut = leftOut;
    return { id: model, ids: [model], made: new Map() };
  });
  Object.defineProperty(run, 'leftOut', { get: () => wrote.leftOut });   // load kinds not written, known once the op has run
  return run;
}

/** The records of ours (or another program's) → a frame model; null when the file has none. */
export function readAnalyticalIfc(W, api, mid) {
  const mids = vec(api.GetLineIDsWithType(mid, W.IFCSTRUCTURALCURVEMEMBER));
  const surf = vec(api.GetLineIDsWithType(mid, W.IFCSTRUCTURALSURFACEMEMBER));
  if (!mids.length && !surf.length) return null;
  const unit = lengthUnitMm(api, mid) || 1, fN = forceUnitN(api, mid, W);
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
    const sp = springsOf(api, mid, l.AppliedCondition, unit, fN);
    if (sp && (sp.fix.some(Boolean) || sp.k.some((v) => v > 0))) supports.push(sp.k.some((v) => v > 0) ? { node: id, fix: sp.fix, k: sp.k } : { node: id, fix: sp.fix });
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
  const leftOut = [];
  const { plates, cases, combos, loadsRead } = readLoadsAndPlates({ W, api, mid, unit, fN, mod, surf, nodes, members, list, sections, materials, leftOut });
  const frameObj = { format: FORMAT, version: VERSION, name, nodes, materials: [...materials.values()], sections: [...sections.values()],
    members: list.map((b) => ({ id: b.id, i: b.i, j: b.j, section: b.section, material: b.material, roll: b.roll, rel: b.rel, from: { app: 'ifc', ref: b.gid } })),
    supports, cases: cases.length ? cases : [{ id: 'D', name: 'Dead', kind: 'dead', selfWeight: 1, loads: [] }],
    combos: combos.length ? combos : [{ id: 'C1', name: 'Dead', factors: [{ case: 'D', f: 1 }] }] };
  if (plates.length) frameObj.plates = plates;
  const { model, warnings } = cleanFrame(frameObj);
  return { name, nodes: model.nodes, members: list, supports: model.supports, model, warnings, ours: !!mod, leftOut, loadsRead, hasCases: cases.length > 0, surfaceMembers: plates.length };
}

/** Load cases, loads, combinations and surface members of a file → pieces for the frame model; kinds it does not know go to leftOut. */
function readLoadsAndPlates(c) {
  const { W, api, mid, unit, fN, mod, surf, nodes, list, sections, materials, leftOut } = c;
  const line = (id) => api.GetLine(mid, id, false);
  const typeOf = (id) => { try { return String(api.GetNameFromTypeCode(api.GetLineType(mid, id)) || '').toUpperCase(); } catch (e) { return ''; } };
  const psets = new Map();   // object id → our set's values
  for (const rid of vec(api.GetLineIDsWithType(mid, W.IFCRELDEFINESBYPROPERTIES))) {
    const r = line(rid), ps = isH(r.RelatingPropertyDefinition) ? line(r.RelatingPropertyDefinition.value) : null;
    if (!ps || val(ps.Name) !== AN_PSET) continue;
    const props = {};
    for (const h of ps.HasProperties || []) { const p = line(h.value); props[val(p.Name)] = val(p.NominalValue); }
    for (const o of r.RelatedObjects || []) psets.set(o.value, props);
  }
  const num = (v, d) => (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
  const posOf = new Map(nodes.map((n) => [n.id, n]));
  // ---- surface members → plates
  const plates = [], used = new Set();
  const loopPts = (sid) => {
    const l = line(sid);
    for (const r of l.Representation ? line(l.Representation.value).Representations || [] : []) for (const it of line(r.value).Items || []) {
      const f = line(it.value);
      for (const bh of f.Bounds || []) { const bd = line(bh.value), lp = line(bd.Bound.value); if (lp.Polygon) return lp.Polygon.map((h) => line(h.value).Coordinates.map((x) => val(x) * unit)); }
    }
    return null;
  };
  for (const sid of surf) {
    const l = line(sid), pts = loopPts(sid), pid = val(l.Name) || 's' + sid;
    const ids4 = pts ? pts.map((p) => nodes.find((n) => Math.hypot(n.x - p[0], n.y - p[1], n.z - (p[2] ?? 0)) < 0.01)?.id) : [];
    const t = num(val(l.Thickness), 0) * unit;
    if (ids4.length !== 4 || ids4.includes(undefined) || new Set(ids4).size !== 4 || !(t > 0)) { leftOut.push({ kind: 'surface member', id: pid }); continue; }   // i18n-ignore: left-out records: only their count reaches the person, kinds are internal
    const p = psets.get(sid) || {};
    const mat = { name: String(p.Material ?? 'Concrete'), E: num(p.E, 30000), G: num(p.G, 12500), rho: num(p.Rho, 2400) };
    const mk = Object.values(mat).join('|');
    if (!materials.has(mk)) materials.set(mk, { id: 'g' + (materials.size + 1), ...mat });
    plates.push({ id: pid, nodes: ids4, t, material: materials.get(mk).id, from: { app: 'ifc', ref: String(p.Element ?? '') } });
  }
  for (const sid of surf) used.add(sid);
  // ---- load groups
  const caseIds = vec(api.GetLineIDsWithType(mid, W.IFCSTRUCTURALLOADCASE));
  const modelLoaded = mod ? (line(mod).LoadedBy || []).map((h) => h.value) : [];
  caseIds.sort((x, y) => (modelLoaded.indexOf(x) < 0 ? 1e9 : modelLoaded.indexOf(x)) - (modelLoaded.indexOf(y) < 0 ? 1e9 : modelLoaded.indexOf(y)) || x - y);
  const caseOf = new Map(), cases = [];
  for (const gid of caseIds) {
    const l = line(gid), p = psets.get(gid) || {};
    const kind = ['dead', 'live', 'roof', 'wind', 'snow', 'seismic', 'other'].includes(p.Kind) ? p.Kind : ({ DEAD_LOAD_G: 'dead', LIVE_LOAD_Q: 'live', WIND_W: 'wind', SNOW_S: 'snow', EARTHQUAKE_E: 'seismic' }[val(l.ActionSource)] || 'other');
    const sw = p.SelfWeight !== undefined ? num(p.SelfWeight, 0) : -num((l.SelfWeightCoefficients || []).map((x) => val(x))[2], 0);
    const cid = String(p.Id || 'L' + (cases.length + 1));
    cases.push({ id: cid, name: val(l.Name) || cid, kind, selfWeight: sw, loads: [] }); caseOf.set(gid, cases[cases.length - 1]);
  }
  // member / connection of each action
  const target = new Map();
  for (const rid of vec(api.GetLineIDsWithType(mid, W.IFCRELCONNECTSSTRUCTURALACTIVITY))) { const r = line(rid); target.set(r.RelatedStructuralActivity?.value, r.RelatingElement?.value); }
  const groupOf = new Map();
  for (const rid of vec(api.GetLineIDsWithType(mid, W.IFCRELASSIGNSTOGROUP))) { const r = line(rid); if (caseOf.has(r.RelatingGroup?.value)) for (const h of r.RelatedObjects || []) groupOf.set(h.value, r.RelatingGroup.value); }
  // map the file's connection / member ids to ours
  const nodeByConn = new Map();
  for (const cid of vec(api.GetLineIDsWithType(mid, W.IFCSTRUCTURALPOINTCONNECTION))) nodeByConn.set(cid, val(line(cid).Name));
  const memByLine = new Map(), mlist = new Map(list.map((b) => [b.id, b]));
  for (const sid of vec(api.GetLineIDsWithType(mid, W.IFCSTRUCTURALCURVEMEMBER))) { const nm = val(line(sid).Name); if (mlist.has(nm)) memByLine.set(sid, mlist.get(nm)); }
  const pt = (vid) => { const v = line(vid); if (!v.VertexGeometry) return null; return line(v.VertexGeometry.value).Coordinates.map((x) => val(x) * unit); };
  const repPts = (l) => {
    const out = [];
    for (const r of l.Representation ? line(l.Representation.value).Representations || [] : []) for (const it of line(r.value).Items || []) {
      const e = line(it.value);
      if (e.VertexGeometry) out.push(pt(it.value));
      else if (e.EdgeStart) out.push(pt(e.EdgeStart.value), pt(e.EdgeEnd.value));
    }
    return out.filter(Boolean);
  };
  const axisOf = (b) => { const A = posOf.get(b.i), Z = posOf.get(b.j), L = Math.hypot(Z.x - A.x, Z.y - A.y, Z.z - A.z); return { A, L, e: [(Z.x - A.x) / L, (Z.y - A.y) / L, (Z.z - A.z) / L] }; };
  const proj = (g, P) => Math.max(0, Math.min(g.L, (P[0] - g.A.x) * g.e[0] + (P[1] - g.A.y) * g.e[1] + (P[2] - g.A.z) * g.e[2]));
  const kinds = { single: W.IFCSTRUCTURALLOADSINGLEFORCE, linear: W.IFCSTRUCTURALLOADLINEARFORCE };
  const SURFACE = [W.IFCSTRUCTURALSURFACEACTION, W.IFCSTRUCTURALPLANARACTION].filter((x) => x !== undefined);
  const ACTS = [W.IFCSTRUCTURALPOINTACTION, W.IFCSTRUCTURALCURVEACTION, ...SURFACE].filter((x) => x !== undefined);
  const plateOf = new Map();
  for (const sid of surf) { const p = plates.find((q) => q.id === (val(line(sid).Name) || 's' + sid)); if (p) plateOf.set(sid, p); }
  const nm = (v) => (v === null || v === undefined ? 0 : num(val(v), 0));
  let loadsRead = 0;
  const normalOf = (p) => {
    const q = p.nodes.map((n) => posOf.get(n)), d = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z], e = d(q[2], q[0]), f = d(q[3], q[1]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], L = Math.hypot(...n) || 1;
    return n.map((x) => x / L);
  };
  for (const type of ACTS) for (const aid of vec(api.GetLineIDsWithType(mid, type))) {
    const a = line(aid), cs = caseOf.get(groupOf.get(aid)), what = typeOf(aid).replace(/^IFCSTRUCTURAL/, '').toLowerCase();
    if (!cs) { leftOut.push({ kind: what + ' outside a load case', id: val(a.Name) || String(aid) }); continue; }   // i18n-ignore: left-out records: only their count reaches the person, kinds are internal
    if (SURFACE.includes(type)) {
      const plate = plateOf.get(target.get(aid)), f = isH(a.AppliedLoad) && typeOf(a.AppliedLoad.value) === 'IFCSTRUCTURALLOADPLANARFORCE' ? line(a.AppliedLoad.value) : null;
      const ownAxes = val(a.GlobalOrLocal) === 'LOCAL_COORDS', projected = val(a.ProjectedOrTrue) === 'PROJECTED_LENGTH', shapeOf = val(a.PredefinedType);
      const v = f ? [nm(f.PlanarForceX), nm(f.PlanarForceY), nm(f.PlanarForceZ)].map((x) => x * fN / (unit * unit)) : null;
      // uniform only: along a global direction, or the plate's own z (its in-plane axes are not ours to guess)
      if (!plate || !v || (shapeOf && !['CONST', 'NOTDEFINED'].includes(shapeOf)) || (ownAxes && (projected || v[0] || v[1]))) { leftOut.push({ kind: 'surface action', case: cs.id }); continue; }   // i18n-ignore: left-out records: only their count reaches the person, kinds are internal
      const nrm = projected ? normalOf(plate) : null, sign = ownAxes ? zSign(plate.nodes.map((n) => [posOf.get(n).x, posOf.get(n).y, posOf.get(n).z])) : 1;
      for (let k = 0; k < 3; k++) {
        const p = v[k] * sign * (projected ? Math.abs(nrm[k]) : 1);   // a projected value: the same total force over the true area
        if (Math.abs(p) > 1e-12) { cs.loads.push({ type: 'area', plate: plate.id, dir: ownAxes ? 'n' : AX[k], p }); loadsRead++; }
      }
      continue;
    }
    const ld = isH(a.AppliedLoad) ? line(a.AppliedLoad.value) : null, lt = ld ? typeOf(a.AppliedLoad.value) : '';
    const local = val(a.GlobalOrLocal) === 'LOCAL_COORDS', tg = target.get(aid);
    const mem = memByLine.get(tg), nodeId = nodeByConn.get(tg);
    const dirs = (k) => (local ? ['x', 'y', 'z'][k] : AX[k]);
    if (lt === 'IFCSTRUCTURALLOADSINGLEFORCE' && type === W.IFCSTRUCTURALPOINTACTION) {
      const F = [nm(ld.ForceX) * fN, nm(ld.ForceY) * fN, nm(ld.ForceZ) * fN, nm(ld.MomentX) * fN * unit, nm(ld.MomentY) * fN * unit, nm(ld.MomentZ) * fN * unit];
      if (nodeId && posOf.has(nodeId)) { if (F.some((v) => v)) { cs.loads.push({ type: 'node', node: nodeId, F }); loadsRead++; } }
      else if (mem) {
        const g = axisOf(mem), P = repPts(a)[0], at = P ? proj(g, P) : g.L / 2;
        for (let k = 0; k < 3; k++) if (F[k]) { cs.loads.push({ type: 'point', member: mem.id, dir: dirs(k), P: F[k], a: at }); loadsRead++; }
        if (F.slice(3).some((v) => v)) leftOut.push({ kind: 'moment on a member', case: cs.id });   // i18n-ignore: left-out records: only their count reaches the person, kinds are internal
      } else leftOut.push({ kind: 'point action on an unknown item', case: cs.id });   // i18n-ignore: left-out records: only their count reaches the person, kinds are internal
    } else if (type === W.IFCSTRUCTURALCURVEACTION && mem && (lt === 'IFCSTRUCTURALLOADLINEARFORCE' || lt === 'IFCSTRUCTURALLOADCONFIGURATION')) {
      const g = axisOf(mem), lf = (x) => [nm(x.LinearForceX) * fN / unit, nm(x.LinearForceY) * fN / unit, nm(x.LinearForceZ) * fN / unit];
      let w1, w2, span = null;
      const P = repPts(a);
      if (P.length >= 2) span = [proj(g, P[0]), proj(g, P[1])].sort((x, y) => x - y);
      if (lt === 'IFCSTRUCTURALLOADCONFIGURATION') {
        const vs = (ld.Values || []).map((h) => line(h.value));
        if (vs.length < 2 || typeOf(ld.Values[0].value) !== 'IFCSTRUCTURALLOADLINEARFORCE') { leftOut.push({ kind: 'line load configuration', case: cs.id }); continue; }   // i18n-ignore: left-out records: only their count reaches the person, kinds are internal
        w1 = lf(vs[0]); w2 = lf(vs[vs.length - 1]);
      } else { w1 = lf(ld); w2 = w1; }
      if ([ld.LinearMomentX, ld.LinearMomentY, ld.LinearMomentZ].some((v) => nm(v))) leftOut.push({ kind: 'line moment', case: cs.id });   // i18n-ignore: left-out records: only their count reaches the person, kinds are internal
      for (let k = 0; k < 3; k++) if (w1[k] || w2[k]) {
        const o = { type: 'udl', member: mem.id, dir: dirs(k), w: w1[k] };
        if (w2[k] !== w1[k]) o.w2 = w2[k];
        if (span && (span[0] > 1e-6 || span[1] < g.L - 1e-6)) { o.a = span[0]; o.b = span[1]; }
        cs.loads.push(o); loadsRead++;
      }
    } else leftOut.push({ kind: lt ? lt.replace(/^IFCSTRUCTURALLOAD/, '').toLowerCase() + ' load' : 'load', case: cs.id });
  }
  // ---- combinations
  const combos = [], byGroup = new Map();
  for (const gid of vec(api.GetLineIDsWithType(mid, W.IFCSTRUCTURALLOADGROUP))) {
    const l = line(gid);
    if (val(l.PredefinedType) !== 'LOAD_COMBINATION') continue;
    const p = psets.get(gid) || {}, cid = String(p.Id || 'C' + (combos.length + 1));
    const k = { id: cid, name: val(l.Name) || cid, factors: [] };
    if (p.Limit === 'strength' || p.Limit === 'service') { k.limit = p.Limit; k.clause = String(p.Clause || ''); }
    combos.push(k); byGroup.set(gid, k);
  }
  for (const rid of vec(api.GetLineIDsWithType(mid, W.IFCRELASSIGNSTOGROUPBYFACTOR))) {
    const r = line(rid), k = byGroup.get(r.RelatingGroup?.value);
    if (k) for (const h of r.RelatedObjects || []) { const cs = caseOf.get(h.value); if (cs) k.factors.push({ case: cs.id, f: nm(r.Factor) }); }
  }
  if (cases.length && !combos.length) for (const cs of cases) combos.push({ id: 'C' + cs.id, name: cs.name, factors: [{ case: cs.id, f: 1 }] });
  void used; void kinds; void sections;
  return { plates, cases, combos, loadsRead };
}

export function analyticalIfcInfo(W, api, mid) {
  const r = readAnalyticalIfc(W, api, mid);
  return r ? { nodes: r.model.nodes.length, members: r.model.members.length, supports: r.model.supports.length, plates: r.surfaceMembers, cases: r.model.cases.length, combos: r.model.combos.length, loads: r.loadsRead, leftOut: r.leftOut.length, ours: r.ours } : null;
}

/** The settings the panel starts from when the records hold load cases: their cases (loads named by member id), their combinations. Area loads are not
 *  settings (the panel has no row for them): frameFromFile takes them from the records, case by case. */
export function settingsFromFile(file, base) {
  const m = file.model, at = new Map(m.nodes.map((n) => [n.id, n]));
  const cases = m.cases.map((c) => ({ id: c.id, name: c.name, kind: c.kind, selfWeight: c.selfWeight, loads: c.loads.filter((l) => l.type !== 'area').map((l) => (l.type === 'node' ? { type: 'node', at: [at.get(l.node).x, at.get(l.node).y, at.get(l.node).z], F: l.F } : { ...l })) }));
  return { ...base, cases, combos: m.combos.map((k) => ({ ...k, factors: k.factors.map((f) => ({ ...f })) })) };
}

/** A frame the panel can run from the records (a file with no beams of its own, or the records chosen over the beams): the settings' cases and
 *  combinations are used, the records' area loads added to their case. A load that names a beam (not a member of the records) goes onto the
 *  members that came from that beam, in their order along it. */
export function frameFromFile(file, analysis, { name = '' } = {}) {
  const m = file.model, A = analysis, nodes = m.nodes;
  const near = (p) => nodes.find((n) => Math.hypot(n.x - p[0], n.y - p[1], n.z - p[2]) <= 1)?.id;
  const lens = new Map(m.members.map((b) => { const a = m.nodes.find((n) => n.id === b.i), z = m.nodes.find((n) => n.id === b.j); return [b.id, Math.hypot(z.x - a.x, z.y - a.y, z.z - a.z)]; }));
  const parts = new Map();
  const piece = (id) => Number((/\.(\d+)$/.exec(id) || [])[1] || 0);
  for (const b of [...file.members].sort((x, y) => piece(x.id) - piece(y.id))) {
    const k = m.members.findIndex((x) => x.id === b.id);
    if (k < 0 || !b.gid) continue;
    const list = parts.get(b.gid) || [], s0 = list.at(-1)?.s1 ?? 0;
    parts.set(b.gid, [...list, { k, s0, s1: s0 + lens.get(b.id) }]);
  }
  const lengthOf = (id) => lens.get(id) ?? parts.get(id)?.at(-1)?.s1 ?? 0;
  const onMembers = (l) => {
    if (l.type === 'floor') return [];
    if (l.type === 'node') return [{ type: 'node', node: near(l.at), F: l.F }];
    if (lens.has(l.member)) return [l];
    const list = parts.get(l.member);
    if (!list) return [];
    if (l.type === 'point') { const q = list.find((x) => l.a >= x.s0 - 1e-9 && l.a <= x.s1 + 1e-9) || list[list.length - 1]; return [{ type: 'point', member: m.members[q.k].id, dir: l.dir, P: l.P, a: Math.max(0, l.a - q.s0) }]; }
    const a0 = l.a ?? 0, b0 = l.b ?? list.at(-1).s1, w2 = l.w2 ?? l.w, wAt = (x) => (b0 > a0 ? l.w + (w2 - l.w) * (x - a0) / (b0 - a0) : l.w);
    return list.flatMap((q) => { const x0 = Math.max(a0, q.s0), x1 = Math.min(b0, q.s1); return x1 - x0 > 1e-6 ? [{ type: 'udl', member: m.members[q.k].id, dir: l.dir, w: wAt(x0), w2: wAt(x1), a: x0 - q.s0, b: x1 - q.s0 }] : []; });
  };
  let nArea = 0;
  const cases = (A.cases || []).map((c) => {
    const area = file.hasCases ? (m.cases.find((q) => q.id === c.id)?.loads || []).filter((l) => l.type === 'area') : [];
    nArea += area.length;
    return { id: c.id, name: c.name, kind: c.kind, selfWeight: c.selfWeight, loads: [...totalLines(c.loads || [], lengthOf).flatMap(onMembers), ...area] };
  });
  const raw = { ...m, name, cases, combos: A.combos, diaphragms: diaphragmsOf(A.concrete?.floors) };
  floorLoadCases(raw, A.cases || []);   // pressures typed for the slabs while working from the records
  const { model, warnings } = cleanFrame(raw);
  const notes = [{ key: 'frame.note.from-file', n: model.members.length }];
  if (nArea) notes.push({ key: 'frame.note.file-area', n: nArea });
  return { model, parts, nodes: model.nodes.map((n) => ({ id: n.id, p: [n.x, n.y, n.z] })), skipped: [], notes, warnings: [...warnings, ...file.warnings], leftOutFile: file.leftOut || [], snapped: 0, totals: [], moves: [], leftOut: [], locks: [], fromFile: true };
}
