/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft.mjs --catalog` (FX.1395): the visual parts catalog's data (mep/catalog.js) — every item has a picture,
 * size and capacity filters give real values, a piece turns to meet a port or a run end and connects, a reducer cuts a run in
 * two with a transition between, an elbow adds a leg — against a real IfcEditor. The panel itself: browser-catalog.mjs.
 */
import path from 'node:path';

export async function catalogMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail ? ' (' + detail + ')' : '')); };
  const C = await import(path.join(APP, 'mep/catalog.js'));
  const M = await import(path.join(APP, 'mep-model.js'));
  const E = await import(path.join(APP, 'mep/equipment.js'));
  const { chainOps } = await import(path.join(APP, 'mep/hvac.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const N = await import(path.join(APP, 'new-model.js'));

  const items = C.catalogItems([]);
  ok(items.length >= 50 && new Set(items.map((i) => i.id)).size === items.length, 'the catalog lists ' + items.length + ' parts, ids unique');
  const noShape = items.filter((i) => { const p = C.preview(i, C.defaultsOf(i)); return !p || !p.mesh.indices.length || !p.mesh.positions.every(Number.isFinite); });
  ok(!noShape.length, 'every part has a 3D shape', noShape.map((i) => i.id).join(' '));
  ok(C.GROUPS.filter((g) => g !== 'mine').every((g) => items.some((i) => i.group === g)), 'every group has parts');
  const badSize = items.flatMap((i) => C.sizesOf(i).filter((s) => !C.withSize(i, C.defaultsOf(i), s)).map((s) => i.id + ' ' + s));
  ok(!badSize.length, 'every listed connection size can be set', badSize.join(' '));
  const pump = items.find((i) => i.id === 'eq:pump');
  const pv = C.withSize(pump, C.defaultsOf(pump), 'p:3');
  ok(pv && C.sizesOf(pump, pv).includes('p:3'), 'the size filter turns a pump into a 3" pump');
  ok(C.withSize(items.find((i) => i.id === 'inline:gate'), {}, 'd:200') === null, 'a pipe valve has no duct size');
  const capItem = items.find((i) => C.capacitiesOf(i).length);
  ok(capItem && C.withCapacity(capItem, C.defaultsOf(capItem), C.capacitiesOf(capItem).at(-1)) && C.withCapacity(capItem, C.defaultsOf(capItem), '999999') === null, 'capacity filter (' + capItem?.id + ')');
  const fam = { id: 'f1', name: 'My valve', maker: 'Me', role: 'inline', ports: [{ name: 'a', kind: 'pipe', system: 'chw', direction: 'both', nominal: '2', size: 60, x: 0, y: 0, z: 0, axis: [-1, 0, 0] }], body: { positions: [0, 0, 0, 100, 0, 0, 0, 100, 0], indices: [0, 1, 2] } };
  const mine = C.catalogItems([fam]).find((i) => i.id === 'oem:f1');
  ok(mine && mine.group === 'mine' && mine.maker === 'Me' && !mine.generic && C.preview(mine, {}), 'a family of your own is listed with its maker');

  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(N.newBuilding({ name: 'Catalog', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'c.ifc', now: new Date('2026-12-23T12:00:00Z') })));
  const ed = new IfcEditor(WebIFC, eng);
  const L1 = OPS.snapshotModel(ed).levels[0].guid;
  const w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const go = (op, label) => ed.modelChange(op, { label });
  const runs = () => M.readRuns(w()).map((r) => ({ ...r, sec: M.sectionOf(r), verts: M.runVertices(r) }));
  const count = (type) => ed.api.GetLineIDsWithType(ed.mid, WebIFC[type]).size();

  go(M.placeRun({ storey: L1, kind: 'pipe', system: 'chw', mat: 'steel', cls: '40', size: '3', points: [[0, 0, 1000], [6000, 0, 1000]] }), 'run');
  let r = runs()[0];
  ok(r && r.size === '3', 'a 3" pipe run', JSON.stringify(r && [r.size, r.points]));

  // a reducer half way along
  const cut = C.splitRun(r, 3000);
  ok(cut && cut.a.points.at(-1)[0] === 3000 && cut.b.points[0][0] === 3000, 'the run is cut at 3000');
  ok(C.splitRun(r, 0) === null && C.splitRun(r, 6000) === null, 'no cut at an end');
  const transitions = () => count('IFCPIPEFITTING');
  const before = transitions();
  go(chainOps([M.changeRun(r.guid, cut.a), M.placeRun({ storey: L1, kind: 'pipe', system: 'chw', mat: r.mat, cls: r.cls, size: '2', ...cut.b })]), 'reducer');
  ok(runs().length === 2 && runs().some((x) => x.size === '2') && transitions() === before + 1, 'two runs with a reducer between, one step', runs().length + ' runs, ' + (transitions() - before) + ' fittings');

  // a pump dragged onto the open end of the 2" run
  const small = runs().find((x) => x.size === '2');
  const end = small.verts.at(-1), axis = [1, 0, 0];
  const target = { at: end.slice(), axis, kind: 'pipe', system: 'chw', size: small.sec.od, nominal: '2', direction: 'both' };
  const m = C.mate(pump, C.defaultsOf(pump), target, 0);
  ok(m && m.values.size === '2', 'the pump takes the run\'s size', JSON.stringify(m));
  const guid = w().gid();
  const ends = (small.ends || [null, null]).slice(); ends[1] = { eq: guid, port: m.port };
  go(chainOps([E.placeEquipment({ guid, storey: L1, kind: 'pump', values: m.values, x: m.x, y: m.y, z: m.z, rot: m.rot }), M.changeRun(small.guid, { ends })]), 'pump');
  const eq = E.readEquipment(w()).find((q) => q.guid === guid);
  const p = eq && E.portsAt(eq).find((q) => q.name === m.port);
  ok(p && Math.hypot(p.at[0] - end[0], p.at[1] - end[1], p.at[2] - end[2]) < 0.01 && p.axis[0] * axis[0] < -0.99, 'its port meets the run end, facing it', JSON.stringify(p));
  ok(runs().find((x) => x.guid === small.guid).ends?.[1]?.eq === guid, 'the run is fixed to the pump');
  ok(count('IFCRELCONNECTSPORTS') > 0, 'the ports are connected in the model');

  // a second piece turned to a port that faces another way
  const q = C.mate(pump, pv, { at: [100, 200, 500], axis: [0, 1, 0], kind: 'pipe', system: 'hhw', size: 88.9, nominal: '3', direction: 'both' }, 0);
  ok(q && q.values.size === '3' && q.values.system === 'hhw', 'it turns, and takes the size and service of the port', JSON.stringify(q));
  ok(C.mate(pump, pv, { at: [0, 0, 0], axis: [1, 0, 0], kind: 'duct', system: 'supply', size: 200, direction: 'both' }) === null, 'a pump does not join a duct');

  // an elbow leg off the free start of the first run
  r = runs().find((x) => x.size === '3');
  const pts = C.elbowPoints(r, 0, 90, 1, 600);
  ok(pts && pts.length === 3 && Math.abs(pts[0][0]) < 1 && Math.abs(Math.abs(pts[0][1]) - 600) < 1, 'a new 90 degree leg', JSON.stringify(pts));
  const el0 = count('IFCPIPEFITTING');
  go(M.changeRun(r.guid, { points: pts }), 'elbow');
  ok(count('IFCPIPEFITTING') === el0 + 1, 'the elbow is made there');

  // MW.1701: a unit with two connections in line cuts the run and is connected on both sides
  {
    const PI = await import(path.join(APP, 'mep/place-inline.js'));
    const K = await import(path.join(APP, 'mep/connections.js'));
    const { newIfc } = { newIfc: async () => { const en = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => en.load(b))(new TextEncoder().encode(N.newBuilding({ name: 'In line', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'i.ifc', now: new Date('2026-12-25T12:00:00Z') }))); return new IfcEditor(WebIFC, en); } };
    let e2, l1;
    const fresh = async () => { e2 = await newIfc(); l1 = OPS.snapshotModel(e2).levels[0].guid; };
    const W2 = () => new ModelWriter(WebIFC, e2.api, e2.mid);
    const R2 = () => M.readRuns(W2());
    const g2 = (o) => e2.modelChange(o, { label: 't' });
    const pipe = async (extra = {}) => { await fresh(); g2(M.placeRun({ storey: l1, kind: 'pipe', system: 'hhw', mat: 'steel', cls: '40', size: '2', points: [[0, 0, 2400], [6000, 0, 2400]], ...extra })); return R2()[0]; };
    const put = (o) => { const made = PI.inlineOnRun(W2(), { run: R2()[0].guid, s: 3000, kind: 'pump', ...o }); g2(made.op); return made; };
    const errs = () => K.checkConnections(W2()).issues.filter((i) => i.level === 'error' || i.code === 'fixed-gone' || i.code === 'size');
    const portsOf = (guid) => Object.fromEntries(E.portsAt(E.readEquipment(W2()).find((q) => q.guid === guid)).map((p) => [p.name, p.at]));
    const near = (a, b, tol = 0.6) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= tol;
    const joinedAt = (guid) => { const [a, b] = R2(), P = portsOf(guid); return !!a && !!b && a.ends[1]?.eq === guid && b.ends[0]?.eq === guid && near(M.runVertices(a).at(-1), P[a.ends[1].port]) && near(M.runVertices(b)[0], P[b.ends[0].port]); };
    const connections = () => K.checkConnections(W2()).connections;
    const refused = (fn) => { try { fn(); return ''; } catch (e) { return e.key || e.message; } };

    ok(PI.unitFrame('pump', {}).ok && PI.unitFrame('fan', {}).ok && PI.unitFrame('convector', {}).ok && PI.unitFrame('terminal', {}).ok, 'in line: pump, fan, convector, terminal');
    ok(!PI.unitFrame('radiator', {}).ok && !PI.unitFrame('ahu', {}).ok && !PI.unitFrame('boiler', {}).ok && !PI.unitFrame('diffuser', {}).ok, 'not in line: radiator, air handling unit, boiler, diffuser');

    // (a) a pump in the middle of a 6 m DN50 heating pipe
    let run = await pipe();
    const g0 = run.guid;
    let made = put({});
    let rr = R2(), P = portsOf(made.unit);
    ok(rr.length === 2 && rr[0].guid === g0 && rr[1].guid === made.runs[1], '(a) two runs, the first keeps its id', rr.length + '');
    ok(Math.abs(Math.hypot(P.in[0] - P.out[0], P.in[1] - P.out[1]) - (rr[1].points[0][0] - rr[0].points.at(-1)[0])) < 0.6, '(a) the gap is the distance between the ports');
    ok(joinedAt(made.unit) && P.in[2] === 2400 && P.in[0] < P.out[0], '(a) both ends on the pump, at the pipe\'s height, inlet upstream', JSON.stringify(P));
    ok(!errs().length && connections() >= 2, '(a) connected, no size or system error', JSON.stringify(errs()));
    ok(E.readEquipment(W2())[0].values.system === 'hhw' && E.readEquipment(W2())[0].values.size === '2', '(a) the pump takes the pipe\'s service and size');
    // (c) one undo, redo
    e2.undo();
    ok(R2().length === 1 && R2()[0].guid === g0 && E.readEquipment(W2()).length === 0 && R2()[0].points.at(-1)[0] === 6000, '(c) one Undo: one run again');
    e2.redo();
    ok(R2().length === 2 && E.readEquipment(W2()).length === 1 && joinedAt(made.unit), '(c) Redo');
    // turn round
    g2(PI.turnRound(made.unit));
    let P2 = portsOf(made.unit); rr = R2();
    ok(near(P2.in, P.out) && near(P2.out, P.in) && rr[0].ends[1].port === 'out' && joinedAt(made.unit) && rr.length === 2 && rr[0].points.length === 2, '(b) Turn round swaps the ends, the runs stay', JSON.stringify(rr.map((r) => r.points)));
    e2.undo();
    ok(near(portsOf(made.unit).in, P.in), '(b) Turn round is one undo step');

    // (b) 37 degrees in plan, and drawn right to left
    const c = Math.cos(37 * Math.PI / 180), s = Math.sin(37 * Math.PI / 180);
    run = await pipe({ points: [[100, 200, 2400], [100 + 6000 * c, 200 + 6000 * s, 2400]] });
    made = put({}); P = portsOf(made.unit);
    ok(joinedAt(made.unit) && Math.abs(E.readEquipment(W2())[0].rot - 37) < 0.01 && (P.out[0] - P.in[0]) > 0 && !errs().length, '(b) at 37 degrees', JSON.stringify(E.readEquipment(W2())[0].rot));
    run = await pipe({ points: [[6000, 0, 2400], [0, 0, 2400]] });
    made = put({}); P = portsOf(made.unit);
    ok(joinedAt(made.unit) && P.in[0] > P.out[0], '(b) drawn right to left: inlet upstream');
    run = await pipe();
    made = put({ flip: true }); P = portsOf(made.unit);
    ok(joinedAt(made.unit) && P.in[0] > P.out[0], '(b) flip turns it round');

    // (d) a valve at 4 m and a weld at 5 m stay where they are in the building
    run = await pipe({ valves: [{ s: 1000, kind: 'gate' }, { s: 4000, kind: 'ball' }], fieldWelds: [500, 5000], insulation: 25, line: 'L-1', leg: 'flow', instruments: [{ s: 4500, tag: 'TI-1', kind: 'TI' }] });
    made = put({}); rr = R2();
    const s2 = rr[1].points[0][0];
    ok(rr[0].valves.length === 1 && rr[1].valves.length === 1 && Math.abs(s2 + rr[1].valves[0].s - 4000) < 0.01, '(d) the valve at 4 m is on the second run, same place', JSON.stringify(rr.map((r) => r.valves)));
    ok(rr[0].fieldWelds.length === 1 && Math.abs(s2 + rr[1].fieldWelds[0] - 5000) < 0.01 && Math.abs(s2 + rr[1].instruments[0].s - 4500) < 0.01, '(d) weld and instrument too');
    ok(rr.every((r) => r.insulation === 25 && r.line === 'L-1' && r.leg === 'flow' && r.size === '2' && r.system === 'hhw'), '(d) insulation, line, leg, size and service on both');
    e2.undo();
    ok(R2().length === 1 && R2()[0].valves.length === 2 && R2()[0].fieldWelds.length === 2, '(d) Undo gives them back');

    // (e)(f) refusals: nothing changed
    run = await pipe({ valves: [{ s: 3000, kind: 'gate' }] });
    ok(refused(() => put({})) === 'mep.eq.err.inline.valve' && R2().length === 1 && !E.readEquipment(W2()).length, '(e) a valve in the way');
    run = await pipe({ points: [[0, 0, 2400], [200, 0, 2400]] });
    ok(refused(() => PI.inlineOnRun(W2(), { run: run.guid, s: 100, kind: 'pump' })) === 'mep.eq.err.inline.short', '(f) a 0.2 m leg');
    run = await pipe({ points: [[0, 0, 0], [0, 0, 3000]] });
    ok(refused(() => PI.inlineOnRun(W2(), { run: run.guid, s: 1500, kind: 'pump' })) === 'mep.eq.err.inline.level', '(f) a riser');
    run = await pipe({ slope: 0.01 });
    ok(refused(() => put({})) === 'mep.eq.err.inline.level', '(f) a leg falling 1 %');
    run = await pipe({ slope: 0.001 });
    made = put({});
    ok(joinedAt(made.unit) && !errs().length && R2().length === 2, '(f) a leg falling 0.1 % keeps both joints', JSON.stringify(R2().map((r) => r.points)));
    run = await pipe();
    ok(refused(() => PI.inlineOnRun(W2(), { run: run.guid, s: 3000, kind: 'fan' })) === 'mep.eq.err.inline.onduct', 'a duct unit does not go on a pipe');
    ok(refused(() => PI.inlineOnRun(W2(), { run: run.guid, s: 3000, kind: 'radiator' })) === 'mep.eq.err.inline.not', '(j) a radiator is not cut in');

    // (l) pipe sizing reads run, pump, run as one branch: a load typed past the pump is reached from the run's start
    run = await pipe({ system: 'cw' });
    made = put({});
    {
      const CALC = await import(path.join(APP, 'mep-calc.js'));
      const out = CALC.calcPipes(W2(), { system: 'cw', extraLoads: [{ key: 'x1', lps: 0.5, p: [6000, 0, 2400] }] });
      const ids = new Set((out.res?.segs || []).filter((x) => x.flow > 0).map((x) => x.run));
      ok(out.ok && ids.size === 2 && !out.notes.some((n) => n.key === 'calc.loadoff'), '(l) one branch through the pump: both runs carry the flow', JSON.stringify({ k: out.key, n: out.notes, s: out.res?.segs?.map((x) => [x.run, x.flow]) }));
    }
    await fresh(); g2(M.placeRun({ storey: l1, kind: 'duct', system: 'supply', shape: 'round', w: 315, h: 315, points: [[0, 0, 2600], [6000, 0, 2600]] }));
    made = put({ kind: 'fan' });
    {
      const CALC = await import(path.join(APP, 'mep-calc.js'));
      const out = CALC.calcDucts(W2(), { system: 'supply', terminals: [{ key: 't1', lps: 200, p: [6000, 0, 2600] }] });
      ok(out.ok && (out.res?.segs || []).some((x) => x.flow > 0) && !out.notes.some((n) => n.key === 'calc.loadoff'), '(l) a terminal past an in-line fan is reached', JSON.stringify({ k: out.key, n: out.notes }));
    }

    // (g) sizes
    run = await pipe({ size: '3' });
    made = put({});
    ok(E.readEquipment(W2())[0].values.size === '3' && joinedAt(made.unit) && !errs().length, '(g) a DN80 pipe: the pump takes the size');
    // (h) a fan on a round duct; a rectangular one refuses
    await fresh(); g2(M.placeRun({ storey: l1, kind: 'duct', system: 'exhaust', shape: 'round', w: 315, h: 315, points: [[0, 0, 2600], [6000, 0, 2600]] }));
    made = put({ kind: 'fan' });
    ok(E.readEquipment(W2())[0].values.diameter === 315 && joinedAt(made.unit) && !errs().length, '(h) a fan cuts a round duct and takes its size', JSON.stringify(errs()));
    await fresh(); g2(M.placeRun({ storey: l1, kind: 'duct', system: 'supply', shape: 'rect', w: 400, h: 200, points: [[0, 0, 2600], [6000, 0, 2600]] }));
    ok(refused(() => put({ kind: 'fan' })) === 'mep.eq.err.inline.shape' && R2().length === 1, '(h) a rectangular duct refuses the round fan');
    ok(refused(() => put({ kind: 'terminal' })) === 'mep.eq.err.inline.shape', 'the terminal box: its two sides differ, refused');

    // (i) an own family with two opposed pipe connectors
    {
      const F = await import(path.join(APP, 'mep/oem-families.js'));
      const body = { positions: [-200, -80, 0, 200, -80, 0, 200, 80, 0, -200, 80, 200], indices: [0, 1, 2, 0, 2, 3] };
      const port = (name, x, ax, direction) => ({ name, kind: 'pipe', system: 'hhw', direction, shape: 'round', size: 60.325, nominal: '2', x, y: 0, z: 100, axis: [ax, 0, 0] });
      const cl = F.cleanFamily({ format: 'cadcraft-mep-family', version: 1, name: 'My unit', role: 'equipment', base: 'pump', ports: [port('in', -200, -1, 'in'), port('out', 200, 1, 'out')], body });
      const fam = cl.family || cl;
      const PSM = await import(path.join(APP, 'mep/pipe-specs-model.js'));
      run = await pipe();
      g2(PSM.saveFamily(fam));
      let why = '';
      try { made = put({ kind: 'oem', values: { family: fam.id } }); } catch (e) { why = e.key || e.message; }
      ok(!why && joinedAt(made.unit), '(i) an own family with two connectors cuts the pipe', why + ' ' + (cl.error || ''));
      F.setModelFamilies([]);
    }
    // a branch joining the run where the unit would go
    run = await pipe();
    g2(M.placeRun({ storey: l1, kind: 'pipe', system: 'hhw', mat: 'steel', cls: '40', size: '1', points: [[3000, 2000, 2400], [3000, 0, 2400]] }));
    ok(refused(() => PI.inlineOnRun(W2(), { run: run.guid, s: 3000, kind: 'pump' })) === 'mep.eq.err.inline.branch', 'a branch in the gap is not lost');
    ok(PI.runUnder(R2(), [1500, 30], 'pipe', 100)?.s === 1500 && !PI.runUnder(R2(), [1500, 900], 'pipe', 100) && !PI.runUnder(R2(), [1500, 0], 'duct', 100), 'the run under a point');
  }

  console.log(`\n${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
