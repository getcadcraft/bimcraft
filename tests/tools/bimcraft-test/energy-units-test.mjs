#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/*
 * MW.1615 air handling units in the energy simulation file: sections read and saved, rooms served (two units, five rooms, one room on neither),
 * the objects of the file for each section choice with every node joined, the file unchanged with the units off; and, with
 * EP_NATIVE=<path to energyplus 26.2.0>, each file run by the engine (design days and a year) and the fan, free cooling, heat recovery and
 * missing-coil figures checked.
 *   node tools/bimcraft-test/energy-units-test.mjs
 *   EP_NATIVE=~/cc-energy-engine/EnergyPlus-…/energyplus [EP_WEATHER=file.epw] [EP_CASES=default,gas] node tools/bimcraft-test/energy-units-test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { unitBuilding, placeUnits } from './energy-units-model.mjs';
import { objects, nodeFaults } from './energy-units-check.mjs';

const D = new URL('../../public_html/assets/apps/bimcraft/dev/', import.meta.url);
globalThis.document ??= { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
const WebIFC = await import(new URL('ifc/api.js', D));
const { IfcModel } = await import(new URL('ifc-model.js', D));
const { IfcEditor } = await import(new URL('ifc-edit.js', D));
const EP = await import(new URL('energy-ep.js', D));
const UN = await import(new URL('energy-ep-units.js', D));
const EQ = await import(new URL('mep/equipment.js', D));
const SEC = await import(new URL('mep/unit-sections.js', D));
const { ModelWriter } = await import(new URL('model-write.js', D));
const quietly = async (fn) => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };
const open = async (bytes) => quietly(async () => { const m = await IfcModel.create(WebIFC, null); await m.load(bytes); return new IfcEditor(WebIFC, m); });

let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) pass++; else { fail++; console.log('FAIL ' + n + (d ? ' (' + d + ')' : '')); } };

// ---------------------------------------------------------------- sections
ok(SEC.sectionsOf({}).assumed && SEC.sectionsOf({}).heating === 'water' && SEC.sectionsOf({}).cooling === 'water' && SEC.sectionsOf({}).outdoor === 'min' && SEC.sectionsOf({}).supply.pa === 500 && SEC.sectionsOf({}).supply.eff === 0.6 && !SEC.sectionsOf({}).returnFan && !SEC.sectionsOf({}).recovery, 'nothing typed: supply fan 500 Pa at 0.6, two water coils, fixed minimum, assumed');
ok(!SEC.sectionsOf({ heatCoil: 'gas' }).assumed && SEC.sectionsOf({ returnFan: 'fan' }).returnFan.pa === 250 && SEC.sectionsOf({ recovery: 'wheel' }).recovery.eff === 0.7 && SEC.sectionsOf({ oaMode: 'freetemp' }).highC === 24, 'typed sections and their defaults');
ok(SEC.sectionsOf({ oaMode: 'none', recovery: 'plate' }).recovery === null, 'no outdoor air: no heat recovery');
const kept = EQ.equipmentValues('ahu', { heatCoil: 'electric', supplyPa: '650', oaHighC: 22, scheduledFlow: 800 });
ok(kept.heatCoil === 'electric' && kept.supplyPa === 650 && kept.oaHighC === 22 && kept.coolCoil === undefined, 'an air handler keeps only what was typed', JSON.stringify(kept));
for (const bad of [{ heatCoil: 'steam' }, { supplyEff: 2 }, { supplyPa: -1 }, { recovery: 'x' }]) { let t = false; try { EQ.equipmentValues('ahu', bad); } catch { t = true; } ok(t, 'refused: ' + JSON.stringify(bad)); }
ok(EQ.equipmentValues('fan', { heatCoil: 'gas' }).heatCoil === undefined, 'only an air handler has sections');

// ---------------------------------------------------------------- rooms served
const base = await open(new TextEncoder().encode(unitBuilding()));
const ed = await placeUnits({ WebIFC, ed: base, D });
const names = (u) => u.rooms.map((r) => r.name).sort().join(',');
const all = EP.prepareModel(WebIFC, ed.api, ed.mid, { name: 'Units' });
ok(all.ok && all.zones === 5 && all.modelUnits.length === 2, 'five rooms, two units', `${all.zones} ${all.modelUnits?.length}`);
const [a1, a2] = [...all.modelUnits].sort((a, b) => a.name.localeCompare(b.name));
ok(a1 && a2 && a1.name === 'AHU-1' && names(a1) === '1,2' && names(a2) === '3,4', 'AHU-1 serves rooms 1 and 2, AHU-2 rooms 3 and 4; room 5 on neither', all.modelUnits.map((u) => u.name + ':' + names(u)).join(' '));
ok(a1.flowLps === 800 && Math.abs(a1.rooms.find((r) => r.name === '1').share - 0.25) < 1e-9 && a1.oaLps === 200, 'scheduled airflow, share by terminal airflow (100 of 400), outdoor air', JSON.stringify(a1.rooms));
ok(all.unitNotes.some((n) => n.key === 'epu.note.assumed' && n.vars.unit === 'AHU-2') && all.unitNotes.some((n) => n.key === 'epu.note.noflow' && n.vars.unit === 'AHU-2') && all.unitNotes.some((n) => n.key === 'epu.note.nooa'), 'AHU-2 has nothing typed: said', JSON.stringify(all.unitNotes));
ok(a1.control !== undefined && ['1', '2'].includes(a1.controlName), 'a unit is run from a room it serves', a1.controlName);
// claims between two units
const two = UN.unitsForEnergy({ rooms: [{ id: 1, name: 'A' }], units: [{ key: 'x', name: 'U1', values: {}, terminals: [{ id: 1, lps: 50, room: 1 }] }, { key: 'y', name: 'U2', values: {}, terminals: [{ id: 2, lps: 80, room: 1 }] }] });
ok(two.units.length === 1 && two.units[0].name === 'U2' && two.notes.some((n) => n.key === 'epu.note.shared') && two.notes.some((n) => n.key === 'epu.note.noroom' && n.vars.unit === 'U1'), 'a room on two units goes to the one with more airflow; the other reaches no room and is not written');
ok(UN.unitsForEnergy({ rooms: [], units: [{ key: 'x', name: 'U', values: {}, terminals: [{ id: 1, lps: 5, room: null }] }] }).units.length === 0, 'terminals in no room: not written');

// ---------------------------------------------------------------- the file
// the section choices; each is typed on AHU-1
export const CASES = {
  default: {},
  noheat: { heatCoil: 'none' },
  nocool: { coolCoil: 'none' },
  recirc: { oaMode: 'none' },
  freetemp: { oaMode: 'freetemp' },
  freeheat: { oaMode: 'freeheat' },
  plate: { recovery: 'plate' },
  wheel: { recovery: 'wheel', oaMode: 'freetemp' },
  return: { returnFan: 'fan' },
  electric: { heatCoil: 'electric' },
  gas: { heatCoil: 'gas' },
  dx: { coolCoil: 'dx' },
};
const eqs = EQ.readEquipment(new ModelWriter(WebIFC, ed.api, ed.mid));
const ahu1 = eqs.find((e) => e.tag === 'AHU-1').guid;
const CLEAR = Object.fromEntries(SEC.SECTION_FIELDS.map((f) => [f.key, '']));
const files = {};
const blank = EP.prepareModel(WebIFC, ed.api, ed.mid, { name: 'Units', units: false });
for (const [label, sec] of Object.entries(CASES)) {
  await quietly(() => ed.modelChange(EQ.changeEquipment(ahu1, { values: { ...CLEAR, ...sec } }), { label: 'x' }));
  const d = EP.prepareModel(WebIFC, ed.api, ed.mid, { name: 'Units' }), y = EP.prepareModel(WebIFC, ed.api, ed.mid, { name: 'Units', mode: 'year' });
  files[label] = { design: d, year: y };
  for (const [mode, r] of Object.entries(files[label])) { const faults = nodeFaults(r.text); ok(!faults.length, label + ' ' + mode + ': every node joined', faults.slice(0, 4).join(' | ')); }
}
const has = (label, type, name) => objects(files[label].design.text).some((o) => o[0] === type && (!name || o[1] === name));
const count = (text, type) => objects(text).filter((o) => o[0] === type).length;
ok(has('default', 'Coil:Cooling:Water', 'AHU-1 cooling coil') && has('default', 'Coil:Heating:Water', 'AHU-1 heating coil') && has('default', 'Fan:SystemModel', 'AHU-1 supply fan') && has('default', 'AirLoopHVAC:OutdoorAirSystem', 'AHU-1 outdoor air system'), 'default: fan, two water coils, outdoor air system');
ok(!has('default', 'Fan:SystemModel', 'AHU-1 return fan') && !has('default', 'HeatExchanger:AirToAir:SensibleAndLatent'), 'default: no return fan, no heat recovery');
ok(!has('noheat', 'Coil:Heating:Water', 'AHU-1 heating coil') && !/AHU-1 heating/.test(files.noheat.design.text), 'no heating coil: nothing of it in the file');
ok(!/AHU-1 cooling/.test(files.nocool.design.text), 'no cooling coil: nothing of it in the file');
ok(!/AHU-1 (outdoor|mixer|recovery)/.test(files.recirc.design.text) && !has('recirc', 'AirLoopHVAC:OutdoorAirSystem', 'AHU-1 outdoor air system'), 'all recirculated: no outdoor air system');
const ctl = (label) => objects(files[label].design.text).find((o) => o[1] === 'AHU-1 outdoor air controller');
ok(ctl('default')[8] === 'NoEconomizer' && ctl('freetemp')[8] === 'FixedDryBulb' && ctl('freetemp')[10] === '24' && ctl('freeheat')[8] === 'DifferentialEnthalpy' && ctl('default')[6] === '0.2', 'the controller\'s free cooling and minimum (200 L/s)', JSON.stringify(ctl('default')));
ok(has('plate', 'HeatExchanger:AirToAir:SensibleAndLatent') && has('wheel', 'HeatExchanger:AirToAir:SensibleAndLatent') && has('return', 'Fan:SystemModel', 'AHU-1 return fan') && has('electric', 'Coil:Heating:Electric') && has('gas', 'Coil:Heating:Fuel') && has('dx', 'Coil:Cooling:DX:SingleSpeed'), 'heat recovery, return fan, electric, gas, direct expansion objects');
ok(count(files.default.design.text, 'ZoneHVAC:IdealLoadsAirSystem') === 1 && /Zone 5 \d+ ideal/.test(files.default.design.text), 'ideal loads stay for the room without a unit only');
ok(count(files.default.design.text, 'AirLoopHVAC') === 2 && count(files.default.design.text, 'PlantLoop') === 2 && count(files.nocool.design.text, 'DistrictCooling') === 1, 'two air loops, one hot and one chilled water loop (AHU-2 keeps its water coils)');
ok(count(blank.text, 'ZoneHVAC:IdealLoadsAirSystem') === 5 && !/AirLoopHVAC|PlantLoop|Fan:SystemModel/.test(blank.text) && /SimulationControl,\n {2}Yes,\n {2}No,\n {2}No,/.test(blank.text), 'with the units off: five ideal loads, no loop, the sizing flags as before');
ok((files.default.year.text.match(/Fan Electricity Energy/g) || []).length === 2 && /Air System Outdoor Air Flow Fraction,\n {2}RunPeriod/.test(files.default.year.text) && !/Hourly/.test(files.default.year.text) && /Air System Outdoor Air Flow Fraction,\n {2}Hourly/.test(files.freetemp.year.text), 'a year asks for the unit figures; hour by hour only for free cooling');
// reading a run back
const eso = new Map([['AHU-1 SUPPLY FAN|Fan Electricity Energy [J]', 3.6e9], ['AHU-1 HEATING COIL|Heating Coil Heating Energy [J]', 7.2e9], ['AHU-1 COOLING COIL|Cooling Coil Total Cooling Energy [J]', 3.6e8], ['AHU-1 AIR LOOP|Air System Outdoor Air Flow Fraction []', 0.25], ['ZONE X IDEAL|Zone Ideal Loads Zone Total Heating Energy [J]', 1]]);
const hourly = ['7,1,AHU-1 AIR LOOP,Air System Outdoor Air Flow Fraction [] !Hourly', 'End of Data Dictionary', '1,Design day,0', '7,1.0', '1,Year,0', '7,0.2', '7,0.2', '7,0.6', '7,1.0', '7,0.2', 'End of Data'].join('\n');
const openH = UN.openHoursFromEso(hourly);
ok(openH.get('AHU-1') === 2, 'hours open: above the period\'s lowest, the design days left out', String(openH.get('AHU-1')));
const u = UN.unitsFromEso(eso, { open: openH }).get('AHU-1');
ok(u && u.fanKwh === 1000 && u.heatKwh === 2000 && u.coolKwh === 100 && u.oaFraction === 0.25 && u.econHours === 2 && UN.unitsFromEso(eso).size === 1, 'unitsFromEso: kWh, fraction, hours', JSON.stringify(u));
const sizes = UN.unitSizesFromEio(' Component Sizing Information, Coil:Heating:Water, AHU-1 HEATING COIL, Design Size Rated Capacity [W], 5230.5\n Component Sizing Information, Coil:Cooling:Water, AHU-1 COOLING COIL, Design Size Maximum Water Flow Rate [m3/s], 0.1\n Component Sizing Information, Coil:Cooling:DX:SingleSpeed, AHU-1 COOLING COIL, Design Size Gross Rated Total Cooling Capacity [W], 9000');
ok(sizes.get('AHU-1')?.heatW === 5230.5 && sizes.get('AHU-1')?.coolW === 9000, 'coil sizes from the eio', JSON.stringify(sizes.get('AHU-1')));

ok(UN.unitSizesFromEio(' Component Sizing Information, Coil:Cooling:Water, AHU-1 COOLING COIL, Design Size Design Coil Load [W], 28641.5').get('AHU-1')?.coolW === 28641.5, 'a chilled water coil\'s size is its design coil load');
// saved and reopened
await quietly(() => ed.modelChange(EQ.changeEquipment(ahu1, { values: { ...CLEAR, heatCoil: 'gas', recovery: 'wheel', oaMode: 'freeheat', oaHighC: 21 } }), { label: 'x' }));
const bytes = await quietly(() => (ed.save ? ed.save() : ed.api.SaveModel(ed.mid)));
const again = await open(bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(bytes.text ?? bytes));
const back = EQ.readEquipment(new ModelWriter(WebIFC, again.api, again.mid)).find((e) => e.tag === 'AHU-1').values;
const reread = EP.prepareModel(WebIFC, again.api, again.mid, { name: 'Units' });
ok(reread.modelUnits.map((x) => x.name + ':' + names(x)).sort().join(' ') === 'AHU-1:1,2 AHU-2:3,4', 'reopened: the same rooms are served (the geometry is moved near the origin then)', JSON.stringify(reread.modelUnits.map((x) => [x.name, names(x)])));
ok(back.heatCoil === 'gas' && back.recovery === 'wheel' && back.oaMode === 'freeheat' && back.oaHighC === 21 && back.scheduledFlow === 800, 'saved to IFC and reopened: the sections are back', JSON.stringify(back));

// ---------------------------------------------------------------- the engine
const bin = process.env.EP_NATIVE;
if (bin && fs.existsSync(bin)) {
  const root = path.dirname(bin), epw = process.env.EP_WEATHER || path.join(root, 'WeatherData', 'USA_IL_Chicago-OHare.Intl.AP.725300_TMY3.epw');
  console.log('engine run, weather ' + path.basename(epw));
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1615-'));
  const run = (label, text, args) => {
    const dir = path.join(work, label); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'in.idf'), text);
    try { execFileSync(bin, [...args, '-d', dir, path.join(dir, 'in.idf')], { stdio: 'ignore', timeout: 100000 }); } catch { /* the err file says */ }
    const read = (n) => { try { return fs.readFileSync(path.join(dir, n), 'utf8'); } catch { return ''; } };
    const err = read('eplusout.err');
    return { err: EP.parseErr(err), raw: err, eio: read('eplusout.eio'), eso: read('eplusout.eso') };
  };
  const wanted = process.env.EP_CASES ? process.env.EP_CASES.split(',') : Object.keys(CASES);
  const year = {};
  for (const label of wanted) {
    for (const mode of (process.env.EP_MODES || 'design,year').split(',')) {
      const r = run(label + '-' + mode, files[label][mode].text, mode === 'design' ? ['-D'] : ['-w', epw]);
      const clean = r.err.completed && r.err.severe === 0 && !r.err.fatal;
      ok(clean, label + ' ' + mode + ': the engine completes with 0 severe and 0 fatal', r.err.messages.join(' | '));
      console.log('  ' + label + ' ' + mode + ': severe ' + r.err.severe + ', fatal ' + (r.err.fatal ? 'yes' : 0) + ', warnings ' + r.err.warnings);
      if (process.env.EP_WARN && label === wanted[0]) console.log(r.raw.split('\n').filter((l) => /\*\*/.test(l)).slice(0, 60).join('\n'));
      if (mode === 'design') { const s = UN.unitSizesFromEio(r.eio); console.log('    sizes ' + JSON.stringify([...s])); ok(s.size >= 1, label + ': coil sizes in the eio'); }
      else {
        year[label] = UN.unitsFromEso(EP.parseEso(r.eso), { open: UN.openHoursFromEso(r.eso) });
        console.log('    ' + [...year[label]].map(([n, v]) => n + ' ' + Object.entries(v).map(([k, x]) => k + ' ' + Math.round(x * 100) / 100).join(', ')).join(' ; '));
      }
    }
  }
  const one = (label) => year[label]?.get('AHU-1');
  const expect = (CASES_FAN) => 0.8 * CASES_FAN / 0.6 * 8760 / 1000;   // 800 L/s × Pa ÷ efficiency × hours, kWh
  for (const label of wanted) if (one(label)) ok(Math.abs(one(label).fanKwh - expect(500)) / expect(500) < 0.05, label + ': supply fan within 5 % of airflow × rise ÷ efficiency × hours', one(label).fanKwh + ' against ' + expect(500));
  if (one('return')) ok(Math.abs(one('return').returnFanKwh - expect(250)) / expect(250) < 0.05, 'return fan within 5 %', one('return').returnFanKwh + ' against ' + expect(250));
  if (one('freetemp') && one('default')) ok(one('freetemp').coolKwh < one('default').coolKwh && one('freetemp').econHours > 0, 'free cooling: less cooling coil energy than the fixed minimum, hours open above 0', one('freetemp').coolKwh + ' < ' + one('default').coolKwh + ', ' + one('freetemp').econHours + ' h');
  if (one('freeheat') && one('default')) ok(one('freeheat').coolKwh < one('default').coolKwh && one('freeheat').econHours > 0, 'free cooling by heat content: the same', one('freeheat').coolKwh + ' < ' + one('default').coolKwh + ', ' + one('freeheat').econHours + ' h');
  if (one('plate') && one('default')) ok(one('plate').heatKwh < one('default').heatKwh, 'heat recovery lowers the heating coil energy', one('plate').heatKwh + ' < ' + one('default').heatKwh);
  if (one('wheel') && one('default')) ok(one('wheel').heatKwh < one('default').heatKwh, 'heat recovery with free cooling still lowers the heating coil energy', one('wheel').heatKwh + ' < ' + one('default').heatKwh);
  if (one('nocool')) ok(one('nocool').coolKwh === undefined, 'no cooling coil: no cooling reported');
  fs.rmSync(work, { recursive: true, force: true });
} else console.log('EP_NATIVE not set: the engine is not run here');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
