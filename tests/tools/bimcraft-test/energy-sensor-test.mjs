#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/*
 * MW.1617 the room sensor and the unit it controls: which room a sensor is in (both sides of a wall), the link saved, reopened and read from the
 * standard IFC relation, the three problems, the control room in the energy simulation file, and no sensor = the file without this row. With
 * EP_NATIVE=<path to energyplus 26.2.0>: one unit, a room with a large south window and one without, run over a summer week with the sensor in each.
 *   node tools/bimcraft-test/energy-sensor-test.mjs
 *   EP_NATIVE=~/cc-energy-engine/EnergyPlus-…/energyplus node tools/bimcraft-test/energy-sensor-test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { unitBuilding, placeUnits } from './energy-units-model.mjs';
import { objects, nodeFaults } from './energy-units-check.mjs';

const D = new URL('../../public_html/assets/apps/bimcraft/dev/', import.meta.url);
globalThis.document ??= { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
const imp = (p) => import(new URL(p, D));
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const EP = await imp('energy-ep.js'), UN = await imp('energy-ep-units.js'), EQ = await imp('mep/equipment.js'), RS = await imp('mep/room-sensor.js');
const OPS = await imp('model-ops.js'), PM = await imp('mep/problems-mep.js'), DAY = await imp('daylight-bim.js'), STR = await imp('energy-units-strings.js');
const { ModelWriter } = await imp('model-write.js');
const quietly = async (fn) => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };
const open = async (bytes) => quietly(async () => { const m = await IfcModel.create(WebIFC, null); await m.load(bytes); return new IfcEditor(WebIFC, m); });

let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) pass++; else { fail++; console.log('FAIL ' + n + (d ? ' (' + d + ')' : '')); } };

const ed = await placeUnits({ WebIFC, ed: await open(new TextEncoder().encode(unitBuilding())), D });
const W = (e = ed) => new ModelWriter(WebIFC, e.api, e.mid);
const change = (op, e = ed) => quietly(() => e.modelChange(op, { label: 'x' }));
const storey = OPS.snapshotModel(ed).levels[0].guid;
const rooms = (e = ed) => { const g = DAY.gatherRooms(WebIFC, e.api, e.mid, { keep: true }); return { g, name: (id) => g.rooms.find((r) => r.id === id)?.name ?? null }; };
const sensors = (e = ed) => { const { g, name } = rooms(e); return UN.readSensors(WebIFC, e.api, e.mid, g).map((s) => ({ ...s, roomName: name(s.room) })); };
const findings = (e = ed) => { const { g } = rooms(e); const m = UN.readUnitModel(WebIFC, e.api, e.mid, g); return UN.sensorFindings(m, UN.unitsForEnergy(m)); };
const prep = (e = ed, o = {}) => EP.prepareModel(WebIFC, e.api, e.mid, { name: 'Units', ...o });
const equipment = (tag, e = ed) => EQ.readEquipment(W(e)).find((x) => x.tag === tag);
const controlRoom = (text, unit = 'AHU-1') => objects(text).find((o) => o[0] === 'SetpointManager:SingleZone:Reheat' && o[1] === unit + ' supply setpoint')?.[5];

// the file before any sensor: what MW.1615 writes
const before = { design: prep(), year: prep(ed, { mode: 'year' }) };
ok(before.design.ok && !/Setpoint Not Met/.test(before.year.text) && /Setpoint Not Met/.test(before.year.setpointAsk), 'no sensor: the hours are asked for by a run, not written in the file');
ok(findings().filter((f) => f.code === 'sensor.none').length === 2, 'two units serve two rooms each with no sensor: a note for each');
const loadRoom = before.design.modelUnits.find((u) => u.name === 'AHU-1').controlName;
ok(before.design.modelUnits.every((u) => u.why === 'load'), 'no sensor: run from the largest cooling load');

// the wall between rooms 1 and 2 is at x = 5000 (mm). A sensor on it faces +Y at 0 degrees; 90 turns it to −X (room 1), −90 to +X (room 2)
await change(EQ.placeEquipment({ storey, kind: 'sensor', values: {}, x: 5000, y: 1000, z: 1500, rot: 90, tag: 'T1' }));
ok(sensors()[0].roomName === '1', 'on the wall, facing room 1: room 1', sensors()[0].roomName);
const s1 = equipment('T1').guid;
await change(EQ.changeEquipment(s1, { rot: -90 }));
ok(sensors()[0].roomName === '2', 'the same place, facing room 2: room 2', sensors()[0].roomName);
await change(EQ.changeEquipment(s1, { x: 2000, y: 2000, rot: 0 }));
ok(sensors()[0].roomName === '1', 'inside a room: that room', sensors()[0].roomName);

// the link
const other = loadRoom === '1' ? '2' : '1', xOf = (room) => (Number(room) - 1) * 5000 + 2500;
await change(EQ.changeEquipment(s1, { x: xOf(other) }));
const a1 = equipment('AHU-1').guid, a2 = equipment('AHU-2').guid;
await change(RS.setSensorUnit(s1, a1));
ok(sensors()[0].unit === a1, 'linked');
const linked = prep();
const u1 = linked.modelUnits.find((u) => u.name === 'AHU-1');
ok(u1.why === 'sensor' && u1.controlName === other && u1.sensor.name === 'T1', 'run from the sensor\'s room', `${u1.why} ${u1.controlName}`);
ok(controlRoom(linked.text).startsWith('Zone ' + other + ' ') && controlRoom(before.design.text).startsWith('Zone ' + loadRoom + ' '), 'the file names the sensor\'s room as the control zone', controlRoom(linked.text));
ok(objects(linked.text).filter((o) => o[0] === 'ZoneControl:Thermostat').length === 5, 'every room keeps its thermostat');
ok(!nodeFaults(linked.text).length, 'every node joined');
ok((prep(ed, { mode: 'year' }).text.match(/Setpoint Not Met Time/g) || []).length === 4, 'year file: cooling and heating hours for both rooms of the sensor\'s unit');
await change(EQ.changeEquipment(s1, { x: xOf(loadRoom) }));
ok(controlRoom(prep().text).startsWith('Zone ' + loadRoom + ' '), 'moving the sensor changes the control zone');
await change(EQ.changeEquipment(s1, { x: xOf(other) }));
ok(ed.api.GetLineIDsWithType && sensors()[0].unit === a1, 'a moved sensor keeps its link');

// relinked to a unit that does not serve the room
await change(RS.setSensorUnit(s1, a2));
let f = findings();
ok(f.some((x) => x.code === 'sensor.notserved' && x.vars.unit === 'AHU-2' && x.vars.room === other), 'linked to a unit that does not serve its room: a problem', JSON.stringify(f));
ok(prep().modelUnits.find((u) => u.name === 'AHU-2').why === 'load' && controlRoom(prep().text).startsWith('Zone ' + loadRoom + ' '), 'relinked: AHU-1 is back to the rule, AHU-2 ignores it');
await change(RS.setSensorUnit(s1, a1));
ok(findings().every((x) => x.vars.unit !== 'AHU-1') , 'linked and served: nothing said of AHU-1');
await change(EQ.placeEquipment({ storey, kind: 'sensor', values: {}, x: xOf(loadRoom), y: 3000, z: 1500, tag: 'T2' }));
await change(RS.setSensorUnit(equipment('T2').guid, a1));
f = findings();
ok(f.some((x) => x.code === 'sensor.second' && x.vars.sensor === 'T2'), 'a second sensor on one unit: a problem', JSON.stringify(f));
const probs = PM.sensorProblems([...f, { code: 'sensor.notserved', ids: [1, 2], vars: { unit: 'U', sensor: 'S', room: '' } }], { words: STR.UT });
ok(probs.every((p) => p.text && !/\{|mep\./.test(p.text)) && probs.some((p) => p.code === 'sensor.none' && p.severity === 'note') && probs.some((p) => p.severity === 'warning'), 'problems in words; the missing sensor is a note', probs.map((p) => p.text).join(' | '));
ok(ed.model && findings().length === f.length, 'reading twice says the same');

// saved, reopened, the IFC
const bytes = ed.saveBytes ? ed.saveBytes() : ed.api.SaveModel(ed.mid);
const text = new TextDecoder().decode(bytes);
ok(/IFCSENSOR\([^;]*\.TEMPERATURESENSOR\.\)/.test(text) && /IFCRELFLOWCONTROLELEMENTS\(/.test(text), 'IFC: a temperature sensor and the standard control relation');
ok((text.match(/IFCRELFLOWCONTROLELEMENTS\(/g) || []).length === 1, 'one relation for the unit, both sensors in it');
const re = await open(bytes);
ok(sensors(re).map((s) => s.tag + ':' + (s.unit === a1) + ':' + s.roomName).join() === `T1:true:${other},T2:true:${loadRoom}`, 'reopened: sensors, rooms and links', JSON.stringify(sensors(re)));
ok(controlRoom(prep(re).text).startsWith('Zone ' + other + ' '), 'reopened: the same control zone');
// another tool's file: the relation only, no property of ours
const foreign = await open(new TextEncoder().encode(text.replace(/IFCPROPERTYSINGLEVALUE\('Controls',\$,IFCLABEL\('[^']*'\),\$\)/g, "IFCPROPERTYSINGLEVALUE('X',$,IFCLABEL(''),$)")));
ok(sensors(foreign).every((s) => s.unit === a1), 'IFC in: the link read from the standard relation alone');

// unlink and remove
await change(RS.setSensorUnit(equipment('T2').guid, null));
await change(EQ.removeEquipment([equipment('T2').guid]));
ok(sensors().length === 1 && sensors()[0].unit === a1, 'the second sensor taken away');
await change(EQ.removeEquipment([a1]));
ok(sensors()[0].unit === '' && !/IFCRELFLOWCONTROLELEMENTS\(/.test(new TextDecoder().decode(ed.api.SaveModel(ed.mid))), 'the unit removed: the sensor controls nothing, no relation left');

// no sensor = the same file, byte for byte (the time in the header is not part of the energy file)
const fresh = await placeUnits({ WebIFC, ed: await open(new TextEncoder().encode(unitBuilding())), D });
await change(EQ.placeEquipment({ storey: OPS.snapshotModel(fresh).levels[0].guid, kind: 'sensor', values: {}, x: 2500, y: 1000, z: 1500, tag: 'T9' }), fresh);
ok(prep(fresh).text === before.design.text && prep(fresh, { mode: 'year' }).text === before.year.text, 'a sensor that controls nothing: the file of the units without it, byte for byte');

// ---------------------------------------------------------------- the engine
const bin = process.env.EP_NATIVE;
if (bin && fs.existsSync(bin)) {
  // one unit, two rooms: room 1 with a large south window, room 2 with none
  const e2 = await placeUnits({ WebIFC, ed: await open(new TextEncoder().encode(unitBuilding())), D });
  const st = OPS.snapshotModel(e2).levels[0].guid;
  await change(EQ.removeEquipment([equipment('AHU-2', e2).guid]), e2);
  const made = await quietly(() => e2.modelChange(OPS.drawWalls({ storey: st, segs: [{ a: [0, -100], b: [5000, -100] }], height: 3000 }), { label: 'x' }));
  const wall = OPS.snapshotModel(e2).walls?.[0]?.guid;
  await change(OPS.placeOpening({ wall, typeKey: 'win-fixed', offset: 2500, width: 4400, height: 2200, sill: 500 }), e2);
  await change(EQ.placeEquipment({ storey: st, kind: 'sensor', values: {}, x: 7500, y: 2000, z: 1500, tag: 'T1' }), e2);
  await change(RS.setSensorUnit(equipment('T1', e2).guid, equipment('AHU-1', e2).guid), e2);
  const root = path.dirname(bin), epw = process.env.EP_WEATHER || path.join(root, 'WeatherData', 'USA_IL_Chicago-OHare.Intl.AP.725300_TMY3.epw');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1617-'));
  const run = async (label) => {
    const r = prep(e2, { mode: 'year' });
    // a summer week instead of the year
    const idf = (r.text + r.setpointAsk).replace(/(RunPeriod,\s*\n\s*Year,\s*\n\s*)1,(\s*\n\s*)1,([^\n]*\n[^\n]*\n\s*)12,(\s*\n\s*)31,/, '$17,$210,$37,$416,');
    ok(/RunPeriod,\s*\n\s*Year,\s*\n\s*7,\s*\n\s*10,/.test(idf), label + ': the run period is a summer week', idf.match(/RunPeriod,[^;]*;/)?.[0]);
    const dir = path.join(work, label); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'in.idf'), idf);
    try { execFileSync(bin, ['-w', epw, '-d', dir, path.join(dir, 'in.idf')], { stdio: 'ignore', timeout: 100000 }); } catch { /* the err file says */ }
    const read = (n) => { try { return fs.readFileSync(path.join(dir, n), 'utf8'); } catch { return ''; } };
    const err = EP.parseErr(read('eplusout.err'));
    ok(err.completed && err.severe === 0 && !err.fatal, label + ': 0 severe, 0 fatal', err.messages.join(' | '));
    const eso = read('eplusout.eso'), hours = UN.setpointsFromEso(EP.parseEso(eso));
    // the mean temperature of each room is not asked for by the file: run once more with it, for "colder than before"
    const t = idf + '\nOutput:Variable,\n  *,\n  Zone Mean Air Temperature,\n  RunPeriod;\n';
    const d2 = path.join(work, label + 't'); fs.mkdirSync(d2); fs.writeFileSync(path.join(d2, 'in.idf'), t);
    try { execFileSync(bin, ['-w', epw, '-d', d2, path.join(d2, 'in.idf')], { stdio: 'ignore', timeout: 100000 }); } catch { /* */ }
    const temps = EP.parseEso(fs.readFileSync(path.join(d2, 'eplusout.eso'), 'utf8'));
    const table = r.units[0].rooms.map((x) => { const zone = [...r.zoneOf].find(([, z]) => z.id === x.id)[0]; const h = hours.get(zone); return { room: x.name, aboveH: h?.aboveH, belowH: h?.belowH, meanC: temps.get(zone + '|Zone Mean Air Temperature [C]') }; });
    console.log('  ' + label + ' (windows ' + r.windows + ', run from room ' + r.modelUnits[0].controlName + ', warnings ' + err.warnings + ')');
    for (const x of table) console.log('    room ' + x.room + ': above cooling ' + x.aboveH?.toFixed(1) + ' h, below heating ' + x.belowH?.toFixed(1) + ' h, mean ' + x.meanC?.toFixed(2) + ' °C');
    return { r, glazed: table.find((x) => x.room === '1'), dark: table.find((x) => x.room === '2') };
  };
  const a = await run('sensor-windowless');
  ok(a.r.windows === 1 && a.r.units[0].rooms.length === 2, 'one unit, two rooms, one window', a.r.windows);
  ok(a.glazed.aboveH > 10 && a.dark.aboveH < a.glazed.aboveH / 10, 'sensor in the windowless room: the glazed room is above its cooling setpoint, the sensor\'s room nearly never', `${a.glazed.aboveH} / ${a.dark.aboveH}`);
  await change(EQ.changeEquipment(equipment('T1', e2).guid, { x: 2500 }), e2);
  const b = await run('sensor-glazed');
  ok(b.glazed.aboveH < a.glazed.aboveH / 2, 'sensor in the glazed room: its hours above the cooling setpoint drop', `${a.glazed.aboveH} -> ${b.glazed.aboveH}`);
  ok(b.dark.meanC < a.dark.meanC - 0.3, 'and the windowless room is colder than before', `${a.dark.meanC} -> ${b.dark.meanC}`);
  fs.rmSync(work, { recursive: true, force: true });
} else console.log('EP_NATIVE not set: the engine is not run here');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
