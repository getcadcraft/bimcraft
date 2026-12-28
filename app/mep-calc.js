/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mep-calc.js — the MEP calculations of 0.8 round 2 (session `mep_PART_2`) on the open model: EG.1 supply-pipe and duct sizing with pressure drop,
 * EG.2 cable tray / conduit routing and fill, EG.4 lighting from IES / LDT files. DOM-free: it reads the model through a ModelWriter (`w`), runs the
 * engines in mep/flow.js, mep/carrier.js and mep/photometry.js, and hands back results, Problems (mep/problems-mep.js) and, where a result proposes
 * a change, the op that applies it (ONE undo step: setRunSizes in mep-model.js). Sprinklers (EG.3) are the add-on in addons/sprinkler/.
 *
 *   calcPipes(w, { system, source?, wsfu?, curve?, extraLoads?, opts? })          → { ok, res, problems, proposals: [{ guid, size }], notes }
 *     curve: a key of mep/flow.js CURVES ('hunter-1940-valves', 'example') or { unit, points } typed from the code in force (#1992)
 *   calcDucts: on return / exhaust / outside air the root is the fan's or air handler's inlet and the grilles are the terminals (#1992)
 *   calcDucts(w, { system, source?, terminals?, opts? })                          → { ok, res, problems, proposals: [{ guid, w, h }], notes }
 *   calcCarriers(w, { cables, limits?, trayPct?, slack?, endsMm? })               → { ok, routes, fills, rows, problems, proposals }
 *   calcLighting(w, { rooms?, targets?, spacing?, height?, llf?, photometry? })   → { ok, areas: [{ name, res, checks }], problems, notes }
 *   carrierRun({ kind: 'tray' | 'conduit', storey, points, ... })                → a spec for mep-model.js placeRun
 *   setLoad / setPhotometry                                                       → ops writing `CadCraft_MepCalc` on an element
 * Settings are arguments; mep-calc-ui.js keeps them per person. Every default is labelled in the engine it comes from.
 */
import { readRuns, runVertices, sectionOf, worldOf, readFixturePorts, carrierOf, setRunSizes, setCalcProps, placeRun, ductForFlow, DUCT_SYSTEMS } from './mep-model.js';
import { readPorts } from './mep/ports.js';
import { sizesFor, pipeSize } from './mep/pipes.js';   // 0.9.1 #1499: every table and the model's own pipe specs (was the US tables only)
import { readEquipment } from './mep/equipment.js';
import { UNIT_KINDS, RETURN_SYSTEMS } from './mep/unit-air.js';   // MW.1247
import { readDuctCalc } from './mep-fan-model.js';
import { familyById } from './mep/oem-families.js';
import { graphFromRuns, buildTree, pathTo } from './mep/network.js';
import { inlineJoined, bridgeGraph } from './mep/place-inline.js';   // MW.1701: water and air pass through a unit cut into a run
import { analyzePipes, analyzeDucts, DEFAULT_WSFU, DEFAULT_CURVE, cleanCurve, PIPE_K, CURVES } from './mep/flow.js';
import { routeCables, pathOf, fillByRun, scheduleRows, scheduleCsv, conduitSize, CONDUIT_TYPES, FILL_DEFAULTS } from './mep/carrier.js';
import { parsePhotometry, computeGrid, checkTargets, DEFAULT_LLF } from './mep/photometry.js';
import { pipeProblems, ductProblems, carrierProblems, lightingProblems, lightingNote } from './mep/problems-mep.js';
import { storeyLoops } from './model-slabs.js';
import { ids } from './ifc-util.js';
import { sectionLoss } from './mep/sizing.js';
import { sizeGas, gasPreset, GAS_PRESETS, crFor } from './mep/gas.js';   // MW.452: fuel-gas sizing
import { ductSizeText, value as inUnit } from './mep-calc-units.js';   // MW.269: inch size marks and inch sizing steps in an inch project

export const CALC_PSET = 'CadCraft_MepCalc';
const IN = 25.4;
/** FX.891: the flattest duct a check will propose, long side over short side (4:1, the same limit the sizing table flags as `aspect`). */
export const MAX_ASPECT = 4;

// ------------------------------------------------------------------------------------------------ shared reading
function runsOfSystem(w, kind, system) {
  const cache = new Map();
  return readRuns(w).filter((r) => r.kind === kind && r.system === system).map((r) => {
    const sec = sectionOf(r);
    return sec ? { id: r.guid, r, sec, verts: runVertices(r).map(worldOf(w, r.storey, cache)), valves: r.valves || [] } : null;
  }).filter(Boolean);
}
const labelMap = (runs) => { const m = new Map(runs.map((x) => [x.id, x.sec.label + ' ' + x.r.system])); return (id) => m.get(id) || id; };
const portWorld = (w, cache, p) => (p.storey ? worldOf(w, p.storey, cache)(p.at) : p.at);
const calcProps = (w, id) => { try { return w.readPset(id, CALC_PSET) || {}; } catch { return {}; } };

// ------------------------------------------------------------------------------------------------ what a missing input holds back (MW.1231)
// Fields added to the notes only (guid, id, held); `key`, `vars` and every computed result stay as they are.
// held = run pieces on the path from the element's node to the source, plus one for the element itself.
const heldAt = (tree, graph, key) => { const n = graph.nodeOf[key]; return n == null ? 1 : pathTo(tree, n).length + 1; };
/**
 * Elements a check dropped before it built its graph (no airflow, no units, no gas input). Their path is counted on a second graph that
 * holds their points too, so the graph the check computes on is untouched. A cut that only ANOTHER dropped element makes is not counted.
 */
function heldDropped(runDefs, points, dropped, tol, graph) {
  if (!dropped.length) return;
  const side = graphFromRuns(runDefs, [...points, ...dropped.map((d, i) => ({ key: '~' + i, p: d.p }))], { tol });
  if (side.nodeOf.src == null) return;
  const tree = buildTree(side.segs, side.nodeOf.src);
  const degree = new Map();
  for (const s of side.segs) for (const n of [s.a, s.b]) degree.set(n, (degree.get(n) || 0) + 1);
  const at = new Map(side.nodes.map((n) => [n.id, n.p]));
  const real = (p) => graph.nodes.some((n) => Math.hypot(n.p[0] - p[0], n.p[1] - p[1], (n.p[2] || 0) - (p[2] || 0)) <= tol);
  dropped.forEach((d, i) => {
    const node = side.nodeOf['~' + i];
    if (node == null) { d.note.held = 1; return; }
    const path = pathTo(tree, node);
    let extra = 0;
    for (const id of path.slice(0, -1)) { const b = tree.segOf.get(id).b; if (degree.get(b) === 2 && !real(at.get(b))) extra++; }
    d.note.held = path.length - extra + 1;
  });
}

// ------------------------------------------------------------------------------------------------ EG.1 — supply pipes
export function calcPipes(w, o = {}) {
  const system = o.system || 'cw', notes = [];
  const runs = runsOfSystem(w, 'pipe', system);
  if (!runs.length) return { ok: false, key: 'calc.norun', notes };
  const cache = new Map(), wsfu = { ...DEFAULT_WSFU, ...(o.wsfu || {}) };
  // loads: fixtures' supply connectors (units by kind) and equipment typed with a flow (CadCraft_MepCalc FlowLps)
  const loads = [], points = [], dropped = [], owners = new Map();
  for (const q of readFixturePorts(w)) {
    if (q.domain !== 'pipe' || q.system !== system || q.flow !== 'in') continue;
    const p = worldOf(w, q.storey, cache)(q.p), fu = wsfu[q.fixture] ?? 0, typed = calcProps(w, q.owner);
    const lps = Number(typed.FlowLps) || 0, units = Number(typed.FixtureUnits) || fu;
    if (!(units > 0 || lps > 0)) { const note = { key: 'calc.nounits', vars: { fixture: q.fixture || '?' }, guid: w.guidOf(q.owner), id: q.owner, held: 1 }; notes.push(note); dropped.push({ note, p }); continue; }
    loads.push({ key: 'fx' + q.id, fu: units, lps, label: q.fixture || 'fixture' }); points.push({ key: 'fx' + q.id, p }); owners.set('fx' + q.id, q.owner);
  }
  const ports = readPorts(w);
  for (const p of ports) {
    if (p.role !== 'equipment' || p.kind !== 'pipe' || p.system !== system) continue;
    const typed = calcProps(w, p.owner);
    if ((p.flow === 'SINK') && Number(typed.FlowLps) > 0) { loads.push({ key: 'eq' + p.id, fu: 0, lps: Number(typed.FlowLps), label: p.name || 'equipment' }); points.push({ key: 'eq' + p.id, p: portWorld(w, cache, p) }); owners.set('eq' + p.id, p.owner); }
  }
  for (const x of o.extraLoads || []) { loads.push({ key: x.key, fu: x.fu || 0, lps: x.lps || 0, label: x.label || x.key }); points.push({ key: x.key, p: x.p }); }
  // the source: given, else an equipment port that makes this system, else the first end of the longest run (said in the notes)
  let src = o.source || null, srcOwner = null;
  // MW.1701: a unit with a run on both sides (a booster pump) passes the water on: it is the source only when nothing else is
  const passing = inlineJoined(w, (st) => worldOf(w, st, cache)), through = new Set(passing.map((u) => u.id));
  const makes = (x) => x.role === 'equipment' && x.kind === 'pipe' && x.system === system && (x.flow === 'SOURCE' || x.flow === 'SOURCEANDSINK');
  let guess = null;
  if (!src) { const p = ports.find((x) => makes(x) && !through.has(x.owner)); if (p) src = portWorld(w, cache, p); }
  if (!src) for (const u of passing) {   // the water comes in at the open far end of the run that feeds it
    if (!ports.some((x) => makes(x) && x.owner === u.id)) continue;
    const up = u.runs.find((r) => r.ends[1]?.eq === u.guid && !r.ends[0]), x = up && runs.find((r) => r.id === up.guid);
    if (x) { src = x.verts[0]; guess = { key: 'calc.sourceguess', guid: x.id, id: x.r.id, held: 0 }; notes.push(guess); break; }
  }
  if (!src) { const p = ports.find(makes); if (p) { src = portWorld(w, cache, p); srcOwner = p.owner; } }
  if (!src) { const longest = runs.reduce((m, x) => (x.verts.length > m.verts.length ? x : m), runs[0]); src = longest.verts[0]; guess = { key: 'calc.sourceguess', guid: longest.id, id: longest.r.id, held: 0 }; notes.push(guess); }
  points.push({ key: 'src', p: src });
  const graph = graphFromRuns(runs.map((x) => ({ id: x.id, verts: x.verts, valves: x.valves })), points, { tol: o.tol || 60 });
  bridgeGraph(graph, passing, o.tol || 60, srcOwner);
  if (graph.nodeOf.src == null) return { ok: false, key: 'calc.sourceoff', notes };
  heldDropped(runs.map((x) => ({ id: x.id, verts: x.verts, valves: x.valves })), points, dropped, o.tol || 60, graph);
  const attrs = {};
  for (const x of runs) {
    const sizes = sizesFor(x.r.mat, x.r.cls).map((key) => { const p = pipeSize(x.r.mat, x.r.cls, key); return p ? { key, idMm: p.id * IN } : null; }).filter(Boolean);
    attrs[x.id] = { mat: x.r.mat, idMm: x.sec.id, label: x.sec.label, sizes, epsMm: x.sec.p?.roughnessMm ?? null };   // 0.9.1: a spec's roughness → Darcy–Weisbach for that run
  }
  // 0.9.1: the loss table (mep/flow.js PIPE_K) has a coefficient for gate, ball, globe and check valves only; any other in-line
  // component (butterfly, balancing, control, strainer, a manufacturer's family) adds NO loss here, and the result says so
  const noLoss = [...new Set(runs.flatMap((x) => x.valves.map((v) => v.kind)).filter((k) => !(k in PIPE_K)))];
  if (noLoss.length) notes.push({ key: 'calc.inlinenoloss', vars: { kinds: noLoss.join(', ') } });
  const nodeLoads = loads.filter((l) => graph.nodeOf[l.key] != null).map((l) => ({ ...l, node: graph.nodeOf[l.key] }));
  for (const l of loads) if (graph.nodeOf[l.key] == null) { const id = owners.get(l.key); notes.push({ key: 'calc.loadoff', vars: { load: l.label }, guid: id ? w.guidOf(id) : null, id, held: 1 }); }
  // #1992: a curve by key (CURVES: 'hunter-1940-valves', 'example') or a typed table; the result names the one used, and says so when it is the example
  const curve = (typeof o.curve === 'string' ? CURVES[o.curve] : cleanCurve(o.curve)) || DEFAULT_CURVE;
  if (curve.example) notes.push({ key: 'calc.curveexample' });
  const res = analyzePipes({ graph, source: graph.nodeOf.src, loads: nodeLoads, runAttrs: attrs, curve, opts: o.opts || {} });
  if (guess) guess.held = res.segs.length;
  const lab = labelMap(runs);
  const problems = pipeProblems(res, { labelOf: lab, guidOf: (id) => id, imperial: !!o.imperial });
  const bigger = new Map();
  for (const s of res.segs) if (s.status === 'small' && s.need) { const cur = bigger.get(s.run); if (!cur || (s.needMm || 0) > cur.mm) bigger.set(s.run, { size: s.need, mm: s.needMm }); }
  // checked in the same pass as the ducts (FX.891): the velocity in the proposed pipe at the largest flow the run carries
  const flowOf = new Map();
  for (const s of res.segs) flowOf.set(s.run, Math.max(flowOf.get(s.run) || 0, s.flow || 0));
  const vmax = res.opts?.vmax ?? o.opts?.vmax ?? 2.4;
  const proposals = [...bigger].map(([guid, v]) => {
    const x = runs.find((r) => r.id === guid), p = x && pipeSize(x.r.mat, x.r.cls, v.size), Q = flowOf.get(guid) || 0;
    const V = p && Q > 0 ? Q / (Math.PI * (p.id * 0.0254) ** 2 / 4) : null;
    return { guid, size: v.size, check: { velocityMs: V == null ? null : Math.round(V * 100) / 100, ok: V == null ? null : V <= vmax + 1e-9 } };
  });
  return { ok: true, res, problems, proposals, notes, graph };
}

// ------------------------------------------------------------------------------------------------ EG.1 — ducts
export function calcDucts(w, o = {}) {
  const system = o.system || 'supply', notes = [];
  const runs = runsOfSystem(w, 'duct', system);
  if (!runs.length) return { ok: false, key: 'calc.norun', notes };
  const cache = new Map(), ports = readPorts(w), terminals = [], points = [], dropped = [], owners = new Map();
  // #1992: on a return, exhaust or outside-air system the air runs from the grilles TO the fan: the network's root is the fan's or air
  // handler's INLET (a SINK port) and the terminals are the grilles' necks (SOURCE). Supply is the other way round. An air terminal
  // (IfcAirTerminal; IFC2X3 IfcFlowTerminal) is never the root; ports of the root's own element (a fan's outlet) are not terminals.
  const toFan = DUCT_SYSTEMS[system] && system !== 'supply' && !DUCT_SYSTEMS[system].carrier;
  const rootFlow = toFan ? 'SINK' : 'SOURCE', termFlow = toFan ? 'SOURCE' : 'SINK';
  const isTerminal = (p) => /AIRTERMINAL|FLOWTERMINAL/.test(p.ownerClass || '');
  const mine = ports.filter((x) => x.role === 'equipment' && x.kind === 'duct' && x.system === system);
  let root = null;
  if (!o.source) root = mine.find((x) => !isTerminal(x) && x.flow === rootFlow) || mine.find((x) => !isTerminal(x) && x.flow === 'SOURCEANDSINK') || null;
  const passing = inlineJoined(w, (st) => worldOf(w, st, cache)), through = new Set(passing.map((u) => u.id));   // MW.1701
  for (const p of mine) {
    if (p === root || (root && p.owner === root.owner) || through.has(p.owner)) continue;
    if (!(isTerminal(p) || p.flow === termFlow)) continue;
    const lps = Number(calcProps(w, p.owner).AirflowLps) || 0;
    if (!(lps > 0)) { const note = { key: 'calc.noairflow', vars: { name: p.ownerGuid || p.name || 'terminal' }, guid: p.ownerGuid, id: p.owner, held: 1 }; notes.push(note); dropped.push({ note, p: portWorld(w, cache, p) }); continue; }
    terminals.push({ key: 't' + p.id, lps, label: p.ownerGuid || p.name }); points.push({ key: 't' + p.id, p: portWorld(w, cache, p) }); owners.set('t' + p.id, p);
  }
  for (const x of o.terminals || []) { terminals.push({ key: x.key, lps: x.lps, label: x.label || x.key }); points.push({ key: x.key, p: x.p }); }
  let src = o.source || null;
  if (!src && root) { src = portWorld(w, cache, root); notes.push({ key: 'calc.sourcefound', vars: { name: root.ownerGuid || root.name || '?', port: root.portName || root.name || '' } }); }
  let guess = null;
  if (!src) { src = runs[0].verts[0]; guess = { key: 'calc.sourceguess', guid: runs[0].id, id: runs[0].r.id, held: 0 }; notes.push(guess); }
  points.push({ key: 'src', p: src });
  // MW.1247: the runs' in-line parts (their losses are counted along the paths) and each terminal's own pressure
  const graph = graphFromRuns(runs.map((x) => ({ id: x.id, verts: x.verts, inline: x.valves.map((v, index) => ({ ...v, index, run: x.id })) })), points, { tol: o.tol || 80 });
  const ownPa = new Map(readEquipment(w).filter((e) => Number.isFinite(e.values.terminalPa)).map((e) => [e.id, e.values.terminalPa]));
  for (const t of terminals) { const p = owners.get(t.key); if (p && ownPa.has(p.owner)) t.termPa = ownPa.get(p.owner); }
  let dopts = o.opts || {};
  if (dopts.termDpPa === undefined && terminals.some((t) => t.termPa !== undefined)) dopts = { ...dopts, termDpPa: readDuctCalc(w, system, root?.ownerGuid || null).fan.termDpPa };
  bridgeGraph(graph, passing, o.tol || 80, root?.owner ?? null);
  if (graph.nodeOf.src == null) return { ok: false, key: 'calc.sourceoff', notes };
  heldDropped(runs.map((x) => ({ id: x.id, verts: x.verts })), points, dropped, o.tol || 80, graph);
  const attrs = {};
  for (const x of runs) attrs[x.id] = { shape: x.r.shape, wMm: x.sec.w, hMm: x.sec.h, label: ductSizeText(x.sec, !!o.imperial), mat: x.sec.flex ? 'flex' : 'galv' };
  const nodeTerms = terminals.filter((t) => graph.nodeOf[t.key] != null).map((t) => ({ ...t, node: graph.nodeOf[t.key] }));
  for (const t of terminals) if (graph.nodeOf[t.key] == null) { const p = owners.get(t.key); notes.push({ key: 'calc.loadoff', vars: { load: t.label }, guid: p?.ownerGuid || null, id: p?.owner, held: 1 }); }
  const res = analyzeDucts({ graph, source: graph.nodeOf.src, terminals: nodeTerms, runAttrs: attrs, opts: dopts });
  if (guess) guess.held = res.segs.length;
  for (const s of res.segs) for (const p of s.inline || []) if (p.noValue) {
    const x = runs.find((r) => r.id === p.run);
    notes.push({ key: 'calc.inlinenovalue', vars: { name: p.fam ? familyById(p.fam)?.name || p.fam : p.kind }, guid: p.run, id: x?.r.id, held: pathTo(res.tree, s.b).length + 1 });
  }
  const problems = ductProblems(res, { labelOf: labelMap(runs.map((x) => ({ ...x, sec: { ...x.sec, label: ductSizeText(x.sec, !!o.imperial) } }))), guidOf: (id) => id, imperial: !!o.imperial });
  // proposals: per run, the size its biggest flow needs by equal friction (round: the diameter; rect / oval: the width, the height kept)
  const byRun = new Map();
  for (const s of res.segs) if ((s.status === 'small' || s.status === 'fast') && s.flow > 0) byRun.set(s.run, Math.max(byRun.get(s.run) || 0, s.flow));
  const proposals = [];
  for (const [guid, Q] of byRun) {
    const x = runs.find((r) => r.id === guid), rate = res.opts.method === 'friction' ? res.opts.rate : roundRate(Q, res.opts.vmax);
    const imp = !!o.imperial;   // MW.269: an inch project is offered whole inch sizes (the same rate, in the units the sizing table steps in)
    const mm = (v) => (imp ? Math.round(v * 10) / 10 : Math.round(v));
    const round = x.r.shape === 'round', step = imp ? 2 * IN : 50, minSide = imp ? 4 * IN : 100;
    const q = inUnit('airflow', Q * 1000, imp), rt = inUnit('friction', rate, imp);
    const size = (hMm) => ductForFlow({ q, rate: rt, shape: x.r.shape, flex: !!x.sec.flex, h: round ? null : hMm, u: imp ? 'in' : 'mm' });
    // FX.891 (c): a proposal keeps a sensible shape. The fixed side of a rectangular or oval duct is moved, in the table's steps, to the nearest
    // height whose equal-friction width is no more than MAX_ASPECT times it (and no less than 1/MAX_ASPECT): never the 1550 x 100 of a narrow duct.
    let d = size(round ? null : x.sec.h);
    if (d && !round && Math.max(d.w, d.h) / Math.min(d.w, d.h) > MAX_ASPECT + 1e-9) {
      let best = null;
      for (let k = 1; k <= 80 && !best; k++) for (const hh of [x.sec.h + k * step, x.sec.h - k * step]) {
        if (hh < minSide) continue;
        const c = size(hh);
        if (c && Math.max(c.w, c.h) / Math.min(c.w, c.h) <= MAX_ASPECT + 1e-9) { best = c; break; }
      }
      if (best) d = best;
    }
    if (d) {
      const p = { guid, w: mm(d.w), h: round ? mm(d.w) : mm(d.h) };
      // checked in the same pass: velocity and friction at the proposed size for the flow it carries, and the shape
      const sl = sectionLoss({ q: Q * 1000, shape: x.r.shape, w: p.w, h: p.h, u: 'mm', mat: x.sec.flex ? 'flex' : 'galv' });
      const aspect = round ? 1 : Math.max(p.w, p.h) / Math.min(p.w, p.h);
      p.check = { velocityMs: Math.round(sl.V * 100) / 100, frictionPaPerM: Math.round(sl.rate * 1000) / 1000, aspect: Math.round(aspect * 10) / 10, ok: aspect <= MAX_ASPECT + 1e-9 && sl.V <= (res.opts.vmax || 25) + 1e-9 };
      proposals.push(p);
    }
  }
  // FX.1215: what the fan point, balancing and duct heat results (mep-fan-model.js) read from this check: the sections, the direction and the fan that holds the settings
  return { ok: true, res, problems, proposals, notes, graph, attrs, toFan: !!toFan, rootGuid: root?.ownerGuid || null, system };
}
/**
 * MW.1247: the model's units (air handlers, fans, terminal boxes), their scheduled airflow and what their runs reach: the input of
 * mep/unit-air.js unitAirflows(). The duct systems drawn are graphed as they are; terminals take the airflow typed on them.
 */
export function unitNetwork(w) {
  const eq = readEquipment(w), units = eq.filter((e) => UNIT_KINDS.includes(e.kind)), byId = new Map(units.map((e) => [e.id, e]));
  if (!units.length) return { units: [], systems: [] };
  const ports = readPorts(w).filter((p) => p.role === 'equipment' && p.kind === 'duct'), cache = new Map(), systems = [];
  for (const system of ['supply', ...RETURN_SYSTEMS]) {
    const runs = runsOfSystem(w, 'duct', system), mine = ports.filter((p) => p.system === system);
    if (!runs.length || !mine.length) continue;
    const graph = graphFromRuns(runs.map((x) => ({ id: x.id, verts: x.verts })), mine.map((p) => ({ key: 'p' + p.id, p: portWorld(w, cache, p) })), { tol: 80 });
    const terminals = mine.filter((p) => !byId.has(p.owner) && /AIRTERMINAL|FLOWTERMINAL/.test(p.ownerClass || '') && !/BOX/.test(p.ownerClass || ''))
      .map((p) => ({ node: graph.nodeOf['p' + p.id], lps: Number(calcProps(w, p.owner).AirflowLps) || 0, owner: p.owner, at: portWorld(w, cache, p) })).filter((t) => t.node != null);   // MW.1615: owner, place
    systems.push({ system, segs: graph.segs, terminals, ports: mine.filter((p) => byId.has(p.owner)).map((p) => ({ unit: p.owner, flow: p.flow, node: graph.nodeOf['p' + p.id] })) });
  }
  return { units: units.map((e) => ({ key: e.id, guid: e.guid, tag: e.tag, name: e.tag || e.guid.slice(-6), kind: e.kind, scheduled: e.values.scheduledFlow ?? null, ...(e.values.outdoorAir === undefined ? {} : { outdoorAir: e.values.outdoorAir }), ...(e.values.outdoorAirHeating === undefined ? {} : { outdoorAirHeating: e.values.outdoorAirHeating }) })), systems };
}
const roundRate = (Q, vmax) => { const D = Math.sqrt(4 * Q / (Math.PI * vmax)); return 0.02 * (1.204 / D) * vmax * vmax / 2 * 1.0 || 0.8; };   // f ≈ 0.02 at the velocity limit

// ------------------------------------------------------------------------------------------------ EG.2 — carriers
/** The spec for mep-model.js placeRun to draw a carrier run. A conduit's `size` is its trade size ('3/4'), its `type` 'emt' | 'pvc40'. */
export function carrierRun({ kind, storey, points, type = 'emt', size = '3/4', width = 300, depth = 100, label }) {
  if (kind === 'conduit') {
    const d = conduitSize(type, size);
    if (!d) throw Object.assign(new Error('mep.err.size'), { key: 'mep.err.size' });
    return { storey, kind: 'duct', system: 'conduit', shape: 'round', w: d.od, h: d.od, flow: 0, mat: type, size, slope: 0, points, valves: [], ends: [null, null] };
  }
  return { storey, kind: 'duct', system: 'tray', shape: 'rect', w: width, h: depth, flow: 0, mat: '', size: '', slope: 0, points, valves: [], ends: [null, null] };
}
export const placeCarrier = (spec) => placeRun(carrierRun(spec));

function endpointOf(w, text, cache) {
  const m = /^\s*(-?[\d.]+)\s*[,; ]\s*(-?[\d.]+)\s*[,; ]\s*(-?[\d.]+)\s*$/.exec(String(text));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
export function calcCarriers(w, o = {}) {
  const cache = new Map();
  const runs = readRuns(w).filter((r) => carrierOf(r)).map((r) => ({ r, sec: sectionOf(r), kind: carrierOf(r), verts: runVertices(r).map(worldOf(w, r.storey, cache)) })).filter((x) => x.sec);
  const cables = (o.cables || []).map((c) => ({ ...c }));
  if (!runs.length) return { ok: false, key: 'calc.nocarrier' };
  // equipment tags → world points (a cable end can be named by the tag of a piece of equipment, or typed as x,y,z in mm)
  const tags = new Map();
  for (const e of readEquipment(w)) if (e.tag && e.storey) tags.set(e.tag, worldOf(w, e.storey, cache)([e.x, e.y, e.z]));
  const points = [];
  for (const c of cables) for (const k of ['from', 'to']) { const p = endpointOf(w, c[k]) || o.points?.[c[k]] || tags.get(c[k]); if (p) points.push({ key: c[k], p }); }
  const graph = graphFromRuns(runs.map((x) => ({ id: x.r.guid, verts: x.verts })), points, { tol: o.tol || 150 });
  const routes = routeCables(graph, cables);
  const info = {};
  for (const x of runs) info[x.r.guid] = x.kind === 'conduit'
    ? { kind: 'conduit', type: CONDUIT_TYPES[x.r.mat] ? x.r.mat : 'emt', size: x.r.size, idMm: conduitSize(CONDUIT_TYPES[x.r.mat] ? x.r.mat : 'emt', x.r.size)?.id || 0, label: x.r.size + '"' }
    : { kind: 'tray', widthMm: x.sec.w, depthMm: x.sec.h, label: x.sec.label, mode: o.mode || 'area', maxPct: o.trayPct };
  const fills = fillByRun(cables, routes, info, { limits: o.limits || FILL_DEFAULTS.conduit, trayPct: o.trayPct ?? FILL_DEFAULTS.tray });
  const lab = new Map(runs.map((x) => [x.r.guid, x.sec.label + ' ' + x.r.system]));
  const problems = carrierProblems(fills, routes, { labelOf: (id) => lab.get(id) || id, guidOf: (id) => id });
  const rows = scheduleRows(cables, routes, { slack: o.slack, endsMm: o.endsMm });
  const proposals = fills.filter((f) => !f.fill.ok && f.kind === 'conduit' && f.bigger).map((f) => ({ guid: f.run, size: f.bigger.size }));
  // each routed cable's path: its own ends, the runs it passes and where it turns
  const at = Object.fromEntries(points.map((p) => [p.key, p.p]));
  const paths = new Map(cables.map((c) => [c.tag, pathOf(graph, routes.get(c.tag), { from: at[c.from], to: at[c.to], fromKey: c.from })]));
  const runKind = new Map(runs.map((x) => [x.r.guid, { kind: x.kind, label: info[x.r.guid].label }]));
  return { ok: true, routes, fills, rows, csv: scheduleCsv(rows), problems, proposals, graph, paths, runKind };
}

// ------------------------------------------------------------------------------------------------ EG.4 — lighting
/** Luminaires: every IfcLightFixture (IFC2X3: flow terminal or lamp) with a photometric file in its CadCraft_MepCalc set (Photometry = the IES / LDT text, PhotoName). */
export function readLuminaires(w, parsed = new Map()) {
  const out = [], issues = [], cache = new Map();
  // IfcLightFixture (IFC4); IFC2X3 has none, so a flow terminal or lamp that carries a photometric file counts as one
  const list = [];
  for (const c of ['IFCLIGHTFIXTURE', 'IFCFLOWTERMINAL', 'IFCLAMP']) { let l = []; try { l = ids(w.api, w.mid, c); } catch { continue; } for (const id of l) if (c === 'IFCLIGHTFIXTURE' || calcProps(w, id).Photometry) list.push(id); }
  const so = w.storeyOf();
  for (const id of list) {
    const ps = calcProps(w, id), text = ps.Photometry;
    const guid = w.guidOf(id);
    if (!text) { issues.push({ key: 'light.nofile', guid }); continue; }
    let ph = parsed.get(text);
    if (!ph) { ph = parsePhotometry(String(text), String(ps.PhotoName || '')); parsed.set(text, ph); }
    if (!ph.ok) { issues.push({ key: ph.key, guid }); continue; }
    const storey = so.get(id), st = storey ? w.api.GetLine(w.mid, storey, false) : null;
    if (!st?.ObjectPlacement) continue;
    const M = w.relMatrix(st.ObjectPlacement.value, w.api.GetLine(w.mid, id, false).ObjectPlacement.value);
    // 0.12 FX.481: a light the Electrical tool placed sits at its level's floor in the file and carries its height in CadCraft_Electrical.MountingHeight (res-elec.js): it shines from that height
    let up = 0;
    try { const mh = Number(w.readPset(id, 'CadCraft_Electrical')?.MountingHeight) * w.unitMm; if (mh > 0 && Math.abs(M[14]) < 1) up = mh; } catch { up = 0; }
    const toWorld = worldOf(w, storey, cache), p = toWorld([M[12], M[13], M[14] + up]);
    out.push({ id: guid, storey, photo: ph.photo, p, rot: Math.atan2(M[1], M[0]) * 180 / Math.PI, scale: Number(ps.FluxFactor) > 0 ? Number(ps.FluxFactor) : 1 });
  }
  return { luminaires: out, issues };
}
export function roomsOf(w) {
  const out = [], cache = new Map();
  let levels = [];
  try { levels = ids(w.api, w.mid, 'IFCBUILDINGSTOREY'); } catch { return out; }
  for (const st of levels) {
    let loops = null;
    try { loops = storeyLoops(w, st); } catch { continue; }
    (loops.rooms || []).forEach((r, i) => {
      const toWorld = worldOf(w, st, cache), poly = (r.poly || []).map((p) => toWorld([p[0], p[1], 0]));
      if (poly.length >= 3) out.push({ storey: st, name: r.name || 'Room ' + (out.length + 1), poly: poly.map((p) => [p[0], p[1]]), z: poly[0][2] });
    });
  }
  return out;
}
export function calcLighting(w, o = {}) {
  const { luminaires, issues } = readLuminaires(w);
  const notes = issues.map((i) => ({ key: i.key, vars: { guid: i.guid } }));
  if (!luminaires.length) return { ok: false, key: 'calc.noluminaire', notes };
  const rooms = o.rooms || roomsOf(w);
  if (!rooms.length) return { ok: false, key: 'calc.noroom', notes };
  const areas = [], problems = [];
  for (const r of rooms) {
    const height = (r.z || 0) + (o.height ?? 800);
    const inRoom = luminaires.filter((L) => L.storey === r.storey || r.storey == null);
    const res = computeGrid({ luminaires: inRoom, polygon: r.poly, spacing: o.spacing || 500, height, margin: o.margin || 0, llf: o.llf ?? DEFAULT_LLF.value });
    const checks = checkTargets(res, o.targets || {});
    areas.push({ name: r.name, res, checks, luminaires: inRoom.length });
    problems.push(...lightingProblems(r.name, res, checks, { id: r.name }));
  }
  problems.push(lightingNote());
  if ((o.llf ?? DEFAULT_LLF.value) === DEFAULT_LLF.value) notes.push({ key: 'calc.llfdefault' });
  return { ok: true, areas, problems, notes };
}

// ------------------------------------------------------------------------------------------------ MW.452 — fuel-gas pipes
const pointAlong = (verts, s) => {
  let acc = 0;
  for (let i = 0; i + 1 < verts.length; i++) {
    const a = verts[i], b = verts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0));
    if (s <= acc + L || i + 2 === verts.length) { const u = L > 0 ? Math.max(0, Math.min(1, (s - acc) / L)) : 0; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * u]; }
    acc += L;
  }
  return verts[0];
};
/**
 * Gas pipes (MW.452): loads (CadCraft_MepCalc GasInputKw + MinInletKpa on an appliance, DeliveryKpa on a meter or tank), regulators (an in-line `regulator`
 * on a gas run with its outlet kPa), zones behind each, sizes by the longest length (mep/gas.js has the equations). Pressures are kPa gauge, inputs kW.
 *   o: { source?: [x,y,z] mm, sourceKpa, extraLoads?: [{ key, kw, minKpa, p, label }], gas: { key | rd, hv }, fitPct, lowDropKpa, highDropPct, words?(key, vars), minKpa (default least inlet) }
 */
export function calcGas(w, o = {}) {
  const notes = [], system = 'gas', words = o.words || ((k) => k);
  const runs = runsOfSystem(w, 'pipe', system);
  if (!runs.length) return { ok: false, key: 'calc.norun', notes };
  const cache = new Map(), ports = readPorts(w), points = [], apps = [], regs = [], dropped = [], regNotes = [];
  const tags = new Map(); try { for (const e of readEquipment(w)) tags.set(e.guid, e.tag || e.kind); } catch { /* no equipment */ }
  for (const p of ports) {
    if (p.role !== 'equipment' || p.kind !== 'pipe' || p.system !== system || p.flow !== 'SINK') continue;
    const typed = calcProps(w, p.owner), kw = Number(typed.GasInputKw) || 0;
    if (apps.some((a) => a.owner === p.owner)) continue;
    const label = tags.get(p.ownerGuid) || p.ownerGuid || p.name || 'appliance';
    if (!(kw > 0)) { const note = { key: 'calc.gasnoinput', vars: { name: label }, guid: p.ownerGuid, id: p.owner, held: 1 }; notes.push(note); dropped.push({ note, p: portWorld(w, cache, p) }); continue; }
    apps.push({ key: 'ap' + p.id, owner: p.owner, kw, minKpa: Number(typed.MinInletKpa) || o.minKpa || 0, label }); points.push({ key: 'ap' + p.id, p: portWorld(w, cache, p) });
  }
  for (const q of readFixturePorts(w)) {   // a fixture with a gas connector
    if (q.domain !== 'pipe' || q.system !== system || q.flow !== 'in' || apps.some((a) => a.owner === q.owner)) continue;
    const typed = calcProps(w, q.owner), kw = Number(typed.GasInputKw) || 0;
    if (!(kw > 0)) { const note = { key: 'calc.gasnoinput', vars: { name: q.fixture || 'fixture' }, guid: w.guidOf(q.owner), id: q.owner, held: 1 }; notes.push(note); dropped.push({ note, p: worldOf(w, q.storey, cache)(q.p) }); continue; }
    apps.push({ key: 'fx' + q.id, owner: q.owner, kw, minKpa: Number(typed.MinInletKpa) || o.minKpa || 0, label: q.fixture || 'fixture' }); points.push({ key: 'fx' + q.id, p: worldOf(w, q.storey, cache)(q.p) });
  }
  for (const x of o.extraLoads || []) { apps.push({ key: x.key, kw: x.kw, minKpa: x.minKpa || 0, label: x.label || x.key }); points.push({ key: x.key, p: x.p }); }
  // regulators: in-line on a gas run, a point on the run so the network is cut there
  let ri = 0;
  for (const x of runs) for (const v of x.valves) {
    if (v.kind !== 'regulator') continue;
    const kpa = Number(v.kpa) || 0, key = 'rg' + (ri++);
    regs.push({ key, kpa, label: x.sec.label + ' #' + ri, run: x.id }); points.push({ key, p: pointAlong(x.verts, v.s) });
    if (!(kpa > 0)) { const note = { key: 'calc.gasregnokpa', vars: { name: x.sec.label }, guid: x.id, id: x.r.id, held: 1 }; notes.push(note); regNotes.push({ note, key }); }
  }
  // the source: given, else a meter or tank (equipment, gas port that sends) with its DeliveryKpa, else the first end of the longest run
  let src = o.source || null, sourceKpa = Number(o.sourceKpa) || 0;
  if (!src) {
    const p = ports.find((x) => x.role === 'equipment' && x.kind === 'pipe' && x.system === system && (x.flow === 'SOURCE' || x.flow === 'SOURCEANDSINK'));
    if (p) { src = portWorld(w, cache, p); const d = Number(calcProps(w, p.owner).DeliveryKpa) || 0; if (d > 0) sourceKpa = d; notes.push({ key: 'calc.sourcefound', vars: { name: tags.get(p.ownerGuid) || p.ownerGuid || '?', port: p.portName || p.name || '' } }); }
  }
  let guess = null;
  if (!src) { const longest = runs.reduce((m, x) => (x.verts.length > m.verts.length ? x : m), runs[0]); src = longest.verts[0]; guess = { key: 'calc.sourceguess', guid: longest.id, id: longest.r.id, held: 0 }; notes.push(guess); }
  if (!(sourceKpa > 0)) return { ok: false, key: 'calc.gasnopressure', notes };
  points.push({ key: 'src', p: src });
  const graph = graphFromRuns(runs.map((x) => ({ id: x.id, verts: x.verts, valves: x.valves })), points, { tol: o.tol || 60 });
  if (graph.nodeOf.src == null) return { ok: false, key: 'calc.sourceoff', notes };
  heldDropped(runs.map((x) => ({ id: x.id, verts: x.verts, valves: x.valves })), points, dropped, o.tol || 60, graph);
  if (regNotes.length) { const tree = buildTree(graph.segs, graph.nodeOf.src); for (const r of regNotes) r.note.held = heldAt(tree, graph, r.key); }
  const attrs = {};
  for (const x of runs) {
    const minNps = o.minNps ?? 0.5;   // fuel-gas pipe starts at NPS 1/2 (setting); a smaller tube is never proposed
    const sizes = sizesFor(x.r.mat, x.r.cls).map((key) => { const q = pipeSize(x.r.mat, x.r.cls, key); return q && !(q.nps < minNps - 1e-9) ? { key, idMm: q.id * IN } : null; }).filter(Boolean);
    attrs[x.id] = { mat: x.r.mat, sizes, label: x.sec.label, current: x.r.size };
  }
  const gas = o.gas?.key && GAS_PRESETS[o.gas.key] && o.gas.rd === undefined ? gasPreset(o.gas.key) : { rd: Number(o.gas?.rd) || GAS_PRESETS.natural.rd, hv: Number(o.gas?.hv) || GAS_PRESETS.natural.hv };
  if (!(gas.cr > 0)) gas.cr = crFor(gas.rd);
  if (Math.abs(gas.rd - 0.6) > 1e-9 && Math.abs(gas.rd - 1.52) > 1e-9) notes.push({ key: 'calc.gascrinterp', vars: { rd: gas.rd } });
  const nodeOf = (list) => list.map((a) => ({ ...a, node: graph.nodeOf[a.key] ?? null }));
  const res = sizeGas({ graph, source: graph.nodeOf.src, sourceKpa, appliances: nodeOf(apps), regulators: nodeOf(regs), runAttrs: attrs, opts: { fitPct: o.fitPct ?? 20, gas, lowDropKpa: o.lowDropKpa, highDropPct: o.highDropPct } });
  if (guess) guess.held = res.segs.length;
  const lab = labelMap(runs);
  const P = (code, severity, key, vars, about) => ({ code: 'gas.' + code, severity, part: '', msg: { key, vars }, text: words(key, vars), about: (about || []).map((id) => ({ kind: 'run', id: String(id), label: lab(id) })), source: { name: 'bimcraft.mep.gas' } });
  const kp = (v) => Math.round(v * 1000) / 1000, problems = [];
  for (const pr of res.problems) {
    const v = { name: pr.label || pr.key || '', run: pr.run ? lab(pr.run) : '', zone: pr.zone, have: kp(pr.have ?? 0), want: kp(pr.want ?? 0), kpa: kp(pr.kpa ?? 0), need: kp(pr.need ?? 0) };
    const code = pr.code.replace(/^gas\./, '');
    problems.push(P(code, ['loop', 'nosource', 'off', 'regoff', 'unreached', 'noload', 'reginlow', 'low', 'nodrop', 'nopressure'].includes(code) ? 'warning' : 'error', 'mepc.gas.p.' + code, v, pr.run ? [pr.run] : []));
  }
  problems.push(P('note', 'note', 'mepc.gas.p.note', {}, []));
  const zoneOfRun = new Map();
  for (const sg of res.segs) { (zoneOfRun.get(sg.run) || zoneOfRun.set(sg.run, []).get(sg.run)); if (!zoneOfRun.get(sg.run).includes(sg.zone)) zoneOfRun.get(sg.run).push(sg.zone); }
  // where along each run the zone changes (mm from its first point): [{ s0, s1, zone }], for colouring a run's parts by zone
  const runRanges = new Map(), zoneBySeg = new Map(res.segs.map((r2) => [r2.id, r2.zone]));
  for (const sg of graph.segs) {
    const list = runRanges.get(sg.run) || runRanges.set(sg.run, []).get(sg.run), s0 = list.length ? list[list.length - 1].s1 : 0;
    list.push({ s0, s1: s0 + sg.length * 1000, zone: zoneBySeg.has(sg.id) ? zoneBySeg.get(sg.id) : null, k: Number(String(sg.id).split(':').pop()) });
  }
  for (const list of runRanges.values()) list.sort((a, b) => a.k - b.k);
  for (const list of runRanges.values()) { let acc = 0; for (const x of list) { const L = x.s1 - x.s0; x.s0 = acc; x.s1 = acc + L; acc += L; } }
  return { ok: true, res, problems, proposals: res.proposals, notes, graph, zoneOfRun, runRanges, gas, sourceKpa };
}

/** The gas settings of this session, shared by the Gas tab and the sheet table (mep-ui.js): what a person typed last. kPa, kW, MJ/m³. */
export const gasSettings = { sourceKpa: 14, gas: 'natural', rd: GAS_PRESETS.natural.rd, hv: GAS_PRESETS.natural.hv, fitPct: 20, lowDropKpa: 0.125, highDropPct: 10 };
/** What the Gas tab lists to edit: appliances (equipment or fixtures with a gas connector) with input and least inlet pressure, sources (a gas meter or tank's outlet) with delivery pressure, regulators on runs. */
export function gasInventory(w) {
  const out = { appliances: [], sources: [], regulators: [] };
  const ports = readPorts(w), tags = new Map();
  try { for (const e of readEquipment(w)) tags.set(e.guid, e.tag || e.kind); } catch { /* no equipment */ }
  const seen = new Set();
  for (const p of ports) {
    if (p.role !== 'equipment' || p.kind !== 'pipe' || p.system !== 'gas' || seen.has(p.owner + p.flow)) continue;
    seen.add(p.owner + p.flow);
    const typed = calcProps(w, p.owner), row = { guid: p.ownerGuid, label: tags.get(p.ownerGuid) || p.ownerGuid || p.name || '?' };
    if (p.flow === 'SINK') out.appliances.push({ ...row, kw: Number(typed.GasInputKw) || 0, minKpa: Number(typed.MinInletKpa) || 0 });
    else if (p.flow === 'SOURCE' || p.flow === 'SOURCEANDSINK') out.sources.push({ ...row, kpa: Number(typed.DeliveryKpa) || 0 });
  }
  for (const q of readFixturePorts(w)) {
    if (q.domain !== 'pipe' || q.system !== 'gas' || q.flow !== 'in') continue;
    const typed = calcProps(w, q.owner), g = w.guidOf(q.owner);
    if (out.appliances.some((a) => a.guid === g)) continue;
    out.appliances.push({ guid: g, label: q.fixture || g, kw: Number(typed.GasInputKw) || 0, minKpa: Number(typed.MinInletKpa) || 0 });
  }
  for (const r of readRuns(w)) if (r.kind === 'pipe' && r.system === 'gas') r.valves.forEach((v, i) => { if (v.kind === 'regulator') out.regulators.push({ run: r.guid, index: i, kpa: Number(v.kpa) || 0, label: sectionOf(r)?.label || r.size }); });
  return out;
}
/** A zone's number per run, for colouring: run guid → the first zone it starts in (a run through a regulator is drawn in the zone it starts in). */
export const gasZoneAt = (r, run, s) => { const l = r.runRanges?.get(run); if (!l || !l.length) return null; const hit = l.find((x) => s >= x.s0 - 1e-6 && s <= x.s1 + 1e-6) || l[l.length - 1]; return hit.zone; };

// ------------------------------------------------------------------------------------------------ writing
/** Typed loads on an element: { flowLps, fixtureUnits, airflowLps } → ONE undo step. */
export function setLoad(guid, v) {
  const rows = [];
  if (v.flowLps !== undefined) rows.push(['FlowLps', 'IFCREAL', Math.max(0, Number(v.flowLps) || 0)]);
  if (v.fixtureUnits !== undefined) rows.push(['FixtureUnits', 'IFCREAL', Math.max(0, Number(v.fixtureUnits) || 0)]);
  if (v.airflowLps !== undefined) rows.push(['AirflowLps', 'IFCREAL', Math.max(0, Number(v.airflowLps) || 0)]);
  if (v.gasInputKw !== undefined) rows.push(['GasInputKw', 'IFCREAL', Math.max(0, Number(v.gasInputKw) || 0)]);   // MW.452: an appliance's gas input (kW) and least inlet pressure (kPa); a meter's or tank's delivery pressure (kPa)
  if (v.minInletKpa !== undefined) rows.push(['MinInletKpa', 'IFCREAL', Math.max(0, Number(v.minInletKpa) || 0)]);
  if (v.deliveryKpa !== undefined) rows.push(['DeliveryKpa', 'IFCREAL', Math.max(0, Number(v.deliveryKpa) || 0)]);
  return setCalcProps(guid, rows);
}
/** A luminaire's photometric file (the IES / LDT text, kept in the file with the element) — refuses what does not parse. */
export function setPhotometry(guid, name, text) {
  const p = parsePhotometry(text, name);
  if (!p.ok) throw Object.assign(new Error(p.key), { key: p.key });
  if (String(text).length > 400000) throw Object.assign(new Error('photo.big'), { key: 'photo.big' });
  return setCalcProps(guid, [['PhotoName', 'IFCLABEL', String(name || p.photo.name || '').slice(0, 120)], ['Photometry', 'IFCTEXT', String(text)]]);
}
/** The change that applies a result's proposals (pipes: size names; ducts: widths and heights in mm; conduits: trade sizes). */
export const applyProposals = (proposals) => setRunSizes(proposals);
export { DEFAULT_WSFU, DEFAULT_CURVE, CURVES, GAS_PRESETS };
