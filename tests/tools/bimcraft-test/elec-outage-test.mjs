/* SPDX-License-Identifier: Apache-2.0 */
/**
 * elec-outage-test.mjs — MW.1299: what goes dark when a breaker or a panel is off, DOM-free on BimCraft's real IFC model:
 *   node bin/test-bimcraft.mjs --elecoutage
 */
import path from 'node:path';

export async function elecOutageMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + JSON.stringify(detail) + ')' : '')); };
  const imp = (f) => import(path.join(APP, f));
  const { ModelWriter } = await imp('model-write.js'), { IfcEditor } = await imp('ifc-edit.js'), OPS = await imp('model-ops.js'), N = await imp('new-model.js');
  const EL = await imp('res-elec.js'), C = await imp('elec-circuits.js'), O = await imp('elec-outage.js'), AG = await imp('elec-circuit-agents.js');
  const WT = await imp('wall-tools.js'), D = await imp('walls/draw.js'), MW = await imp('model-walls.js');
  const bytes = (ed) => new TextDecoder().decode(ed.save());
  // two rooms beside each other: Room 1 (0..5000), Room 2 (5000..10000); rooms are handed in as the room finder wants them
  const ROOMS = [{ storey: null, name: 'Room 1', poly: [[0, 0], [5000, 0], [5000, 4000], [0, 4000]] }, { storey: null, name: 'Room 2', poly: [[5000, 0], [10000, 0], [10000, 4000], [5000, 4000]] }];

  for (const schema of ['IFC4', 'IFC2X3']) {
    console.log('== ' + schema);
    const eng = await quiet(IfcModel.create)(WebIFC, null);
    let src = N.newBuilding({ name: 'Outage', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'o.ifc', now: new Date('2026-12-23T12:00:00Z') });
    if (schema === 'IFC2X3') src = src.replace("FILE_SCHEMA(('IFC4'))", "FILE_SCHEMA(('IFC2X3'))");
    await quiet((b) => eng.load(b))(new TextEncoder().encode(src));
    const ed = new IfcEditor(WebIFC, eng);
    const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
    const L1 = OPS.snapshotModel(ed).levels[0];
    ed.modelChange(WT.drawPath({ storey: L1.guid, path: D.rectangle([0, 0], [10000, 4000]), typeKey: 'int-2x4', reference: 'center', height: 2700 }), { label: 'Rooms' });
    const walls = MW.readWalls(W(), L1.id).map((x) => ({ guid: x.guid, a: x.a, b: x.b, t: x.t }));
    const put = (kind, at, extra = {}) => {
      const sp = EL.DEVICES[kind].mount === 'wall' ? EL.wallSpot(walls, at, 600) : { at, angle: Math.PI / 2 };
      return [...ed.modelChange(EL.placeDevice({ level: L1.guid, kind, units: 'mm', ...extra, ...sp }), { label: kind }).made.keys()][0];
    };
    const P1 = put('board', [500, 200]), P2 = put('board', [9500, 200]);
    const l1 = put('luminaire', [2500, 2000], { load: 60 }), l2 = put('luminaire', [7500, 2000], { load: 40 });
    const s1 = put('socket', [2000, 200], { load: 1150 });
    const ex = put('luminaire.exit', [3000, 1000], { load: 5 }), al = put('sounder', [8000, 200], { load: 10 });
    const l3 = put('downlight', [1000, 1000], { load: 8 });   // Room 1, lit from a second circuit
    const lone = put('socket', [200, 2000], { load: 500 });
    const add = (spec) => { const r = ed.modelChange(C.addCircuit(spec), { label: 'circuit' }); return r.guid || [...r.made.keys()][0]; };
    const c1 = add({ panel: P1, number: '1', devices: [l1, l2] }), c2 = add({ panel: P1, number: '2', devices: [s1] }), c3 = add({ panel: P1, number: '3', devices: [ex, al] });
    const c4 = add({ panel: P2, number: '1', devices: [l3], poles: 3 });

    const run = (opts) => O.readOutage(W(), ROOMS, opts);
    let r = run({ off: [c1] });
    ok(r.result.devices.map((d) => d.guid).join() === [l1, l2].join() && r.result.watts === 100, 'breaker 1: the two luminaires, 100 W', r.result.devices);
    ok(r.result.rooms_dark.join() === '1', 'Room 1 keeps its second circuit, Room 2 goes dark', r.result.rooms_dark);
    r = run({ off: [c1, c4] });
    ok(r.result.rooms_dark.join() === '0,1' && r.result.watts === 108, 'both lighting circuits (one three-pole) off: both rooms dark', r.result);
    ok(r.result.unassigned.map((d) => d.guid).join() === lone, 'the socket on no circuit is listed apart, never off');
    ok(run({ panel: P2 }).result.devices.map((d) => d.guid).join() === l3, 'a whole panel: only its own circuits (the other panel stays)');
    ok(run({ panel: P1 }).result.devices.length === 5, 'whole panel P1: five devices');

    const before = bytes(ed);
    let n = ed.changes.length;
    ed.modelChange(C.changeCircuit(c1, { name: C.readCircuits(W()).find((c) => c.guid === c1).name }), { label: 'same' });
    ok(!/'Emergency'|'Standby'|'StandbyKind'/.test(bytes(ed)) && !/'Emergency'|'Standby'/.test(before), 'nothing ticked: the file holds none of the new properties');
    ed.modelChange(EL.changeDevice(P1, { standby: false }), { label: 'untick never set' });
    ed.modelChange(EL.changeDevice(ex, { emergency: false }), { label: 'untick never set' });
    ok(!/'Emergency'|'Standby'/.test(bytes(ed)), 'unticking what was never ticked writes nothing');
    n = ed.changes.length;
    ed.modelChange(EL.changeDevice(ex, { emergency: true }), { label: 'e' });
    ed.modelChange(EL.changeDevice(al, { emergency: true }), { label: 'e' });
    ok(ed.changes.length === n + 2, 'one undo step per tick');
    let g = O.emergencyGaps(C.readCircuits(W()), EL.readDevices(W()));
    ok(g.gaps.map((d) => d.guid).sort().join() === [ex, al].sort().join(), 'both emergency loads are on a circuit with no standby supply', g);
    ok(run({ off: [c1, c3] }).result.emergency_without_standby.length === 2, 'circuit 3 off: listed as emergency loads without standby supply');
    ed.modelChange(C.changeCircuit(c3, { standby: true, standbyKind: 'Battery' }), { label: 's' });
    r = run({ off: [c1, c3] });
    ok(!r.result.emergency_without_standby.length && r.result.emergency_on_standby.length === 2 && r.result.emergency_on_standby[0].standbyKind === 'Battery', 'standby on circuit 3: both on standby supply (Battery)', r.result);
    ok(!O.emergencyGaps(C.readCircuits(W()), EL.readDevices(W())).gaps.length, 'and no gap left');
    ed.modelChange(C.changeCircuit(c3, { standby: false }), { label: 's' });
    ed.modelChange(EL.changeDevice(P1, { standby: true, standbyKind: 'Generator '.repeat(10) }), { label: 'panel' });
    r = run({ panel: P1 });
    ok(r.result.emergency_on_standby.length === 2 && r.result.emergency_on_standby[0].standbyKind.length <= 60 && !r.result.rooms_dark.length, 'a panel\'s standby covers its circuits (text cut at 60)', r.result.emergency_on_standby);

    // written and read back
    const text = bytes(ed);
    const eng2 = await quiet(IfcModel.create)(WebIFC, null);
    await quiet((b) => eng2.load(b))(new TextEncoder().encode(text));
    const ed2 = new IfcEditor(WebIFC, eng2), W2 = () => new ModelWriter(WebIFC, ed2.api, ed2.mid);
    const d2 = EL.readDevices(W2()), c3b = C.readCircuits(W2()).find((c) => c.guid === c3);
    ok(text.includes("FILE_SCHEMA(('" + schema) && d2.filter((d) => d.emergency).length === 2 && d2.find((d) => d.guid === P1).standby && c3b.standbySet && !c3b.standby && c3b.standbyKind === 'Battery',
      schema + ' save and open keeps the ticks', [d2.find((d) => d.guid === P1), c3b]);
    const csv = O.outageCsv(run({ off: [c1] }).result, O.emergencyGaps(C.readCircuits(W()), EL.readDevices(W())), { t: (k) => k, rooms: ROOMS });
    ok(csv.split('\r\n').length === 4 && csv.includes('elc.out.csv.off,') , 'CSV: a header and the listed devices (no gaps while the panel has standby)', csv);

    if (schema === 'IFC4') {
      const tools = AG.circuitTools({ ed: () => ed, apply: async (label, op) => ed.modelChange(op, { label }) });
      const tool = tools.find((x) => x.name === 'electrical_outage');
      ok(tool?.group === 'read', 'electrical_outage is a read tool');
      n = ed.changes.length;
      const res = await tool.run({ circuits: [c1] });
      ok(ed.changes.length === n && res.devices.length === 2 && res.devices[0].guid && 'room' in res.devices[0] && 'emergency' in res.devices[0] && res.watts === 100 && Array.isArray(res.rooms_dark) && Array.isArray(res.emergency_without_standby), 'the tool: devices, rooms_dark, watts, nothing changed', res);
      const res2 = await tool.run({ panel: P1 });
      ok(res2.devices.length === 5, 'the tool with a panel', res2.devices.length);
      let e1 = null; try { await tool.run({}); } catch (e) { e1 = e; }
      let e2 = null; try { await tool.run({ circuits: ['nope'] }); } catch (e) { e2 = e; }
      ok(e1?.code === 'invalid_argument' && e2?.code === 'not_found', 'the tool refuses no argument and an unknown circuit');
    }
  }
  console.log('elec-outage: ' + good + ' ok, ' + bad + ' failed');
  return bad ? 1 : 0;
}
