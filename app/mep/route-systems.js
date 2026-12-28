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
import { checkCombination } from './vrf.js';
import { planWater, boxesOfRuns, hotFrom } from '../mep-route/water.js';
import { planRefrigerant as planPairs } from '../mep-route/refrigerant.js';
import { zoneLengths, zoneSegments } from '../mep-route/route.js';
import { readFixturePorts, readRuns, runDefaults, runVertices, mepLayout, sectionOf, placeRun } from '../mep-model.js';
import { FIXTURES } from './fixtures.js';
import { capacity } from './drainage.js';
import { sizesFor, pipeSize, drainSlope, projectStandard, SYSTEM_MATERIALS, DEFAULT_CLASS } from './pipes.js';
import { demandFor, hazenWilliams, PIPE_K, DEFAULT_WSFU, HW_C } from './flow.js';
import { readEquipment, portsAt, inStorey, equipmentValues } from './equipment.js';
import { lineSetFor, odChoice, CAPACITIES } from './hvac.js';
import { val } from '../ifc-util.js';
import { bearingsOf, isDefault } from './bearings-model.js';

const axisOf = (d, fb) => { const a = (d || fb || [0, 0, 1]).map((v) => (Math.abs(v) > 0.9 ? Math.sign(v) : 0)); return a.some((v) => v) ? a : fb || [0, 0, 1]; };
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

function sizeTable(mat, cls) {
  return sizesFor(mat, cls).map((key) => { const p = pipeSize(mat, cls, key); const sec = sectionOf({ kind: 'pipe', mat, cls, size: key }); return p && sec ? { key, nominal: p.metric ? p.dn : p.nps, od: sec.od, id: sec.id, R: sec.R, slope: drainSlope(p) } : null; }).filter(Boolean);
}
/** The system's routing choices (mep/bearings-model.js) for the engine, with the bend radius its sizes are drawn with. */
function bearingsFor(w, system, sizes) {
  const c = bearingsOf(w, system);
  return isDefault(c) ? undefined : { ...c, radius: (s) => sizes.find((x) => x.key === s.key)?.R ?? 1.5 * (s.od || s.w) };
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
    vent: o.vent, ventLimit: o.ventLimit, zones: o.zones, bearings: bearingsFor(w, 'san', sizes) });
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
  const cold = planWater({ source: { p: sp.at, out: axisOf(sp.axis) }, fixtures: fx, obstacles: o.obstacles || [], rules: waterRules(dc.mat, dc.cls, 'cw', o.curve), pressure: o.pressure, system: 'cw', clearance: o.clearance ?? 25, zones: o.zones, bearings: bearingsFor(w, 'cw', waterRules(dc.mat, dc.cls, 'cw', o.curve).sizes) });
  if (typeof process !== 'undefined' && process.env?.MEP_TIME) console.log('cold ms', Date.now() - T0);
  failed.push(...cold.failed.map((f) => ({ ...f, system: 'cw' })));
  const specs = cold.runs.map((r) => specOf(o, 'cw', dc.mat, dc.cls, r));
  let hot = null, ownHot = 0;
  if (o.hot) {
    const hp = portOf(o.hot.source), real = hotPorts(w, storeyId), owners = new Map(readFixturePorts(w).filter((q) => q.system === 'cw').map((q) => [String(q.id), String(q.owner)]));
    // a toilet takes cold only, unless its family has a hot connector
    const hf = fx.filter((f) => (o.hot.fixtures ? o.hot.fixtures.includes(f.id) : f.kind !== 'wc' || real.has(owners.get(f.id)))).map((f) => { const h = real.get(owners.get(f.id)); if (h) { ownHot++; return { ...f, p: h.p, out: h.out }; } return { ...f, p: hotFrom(f.p, o.hot.offset ?? 100) }; });
    hot = planWater({ source: { p: hp.at, out: axisOf(hp.axis) }, fixtures: hf, obstacles: [...(o.obstacles || []), ...boxesOfRuns(cold.runs, 25, 100)], rules: waterRules(dh.mat, dh.cls, 'hw', o.curve), pressure: o.pressure, system: 'hw', clearance: o.clearance ?? 25, zones: o.zones, snap: 100, relax: true,
      bearings: bearingsFor(w, 'hw', waterRules(dh.mat, dh.cls, 'hw', o.curve).sizes), loopBearings: bearingsFor(w, 'hwr', waterRules(dh.mat, dh.cls, 'hwr', o.curve).sizes),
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
/** The equipment field values that give a header's or selector box's ports the sizes of `kw`. */
const sizesOf = (kw) => { const t = lineSetFor(kw); return { load: capOf(kw), liquidline: String(odChoice(t.liquid)), gasline: String(odChoice(t.gas)) }; };
const capOf = (kw) => CAPACITIES.find((c) => Number(c) >= kw - 1e-9) || CAPACITIES[CAPACITIES.length - 1];
const lineSet = (kw) => { const t = lineSetFor(kw); return { liquid: { key: t.liquid, od: acrOdOf(t.liquid) }, gas: { key: t.gas, od: acrOdOf(t.gas) } }; };
const SYS_OF = { liquid: 'refl', gas: 'refg', hp: 'refg' }, PORT_OF = { liquid: 'ref-liquid', gas: 'ref-gas', hp: 'ref-hpgas' };

/**
 * MEP.4 and 0.17 MEP.5. Beside the MEP.4 form, `o` may say:
 *   modules: [GlobalId]        more outdoor units beside `outdoor`, joined by `header` (a refrigerant header), one outlet each
 *   hubs: [{ eq, units: [{ eq, capacity }] }]   indoor units fed through a branch selector box (kits after it) or a header (one outlet each)
 *   combination: { minRatio, maxRatio, maxUnits, minUnit, maxUnit, maxModules }   typed limits (mep/vrf.js)
 *   condensate.accessory: 'trap' | 'pump' | 'auto' (a pump only where gravity cannot fall), condensate.rise (mm a pump lifts)
 * A heat-recovery outdoor unit makes the main trunk three pipes; its indoor units are then fed through selector boxes only.
 * Units, boxes and modules may stand on other levels than the outdoor unit: the runs are drawn on its level and rise or fall to them.
 * The host's `obstacles` are in that level's axes.
 */
export function planRefrigerant(w, o) {
  const storeyId = w.byGuid(o.storey);
  if (!storeyId) refuse('model.err.nolevel');
  const eqs = readEquipment(w).map((e) => inStorey(w, storeyId, e)), eqOf = (g) => eqs.find((e) => e.guid === g) || refuse('mep.route.err.source');
  const main = eqOf(o.outdoor);
  const HR = main.values?.mode === 'heatrecovery', LINES = HR ? ['gas', 'liquid', 'hp'] : ['gas', 'liquid'];
  const num = (x, e) => Number(x) || Number(e.values?.capacity) || 1;
  const unit = (x) => { const e = eqOf(x.eq); return { eq: e, capacity: num(x.capacity, e) }; };
  const direct = (o.indoors || []).map(unit);
  const hubs = (o.hubs || []).map((h) => ({ eq: eqOf(h.eq), units: h.units.map(unit) })).filter((h) => h.units.length);
  const modules = [main, ...(o.modules || []).map(eqOf)];
  if (HR && (direct.length || hubs.some((h) => h.eq.kind !== 'bs-box'))) refuse('mep.rs.err.hr');
  if (modules.length > 1) {
    const h = o.header && eqOf(o.header);
    if (!h || h.kind !== 'ref-header') refuse('mep.rs.err.header');
    if (Number(h.values.outlets) < modules.length || (HR && h.values.pipes !== 'three-pipe')) refuse('mep.rs.err.outlets');
  }
  for (const h of hubs) if (h.eq.kind === 'ref-header' && Number(h.eq.values.outlets) < h.units.length) refuse('mep.rs.err.outlets');
  const total = [...direct, ...hubs.flatMap((h) => h.units)];
  if (!total.length) refuse('mep.rs.err.pick');
  const totalKw = total.reduce((n, u) => n + u.capacity, 0), moduleKw = modules.map((e) => Number(e.values?.capacity) || 0);
  // ---- headers and boxes take the sizes of what they carry (in the same undo step as the pipes) ----
  const changes = [], setValues = (eq, values) => { const next = { ...eq.values, ...values }; changes.push({ guid: eq.guid, values }); eq.values = next; return eq; };
  for (const h of hubs) {
    const kw = h.units.reduce((n, u) => n + u.capacity, 0);
    h.kw = kw;
    if (h.eq.kind === 'bs-box') setValues(h.eq, sizesOf(h.units.length === 1 ? h.units[0].capacity : kw));
    else setValues(h.eq, { ...sizesOf(kw), ...Object.fromEntries(h.units.map((u, i) => ['load' + (i + 1), capOf(u.capacity)])) });
  }
  let header = null;
  if (modules.length > 1) header = setValues(eqOf(o.header), { ...sizesOf(totalKw), ...Object.fromEntries(moduleKw.map((kw, i) => ['load' + (i + 1), capOf(kw || totalKw / modules.length)])) });
  // ---- an end of a pipe: a piece of equipment and the suffix of its port names ----
  const end = (eq, side = '', lines = LINES) => {
    const ps = portsAt(eq), by = Object.fromEntries(lines.map((l) => [l, ps.find((p) => p.name === PORT_OF[l] + side)]));
    if (lines.some((l) => !by[l])) refuse('mep.route.err.port');
    const size = (p) => ({ key: p.nominal, od: acrOdOf(p.nominal) });
    return { eq, side, p: lines.length === 3 ? by.liquid.at.slice() : by.liquid.at.map((v, i) => (v + by.gas.at[i]) / 2), ports: Object.fromEntries(lines.map((l) => [l, by[l].at.slice()])),
      out: axisOf(by.liquid.axis), ...Object.fromEntries(lines.map((l) => [l, size(by[l])])), drain: ps.find((p) => p.name === 'drain' && p.system === 'cond') || null };
  };
  // ---- the stages: one network from a source to its ends, each drawn by the shared engine ----
  const stages = [];
  if (header) modules.forEach((m, i) => stages.push({ role: 'module', source: end(header, '-out-' + (i + 1)), terms: [{ ...end(m), capacity: moduleKw[i] || totalKw / modules.length, id: m.guid }], lines: LINES }));
  stages.push({ role: 'main', source: header ? end(header) : end(main), lines: LINES,
    terms: [...direct.map((u) => ({ ...end(u.eq), capacity: u.capacity, id: u.eq.guid })), ...hubs.map((h) => ({ ...end(h.eq), capacity: h.kw, id: h.eq.guid }))] });
  for (const h of hubs) {
    const two = ['gas', 'liquid'], terms = h.units.map((u) => ({ ...end(u.eq, '', two), capacity: u.capacity, id: u.eq.guid }));
    if (h.eq.kind === 'bs-box') stages.push({ role: 'hub', hub: h, source: end(h.eq, '-out', two), terms, lines: two });
    else terms.forEach((t, i) => stages.push({ role: 'hub', hub: h, source: end(h.eq, '-out-' + (i + 1), two), terms: [t], lines: two }));
  }
  // the liquid and gas lines are one path: it runs at 45 degrees (or turns with two elbows) only when both systems say so
  const cg = bearingsOf(w, 'refg'), cl = bearingsOf(w, 'refl');
  const pairBearings = { runs: cg.runs === 'grid45' && cl.runs === 'grid45' ? 'grid45' : 'grid', turns: cg.turns === 'two45' && cl.turns === 'two45' ? 'two45' : 'one90' };
  const equipment = [], specs = [], done = [], failed = [], notes = [], kitsAll = [], planned = [];
  let bk = 0;
  for (const st of stages) {
    const run = (obstacles) => planPairs({ outdoor: st.source, indoors: st.terms, obstacles, lines: st.lines.length, ...(isDefault(pairBearings) ? {} : { bearings: pairBearings }),
      rules: { lineSet, gap: o.gap ?? 25, ...(o.minLeg ? { minLeg: o.minLeg } : { minLegOf: (od) => 2 * od + 4 }), ...(o.equivalent ? { equivalent: (kind) => Number(o.equivalent[kind]) || 0 } : {}) }, clearance: o.clearance ?? 25, zones: o.zones });
    const base = o.obstacles || [];
    let p = run(done.length ? [...base, ...boxesOfRuns(done, 25, 100)] : base);
    if (done.length && (!p.ok || p.failed.length)) { const q = run(base); if (q.runs.length && q.failed.length < (p.failed.length || (p.runs.length ? 0 : 99))) { p = q; if (!notes.includes('crossing')) notes.push('crossing'); } }
    planned.push({ st, p });
    done.push(...p.runs);
    failed.push(...p.failed);
    for (const n of p.notes) if (n !== 'limits-not-set' && !notes.includes(n)) notes.push(n);
    // 0.14 MEP.4: the branch kits are equipment (a refnet joint on each line), and every run end is fixed to the port it stands on, so a moved unit or joint takes its pipes along
    const kitGuids = p.kits.map((k) => {
      bk++; kitsAll.push(k);
      return Object.fromEntries(k.parts.map((part) => {
        const guid = val(w.guid()), joint = jointSpec(k, part);
        equipment.push({ ...joint, storey: o.storey, guid, tag: 'BK' + bk + { liquid: '-L', gas: '-G', hp: '-H' }[part.line] });
        return [part.line, guid];
      }));
    });
    const endOf = (ref, line) => {
      if (!ref) return null;
      if (ref.kit !== undefined) return { eq: kitGuids[ref.kit][line], port: ref.port };
      const e = ref.outdoor ? st.source : st.terms.find((t) => t.id === ref.unit);
      return { eq: e.eq.guid, port: PORT_OF[line] + e.side };
    };
    specs.push(...p.runs.map((r) => ({ storey: o.storey, kind: 'pipe', system: SYS_OF[r.line], mat: 'acr', cls: acrClassFor(r.size), size: r.size, slope: 0, points: r.points.map((q) => q.map((v) => Math.round(v * 1000) / 1000)), ends: [endOf(r.from, r.line), endOf(r.to, r.line)] })));
  }
  const plan = totals(o, main, total, hubs, planned, { failed, notes, kits: kitsAll });
  const combination = checkCombination({ outdoor: moduleKw.filter((v) => v > 0), indoor: total.map((u) => u.capacity), limits: o.combination || {} });
  for (const c of combination.checks) if (!c.ok) plan.failed.push({ id: 'system', error: 'combo-' + c.key, value: c.value, limit: c.limit });
  plan.ok = !plan.failed.length;
  let condensate = null;
  if (o.condensate) {
    condensate = condensateOf(w, o, total.map((u) => ({ id: u.eq.guid, eq: u.eq, drain: portsAt(u.eq).find((p) => p.name === 'drain' && p.system === 'cond') || null })).filter((u) => u.drain));
    specs.push(...condensate.specs);
    equipment.push(...condensate.equipment);
  }
  return { ok: plan.ok && (!condensate || condensate.ok), specs, equipment, changes, plan, combination, condensate, lines: LINES.length, failed: [...plan.failed, ...(condensate?.failed || [])] };
}

/** The whole system's lengths, heights and typed limits, from the stages' own (a unit behind a box: the trunk to the box and the pipes after it). */
function totals(o, main, units, hubs, planned, out) {
  const mainPlan = planned.find((x) => x.st.role === 'main')?.p;
  const hubOf = (id) => hubs.find((h) => h.units.some((u) => u.eq.guid === id));
  const walk = (kind) => {
    const perUnit = {};
    for (const u of units) {
      const g = u.eq.guid, h = hubOf(g);
      if (!h) { const v = mainPlan?.[kind]?.perUnit[g]; if (v !== undefined) perUnit[g] = v; continue; }
      const a = mainPlan?.[kind]?.perUnit[h.eq.guid], b = planned.find((x) => x.st.role === 'hub' && x.st.terms.some((t) => t.id === g))?.p[kind]?.perUnit[g];
      if (a !== undefined && b !== undefined) perUnit[g] = a + b;
    }
    return { total: planned.reduce((n, x) => n + (x.p[kind]?.total || 0), 0), longest: Math.max(0, ...Object.values(perUnit)), perUnit };
  };
  const lengths = walk('lengths'), equivalent = o.equivalent ? walk('equivalent') : null, used = equivalent || lengths;
  const portZ = (e) => portsAt(e).find((p) => p.name === 'ref-liquid')?.at[2] ?? e.z;
  const heights = Object.fromEntries(units.map((u) => [u.eq.guid, portZ(u.eq) - portZ(main)]));
  const checks = [], Lim = o.limits || {};
  const chk = (key, value, limit, id) => { if (Number.isFinite(limit)) { const row = { key, id, value, limit, ok: value <= limit + 1e-9 }; checks.push(row); if (!row.ok) out.failed.push({ id: id ?? 'limits', error: 'limit-' + key, over: Math.round((value - limit) * 10) / 10 }); } };
  chk('maxTotal', used.total, Lim.maxTotal);
  chk('maxLongest', used.longest, Lim.maxLongest);
  for (const u of units) { chk('maxOutdoorAbove', -heights[u.eq.guid], Lim.maxOutdoorAbove, u.eq.guid); chk('maxOutdoorBelow', heights[u.eq.guid], Lim.maxOutdoorBelow, u.eq.guid); }
  const hs = Object.values(heights);
  chk('maxIndoorIndoor', Math.max(...hs) - Math.min(...hs), Lim.maxIndoorIndoor);
  if (!checks.length) out.notes.push('limits-not-set');
  return { ...out, runs: planned.flatMap((x) => x.p.runs), checks, lengths, equivalent, heights };
}

/**
 * Condensate by gravity (MEP.2's rule) from the units' drain ports to one outlet, every run end that stands on a port fixed to it
 * (0.17 MEP.5: a moved unit takes its drain along). An accessory stands OUT mm straight out of a unit's drain: a trap, or a pump
 * that lifts `rise` mm before the drain falls.
 */
function condensateOf(w, o, units) {
  const C = o.condensate, std = o.std || projectStandard() || 'us', d = runDefaults('pipe', 'cond', null, std), sizes = sizeTable(d.mat, d.cls), by = new Map(sizes.map((s) => [s.nominal, s]));
  const rules = { sizes, slopeOf: (n) => by.get(n)?.slope ?? null, capacity: () => Infinity };   // condensate carries no fixture units: the unit's own drain size is the floor
  const acc = C.accessory || 'none', rise = Number.isFinite(C.rise) ? C.rise : 500, OUT = 250;
  const r3 = (v) => v.map((x) => Math.round(x * 1000) / 1000), plus = (p, a, k) => p.map((v, i) => v + a[i] * k);
  const dnOf = (u) => (std === 'br' ? Math.round(u.drain.size) : u.drain.nominal ? Number(eval_nps(u.drain.nominal)) : 0);
  const run = (with_) => {
    const equipment = [], lead = [], fixtures = [], failed = [];
    let n = 0;
    for (const u of units) {
      const a = axisOf(u.drain.axis, [0, -1, 0]), kind = with_.get(u.id);
      if (!kind || a[2]) { fixtures.push({ id: u.id, p: u.drain.at.slice(), dir: axisOf(u.drain.axis, [0, 0, -1]), units: 0, dn: dnOf(u), port: { eq: u.eq.guid, port: u.drain.name } }); continue; }
      const nps = u.eq.values?.drain || '1/2', values = { drain: nps };
      const local = kind === 'pump' ? equipmentValues('cond-pump', values) : equipmentValues('cond-trap', values);
      const probe = portsAt({ kind: 'cond-' + kind, values: local, x: 0, y: 0, z: 0, rot: 0 }).find((p) => p.name === 'drain-in');
      const rot = Math.round(Math.atan2(a[1], a[0]) * 180 / Math.PI), at = plus(u.drain.at, a, OUT - probe.at[0]);
      const eq = { kind: 'cond-' + kind, values: local, x: r3(at)[0], y: r3(at)[1], z: r3([0, 0, u.drain.at[2] - probe.at[2]])[2], rot };
      const guid = val(w.guid()), ports = portsAt(eq), inp = ports.find((p) => p.name === 'drain-in'), outp = ports.find((p) => p.name === 'drain');
      equipment.push({ ...eq, storey: o.storey, guid, tag: (kind === 'pump' ? 'CP' : 'CT') + (++n) });
      lead.push({ points: [r3(u.drain.at), r3(inp.at)], nominal: u.drain.nominal, ends: [{ eq: u.eq.guid, port: u.drain.name }, { eq: guid, port: 'drain-in' }] });
      if (kind === 'trap') { fixtures.push({ id: u.id, p: outp.at.slice(), dir: a, units: 0, dn: dnOf(u), port: { eq: guid, port: 'drain' } }); continue; }
      if (rise > local.lift) failed.push({ id: u.id, error: 'pump-lift', over: Math.round(rise - local.lift) });
      const foot = plus(outp.at, a, 150), top = plus(foot, [0, 0, 1], Math.max(150, rise));
      const head = plus(top, a, 200);   // over and then down: the gravity rule starts falling from here
      lead.push({ points: [r3(outp.at), r3(foot), r3(top), r3(head)], nominal: u.drain.nominal, ends: [{ eq: guid, port: 'drain' }, null] });
      fixtures.push({ id: u.id, p: r3(head), dir: [0, 0, -1], units: 0, dn: dnOf(u), port: null });
    }
    const plan = planDrainage({ fixtures, outlet: C.outlet, obstacles: o.obstacles || [], rules, minTail: 50, clearance: o.clearance ?? 25, bearings: bearingsFor(w, 'cond', sizes) });
    return { plan, equipment, lead, fixtures, failed };
  };
  const kinds = new Map(units.map((u) => [u.id, acc === 'trap' || acc === 'pump' ? acc : null]));
  let r = run(kinds);
  if (acc === 'auto') {
    const stuck = r.plan.failed.filter((f) => f.error === 'no-fall').map((f) => String(f.id));
    if (stuck.length) { for (const id of stuck) if (kinds.has(id)) kinds.set(id, 'pump'); r = run(kinds); }
  }
  const smallest = (nominal) => (std === 'br' ? sizes[0] : sizes.find((s) => s.nominal + 1e-9 >= Number(eval_nps(nominal || '1/2'))) || sizes[0]);
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1;
  const portAt = (q) => r.fixtures.find((f) => f.port && near(f.p, q))?.port || null;
  const specs = [
    ...r.lead.map((l) => ({ storey: o.storey, kind: 'pipe', system: 'cond', mat: d.mat, cls: d.cls, size: smallest(l.nominal).key, slope: 0, points: l.points, ends: l.ends })),
    ...r.plan.runs.map((x) => ({ storey: o.storey, kind: 'pipe', system: 'cond', mat: d.mat, cls: d.cls, size: x.size, slope: x.slope, role: x.role === 'main' ? 'main' : x.role, points: noShortJogs(x.points), ends: [portAt(x.points[0]), portAt(x.points[x.points.length - 1])] })),
  ];
  const failed = [...r.plan.failed, ...r.failed];
  return { ok: r.plan.ok && !r.failed.length, specs, equipment: r.equipment, failed, runs: r.plan.runs, pumps: r.equipment.filter((e) => e.kind === 'cond-pump').length, traps: r.equipment.filter((e) => e.kind === 'cond-trap').length, plan: r.plan };
}
/** 0.17 MEP.5: a level jog too short for its two elbows (under JOG mm) is taken out by running its two neighbouring legs on until
 *  they meet; the ends stay where they are. Left alone where the neighbours are parallel, not level, or would turn back. */
const JOG = 100;
function noShortJogs(points) {
  const P = points.map((q) => q.slice());
  for (let i = 1; i + 2 < P.length; i++) {
    const [a, b, c, e] = [P[i - 1], P[i], P[i + 1], P[i + 2]];
    if (Math.hypot(c[0] - b[0], c[1] - b[1]) >= JOG || [a, c, e].some((q) => Math.abs(q[2] - b[2]) > 1)) continue;
    const u = [b[0] - a[0], b[1] - a[1]], v = [e[0] - c[0], e[1] - c[1]], cross = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(cross) < 0.1 * Math.hypot(...u) * Math.hypot(...v)) continue;
    const t = ((c[0] - a[0]) * v[1] - (c[1] - a[1]) * v[0]) / cross, x = [a[0] + u[0] * t, a[1] + u[1] * t, b[2]];
    if (t <= 0 || (e[0] - x[0]) * v[0] + (e[1] - x[1]) * v[1] <= 0) continue;
    P.splice(i, 2, x);
    i = Math.max(0, i - 2);
  }
  return P;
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
