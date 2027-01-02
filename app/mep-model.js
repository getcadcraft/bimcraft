/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-model.js — pipe and duct runs (0.6 DF.29, session `bim-draw`; the spike is docs/spikes/bimcraft-mep.md). No DOM:
 * bin/test-bimcraft.mjs --mep runs it in Node. Plan mm in the storey's own axes; z = the centre line's height above the level.
 *
 * A RUN is what a person draws: a centre line by clicks at a height, with one size, a material and class (pipes) or a shape
 * and size (ducts), and a system. It is an IfcElementAssembly (.USERDEFINED. "Pipe run" / "Duct run") contained in its
 * level, holding its definition in CadCraft_MepRun, and aggregating what is made from it — never edited by hand, made again
 * whenever any run of that level changes (as walls' joins are):
 *   - straight SEGMENTS: IfcPipeSegment / IfcDuctSegment .RIGIDSEGMENT. (IFC2X3 IfcFlowSegment), an extruded profile
 *     (pipes a ring of the table's OD and wall; ducts a circle, rectangle or flat oval), plus an 'Axis' line;
 *   - FITTINGS made by themselves: an ELBOW where the line turns (.BEND., a revolved profile; steel pipe at the ASME B16.9
 *     long radius, other pipe at one OD, round duct at 1.5 D, rectangular duct at one width — or one height for a turn up or
 *     down), a TEE where a run ends on another run's line (.JUNCTION.; the host is split there), a REDUCER / TRANSITION where
 *     two runs meet end to end at different sizes (.TRANSITION.; round = revolved, else a lofted faceted body), an elbow
 *     where two runs of one size meet end to end at an angle; IFC2X3 IfcFlowFitting;
 *   - VALVES placed on a pipe (IfcValve .ISOLATING. gate / ball, .REGULATING. globe, .CHECK. check; IFC2X3
 *     IfcFlowController): generic bodies sized from the pipe (no maker's dimensions: the help says so).
 *     0.9.1 (#1499, #1493): more kinds — butterfly, balancing, control valves, a strainer (IfcFilter), volume and fire dampers on
 *     DUCTS (IfcDamper) — and manufacturers' families ({ kind: 'oem', fam }): mep/inline.js, mep/oem-families.js. A run may be
 *     drawn in one of the model's own PIPE SPECS (material `spec:<id>`, no class; mep/pipe-specs.js): its segments carry
 *     CadCraft_PipeSpec and their IfcPipeSegmentType the spec's dimensions.
 * Every part has its ports (IfcDistributionPort, nested — IFC2X3: IfcRelConnectsPortToElement — SINK at its upstream
 * end, SOURCE at the others, PIPE / DUCT, the system's type) and touching ports are connected (IfcRelConnectsPorts). Parts
 * are assigned to their system: IfcDistributionSystem (IFC2X3 IfcSystem, ObjectType = the IFC4 name) found by
 * CadCraft_MepSystem.Key or made, serving the building (IfcRelServicesBuildings), dropped when nothing is left in it. Each
 * part has its type (IfcPipeSegmentType "Copper pipe, type L", IfcPipeFittingType "Elbow", …), material, a surface colour
 * per system, CadCraft_Pipe / CadCraft_Duct / CadCraft_MepFitting / CadCraft_Valve, and for segments Pset_PipeSegmentTypeCommon
 * (pipes) and Qto_PipeSegmentBaseQuantities / Qto_DuctSegmentBaseQuantities.
 * Slope (drains): a run falls by `slope` (rise per run) along its horizontal length from its first point; sanitary and
 * storm systems start at the smallest slope their standard allows the size (mep/pipes.js drainSlope: the International
 * Plumbing Code for the US tables, NBR 8160 for the Brazilian ones).
 * Pipes come from mep/pipes.js: the US tables, or the Brazilian ones (PVC soldável, PVC esgoto) named by DN.
 *
 *   PIPE_SYSTEMS, DUCT_SYSTEMS, VALVE_KINDS, RUN_PSET
 *   sectionOf(run) → { kind, round, od, wall, w, h, shape, label } | null      runVertices(run) → [[x, y, z]] (slope applied)
 *   mepLayout(runs) → { runs: Map(guid → { parts }), error? }   pure: what the runs make (parts with their ends)
 *   readRuns(w) · placeRun(spec) → op · changeRun(guid, ch) → op · removeRuns(guids) → op · addValve(guid, at, kind) → op
 *   addValve(guid, at, kind, fam?) · inlineFits(run, { kind, fam }) → bool (0.9.1)
 *   regenMep(w, storey) · runSchedules(w) → { pipes, ducts, fittings } rows · pipeForFlow(mat, cls, q, vmax) · ductForFlow(…)
 *   drainPlan(w) → Map(guid → { id, std, units, floor, size, need, grow, toobig })   sanitary runs by the fixture units they carry
 *     (mep/drainage.js: UHC of NBR 8160 for the Brazilian pipes, DFU of the IPC for the others), each run's `role` (branch | main,
 *     CadCraft_MepRun DrainRole) choosing the table; need = the smallest size that carries them. sizeDrains() → op: every
 *     sanitary run smaller than it needs made that size (never smaller than drawn), one undo step.
 *   readFixturePorts(w) → [{ id, owner, storey, p, dir, domain, system, size, flow, fixture, connected }]   the ports families wrote on
 *     their elements (CadCraft_Connector; family-ops.js), in their storey's plan mm. A run whose end lies on one (within 0.6 mm)
 *     is connected to it when the run is made; joinPorts(w, storey, ports) connects new ports to touching free ones.
 *   Errors: mep.err.points, mep.err.size, mep.err.back (a run doubling back on itself), mep.err.short (a leg too short for its
 *   fittings), mep.err.valve, mep.err.none.
 *   0.12 (#1988, #1989): mepLayout's mep.err.short carries `detail` { run, leg, a, b, length, have, need, fits: [{ kind, at, other }] } and
 *   planLayout refuses it as mep.err.short.at (fill: leg, fits, have, need) — refuseLayout; an end makes a tee only when it lies in the
 *   host's section (touches it), not anywhere within half its width; an elbow's radius follows the side IN its plane (a riser turning
 *   over its width no longer crosses itself); sizes that change at a corner get the elbow, then the reducer on the run it turns into.
 *   connectedPairs(w) (mep/ports.js): elements joined at a port, for the clash check.
 * 0.7 LC.9 (session `mep-07`): a run's end may be FIXED to a port of a piece of equipment (mep/equipment.js): `ends` = [start, end],
 * each null or { eq: equipment GlobalId, port: port name }, kept in CadCraft_MepRun.Ends. regenMep puts a fixed end where that port
 * now is (so a run follows the equipment it starts or ends on, and an edit to the run keeps that end on the port) and connects
 * the run's end port to the equipment's (IfcRelConnectsPorts). systemForKey(w, kind, key) is the system equipment joins.
 * Steel runs may be cut into spools (mep/spools.js): `spoolMax` (mm, 0 = not spooled), `fieldWelds` (mm along the drawn line),
 * `line` (its line number); mepLayout takes `weldCuts` (mm along the drawn line) and cuts straight pipe there, and regenMep writes
 * each part's CadCraft_Spool.
 */
import { follow as followRuns } from './mep/follow.js';
import { networkOf, openEnds, planReroute } from './mep/reroute.js';
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { round } from './model-write.js';
import { t as tr } from './i18n.js';
import { bearingsOf, systemRows } from './mep/bearings-model.js';
import { pipeSize, bendRadius, drainSlope, DEFAULT_CLASS, sizesFor, SYSTEM_MATERIALS, standardOf, projectStandard } from './mep/pipes.js';
import { sizeSection, sectionLoss } from './mep/sizing.js';
import { tee as catalogTee, reducer as catalogReducer, nps as catalogNps } from './mep/fittings-catalog.js';   // FX.1357: fittings drawn at the catalogue's lengths
import { readEquipment, portsAt, portsOfElement, inStorey, PORT_PSET } from './mep/equipment.js';   // 0.7 LC.9 (mep-07): runs fixed to equipment ports
import { readPorts } from './mep/ports.js';
export { connectedPairs } from './mep/ports.js';   // #1988: the clash check's "joined at a port" pairs
import { spooled, planSpools, assignSpools, SPOOL_PSET } from './mep/spools.js';   // 0.7 LC.9 (mep-07): steel spools
import { CONNECTOR_PSET } from './family-model.js';
import { drainNetwork, smallestSize, upstreamFirst, MAIN_MIN_DN } from './mep/drainage.js';
import { reslope } from './mep/slope.js';
import { pinGuard } from './pin-core.js';   // MW.1720
import { planSlope } from './mep/slope-follow.js';   // MW.618
import { supportIdsOf, shareSupports } from './mep/run-supports-own.js';   // FX.1406: a run's supports go with it
// 0.9.1 #1499 / #1493: a person's own pipe specs, more in-line components (butterfly, balancing, control, strainer, dampers), manufacturers' families
import { specOfMaterial, specStamp, systemSpec, specMaterial, hasFittings, specElbow, specTee, specReducer } from './mep/pipe-specs.js';
import { syncMepData } from './mep/pipe-specs-model.js';
import { INLINE, INLINE_KINDS, OEM_KIND, inlineLength } from './mep/inline.js';
import { familyById, inlineFrame, placeInline } from './mep/oem-families.js';
import { add3 as add, cross3 as cross, dist3 as dist, dot3 as dot, len3 as len, scale3 as mul, sub3 as sub, unit3 as norm } from './geom-vec.js';   // shared helpers (0.11 PERF.74; tools/perf/util-copies.mjs)

export const RUN_PSET = 'CadCraft_MepRun';
const SYS_PSET = 'CadCraft_MepSystem';
const IN = 25.4;
/** Pipe systems: the IFC4 system type, the plan colour (a page token), the surface colour in the file, the usual material. */
export const PIPE_SYSTEMS = {
  cw: { ifc: 'DOMESTICCOLDWATER', token: '--layer-blue', rgb: [0.10, 0.44, 0.76], mat: 'copper' },
  hw: { ifc: 'DOMESTICHOTWATER', token: '--layer-red', rgb: [0.88, 0.19, 0.19], mat: 'copper' },
  hwr: { ifc: 'DOMESTICHOTWATER', token: '--layer-orange', rgb: [0.94, 0.55, 0.0], mat: 'copper' },
  san: { ifc: 'SEWAGE', token: '--layer-ochre', rgb: [0.55, 0.35, 0.17], mat: 'pvc', drain: true },
  vent: { ifc: 'VENT', token: '--ink-2', rgb: [0.53, 0.56, 0.59], mat: 'pvc' },
  storm: { ifc: 'STORMWATER', token: '--layer-cyan', rgb: [0.05, 0.52, 0.60], mat: 'pvc', drain: true },
  chw: { ifc: 'CHILLEDWATER', token: '--layer-violet', rgb: [0.23, 0.36, 0.86], mat: 'steel' },
  hhw: { ifc: 'HEATING', token: '--layer-magenta', rgb: [0.76, 0.15, 0.36], mat: 'steel' },
  gas: { ifc: 'GAS', token: '--layer-ochre', rgb: [0.98, 0.69, 0.02], mat: 'steel' },
  fire: { ifc: 'FIREPROTECTION', token: '--layer-red', rgb: [0.85, 0.28, 0.06], mat: 'steel' },
  // 0.8 SU.888 (sx-mep): split / VRF refrigerant lines (ACR tube by OD, mep/tables-acr.js) and condensate drains
  refl: { ifc: 'REFRIGERATION', token: '--layer-green', rgb: [0.18, 0.62, 0.35], mat: 'acr' },
  refg: { ifc: 'REFRIGERATION', token: '--layer-cyan', rgb: [0.42, 0.75, 0.88], mat: 'acr' },
  cond: { ifc: 'DRAINAGE', token: '--ink-2', rgb: [0.45, 0.48, 0.52], mat: 'pvc', drain: true },
  cdw: { ifc: 'CONDENSERWATER', token: '--layer-orange', rgb: [0.90, 0.50, 0.10], mat: 'steel' },   // FX.614: condenser water of a water-cooled chiller (mep/plant.js)
};
export const DUCT_SYSTEMS = {
  supply: { ifc: 'AIRCONDITIONING', token: '--layer-blue', rgb: [0.11, 0.49, 0.84] },
  return: { ifc: 'VENTILATION', token: '--layer-green', rgb: [0.22, 0.70, 0.29] },
  exhaust: { ifc: 'EXHAUST', token: '--layer-orange', rgb: [0.96, 0.62, 0.0] },
  outside: { ifc: 'VENTILATION', token: '--layer-cyan', rgb: [0.08, 0.67, 0.75] },
  // 0.8 EG.2 (mep_PART_2): cable trays and conduits are drawn as runs of these two systems (IfcCableCarrierSegment / fitting, carrier ports)
  tray: { ifc: 'ELECTRICAL', token: '--layer-orange', rgb: [0.93, 0.55, 0.12], carrier: 'tray' },
  conduit: { ifc: 'ELECTRICAL', token: '--layer-ochre', rgb: [0.80, 0.62, 0.10], carrier: 'conduit' },
};
/** 'tray' | 'conduit' for a run of a cable-carrier system, else null. */
export const carrierOf = (r) => (r && r.kind === 'duct' ? DUCT_SYSTEMS[r.system]?.carrier || null : null);
/** The words for a run of this kind and system: pipe, duct, or tray (MW.1797). */
export const runWordKey = (r) => (r.kind !== 'duct' ? 'mep.run.pipe' : carrierOf(r) === 'tray' ? 'mep.run.tray' : 'mep.run.duct');
/** The in-line components a run can carry → their IFC PredefinedType (mep/inline.js: valves and a strainer on pipes, dampers on ducts). */
export const VALVE_KINDS = Object.fromEntries(INLINE_KINDS.map((k) => [k, INLINE[k].pre]));
/** Whether a run of this kind can carry this component ({ kind, fam? }): a built-in kind made for it, or a family whose two ports are of it. */
export function inlineFits(r, v) {
  if (carrierOf(r)) return false;
  if (v.kind === OEM_KIND) { const f = inlineFrame(familyById(v.fam)); return f.ok && f.kind === r.kind; }
  return INLINE[v.kind]?.on === r.kind;
}
export const DUCT_SHAPES = ['round', 'rect', 'oval'];
/** What a person picks when drawing a duct: the three shapes and (sg-2460) FLEXIBLE round duct. A flexible duct is stored as shape 'round' with `flex: true`
 *  (so every size, port and loss rule of a round duct holds for it); the choice value 'flex' is that pair. */
export const DUCT_TYPES = ['round', 'rect', 'oval', 'flex'];
export const ductTypeOf = (r) => (r && r.flex && r.shape === 'round' ? 'flex' : r?.shape || 'rect');
export const ductTypeFields = (v) => (v === 'flex' ? { shape: 'round', flex: true } : { shape: v, flex: false });
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };

// ---- vectors ----
/** A horizontal direction across a leg (its "width" side), carried over from a neighbour on a vertical leg. */
const across = (d, prev) => (Math.abs(d[2]) < 0.9 ? norm([-d[1], d[0], 0]) : prev || [1, 0, 0]);
/** Each leg's width side (#1988): a level leg its own; a vertical one its neighbour's before it, or (a run that starts by rising or
 *  falling) the first level leg after it, so a riser that turns across turns over its height, as a duct does. */
function legWds(legs) {
  const out = [];
  let prev = null;
  for (let i = 0; i < legs.length; i++) {
    const d = legs[i].d;
    if (Math.abs(d[2]) < 0.9) prev = across(d, prev);
    else if (!prev) { const lv = legs.slice(i + 1).find((l) => Math.abs(l.d[2]) < 0.9); prev = lv ? across(lv.d, null) : [1, 0, 0]; }
    out.push(prev);
  }
  return out;
}

/** The section a run is drawn with (mm), or null when that size is not made. */
export function sectionOf(r) {
  if (r.kind === 'pipe') {
    const p = pipeSize(r.mat, r.cls, r.size);
    if (!p) return null;
    // a run that fell back from its spec's fittings table (no room for it: see layoutFit) bends at the spec's factor again
    const R = r.noFit && p.spec ? (specOfMaterial(r.mat)?.elbow || 1.5) * p.od * IN : bendRadius(p) * IN;
    return { kind: 'pipe', round: true, shape: 'round', od: p.od * IN, wall: p.wall * IN, id: p.id * IN, nps: p.nps, w: p.od * IN, h: p.od * IN, R, label: p.label || p.size + '"', p };
  }
  const w = Number(r.w), h = r.shape === 'round' ? w : Number(r.h);
  const minDim = carrierOf(r) ? 10 : 50;   // a conduit is narrower than a duct
  if (!(w >= minDim) || !(h >= minDim) || !DUCT_SHAPES.includes(r.shape)) return null;
  if (r.shape === 'oval' && !(w > h)) return null;
  const flex = !!r.flex && r.shape === 'round' && !carrierOf(r);   // sg-2460: flexible round duct
  return { kind: 'duct', round: r.shape === 'round', shape: r.shape, ...(flex ? { flex: true } : {}), od: r.shape === 'round' ? w : null, w, h, label: r.shape === 'round' ? 'Ø' + Math.round(w) + (flex ? ' flex' : '') : Math.round(w) + '×' + Math.round(h) };   // i18n-ignore: size marks
}
/** The bend's centre-line radius for a turn from d1 to d2 (mm); wd = the width side of the section going into it. */
function bendR(sec, d1, d2, wd) {
  if (sec.kind === 'pipe') return sec.R;
  if (sec.flex) return 1.0 * sec.w;   // flexible duct bends at one diameter on the centre line (a smooth sweep, no rigid elbow)
  if (sec.round) return 1.5 * sec.w;
  // one of the side IN the bend's plane: the height when the width side lies along the bend's axis (a turn up or down, or any turn of
  // a riser over its height), else the width. #1988: a turn up of a 559 × 152 duct whose width lay in the plane was drawn at 152,
  // so its inside ran 127.5 mm past the axis (a solid that crosses itself, and 5" into the straight).
  const m = norm(cross(d1, d2));
  if (!wd) return Math.abs(m[2]) > 0.7 ? sec.w : sec.h;
  return Math.abs(dot(m, wd)) > 0.7 ? sec.h : sec.w;
}

/** The run's corners with its slope applied (it falls from its first point along its horizontal length). */
export function runVertices(r) {
  const out = [];
  let fall = 0;
  for (let i = 0; i < r.points.length; i++) {
    const q = r.points[i];
    if (i) { const p = r.points[i - 1]; fall += (r.slope || 0) * Math.hypot(q[0] - p[0], q[1] - p[1]); }
    out.push([q[0], q[1], (q[2] || 0) - fall]);
  }
  // corners on one spot count once
  return out.filter((q, i) => !i || dist(q, out[i - 1]) > 0.5);
}

/** A bend at corner P from direction d1 to d2 with radius R: its two tangent points, centre and angle. */
function bendAt(P, d1, d2, R) {
  const c = Math.max(-1, Math.min(1, dot(d1, d2))), th = Math.acos(c);
  const T = R * Math.tan(th / 2);
  const n = norm(sub(d2, mul(d1, c)));
  const p0 = sub(P, mul(d1, T)), p1 = add(P, mul(d2, T));
  return { p0, p1, center: add(p0, mul(n, R)), n, th, T, R, d1, d2 };
}

// ---- a pipe spec's fittings table: parts of a run in a spec that has one carry `fit` = { by: 'spec' (the table's length) | 'run' (not
// in the table, or no room for it: sized from the run) }. Runs in specs without a table carry nothing (they are made as before). ----
const tableOf = (r) => { const s = r.kind === 'pipe' ? specOfMaterial(r.mat) : null; return s && hasFittings(s) ? s : null; };
/** MW.1002: how far apart along the pipe two branches may meet it and still be one fitting (mm). */
export const DOUBLE_TOL = 5;
const sameSpec = (a, b) => !!a.sec.p?.spec && a.sec.p.spec === b.sec.p?.spec;
/** FX.1357: a steel run (no pipe spec) marked to draw its fittings at the catalogue's lengths (ASME B16.9) → its nominal size, else null. */
const catalogSize = (r) => (r.kind === 'pipe' && r.mat === 'steel' && !r.noFit && !r.sec.p?.spec && catalogNps(r.size) !== null ? String(r.size) : null);
function reducerFit(a, b) {
  const spec = tableOf(a) || tableOf(b);
  if (!spec) {
    const x = catalogSize(a), y = catalogSize(b);
    if (!(a.catalogue || b.catalogue)) return null;
    if (!x || !y) return { by: 'run' };
    const c = catalogNps(x) > catalogNps(y) ? catalogReducer(x, y) : catalogReducer(y, x);
    return c ? { by: 'catalogue', length: c.H } : { by: 'run' };
  }
  const len = !a.noFit && !b.noFit && sameSpec(a, b) ? specReducer(spec, a.sec.p.size, b.sec.p.size) : null;
  return len ? { by: 'spec', length: len } : { by: 'run' };
}
/** MW.1162: a fixture fitting's sweep (mm) for an inlet. Our rule, not a maker's table: the sweep radius is 1.0 × the branch diameter, but
 *  never more than the inlet's own center-to-end (the four ports stay where a double tee's are). The barrel is longer below by this much. */
export const fixtureSweep = (branchDiameter, centerToEnd) => Math.max(0, Math.min(branchDiameter, centerToEnd));
const STEEP = Math.cos(20 * Math.PI / 180);   // MW.1162: a fixture fitting's barrel is within 20 degrees of vertical
/** MW.1162: the two ends of a tee's run part: `m` each way, and a fixture fitting's barrel `ext` longer on its lower side. */
export const runEnds = (p) => [sub(p.at, mul(p.d, p.m + (p.down < 0 ? p.ext : 0))), add(p.at, mul(p.d, p.m + (p.down > 0 ? p.ext : 0)))];
export const runLen = (p) => 2 * p.m + (p.ext || 0);
function teeFit(host, branch, wye) {
  const spec = tableOf(host) || tableOf(branch);
  if (!spec) {
    if (!host.catalogue) return null;
    const x = catalogSize(host), y = catalogSize(branch), t = !wye && x && y ? catalogTee(x, y) : null;
    return t ? { by: 'catalogue', run: t.C, branch: t.M } : { by: 'run' };
  }
  const c = !wye && !host.noFit && !branch.noFit && sameSpec(host, branch) ? specTee(spec, host.sec.p.size, branch.sec.p.size) : null;
  return c ? { by: 'spec', run: c.run, branch: c.branch } : { by: 'run' };
}

/**
 * What the runs of one level make. runs: [{ guid, kind, system, sec, verts, valves: [{ s (mm along the run), kind }] }]
 * → { runs: Map(guid → { parts: [part] }), error } where a part is
 *   { kind: 'segment', a, b, d, wd }  { kind: 'bend', p0, p1, center, n, th, R, d1, d2, wd }   { kind: 'tee', at, d, bd, m, mb, wd, branch } (0.13 MEP.2: `form: 'wye', angle` too when the branch run is marked `junction: 'wye'` and leans with the flow; still a tee part for the IFC class, the spools and the PCF; MW.1002: `double: true` with `bd2, at2, mb2, run2, branchSec2, angle2` when two branches meet there from opposite sides; MW.1162: `form: 'fixture', ext, down` for a double fixture fitting, `fixWhy` when one was asked for and not made — also set on the asking runs' entries in the result map)
 *   { kind: 'reducer', a, b, d, wd, from, to }  { kind: 'valve', a, b, d, wd, valve }
 * and every part has `ports`: [{ p, out (unit, outward), flow: 'SINK' | 'SOURCE' }].
 */
export function mepLayout(runs) {
  const R = runs.filter((r) => r.sec && r.verts.length >= 2);
  const out = new Map(R.map((r) => [r.guid, { parts: [] }]));
  const tolOf = (r) => Math.max(5, Math.min(r.sec.w, r.sec.h) * 0.3);
  const legs = (r) => r.verts.slice(1).map((b, i) => { const a = r.verts[i], L = dist(a, b); return { a, b, L, d: norm(sub(b, a)) }; });
  for (const r of R) { r.legs = legs(r); if (r.legs.some((l) => l.L < 1)) return { runs: out, error: 'mep.err.points' }; r.wds = legWds(r.legs); }
  /** #1989: an end TOUCHES a host leg when it lies in the host's section there (on its line, or inside its body), never merely within
   *  half its width of the line in any direction: a branch 200 mm under a 300 high trunk is not on it. */
  const touches = (o, i, P, foot, tol) => {
    const off = sub(P, foot);
    if (len(off) <= tol) return true;
    const wd = o.wds[i], up = cross(o.legs[i].d, wd), x = Math.abs(dot(off, wd)), y = Math.abs(dot(off, up));
    if (o.sec.round) return Math.hypot(x, y) <= o.sec.w / 2 + 1;
    return x <= o.sec.w / 2 + 1 && y <= o.sec.h / 2 + 1;
  };
  // ---- where runs meet: end to end, or an end on another run's line (a tee) ----
  const endAt = (r, e) => (e === 0 ? r.verts[0] : r.verts[r.verts.length - 1]);
  const joins = [], tees = [];
  const used = new Set();
  // MW.1002: two pipe ends that meet ON a third pipe's line, coming from opposite sides of it, are two branches into it (one double fitting),
  // not a pipe running end to end through it. Only exactly two: with a third end there, all is joined as before.
  const backToBack = (r, e, o, f) => {
    if (r.kind !== 'pipe' || o === r) return false;
    const P = endAt(r, e), Q = endAt(o, f), tol = Math.max(tolOf(r), tolOf(o));
    if (R.some((x) => x.kind === r.kind && [0, 1].some((g) => !(x === r && g === e) && !(x === o && g === f) && dist(endAt(x, g), P) <= tol))) return false;
    const out = (x, g) => norm(sub(x.verts[g === 1 ? x.verts.length - 2 : 1], endAt(x, g)));
    return R.some((h) => h !== r && h !== o && h.kind === r.kind && h.legs.some((l, i) => {
      const sp = dot(sub(P, l.a), l.d), sq = dot(sub(Q, l.a), l.d);
      if (sp <= 1 || sp >= l.L - 1 || Math.abs(sp - sq) > DOUBLE_TOL) return false;
      if (!touches(h, i, P, add(l.a, mul(l.d, sp)), tol) || !touches(h, i, Q, add(l.a, mul(l.d, sq)), tol)) return false;
      const side = (v) => norm(sub(v, mul(l.d, dot(v, l.d))));
      return dot(side(out(r, e)), side(out(o, f))) < -0.5;
    }));
  };
  for (const r of R) for (const e of [0, 1]) {
    const P = endAt(r, e), key = r.guid + ':' + e;
    if (used.has(key)) continue;
    if (r.ends?.[e]) continue;   // FX.813: an end fixed to a port belongs to that port: never joined to another run's end or stood on a run's line (it was, when the two lay within a duct's width, and which run led then depended on the GUIDs)
    let done = false;
    for (const o of R) {
      if (o === r || o.kind !== r.kind) continue;
      for (const f of [0, 1]) {
        if (used.has(o.guid + ':' + f) || o.ends?.[f]) continue;
        if (dist(P, endAt(o, f)) <= Math.max(tolOf(r), tolOf(o)) && !backToBack(r, e, o, f)) { joins.push({ a: { r, e }, b: { r: o, e: f } }); used.add(key); used.add(o.guid + ':' + f); done = true; break; }
      }
      if (done) break;
    }
    if (done) continue;
    for (const o of R) {
      if (o === r || o.kind !== r.kind) continue;
      for (let i = 0; i < o.legs.length; i++) {
        const l = o.legs[i], s = dot(sub(P, l.a), l.d);
        if (s <= 1 || s >= l.L - 1) continue;
        const foot = add(l.a, mul(l.d, s));
        if (touches(o, i, P, foot, Math.max(tolOf(r), tolOf(o)))) { tees.push({ host: o, leg: i, s, at: foot, branch: r, e }); used.add(key); done = true; break; }
      }
      if (done) break;
    }
  }
  // ---- trims: how much each leg loses at its start and end, and where it is split ----
  // r.by[leg][0 | 1]: what takes the trim at each end of a leg (#1989: the "too short" refusal names them)
  for (const r of R) { r.trim = r.legs.map(() => [0, 0]); r.by = r.legs.map(() => [[], []]); r.cuts = r.legs.map(() => []); r.bends = []; r.endFit = [null, null]; }
  const trimBy = (r, i, k, Lt, what) => { r.trim[i][k] += Lt; r.by[i][k].push({ ...what, len: Lt }); };
  const fail = (k) => ({ runs: out, error: k });
  // elbows at a run's own corners
  for (const r of R) {
    for (let i = 1; i < r.verts.length - 1; i++) {
      const d1 = r.legs[i - 1].d, d2 = r.legs[i].d, c = dot(d1, d2);
      if (c > Math.cos(0.5 * Math.PI / 180)) continue;   // straight on: no fitting
      if (c < Math.cos(179 * Math.PI / 180)) return fail('mep.err.back');
      const b = bendAt(r.verts[i], d1, d2, bendR(r.sec, d1, d2, r.wds[i - 1]));
      trimBy(r, i - 1, 1, b.T, { kind: 'bend', at: r.verts[i] }); trimBy(r, i, 0, b.T, { kind: 'bend', at: r.verts[i] });
      r.bends.push({ i, b });
    }
  }
  // end to end: an elbow (one size, turning), a reducer (two sizes) or nothing (one size, straight on)
  const sameSize = (a, b) => a.shape === b.shape && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5;
  for (const j of joins) {
    // the fitting belongs to the run that ENDS at the joint and flows into the other one; else the first by GlobalId
    let A = j.a, B = j.b;
    if (!(A.e === 1 && B.e === 0) && ((B.e === 1 && A.e === 0) || B.r.guid < A.r.guid)) [A, B] = [B, A];
    const legA = A.e === 1 ? A.r.legs.length - 1 : 0, legB = B.e === 1 ? B.r.legs.length - 1 : 0;
    const dA = A.e === 1 ? A.r.legs[legA].d : mul(A.r.legs[legA].d, -1);   // into the joint
    const dB = B.e === 0 ? B.r.legs[legB].d : mul(B.r.legs[legB].d, -1);   // out of the joint
    const P = endAt(A.r, A.e);
    const kA = A.e === 1 ? 1 : 0, kB = B.e === 0 ? 0 : 1;
    const turns = dot(dA, dB) <= Math.cos(0.5 * Math.PI / 180);
    if (turns && dot(dA, dB) < Math.cos(179 * Math.PI / 180)) return fail('mep.err.back');
    if (!sameSize(A.r.sec, B.r.sec)) {
      const big = Math.max(A.r.sec.w, A.r.sec.h, B.r.sec.w, B.r.sec.h);
      const rf = reducerFit(A.r, B.r);
      const Lr = rf?.length || (A.r.kind === 'pipe' ? Math.max(38, big) : Math.max(150, Math.max(Math.abs(A.r.sec.w - B.r.sec.w), Math.abs(A.r.sec.h - B.r.sec.h)) / 2 / Math.tan(15 * Math.PI / 180)));
      if (!turns) {
        trimBy(A.r, legA, kA, Lr, { kind: 'reducer', at: P, other: B.r.guid });
        A.r.endFit[A.e] = { kind: 'reducer', a: sub(P, mul(dA, Lr)), b: P, d: dA, from: A.r.sec, to: B.r.sec, fit: rf };
        continue;
      }
      // #1988: sizes change AT a corner: an elbow of A's size, then the reducer on B's line, B's pipe trimmed to its small end (the
      // reducer used to point on along A while B started at the corner, so B's first piece ran its own radius into it: 7/16" for 3/4")
      const b = bendAt(P, dA, dB, bendR(A.r.sec, dA, dB, A.r.wds[legA]));
      trimBy(A.r, legA, kA, b.T, { kind: 'bend', at: P, other: B.r.guid });
      trimBy(B.r, legB, kB, b.T + Lr, { kind: 'reducer', at: P, other: A.r.guid });
      A.r.endFit[A.e] = { kind: 'bend', b };
      // B's end fitting as endPart reads it: a = inside B (B's size), b = the elbow's end (A's size), d from a to b
      B.r.endFit[B.e] = { kind: 'reducer', a: add(b.p1, mul(dB, Lr)), b: b.p1, d: mul(dB, -1), from: B.r.sec, to: A.r.sec, fit: rf };
      continue;
    }
    if (!turns) continue;
    const b = bendAt(P, dA, dB, bendR(A.r.sec, dA, dB, A.r.wds[legA]));
    trimBy(A.r, legA, kA, b.T, { kind: 'bend', at: P, other: B.r.guid }); trimBy(B.r, legB, kB, b.T, { kind: 'bend', at: P, other: A.r.guid });
    A.r.endFit[A.e] = { kind: 'bend', b };
  }
  // tees: the host is split round the joint, the branch stops short of it
  const dims = (t, wye) => {
    const h = t.host.sec, b = t.branch.sec, sn = wye ? Math.sin(t.th) : 1;
    let m = Math.max(25, 0.5 * Math.max(b.w, b.h) / sn + 0.25 * Math.max(h.w, h.h)), mb = Math.max(25, 0.5 * Math.max(h.w, h.h) / sn + 0.25 * Math.max(b.w, b.h));
    const fit = teeFit(t.host, t.branch, wye);
    // MW.1052: a tap on the top or bottom face: the arm is sized from the host's height, the run part from the branch's size across the run
    if (t.face) {
      const hd = t.host.legs[t.leg].d, bwd = t.branch.wds[t.legB], bup = cross(t.bd, bwd);
      const ext = b.round ? b.w : Math.abs(dot(hd, bwd)) * b.w + Math.abs(dot(hd, bup)) * b.h;
      m = Math.max(25, 0.5 * ext + 0.25 * Math.max(h.w, h.h));
      mb = Math.max(25, 0.5 * h.h + 0.25 * Math.max(b.w, b.h));
    }
    if (fit?.by === 'spec' || fit?.by === 'catalogue') { m = fit.run; mb = fit.branch; }
    return { m, mb, fit };
  };
  for (const t of tees) {
    const legB = t.e === 1 ? t.branch.legs.length - 1 : 0;
    t.legB = legB;
    t.bd = norm(sub(t.e === 1 ? t.branch.verts[t.branch.verts.length - 2] : t.branch.verts[1], t.at));   // from the joint out along the branch
    // 0.13 MEP.2: a branch marked as a wye that comes in leaning with the flow (at most 60 degrees from the drain's direction) is a WYE: the branch arm leans
    // downstream, so the body is longer along the drain and along the arm than a square tee's. A square or backward branch stays a tee.
    const hd = t.host.legs[t.leg].d, lean = dot(hd, mul(t.bd, -1));
    if (t.branch.junction === 'wye' && lean >= 0.5 && lean < 0.9998) { t.th = Math.acos(Math.min(1, lean)); t.wye = { angle: t.th }; }
    // MW.1052: a branch of a duct that meets a rectangular or oval duct from above or below (host leg not vertical) is a tap on that face
    else if (t.host.kind === 'duct' && !t.host.sec.round && Math.abs(hd[2]) < 0.9) {
      const hwd = t.host.wds[t.leg], up = cross(hd, hwd), u = dot(t.bd, up);
      if (Math.abs(u) > Math.abs(dot(t.bd, hwd))) t.face = u > 0 ? 'top' : 'bottom';
    }
  }
  // MW.1002: two branches of PIPE meeting one leg at one point (5 mm) from opposite sides are ONE double fitting. Three or more there, or two on
  // the same side, stay separate tees (and are refused for want of room, as before).
  const across2 = (t) => { const hd = t.host.legs[t.leg].d; return norm(sub(t.bd, mul(hd, dot(t.bd, hd)))); };
  const near = (t) => tees.filter((u) => u !== t && u.host === t.host && u.leg === t.leg && Math.abs(u.s - t.s) <= DOUBLE_TOL);
  const merged = new Set();
  for (const t of tees) {
    if (merged.has(t) || t.host.kind !== 'pipe') continue;
    const n = near(t);
    if (n.length !== 1 || near(n[0]).length !== 1 || dot(across2(t), across2(n[0])) >= -0.5) continue;
    // the first arm is the larger branch (then the first by GlobalId): "host × branch × branch" reads large to small
    const size = (x) => Math.max(x.branch.sec.w, x.branch.sec.h);
    const [a, b] = size(t) > size(n[0]) + 0.5 || (Math.abs(size(t) - size(n[0])) <= 0.5 && t.branch.guid <= n[0].branch.guid) ? [t, n[0]] : [n[0], t];
    merged.add(a); merged.add(b); a.other = b; b.skip = true;
  }
  for (const t of tees) {
    if (t.skip) continue;
    const u = t.other, wye = u ? !!(t.wye && u.wye) : !!t.wye;
    if (!wye) delete t.wye;
    const one = dims(t, wye);
    let { m, mb, fit } = one, mb2;
    if (u) {
      if (!wye) delete u.wye;
      const two = dims(u, wye);
      m = Math.max(m, two.m); mb2 = two.mb;
      if (fit && fit.by !== two.fit?.by) fit = { by: 'run' };   // the table has only one of the two: said as sized from the run
    }
    // MW.1162: the double fixture fitting, when both branches ask for it, on a drain, waste or vent stack
    let fix = null, fixWhy = null;
    const asks = [t, u].filter((x) => x && x.branch.junction === 'fixture');
    if (asks.length) {
      const hd = t.host.legs[t.leg].d;
      fixWhy = !u || asks.length < 2 ? 'mep.join.why.one' : !(PIPE_SYSTEMS[t.host.system]?.drain || t.host.system === 'vent') ? 'mep.join.why.system' : Math.abs(hd[2]) < STEEP ? 'mep.join.why.flat' : null;
      if (!fixWhy) fix = { ext: Math.max(fixtureSweep(t.branch.sec.w, mb), fixtureSweep(u.branch.sec.w, mb2)), down: hd[2] < 0 ? 1 : -1 };
      for (const x of asks) out.get(x.branch.guid).fixWhy = fixWhy;
    }
    t.host.cuts[t.leg].push({ s: t.s, half: m, ...(fix ? { [fix.down > 0 ? 'halfB' : 'halfA']: m + fix.ext } : {}), fix, fixWhy, kind: 'tee', tee: t, m, mb, mb2, fit });
    // a tap: the branch may end anywhere from the center line to the face; it is cut where the arm ends (center line + mb)
    const tb = t.face ? Math.max(0, mb - dot(sub(endAt(t.branch, t.e), t.at), t.bd)) : mb;
    trimBy(t.branch, t.legB, t.e === 1 ? 1 : 0, tb, { kind: 'tee', at: t.at, other: t.host.guid });
    if (u) trimBy(u.branch, u.legB, u.e === 1 ? 1 : 0, mb2, { kind: 'tee', at: u.at, other: t.host.guid });
  }
  // 0.7: welds that cut straight pipe (spools), by distance along the run
  for (const r of R) for (const s of r.weldCuts || []) {
    let x = s, i = 0;
    while (i < r.legs.length && x > r.legs[i].L) { x -= r.legs[i].L; i++; }
    if (i < r.legs.length) r.cuts[i].push({ s: x, half: 0, kind: 'weld' });
  }
  // valves on pipes, by distance along the run
  for (const r of R) for (const v of r.valves || []) {
    let Lv;
    if (v.kind === OEM_KIND) { const f = inlineFrame(familyById(v.fam)); if (!f.ok || f.kind !== r.kind) continue; Lv = f.L; }   // a family that is gone cuts nothing
    else { if (INLINE[v.kind]?.on !== r.kind) return fail('mep.err.valve'); Lv = inlineLength(v.kind, r.sec); }   // schematic (mep/inline.js)
    let s = v.s, i = 0;
    while (i < r.legs.length && s > r.legs[i].L) { s -= r.legs[i].L; i++; }
    if (i >= r.legs.length) return fail('mep.err.valve');
    r.cuts[i].push({ s, half: Lv / 2, kind: 'valve', valve: v });
  }
  // ---- the parts, in order along each run ----
  for (const r of R) {
    const parts = out.get(r.guid).parts;
    const push = (p) => parts.push(p);
    if (r.endFit[0]) push(endPart(r.endFit[0], r.wds[0], 0));
    for (let i = 0; i < r.legs.length; i++) {
      const l = r.legs[i], wd = r.wds[i];
      const bend = r.bends.find((x) => x.i === i);
      if (bend) push({ kind: 'bend', ...bend.b, wd: r.wds[i - 1] });
      // pieces between the trims and the cuts
      const cuts = r.cuts[i].slice().sort((a, b) => a.s - b.s);
      let s0 = r.trim[i][0];
      // #1989: which fittings leave no room, for the refusal: the run, the leg, the piece left, what they need and where they are
      const cutWhat = (c) => (c.kind === 'tee' ? { kind: 'tee', at: c.tee.at, other: c.tee.branch.guid, ...(c.tee.other ? { other2: c.tee.other.branch.guid } : {}), len: c.halfA ?? c.half } : { kind: c.kind, at: add(l.a, mul(l.d, c.s)), len: c.half, valve: c.valve?.kind });
      const short = (left, right, have) => ({ runs: out, error: 'mep.err.short', detail: { run: r.guid, kind: r.kind, leg: i, a: l.a, b: l.b, length: l.L, have, need: [...left, ...right].reduce((n, f) => n + f.len, 0), fits: [...left, ...right].map((f) => ({ kind: f.kind, at: f.at, other: f.other || null, ...(f.other2 ? { other2: f.other2 } : {}), valve: f.valve || null })) } });
      let before = r.by[i][0];
      for (const c of cuts) {
        const hA = c.halfA ?? c.half, hB = c.halfB ?? c.half;
        const s1 = c.s - hA;
        if (s1 - s0 < 1) return short(before, [cutWhat(c)], s1 - s0 + before.reduce((n, f) => n + f.len, 0) + hA);
        before = [{ ...cutWhat(c), len: hB }];
        push({ kind: 'segment', a: add(l.a, mul(l.d, s0)), b: add(l.a, mul(l.d, s1)), d: l.d, wd });
        if (c.kind === 'weld') { s0 = c.s; continue; }
        const a = add(l.a, mul(l.d, c.s - hA)), b = add(l.a, mul(l.d, c.s + hB));
        if (c.kind === 'tee') push({ kind: 'tee', ...(c.tee.wye ? { form: 'wye', angle: c.tee.wye.angle } : {}), ...(c.fix ? { form: 'fixture', ext: c.fix.ext, down: c.fix.down } : {}), ...(c.fixWhy ? { fixWhy: c.fixWhy } : {}), at: c.tee.at, d: l.d, bd: c.tee.bd, m: c.m, mb: c.mb, wd, branchGuid: c.tee.branch.guid, branchSec: c.tee.branch.sec, a, b, ...(c.tee.face ? { face: c.tee.face } : {}), ...(c.tee.other ? { double: true, bd2: c.tee.other.bd, at2: c.tee.other.at, mb2: c.mb2, run2: c.tee.other.branch.guid, branchSec2: c.tee.other.branch.sec, ...(c.tee.wye ? { angle2: c.tee.other.wye.angle } : {}) } : {}), ...(c.fit ? { fit: c.fit } : {}) });
        else push({ kind: 'valve', a, b, d: l.d, wd, valve: c.valve });
        s0 = c.s + (c.halfB ?? c.half);
      }
      const s1 = l.L - r.trim[i][1];
      if (s1 - s0 < 1) return short(before, r.by[i][1], s1 - s0 + [...before, ...r.by[i][1]].reduce((n, f) => n + f.len, 0));
      push({ kind: 'segment', a: add(l.a, mul(l.d, s0)), b: add(l.a, mul(l.d, s1)), d: l.d, wd });
    }
    if (r.endFit[1]) push(endPart(r.endFit[1], r.wds[r.wds.length - 1], 1));
    const spec = tableOf(r);
    for (const p of parts) {
      p.ports = portsOf(p);
      if (p.kind === 'bend' && spec) p.fit = !r.noFit && specElbow(spec, r.sec.p.size) ? { by: 'spec', run: p.T } : { by: 'run', run: p.T };
      else if (p.kind === 'bend' && r.catalogue && !r.noFit && catalogSize(r)) p.fit = { by: 'catalogue', run: p.T };   // drawn at 1.5 NPS, the B16.9 long radius
    }
  }
  return { runs: out };
}
function endPart(f, wd, e) {
  if (f.kind === 'bend') return { kind: 'bend', ...f.b, wd };
  // a reducer at the run's start points into the run: turn it round so it runs from the other run to this one
  const fit = f.fit ? { fit: f.fit } : {};
  return e === 1 ? { kind: 'reducer', a: f.a, b: f.b, d: f.d, wd, from: f.from, to: f.to, ...fit } : { kind: 'reducer', a: f.b, b: f.a, d: mul(f.d, -1), wd, from: f.to, to: f.from, ...fit };
}
function portsOf(p) {
  if (p.kind === 'segment' || p.kind === 'reducer' || p.kind === 'valve') return [{ p: p.a, out: mul(p.d, -1), flow: 'SINK' }, { p: p.b, out: p.d, flow: 'SOURCE' }];
  if (p.kind === 'bend') return [{ p: p.p0, out: mul(p.d1, -1), flow: 'SINK' }, { p: p.p1, out: p.d2, flow: 'SOURCE' }];
  const [e0, e1] = runEnds(p);
  return [{ p: e0, out: mul(p.d, -1), flow: 'SINK' }, { p: e1, out: p.d, flow: 'SOURCE' }, { p: add(p.at, mul(p.bd, p.mb)), out: p.bd, flow: 'SOURCE' }, ...(p.double ? [{ p: add(p.at2, mul(p.bd2, p.mb2)), out: p.bd2, flow: 'SOURCE' }] : [])];
}

// ---- reading ----
const mmOf = (w, v) => (Number(v) || 0) * w.unitMm;
function aggKids(w, id) {
  for (const rid of ids(w.api, w.mid, 'IFCRELAGGREGATES')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingObject?.value === id) return (r.RelatedObjects || []).map((h) => h.value); }
  return [];
}
/** Points (and valves) from the file: untrusted JSON, checked. */
function readJson(s, fallback) { try { const v = JSON.parse(String(s || '')); return v ?? fallback; } catch (e) { return fallback; } }
/** [start, end] fixings: { eq, port } (short text) or null each. */
const okEnds = (e) => (Array.isArray(e) && e.length === 2 ? e.map((x) => (x && typeof x.eq === 'string' && typeof x.port === 'string' && x.eq.length <= 64 && x.port.length <= 60 ? { eq: x.eq, port: x.port } : null)) : [null, null]);
/** 0.11 SU.1561: the instruments a pipe run carries (the P&ID's balloons, stored in the model): [{ s (mm along the run), tag, kind (ISA letters), loc field|panel|aux }]; untrusted JSON, checked. */
const INST_LOCS = ['field', 'panel', 'aux'];
export function okInstruments(list) {
  if (!Array.isArray(list)) return [];
  const out = [], seen = new Set();
  for (const x of list.slice(0, 200)) {
    if (!x || typeof x !== 'object') continue;
    const tag = String(x.tag ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 24), kind = String(x.kind ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8);
    const s = Number(x.s);
    if (!tag || !kind || seen.has(tag) || !Number.isFinite(s) || s < 0 || s > 1e8) continue;
    seen.add(tag); out.push({ s: Math.round(s * 1000) / 1000, tag, kind, loc: INST_LOCS.includes(x.loc) ? x.loc : 'field' });
  }
  return out.sort((a, b) => a.s - b.s);
}
const okPoints = (p) => Array.isArray(p) && p.length >= 2 && p.length <= 500 && p.every((q) => Array.isArray(q) && q.length >= 2 && q.slice(0, 3).every((x) => Number.isFinite(x) && Math.abs(x) < 1e8));
/** MW.1240: the end(s) of a run where a change of material is declared ('' = none), and the coupling note. */
export const okMatChange = (v) => (['first', 'second', 'both'].includes(v) ? v : '');
/** MW.1239: the end(s) of a drain run meant to stay open, draining through an air gap (an indirect discharge); '' = none. */
export const okIndirect = (v) => (['first', 'second', 'both'].includes(v) ? v : '');
export const okCoupling = (v) => [...String(v ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim()].slice(0, 80).join('').trim();

export const okLeg = (v) => (v === 'flow' || v === 'return' ? v : '');
export function readRuns(w) {
  const out = [];
  let list = [];
  syncMepData(w);   // 0.9.1 #1499: the model's pipe specs and families are the ones in force before any size is asked for
  try { list = ids(w.api, w.mid, 'IFCELEMENTASSEMBLY'); } catch (e) { return out; }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = w.readPset(id, RUN_PSET);
    if (!ps) continue;
    const points = readJson(ps.PointsMm, null);
    if (!okPoints(points)) continue;
    const valves = readJson(ps.Valves, []);
    const kind = ps.Kind === 'duct' ? 'duct' : 'pipe';
    out.push({
      id, guid: val(w.api.GetLine(w.mid, id, false).GlobalId), storey: so.get(id), kind, system: String(ps.System || (kind === 'pipe' ? 'cw' : 'supply')),
      points: points.map((q) => [q[0], q[1], q[2] || 0]), mat: String(ps.Material || ''), cls: String(ps.Class || ''), size: String(ps.Size || ''),
      shape: DUCT_SHAPES.includes(ps.Shape) ? ps.Shape : 'rect', flex: ps.Flex === '1' && ps.Shape === 'round', flexSet: ps.Flex !== undefined, w: mmOf(w, ps.Width), h: mmOf(w, ps.Height), slope: Number(ps.Slope) || 0, flow: Number(ps.Flow) || 0,
      role: ps.DrainRole === 'main' ? 'main' : 'branch', ...(ps.Catalogue !== undefined ? { catalogue: ps.Catalogue === '1', catalogueSet: true } : {}), junction: ps.Junction === 'wye' || ps.Junction === 'fixture' ? ps.Junction : null, junctionSet: ps.Junction !== undefined,   // 0.13 MEP.2: a branch that joins a drain with a wye
      valves: Array.isArray(valves) ? valves.filter((v) => v && Number.isFinite(v.s) && (VALVE_KINDS[v.kind] || (v.kind === OEM_KIND && typeof v.fam === 'string'))).map((v) => (v.kind === OEM_KIND ? { s: v.s, kind: v.kind, fam: v.fam.slice(0, 40), ...inlineLossOf(v) } : v.kind === 'regulator' && Number(v.kpa) > 0 ? { s: v.s, kind: v.kind, kpa: Number(v.kpa) } : { s: v.s, kind: v.kind, ...inlineLossOf(v) })) : [],
      ends: okEnds(readJson(ps.Ends, null)),
      instruments: kind === 'pipe' ? okInstruments(readJson(ps.Instruments, [])) : [], instrumentsSet: ps.Instruments !== undefined,   // 0.11 SU.1561
      insulation: Math.max(0, mmOf(w, ps.Insulation)),   // 0.7 LC.9: insulation thickness (mm), for the soft clearance and openings
      spoolMax: Math.max(0, Number(ps.SpoolMaxMm) || 0), line: String(ps.Line || ''),
      matChange: okMatChange(ps.MaterialChange), coupling: okCoupling(ps.Coupling), matChangeSet: ps.MaterialChange !== undefined || ps.Coupling !== undefined,   // MW.1240: a declared change of material
      indirect: okIndirect(ps.IndirectEnd), indirectSet: ps.IndirectEnd !== undefined,   // MW.1239
      leg: okLeg(ps.Leg), legSet: ps.Leg !== undefined, designLps: Math.max(0, Number(ps.DesignFlowLps) || 0), designSet: ps.DesignFlowLps !== undefined,   // MW.1587: the flow or return pipe of a heating / chilled water system
      openWhy: String(ps.OpenWhy || ''), openWhySet: ps.OpenWhy !== undefined,   // FX.813: why an end was left open by a move
      fieldWelds: (() => { const f = readJson(ps.FieldWelds, []); return Array.isArray(f) ? f.filter((s) => Number.isFinite(s) && s >= 0 && s < 1e8).slice(0, 500) : []; })(),
      parts: aggKids(w, id),
    });
  }
  return out;
}

// ---- writing ----
/** The run's definition into its CadCraft_MepRun (mm in the points; lengths in file units). A property left out here keeps the value it has in the file,
 *  so a duct that was flexible (`flexSet`) is told that it no longer is, and a pipe that had a design flow (`designSet`) that it has none. */
function writeDef(w, id, r) {
  if (!okPoints(r.points)) refuse('mep.err.points');
  if (!sectionOf(r)) refuse('mep.err.size');
  const Lm = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v || 0))];
  w.upsertPset(id, RUN_PSET, [['Kind', 'IFCLABEL', r.kind], ['System', 'IFCLABEL', r.system], ['PointsMm', 'IFCTEXT', JSON.stringify(r.points.map((q) => q.map((x) => round(x, 3))))],
    ['Material', 'IFCLABEL', r.mat || ''], ['Class', 'IFCLABEL', r.cls || ''], ['Size', 'IFCLABEL', r.size || ''], ['Shape', 'IFCLABEL', r.kind === 'duct' ? r.shape : ''],
    Lm('Width', r.kind === 'duct' ? r.w : 0), Lm('Height', r.kind === 'duct' ? r.h : 0), ['Slope', 'IFCREAL', round(r.slope || 0, 9)], ['Flow', 'IFCREAL', round(r.flow || 0, 6)],
    ['Valves', 'IFCTEXT', JSON.stringify((r.valves || []).map((v) => (v.fam ? { s: round(v.s, 3), kind: v.kind, fam: v.fam, ...inlineLossOf(v) } : v.kind === 'regulator' && Number(v.kpa) > 0 ? { s: round(v.s, 3), kind: v.kind, kpa: round(Number(v.kpa), 6) } : { s: round(v.s, 3), kind: v.kind, ...inlineLossOf(v) })))],
    ['Ends', 'IFCTEXT', JSON.stringify(okEnds(r.ends || [null, null]))], Lm('Insulation', Math.max(0, Number(r.insulation) || 0)),
    ['SpoolMaxMm', 'IFCREAL', round(Math.max(0, Number(r.spoolMax) || 0), 3)], ['FieldWelds', 'IFCTEXT', JSON.stringify((r.fieldWelds || []).map((s) => round(s, 3)))], ['Line', 'IFCLABEL', String(r.line || '').slice(0, 20)],
    ['DrainRole', 'IFCLABEL', r.role === 'main' ? 'main' : 'branch'], ...(r.openWhy || r.openWhySet ? [['OpenWhy', 'IFCLABEL', String(r.openWhy || '')]] : []), ['Instruments', 'IFCTEXT', instText(r)], ...(r.junction === 'wye' || r.junction === 'fixture' || r.junctionSet ? [['Junction', 'IFCLABEL', r.junction === 'wye' || r.junction === 'fixture' ? r.junction : '']] : []), ...(okMatChange(r.matChange) || okCoupling(r.coupling) || r.matChangeSet ? [['MaterialChange', 'IFCLABEL', okMatChange(r.matChange)], ['Coupling', 'IFCLABEL', okCoupling(r.coupling)]] : []), ...(r.kind === 'duct' && ((r.flex && r.shape === 'round') || r.flexSet) ? [['Flex', 'IFCLABEL', r.flex && r.shape === 'round' ? '1' : '0']] : []), ...(r.catalogue || r.catalogueSet ? [['Catalogue', 'IFCLABEL', r.catalogue ? '1' : '0']] : []), ...(okIndirect(r.indirect) || r.indirectSet ? [['IndirectEnd', 'IFCLABEL', okIndirect(r.indirect)]] : []), ...(okLeg(r.leg) || r.legSet ? [['Leg', 'IFCLABEL', okLeg(r.leg)]] : []), ...(r.designLps > 0 || r.designSet ? [['DesignFlowLps', 'IFCREAL', round(r.designLps || 0, 6)]] : [])]);
}
/** A run that never had instruments gets no Instruments property (files stay as they were); one that had them keeps '[]' when they are all gone. */
function instText(r) {
  const list = r.kind === 'pipe' ? okInstruments(r.instruments || []) : [];
  return list.length ? JSON.stringify(list) : r.instrumentsSet ? '[]' : null;
}
/** Plane angles in the file's own unit (radians unless the project says degrees). */
function angleUnit(w) {
  if (w._angleK !== undefined) return w._angleK;
  let k = 1;
  try { for (const id of ids(w.api, w.mid, 'IFCCONVERSIONBASEDUNIT')) { const u = w.api.GetLine(w.mid, id, false); if (String(val(u.UnitType)) === 'PLANEANGLEUNIT' && /deg/i.test(String(val(u.Name)))) k = 180 / Math.PI; } } catch (e) { /* radians */ }
  return (w._angleK = k);
}
const perp = (d) => (Math.abs(d[2]) < 0.9 ? norm(cross([0, 0, 1], d)) : [1, 0, 0]);

/** Profiles (mm) for a section, in a frame whose X is the width side. */
function profileFor(w, sec) {
  const ctr = () => w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2(0, 0)), null);
  if (sec.kind === 'pipe') return w.make('IFCCIRCLEHOLLOWPROFILEDEF', 'AREA', w.L(sec.label), w.H(ctr()), round(w.u(sec.od / 2)), round(w.u(sec.wall)));
  if (sec.shape === 'round') return w.make('IFCCIRCLEPROFILEDEF', 'AREA', w.L(sec.label), w.H(ctr()), round(w.u(sec.w / 2)));
  if (sec.shape === 'rect') return w.make('IFCRECTANGLEPROFILEDEF', 'AREA', w.L(sec.label), w.H(ctr()), round(w.u(sec.w)), round(w.u(sec.h)));
  return w.profile(ovalOutline(sec.w, sec.h, 12), sec.label);
}
/** A flat oval's outline (w across, h high), semicircle ends of n pieces. */
function ovalOutline(W, H, n) {
  const r = H / 2, c = W / 2 - r, pts = [];
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n; pts.push([c + r * Math.cos(a), r * Math.sin(a)]); }
  for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + Math.PI * i / n; pts.push([-c + r * Math.cos(a), r * Math.sin(a)]); }
  return pts;
}
/** A section's outline as N points (mm, in the across / up plane), for lofting transitions. */
function outlinePts(sec, N = 24) {
  if (sec.round) { const r = sec.w / 2; return Array.from({ length: N }, (_, i) => [r * Math.cos(2 * Math.PI * i / N), r * Math.sin(2 * Math.PI * i / N)]); }
  const ring = sec.shape === 'oval' ? ovalOutline(sec.w, sec.h, 12) : [[sec.w / 2, -sec.h / 2], [sec.w / 2, sec.h / 2], [-sec.w / 2, sec.h / 2], [-sec.w / 2, -sec.h / 2]];
  // even spacing round the outline, starting at the right-hand middle as the round one does
  const P = [...ring, ring[0]], segL = P.slice(1).map((q, i) => Math.hypot(q[0] - P[i][0], q[1] - P[i][1])), tot = segL.reduce((a, b) => a + b, 0);
  const start = sec.shape === 'oval' ? 0 : 0.5 * segL[0];
  const at = (s) => { s = ((s % tot) + tot) % tot; for (let i = 0; i < segL.length; i++) { if (s <= segL[i]) { const u = s / segL[i]; return [P[i][0] + (P[i + 1][0] - P[i][0]) * u, P[i][1] + (P[i + 1][1] - P[i][1]) * u]; } s -= segL[i]; } return P[0]; };
  return Array.from({ length: N }, (_, i) => at(start + tot * i / N));
}
/** A quarter bend or an elbow: the section revolved about an axis R off to the side; X of the profile = the width side. */
function sweptBend(w, sec, part) {
  const Y = cross(part.d1, part.wd), loc = [dot(part.n, part.wd) * part.R, dot(part.n, Y) * part.R, 0], a = cross(part.d1, part.n), ax = [dot(a, part.wd), dot(a, Y), 0];
  const axis = w.make('IFCAXIS1PLACEMENT', w.H(w.point3(round(w.u(loc[0])), round(w.u(loc[1])), 0)), w.H(w.dir(round(ax[0], 12), round(ax[1], 12), 0)));
  return w.make('IFCREVOLVEDAREASOLID', w.H(profileFor(w, sec)), w.H(w.axisFrame(part.p0, part.d1, part.wd)), w.H(axis), round(part.th * angleUnit(w), 9));
}
/** MW.1162: one inlet of a fixture fitting: a square stub in from the port, a quarter-turn sweep down into the barrel, and the sweep's
 *  outer wall flaring down onto the barrel's face (a faceted body), which is what shows the downturn. */
function fixtureArm(w, part, sec, bsec, bd, mb) {
  const R = fixtureSweep(bsec.w, mb), dn0 = mul(part.d, part.down), dn = norm(sub(dn0, mul(bd, dot(dn0, bd))));
  const p0 = add(part.at, mul(bd, R)), side = norm(cross(mul(bd, -1), dn)), items = [];
  if (mb - R > 0.5) items.push(w.extrudeAt(profileFor(w, bsec), w.axisFrame(p0, bd, across(bd, part.wd)), mb - R));
  items.push(sweptBend(w, bsec, { p0, d1: mul(bd, -1), n: dn, R, th: Math.PI / 2, wd: side }));
  const r = bsec.w / 2, rb = sec.w / 2, xIn = Math.sqrt(Math.max(0, rb * rb - r * r)), N = 16, K = 6;
  if (mb - rb < 0.5) return items;
  const ring = (x, drop) => Array.from({ length: N }, (_, i) => {
    const a = 2 * Math.PI * i / N, v = r * Math.sin(a);
    return add(add(add(part.at, mul(bd, x)), mul(side, r * Math.cos(a))), mul(dn, -v + (v < -1e-6 ? drop : 0)));
  });
  const rings = [];
  for (let k = 0; k <= K; k++) { const u = Math.sin((k / K) * Math.PI / 2); rings.push(ring(mb - u * (mb - rb), R * (1 - Math.sqrt(Math.max(0, 1 - u * u))))); }
  if (rb - xIn > 0.5) rings.push(ring(xIn, R));
  const P = (q) => w.H(w.point3(round(w.u(q[0])), round(w.u(q[1])), round(w.u(q[2]))));
  const face = (pts) => w.H(w.make('IFCFACE', [w.H(w.make('IFCFACEOUTERBOUND', w.H(w.make('IFCPOLYLOOP', pts.map(P))), w.T('IFCBOOLEAN', true)))]));
  const faces = [face(rings[0].slice().reverse()), face(rings[rings.length - 1])];
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, A = rings[k], B = rings[k + 1]; faces.push(face([A[i], A[j], B[j]]), face([A[i], B[j], B[i]])); }
  items.push(w.make('IFCFACETEDBREP', w.H(w.make('IFCCLOSEDSHELL', faces))));
  return items;
}
/** Body items of one part (mm, storey axes). */
function bodyOf(w, part, sec) {
  const frame = (o, d, wd) => w.axisFrame(o, d, wd);
  if (part.kind === 'segment') return { type: 'SweptSolid', items: [w.extrudeAt(profileFor(w, sec), frame(part.a, part.d, part.wd), dist(part.a, part.b))] };
  if (part.kind === 'bend') return { type: 'SweptSolid', items: [sweptBend(w, sec, part)] };
  if (part.kind === 'tee') {
    const bsec = part.branchSec;
    const run = w.extrudeAt(profileFor(w, sec), frame(runEnds(part)[0], part.d, part.wd), runLen(part));
    if (part.form === 'fixture') return { type: 'SolidModel', items: [run, ...fixtureArm(w, part, sec, bsec, part.bd, part.mb), ...fixtureArm(w, part, sec, part.branchSec2, part.bd2, part.mb2)] };
    const bwd = across(part.bd, part.wd);
    const br = w.extrudeAt(profileFor(w, bsec), frame(part.at, part.bd, bwd), part.mb);
    if (!part.double) return { type: 'SweptSolid', items: [run, br] };
    const br2 = w.extrudeAt(profileFor(w, part.branchSec2), frame(part.at2, part.bd2, across(part.bd2, part.wd)), part.mb2);
    return { type: 'SweptSolid', items: [run, br, br2] };
  }
  if (part.kind === 'reducer') {
    const L = dist(part.a, part.b);
    if (part.from.round && part.to.round) {
      // round: a ring (or disc) of the wall revolved about the centre line
      const r1 = part.from.w / 2, r2 = part.to.w / 2;
      const pts = sec.kind === 'pipe' ? [[0, r1 - part.from.wall], [0, r1], [L, r2], [L, r2 - part.to.wall]] : [[0, 0], [0, r1], [L, r2], [L, 0]];
      const pos = w.axisFrame(part.a, part.wd, part.d);   // profile X along the run, Z across: the axis is the profile's X
      const axis = w.make('IFCAXIS1PLACEMENT', w.H(w.point3(0, 0, 0)), w.H(w.dir(1, 0, 0)));
      return { type: 'SweptSolid', items: [w.make('IFCREVOLVEDAREASOLID', w.H(w.profile(pts)), w.H(pos), w.H(axis), round(2 * Math.PI * angleUnit(w), 9))] };
    }
    return { type: 'Brep', items: [loft(w, part, outlinePts(part.from), outlinePts(part.to))] };
  }
  return inlineBody(w, part, sec);
}
/**
 * An in-line component's body (0.9.1: more kinds, dampers, manufacturers' families). The built-in ones are SCHEMATIC shapes sized
 * from the run (mep/inline.js): gate / globe / balancing a bow tie with a stem and handwheel, ball and butterfly a lever, check
 * no stem, control an actuator box, a strainer a straight body with its screen leg at 45°, a damper a frame round the duct
 * with its operator on the side. A family is its own mesh, put on the run's line by its two ports and never stretched.
 */
function inlineBody(w, part, sec) {
  const L = dist(part.a, part.b), kind = part.valve.kind;
  const mid = add(part.a, mul(part.d, L / 2)), up = Math.abs(part.d[2]) < 0.9 ? [0, 0, 1] : part.wd;
  if (kind === OEM_KIND) {
    const fam = familyById(part.valve.fam), pl = fam && placeInline(fam, part.a, part.d, up);
    if (pl) {
      const P = fam.body.positions, out = new Array(P.length);
      for (let i = 0; i < P.length; i += 3) { const q = pl.map([P[i], P[i + 1], P[i + 2]]); out[i] = q[0]; out[i + 1] = q[1]; out[i + 2] = q[2]; }
      return w.bodyItems({ type: 'mesh', positions: out, indices: fam.body.indices });
    }
  }
  const disc = (rad) => w.make('IFCCIRCLEPROFILEDEF', 'AREA', null, w.H(w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2(0, 0)), null)), round(w.u(rad)));
  const rectP = (a, b) => w.make('IFCRECTANGLEPROFILEDEF', 'AREA', null, w.H(w.make('IFCAXIS2PLACEMENT2D', w.H(w.point2(0, 0)), null)), round(w.u(a)), round(w.u(b)));
  if (sec.kind === 'duct') {
    // a frame 25 mm proud of the duct all round, and the operator (a volume damper's quadrant, a fire damper's fusible-link box)
    const frameP = sec.round ? disc(sec.w / 2 + 25) : rectP(sec.w + 50, sec.h + 50);
    const items = [w.extrudeAt(frameP, w.axisFrame(part.a, part.d, part.wd), L)];
    const side = sec.w / 2 + 25, box = kind === 'damper-fire' ? [L * 0.6, 120, 80] : [L * 0.4, 80, 40];
    items.push(w.extrudeAt(rectP(box[0], box[1]), w.axisFrame(add(mid, mul(part.wd, side)), part.wd, part.d), box[2]));
    return { type: 'SweptSolid', items };
  }
  const r = sec.od / 2 * 1.25;
  const pos = w.axisFrame(part.a, part.wd, part.d);
  const axis = w.make('IFCAXIS1PLACEMENT', w.H(w.point3(0, 0, 0)), w.H(w.dir(1, 0, 0)));
  const prof = kind === 'ball' ? [[0, 0], [0, r * 0.8], [L * 0.2, r * 0.8], [L * 0.5, r * 1.15], [L * 0.8, r * 0.8], [L, r * 0.8], [L, 0]]
    : kind === 'butterfly' ? [[0, 0], [0, r * 1.3], [L, r * 1.3], [L, 0]]
      : kind === 'strainer' ? [[0, 0], [0, r], [L * 0.15, r], [L * 0.15, r * 0.85], [L * 0.85, r * 0.85], [L * 0.85, r], [L, r], [L, 0]]
        : [[0, 0], [0, r], [L / 2, r * 0.35], [L, r], [L, 0]];
  const items = [w.make('IFCREVOLVEDAREASOLID', w.H(w.profile(prof)), w.H(pos), w.H(axis), round(2 * Math.PI * angleUnit(w), 9))];
  if (kind === 'strainer') {
    // the screen leg: down and along the flow at 45° (up when the pipe is vertical: across it)
    const leg = norm(add(part.d, mul(up, -1)));
    items.push(w.extrudeAt(disc(r * 0.6), w.axisFrame(mid, leg, perp(leg)), r * 2.4));
    return { type: 'SweptSolid', items };
  }
  if (kind !== 'check') {
    items.push(w.extrudeAt(disc(r * 0.15), w.axisFrame(mid, up, perp(up)), r * 1.6));
    const top = add(mid, mul(up, r * 1.6));
    if (kind === 'ball' || kind === 'butterfly') items.push(w.extrudeAt(w.profile([[0, -r * 0.12], [Math.max(L, 2 * r) * 1.1, -r * 0.12], [Math.max(L, 2 * r) * 1.1, r * 0.12], [0, r * 0.12]]), w.axisFrame(top, up, part.d), r * 0.15));
    else if (kind === 'control') items.push(w.extrudeAt(rectP(r * 1.6, r * 1.6), w.axisFrame(top, up, part.d), r * 1.8));
    else if (kind === 'trv') items.push(w.extrudeAt(disc(r * 0.9), w.axisFrame(top, up, perp(up)), r * 2.6));   // the sensor head
    else if (kind === 'lockshield') items.push(w.extrudeAt(disc(r * 0.55), w.axisFrame(top, up, perp(up)), r * 0.9));   // the plain cap
    else items.push(w.extrudeAt(disc(r * (kind === 'balancing' ? 0.6 : 0.9)), w.axisFrame(top, up, perp(up)), Math.max(6, r * 0.15)));
  }
  return { type: 'SweptSolid', items };
}
/** A faceted body lofted between two outlines of N points each (a duct transition). */
function loft(w, part, A, B) {
  const Y = cross(part.d, part.wd), at = (o, q) => add(add(o, mul(part.wd, q[0])), mul(Y, q[1]));
  const pa = A.map((q) => at(part.a, q)), pb = B.map((q) => at(part.b, q)), N = pa.length;
  const P = (q) => w.H(w.point3(round(w.u(q[0])), round(w.u(q[1])), round(w.u(q[2]))));
  const face = (pts) => w.H(w.make('IFCFACE', [w.H(w.make('IFCFACEOUTERBOUND', w.H(w.make('IFCPOLYLOOP', pts.map(P))), w.T('IFCBOOLEAN', true)))]));
  const faces = [face(pa.slice().reverse()), face(pb)];
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; faces.push(face([pa[i], pa[j], pb[j], pb[i]])); }
  return w.make('IFCFACETEDBREP', w.H(w.make('IFCCLOSEDSHELL', faces)));
}

const MAT_NAMES = { steel: 'mep.mat.steel', copper: 'mep.mat.copper', pvc: 'mep.mat.pvc', pex: 'mep.mat.pex', 'pvc-sold': 'mep.mat.pvc-sold', 'pvc-esg': 'mep.mat.pvc-esg' };
const sysOf = (r) => (r.kind === 'pipe' ? PIPE_SYSTEMS[r.system] : DUCT_SYSTEMS[r.system]) || (r.kind === 'pipe' ? PIPE_SYSTEMS.cw : DUCT_SYSTEMS.supply);
/** MW.499: names and colours a system's record carries (set by systems-ui.js from the model: key "pipe:cw" → { name?, color? }). */
export const SYSTEM_LOOK = new Map();
export const systemColor = (kind, key) => SYSTEM_LOOK.get(kind + ':' + key)?.color || null;
const systemWords = (kind, key) => tr('mep.sys.' + (kind === 'pipe' ? (PIPE_SYSTEMS[key] ? key : 'cw') : (DUCT_SYSTEMS[key] ? key : 'supply')));
export const systemLabel = (kind, key) => SYSTEM_LOOK.get(kind + ':' + key)?.name || systemWords(kind, key);
function typeOf(w, cls, name, predefined) {
  w._mepTypes ??= new Map();
  const k = cls + '|' + name;
  let id = w._mepTypes.get(k);
  if (id && w.api.GetLine(w.mid, id, false)) return id;
  id = null;
  try { for (const x of ids(w.api, w.mid, cls)) if (val(w.api.GetLine(w.mid, x, false).Name) === name) { id = x; break; } } catch (e) { /* none yet */ }
  if (!id) id = w.make(cls, w.guid(), w.ownerHistory(), w.L(name), null, null, null, null, null, null, predefined);
  w._mepTypes.set(k, id);
  return id;
}
/** The system of a run's parts: found by its key, else made (serving the building). */
function systemFor(w, r) {
  const key = r.kind + ':' + r.system;
  w._mepSys ??= new Map();
  let id = w._mepSys.get(key);
  if (id && w.api.GetLine(w.mid, id, false)) return id;
  const cls = w.v4 ? 'IFCDISTRIBUTIONSYSTEM' : 'IFCSYSTEM';
  id = null;
  try { for (const x of ids(w.api, w.mid, cls)) if (w.readPset(x, SYS_PSET)?.Key === key) { id = x; break; } } catch (e) { /* none */ }
  if (!id) {
    const S = sysOf(r), name = w.L(systemLabel(r.kind, r.system));
    id = w.v4 ? w.make(cls, w.guid(), w.ownerHistory(), name, null, null, null, S.ifc) : w.make(cls, w.guid(), w.ownerHistory(), name, null, w.L(S.ifc));
    // a pipe system carries its routing choices (mep/bearings-model.js) in its own set too
    w.upsertPset(id, SYS_PSET, [['Key', 'IFCLABEL', key], ['Kind', 'IFCLABEL', r.kind], ['SystemType', 'IFCLABEL', S.ifc], ...(r.kind === 'pipe' ? systemRows(bearingsOf(w, r.system)) : [])]);
    const b = ids(w.api, w.mid, 'IFCBUILDING')[0];
    if (b) w.make('IFCRELSERVICESBUILDINGS', w.guid(), w.ownerHistory(), null, null, w.H(id), [w.H(b)]);
  }
  w._mepSys.set(key, id);
  return id;
}
/** The system a part or a piece of equipment of this kind (pipe | duct) and key joins. */
export const systemForKey = (w, kind, system) => systemFor(w, { kind, system });
/** Elements into a system (IFC4: an assignment of their own; IFC2X3: the system's one assignment, extended). */
export const assignToSystem = (w, sys, elements) => assign(w, sys, elements);
function assign(w, sys, parts) {
  if (!parts.length) return;
  // IFC4 lets a system have several assignments: each write gets its own (Live: no two people write one line); IFC2X3 one
  if (!w.v4) for (const rid of ids(w.api, w.mid, 'IFCRELASSIGNSTOGROUP')) {
    const r = w.api.GetLine(w.mid, rid, false);
    if (r.RelatingGroup?.value === sys) { const l = w.touch(rid); l.RelatedObjects = [...(l.RelatedObjects || []), ...parts.map((p) => w.H(p))]; w.write(l); return; }
  }
  w.make('IFCRELASSIGNSTOGROUP', w.guid(), w.ownerHistory(), null, null, parts.map((p) => w.H(p)), null, w.H(sys));
}
/** Our systems nothing is assigned to any more: dropped. */
function dropEmptySystems(w) {
  const cls = w.v4 ? 'IFCDISTRIBUTIONSYSTEM' : 'IFCSYSTEM';
  const held = new Set();
  for (const rid of ids(w.api, w.mid, 'IFCRELASSIGNSTOGROUP')) { const g = w.api.GetLine(w.mid, rid, false).RelatingGroup?.value; if (g) held.add(g); }
  const gone = [];
  try { for (const x of ids(w.api, w.mid, cls)) if (!held.has(x) && w.readPset(x, SYS_PSET)) gone.push(x); } catch (e) { /* none */ }
  if (gone.length) w.dropProduct(gone);
  w._mepSys = null;
}
/** The ports of these parts (nested, or IFC2X3's port-to-element relations). */
export function portsOfParts(w, parts) {
  const set = new Set(parts), out = [];
  for (const rid of ids(w.api, w.mid, 'IFCRELNESTS')) { const r = w.api.GetLine(w.mid, rid, false); if (set.has(r.RelatingObject?.value)) for (const h of r.RelatedObjects || []) out.push(h.value); }
  try { for (const rid of ids(w.api, w.mid, 'IFCRELCONNECTSPORTTOELEMENT')) { const r = w.api.GetLine(w.mid, rid, false); if (set.has(r.RelatedElement?.value)) out.push(r.RelatingPort.value); } } catch (e) { /* IFC4 files may have none */ }
  return out;
}

const PART_CLASS = {
  pipe: { segment: ['IFCPIPESEGMENT', 'RIGIDSEGMENT', 'IFCPIPESEGMENTTYPE'], bend: ['IFCPIPEFITTING', 'BEND', 'IFCPIPEFITTINGTYPE'], tee: ['IFCPIPEFITTING', 'JUNCTION', 'IFCPIPEFITTINGTYPE'], reducer: ['IFCPIPEFITTING', 'TRANSITION', 'IFCPIPEFITTINGTYPE'], valve: ['IFCVALVE', null, 'IFCVALVETYPE'] },
  duct: { segment: ['IFCDUCTSEGMENT', 'RIGIDSEGMENT', 'IFCDUCTSEGMENTTYPE'], bend: ['IFCDUCTFITTING', 'BEND', 'IFCDUCTFITTINGTYPE'], tee: ['IFCDUCTFITTING', 'JUNCTION', 'IFCDUCTFITTINGTYPE'], reducer: ['IFCDUCTFITTING', 'TRANSITION', 'IFCDUCTFITTINGTYPE'] },
};
const CARRIER_CLASS = (pre) => ({ segment: ['IFCCABLECARRIERSEGMENT', pre, 'IFCCABLECARRIERSEGMENTTYPE'], bend: ['IFCCABLECARRIERFITTING', 'BEND', 'IFCCABLECARRIERFITTINGTYPE'], tee: ['IFCCABLECARRIERFITTING', 'JUNCTION', 'IFCCABLECARRIERFITTINGTYPE'], reducer: ['IFCCABLECARRIERFITTING', 'TRANSITION', 'IFCCABLECARRIERFITTINGTYPE'] });
PART_CLASS.tray = CARRIER_CLASS('CABLETRAYSEGMENT');
PART_CLASS.conduit = CARRIER_CLASS('CONDUITSEGMENT');
const X3_CLASS = { segment: 'IFCFLOWSEGMENT', bend: 'IFCFLOWFITTING', tee: 'IFCFLOWFITTING', reducer: 'IFCFLOWFITTING', valve: 'IFCFLOWCONTROLLER' };
/** What an in-line component is written as: a built-in kind's row of mep/inline.js, or a family's (the kind it stands for). */
function inlineDef(v) {
  const fam = v.kind === OEM_KIND ? familyById(v.fam) : null;
  const d = INLINE[fam ? fam.base : v.kind] || INLINE.gate;
  return { ...d, fam };
}
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
/** A spec's pipe of one size as an IfcPipeSegmentType carrying the spec's dimensions (HasPropertySets): made once, brought up to date when the spec's numbers change. */
function specSegmentType(w, spec, sec, rows) {
  const name = spec.name + ' ' + sec.label, stamp = [sec.od, sec.wall, spec.standard, spec.material, spec.joint].join('|');
  w._mepSpecTypes ??= new Map();
  let id = w._mepSpecTypes.get(name);
  if (!id || !w.api.GetLine(w.mid, id, false)) {
    id = null;
    try { for (const x of ids(w.api, w.mid, 'IFCPIPESEGMENTTYPE')) if (val(w.api.GetLine(w.mid, x, false).Name) === name) { id = x; break; } } catch (e) { /* none yet */ }
  }
  const sets = () => [w.H(w.pset('Pset_PipeSegmentTypeCommon', rows.common)), w.H(w.pset('CadCraft_PipeSpec', rows.spec))];
  if (!id) id = w.make('IFCPIPESEGMENTTYPE', w.guid(), w.ownerHistory(), w.L(name), w.X(stamp), null, sets(), null, null, null, 'RIGIDSEGMENT');
  else if (val(w.api.GetLine(w.mid, id, false).Description) !== stamp) { const l = w.touch(id); l.Description = w.X(stamp); l.HasPropertySets = sets(); w.write(l); }
  w._mepSpecTypes.set(name, id);
  return id;
}

/** One part: the element, its shape, type, material, colour, sets and ports (returned for connecting). */
function writePart(w, r, sec, part, lp) {
  const inl = part.kind === 'valve' ? inlineDef(part.valve) : null;   // 0.9.1: valves, a strainer, dampers, families
  // sg-2460: a flexible duct is IfcDuctSegment FLEXIBLESEGMENT all the way, its curved pieces too (no rigid elbow, no fitting)
  const flexSeg = !!sec.flex && (part.kind === 'segment' || part.kind === 'bend'), pk = flexSeg ? 'segment' : part.kind;
  const [cls4, pre0, tcls] = inl ? [inl.cls, inl.pre, inl.tcls] : PART_CLASS[carrierOf(r) || r.kind][pk];
  const pre = flexSeg ? 'FLEXIBLESEGMENT' : pre0;
  const predefined = pre;
  const spec = r.kind === 'pipe' ? specOfMaterial(r.mat) : null;   // 0.9.1 #1499: a run drawn in a person's pipe spec
  const sysName = systemLabel(r.kind, r.system);
  const sizeText = part.double ? sec.label + ' × ' + part.branchSec.label + ' × ' + part.branchSec2.label : part.kind === 'tee' && !sameSec(sec, part.branchSec) ? sec.label + ' × ' + part.branchSec.label : part.kind === 'reducer' ? part.from.label + ' × ' + part.to.label : sec.label;
  const what = flexSeg ? tr('mep.part.flex') : part.kind === 'segment' ? tr(r.kind === 'pipe' ? 'mep.part.pipe' : carrierOf(r) ? 'mep.part.' + carrierOf(r) : 'mep.part.duct') : part.kind === 'valve' ? (inl.fam ? inl.fam.name : tr('mep.valve.' + part.valve.kind)) : tr('mep.fit.' + (part.double ? doubleKey(part.form, r.system) : (part.face ? 'tap.' + part.face : part.form === 'wye' ? 'wye' : part.kind) + (r.kind === 'duct' && part.kind === 'reducer' ? '.duct' : '')));
  const name = w.L(what + ' ' + sizeText + ' ' + sysName);
  const place = w.H(w.placeAt(lp, 0, 0, 0, 0));
  const objType = part.kind === 'valve' ? w.L(what) : null;
  const id = w.v4 ? w.make(cls4, w.guid(), w.ownerHistory(), name, null, objType, place, null, null, predefined) : w.make(inl ? inl.x3 : X3_CLASS[pk], w.guid(), w.ownerHistory(), name, null, objType || w.L(what), place, null, null);
  const body = bodyOf(w, part, sec);
  const reps = [w.rep('body', 'Body', body.type, body.items)];
  if (part.kind === 'segment') reps.push(w.rep('axis', 'Axis', 'Curve3D', [w.polyline3([part.a, part.b])]));
  w.setShape(id, reps);
  const S = sysOf(r), back = r.kind === 'pipe' && r.leg === 'return' && (r.system === 'hhw' || r.system === 'chw'), style = spec?.colour ? w.surfaceStyle('CadCraft MEP spec ' + spec.id, hexRgb(spec.colour)) : w.surfaceStyle('CadCraft MEP ' + r.kind + ' ' + r.system + (sec.flex ? ' flex' : '') + (back ? ' return' : ''), sec.flex ? S.rgb.map((c) => 0.45 + 0.4 * c) : back ? S.rgb.map((c) => 0.45 + 0.55 * c) : S.rgb); // i18n-ignore: surface style name written into the model file
  for (const it of body.items) w.styleItem(it, style);
  // type: segments by material and class (or duct shape), fittings and valves by kind
  const tname = flexSeg ? tr('mep.type.duct.flex') : part.kind === 'segment' ? (r.kind === 'pipe' ? tr('mep.type.pipe', { cls: tr('mep.cls.' + (MAT_NAMES[r.mat] ? r.mat : 'steel'), { c: r.cls }) }) : (carrierOf(r) ? tr('mep.part.' + carrierOf(r)) : tr('mep.type.duct.' + sec.shape))) : what;
  const run = w.guidOf(r.id), Lm = (k, v) => [k, 'IFCLENGTHMEASURE', round(w.u(v))];
  const Pm = (k, v) => [k, 'IFCPOSITIVELENGTHMEASURE', round(w.u(v))];
  const commonRows = () => [Pm('NominalDiameter', sec.nps * IN), Pm('InnerDiameter', sec.id), Pm('OuterDiameter', sec.od)];
  const specRows = () => [['Spec', 'IFCLABEL', spec.name], ['SpecId', 'IFCLABEL', spec.id], ['Standard', 'IFCTEXT', spec.standard], ['Material', 'IFCLABEL', spec.material], ['Joint', 'IFCLABEL', spec.joint], ['NominalSize', 'IFCLABEL', sec.label],
    Lm('OuterDiameter', sec.od), Lm('WallThickness', sec.wall), Lm('InnerDiameter', sec.id), ['PressureRating', 'IFCLABEL', sec.p.pn || ''], ['RoughnessMm', 'IFCREAL', spec.roughness], ['WeightKgPerMetre', 'IFCREAL', sec.p.weight],
    ['CheckAgainstProjectStandard', 'IFCBOOLEAN', !!spec.check], ['Source', 'IFCTEXT', spec.source.url]].filter((x) => x[2] !== null && x[2] !== undefined);
  w.relateType(id, spec && part.kind === 'segment' ? specSegmentType(w, spec, sec, { common: commonRows(), spec: specRows() }) : typeOf(w, tcls, tname, predefined));
  w.associateMaterial(id, w.material(spec ? spec.material || spec.name : r.kind === 'pipe' ? tr(MAT_NAMES[r.mat] || 'mep.mat.steel') : tr(sec.flex ? 'mep.mat.flex' : 'mep.mat.galv')));
  if (part.kind === 'segment' || flexSeg) {
    const L = part.kind === 'bend' ? part.th * part.R : dist(part.a, part.b);   // a flexible duct's curved piece is counted by its arc
    if (r.kind === 'pipe') {
      w.upsertPset(id, 'CadCraft_Pipe', [['Run', 'IFCLABEL', run], ['System', 'IFCLABEL', r.system], ['Material', 'IFCLABEL', r.mat], ['Class', 'IFCLABEL', r.cls], ['NominalSize', 'IFCLABEL', r.size], Lm('OuterDiameter', sec.od), Lm('WallThickness', sec.wall), ['Slope', 'IFCREAL', round(r.slope || 0, 9)], Lm('Length', L)]);
      w.upsertPset(id, 'Pset_PipeSegmentTypeCommon', commonRows());
      if (spec) w.upsertPset(id, 'CadCraft_PipeSpec', specRows());
      w.upsertQto(id, 'Qto_PipeSegmentBaseQuantities', [['Length', 'length', L]]);
    } else {
      const per = sec.round ? Math.PI * sec.w : sec.shape === 'oval' ? Math.PI * sec.h + 2 * (sec.w - sec.h) : 2 * (sec.w + sec.h);
      w.upsertPset(id, 'CadCraft_Duct', [['Run', 'IFCLABEL', run], ['System', 'IFCLABEL', r.system], ['Shape', 'IFCLABEL', sec.shape], Lm('Width', sec.w), Lm('Height', sec.h), Lm('Length', L), ['Flow', 'IFCREAL', round(r.flow || 0, 6)], ...(sec.flex ? [['Flexible', 'IFCLABEL', '1']] : [])]);
      w.upsertQto(id, 'Qto_DuctSegmentBaseQuantities', [['Length', 'length', L], ['OuterSurfaceArea', 'area', per * L]]);
    }
  } else if (part.kind === 'valve') {
    // Generic = a schematic body sized from the run (no maker's or valve standard's face-to-face); a family is the maker's own model
    w.upsertPset(id, 'CadCraft_Valve', [['Run', 'IFCLABEL', run], ['Kind', 'IFCLABEL', part.valve.kind], ['System', 'IFCLABEL', r.system], ['Size', 'IFCLABEL', sec.label], ['Generic', 'IFCBOOLEAN', !inl.fam], Lm('Length', dist(part.a, part.b)),
      ...(inl.fam ? [['Family', 'IFCLABEL', inl.fam.name], ['FamilyId', 'IFCLABEL', inl.fam.id], ['Maker', 'IFCLABEL', inl.fam.maker], ['Model', 'IFCLABEL', inl.fam.model], ['StandsFor', 'IFCLABEL', inl.fam.base]] : []),
      ...(spec ? [['Spec', 'IFCLABEL', spec.name], ['Joint', 'IFCLABEL', spec.joint]] : [])]);
  } else {
    const angle = part.kind === 'bend' ? round(part.th * 180 / Math.PI, 3) : null;
    const fit = part.fit, byTable = fit?.by === 'spec' || fit?.by === 'catalogue';
    // a run in a spec with a fittings table: the lengths drawn, and whether they are the table's ('spec') or sized from the run
    const fitRows = !fit ? [] : [['LengthSource', 'IFCLABEL', fit.by], ...(part.kind === 'bend' ? [Lm('CenterToEnd', part.T)] : part.kind === 'tee' ? [Lm('CenterToEnd', part.m), Lm('BranchCenterToEnd', part.mb), ...(part.double ? [Lm('Branch2CenterToEnd', part.mb2)] : []), ...(part.form === 'fixture' ? [Lm('CenterToEndBelow', part.m + part.ext)] : [])] : [Lm('Length', dist(part.a, part.b))]), ['Spec', 'IFCLABEL', spec?.name || '']];
    w.upsertPset(id, 'CadCraft_MepFitting', [['Run', 'IFCLABEL', run], ['Kind', 'IFCLABEL', part.kind], ['System', 'IFCLABEL', r.system], ['Size', 'IFCLABEL', sizeText], ['AngleDegrees', 'IFCREAL', angle], ['Generic', 'IFCBOOLEAN', !byTable], ...fitRows,
      // MW.1052: only a tap has Face (TOP / BOTTOM)
      ...(part.face ? [['Face', 'IFCLABEL', part.face.toUpperCase()]] : []),
      // MW.1002: only a double fitting has these: a file without them reads as before
      ...(part.double ? [['Double', 'IFCBOOLEAN', true], ['Form', 'IFCLABEL', part.form === 'wye' || part.form === 'fixture' ? part.form : 'tee'], ['Branch2Size', 'IFCLABEL', part.branchSec2.label], ...(part.form === 'wye' ? [['Angle2Degrees', 'IFCREAL', round(part.angle2 * 180 / Math.PI, 3)]] : [])] : [])]);
  }
  // ports
  const S2 = sysOf(r), myLp = w.api.GetLine(w.mid, id, false).ObjectPlacement.value, made = [];
  for (const pt of part.ports) {
    const plp = w.make('IFCLOCALPLACEMENT', w.H(myLp), w.H(w.axisFrame(pt.p, pt.out, perp(pt.out))));
    const pid = w.v4 ? w.make('IFCDISTRIBUTIONPORT', w.guid(), w.ownerHistory(), w.L(tr('mep.port')), null, null, w.H(plp), null, pt.flow, r.kind === 'pipe' ? 'PIPE' : carrierOf(r) ? 'CABLECARRIER' : 'DUCT', S2.ifc)
      : w.make('IFCDISTRIBUTIONPORT', w.guid(), w.ownerHistory(), w.L(tr('mep.port')), null, null, w.H(plp), null, pt.flow);
    if (!w.v4) w.make('IFCRELCONNECTSPORTTOELEMENT', w.guid(), w.ownerHistory(), null, null, w.H(pid), w.H(id));
    made.push({ id: pid, p: pt.p, part: id });
  }
  if (w.v4 && made.length) w.make('IFCRELNESTS', w.guid(), w.ownerHistory(), null, null, w.H(id), made.map((m) => w.H(m.id)));
  return { id, ports: made };
}
/** MW.1002: the word key of a double fitting: 'wye2', 'fix2' (MW.1162, a double fixture fitting), or 'tee2' ('tee2.drain' on a drain, waste or vent system). */
export const doubleKey = (form, system) => (form === 'wye' ? 'wye2' : form === 'fixture' ? 'fix2' : PIPE_SYSTEMS[system]?.drain || system === 'vent' ? 'tee2.drain' : 'tee2');
const sameSec = (a, b) => a.shape === b.shape && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5;

/** FX.813: what the last move of equipment did to its network, for the status line: [{ key, fill }] (the equipment panel shows them and empties the list). */
export const mepNotes = [];
/** A host may say what is in the way of a re-route (boxes in the storey's plan mm: [{ min, max }]); none by default. */
let obstacleHook = null;
export function setMepObstacles(fn) { obstacleHook = fn; }
export function takeMepNotes() { return mepNotes.splice(0); }
/** 0.17 MEP.5: where a condensate branch ends on another condensate run (as drawn, its fall applied), so it can be kept there after a move. */
function condensateTees(runs) {
  const cond = runs.filter((r) => r.system === 'cond' && r.slope > 0), out = [];
  for (const br of cond) {
    if (br.ends[1]) continue;
    const q = runVertices(br).at(-1), main = cond.find((m) => m !== br && zUnder(m, q, 1) !== null);
    if (main) out.push({ br, main });
  }
  return out;
}
/** The height of a run as drawn under the plan point of q (null: q is not on it; `tol` mm in height, any height when Infinity). */
function zUnder(run, q, tol) {
  const v = runVertices(run);
  for (let i = 0; i + 1 < v.length; i++) {
    const a = v[i], b = v[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    if (L2 < 1) continue;
    const t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2;
    if (t < -1e-6 || t > 1 + 1e-6 || Math.hypot(a[0] + dx * t - q[0], a[1] + dy * t - q[1]) > 1) continue;
    const z = a[2] + (b[2] - a[2]) * t;
    if (Math.abs(z - q[2]) <= tol) return z;
  }
  return null;
}
/** A move made a drain longer or shorter: each branch takes the slope that still meets its main (the mains first). → the runs changed. */
function reseatTees(tees) {
  const changed = new Set();
  for (let pass = 0; pass < 3; pass++) for (const { br, main } of tees) {
    const end = br.points.at(-1), z = zUnder(main, [end[0], end[1], 0], Infinity);
    let flat = 0;
    for (let i = 1; i < br.points.length; i++) flat += Math.hypot(br.points[i][0] - br.points[i - 1][0], br.points[i][1] - br.points[i - 1][1]);
    const slope = z === null || !flat ? null : (end[2] - z) / flat;
    if (slope > 0 && Math.abs(slope - br.slope) > 1e-9) { br.slope = slope; changed.add(br); }
  }
  return changed;
}

/** Every run of a level made again: the old parts and ports go, the layout is written, touching ports connected. */
export function regenMep(w, storey) {
  let runs = readRuns(w).filter((r) => r.storey === storey);
  // 0.7: equipment on this level and where its ports are now; fixed run ends go there
  const allEqs = readEquipment(w), named = new Set(runs.flatMap((r) => r.ends.filter(Boolean).map((f) => f.eq)));
  // 0.17 MEP.5: and the equipment of another level a run here is fixed to (a riser), in this level's axes
  const eqs = allEqs.filter((e) => e.storey === storey || named.has(e.guid)).map((e) => inStorey(w, storey, e));
  const eqPorts = new Map();
  for (const e of eqs) for (const p of portsAt(e)) eqPorts.set(e.guid + '#' + p.name, p);
  // FX.813: a run end fixed to a port goes where the port now is, and the rest of the network follows square (mep/follow.js); where that
  // cannot be done (or the layout would refuse it) the ends alone move, as before
  const moves = [];
  for (const r of runs) r.ends.forEach((f, k) => {
    const p = f && eqPorts.get(f.eq + '#' + f.port);
    if (!p) return;
    const i = k ? r.points.length - 1 : 0;
    // MW.1701: the far end of a falling run is DRAWN below its stored point: where the drawn end already sits on the port, nothing moves
    if (dist(r.points[i], p.at) > 0.05 && !(k && r.slope && dist(runVertices(r).at(-1), p.at) <= 0.05)) {   // MW.1720: a falling run's second end is kept as its stored point, which stands the fall above where it is drawn
      const to = p.at.slice();
      if (k && r.slope) to[2] += r.points[i][2] - runVertices(r).at(-1)[2];
      moves.push({ run: r, end: k, to: to.map((x) => round(x, 3)) });
    }
  });
  if (moves.length) {
    mepNotes.length = 0;
    const before = new Map(runs.map((r) => [r, r.points]));
    const net = networkOf(runs, [...new Set(moves.map((m) => m.run))]);
    const openBefore = openEnds(net, runs);
    const ok = (rs) => { const L = layoutFit(rs.map((r) => ({ ...r }))); if (L.error) return L.detail?.run || L.error; return null; };   // the run it refuses, or null
    const restore = () => { for (const [r, pts] of before) r.points = pts; };
    const tees = condensateTees(runs);
    let touched = null;
    try { touched = followRuns(runs, moves, { check: ok }); } catch (e) { touched = null; }
    if (touched) for (const r of reseatTees(tees)) touched.add(r);
    // FX.813: stretching the legs must leave nothing open that was not open before; else the network is routed again between its fixed ends
    if (touched && [...openEnds(net, runs)].some((k) => !openBefore.has(k))) touched = null;
    if (touched) { for (const r of touched) writeDef(w, r.id, r); }
    else {
      restore();
      let plan = null;
      try { plan = openBefore.size ? { ok: false, why: 'unsupported' } : planReroute({ net, runs, ports: eqPorts, ok, obstacles: obstacleHook?.(w, storey) || [] }); } catch (e) { plan = { ok: false, why: 'no-route' }; }
      if (plan.ok) {
        for (const it of plan.items) {
          const next = { ...it.run, points: it.points, ends: it.ends, flow: it.flow, shape: it.section.shape, w: it.section.w, h: it.section.h, valves: it.valves, openWhy: '', indirect: '' };   // MW.1239: a re-route has no open end and may turn a run round: no mark is carried
          if (it.reuse) { writeDef(w, it.run.id, next); relabel(w, it.run.id, next, it.run); }
          else { next.guid = undefined; makeRunElement(w, storey, next); }
        }
        const gone = plan.drop.flatMap((r) => r.parts);
        if (plan.drop.length) w.dropProduct([...plan.drop.map((r) => r.id), ...gone, ...portsOfParts(w, gone)]);
        runs = readRuns(w).filter((r) => r.storey === storey);
        const src = plan.items.find((i) => i.ends[0])?.ends[0];
        mepNotes.push({ key: 'mep.move.rerouted', fill: { n: plan.items.length, tag: eqs.find((e) => e.guid === src?.eq)?.tag || '' } });
      } else {
        // joined as far as it goes: the ends move, and every end left open says which branch and why
        for (const m of moves) m.run.points[m.end ? m.run.points.length - 1 : 0] = m.to;
        // not even the ends alone can move without breaking the layout: the move is refused, with the reason (nothing is changed)
        if (ok(runs)) throw Object.assign(new Error('mep.err.move.noroute'), { key: 'mep.err.move.noroute', fill: { why: tr('mep.why.' + (plan.why || 'no-route')) } });
        const open = openEnds(net, runs), list = [];
        for (const r of net) {
          const bad = [0, 1].some((k) => open.has(r.guid + ':' + k) && !openBefore.has(r.guid + ':' + k));
          const why = bad ? plan.why || 'no-route' : '';
          if (bad || r.openWhy) { writeDef(w, r.id, { ...r, openWhy: why }); }
          if (bad) {
            const f = r.ends.find((x) => x), tag = f && eqs.find((e) => e.guid === f.eq)?.tag;
            list.push((tag || tr('mep.move.abranch')) + ' (' + tr('mep.why.' + why) + ')');
          }
        }
        for (const m of moves) writeDef(w, m.run.id, m.run);
        if (list.length) mepNotes.push({ key: 'mep.move.open', fill: { n: list.length, list: list.join('; ') } });
      }
    }
  }
  const fresh = [];
  let n = 0;
  if (runs.length) n = writeChanged(w, storey, runs, fresh);
  else dropEmptySystems(w);
  connectPorts(w, storey, runs, eqs, fresh);
  if (runs.length) dropEmptySystems(w);
  return n;
}
/** The runs whose parts come out differently, written again (their new ports pushed to `fresh`). → how many. */
/**
 * The layout of one level's runs as regenMep writes it (0.7: spooled steel runs are planned first — where their straight pipe is
 * cut and their spools break, set on each run as weldCuts / breaks — then laid out again with the cuts). Refuses on a layout error.
 */
export function planLayout(runs) {
  const prep = () => runs.map((r) => ({ ...r, sec: sectionOf(r), verts: runVertices(r) }));
  let L = layoutFit(runs);
  if (L.error) refuseLayout(L);
  if (runs.some(spooled)) {
    for (const r of runs) if (spooled(r) && L.runs.get(r.guid)) { const pl = planSpools({ ...r, verts: runVertices(r) }, L.runs.get(r.guid).parts); r.weldCuts = pl.cuts; r.breaks = pl.breaks; }
    L = mepLayout(prep());
    if (L.error) refuseLayout(L);
  }
  return L;
}
/** mepLayout, with the fallback for a fittings table: where a leg is too short for the table's lengths, the runs that meet there are
 *  sized from the run again (marked so), rather than the whole level refused. Sets `noFit` on those runs. */
function layoutFit(runs) {
  for (const r of runs) delete r.noFit;
  for (;;) {
    const L = mepLayout(runs.map((r) => ({ ...r, sec: sectionOf(r), verts: runVertices(r) })));
    if (L.error !== 'mep.err.short' || !L.detail) return L;
    const near = new Set([L.detail.run, ...L.detail.fits.flatMap((f) => [f.other, f.other2]).filter(Boolean)]);
    const again = runs.filter((r) => near.has(r.guid) && !r.noFit && (tableOf(r) || r.catalogue));
    if (!again.length) return L;
    for (const r of again) r.noFit = true;
  }
}
/** A layout error as a refusal. #1989: a leg too short says which leg of which run, how long it is, what the fittings at its ends need
 *  and which they are (`mep.err.short.at`, `fill`), and carries `detail` (the leg's ends, each fitting's point, the other runs) so the
 *  app can draw them; any other error stays its key. */
export function refuseLayout(L) {
  const d = L.detail;
  if (L.error !== 'mep.err.short' || !d) refuse(L.error);
  const counts = new Map();
  for (const f of d.fits) { const k = f.kind === 'valve' && f.valve ? 'valve' : f.other2 ? 'tee2' : f.kind; counts.set(k, (counts.get(k) || 0) + 1); }
  const fits = [...counts].map(([k, n]) => tr('mep.fit.n.' + k, { n })).join(', ');
  const mm = (x) => Math.max(0, Math.round(x)) + ' mm';   // i18n-ignore: the unit mark (the plan's panel rewrites these in the display unit)
  throw Object.assign(new Error('mep.err.short.at'), { key: 'mep.err.short.at', fill: { leg: d.leg + 1, fits, have: mm(d.have), need: mm(d.need), length: mm(d.length) }, detail: d });
}
function writeChanged(w, storey, runs, fresh) {
  const L = planLayout(runs);
  // only runs whose parts come out differently are written again: the others keep their lines (Live: an edit to one run
  // never writes over what someone else drew, so their undo still works), and parts keep their ids
  const fpOf = (r) => fingerprint(r, L.runs.get(r.guid));
  const changed = runs.filter((r) => { const lay = L.runs.get(r.guid); return !lay || w.readPset(r.id, RUN_PSET)?.Layout !== fpOf(r) || r.parts.length !== lay.parts.length; });
  if (!changed.length) return 0;
  const oldParts = changed.flatMap((r) => r.parts);
  if (oldParts.length) w.dropProduct([...oldParts, ...portsOfParts(w, oldParts)]);
  const lp = w.api.GetLine(w.mid, storey, false).ObjectPlacement.value;
  const bySys = new Map();
  for (const r of changed) {
    const sec = sectionOf(r), lay = L.runs.get(r.guid);
    if (!sec || !lay) continue;
    const kids = [];
    let length = 0;
    for (const part of lay.parts) {
      const m = writePart(w, r, sec, part, lp);
      kids.push(m.id); fresh.push(...m.ports);
      if (part.kind === 'segment') length += dist(part.a, part.b);
    }
    if (kids.length) w.make('IFCRELAGGREGATES', w.guid(), w.ownerHistory(), null, null, w.H(r.id), kids.map((k) => w.H(k)));
    if (spooled(r)) for (const sp of assignSpools({ ...r, verts: runVertices(r) }, lay.parts, r.breaks || [])) for (const i of sp.parts) {
      const pp = lay.parts[i], s = sp.s0;
      w.upsertPset(kids[i], SPOOL_PSET, [['SpoolId', 'IFCLABEL', sp.id], ['Run', 'IFCLABEL', r.guid], ['Index', 'IFCINTEGER', sp.index], ['StartMm', 'IFCREAL', round(s, 3)], ['EndMm', 'IFCREAL', round(sp.s1, 3)], ['Part', 'IFCLABEL', pp.kind]]);
    }
    w.upsertQto(r.id, 'Qto_CadCraftMepRun', [['Length', 'length', length], ['Parts', 'count', kids.length]]);
    w.upsertPset(r.id, RUN_PSET, [['Layout', 'IFCLABEL', fpOf(r)]]);
    const sys = systemFor(w, r);
    if (!bySys.has(sys)) bySys.set(sys, []);
    bySys.get(sys).push(...kids);
  }
  for (const [sys, parts] of bySys) assign(w, sys, parts);
  return changed.length;
}
/**
 * Ports that touch, of different parts, are connected once: the runs' new ports and the equipment's free ports look for a free
 * port within 0.6 mm among the new ones, the kept runs' free ports and the equipment's.
 */
function connectPorts(w, storey, runs, eqs, fresh) {
  const joined = connectedPorts(w);
  const freshIds = new Set(fresh.map((p) => p.id));
  const keptParts = runs.flatMap((r) => r.parts);
  const kept = portsOfParts(w, keptParts).filter((id) => !joined.has(id) && !freshIds.has(id)).map((id) => ({ id, p: portAt(w, id), part: portOwner(w, id) })).filter((q) => q.p);
  const eqFree = [];
  for (const e of eqs) {
    const at = new Map(portsAt(e).map((p) => [p.name, p.at]));
    for (const pid of portsOfElement(w, e.id)) {
      if (joined.has(pid)) continue;
      const nm = w.readPset(pid, PORT_PSET)?.PortName;
      if (at.has(nm)) eqFree.push({ id: pid, p: at.get(nm), part: e.id });
    }
  }
  // other elements' free ports with a CadCraft_Port set (an add-on's equipment written with api.mep.addPorts), from their placements
  const mine = new Set(eqs.map((e) => e.id));
  if (fresh.length || eqs.some((e) => e.kind === 'manifold')) for (const p of readPorts(w)) if (p.role === 'equipment' && !p.connectedTo && p.storey === storey && !mine.has(p.owner) && p.at) eqFree.push({ id: p.id, p: p.at, part: p.owner });
  // and the free ports of elements placed from families (a basin's drain, a fan's outlet: renanem's connectors)
  const fixtures = readFixturePorts(w).filter((q) => q.storey === storey && !q.connected).map((q) => ({ id: q.id, p: q.p, part: q.owner }));
  const seekers = [...fresh, ...eqFree];
  if (!seekers.length) return;
  linkTouching(w, seekers, [...kept, ...fixtures]);
}
/** Connect each of `fresh` to a port of another part within 0.6 mm (among `fresh` and `others`), each port once. */
function linkTouching(w, fresh, others) {
  const all = [...fresh, ...others];
  const grid = new Map(), cell = (p) => p.map((x) => Math.round(x)).join(',');
  for (const p of all) { const k = cell(p.p); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
  const done = new Set();
  let n = 0;
  for (const p of fresh) {
    if (done.has(p.id)) continue;
    const near = [];
    const [cx, cy, cz] = p.p.map((x) => Math.round(x));
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) near.push(...(grid.get([cx + dx, cy + dy, cz + dz].join(',')) || []));
    const q = near.find((o) => o.part !== p.part && !done.has(o.id) && dist(o.p, p.p) < 0.6);
    if (!q) continue;
    w.make('IFCRELCONNECTSPORTS', w.guid(), w.ownerHistory(), null, null, w.H(p.id), w.H(q.id), null);
    done.add(p.id); done.add(q.id);
    n++;
  }
  return n;
}
/** New ports of an element (ids) connected to the free run ports and element ports of its storey that they touch. */
export function joinPorts(w, storey, portIds) {
  if (!portIds.length) return 0;
  const lp = w.api.GetLine(w.mid, storey, false).ObjectPlacement.value;
  const fresh = portIds.map((id) => ({ id, p: placeIn(w, lp, id).p, part: portOwner(w, id) }));
  const joined = connectedPorts(w), mine = new Set(portIds);
  const parts = readRuns(w).filter((r) => r.storey === storey).flatMap((r) => r.parts);
  const others = [...portsOfParts(w, parts).filter((id) => !joined.has(id)).map((id) => ({ id, p: portAt(w, id), part: portOwner(w, id) })).filter((q) => q.p),
    ...readFixturePorts(w).filter((q) => q.storey === storey && !q.connected && !mine.has(q.id)).map((q) => ({ id: q.id, p: q.p, part: q.owner }))];
  return linkTouching(w, fresh, others);
}
/** A port's origin and its Z axis (the way out) in the axes of placement `lp` (mm). */
export function placeIn(w, lp, id) {   // MW.607: also read by service-marks-read.js (a fixture's own place)
  const M = w.relMatrix(lp, w.api.GetLine(w.mid, id, false).ObjectPlacement.value);
  return { p: [M[12], M[13], M[14]], dir: [M[8], M[9], M[10]] };
}
export function readFixturePorts(w) {
  const owner = new Map();
  try { for (const rid of ids(w.api, w.mid, 'IFCRELNESTS')) { const r = w.api.GetLine(w.mid, rid, false); for (const h of r.RelatedObjects || []) owner.set(h.value, r.RelatingObject?.value); } } catch (e) { /* none */ }
  try { for (const rid of ids(w.api, w.mid, 'IFCRELCONNECTSPORTTOELEMENT')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingPort) owner.set(r.RelatingPort.value, r.RelatedElement?.value); } } catch (e) { /* IFC4 files may have none */ }
  let list = [];
  try { list = ids(w.api, w.mid, 'IFCDISTRIBUTIONPORT'); } catch (e) { return []; }
  const so = w.storeyOf(), joined = connectedPorts(w), out = [];
  for (const id of list) {
    const ps = w.readPset(id, CONNECTOR_PSET), el = owner.get(id);
    if (!ps || !el) continue;
    const storey = so.get(el);
    const st = storey ? w.api.GetLine(w.mid, storey, false) : null;
    if (!st?.ObjectPlacement) continue;
    const at = placeIn(w, st.ObjectPlacement.value, id);
    out.push({ id, owner: el, storey, p: at.p, dir: at.dir, domain: ps.Domain === 'duct' ? 'duct' : 'pipe', system: String(ps.System || ''), size: (Number(ps.Size) || 0) * w.unitMm,
      flow: ps.Flow === 'out' ? 'out' : 'in', mat: String(ps.Material || ''), key: String(ps.Key || ''), fixture: String(ps.Fixture || ''), connected: joined.has(id) });
  }
  return out;
}
/** What a run's parts come out as (and what they are made of), as a short hash: unchanged = nothing to write. */
function fingerprint(r, lay) {
  const R3 = (q) => q.map((x) => Math.round(x * 10) / 10);
  const sp = r.kind === 'pipe' ? specOfMaterial(r.mat) : null, fams = (r.valves || []).filter((v) => v.fam).map((v) => { const f = familyById(v.fam); return f ? f.id + '@' + f.rev : ''; });
  const s = JSON.stringify([r.kind, r.system, r.mat, r.cls, r.size, r.shape, ...(r.flex ? ['flex'] : []), Math.round(r.w), Math.round(r.h), round(r.slope || 0, 9), r.flow || 0, r.valves, ...(r.leg ? ['leg', r.leg] : []),
    ...(sp ? [specStamp(sp.id), sp.standard, sp.joint, sp.roughness, sp.check] : []), ...(fams.length ? [fams] : []),   // 0.9.1: a spec's numbers or a family's ports changed = written again (other runs hash as before)
    ...(spooled(r) ? [r.spoolMax, r.line, (r.breaks || []).map((b) => [Math.round(b.s * 10), b.kind])] : []),
    (lay?.parts || []).map((p) => [p.kind, ...(p.ports || []).map((q) => R3(q.p)), p.kind === 'tee' ? (p.double ? [p.branchSec?.label, p.branchSec2?.label, p.form || ''] : p.face ? [p.branchSec?.label, p.face] : p.branchSec?.label) : p.kind === 'reducer' ? [p.from.label, p.to.label] : p.valve?.kind || ''])]);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return 'v1:' + h.toString(16).padStart(8, '0') + ':' + s.length;
}
/** Ports already connected (both ends still there). */
function connectedPorts(w) {
  const out = new Set();
  for (const rid of ids(w.api, w.mid, 'IFCRELCONNECTSPORTS')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingPort?.value && r.RelatedPort?.value) { out.add(r.RelatingPort.value); out.add(r.RelatedPort.value); } }
  return out;
}
/** A port's place in its storey's plan mm (its placement sits under its part's, which is the storey's own). */
function portAt(w, id) {
  try {
    const lp = w.api.GetLine(w.mid, w.api.GetLine(w.mid, id, false).ObjectPlacement.value, false);
    const ax = w.api.GetLine(w.mid, lp.RelativePlacement.value, false), pt = w.api.GetLine(w.mid, ax.Location.value, false);
    return (pt.Coordinates || []).map((c) => (Number(val(c)) || 0) * w.unitMm);
  } catch (e) { return null; }
}
function portOwner(w, id) {
  for (const rid of ids(w.api, w.mid, 'IFCRELNESTS')) { const r = w.api.GetLine(w.mid, rid, false); if ((r.RelatedObjects || []).some((h) => h.value === id)) return r.RelatingObject.value; }
  try { for (const rid of ids(w.api, w.mid, 'IFCRELCONNECTSPORTTOELEMENT')) { const r = w.api.GetLine(w.mid, rid, false); if (r.RelatingPort?.value === id) return r.RelatedElement.value; } } catch (e) { /* none */ }
  return null;
}

/** A run's defaults: material and class from the system under a standard ('us' or 'br'), the drain slope from its code. */
export function runDefaults(kind, system, size, std = projectStandard() || 'us') {   // 0.8 SU.955: the project's plumbing standard
  if (kind === 'duct') return { kind, system: DUCT_SYSTEMS[system] ? system : 'supply', shape: 'rect', w: 300, h: 200, slope: 0 };
  const key = PIPE_SYSTEMS[system] ? system : 'cw', S = PIPE_SYSTEMS[key];
  // 0.9.1 #1499: a service given a pipe spec starts its runs in it (the size asked for when the spec has it, else its first size of 20 mm or more)
  const sp = systemSpec(key);
  if (sp) { const names = sp.sizes.map((z) => z.name); return { kind, system: key, mat: specMaterial(sp.id), cls: '', size: names.includes(size) ? size : (sp.sizes.find((z) => z.od >= 20) || sp.sizes[0]).name, slope: 0 }; }
  const mat = (SYSTEM_MATERIALS[std] || SYSTEM_MATERIALS.us)[key] || S.mat, cls = DEFAULT_CLASS[mat];
  const usual = mat === 'pvc-esg' ? '100' : mat === 'pvc-sold' ? '25' : S.drain ? '3' : '3/4';
  const sizes = sizesFor(mat, cls), sz = sizes.includes(size) ? size : (sizes.includes(usual) ? usual : sizes[0]);
  const p = pipeSize(mat, cls, sz);
  return { kind, system: key, mat, cls, size: sz, slope: S.drain && p ? drainSlope(p) : 0 };
}
/** The smallest drain slope the run's code allows it (null when it is not a drain). */
export function drainMinimum(r) {
  if (r.kind !== 'pipe' || !PIPE_SYSTEMS[r.system]?.drain) return null;
  return drainSlope(pipeSize(r.mat, r.cls, r.size));
}

/** The run's assembly element (its definition written; no parts yet): → its express id. regenMep lays the parts out. */
function makeRunElement(w, storey, s) {
  const st = w.api.GetLine(w.mid, storey, false);
  const g = w.gid(s.guid); s.guid = g;
  const label = tr(runWordKey(s));
  const id = w.make('IFCELEMENTASSEMBLY', g, w.ownerHistory(), w.L(label + ' ' + (sectionOf(s)?.label || '') + ' ' + systemLabel(s.kind, s.system)), null, w.L(s.kind === 'duct' ? 'Duct run' : 'Pipe run'),   // i18n-ignore: IFC ObjectType
    w.H(w.placeAt(st.ObjectPlacement.value, 0, 0, 0, 0)), null, null, 'NOTDEFINED', 'USERDEFINED');
  w.noteGuid(g, id);
  // its own containment (a storey may have several): two people's new runs never write one line
  w.make('IFCRELCONTAINEDINSPATIALSTRUCTURE', w.guid(), w.ownerHistory(), null, null, [w.H(id)], w.H(storey));
  writeDef(w, id, s);
  return id;
}
/** MW.757: a run's definition written as a new element, not laid out yet (scale-runs.js lays the level out once). */
export const addRunIn = (w, storey, spec) => makeRunElement(w, storey, { ...spec });
export function placeRun(spec) {
  const s = { ...spec, points: spec.points.map((q) => [q[0], q[1], q[2] || 0]), valves: (spec.valves || []).slice() };
  return op((w) => placeRunIn(w, s));
}
/** The writer-level body of placeRun (FX.883: Scan to BIM draws its runs inside its own model.write). `cutFrom`: the run this one was cut off, already
 *  shortened: it takes the supports along it (FX.1406). */
export function placeRunIn(w, spec) {
  const s = { ...spec, points: spec.points.map((q) => [q[0], q[1], q[2] || 0]), valves: (spec.valves || []).slice() };
    const storey = w.byGuid(s.storey);
    if (!storey) refuse('model.err.nolevel');
    const id = makeRunElement(w, storey, s);
    const g = s.guid;
    regenMep(w, storey);
    const now = readRuns(w), r = now.find((x) => x.guid === g), from = s.cutFrom && now.find((x) => x.guid === s.cutFrom);
    if (r && from) shareSupports(w, { ...from, verts: runVertices(from) }, { ...r, verts: runVertices(r) });
    return { id: r?.parts[0] ?? id, ids: r?.parts || [id], made: new Map([[g, id]]) };
}
export function changeRun(guid, ch) {
  const c = { ...ch };
  if (c.points) c.points = c.points.map((q) => [q[0], q[1], q[2] || 0]);
  return op((w) => {
    const r = readRuns(w).find((x) => x.guid === guid);
    if (!r) refuse('mep.err.none');
    const next = { ...r, ...c };
    writeDef(w, r.id, next);
    relabel(w, r.id, next, r);
    regenMep(w, r.storey);
    const r2 = readRuns(w).find((x) => x.guid === guid);
    return { id: r2?.parts[0] ?? r.id, ids: r2?.parts || [] };
  });
}
/**
 * MW.618: change a run's slope (`slope`, `from` the corner that keeps its height) or the heights of its two ends (`first`, `last`), and bring the
 * runs joined to the ends that move (and at a tee) along, each keeping its own slope; the fittings are made again. A fixed end of equipment that
 * cannot move refuses the whole change (mep.err.slope.port with the equipment's tag and the port), and nothing is written. One undo step.
 */
export function setRunSlope(guid, ch = {}) {
  return op((w) => {
    const all = readRuns(w), r = all.find((x) => x.guid === guid);
    if (!r) refuse('mep.err.none');
    const same = all.filter((x) => x.storey === r.storey);
    const plan = planSlope(same.map((x) => ({ guid: x.guid, kind: x.kind, points: x.points, slope: x.slope, ends: x.ends })), guid, ch);
    if (!plan.ok) {
      const tag = plan.fill?.eq ? readEquipment(w).find((e) => e.guid === plan.fill.eq)?.tag : '';
      throw Object.assign(new Error(plan.key), { key: plan.key, fill: plan.fill ? { ...plan.fill, tag: tag || tr('mep.move.abranch') } : undefined });
    }
    for (const [g, v] of plan.runs) {
      const x = same.find((y) => y.guid === g);
      writeDef(w, x.id, { ...x, points: v.points, slope: v.slope });
    }
    regenMep(w, r.storey);
    const r2 = readRuns(w).find((x) => x.guid === guid);
    return { id: r2?.parts[0] ?? r.id, ids: r2?.parts || [], moved: [...plan.runs.keys()].filter((g) => g !== guid) };
  });
}
/**
 * MW.1720: a whole run moved by [dx, dy, dz] (a section or an elevation drags it). The runs joined to it come along, a joined leg that lies along the
 * move stretches or shortens (mep/slope-follow.js), the fittings are made again. A run fixed to a port of equipment does not move: move the equipment.
 */
export function moveRunBy(guid, delta) {
  return op((w) => {
    const all = readRuns(w), r = all.find((x) => x.guid === guid);
    if (!r) refuse('mep.err.none');
    if (!delta.every(Number.isFinite) || Math.hypot(...delta) < 0.05) refuse('model.err.length');
    const same = all.filter((x) => x.storey === r.storey);
    const plan = planSlope(same.map((x) => ({ guid: x.guid, kind: x.kind, points: x.points, slope: x.slope, ends: x.ends })), guid, { move: delta });
    if (!plan.ok) {
      if (plan.key !== 'mep.err.slope.port') refuse(plan.key);
      const e = readEquipment(w).find((x) => x.guid === plan.fill.eq);
      const name = e ? e.tag || String(w.api.GetLine(w.mid, e.id, false).Name?.value || '') : tr('mep.move.abranch');
      throw Object.assign(new Error('model.err.ev.runport'), { key: 'model.err.ev.runport', fill: { name, port: plan.fill.port } });
    }
    for (const g of plan.runs.keys()) { const x = same.find((y) => y.guid === g); for (const id of [x.id, ...(x.parts || [])]) pinGuard(w, id); }
    for (const [g, v] of plan.runs) { const x = same.find((y) => y.guid === g); writeDef(w, x.id, { ...x, points: v.points, slope: v.slope }); }
    regenMep(w, r.storey);
    const r2 = readRuns(w).find((x) => x.guid === guid);
    return { id: r2?.parts[0] ?? r.id, ids: r2?.parts || [], moved: [...plan.runs.keys()].filter((g) => g !== guid) };
  });
}
export const moveRunHeight = (guid, dz) => moveRunBy(guid, [0, 0, dz]);
/** MW.271: a run's definition changed inside a running writer (line-elements.js); the caller runs regenMep for its level. */
export function setRunIn(w, r, was = r) { writeDef(w, r.id, r); relabel(w, r.id, r, was); return r.id; }
const runName = (word, r, system) => tr(word) + ' ' + (sectionOf(r)?.label || '') + ' ' + system;
/** The names BimCraft may have given a run so defined: by its system's name now or the usual words for it (the system may have been
 *  renamed since); a tray was a "duct run" before MW.1797. A duct's size is also taken a hair larger (a file in feet keeps 444.5 mm as
 *  444.4998, which rounds down) and as rigid (a flexible duct set back to round is still stored as flexible). */
function givenNames(r) {
  const words = carrierOf(r) === 'tray' ? ['mep.run.tray', 'mep.run.duct'] : [runWordKey(r)];
  const as = r.kind === 'duct' ? [0, 0.01].flatMap((d) => [r.flex, false].map((flex) => ({ ...r, w: r.w + d, h: r.h + d, flex }))) : [r];
  return words.flatMap((word) => [systemLabel(r.kind, r.system), systemWords(r.kind, r.system)].flatMap((system) => as.map((x) => runName(word, x, system))));
}
/** A run's name follows its size and system; a name a person gave it stays. `was`: the run as it was before this change. */
function relabel(w, id, r, was) {
  const name = val(w.api.GetLine(w.mid, id, false).Name);
  if (name && !givenNames(was).includes(name)) return;
  const line = w.touch(id); line.Name = w.L(runName(runWordKey(r), r, systemLabel(r.kind, r.system))); w.write(line);
}
export function removeRuns(guids) {
  return op((w) => {
    const rs = readRuns(w).filter((r) => guids.includes(r.guid));
    const storeys = new Set(rs.map((r) => r.storey));
    const parts = rs.flatMap((r) => r.parts);
    if (rs.length) w.dropProduct([...rs.map((r) => r.id), ...parts, ...portsOfParts(w, parts), ...supportIdsOf(w, rs)]);
    for (const st of storeys) regenMep(w, st);
    return { id: null, ids: [] };
  });
}
/** A valve on a pipe run, `at` mm along it (from its first point). */
export function addValve(guid, at, kind, fam = null, kpa = null) {
  return op((w) => {
    const r = readRuns(w).find((x) => x.guid === guid);
    if (!r) refuse('mep.err.none');
    const v = kind === OEM_KIND ? { s: at, kind, fam: String(fam || '') } : kind === 'regulator' ? { s: at, kind, kpa: Number(kpa) > 0 ? Number(kpa) : 1.75 } : { s: at, kind };   // MW.452: a regulator starts at 1.75 kPa (7 in. w.c.), a usual low-pressure outlet; Calculations → Gas sets it
    if (!inlineFits(r, v)) refuse(r.kind === 'duct' && INLINE[kind]?.on === 'pipe' ? 'mep.err.valve.duct' : r.kind === 'pipe' && INLINE[kind]?.on === 'duct' ? 'mep.err.valve.pipe' : 'mep.err.valve');
    writeDef(w, r.id, { ...r, valves: [...r.valves, v].sort((a, b) => a.s - b.s) });
    regenMep(w, r.storey);
    return { id: null, ids: [] };
  });
}
/** MW.1247: what was typed for an in-line part's pressure loss: a coefficient (lossK) or a pressure in Pa (lossPa, which wins); neither: none. */
export function inlineLossOf(v) {
  const num = (x, hi) => (x !== '' && x !== null && x !== undefined && Number.isFinite(Number(x)) && Number(x) >= 0 && Number(x) <= hi ? Math.round(Number(x) * 1e6) / 1e6 : null);
  const pa = num(v?.lossPa, 1e5), k = num(v?.lossK, 1000);
  return pa !== null ? { lossPa: pa } : k !== null ? { lossK: k } : {};
}
/** MW.1247: type (or clear: null) the loss of a duct's in-line part; a pressure and a coefficient never stay together. One undo step. */
export function setInlineLoss(guid, index, loss) {
  return op((w) => {
    const r = readRuns(w).find((x) => x.guid === guid);
    if (!r || r.kind !== 'duct' || !r.valves[index]) refuse('mep.err.none');
    const { lossK, lossPa, ...rest } = r.valves[index];
    writeDef(w, r.id, { ...r, valves: r.valves.map((x, i) => (i === index ? { ...rest, ...inlineLossOf(loss) } : x)) });
    regenMep(w, r.storey);
    return { id: null, ids: [] };
  });
}
/** MW.452: a gas regulator's outlet pressure (kPa, gauge), one undo step; refuses a component that is not a regulator. */
export function setRegulatorKpa(guid, index, kpa) {
  return op((w) => {
    const r = readRuns(w).find((x) => x.guid === guid);
    if (!r || !r.valves[index]) refuse('mep.err.none');
    if (r.valves[index].kind !== 'regulator' || !(Number(kpa) > 0)) refuse('mep.err.valve');
    writeDef(w, r.id, { ...r, valves: r.valves.map((x, i) => (i === index ? { ...x, kpa: Number(kpa) } : x)) });
    return { id: null, ids: [] };
  });
}
export function removeValve(guid, index) {
  return op((w) => {
    const r = readRuns(w).find((x) => x.guid === guid);
    if (!r) refuse('mep.err.none');
    writeDef(w, r.id, { ...r, valves: r.valves.filter((_, i) => i !== index) });
    regenMep(w, r.storey);
    return { id: null, ids: [] };
  });
}
/**
 * s-3355: slide an in-line part along its run: `at` mm from the first end. The straight pipe on one side gets shorter and on the
 * other longer; a place with no room for it (an elbow, a tee, another part, past an end) is refused. One undo step.
 */
export function moveValve(guid, index, at) {
  return op((w) => {
    const r = readRuns(w).find((x) => x.guid === guid);
    if (!r || !r.valves[index]) refuse('mep.err.none');
    const s = Math.round(Number(at) * 10) / 10;
    if (!(s > 0 && s < runLength(r))) refuse('mep.err.valve.end');
    writeDef(w, r.id, { ...r, valves: r.valves.map((x, i) => (i === index ? { ...x, s } : x)).sort((a, b) => a.s - b.s) });
    regenMep(w, r.storey);
    return { id: null, ids: [] };
  });
}
/** 0.12 SU.1813: Replace an in-line component with another kind or a manufacturer's family at the same place on the run (one step). */
export function replaceValve(guid, index, kind, fam = null) {
  return op((w) => {
    const r = readRuns(w).find((x) => x.guid === guid);
    if (!r || !r.valves[index]) refuse('mep.err.none');
    const v = kind === OEM_KIND ? { s: r.valves[index].s, kind, fam: String(fam || '') } : { s: r.valves[index].s, kind };
    if (!inlineFits(r, v)) refuse(r.kind === 'duct' && INLINE[kind]?.on === 'pipe' ? 'mep.err.valve.duct' : r.kind === 'pipe' && INLINE[kind]?.on === 'duct' ? 'mep.err.valve.pipe' : 'mep.err.valve');
    writeDef(w, r.id, { ...r, valves: r.valves.map((x, i) => (i === index ? v : x)) });
    regenMep(w, r.storey);
    return { id: null, ids: [] };
  });
}

/** Where a plan point lies along a run (its nearest leg): { s (mm from the first point), d (mm off the line), at, leg }. */
export function along(r, p) {
  const V = runVertices(r);
  let best = null, s0 = 0;
  for (let i = 0; i + 1 < V.length; i++) {
    const a = V[i], b = V[i + 1], L = dist(a, b), d = norm(sub(b, a));
    const t = Math.max(0, Math.min(L, (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]));
    const q = add(a, mul(d, t)), off = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (!best || off < best.d) best = { s: s0 + t, d: off, at: q, leg: i };
    s0 += L;
  }
  return best;
}
export const runLength = (r) => { const V = runVertices(r); let L = 0; for (let i = 1; i < V.length; i++) L += dist(V[i - 1], V[i]); return L; };

// ---- sanitary drains by fixture units ----
/** A point of a storey's plan (mm) in the building's world mm. */
export function worldOf(w, storey, cache) {
  if (!cache.has(storey)) cache.set(storey, w.storeyWorld(storey));
  const M = cache.get(storey);
  return (p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
}
const nominalOf = (p) => (p ? (p.metric ? p.dn : p.nps) : 0);
export function drainPlan(w) {
  const cache = new Map();
  const runs = readRuns(w).filter((r) => r.kind === 'pipe' && r.system === 'san').map((r) => ({ r, sec: sectionOf(r) })).filter((x) => x.sec)
    .map(({ r, sec }) => ({ r, guid: r.guid, od: sec.od, verts: runVertices(r).map(worldOf(w, r.storey, cache)) }));
  const fixtures = readFixturePorts(w).filter((q) => q.domain === 'pipe' && q.system === 'san' && q.flow === 'out' && q.fixture)
    .map((q) => ({ id: q.id, p: worldOf(w, q.storey, cache)(q.p), size: q.size, kind: q.fixture }));
  const net = drainNetwork(runs, fixtures), by = new Map(runs.map((x) => [x.guid, x])), plan = new Map();
  for (const g of upstreamFirst(net)) {
    const { r } = by.get(g), n = net.get(g), std = standardOf(r.mat), units = std === 'br' ? n.uhc : n.dfu;
    const sizes = sizesFor(r.mat, r.cls).map((key) => ({ key, nominal: nominalOf(pipeSize(r.mat, r.cls, key)) }));
    // never smaller than what flows into it (sized first), nor than the fixture drains it serves; a Brazilian building drain DN 100
    let floor = std === 'br' ? Math.max(n.minDn, r.role === 'main' ? MAIN_MIN_DN : 0) : n.minIn;
    for (const u of n.up) { const q = plan.get(u); if (q && q.std === std) floor = Math.max(floor, q.after); }
    const now = nominalOf(pipeSize(r.mat, r.cls, r.size));
    const need = units > 0 || floor > 0 ? smallestSize(std, sizes, units, { slope: r.slope, role: r.role, floor }) : null;
    const grow = !!need && need.nominal > now + 1e-9;
    plan.set(g, { id: r.id, guid: g, std, units, floor, size: r.size, need: need?.key ?? null, needNominal: need?.nominal ?? null, grow, toobig: (units > 0 || floor > 0) && !need, after: grow ? need.nominal : now });
  }
  return plan;
}
export function sizeDrains() {
  return op((w) => {
    const plan = drainPlan(w), runs = new Map(readRuns(w).map((r) => [r.guid, r])), storeys = new Set();
    for (const q of plan.values()) {
      if (!q.grow) continue;
      const r = runs.get(q.guid), next = { ...r, size: q.need };
      writeDef(w, r.id, next);
      relabel(w, r.id, next, r);
      storeys.add(r.storey);
    }
    for (const st of storeys) regenMep(w, st);
    return { id: null, ids: [] };
  });
}

/**
 * MW.327: "Slope again from the outlet" worked out on a copy (nothing written): every sanitary run, its corners in the world, the
 * fixtures that drain into it and the drain minimum of its size. → mep/slope.js reslope's answer, with each run's storey and id
 * added, or { ask, outlets } when the outlet is not one run. Storeys are taken to differ in height only (a storey's up stays up).
 */
export function planReslope(w, { outlet = null, useMin = false } = {}) {
  const cache = new Map();
  const src = readRuns(w).filter((r) => r.kind === 'pipe' && r.system === 'san');
  const tw = new Map(src.map((r) => [r.guid, worldOf(w, r.storey, cache)]));
  const runs = src.map((r) => { const sec = sectionOf(r); return { guid: r.guid, od: sec?.od || 0, slope: r.slope || 0, min: drainMinimum(r) || 0, points: r.points.map((q) => tw.get(r.guid)(q)) }; });
  const fixtures = readFixturePorts(w).filter((q) => q.domain === 'pipe' && q.system === 'san' && q.flow === 'out' && q.fixture)
    .map((q) => ({ p: worldOf(w, q.storey, cache)(q.p), size: q.size }));
  const res = reslope({ runs, fixtures, outlet, useMin });
  if (res.ask) return res;
  const byG = new Map(src.map((r) => [r.guid, r]));
  res.runs = res.runs.map((q, i) => { const r = byG.get(q.guid), o = runs.find((x) => x.guid === q.guid); return { ...q, storey: r.storey, id: r.id, points: q.points.map((p, k) => [r.points[k][0], r.points[k][1], r.points[k][2] + (p[2] - o.points[k][2])]) }; });
  return res;
}
/** Applies planReslope (one undo step); a refused plan changes nothing and says so (mep.err.reslope). */
export function reslopeDrains(opts = {}) {
  return op((w) => {
    const res = planReslope(w, opts);
    if (res.ask) refuse('mep.err.reslope.outlet');
    if (!res.ok) refuse('mep.err.reslope');
    const runs = new Map(readRuns(w).map((r) => [r.guid, r])), storeys = new Set();
    for (const q of res.runs) {
      if (!res.changed.includes(q.guid)) continue;
      const r = runs.get(q.guid), next = { ...r, slope: q.slope, points: q.points };
      writeDef(w, r.id, next);
      storeys.add(r.storey);
    }
    for (const st of storeys) regenMep(w, st);
    return { id: null, ids: [] };
  });
}

// ---- sizing helpers ----
const GPM = 3.785411784 / 60 / 1000;   // m³/s per US gallon a minute
/** The smallest pipe of a material and class whose flow velocity stays at or under vmax. q in gpm ('in') or L/s ('mm'),
 *  vmax in ft/s or m/s. → { size, v (typed units), id (mm) } or null. */
export function pipeForFlow(mat, cls, q, vmax, u = 'in') {
  const Q = q * (u === 'in' ? GPM : 0.001), Vm = vmax * (u === 'in' ? 0.3048 : 1);
  if (!(Q > 0) || !(Vm > 0)) return null;
  for (const size of sizesFor(mat, cls)) {
    const p = pipeSize(mat, cls, size);
    if (!p) continue;
    const D = p.id * 0.0254, V = Q / (Math.PI * D * D / 4);
    if (V <= Vm + 1e-12) return { size, v: V / (u === 'in' ? 0.3048 : 1), id: p.id * IN };
  }
  return null;
}
/** A duct sized by equal friction (the HVAC add-on's sizeSection), in mm: { w, h, v, rate, note } or null. q cfm ('in') or
 *  L/s ('mm'), rate in. w.g./100 ft or Pa/m; shape round | rect | oval with the fixed side h (mm). */
export function ductForFlow({ q, rate, shape, h, u = 'in', flex = false }) {
  const s = sizeSection({ q, rate, shape, mat: flex ? 'flex' : 'galv', h: h ? (u === 'in' ? h / IN : h) : null, u });
  if (!s) return null;
  const k = u === 'in' ? IN : 1;
  return { w: s.w * k, h: s.h * k, v: s.V, rate: s.rate, note: s.note };
}
/** Friction rate and velocity of a duct run as drawn (typed units). */
export function ductLoss(r, u = 'in') {
  if (r.kind !== 'duct' || !(r.flow > 0)) return null;
  const k = u === 'in' ? IN : 1;
  return sectionLoss({ q: r.flow, mat: r.flex && r.shape === 'round' ? 'flex' : 'galv', shape: r.shape, w: r.w / k, h: (r.shape === 'round' ? r.w : r.h) / k, u });
}

/** 0.8 EG.1/EG.2 (mep_PART_2): sizes for several runs in ONE undo step — `changes` [{ guid, size?, w?, h? }] (a pipe's size name, a duct's or carrier's width / height in mm). */
export function setRunSizes(changes) {
  return op((w) => {
    const runs = new Map(readRuns(w).map((r) => [r.guid, r])), storeys = new Set();
    for (const c of changes || []) {
      const r = runs.get(c.guid);
      if (!r) continue;
      const next = { ...r };
      if (c.size !== undefined && r.kind === 'pipe') next.size = String(c.size);
      if (c.size !== undefined && r.kind === 'duct') next.size = String(c.size);   // a conduit's trade size rides on `size`
      if (c.leg !== undefined && r.kind === 'pipe') next.leg = okLeg(c.leg);   // MW.1587
      if (c.designLps !== undefined && r.kind === 'pipe') next.designLps = Math.max(0, Number(c.designLps) || 0);
      if (Number.isFinite(c.w) && r.kind === 'duct') next.w = c.w;
      if (Number.isFinite(c.h) && r.kind === 'duct') next.h = c.h;
      if (!sectionOf(next)) refuse('mep.err.size');
      writeDef(w, r.id, next); relabel(w, r.id, next, r); storeys.add(r.storey);
    }
    for (const st of storeys) regenMep(w, st);
    return { id: null, ids: [] };
  });
}
/** 0.11 SU.1561: the instruments on pipe runs in ONE undo step — `changes` [{ guid, instruments [{ s, tag, kind, loc }] }] (each run's whole list; an unknown guid or a duct is skipped).
 *  Data on the run (CadCraft_MepRun.Instruments), no solid: the run's geometry does not change, so nothing is regenerated. → { n } runs written. */
export function setRunInstruments(changes) {
  return op((w) => {
    const runs = new Map(readRuns(w).map((r) => [r.guid, r]));
    let n = 0;
    for (const c of changes || []) {
      const r = runs.get(c && c.guid);
      if (!r || r.kind !== 'pipe') continue;
      writeDef(w, r.id, { ...r, instruments: okInstruments(c.instruments), instrumentsSet: true }); n++;
    }
    return { id: null, ids: [], n };
  });
}
/** A property set `CadCraft_MepCalc` on an element (a diffuser's airflow, a fixture's units, a luminaire's photometric file): `rows` [[name, ifcType, value]]. One undo step. */
const CALC_CLASSES = ['IFCSPACEHEATER', 'IFCCHILLER', 'IFCAIRTERMINAL', 'IFCFLOWTERMINAL', 'IFCLIGHTFIXTURE', 'IFCSANITARYTERMINAL', 'IFCUNITARYEQUIPMENT', 'IFCPUMP', 'IFCBOILER', 'IFCTANK', 'IFCFAN', 'IFCAIRTERMINALBOX', 'IFCHEATEXCHANGER', 'IFCFLOWMETER',
  'IFCELECTRICAPPLIANCE', 'IFCFIRESUPPRESSIONTERMINAL', 'IFCENERGYCONVERSIONDEVICE', 'IFCFLOWCONTROLLER', 'IFCDISTRIBUTIONELEMENT', 'IFCBUILDINGELEMENTPROXY', 'IFCFURNISHINGELEMENT', 'IFCFURNITURE'];
/** An element by GlobalId, wider than ModelWriter.byGuid: also the equipment, terminals and fixtures a calculation puts a value on. */
export function elementByGuid(w, guid) {
  const hit = w.byGuid(guid);
  if (hit) return hit;
  for (const c of CALC_CLASSES) { let list = []; try { list = ids(w.api, w.mid, c); } catch (e) { continue; } for (const id of list) if (w.guidOf(id) === guid) return id; }
  return null;
}
export function setCalcProps(guid, rows) {
  return op((w) => {
    const id = elementByGuid(w, guid);
    if (!id) refuse('mep.err.none');
    w.upsertPset(id, 'CadCraft_MepCalc', rows);
    return { id, ids: [id] };
  });
}

/** Schedules from the parts as written: pipe and duct by size with their lengths, fittings and valves by kind and size. */
export function runSchedules(w, split = () => '') {   // split (MU.3): what else keeps two pieces on different rows
  const pipes = new Map(), ducts = new Map(), fits = new Map();
  const so = w.storeyOf();
  const bump = (m, key, row, by) => { const k = key + split(by.id); if (!m.has(k)) m.set(k, { ...row, n: 0, length: 0, area: 0, ids: [] }); const x = m.get(k); x.n++; x.length += by.length || 0; x.area += by.area || 0; x.ids.push(by.id); };
  for (const r of readRuns(w)) {
    const sec = sectionOf(r);
    if (!sec) continue;
    for (const id of r.parts) {
      const ps = w.readPset(id, r.kind === 'pipe' ? 'CadCraft_Pipe' : 'CadCraft_Duct');
      if (ps) {
        const L = (Number(ps.Length) || 0) * w.unitMm;
        // MW.1587: heating and chilled water pipes are told apart by their leg and design flow
        const water = r.system === 'hhw' || r.system === 'chw', hyd = water ? { run: r.guid, leg: r.leg, lps: r.designLps } : {};
        if (r.kind === 'pipe') bump(pipes, [r.system, r.mat, r.cls, r.size, ...(water ? [r.leg, r.designLps, r.guid] : [])].join('|'), { system: r.system, mat: r.mat, cls: r.cls, size: r.size, label: sec.label, od: sec.od, p: sec.p, ...hyd }, { length: L, id });
        else { const per = sec.round ? Math.PI * sec.w : sec.shape === 'oval' ? Math.PI * sec.h + 2 * (sec.w - sec.h) : 2 * (sec.w + sec.h); bump(ducts, [r.system, sec.flex ? 'flex' : sec.shape, sec.w, sec.h].join('|'), { system: r.system, shape: sec.shape, flex: !!sec.flex, label: sec.label, w: sec.w, h: sec.h }, { length: L, area: per * L, id }); }
        continue;
      }
      const f = w.readPset(id, 'CadCraft_MepFitting') || w.readPset(id, 'CadCraft_Valve');
      if (!f) continue;
      const double = f.Double === true || String(f.Double) === 'T' || String(f.Double) === 'true';
      const tapFace = !double && String(f.Kind) === 'tee' && /^(TOP|BOTTOM)$/i.test(String(f.Face || '')) ? String(f.Face).toLowerCase() : '';   // MW.1052
      const kind = double ? (String(f.Form) === 'wye' ? 'wye2' : String(f.Form) === 'fixture' ? 'fix2' : 'tee2') : tapFace ? 'tap.' + tapFace : String(f.Kind || '');   // MW.1002: a double fitting is its own line
      const famName = kind === OEM_KIND ? String(f.Family || '') : '';
      // a fittings table's lengths (mm), rounded to a thousandth so equal ones make one row
      const mm = (v) => (v === undefined || v === null || v === '' ? null : Math.round(Number(v) * w.unitMm * 1000) / 1000);
      const fit = f.LengthSource ? { by: String(f.LengthSource), c: mm(f.CenterToEnd), cb: mm(f.BranchCenterToEnd), len: mm(f.Length), ...(double ? { cb2: mm(f.Branch2CenterToEnd) } : {}) } : null;
      bump(fits, [r.kind, r.system, kind, f.Size, f.AngleDegrees ?? '', famName, ...(fit ? [fit.by, fit.c, fit.cb, fit.len, ...(double ? [fit.cb2] : [])] : [])].join('|'), { kind: r.kind, system: r.system, what: kind, valve: !!VALVE_KINDS[kind] || kind === OEM_KIND, name: famName, size: String(f.Size || ''), angle: f.AngleDegrees ?? null, storey: so.get(id), ...(fit ? { fit } : {}) }, { id });
    }
  }
  return { pipes: [...pipes.values()], ducts: [...ducts.values()], fittings: [...fits.values()] };
}
