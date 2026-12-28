#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1587 heating and chilled water pipes sized from the loads: node tools/bimcraft-test/hydronic-test.mjs */
const D = new URL('../../public_html/assets/apps/bimcraft/dev/', import.meta.url);
globalThis.document ??= { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
const H = await import(new URL('mep/hydronic.js', D));
const F = await import(new URL('mep/flow.js', D));
let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) pass++; else { fail++; console.log('FAIL ' + n + ' ' + d); } };
const near = (a, b, pct = 0.5) => Math.abs(a - b) <= Math.abs(b) * pct / 100 + 1e-9;

// ---------------------------------------------------------------- water
const w60 = H.waterAt(60);
ok(near(w60.rho, 983.2, 0.01) && near(w60.cp, 4185, 0.01) && near(w60.nu, 4.74e-7, 0.5), 'water at 60 C', JSON.stringify(w60));
ok(near(H.waterAt(65).rho, (983.2 + 977.76) / 2, 0.001), 'linear between points');

// ---------------------------------------------------------------- hand-worked tree: a boiler, radiators of 1, 2 and 3 kW
const SIZES = [['1/4', 9.2], ['3/8', 12.5], ['1/2', 15.8], ['3/4', 20.9], ['1', 26.6], ['1-1/4', 35.1], ['1-1/2', 40.9], ['2', 52.5], ['2-1/2', 62.7]].map(([key, idMm]) => ({ key, idMm, epsMm: null }));
const run = (id, leg, verts) => ({ id, leg, verts, sizes: SIZES, size: '1/2', label: '1/2', mat: 'steel' });
const RAD = [3000, 6000, 9000], KW = [1000, 2000, 3000], FAR = (i) => (i === 2 ? 5000 : 1000);
function house({ legs = true, output = KW } = {}) {
  const runs = [run('fm', 'flow', [[0, 0, 0], [9000, 0, 0]]), ...RAD.map((x, i) => run('f' + i, 'flow', [[x, 0, 0], [x, FAR(i), 0]])),
    run('rm', 'return', [[0, -500, 0], [9500, -500, 0]]), ...RAD.map((x, i) => run('r' + i, 'return', [[x + 500, -500, 0], [x + 500, FAR(i), 0]]))];
  const pieces = [{ id: 'B', key: 'B', name: 'Boiler', role: 'source', sourceW: 10000, dpKpa: 20, ports: [{ name: 'supply', side: 'flow', p: [0, 0, 0] }, { name: 'return', side: 'return', p: [0, -500, 0] }] },
    ...RAD.map((x, i) => ({ id: 'R' + i, key: 'R' + i, name: 'Rad ' + (i + 1), role: 'terminal', outputW: output[i], from: 'typed', dpKpa: 2, valveKpa: 5,
      ports: [{ name: 'flow', side: 'flow', p: [x, FAR(i), 0] }, { name: 'return', side: 'return', p: [x + 500, FAR(i), 0] }] }))];
  return { runs: legs ? runs : runs.map((r) => ({ ...r, leg: '' })), pieces };
}
const res = H.solveHydronic({ system: 'hhw', ...house() });
ok(res.ok, 'solved', JSON.stringify(res.notes) + res.key);
const water = H.waterAt(60), q = (w) => w / (water.cp * water.rho * 20) * 1000;   // l/s
ok(res.circuits.every((c) => near(c.lps, q(c.outputW))), 'each radiator\'s flow is output / (cp x density x dT)');
ok(near(res.circuits.find((c) => c.id === 'R0').lps, 1000 / (4185 * 983.2 * 20) * 1000), 'the 1 kW flow by hand', res.circuits.map((c) => c.lps).join());
const main = res.pipes.find((p) => p.run === 'fm' && p.leg === 'flow'), rmain = res.pipes.find((p) => p.run === 'rm');
ok(near(main.flowLps, q(6000)) && near(rmain.flowLps, q(6000)), 'the mains carry 6 kW\'s flow', main.flowLps + ' ' + rmain.flowLps);
// both limits, checked by computing back
for (const p of res.pipes) {
  const z = SIZES.find((s) => s.key === p.proposed), D = z.idMm / 1000, V = p.flowLps / 1000 / (Math.PI * D * D / 4);
  const rate = F.darcyWater(p.flowLps / 1000, D, 0.045 / 1000, water);
  ok(V <= (z.idMm <= 53 ? 1.0 : 1.5) + 1e-9 && rate <= 300 + 1e-9 && near(p.V, V) && near(p.rate, rate), 'limits held on ' + p.run, V + ' ' + rate);
  const i = SIZES.indexOf(z);
  if (i > 0) { const d = SIZES[i - 1].idMm / 1000; ok(p.flowLps / 1000 / (Math.PI * d * d / 4) > 1.0 || F.darcyWater(p.flowLps / 1000, d, 0.000045, water) > 300, 'one size smaller breaks a limit on ' + p.run); }
}
// the index run by hand: boiler 20 + radiator 2 + valve 5 + pipes (friction x length + K rho V2/2)
const prop = (run) => SIZES.find((s) => s.key === res.pipes.find((p) => p.run === run).proposed);
const seg = (kw, run, len, K) => { const z = prop(run), D = z.idMm / 1000, Q = q(kw) / 1000, V = Q / (Math.PI * D * D / 4); return F.darcyWater(Q, D, 0.000045, water) * len + K * water.rho * V * V / 2; };
// the flow main is cut at x = 3000 and 6000: pieces carry 6, 5, 3 kW; after a tee the biggest child is the run (0.6), the other a branch (1.8)
const pmain = (kw, len, K) => seg(kw, 'fm', len, K);
const flow3 = pmain(6000, 3, 0) + pmain(5000, 3, 0.6) + pmain(3000, 3, 0.6) + seg(3000, 'f2', 5, 0);
// return from radiator 3: branch 1.5 m up to the tee, then the main back: 9.5..6.5..3.5..0
const ret3 = seg(3000, 'r2', 5.5, 0) + seg(6000, 'rm', 3.5, 0) + seg(5000, 'rm', 3, 0.6) + seg(3000, 'rm', 3, 0.6);
// the flow main's last piece and branch f2 meet at x = 9000 (no tee); bends none (straight runs)
const hand3 = (flow3 + ret3) / 1000 + 20 + 2 + 5;
const idx = res.circuits.find((c) => c.index);
ok(idx.id === 'R2', 'the farthest, largest radiator is the index run', idx.id + ' ' + res.circuits.map((c) => c.totalKpa.toFixed(2)));
ok(near(idx.totalKpa, hand3, 1), 'index run equals the hand sum within 1 %', idx.totalKpa + ' vs ' + hand3);
ok(near(res.pump.headKpa, idx.totalKpa * 1.1) && near(res.pump.lps, q(6000)), 'pump head is index plus 10 %, flow the total');
ok(res.balancing.length === 2 && res.balancing.every((b) => { const c = res.circuits.find((x) => x.id === b.id); return near(b.surplusKpa, idx.totalKpa - c.totalKpa, 0.01) && b.surplusKpa > 0; }), 'balancing surplus = index - own');
ok(!res.notes.some((n) => n.key === 'hyd.note.sourcesmall'), '10 kW boiler covers 6 kW');
const small = house(); small.pieces[0].sourceW = 4000;
ok(H.solveHydronic({ system: 'hhw', ...small }).notes.some((n) => n.key === 'hyd.note.sourcesmall'), 'a small boiler is noted');

// 6 kW on radiator 1: its branch grows
const big = H.solveHydronic({ system: 'hhw', ...house({ output: [6000, 2000, 3000] }) });
const idm = (r, id) => SIZES.find((s) => s.key === r.pipes.find((p) => p.run === id).proposed).idMm;
ok(idm(big, 'f0') > idm(res, 'f0'), 'a 6 kW radiator\'s branch grows', idm(res, 'f0') + ' -> ' + idm(big, 'f0'));
// 70/60: flows double
const hot = H.solveHydronic({ system: 'hhw', ...house(), settings: { ret: 60 } });
ok(near(hot.pump.lps / res.pump.lps, 2 * (4185 * 983.2) / (H.waterAt(65).cp * H.waterAt(65).rho), 0.01) && near(hot.pump.lps / res.pump.lps, 2, 1), '70/60 doubles the flow', hot.pump.lps / res.pump.lps);
ok(res.pipes.every((p) => idm(hot, p.run) >= idm(res, p.run)) && res.pipes.some((p) => idm(hot, p.run) > idm(res, p.run)), 'and sizes grow');

// legs worked out from the source and the terminals
const bare = H.solveHydronic({ system: 'hhw', ...house({ legs: false }) });
ok(bare.ok && !bare.undecided.length && bare.guessed.length === 8 && near(bare.pump.headKpa, res.pump.headKpa, 0.01), 'unset legs are worked out from the ports', JSON.stringify(bare.undecided));
const stray = house({ legs: false }); stray.runs.push(run('lone', '', [[20000, 0, 0], [21000, 0, 0]]));
const st = H.solveHydronic({ system: 'hhw', ...stray });
ok(st.undecided.length === 1 && st.undecided[0].id === 'lone' && st.undecided[0].why === 'none', 'a run nothing reaches is listed to be set');
const bridge = house({ legs: false }); bridge.runs.push(run('br', '', [[1000, 0, 0], [1000, -500, 0]]));
const bd = H.solveHydronic({ system: 'hhw', ...bridge });
ok(bd.undecided.some((u) => u.id === 'br' && u.why === 'both'), 'a run joining the two legs is undecided', JSON.stringify(bd.undecided));

// a pump in the flow pipe: the two halves are one network
const pumped = house(); pumped.runs[0] = run('fm', 'flow', [[500, 0, 0], [9000, 0, 0]]); pumped.runs.push(run('fp', 'flow', [[0, 0, 0], [300, 0, 0]]));
pumped.pieces.push({ id: 'P', name: 'Pump', role: 'pass', ports: [{ name: 'in', side: 'both', p: [300, 0, 0] }, { name: 'out', side: 'both', p: [500, 0, 0] }] });
const pu = H.solveHydronic({ system: 'hhw', ...pumped });
ok(pu.ok && pu.circuits.length === 3 && near(pu.pump.lps, res.pump.lps), 'a pump in the line joins both sides', JSON.stringify(pu.notes));

// a ring is reported, not sized
const ring = house(); ring.runs.push(run('ring', 'flow', [[0, 0, 0], [0, 2000, 0], [6000, 2000, 0], [6000, 1000, 0]]));
const rr = H.solveHydronic({ system: 'hhw', ...ring });
ok(!rr.ok && rr.key === 'hyd.err.ring' && rr.ring.leg === 'flow' && rr.ring.runs.includes('ring') && !rr.pipes.length && !rr.pump, 'a ring is named and not sized', JSON.stringify(rr.ring));

// chilled: a 5 kW fan coil at 6/12
const chw = H.solveHydronic({ system: 'chw', runs: [run('a', 'flow', [[0, 0, 0], [5000, 0, 0]]), run('b', 'return', [[0, 500, 0], [5000, 500, 0]])],
  pieces: [{ id: 'C', name: 'Chiller', role: 'source', dpKpa: 20, sourceW: 100000, ports: [{ side: 'flow', p: [0, 0, 0] }, { side: 'return', p: [0, 500, 0] }] },
    { id: 'F', name: 'FCU', role: 'terminal', outputW: 5000, from: 'typed', dpKpa: 20, valveKpa: 0, ports: [{ side: 'flow', p: [5000, 0, 0] }, { side: 'return', p: [5000, 500, 0] }] }] });
ok(chw.ok && near(chw.pump.lps, 5000 / (H.waterAt(9).cp * H.waterAt(9).rho * 6) * 1000), 'chilled: flow of a 5 kW fan coil at 6/12', chw.pump?.lps);
ok(H.solveHydronic({ system: 'chw', runs: chw.pipes, pieces: [], settings: { supply: 12, ret: 6 } }).key === 'hyd.err.temps', 'temperatures the wrong way round are refused');

// ---------------------------------------------------------------- on a model: rooms, outputs, IFC, apply, undo
const HM = await import(new URL('mep/hydronic-model.js', D));
const M = await import(new URL('mep-model.js', D));
const EQ = await import(new URL('mep/equipment.js', D));
await import(new URL('mep/equip-more.js', D)); await import(new URL('mep/hvac.js', D));
const { readPorts } = await import(new URL('mep/ports.js', D));
const WebIFC = await import(new URL('ifc/api.js', D));
const { IfcModel } = await import(new URL('ifc-model.js', D));
const { IfcEditor } = await import(new URL('ifc-edit.js', D));
const NM = await import(new URL('new-model.js', D));
const OPS = await import(new URL('model-ops.js', D));
const { ModelWriter } = await import(new URL('model-write.js', D));
const open = async (bytes) => { const log = console.log; console.log = () => {}; try { const m = await IfcModel.create(WebIFC, null); await m.load(bytes); return new IfcEditor(WebIFC, m); } finally { console.log = log; } };
const ed = await open(new TextEncoder().encode(NM.newBuilding({ name: 'H', levels: NM.stackLevels(1, 3000, () => 'Level 1'), fileName: 'h.ifc', now: new Date('2026-12-24T12:00:00Z') })));
const wr = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const lvl = OPS.snapshotModel(ed).levels[0].guid;
const go = (op) => ed.modelChange(op, { label: 'x' });
go(EQ.placeEquipment({ storey: lvl, kind: 'boiler', values: {}, x: 0, y: 0, z: 0, tag: 'B-1' }));
for (const [i, x] of RAD.entries()) go(EQ.placeEquipment({ storey: lvl, kind: 'radiator', values: {}, x, y: 0, z: 150, tag: 'R-' + (i + 1) }));
const eqs = EQ.readEquipment(wr());
const port = (tag, name) => { const e = eqs.find((x) => x.tag === tag); return readPorts(wr()).find((p) => p.owner === e.id && (p.portName || p.name) === name).at; };
const pipe = (system, leg, points) => go(M.placeRun({ storey: lvl, kind: 'pipe', system, mat: 'steel', cls: '40', size: '1/2', points, slope: 0, ...(leg ? { leg } : {}) }));
const bs = port('B-1', 'supply'), br = port('B-1', 'return');
const f = [1, 2, 3].map((i) => port('R-' + i, 'flow')), r = [1, 2, 3].map((i) => port('R-' + i, 'return'));
pipe('hhw', '', [bs, [bs[0], 1000, bs[2]], [f[2][0], 1000, bs[2]]]);
for (const p of f) pipe('hhw', '', [[p[0], 1000, bs[2]], [p[0], p[1], bs[2]], p]);
pipe('hhw', '', [br, [br[0], 1500, br[2]], [r[2][0], 1500, br[2]]]);
for (const p of r) pipe('hhw', '', [[p[0], 1500, br[2]], [p[0], p[1], br[2]], p]);
const O = M.worldOf(wr(), wr().byGuid(lvl), new Map())([0, 0, 0]);
const room = (name, x0, x1, heatW) => ({ guid: name, name, heatW, coolW: 0, has: (p) => p[0] - O[0] >= x0 && p[0] - O[0] < x1 });
const rooms = [room('A', 1000, 4500, 800), room('B', 4500, 7500, 1400), room('C', 7500, 11000, 2200)];
const names = (k) => k;
let out = HM.calcHydronic(wr(), { system: 'hhw', rooms, names });
ok(out.ok, 'model: solved', out.key + JSON.stringify(out.notes));
ok(out.units.length === 3 && out.units.map((u) => Math.round(u.outputW)).sort((a, b) => a - b).join() === '800,1400,2200' && out.units.every((u) => u.from === 'room'), 'model: outputs From the room show each room\'s load', JSON.stringify(out.units));
ok(!out.undecided.length && out.pipes.length === 8 && out.pipes.every((p) => p.flowLps > 0 && p.proposed), 'model: every pipe has a flow and a size', out.pipes.length + ' ' + JSON.stringify(out.undecided));
ok(out.circuits.find((c) => c.index).name.startsWith('R-3'), 'model: the farthest radiator is the index run', out.circuits.map((c) => c.name + ' ' + c.totalKpa.toFixed(2)).join('; '));
// typed output: the others in the same room share the rest
const two = [room('A', 1000, 7500, 3000), rooms[2]];
const r1 = eqs.find((x) => x.tag === 'R-1');
out = HM.calcHydronic(wr(), { system: 'hhw', rooms: two, names });
ok(out.units.filter((u) => u.room === 'A').every((u) => near(u.outputW, 1500)), 'two radiators in a room share it in equal parts');
go(HM.setOutputs(r1.guid, { heatW: 6000 }));
out = HM.calcHydronic(wr(), { system: 'hhw', rooms, names });
ok(out.units.find((u) => u.name.startsWith('R-1')).outputW === 6000 && out.units.find((u) => u.name.startsWith('R-1')).from === 'typed', 'a typed 6 kW is kept');
ok(HM.readOutputs(wr(), r1.id).heatW === 6000 && HM.readOutputs(wr(), r1.id).coolW === null, 'typed values are on the element');
go(HM.setOutputs(r1.guid, { heatW: null }));
ok(HM.readOutputs(wr(), r1.id).heatW === null, 'an emptied output goes back to From the room');
go(HM.setOutputs(r1.guid, { heatW: 6000, dpKpa: 4, valveKpa: 0 }));
out = HM.calcHydronic(wr(), { system: 'hhw', rooms, names });
ok(HM.readOutputs(wr(), r1.id).valveKpa === 0 && near(out.circuits.find((c) => c.name.startsWith('R-1')).pieceKpa, 4), 'typed pressure drops, 0 included');
// apply: one undo step
const before = M.readRuns(wr()).map((x) => x.size + x.leg).join();
ok(out.proposals.length > 0, 'model: sizes are proposed');
go(HM.applyHydronic(out));
const after = M.readRuns(wr());
ok(after.map((x) => x.size + x.leg).join() !== before && after.every((x) => x.leg && x.designLps > 0), 'apply writes sizes, legs and design flows');
const sch = M.runSchedules(wr()).pipes;
ok(sch.length === 8 && sch.every((x) => x.leg && x.lps > 0 && x.run), 'the schedule rows carry leg and flow');
ed.undo();
ok(M.readRuns(wr()).map((x) => x.size + x.leg).join() === before && M.readRuns(wr()).every((x) => !x.designLps), 'ONE undo takes it all back');
ed.redo?.();
const log = console.log; console.log = () => {}; const bytes = ed.save ? await ed.save() : ed.api.SaveModel(ed.mid); console.log = log;
const ed2 = await open(bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(bytes.text ?? bytes));
const w2 = new ModelWriter(WebIFC, ed2.api, ed2.mid);
ok(M.readRuns(w2).every((x) => x.leg) && HM.readOutputs(w2, EQ.readEquipment(w2).find((e) => e.tag === 'R-1').id).heatW === 6000, 'saved and reopened: legs and outputs are back', M.readRuns(w2).map((x) => x.leg).join());
// set a leg by hand
const g0 = M.readRuns(wr())[0].guid;
go(M.changeRun(g0, { leg: 'return' }));
ok(M.readRuns(wr())[0].leg === 'return' || M.readRuns(wr()).find((x) => x.guid === g0).leg === 'return', 'a leg can be set');
const csv = HM.hydronicCsv(out, (k) => k);
ok(csv.split('\n').length > 10 && csv.includes('hyd.designer'), 'CSV');
// drawn-from-2D HR becomes the return leg
const F2 = await import(new URL('mep/from2d.js', D));
const plan = F2.planFrom2d([['HF'], ['HR'], ['CHR']].map(([svc], i) => ({ id: i, type: 'line', x1: 0, y1: i * 100, x2: 1000, y2: i * 100, data: { mep: { k: 'pipe', id: 'p' + i, svc, size: '22' } } })), {});
ok(!plan.runs.length || plan.runs.every((x) => x.leg), 'from a 2D drawing the legs come with the runs', JSON.stringify(plan.runs.map((x) => [x.system, x.leg])) + JSON.stringify(plan.skipped));
// ---------------------------------------------------------------- underfloor: a manifold with a loop on outlet 1 and a radiator on outlet 2
{
  const U = await import(new URL('mep/ufh-model.js', D));
  const ed3 = await open(new TextEncoder().encode(NM.newBuilding({ name: 'U', levels: NM.stackLevels(1, 3000, () => 'Level 1'), fileName: 'u.ifc', now: new Date('2026-12-24T12:00:00Z') })));
  const W3 = () => new ModelWriter(WebIFC, ed3.api, ed3.mid), L1 = OPS.snapshotModel(ed3).levels[0].guid, run3 = (op) => ed3.modelChange(op, { label: 'x' });
  run3(EQ.placeEquipment({ storey: L1, kind: 'boiler', values: {}, x: -3000, y: 0, tag: 'B' }));
  run3(EQ.placeEquipment({ storey: L1, kind: 'manifold', values: { outlets: '2' }, x: 0, y: 0, z: 500, tag: 'M' }));
  run3(EQ.placeEquipment({ storey: L1, kind: 'radiator', values: {}, x: 8000, y: 0, z: 150, tag: 'R' }));
  const mf = EQ.readEquipment(W3()).find((e) => e.kind === 'manifold');
  let why = '';
  try { run3(U.placeLoops(U.planUnderfloor(W3(), { manifold: mf.guid, areas: [], outlines: [[[500, 500], [3500, 500], [3500, 3500], [500, 3500]]], ...U.ufhDefaults('mm') }))); } catch (e) { why = e.key || e.message; }
  ok(U.readLoops(W3()).length === 1, 'a loop is on the manifold', why);
  const at = (tag, name) => { const e = EQ.readEquipment(W3()).find((x) => x.tag === tag); return readPorts(W3()).find((p) => p.owner === e.id && (p.portName || p.name) === name).at; };
  const lay = (from, to, y) => run3(M.placeRun({ storey: L1, kind: 'pipe', system: 'hhw', mat: 'steel', cls: '40', size: '1/2', slope: 0, points: [from, [from[0], y, from[2]], [to[0], y, from[2]], [to[0], to[1], from[2]], to] }));
  const used = U.readLoops(W3())[0].outlet, free = used === 1 ? 2 : 1;
  lay(at('B', 'supply'), at('M', 'main-flow'), 900); lay(at('B', 'return'), at('M', 'main-return'), 1300);
  // down from the manifold first, each at its own height, so neither pipe runs through the other's connection
  const drop = (from, to, y, z) => run3(M.placeRun({ storey: L1, kind: 'pipe', system: 'hhw', mat: 'steel', cls: '40', size: '1/2', slope: 0, points: [from, [from[0], from[1], z], [from[0], y, z], [to[0], y, z], [to[0], to[1], z], to] }));
  drop(at('M', 'flow-' + free), at('R', 'flow'), 1700, 300); drop(at('M', 'return-' + free), at('R', 'return'), 2100, 100);
  const O3 = M.worldOf(W3(), W3().byGuid(L1), new Map())([0, 0, 0]);
  const r3 = HM.calcHydronic(W3(), { system: 'hhw', rooms: [{ guid: 'z', name: 'Z', heatW: 2000, coolW: 0, has: (p) => p[0] - O3[0] < 4000 }, { guid: 'y', name: 'Y', heatW: 900, coolW: 0, has: (p) => p[0] - O3[0] >= 4000 }], names: (k) => k });
  const zone = r3.units.find((u) => u.kind === 'manifold'), rad = r3.units.find((u) => u.kind === 'radiator');
  ok(r3.ok && !r3.undecided.length && r3.circuits.length === 2, 'the manifold passes the water on and its loop is a circuit of its own', r3.key + JSON.stringify(r3.undecided) + JSON.stringify(r3.notes) + r3.circuits.length);
  ok(zone && near(rad.outputW, 900) && zone.outputW > 0, 'the loop takes its room\'s load', JSON.stringify(r3.units));
  ok(r3.ok && near(r3.pump.loadW, rad.outputW + zone.outputW), 'the pump carries both');
}
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
