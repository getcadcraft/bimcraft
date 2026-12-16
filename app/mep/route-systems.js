/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep/route-systems.js — BimCraft's adapter for the three siblings of MEP.1 (0.10, suggestions #1557, #1558, #1559). No DOM:
 * tools/mep-route/systems-test.mjs runs it in Node. The engines are shared (mep-route/gravity.js, water.js, refrigerant.js: byte-identical
 * copies of lib/mep-route, tools/mep-route/sync.mjs); this file reads the model for them (fixture connectors, equipment ports, the
 * tables of the plumbing standard in force) and draws what they find as ordinary runs (placeRun / placeNetwork of mep/autoroute.js),
 * so fittings, ports, systems and IfcRelConnectsPorts are the run model's own.
 *
 *   planDrain(w, { storey | storeys: [guid…], vent?: 'own' | 'stack', ventLimit? (mm, typed), outlet, stacks?, obstacles?, std?, mat?, minTail?, ventSize? })       MEP.2 sanitary drainage by gravity
 *       → { ok, specs, plan (gravity.js result), failed, std, note }   sizes by the fixture units of mep/fixtures.js under `std`
 *       (IPC DFU for 'us', NBR 8160 UHC for 'br'); slopes by mep/pipes.js drainSlope; capacities by mep/drainage.js
 *   planWaterSystems(w, { storey, source, hot?: { source, fixtures }, pressure?, loop?, obstacles?, curve?, wsfu? })   MEP.3 cold and hot water
 *       → { ok, specs, cold, hot, failed }
 *   planRefrigerant(w, { storey, outdoor, indoors: [{ eq, capacity }], limits?, equivalent?: { bend, kit } (mm, the maker's, typed), obstacles?, condensate?: { outlet } })   MEP.4 split / multi-split / VRF
 *       → { ok, specs, plan, condensate, failed }
 * A drafting aid: no code compliance is claimed; the person checks the design.
 */
import { planDrainage } from '../mep-route/gravity.js';
import { planWater, boxesOfRuns, hotFrom } from '../mep-route/water.js';
import { planRefrigerant as planPairs } from '../mep-route/refrigerant.js';
import { zoneLengths, zoneSegments } from '../mep-route/route.js';
import { readFixturePorts, readRuns, runDefaults, runVertices, mepLayout, sectionOf, placeRun } from '../mep-model.js';
import { FIXTURES } from './fixtures.js';
import { capacity } from './drainage.js';
import { sizesFor, pipeSize, drainSlope, projectStandard, SYSTEM_MATERIALS, DEFAULT_CLASS } from './pipes.js';
import { demandFor, hazenWilliams, PIPE_K, DEFAULT_WSFU, HW_C } from './flow.js';
import { readEquipment, portsAt } from './equipment.js';
import { lineSetFor, odChoice, CAPACITIES } from './hvac.js';
import { val } from '../ifc-util.js';

const axisOf = (d, fb) => { const a = (d || fb || [0, 0, 1]).map((v) => (Math.abs(v) > 0.9 ? Math.sign(v) : 0)); return a.some((v) => v) ? a : fb || [0, 0, 1]; };
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

function sizeTable(mat, cls) {
  return sizesFor(mat, cls).map((key) => { const p = pipeSize(mat, cls, key); const sec = sectionOf({ kind: 'pipe', mat, cls, size: key }); return p && sec ? { key, nominal: p.metric ? p.dn : p.nps, od: sec.od, id: sec.id, slope: drainSlope(p) } : null; }).filter(Boolean);
}

// ------------------------------------------------------------------------------------------------------------ MEP.2
export function drainFixtures(w, storeyId, std) {
  return readFixturePorts(w).filter((q) => q.storey === storeyId && q.domain === 'pipe' && q.system === 'san' && q.flow === 'out' && FIXTURES[q.fixture])
    .map((q) => { const k = FIXTURES[q.fixture]; return { id: String(q.id), kind: q.fixture, p: q.p.slice(), dir: axisOf(q.dir, [0, 0, -1]), units: std === 'br' ? k.uhc : k.dfu, dn: std === 'br' ? k.dnMin : k.trapIn }; });
}
export function planDrain(w, o) {
  const std = o.std || projectStandard() || 'us';
  const d = runDefaults('pipe', 'san', null, std), mat = o.mat || d.mat, cls = d.cls;
  // 0.11: `storeys: [guid, …]` routes several storeys in one go (their laterals tap the stacks at their own levels); `storey` is the one-level form
  const guids = o.storeys && o.storeys.length ? o.storeys.map(String) : [o.storey];
  const ids = guids.map((g) => w.byGuid(g));
  if (!ids.length || ids.some((x) => !x)) refuse('model.err.nolevel');
  const sizes = sizeTable(mat, cls), by = new Map(sizes.map((s) => [s.nominal, s]));
  // the most a code allows between a trap and its vent is the person's (o.ventLimit, mm) or a host table: none is shipped here (rule 66)
  const rules = { sizes, slopeOf: (n) => by.get(n)?.slope ?? null, capacity: (n, s, role) => capacity(std, n, s, role), ...(o.ventLimitOf ? { ventLimit: o.ventLimitOf } : {}) };
  const fixtures = ids.flatMap((id, i) => drainFixtures(w, id, std).map((f) => ({ ...f, storey: guids[i] })));
  const plan = planDrainage({ fixtures, outlet: o.outlet, stacks: o.stacks || [], obstacles: o.obstacles || [], rules, minTail: o.minTail ?? 100, clearance: o.clearance ?? 25,
    vent: o.vent, ventLimit: o.ventLimit, zones: o.zones });
  if (!plan.runs.length) return { ok: false, specs: [], plan, failed: plan.failed, std, fixtures: fixtures.length };
  const at = (r) => r.storey || guids[0];
  const specs = plan.runs.map((r) => ({ storey: at(r), kind: 'pipe', system: 'san', mat, cls, size: r.size, slope: r.slope, role: r.role === 'main' ? 'main' : r.role, junction: r.wye ? 'wye' : null, points: r.points.map((q) => q.slice()), flow: 0 }));
  // vent stubs: the smallest size at least as big as the ventSize asked (a drafting default 1-1/4 in or DN 40)
  const vd = runDefaults('pipe', 'vent', null, std), vs = sizeTable(vd.mat, vd.cls), want = o.ventSize ?? (std === 'br' ? 40 : 1.25);
  const vsize = vs.find((s) => s.nominal + 1e-9 >= want) || vs[vs.length - 1];
  for (const v of plan.vents || []) specs.push({ storey: v.storey || guids[0], kind: 'pipe', system: 'vent', mat: vd.mat, cls: vd.cls, size: vsize.key, slope: 0, points: [[v.at[0], v.at[1], v.at[2] + v.up], v.at.slice()] });
  return { ok: plan.ok, specs, plan, failed: plan.failed, std, fixtures: fixtures.length, note: plan.notes, ventChecks: plan.ventChecks || [], junctions: plan.junctions || [], storeys: guids.length };
}

// ------------------------------------------------------------------------------------------------------------ MEP.3
const GPM_LS = 3.785411784 / 60;
function waterRules(mat, cls, system, curve, u = 'mm') {
  const sizes = sizeTable(mat, cls).filter((s) => s.od >= 12);
  return { sizes, demand: (units) => demandFor(units, curve).q, friction: hazenWilliams, C: HW_C[mat] || HW_C.default, K: { elbow: PIPE_K.elbow90, tee_branch: PIPE_K.tee_branch, reducer: PIPE_K.reducer }, vmax: 2.4 };
}
export function waterFixtures(w, storeyId, wsfu = DEFAULT_WSFU) {
  return readFixturePorts(w).filter((q) => q.storey === storeyId && q.domain === 'pipe' && q.system === 'cw' && q.flow === 'in' && q.fixture)
    .map((q) => ({ id: String(q.id), kind: q.fixture, p: q.p.slice(), out: axisOf(q.dir, [0, 1, 0]), units: wsfu[q.fixture] || 1 }));
}
/** 0.11 MEP.3: a fixture's own hot connector (system 'hw', flow 'in') by the owner of its cold one; null when the family has none (then hotFrom's offset is the drafting default). */
export function hotPorts(w, storeyId) {
  const ps = readFixturePorts(w).filter((q) => q.storey === storeyId && q.domain === 'pipe' && q.system === 'hw' && q.flow === 'in' && q.fixture);
  return new Map(ps.map((q) => [String(q.owner), { p: q.p.slice(), out: axisOf(q.dir, [0, 1, 0]) }]));
}
const loopEnd = (port, size) => { const ax = axisOf(port.axis); return { size, to: { p: port.system === 'hwr' ? port.at.slice() : port.at.map((v, i) => v + ax[i] * 150), out: ax }, exact: port.system === 'hwr' }; };
const specOf = (o, system, mat, cls, r) => ({ storey: o.storey, kind: 'pipe', system, mat, cls, size: r.size, slope: 0, points: r.points.map((q) => q.slice()) });
export function planWaterSystems(w, o) {
  const storeyId = w.byGuid(o.storey);
  if (!storeyId) refuse('model.err.nolevel');
  const std = o.std || projectStandard() || 'us';
  const eqs = readEquipment(w), portOf = (ref) => { const eq = eqs.find((e) => e.guid === ref.eq), p = eq && portsAt(eq).find((x) => x.name === ref.port); if (!p) refuse('mep.route.err.source'); return p; };
  const dc = runDefaults('pipe', 'cw', null, std), dh = runDefaults('pipe', 'hw', null, std);
  const fx = waterFixtures(w, storeyId, o.wsfu).filter((f) => !o.only || o.only.includes(f.id));
  const sp = portOf(o.source), failed = [];
  const T0 = Date.now();
  const cold = planWater({ source: { p: sp.at, out: axisOf(sp.axis) }, fixtures: fx, obstacles: o.obstacles || [], rules: waterRules(dc.mat, dc.cls, 'cw', o.curve), pressure: o.pressure, system: 'cw', clearance: o.clearance ?? 25, zones: o.zones });
  if (typeof process !== 'undefined' && process.env?.MEP_TIME) console.log('cold ms', Date.now() - T0);
  failed.push(...cold.failed.map((f) => ({ ...f, system: 'cw' })));
  const specs = cold.runs.map((r) => specOf(o, 'cw', dc.mat, dc.cls, r));
  let hot = null, ownHot = 0;
  if (o.hot) {
    const hp = portOf(o.hot.source), real = hotPorts(w, storeyId), owners = new Map(readFixturePorts(w).filter((q) => q.system === 'cw').map((q) => [String(q.id), String(q.owner)]));
    // a toilet takes cold only, unless its family has a hot connector
    const hf = fx.filter((f) => (o.hot.fixtures ? o.hot.fixtures.includes(f.id) : f.kind !== 'wc' || real.has(owners.get(f.id)))).map((f) => { const h = real.get(owners.get(f.id)); if (h) { ownHot++; return { ...f, p: h.p, out: h.out }; } return { ...f, p: hotFrom(f.p, o.hot.offset ?? 100) }; });
    hot = planWater({ source: { p: hp.at, out: axisOf(hp.axis) }, fixtures: hf, obstacles: [...(o.obstacles || []), ...boxesOfRuns(cold.runs, 25, 100)], rules: waterRules(dh.mat, dh.cls, 'hw', o.curve), pressure: o.pressure, system: 'hw', clearance: o.clearance ?? 25, zones: o.zones, snap: 100, relax: true,
      loop: o.hot.loop ? { ...loopEnd(portOf(o.hot.loop.port), o.hot.loop.size), check: (hotRuns) => {
        const next = [...specs, ...hotRuns.map((r) => specOf(o, r.system, dh.mat, dh.cls, r))].map((s, i) => ({ ...s, guid: 'new' + String(i).padStart(4, '0') }));
        const all = [...readRuns(w).filter((r) => r.storey === storeyId), ...next];
        return !mepLayout(all.map((r) => ({ ...r, sec: sectionOf(r), verts: runVertices(r) }))).error;
      } } : null });   // a real return port (system 'hwr', 0.11) takes the loop exactly; any other port: it ends 150 mm short, open (never a wrong-system connection)
    failed.push(...hot.failed.map((f) => ({ ...f, system: 'hw' })));
    specs.push(...hot.runs.map((r) => specOf(o, 'hw', dh.mat, dh.cls, r)));
    if (hot.loop) specs.push(specOf(o, 'hwr', dh.mat, dh.cls, hot.loop.run));
  }
  return { ok: !failed.length, specs, cold, hot, failed, ownHot: hot ? ownHot : 0 };
}

// ------------------------------------------------------------------------------------------------------------ MEP.4
const acrClassFor = (size) => (sizesFor('acr', 'coil').includes(size) ? 'coil' : 'drawn');
/** A planned joint (refrigerant.js kit + one of its lines) → the refnet equipment that has exactly those ends. */
function jointSpec(k, part) {
  const f = k.f.map(Math.round), o = k.o.map(Math.round), level = !f[2];
  // level: turned to the trunk's heading; on a riser: turned so that "left" faces the way the side outlet goes
  const rot = level ? Math.atan2(f[1], f[0]) * 180 / Math.PI : Math.atan2(-o[0], o[1]) * 180 / Math.PI;
  const branch = !level ? 'left' : o[2] ? (o[2] > 0 ? 'over' : 'under') : o[0] * -f[1] + o[1] * f[0] > 0 ? 'left' : 'right';
  const kw = (v) => CAPACITIES.find((c) => Number(c) >= v - 1e-9) || CAPACITIES[CAPACITIES.length - 1];
  const od = (s) => { const mm = odChoice(s.key); return mm ? String(mm) : 'auto'; };
  const values = { line: part.line === 'liquid' ? 'liquid' : 'gasline', loada: kw(k.through), loadb: kw(k.capacity), insize: od(part.in), asize: od(part.a), bsize: od(part.b), length: k.length, flow: level ? 'level' : f[2] > 0 ? 'rising' : 'falling', branch, offset: k.offset };
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { kind: 'refnet', values, x: r3(part.at[0]), y: r3(part.at[1]), z: r3(part.at[2]), rot: r3(rot) };
}
const acrOdOf = (key) => sectionOf({ kind: 'pipe', mat: 'acr', cls: 'coil', size: key })?.od;
export function planRefrigerant(w, o) {
  const storeyId = w.byGuid(o.storey);
  if (!storeyId) refuse('model.err.nolevel');
  const eqs = readEquipment(w), eqOf = (g) => eqs.find((e) => e.guid === g) || refuse('mep.route.err.source');
  const pair = (eq) => {
    const ps = portsAt(eq), l = ps.find((p) => p.system === 'refl'), g = ps.find((p) => p.system === 'refg');
    if (!l || !g) refuse('mep.route.err.port');
    const mid = l.at.map((v, i) => (v + g.at[i]) / 2);
    return { p: mid, ports: { liquid: l.at.slice(), gas: g.at.slice() }, out: axisOf(l.axis), liquid: { key: l.nominal, od: acrOdOf(l.nominal) }, gas: { key: g.nominal, od: acrOdOf(g.nominal) }, drain: ps.find((p) => p.system === 'cond') || null };
  };
  const out = pair(eqOf(o.outdoor));
  const indoors = o.indoors.map((x) => { const e = eqOf(x.eq), q = pair(e); return { id: e.guid, eq: e, ...q, capacity: Number(x.capacity) || Number(e.values?.capacity) || 1 }; });
  const lineSet = (kw) => { const t = lineSetFor(kw); return { liquid: { key: t.liquid, od: acrOdOf(t.liquid) }, gas: { key: t.gas, od: acrOdOf(t.gas) } }; };
  const plan = planPairs({ outdoor: out, indoors, obstacles: o.obstacles || [], rules: { lineSet, gap: o.gap ?? 25, ...(o.minLeg ? { minLeg: o.minLeg } : { minLegOf: (od) => 2 * od + 4 }), ...(o.equivalent ? { equivalent: (kind) => Number(o.equivalent[kind]) || 0 } : {}) }, limits: o.limits, clearance: o.clearance ?? 25, zones: o.zones });
  // 0.14 MEP.4: the branch kits are equipment (a refnet joint on each line), and every run end is fixed to the port it stands on, so a moved unit or joint takes its pipes along
  const sysOf = (line) => (line === 'liquid' ? 'refl' : 'refg');
  const equipment = [], kitGuids = plan.kits.map((k, n) => k.parts.map((part) => {
    const guid = val(w.guid()), joint = jointSpec(k, part);
    equipment.push({ ...joint, storey: o.storey, guid, tag: 'BK' + (n + 1) + (part.line === 'liquid' ? '-L' : '-G') });
    return [part.line, guid];
  })).map(Object.fromEntries);
  const endOf = (ref, line) => {
    if (!ref) return null;
    if (ref.kit !== undefined) return { eq: kitGuids[ref.kit][line], port: ref.port };
    const eq = eqOf(ref.outdoor ? o.outdoor : ref.unit), p = portsAt(eq).find((x) => x.system === sysOf(line) && x.name !== 'ref-hpgas');
    return p ? { eq: eq.guid, port: p.name } : null;
  };
  const specs = plan.runs.map((r) => ({ storey: o.storey, kind: 'pipe', system: sysOf(r.line), mat: 'acr', cls: acrClassFor(r.size), size: r.size, slope: 0, points: r.points.map((q) => q.map((v) => Math.round(v * 1000) / 1000)), ends: [endOf(r.from, r.line), endOf(r.to, r.line)] }));
  let condensate = null;
  if (o.condensate) {
    const std = o.std || projectStandard() || 'us', d = runDefaults('pipe', 'cond', null, std), sizes = sizeTable(d.mat, d.cls), by = new Map(sizes.map((s) => [s.nominal, s]));
    const rules = { sizes, slopeOf: (n) => by.get(n)?.slope ?? null, capacity: () => Infinity };   // condensate carries no fixture units: the unit's own drain size is the floor
    const fixtures = indoors.filter((u) => u.drain).map((u) => ({ id: u.id, p: u.drain.at.slice(), dir: axisOf(u.drain.axis, [0, 0, -1]), units: 0, dn: std === 'br' ? Math.round(u.drain.size) : u.drain.nominal ? Number(eval_nps(u.drain.nominal)) : 0 }));
    condensate = planDrainage({ fixtures, outlet: o.condensate.outlet, obstacles: o.obstacles || [], rules, minTail: 50, clearance: o.clearance ?? 25 });
    specs.push(...condensate.runs.map((r) => ({ storey: o.storey, kind: 'pipe', system: 'cond', mat: d.mat, cls: d.cls, size: r.size, slope: r.slope, role: r.role === 'main' ? 'main' : r.role, points: r.points.map((q) => q.slice()) })));
  }
  return { ok: plan.ok && (!condensate || condensate.ok), specs, equipment, plan, condensate, failed: [...plan.failed, ...(condensate?.failed || [])] };
}
/** "1-1/4" → 1.25 (a nominal pipe size name in inches). */
function eval_nps(s) { const m = String(s).split('-'); return m.reduce((n, part) => n + (part.includes('/') ? Number(part.split('/')[0]) / Number(part.split('/')[1]) : Number(part)), 0); }

/** 0.14 MW.352: what the drawn runs do not keep to, per pipe. `zonesAt(storeyGuid)` and `portsAt(storeyGuid)` answer in that storey's plan mm
 *  (the frame of the spec's points). The straight stub out of a port (STUB mm) is not a choice, so it is not counted.
 *  → { lengths: { total, belowCeiling, belowHead, outside } (mm; total is every leg), lines: [{ storey, a, b }] (the level pieces counted) } */
export const STUB = 150;
export function zoneReport(specs, zonesAt, portPoints = () => []) {
  const lengths = { total: 0, belowCeiling: 0, belowHead: 0, outside: 0 }, lines = [], cache = new Map();
  for (const s of specs) {
    if (!cache.has(s.storey)) cache.set(s.storey, { zones: zonesAt(s.storey), ports: portPoints(s.storey) });
    const { zones, ports } = cache.get(s.storey);
    const atPort = (q) => ports.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1);
    const trim = [atPort(s.points[0]) ? STUB : 0, atPort(s.points[s.points.length - 1]) ? STUB : 0];
    const z = zoneLengths(s.points, zones, trim);
    for (const k in lengths) lengths[k] += z[k];
    for (const g of zoneSegments(s.points, zones, trim)) lines.push({ storey: s.storey, a: g.a, b: g.b });
  }
  return { lengths, lines };
}

export { placeNetwork } from './autoroute.js';
export const placeOne = placeRun;
