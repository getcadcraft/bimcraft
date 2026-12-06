/* SPDX-License-Identifier: Apache-2.0 */
/**
 * ifc-write.js — what Fluid power 3D writes into (and reads back from) the open BimCraft model, through BimCraft's ModelWriter.
 * Everything that takes `w` runs inside api.model.write(label, fn) (one undo step) or api.model.read(fn). Redo runs fn again, so nothing
 * here uses a clock or a random number: GlobalIds come from the writer, and what is found is found by GlobalId.
 *
 *   writeComponent(w, api, storey, spec)   a placeholder body for a diagram part (or the link on an element that is already there) + its ports
 *   writeHose(w, api, storey, hose)        IfcPipeSegment FLEXIBLESEGMENT, IfcSweptDiskSolid along the sampled centre line, two ports,
 *                                          IfcRelConnectsPorts to the component ports (so the app's Clash check leaves the joined ends out)
 *   writeCircuit(w, text, meta)            the linked circuit kept in the model: one IfcGroup + property set CadCraft_FluidCircuit (chunks)
 *   dropHoses(w, guids)                    hoses (with their ports and port relations) removed
 *   readLinked(w)                          every element that carries CadCraft_FluidLink / CadCraft_Hose, as plain data
 *   readCircuit(w)                         the circuit text kept in the model, or null
 *
 * All lengths in mm (the storey's plan axes, z above the level), as everywhere in BimCraft's add-on API. This file is the only one that
 * knows IFC; the engine (lib/) and the panel (ui/) deal in plain data. Imports of the app's own modules are why it is a host file.
 */
import { ids, val } from '../../ifc-util.js';
import { portsOfElement } from '../../mep/equipment.js';

export const PSET = { link: 'CadCraft_FluidLink', hose: 'CadCraft_Hose', circuit: 'CadCraft_FluidCircuit', tube: 'CadCraft_BentTube', manifold: 'CadCraft_Manifold' };
export const GROUP_NAME = 'Fluid power circuit';
const CHUNK = 30000;
const R6 = (v) => Math.round(v * 1e6) / 1e6;

/** Classes an element of ours can have (a Library object linked to a diagram part can be any product with ports). */
const READ_CLASSES = ['IFCPIPESEGMENT', 'IFCPIPEFITTING', 'IFCACTUATOR', 'IFCVALVE', 'IFCPUMP', 'IFCTANK', 'IFCFILTER', 'IFCFLOWCONTROLLER', 'IFCFLOWMOVINGDEVICE',
  'IFCFLOWSTORAGEDEVICE', 'IFCFLOWTREATMENTDEVICE', 'IFCFLOWFITTING', 'IFCFLOWSEGMENT', 'IFCDISTRIBUTIONELEMENT', 'IFCDISTRIBUTIONCHAMBERELEMENT', 'IFCBUILDINGELEMENTPROXY', 'IFCENERGYCONVERSIONDEVICE', 'IFCFLOWINSTRUMENT'];

/**
 * IFC class per diagram part type: [class, ObjectType text, predefined type (IFC4)]. A class without a predefined type passes null.
 * Checked against the web-ifc IFC4 schema on 2026-12-02: all of these exist; IfcDistributionElement takes no PredefinedType.
 */
// i18n-ignore-start: the ObjectType text is written into the IFC file as written
export const CLASS_OF = {
  cylinder2: ['IFCACTUATOR', 'Hydraulic cylinder', 'HYDRAULIC'], cylinder1: ['IFCACTUATOR', 'Single-acting cylinder', 'HYDRAULIC'],
  valve22: ['IFCVALVE', 'Directional valve', 'NOTDEFINED'], valve32: ['IFCVALVE', 'Directional valve', 'NOTDEFINED'], valve42: ['IFCVALVE', 'Directional valve', 'NOTDEFINED'],
  valve43: ['IFCVALVE', 'Directional valve', 'NOTDEFINED'], valve52: ['IFCVALVE', 'Directional valve', 'NOTDEFINED'],
  relief: ['IFCVALVE', 'Pressure relief valve', 'PRESSURERELIEF'], reducing: ['IFCVALVE', 'Pressure reducing valve', 'PRESSUREREDUCING'], check: ['IFCVALVE', 'Check valve', 'CHECK'],
  throttle: ['IFCVALVE', 'Flow control valve', 'FLOWREGULATING'], orifice: ['IFCVALVE', 'Orifice', 'NOTDEFINED'], flowcontrol: ['IFCVALVE', 'Flow control valve', 'FLOWREGULATING'],
  pump: ['IFCPUMP', 'Hydraulic pump', 'NOTDEFINED'], motor: ['IFCPUMP', 'Hydraulic motor', 'NOTDEFINED'], tank: ['IFCTANK', 'Reservoir', 'NOTDEFINED'], reservoir: ['IFCTANK', 'Air reservoir', 'NOTDEFINED'],
  accumulator: ['IFCTANK', 'Accumulator', 'NOTDEFINED'], filter: ['IFCFILTER', 'Filter', 'NOTDEFINED'],
  default: ['IFCDISTRIBUTIONELEMENT', 'Fluid power part', null],
};
// i18n-ignore-end
export const classFor = (type) => CLASS_OF[type] || CLASS_OF.default;

/** Row builders for a property set: [name, IFC type, value]. Lengths are written in the file's unit (w.u) and read back as mm (readLinked). */
const LB = (n, v) => [n, 'IFCLABEL', String(v ?? '')];
const TX = (n, v) => [n, 'IFCTEXT', String(v ?? '')];
const LEN = (w, n, mm) => (Number.isFinite(mm) ? [n, 'IFCLENGTHMEASURE', R6(w.u(mm))] : null);
const RL = (n, v) => (Number.isFinite(v) ? [n, 'IFCREAL', R6(v)] : null);
const compact = (rows) => rows.filter(Boolean);
const frame3 = (ax) => {
  const L = Math.hypot(...ax) || 1, z = ax.map((x) => x / L), a = Math.abs(z[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const x = [a[1] * z[2] - a[2] * z[1], a[2] * z[0] - a[0] * z[2], a[0] * z[1] - a[1] * z[0]], xl = Math.hypot(...x) || 1;
  return { z, x: x.map((v) => v / xl) };
};
/** A record's props (the engine's hoseRecord / tubeRecord / manifoldRecord) as property rows. Numbers are written as IFCREAL in mm / Pa / degrees as the engine gives them (readLinked reads them back unchanged). */
export const rowsOf = (props) => Object.entries(props || {}).filter(([, v]) => v !== null && v !== undefined).map(([n, v]) => (typeof v === 'number' ? [n, 'IFCREAL', R6(v)]
  : typeof v === 'boolean' ? [n, 'IFCLABEL', String(v)] : (String(v).length > 200 || /^[\[{]/.test(String(v))) ? [n, 'IFCTEXT', String(v)] : [n, 'IFCLABEL', String(v)]));
const enumOf = (w, v) => (w.v4 ? w.E(v) : null);

/** The element line (class args differ by whether the class has a PredefinedType): (GlobalId, Owner, Name, Desc, ObjectType, Placement, Representation, Tag [, Predefined]). */
function makeElement(w, cls, name, desc, objectType, lp, tag, predefined) {
  const head = [w.gid(), w.ownerHistory(), w.L(name), w.X(desc), w.L(objectType), w.H(lp), null, w.L(tag)];
  if (!w.v4) throw new Error('fp3d.err.ifc4');
  const id = w.make(cls, ...head, ...(predefined ? [enumOf(w, predefined)] : []));
  return id;
}
function style(w, id, name, rgb) { try { const s = w.surfaceStyle(name, rgb, 0); for (const it of w.bodyItemsOf(id)) w.styleItem(it, s); } catch (e) { /* colour only */ } }

/**
 * A component of the circuit.
 * spec: { id? (an element already there: only the link and the ports are written), tag, part (diagram part id), type (diagram part type), objectType?, at [x,y,z], mesh { positions, indices } (mm, element axes),
 *         ports [{ name, x, y, z, axis, size, diagramPort }], link { circuit, hash }, params (JSON text) }
 * → { id, guid, ports: [{ id, name }] }
 */
export function writeComponent(w, api, storeyId, spec) {
  let id = spec.id || null, guid = null;
  if (!id) {
    const stLine = w.api.GetLine(w.mid, storeyId, false);
    const lp = w.placeAt(stLine.ObjectPlacement.value, spec.at[0], spec.at[1], spec.at[2], 0);
    const [cls, defType, predef] = classFor(spec.type);
    id = makeElement(w, cls, spec.tag || spec.part, 'Placeholder for diagram part ' + spec.part + ' (Fluid power 3D)', spec.objectType || defType, lp, spec.part, predef);   // i18n-ignore: file content
    guid = w.guidOf(id);
    w.noteGuid(guid, id);
    const body = w.bodyItems({ type: 'mesh', positions: spec.mesh.positions, indices: spec.mesh.indices });
    w.setShape(id, [w.rep('body', 'Body', body.type, body.items)]);
    style(w, id, 'Fluid power 3D placeholder', [0.36, 0.5, 0.62]);   // i18n-ignore: style name in the file
    w.contain(id, storeyId);
  } else guid = w.guidOf(id);
  const made = spec.ports && spec.ports.length ? api.mep.addPorts(w, id, spec.ports.map((p) => ({ name: p.name, system: '', kind: 'pipe', direction: 'both', shape: 'round', size: p.size || 12, nominal: p.thread || '', x: p.x, y: p.y, z: p.z, axis: p.axis || [0, 0, 1] }))) : [];
  w.upsertPset(id, PSET.link, compact([LB('Circuit', spec.link.circuit), LB('Hash', spec.link.hash), LB('Role', spec.role || 'component'), LB('Part', spec.part), LB('PartType', spec.type),
    TX('PortMap', JSON.stringify(spec.portMap || Object.fromEntries((spec.ports || []).map((p) => [p.name, p.diagramPort || p.name])))), spec.params ? TX('Params', spec.params) : null]));
  return { id, guid, ports: made };
}

/** The express id of an element's port by its name (nested or related), or null. */
export function portIdOf(w, elementId, name) {
  for (const pid of portsOfElement(w, elementId)) {
    const l = w.api.GetLine(w.mid, pid, false);
    const own = w.readPset(pid, 'CadCraft_Port');
    if (String(val(l.Name)) === name || (own && String(own.PortName) === name)) return pid;
  }
  return null;
}

const DISK = (w, line, radius, n) => (w.v4 ? w.make('IFCSWEPTDISKSOLID', w.H(line), R6(w.u(radius)), null, null, null) : w.make('IFCSWEPTDISKSOLID', w.H(line), R6(w.u(radius)), null, 0, n - 1));

/**
 * One hose.
 * hose: { tag, net, points [[x,y,z]…] (mm), od, a: { guid, port, at, axis }, b: { … }, bore (mm), rows: { …CadCraft_Hose values } }
 * rows is the engine's hoseRecord: [[name, kind, value]…] with kind 'label' | 'text' | 'length' | 'real' | 'int'; length values are mm.
 * → { id, guid, ports }
 */
export function writeHose(w, api, storeyId, hose) {
  const stLine = w.api.GetLine(w.mid, storeyId, false);
  const lp = w.placeAt(stLine.ObjectPlacement.value, 0, 0, 0, 0);
  const id = makeElement(w, 'IFCPIPESEGMENT', hose.tag, 'Hose ' + hose.tag + ' on net ' + hose.net + ' (Fluid power 3D)', 'Hose', lp, hose.tag, 'FLEXIBLESEGMENT');   // i18n-ignore: file content
  const guid = w.guidOf(id);
  w.noteGuid(guid, id);
  const line = w.polyline3(hose.points);
  const item = DISK(w, line, hose.od / 2, hose.points.length);
  w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [item])]);
  style(w, id, 'Fluid power 3D hose', [0.12, 0.12, 0.14]);   // i18n-ignore: style name in the file
  w.contain(id, storeyId);
  const P = hose.points, n = P.length;
  const dirOut = (i, j) => { const d = [P[j][0] - P[i][0], P[j][1] - P[i][1], P[j][2] - P[i][2]], L = Math.hypot(...d) || 1; return d.map((x) => x / L); };
  const ports = api.mep.addPorts(w, id, [
    { name: 'A', system: '', kind: 'pipe', direction: 'both', shape: 'round', size: hose.bore || 12, x: P[0][0], y: P[0][1], z: P[0][2], axis: dirOut(1, 0) },
    { name: 'B', system: '', kind: 'pipe', direction: 'both', shape: 'round', size: hose.bore || 12, x: P[n - 1][0], y: P[n - 1][1], z: P[n - 1][2], axis: dirOut(n - 2, n - 1) },
  ]);
  for (const [k, end] of [[0, hose.a], [1, hose.b]]) {
    const comp = end && end.guid ? w.productByGuid(end.guid) : null;
    const cp = comp ? portIdOf(w, comp, end.port) : null;
    if (cp) w.make('IFCRELCONNECTSPORTS', w.guid(), w.ownerHistory(), null, null, w.H(ports[k].id), w.H(cp), null);
  }
  w.upsertPset(id, PSET.hose, rowsOf(hose.props));
  w.upsertPset(id, PSET.link, compact([LB('Circuit', hose.circuit), LB('Hash', hose.hash), LB('Role', 'hose'), LB('Net', hose.net), TX('PortMap', JSON.stringify({ A: hose.a && hose.a.diagram, B: hose.b && hose.b.diagram }))]));
  return { id, guid, ports };
}

/** Hoses removed together with their ports and the port relations (dropProduct deletes a relation that names a removed line). */
export function dropHoses(w, guids) {
  const list = [];
  for (const g of guids) { const id = w.productByGuid(g); if (id) list.push(id, ...portsOfElement(w, id)); }
  if (list.length) w.dropProduct(list);
  return list.length;
}

/** The circuit text kept in the model (the group CadCraft_FluidCircuit), written in chunks of CHUNK characters. */
export function writeCircuit(w, text, meta) {
  let gid = null;
  for (const id of ids(w.api, w.mid, 'IFCGROUP')) { if (w.readPset(id, PSET.circuit)) { gid = id; break; } }
  if (!gid) gid = w.make('IFCGROUP', w.gid(), w.ownerHistory(), w.L(GROUP_NAME), null, w.L(GROUP_NAME));
  const chunks = [];
  for (let i = 0; i < text.length; i += CHUNK) chunks.push(text.slice(i, i + CHUNK));
  w.upsertPset(gid, PSET.circuit, [LB('Format', 'cadcraft-fluidpower'), LB('Id', meta.id), LB('Hash', meta.hash), LB('LinkedAt', meta.linkedAt), [ 'Chunks', 'IFCINTEGER', chunks.length ], ...chunks.map((c, i) => TX('Json' + (i + 1), c))]);
  return gid;
}
export function readCircuit(w) {
  for (const id of ids(w.api, w.mid, 'IFCGROUP')) {
    const p = w.readPset(id, PSET.circuit);
    if (!p) continue;
    let text = '';
    for (let i = 1; i <= (Number(p.Chunks) || 0); i++) text += String(p['Json' + i] ?? '');
    return { text, id: p.Id || '', hash: p.Hash || '', linkedAt: p.LinkedAt || '' };
  }
  return null;
}

/** Every element that carries our sets, as plain data: { guid, id, cls, name, tag, link {…}, hose {…} | null, tube, manifold }. Length values are converted to mm. */
export function readLinked(w) {
  const out = [], seen = new Set();
    const toMm = (set) => set || null;
  for (const cls of READ_CLASSES) {
    let list = [];
    try { list = ids(w.api, w.mid, cls); } catch (e) { continue; }
    for (const id of list) {
      if (seen.has(id)) continue;
      const link = w.readPset(id, PSET.link);
      if (!link) continue;
      seen.add(id);
      const l = w.api.GetLine(w.mid, id, false);
      out.push({ id, guid: val(l.GlobalId), cls, name: val(l.Name) || '', tag: val(l.Tag) || '', link, hose: toMm(w.readPset(id, PSET.hose)), tube: toMm(w.readPset(id, PSET.tube)), manifold: toMm(w.readPset(id, PSET.manifold)) });
    }
  }
  return out;
}


const unitV = (d) => { const L = Math.hypot(...d) || 1; return d.map((x) => x / L); };
function connectEnds(w, ports, a, b) {
  for (const [k, end] of [[0, a], [1, b]]) {
    const comp = end && end.guid ? w.productByGuid(end.guid) : null;
    const cp = comp ? portIdOf(w, comp, end.port) : null;
    if (cp) w.make('IFCRELCONNECTSPORTS', w.guid(), w.ownerHistory(), null, null, w.H(ports[k].id), w.H(cp), null);
  }
}

/**
 * A bent tube: IfcPipeSegment RIGIDSEGMENT. tube: { tag, net, od, centerline [[x,y,z]] (sampled arcs), polygonal { points, bendRadius } | null, props, circuit, hash, a, b, bore }
 * The body is IfcSweptDiskSolidPolygonal (corner points + bend radius) when the model's schema has it, else a swept disk along the sampled centre line.
 */
export function writeTube(w, api, storeyId, tube) {
  const stLine = w.api.GetLine(w.mid, storeyId, false);
  const lp = w.placeAt(stLine.ObjectPlacement.value, 0, 0, 0, 0);
  const id = makeElement(w, 'IFCPIPESEGMENT', tube.tag, 'Tube ' + tube.tag + ' on net ' + tube.net + ' (Fluid power 3D)', 'Bent tube', lp, tube.tag, 'RIGIDSEGMENT');   // i18n-ignore: file content
  const guid = w.guidOf(id);
  w.noteGuid(guid, id);
  let item = null, kind = 'disk';
  if (tube.polygonal && w.v4) {
    try {
      const code = w.api.GetTypeCodeFromName('IFCSWEPTDISKSOLIDPOLYGONAL');
      if (code) { item = w.make('IFCSWEPTDISKSOLIDPOLYGONAL', w.H(w.polyline3(tube.polygonal.points)), R6(w.u(tube.od / 2)), null, null, null, R6(w.u(tube.polygonal.bendRadius))); kind = 'polygonal'; }
    } catch (e) { item = null; }
  }
  if (!item) item = DISK(w, w.polyline3(tube.centerline), tube.od / 2, tube.centerline.length);
  w.setShape(id, [w.rep('body', 'Body', 'SweptSolid', [item])]);
  style(w, id, 'Fluid power 3D tube', [0.62, 0.64, 0.68]);   // i18n-ignore: style name in the file
  w.contain(id, storeyId);
  const P = tube.polygonal ? tube.polygonal.points : tube.centerline, n = P.length;
  const ports = api.mep.addPorts(w, id, [
    { name: 'A', system: '', kind: 'pipe', direction: 'both', shape: 'round', size: tube.bore || tube.od, x: P[0][0], y: P[0][1], z: P[0][2], axis: unitV(P[0].map((v, i) => v - P[1][i])) },
    { name: 'B', system: '', kind: 'pipe', direction: 'both', shape: 'round', size: tube.bore || tube.od, x: P[n - 1][0], y: P[n - 1][1], z: P[n - 1][2], axis: unitV(P[n - 1].map((v, i) => v - P[n - 2][i])) },
  ]);
  connectEnds(w, ports, tube.a, tube.b);
  w.upsertPset(id, PSET.tube, rowsOf(tube.props));
  w.upsertPset(id, PSET.link, compact([LB('Circuit', tube.circuit), LB('Hash', tube.hash), LB('Role', 'tube'), LB('Net', tube.net), TX('PortMap', JSON.stringify({ A: tube.a && tube.a.diagram, B: tube.b && tube.b.diagram })), LB('BodyKind', kind)]));
  return { id, guid, ports, kind };
}

/**
 * A manifold block: IfcPipeFitting USERDEFINED ("Manifold block"), body IfcCsgSolid = the block prism minus one cylinder per drill (manifoldCsg).
 * mf: { tag, at [x,y,z], size, csg { cuts }, ports [{ drill, diagramPort, thread }], props, circuit, hash }
 */
export function writeManifold(w, api, storeyId, mf) {
  const stLine = w.api.GetLine(w.mid, storeyId, false);
  const lp = w.placeAt(stLine.ObjectPlacement.value, mf.at[0], mf.at[1], mf.at[2], 0);
  const id = makeElement(w, 'IFCPIPEFITTING', mf.tag, 'Manifold block ' + mf.tag + ' (Fluid power 3D)', 'Manifold block', lp, mf.tag, 'USERDEFINED');   // i18n-ignore: file content
  const guid = w.guidOf(id);
  w.noteGuid(guid, id);
  let cur = w.box(0, 0, 0, mf.size[0], mf.size[1], mf.size[2]);
  for (const c of mf.csg.cuts) {
    const ax = unitV(c.axis), xd = frame3(ax).x;
    const prof = w.make('IFCCIRCLEPROFILEDEF', 'AREA', null, w.H(w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2mm(0, 0)), null)), w.u(c.radius));
    const cut = w.extrudeAt(prof, w.axisFrame(c.start, ax, xd), c.length);
    cur = w.make('IFCBOOLEANRESULT', 'DIFFERENCE', w.H(cur), w.H(cut));
  }
  const csg = w.make('IFCCSGSOLID', w.H(cur));
  w.setShape(id, [w.rep('body', 'Body', 'CSG', [csg])]);
  style(w, id, 'Fluid power 3D manifold', [0.55, 0.57, 0.6]);   // i18n-ignore: style name in the file
  w.contain(id, storeyId);
  const byDrill = new Map(mf.csg.cuts.map((c) => [c.id, c]));
  const plist = (mf.ports || []).filter((p) => byDrill.has(p.drill)).map((p) => { const c = byDrill.get(p.drill); return { name: p.diagramPort, system: '', kind: 'pipe', direction: 'both', shape: 'round', size: c.radius * 2, nominal: p.thread || '', x: c.origin[0], y: c.origin[1], z: c.origin[2], axis: unitV(c.axis).map((v) => -v) }; });
  const ports = plist.length ? api.mep.addPorts(w, id, plist) : [];
  w.upsertPset(id, PSET.manifold, rowsOf(mf.props));
  w.upsertPset(id, PSET.link, compact([LB('Circuit', mf.circuit), LB('Hash', mf.hash), LB('Role', 'manifold'), TX('PortMap', JSON.stringify(Object.fromEntries(plist.map((p) => [p.name, p.name]))))]));
  return { id, guid, ports };
}

/** Link an element that is already in the model to a diagram part: the link set, and the ports it lacks (names as in map). map: [{ name (port on the element), diagramPort }] */
export function linkElement(w, api, guid, spec) {
  const id = w.productByGuid(guid);
  if (!id) throw new Error('fp3d.err.gone');
  w.upsertPset(id, PSET.link, compact([LB('Circuit', spec.circuit), LB('Hash', spec.hash), LB('Role', 'component'), LB('Part', spec.part), LB('PartType', spec.type), TX('PortMap', JSON.stringify(Object.fromEntries(spec.map.map((m) => [m.name, m.diagramPort]))))]));
  return { id };
}
