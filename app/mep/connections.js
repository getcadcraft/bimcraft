/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/connections.js — the Connections check (0.7 LC.9 item 3, session `mep-07`). No DOM: bin/test-bimcraft.mjs --mep07 runs it.
 * Reads the open model's ports (mep/ports.js), runs (mep-model.js) and equipment (mep/equipment.js) and lists what is not
 * joined up. A drafting and coordination aid: it checks connections and sizes as drawn, never flows or pressures.
 *
 *   checkConnections(w) → { issues: [{ code, level, key, fill, ids, at, storey }], counts: { error, warn }, ports, connections }  (+ matChanges, indirect)
 *     code   open-port   a port of a piece of equipment that nothing is connected to (warn)
 *            open-end    a run that ends with nothing on its end (warn); after a move of equipment that could not be routed, its key is mep.chk.open-end.<why> (the reason: no-route, blocked, no-place, too-big, axis, layout, unsupported)
 *            kind        a pipe joined to a duct (error)
 *            size        joined ports of different sizes (a pipe's nominal size, else its mm; a duct's shape and sides) (error)
 *            system      joined ports of different systems (error)
 *            no-source   a run whose connected network has no equipment port that supplies it (out or both); drains,
 *                        storm and vents are not checked for this — their water comes from fixtures (warn)
 *            fixed-gone  a run end fixed to a port that is no longer in the model (error)
 *            spec-fitting  (0.9.1) a tee or reducer on a run whose pipe spec says it has none (warn)
 *            spec-length   an elbow, tee or reducer the spec's fittings table has no length for (or no room for): sized from the run (warn)
 *            family-size   (0.9.1) a manufacturer's family on a run of another size: it is drawn at its own size, never stretched (warn)
 *            family-gone   (0.9.1) a run names a family that is no longer in the model (error)
 *            ufh-loose   an underfloor heating loop not connected to its manifold at both ends (mep/ufh-model.js) (warn)
 *            flex-long   a flexible duct longer than the model's limit (mep/flex.js; fill len, max in mm) (warn)
 *            loose     (MW.533) fittings of an opened model joined to nothing: one line, fill n and kinds (mep/loose-fittings.js) (warn)
 *            mat-change  (MW.1240) two joined drain, vent or storm runs of different materials with neither joined end declared (warn)
 *            mat-change-none  (MW.1240) an end declared as a change of material where the material does not change, or nothing is joined (warn)
 *            design-fall  (MW.1240) a drain or storm run falling less than the model's design fall, but not under its code minimum (warn)
 *            indirect-joined  (MW.1239) an end marked as an indirect discharge has something connected to it (warn)
 *     indirect  (MW.1239) the marked, unconnected ends: meant to be open, so not listed as open-end
 *     matChanges  (MW.1240) the declared changes of material: joints where the material changes and an end is marked
 *     key / fill  the language key of the line and its values; ids = express ids to select; at = plan mm of the place
 */
import { readPorts } from './ports.js';
import { readRuns, runLength, runVertices, drainMinimum, PIPE_SYSTEMS } from '../mep-model.js';
import { readDesignFall } from './standard.js';   // MW.1240
import { flexMax } from './flex.js';
import { readLoops } from './ufh-model.js';
import { readEquipment, EQUIPMENT } from './equipment.js';
import { specOfMaterial } from './pipe-specs.js';   // 0.9.1 #1499: a spec says whether it has tees and reducers
import { familyById, sizeFits } from './oem-families.js';
import { sectionOf } from '../mep-model.js';
import { readLoose } from './loose-fittings.js';   // MW.533

const NO_SOURCE_CHECK = new Set(['san', 'storm', 'vent']);

/** MW.1240: the systems where a change of material is declared (drain and waste, vent, storm). */
export const canChangeMaterial = (r) => r?.kind === 'pipe' && ['san', 'vent', 'storm'].includes(r.system);
/** MW.1240: the drains held to the model's design fall. */
export const hasDesignFall = (r) => r?.kind === 'pipe' && (r.system === 'san' || r.system === 'storm');
/** MW.1239: the runs whose end may be an indirect discharge: drain, waste, storm and condensate pipes (never a vent or a supply pipe). */
export const canBeIndirect = (r) => r?.kind === 'pipe' && !!PIPE_SYSTEMS[r.system]?.drain;
/** MW.1239: is this port the run's end that is marked as an indirect discharge? */
export const indirectEnd = (r, p) => {
  if (!r?.indirect || !canBeIndirect(r)) return false;
  const end = endOfPort(r, p);
  return !!end && (r.indirect === end || r.indirect === 'both');
};
/** MW.1240: the run's end a port sits on: 'first', 'second' or null (a port along the run, such as a tee's). */
function endOfPort(r, p) {
  if (!p.at) return null;
  const v = runVertices(r), near = (q) => Math.hypot(p.at[0] - q[0], p.at[1] - q[1], p.at[2] - q[2]) < 1;
  return near(v[0]) ? 'first' : near(v[v.length - 1]) ? 'second' : null;
}
const marked = (r, end) => !!end && (r.matChange === end || r.matChange === 'both');

export function checkConnections(w) {
  const ports = readPorts(w), runs = readRuns(w), eqs = readEquipment(w);
  const byId = new Map(ports.map((p) => [p.id, p]));
  const eqById = new Map(eqs.map((e) => [e.id, e])), eqByGuid = new Map(eqs.map((e) => [e.guid, e]));
  const runByGuid = new Map(runs.map((r) => [r.guid, r]));
  const issues = [];
  const push = (code, level, fill, ids, at, storey) => issues.push({ code, level, key: 'mep.chk.' + code, fill, ids, at, storey });
  const eqName = (e) => ({ kind: e.kind, tag: e.tag || '' });
  const runName = (r) => ({ kind: r.kind, system: r.system, size: r.kind === 'pipe' ? r.size : null, guid: r.guid });
  let connections = 0, indirect = 0;   // MW.1239: ends meant to be open
  const stillOpen = new Set();   // MW.1239: the marked ends with their own port still free
  for (const p of ports) {
    if (!p.connectedTo) {
      if (p.role === 'equipment' && eqById.has(p.owner)) { const e = eqById.get(p.owner); push('open-port', 'warn', { ...eqName(e), port: p.portName || p.name }, [p.owner], p.at, p.storey); }
      else if (p.role === 'run') { const r = runByGuid.get(p.run); if (r && indirectEnd(r, p)) { indirect++; stillOpen.add(r.guid + ':' + endOfPort(r, p)); } else if (r) { push('open-end', 'warn', runName(r), [p.owner], p.at, p.storey); if (r.openWhy) issues[issues.length - 1].key = 'mep.chk.open-end.' + r.openWhy; } }   // FX.813: a move left it open: the line says why
      continue;
    }
    const q = byId.get(p.connectedTo);
    if (!q || q.id < p.id) continue;   // each connection once
    connections++;
    const ids = [p.owner, q.owner].filter((x) => x != null);
    if (p.kind && q.kind && p.kind !== q.kind) { push('kind', 'error', { a: p.kind, b: q.kind }, ids, p.at, p.storey); continue; }
    if (p.system && q.system && p.system !== q.system) push('system', 'error', { a: p.system, b: q.system, kind: p.kind || q.kind }, ids, p.at, p.storey);
    const m = sizeMismatch(p, q);
    if (m) push('size', 'error', m, ids, p.at, p.storey);
  }
  // MW.1239: a marked end with no free port at its own point has something on it (a fitting made there moves the joint back from the end)
  for (const r of runs) {
    if (!r.indirect || !canBeIndirect(r) || !r.parts.length) continue;
    for (const end of ['first', 'second']) {
      if (!(r.indirect === end || r.indirect === 'both') || stillOpen.has(r.guid + ':' + end)) continue;
      const v = runVertices(r), first = end === 'first';
      push('indirect-joined', 'warn', runName(r), [r.parts[first ? 0 : r.parts.length - 1]], v[first ? 0 : v.length - 1], r.storey);
    }
  }
  // MW.1240: changes of material between drain, vent and storm runs, and what is declared
  let matChanges = 0;
  const joinedEnds = new Set();
  for (const p of ports) {
    const q = p.connectedTo && byId.get(p.connectedTo);
    if (!q) continue;
    const r = p.role === 'run' ? runByGuid.get(p.run) : null;
    if (!r || !canChangeMaterial(r)) continue;
    const end = endOfPort(r, p);
    if (end) joinedEnds.add(r.guid + ':' + end);
    const r2 = q.role === 'run' ? runByGuid.get(q.run) : null;
    if (!r2 || r2 === r || !canChangeMaterial(r2)) continue;   // equipment and fixture ports are not compared
    const end2 = endOfPort(r2, q), changes = !!r.mat && !!r2.mat && r.mat !== r2.mat;
    if (!changes) { if (marked(r, end)) push('mat-change-none', 'warn', runName(r), [p.owner], p.at, p.storey); continue; }
    if (q.id < p.id) continue;   // each joint once
    if (marked(r, end) || marked(r2, end2)) { matChanges++; continue; }
    // upstream first: a run's outlet port is a SOURCE, the run it feeds takes it in
    const [a, b] = q.flow === 'SOURCE' && p.flow !== 'SOURCE' ? [r2, r] : [r, r2];
    push('mat-change', 'warn', { ...runName(a), a: a.mat, b: b.mat }, [p.owner, q.owner], p.at, p.storey);
  }
  for (const r of runs) {
    if (!canChangeMaterial(r)) continue;
    for (const end of ['first', 'second']) if (marked(r, end) && !joinedEnds.has(r.guid + ':' + end)) {
      const v = runVertices(r);
      push('mat-change-none', 'warn', runName(r), r.parts.slice(0, 1), v[end === 'first' ? 0 : v.length - 1], r.storey);
    }
  }
  // MW.1240: drains flatter than the model's design fall (a run under its code minimum is told by that minimum instead)
  const design = readDesignFall(w);
  if (design != null) for (const r of runs) {
    if (!hasDesignFall(r) || !(r.slope > 0) || !(r.slope * 100 < design - 0.005)) continue;
    const min = drainMinimum(r);
    if (min != null && r.slope + 1e-9 < min) continue;
    push('design-fall', 'warn', { ...runName(r), slope: r.slope, design: design / 100, min }, r.parts.slice(), r.points[0], r.storey);
    if (min == null) issues[issues.length - 1].key = 'mep.chk.design-fall.nomin';
  }
  // fixed ends whose port is gone
  for (const r of runs) r.ends.forEach((f, k) => {
    if (!f) return;
    const e = eqByGuid.get(f.eq);
    if (!e || !EQUIPMENT[e.kind] || !portNames(e).includes(f.port)) push('fixed-gone', 'error', { ...runName(r), end: k ? 'end' : 'start', port: f.port }, r.parts.slice(0, 1), r.points[k ? r.points.length - 1 : 0], r.storey);
  });
  // FX.889: an underfloor loop whose ends are no longer on its manifold (the manifold was moved, changed or deleted)
  for (const l of readLoops(w)) {
    // on ITS OWN pair of outlets: a manifold moved by a few pitches puts another outlet's port where the loop's end is
    const on = ports.filter((p) => { const q = p.owner === l.id && p.connectedTo && byId.get(p.connectedTo); return q && q.portName === p.portName + '-' + l.outlet && q.ownerGuid === l.manifold; });
    if (on.length < 2) push('ufh-loose', 'warn', { n: l.number, room: l.roomName }, [l.id], l.points[0], l.storey);
  }
  const longest = flexMax(w);
  if (longest > 0) for (const r of runs) {
    if (r.kind !== 'duct' || !r.flex) continue;
    const len = runLength(r);
    if (len > longest + 0.5) push('flex-long', 'warn', { len, max: longest }, r.parts.slice(), r.points[0], r.storey);
  }
  // 0.9.1 #1499: what a run's pipe spec does not make, and families that are not the run's size
  for (const r of runs) {
    const sp = r.kind === 'pipe' ? specOfMaterial(r.mat) : null;
    if (sp && (!sp.tees || !sp.reducers)) for (const id of r.parts) {
      const f = w.readPset(id, 'CadCraft_MepFitting'), k = f ? String(f.Kind || '') : '';
      if ((k === 'tee' && !sp.tees) || (k === 'reducer' && !sp.reducers)) push('spec-fitting', 'warn', { name: sp.name, what: k, size: String(f.Size || '') }, [id], r.points[0], r.storey);
    }
    // a fitting the spec's fittings table has no length for (or no room for): sized from the run, and said
    if (sp) for (const id of r.parts) {
      const f = w.readPset(id, 'CadCraft_MepFitting');
      if (f?.LengthSource === 'run') push('spec-length', 'warn', { name: sp.name, what: String(f.Kind), size: String(f.Size || '') }, [id], r.points[0], r.storey);
    }
    for (const v of r.valves || []) {
      if (!v.fam) continue;
      const fam = familyById(v.fam), sec = sectionOf(r);
      if (!fam) { push('family-gone', 'error', { ...runName(r), family: v.fam }, r.parts.slice(0, 1), r.points[0], r.storey); continue; }
      const fit = sec ? sizeFits(fam, sec) : { ok: true };
      if (!fit.ok) push('family-size', 'warn', { name: fam.name, have: fit.nominal || String(fit.have), want: sec.label }, r.parts.filter((id) => w.readPset(id, 'CadCraft_Valve')?.FamilyId === fam.id), r.points[0], r.storey);
    }
  }
  // networks: elements joined through their ports (a run's parts are one); a run with no supplying equipment port in its network
  const parent = new Map();
  const find = (x) => { while (parent.has(x) && parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x)) ?? parent.get(x)); x = parent.get(x); } return x; };
  const join = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const node = (x) => { if (!parent.has(x)) parent.set(x, x); return x; };
  const partRun = new Map();
  for (const r of runs) { node('run:' + r.guid); for (const id of r.parts) { partRun.set(id, r.guid); join(node('el:' + id), 'run:' + r.guid); } }
  for (const p of ports) { if (p.owner == null) continue; node('el:' + p.owner); const q = p.connectedTo && byId.get(p.connectedTo); if (q && q.owner != null) join('el:' + p.owner, node('el:' + q.owner)); }
  const supplied = new Set();
  for (const p of ports) {
    if (p.owner == null || partRun.has(p.owner)) continue;   // a run's own ports never supply it
    if (p.flow === 'SOURCE' || p.flow === 'SOURCEANDSINK') supplied.add(find('el:' + p.owner));
  }
  for (const r of runs) {
    if (r.kind === 'pipe' && (NO_SOURCE_CHECK.has(r.system) || PIPE_SYSTEMS[r.system]?.drain)) continue;
    if (!supplied.has(find('run:' + r.guid))) push('no-source', 'warn', runName(r), r.parts.slice(), r.points[0], r.storey);
  }
  // MW.533: elbows, tees and reducers left behind (a line only when there are some)
  const loose = readLoose(w);
  if (loose.length) { const kinds = {}; for (const f of loose) kinds[f.kind] = (kinds[f.kind] || 0) + 1; push('loose', 'warn', { n: loose.length, kinds }, loose.map((f) => f.id), loose[0].at, loose[0].storey); }
  const counts = { error: issues.filter((i) => i.level === 'error').length, warn: issues.filter((i) => i.level === 'warn').length };
  issues.sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1));
  return { issues, counts, ports: ports.length, connections, matChanges, indirect };
}
const portNames = (e) => EQUIPMENT[e.kind].build(e.values).ports.map((p) => p.name);

/** Two joined ports' sizes, compared: → { a, b } (labels in mm or the nominal size) when they differ, else null. */
export function sizeMismatch(p, q) {
  if (p.kind === 'pipe' || q.kind === 'pipe') {
    if (p.nominal && q.nominal) return p.nominal === q.nominal ? null : { a: p.nominal + '"', b: q.nominal + '"' };   // i18n-ignore: size mark
    if (p.size > 0 && q.size > 0 && Math.abs(p.size - q.size) > 1) return { a: mmLabel(p), b: mmLabel(q) };
    return null;
  }
  if (!(p.w > 0) || !(q.w > 0)) return null;
  const sameShape = (p.shape || 'rect') === (q.shape || 'rect');
  if (sameShape && Math.abs(p.w - q.w) <= 1 && Math.abs((p.h || p.w) - (q.h || q.w)) <= 1) return null;
  return { a: mmLabel(p), b: mmLabel(q) };
}
const mmLabel = (p) => (p.shape === 'round' || p.kind === 'pipe' ? 'Ø' + Math.round(p.size || p.w) : Math.round(p.w) + '×' + Math.round(p.h || p.w));   // i18n-ignore: size marks
