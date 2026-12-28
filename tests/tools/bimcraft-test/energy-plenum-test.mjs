#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/*
 * MW.1616 return air through the ceiling space in the energy simulation file: rooms cut at the ceiling, the two zones' volumes and surfaces,
 * the ceiling written once for each side, one ceiling space for two rooms of a unit, the refusals, Ducted unchanged; and, with
 * EP_NATIVE=<path to energyplus 26.2.0>, the files run by the engine (top floor and middle floor; design days and a year).
 *   node tools/bimcraft-test/energy-plenum-test.mjs
 *   EP_NATIVE=~/cc-energy-engine/EnergyPlus-…/energyplus [EP_CASES=top,middle] node tools/bimcraft-test/energy-plenum-test.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { plenumBuilding } from './energy-plenum-model.mjs';
import { placeUnits } from './energy-units-model.mjs';
import { objects, nodeFaults } from './energy-units-check.mjs';

const D = new URL('../../public_html/assets/apps/bimcraft/dev/', import.meta.url);
globalThis.document ??= { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
const WebIFC = await import(new URL('ifc/api.js', D));
const { IfcModel } = await import(new URL('ifc-model.js', D));
const { IfcEditor } = await import(new URL('ifc-edit.js', D));
const EP = await import(new URL('energy-ep.js', D));
const PL = await import(new URL('energy-ep-plenum.js', D));
const UN = await import(new URL('energy-ep-units.js', D));
const EQ = await import(new URL('mep/equipment.js', D));
const { ModelWriter } = await import(new URL('model-write.js', D));
const quietly = async (fn) => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };
const open = async (bytes) => quietly(async () => { const m = await IfcModel.create(WebIFC, null); await m.load(bytes); return new IfcEditor(WebIFC, m); });

let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) pass++; else { fail++; console.log('FAIL ' + n + (d ? ' (' + d + ')' : '')); } };

const build = async (opts) => placeUnits({ WebIFC, ed: await open(new TextEncoder().encode(plenumBuilding(opts))), D });
const ahu = (ed, tag) => EQ.readEquipment(new ModelWriter(WebIFC, ed.api, ed.mid)).find((e) => e.tag === tag).guid;
const setUnit = (ed, tag, values) => quietly(() => ed.modelChange(EQ.changeEquipment(ahu(ed, tag), { values }), { label: 'x' }));
const model = (ed, more = {}) => EP.prepareModel(WebIFC, ed.api, ed.mid, { name: 'Plenum', ...more });

// ---------------------------------------------------------------- the surfaces of a file
/** BuildingSurface:Detailed → { name, kind, zone, bc, other, cons, P } */
const surfacesOf = (text) => objects(text).filter((o) => o[0] === 'BuildingSurface:Detailed').map((o) => {
  const n = Number(o[11]), P = [];
  for (let i = 0; i < n; i++) P.push([Number(o[12 + i * 3]), Number(o[13 + i * 3]), Number(o[14 + i * 3])]);
  return { name: o[1], kind: o[2], cons: o[3], zone: o[4], bc: o[6], other: o[7], P };
});
/** Volume by the divergence theorem (the surfaces' outward faces). */
const volume = (list) => list.reduce((v, s) => { for (let i = 1; i + 1 < s.P.length; i++) { const [a, b, c] = [s.P[0], s.P[i], s.P[i + 1]]; v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return v; }, 0);
const closed = (list) => {
  const use = new Map(), k = (p) => p.map((v) => Math.round(v * 1000)).join(',');
  for (const s of list) for (let i = 0; i < s.P.length; i++) { const e = [k(s.P[i]), k(s.P[(i + 1) % s.P.length])].sort().join('|'); use.set(e, (use.get(e) || 0) + 1); }
  return [...use.values()].every((n) => n === 2);
};

// ---------------------------------------------------------------- one box room: ceiling at 2.7 under 3.3
const one = await build({ ceilings: [{}, null, null, null, null] });
await setUnit(one, 'AHU-1', { returnPath: 'ceiling' });
const a = model(one);
const sa = surfacesOf(a.text);
const roomZone = [...a.zoneOf.keys()].length;
ok(a.ok && roomZone === 5 && a.ceilingSpaces.length === 1, 'five rooms and one ceiling space', `${roomZone} ${a.ceilingSpaces}`);
const space = a.ceilingSpaces[0], room = sa.find((s) => s.kind === 'Ceiling')?.zone;
const low = sa.filter((s) => s.zone === room), up = sa.filter((s) => s.zone === space);
const vl = Math.abs(volume(low)), vu = Math.abs(volume(up));
ok(Math.abs(vl - 5 * 4 * 2.7) < 0.01 && Math.abs(vu - 5 * 4 * 0.6) < 0.01 && Math.abs(vl + vu - 66) / 66 < 0.01, 'the two volumes add up to the room\'s', `${vl} + ${vu}`);
ok(closed(low) && closed(up), 'both zones close: every edge is shared by two surfaces', `${closed(low)} ${closed(up)} ${low.length} ${up.length}`);
const ceil = sa.filter((s) => s.kind === 'Ceiling'), floors = up.filter((s) => s.kind === 'Floor');
ok(ceil.length === 1 && floors.length === 1 && ceil[0].bc === 'Surface' && ceil[0].other === floors[0].name && floors[0].other === ceil[0].name && floors[0].bc === 'Surface', 'the ceiling is written once for each side, each naming the other');
ok(ceil[0].P.map((p) => p.join()).join(';') === floors[0].P.slice().reverse().map((p) => p.join()).join(';') && ceil[0].P.every((p) => Math.abs(p[2] - Math.min(...low.flatMap((s) => s.P.map((q) => q[2]))) - 2.7) < 1e-3), 'with the points in opposite order, 2.7 m above the floor');
ok(objects(a.text).some((o) => o[0] === 'Construction' && o[1] === ceil[0].cons), 'the ceiling has its construction');
ok(a.unitNotes.some((n) => n.key === 'epp.note.tile') && a.unitNotes.some((n) => n.key === 'epp.note.split' && n.vars.h === 2.7), 'notes: split at 2.7 m, a light tile', JSON.stringify(a.unitNotes));
// room 2 is on the same unit and has no ceiling: it keeps a ducted return
ok(a.unitNotes.some((n) => n.key === 'epp.note.none' && n.vars.room === '2'), 'a room with no ceiling keeps a ducted return, said');
const ob = objects(a.text), plen = ob.find((o) => o[0] === 'AirLoopHVAC:ReturnPlenum'), mixer = ob.find((o) => o[0] === 'AirLoopHVAC:ZoneMixer' && o[1] === 'AHU-1 return mixer');
ok(plen && plen[2] === space && mixer.includes(plen[4]) && mixer.length === 5, 'the return plenum feeds the mixer beside the ducted room', JSON.stringify([plen, mixer]));
ok(!ob.some((o) => /^ZoneControl:Thermostat|^ZoneHVAC:Equipment|^Sizing:Zone/.test(o[0]) && o.includes(space)), 'the ceiling space has no thermostat, equipment or zone sizing');
ok(!nodeFaults(a.text).length, 'every node joined', nodeFaults(a.text).slice(0, 4).join(' | '));

// ---------------------------------------------------------------- two rooms of a unit share one space; the refusals
const two = await build({ ceilings: [{}, {}, { share: 0.6 }, { z: 3250 }, {}] });
await setUnit(two, 'AHU-1', { returnPath: 'ceiling' });
await setUnit(two, 'AHU-2', { returnPath: 'ceiling' });
const b = model(two), sb = surfacesOf(b.text);
ok(b.ceilingSpaces.length === 1 && sb.filter((s) => s.kind === 'Ceiling').length === 2 && objects(b.text).filter((o) => o[0] === 'AirLoopHVAC:ReturnPlenum').length === 1, 'two rooms of one unit: one ceiling space, one return plenum', String(b.ceilingSpaces));
const shared = sb.filter((s) => s.zone === b.ceilingSpaces[0] && s.kind === 'Wall' && s.P.every((p) => Math.abs(p[0] - 5) < 1e-6));
ok(!shared.length && Math.abs(Number(objects(b.text).find((o) => o[0] === 'Zone' && o[1] === b.ceilingSpaces[0])[9]) - 24) < 0.01, 'the walls between the two parts drop out; the space\'s volume is stated (24 m³)', String(shared.length));
ok(b.unitNotes.some((n) => n.key === 'epp.note.cover' && n.vars.room === '3' && n.vars.pct === 60), 'a ceiling over 60 % of the floor: ducted, said', JSON.stringify(b.unitNotes.filter((n) => /epp/.test(n.key))));
ok(b.unitNotes.some((n) => n.key === 'epp.note.low' && n.vars.room === '4'), 'less than 100 mm above the ceiling: ducted, said');
const none = await build({ ceilings: [null, null, null, null, null] });
await setUnit(none, 'AHU-1', { returnPath: 'ceiling' });
const n0 = model(none);
ok(n0.ceilingSpaces.length === 0 && n0.unitNotes.filter((n) => n.key === 'epp.note.none').length === 2, 'no ceiling element: ducted, said for each room');

// ---------------------------------------------------------------- Ducted: the file of MW.1615
const plain = await build({});
const before = model(plain).text, beforeYear = model(plain, { mode: 'year' }).text;
await setUnit(plain, 'AHU-1', { returnPath: 'ducted' });
ok(model(plain).text === before && model(plain, { mode: 'year' }).text === beforeYear && !/ReturnPlenum|ceiling space/.test(before + beforeYear), 'Ducted typed or not: the same bytes, no plenum');

// ---------------------------------------------------------------- the lighting share
await setUnit(plain, 'AHU-1', { returnPath: 'ceiling' });
const lights = (r) => objects(r.text).filter((o) => o[0] === 'Lights').map((o) => o.slice(8, 11).join('/'));
ok(lights(model(plain, { mode: 'year', inputs: { lightsToCeiling: 0.3 } })).join() === '0.3/0.14/0.42,0.3/0.14/0.42,0/0.2/0.6,0/0.2/0.6,0/0.2/0.6', 'the share is the return air fraction of the rooms with such a return only', lights(model(plain, { mode: 'year', inputs: { lightsToCeiling: 0.3 } })).join());
ok(lights(model(plain, { mode: 'year' })).every((x) => x === '0/0.2/0.6'), 'no share typed: the lights as before');
await setUnit(plain, 'AHU-1', { returnPath: '' });

// ---------------------------------------------------------------- a ceiling made by the Ceiling tool's own operation
const OPS = await import(new URL('model-ops.js', D));
const tool = await build({ ceilings: [null, null, null, null, null] });
const storey = OPS.snapshotModel(tool).levels[0].guid;
await quietly(() => tool.modelChange(OPS.placeCeiling({ storey, mode: 'outline', points: [[0, 0], [5000, 0], [5000, 4000], [0, 4000]], height: 2700, thickness: 15 }), { label: 'x' }));
await setUnit(tool, 'AHU-1', { returnPath: 'ceiling' });
const tm = model(tool);
ok(tm.ceilingSpaces.length === 1 && tm.unitNotes.some((n) => n.key === 'epp.note.split' && n.vars.room === '1' && n.vars.h === 2.7), 'a ceiling drawn by the Ceiling operation is found, at its height', JSON.stringify(tm.unitNotes.filter((n) => /epp/.test(n.key))));

// ---------------------------------------------------------------- a window across the ceiling
const win = await build({ ceilings: [{}, null, null, null, null], windows: [{ room: 0, sill: 2000, height: 1000 }] });
await setUnit(win, 'AHU-1', { returnPath: 'ceiling' });
const wm = model(win, { gains: true }), ws = surfacesOf(wm.text), floorZ = Math.min(...ws.flatMap((s) => s.P.map((q) => q[2])));
const glass = objects(wm.text).filter((o) => o[0] === 'FenestrationSurface:Detailed');
const zs = glass.length ? [0, 1, 2, 3].map((i) => Number(glass[0][12 + i * 3]) - floorZ) : [];
ok(wm.windows === 1 && Math.abs(Math.max(...zs) - 2.69) < 0.002 && Math.abs(Math.min(...zs) - 1.69) < 0.002 && wm.unitNotes.some((n) => n.key === 'epp.note.window'), 'a window across the ceiling is moved under it, its size kept, and noted', JSON.stringify([wm.windows, zs, wm.skipped]));

// ---------------------------------------------------------------- saved and reopened
const bytes = await quietly(() => (two.save ? two.save() : two.api.SaveModel(two.mid)));
const again = await open(bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(bytes.text ?? bytes));
ok(EQ.readEquipment(new ModelWriter(WebIFC, again.api, again.mid)).find((e) => e.tag === 'AHU-1').values.returnPath === 'ceiling', 'saved to IFC and reopened: the choice is back');

// ---------------------------------------------------------------- the run's records
const eso = ['6,1,Environment', '7,1,AHU return node,System Node Temperature [C] !Hourly', '8,1,ZONE A,Zone Mean Air Temperature [C] !Hourly', '9,1,SPACE,Zone Mean Air Temperature [C] !Hourly', 'End of Data Dictionary',
  '1,Heating design day,0', '2,1', '7,30', '8,20', '9,20', '1,Cooling design day,0', '2,1', '7,26', '8,24', '9,28', '2,1', '7,27', '8,24', '9,30', 'End of Data'].join('\n');
const back = PL.returnFromEso(eso, [{ name: 'AHU', node: 'AHU return node', rooms: [{ zone: 'Zone A', share: 1 }], spaces: ['Space'] }]).get('AHU');
ok(back && back.riseMean === 2.5 && back.riseMax === 3 && back.spaceMean === 29 && back.spaceMax === 30, 'rise and space temperature from the cooling design day', JSON.stringify(back));

// ---------------------------------------------------------------- the engine
const bin = process.env.EP_NATIVE;
if (bin && fs.existsSync(bin)) {
  const root = path.dirname(bin), epw = process.env.EP_WEATHER || path.join(root, 'WeatherData', 'USA_IL_Chicago-OHare.Intl.AP.725300_TMY3.epw');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1616-'));
  const run = (label, r, args) => {
    const dir = path.join(work, label); fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, 'in.idf'), r.text);
    try { execFileSync(bin, [...args, '-d', dir, path.join(dir, 'in.idf')], { stdio: 'ignore', timeout: 100000 }); } catch { /* the err file says */ }
    const read = (n) => { try { return fs.readFileSync(path.join(dir, n), 'utf8'); } catch { return ''; } };
    const err = EP.parseErr(read('eplusout.err'));
    ok(err.completed && err.severe === 0 && !err.fatal, label + ': the engine completes with 0 severe and 0 fatal', err.messages.join(' | '));
    console.log('  ' + label + ': severe ' + err.severe + ', fatal ' + (err.fatal ? 'yes' : 0) + ', warnings ' + err.warnings);
    if (process.env.EP_WARN) console.log(read('eplusout.err').split('\n').filter((l) => /\*\*/.test(l)).slice(0, 40).join('\n'));
    return { err, eio: read('eplusout.eio'), eso: read('eplusout.eso'), back: PL.returnFromEso(read('eplusout.eso'), r.returns) };
  };
  const wanted = (process.env.EP_CASES || 'top,middle').split(',');
  run('window-and-tool-ceiling', wm, ['-D']); run('tool-ceiling', tm, ['-D']);
  for (const floor of wanted) {
    const ed = await build({ above: floor === 'middle' });
    const ducted = { design: model(ed, { gains: true }), year: model(ed, { mode: 'year' }) };
    await setUnit(ed, 'AHU-1', { returnPath: 'ceiling' });
    const made = (mode, share) => model(ed, { mode, gains: true, inputs: { lightsToCeiling: share } });
    const d0 = run(floor + '-design', made('design', 0), ['-D']), d3 = run(floor + '-design-lights', made('design', 0.3), ['-D']), dd = run(floor + '-ducted', ducted.design, ['-D']);
    run(floor + '-year', made('year', 0.3), ['-w', epw]);
    const r0 = d0.back.get('AHU-1'), r3 = d3.back.get('AHU-1');
    console.log('    ' + floor + ' return rise (K mean / peak): share 0 ' + r0?.riseMean.toFixed(3) + ' / ' + r0?.riseMax.toFixed(3) + ', share 0.3 ' + r3?.riseMean.toFixed(3) + ' / ' + r3?.riseMax.toFixed(3)
      + '; ceiling space °C ' + r0?.spaceMean.toFixed(2) + ' / ' + r0?.spaceMax.toFixed(2));
    const zs = (x) => { const m = EP.parseSizing(x.eio); return [...m].filter(([z]) => /^ZONE [12] /.test(z)).reduce((s, [, v]) => s + v.cooling, 0); };
    const coil = (x) => UN.unitSizesFromEio(x.eio).get('AHU-1')?.coolW;
    console.log('    ' + floor + ' rooms cooling load W: ducted ' + zs(dd).toFixed(0) + ', ceiling ' + zs(d0).toFixed(0) + '; cooling coil W: ducted ' + coil(dd)?.toFixed(0) + ', ceiling ' + coil(d0)?.toFixed(0));
    ok(r0 && r3 && r3.riseMax > r0.riseMax && r3.riseMean > r0.riseMean, floor + ': with a lighting share of 0.3 the return rise is larger than with 0');
    if (floor === 'top') ok(r0?.riseMax > 0 && zs(d0) < zs(dd) && Math.abs(coil(d0) - coil(dd)) > 1, 'under the roof: return warmer at the unit, rooms\' cooling load lower, coil load differs');
  }
  if (!process.env.EP_KEEP) fs.rmSync(work, { recursive: true, force: true }); else console.log(work);
} else console.log('EP_NATIVE not set: the engine is not run here');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
