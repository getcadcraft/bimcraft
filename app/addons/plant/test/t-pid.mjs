/* SPDX-License-Identifier: Apache-2.0 */
// Part of test.mjs (0.10 SU.1561, pid-10): the P&ID from the model. A pump skid built from the add-on's own equipment (real nozzles), its runs between them,
// read into the shared plant graph (lib/schematic/plant.js, the library's own copy here), drawn as P&ID sheets, edited on the P&ID, read back, one BOM.
const { ok, section, ADDON, mine } = globalThis.__plantTest;
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const E = await import(pathToFileURL(path.resolve(ADDON, '../../../../../../../lib/schematic/plant.js')).href);
const PL = await mine('lib/pid-link.js');
const EQ = await mine('lib/equip.js');

section('The P&ID from the model (SU.1561)');
const items = [
  { type: 'tank', tag: 'TK-101', x: 0, y: 0, z: 0, rot: 0, params: {}, guid: 'a' },
  { type: 'pump-cf', tag: 'P-101', x: 6000, y: 0, z: 0, rot: 0, params: {}, guid: 'b' },
  { type: 'vessel-v', tag: 'V-101', x: 6000, y: 5000, z: 0, rot: 0, params: {}, guid: 'c' },
];
const at = (tag, name) => { const it = items.find((i) => i.tag === tag); return EQ.placeEquipment(EQ.makeEquipment(it.type, it.params), it).nozzles.find((n) => n.name === name).p; };
const runs = (valves) => [
  { guid: 'r1', kind: 'pipe', system: 'pw', mat: 'steel', cls: '40', size: '3', points: [at('TK-101', 'outlet'), at('P-101', 'suction')], valves: valves.r1 },
  { guid: 'r2', kind: 'pipe', system: 'pw', mat: 'steel', cls: '40', size: '3', points: [at('P-101', 'discharge'), at('V-101', 'feed')], valves: valves.r2 },
];
let stored = null;
const link = new PL.PidLink(E, { get: () => stored, set: (v) => { stored = v; } });
const desc = (v) => PL.describe3d({ equipment: items, runs: runs(v), specOf: () => 'CS40', placeEquip: EQ.placeEquipment, makeEquip: EQ.makeEquipment });
const d = desc({ r1: [{ s: 1000, kind: 'gate' }], r2: [{ s: 500, kind: 'check' }] });
ok(d.equipment.length === 3 && d.equipment[1].nozzles.every((n) => Array.isArray(n.p)), 'the 3D model described with world nozzle points');
const r = link.update(d);
const g = link.graph();
ok(r.added === 7 && g.equipment.length === 3 && g.lines.length === 2 && g.items.length === 2, 'equipment, two lines and two valves read in', JSON.stringify([r, g.lines.length]));
ok(g.lines.every((l) => l.from && l.to), 'both ends of both runs tied to nozzles', JSON.stringify(g.lines.map((l) => [l.from, l.to])));
ok(link.pending('pid').length === 7 && link.pending('three').length === 0, 'the P&ID has to follow what 3D shows');
ok(JSON.parse(stored).format === 'cc-plant-graph', 'the graph is saved as JSON in the add-on storage');
link.adoptPid();
const svg = link.svg(0, {});
ok(link.pending('pid').length === 0 && svg.includes('class="valve gate"') && svg.includes('P-101'), 'the sheet is drawn and adopted');
const before = link.bom();
link.addValve(g.lines[0].id, 'ball');
ok(link.pending('three').length === 1 && link.bom().totals.valves === before.totals.valves + 1, 'a valve added on the P&ID waits in 3D and is in the one BOM');
const again = link.update(d);
ok(again.added === 0 && link.pending('three').length === 1, 'reading 3D again does not lose it');
const d2 = desc({ r1: [{ s: 1000, kind: 'gate' }, { s: 2000, kind: 'ball' }], r2: [{ s: 500, kind: 'check' }] });
link.update(d2);
ok(link.pending('three').length === 0, 'once the valve is in 3D it is adopted');
const link2 = new PL.PidLink(E, { get: () => stored, set: () => {} });
ok(JSON.stringify(link2.bom()) === JSON.stringify(link.bom()), 'a fresh load of the stored graph gives the same BOM');
ok(/^Section,Item/.test(link.bomCsv()), 'BOM as CSV');

// 0.11: forms and the size written to 3D
{
  let st2 = null;
  const L2 = new PL.PidLink(E, { get: () => st2, set: (v) => { st2 = v; } });
  L2.update(d2);
  const eq = L2.addEquipment({ kind: 'vessel', tag: 'V-301', nozzles: [{ name: 'feed', size: '3', flow: 'SINK' }] });
  ok(eq && eq.tag === 'V-301' && L2.pending('three').some((p) => p.label === 'V-301' && p.op === 'add'), 'a vessel added on the P&ID is pending in 3D (form)');
  const l1 = L2.lines()[0], was = l1.number;
  ok(L2.renameLine(l1.id, '3"-PW-555-CS40') && L2.lines().some((l) => l.number === '3"-PW-555-CS40') && L2.renameLine(l1.id, '') === null, 'a line renamed on the P&ID (empty refused)');
  L2.setLineSize(L2.lines()[1].id, '4');
  const w = L2.sizeWrites();
  ok(w.length === 1 && w[0].size === '4' && w[0].guid === 'r2', 'the size changed on the P&ID is the one to write to 3D (run r2)', JSON.stringify(w));
  L2.acknowledge('three', w[0].id);
  ok(L2.sizeWrites().length === 0, 'once written (acknowledged) nothing is left to write');
  void was;
}

// 0.11 (su-finish-11): instruments stored on the 3D runs (api.mep.runs() rows carry `instruments`; api.mep.setRunInstruments writes them)
{
  let st3 = null;
  const L3 = new PL.PidLink(E, { get: () => st3, set: (v) => { st3 = v; } });
  const d3 = desc({ r1: [], r2: [] });
  L3.update(d3); L3.adoptPid();
  const ln = L3.lines()[0];
  const inst = L3.addInstrument(ln.id, 'PIC', 'panel');
  ok(inst && L3.pending('three').some((p) => p.op === 'add' && p.label.startsWith(inst.tag)), 'an instrument added on the P&ID waits for 3D');
  const plan = L3.instrumentWrites(d3);
  ok(plan.writes.length === 1 && plan.writes[0].guid === 'r1' && plan.writes[0].instruments[0].kind === 'PIC' && plan.writes[0].instruments[0].loc === 'panel', 'the write puts it on run r1 with its letters and panel location', JSON.stringify(plan));
  const runs3 = runs({ r1: [], r2: [] }).map((r) => (r.guid === 'r1' ? { ...r, instruments: plan.writes[0].instruments } : r));
  const d4 = PL.describe3d({ equipment: items, runs: runs3, specOf: () => 'CS40', placeEquip: EQ.placeEquipment, makeEquip: EQ.makeEquipment });
  ok(d4.runs[0].instruments.length === 1, 'describe3d passes the run instruments through');
  L3.update(d4);
  ok(L3.pending('three').length === 0 && L3.instrumentWrites(d4).writes.length === 0 && L3.bom().totals.instruments === 1, 'read back from 3D: adopted, nothing left to write, one instrument in the BOM');
}

// 0.12 FX.617: equipment placed with Draw > Build > Equipment (a building-services model: chiller, pump, boiler, air handler) read as P&ID equipment
{
  const pp = (owner, name, at, flow, nominal, kind = 'pipe') => ({ role: 'equipment', ownerGuid: owner, portName: name, kind, at, flow, nominal });
  const placed = [
    { guid: 'ch1', kind: 'chiller-air', tag: '' }, { guid: 'pu1', kind: 'pump', tag: 'PMP-1' }, { guid: 'bo1', kind: 'boiler', tag: '' },
    { guid: 'fn1', kind: 'fan', tag: '' }, { guid: 'ahu1', kind: 'ahu', tag: '' },
  ];
  const ports = [
    pp('ch1', 'chw-out', [0, 0, 500], 'SOURCE', '4'), pp('ch1', 'chw-in', [0, 600, 500], 'SINK', '4'), pp('ch1', 'condensate', [200, 0, 100], 'SOURCE', '1'),
    pp('pu1', 'suction', [4000, 0, 500], 'SINK', '4'), pp('pu1', 'discharge', [4400, 0, 800], 'SOURCE', '4'),
    pp('bo1', 'hw-out', [9000, 0, 500], 'SOURCE', '2'), pp('fn1', 'supply', [0, 0, 0], 'SOURCE', '300', 'duct'),
    pp('ahu1', 'coil-in', [7000, 0, 500], 'SINK', '1-1/2'), pp('ahu1', 'coil-out', [7000, 400, 500], 'SOURCE', '1-1/2'),
  ];
  const me = PL.describeModelEquipment({ placed, ports, known: [], tagOf: () => '' });
  const byTag = Object.fromEntries(me.map((e) => [e.tag, e]));
  ok(me.length === 4 && !me.some((e) => e.guid === 'fn1'), 'the fan (duct ports only) is not a P&ID item; pump, chiller, boiler and air handler are', JSON.stringify(me.map((e) => e.tag)));
  ok(byTag['CH-101'] && byTag['PMP-1'] && byTag['B-101'] && byTag['AHU-101'], 'the tag stays where the model has one, else kind prefix and number', Object.keys(byTag).join(','));
  ok(byTag['PMP-1'].type === 'pump-cf' && byTag['CH-101'].type === 'exch-shell' && byTag['B-101'].nozzles.length === 1, 'pump = pump, chiller / boiler = exchanger');
  const runs5 = [
    { guid: 'q1', kind: 'pipe', system: 'chw', size: '4', points: [[0, 0, 500], [2000, 0, 500], [4000, 0, 500]] },
    { guid: 'q2', kind: 'pipe', system: 'chw', size: '4', points: [[4400, 0, 800], [7000, 0, 500]] },
  ];
  const d5 = PL.describe3d({ equipment: [], modelEquipment: me, runs: runs5, specOf: () => '', placeEquip: EQ.placeEquipment, makeEquip: EQ.makeEquipment });
  let st5 = null;
  const L5 = new PL.PidLink(E, { get: () => st5, set: (v) => { st5 = v; } });
  L5.update(d5);
  const g5 = L5.graph();
  ok(g5.equipment.length === 4 && g5.lines.length === 2, 'four pieces and two lines in the graph');
  ok(JSON.stringify(g5.lines[0].from) === '{"equip":"CH-101","nozzle":"chw-out"}' && g5.lines[0].to && g5.lines[0].to.equip === 'PMP-1' && g5.lines[0].to.nozzle === 'suction', 'the run from the chiller port ends at the pump suction', JSON.stringify(g5.lines[0]));
  ok(g5.lines[1].from.equip === 'PMP-1' && g5.lines[1].to.equip === 'AHU-101', 'discharge to the air handler coil', JSON.stringify(g5.lines[1]));
  ok(L5.problems().every((x) => !/joined to no equipment/.test(JSON.stringify(x))), 'no line "joined to no equipment"');
  L5.adoptPid();
  const svg5 = L5.svg(0, {});
  ok(svg5.includes('CH-101') && svg5.includes('PMP-1'), 'the sheet draws the chiller and the pump');
  const again5 = L5.update(PL.describe3d({ equipment: [], modelEquipment: PL.describeModelEquipment({ placed, ports, known: [], tagOf: (g) => g5.equipment.find((e) => e.guid === g)?.tag || '' }), runs: runs5, specOf: () => '', placeEquip: EQ.placeEquipment, makeEquip: EQ.makeEquipment }));
  ok(again5.added === 0 && again5.removed === 0, 'reading the model again keeps every tag (nothing added or removed)', JSON.stringify(again5));
}
