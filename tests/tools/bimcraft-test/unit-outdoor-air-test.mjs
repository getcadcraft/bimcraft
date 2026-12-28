#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* MW.1562 a unit's outdoor air and the heat it needs: formula, heating fallback, sum, notes, values in the file. node tools/bimcraft-test/unit-outdoor-air-test.mjs */
const D = new URL('../../public_html/assets/apps/bimcraft/dev/', import.meta.url);
globalThis.document ??= { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null };
const U = await import(new URL('mep/unit-air.js', D));
let pass = 0, fail = 0;
const ok = (c, n, d = '') => { if (c) pass++; else { fail++; console.log('FAIL ' + n + ' ' + d); } };
const near = (a, b, t = 0.5) => Math.abs(a - b) <= t;
const rooms = (ach) => [{ storey: 1, ti: 20, ach }];
const run = (units, extra = {}) => U.outdoorAirHeat({ units, rooms: rooms(0.5), ti: 20, te: -10, ...extra });
const one = run([{ key: 'a', storey: 1, outdoorAir: 500 }]);
ok(near(one.total, 18108) && near(one.rows[0].watts, 18108), '500 L/s, 20 inside, -10 outside: 1.2 x 1006 x 0.5 x 30 = 18 108 W', one.total);
ok(near(run([{ key: 'a', storey: 1, outdoorAir: 500, outdoorAirHeating: 200 }]).total, 7243.2), 'the heating value wins: 7.2 kW');
ok(run([{ key: 'a', storey: 1, outdoorAir: 500, outdoorAirHeating: 0 }]).total === 0, 'a heating value of 0 is a value');
ok(near(run([{ key: 'a', storey: 1, outdoorAirHeating: 200 }]).total, 7243.2), 'the heating value alone counts');
ok(near(run([{ key: 'a', storey: 1, outdoorAir: 500 }, { key: 'b', storey: 1, outdoorAir: 200 }]).total, 25351.2), 'two units add up');
ok(run([{ key: 'a', storey: 1, scheduledFlow: 800 }]).rows.length === 0 && run([]).total === 0, 'a unit that states no outdoor air is left out');
const mean = U.outdoorAirHeat({ units: [{ key: 'a', storey: 1, outdoorAir: 1000 }, { key: 'b', storey: 3, outdoorAir: 1000 }], rooms: [{ storey: 1, ti: 18, ach: 0 }, { storey: 1, ti: 22, ach: 0 }, { storey: 2, ti: 30, ach: 0 }], ti: 21, te: 0 });
ok(mean.rows[0].ti === 20 && mean.rows[0].rooms === 2 && mean.rows[1].ti === 21 && mean.rows[1].rooms === 0, 'inside: the mean of the rooms on the unit\'s level; the project\'s when it has none', JSON.stringify(mean.rows));
ok(one.doubleCount === true, 'rooms at 0.5 air changes: counted twice');
ok(!run([{ key: 'a', storey: 1, outdoorAir: 500 }], { rooms: rooms(0.2) }).doubleCount && !run([{ key: 'a', storey: 1, outdoorAir: 500 }], { rooms: rooms(0.3) }).doubleCount, 'gone at 0.2 (and 0.3 is leakage)');
ok(!run([{ key: 'a', storey: 1, outdoorAir: 0 }]).doubleCount, 'no outdoor air, no double counting');
ok(U.outdoorOverScheduled({ outdoorAir: 900, scheduledFlow: 800 }).length === 1 && U.outdoorOverScheduled({ outdoorAir: 500, outdoorAirHeating: 900, scheduledFlow: 800 })[0].key === 'outdoorAirHeating'
  && !U.outdoorOverScheduled({ outdoorAir: 800, scheduledFlow: 800 }).length && !U.outdoorOverScheduled({ outdoorAir: 900 }).length, 'more outdoor air than scheduled airflow is named; equal or none typed is not');

// the values in the file
const WebIFC = await import(new URL('ifc/api.js', D));
const { IfcModel } = await import(new URL('ifc-model.js', D));
const { IfcEditor } = await import(new URL('ifc-edit.js', D));
const N = await import(new URL('new-model.js', D));
const OPS = await import(new URL('model-ops.js', D));
const EQ = await import(new URL('mep/equipment.js', D));
const { ModelWriter } = await import(new URL('model-write.js', D));
const open = async (bytes) => { const log = console.log; console.log = () => {}; try { const m = await IfcModel.create(WebIFC, null); await m.load(bytes); return new IfcEditor(WebIFC, m); } finally { console.log = log; } };
const read = (ed) => EQ.readEquipment(new ModelWriter(WebIFC, ed.api, ed.mid));
const ed = await open(new TextEncoder().encode(N.newBuilding({ name: 'OA', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'oa.ifc', now: new Date('2026-12-24T12:00:00Z') })));
const storey = OPS.snapshotModel(ed).levels[0].guid;
ed.modelChange(EQ.placeEquipment({ storey, kind: 'ahu', values: { outdoorAir: 500, scheduledFlow: 800 }, x: 0, y: 0, tag: 'AHU-1' }), { label: 'x' });
let eq = read(ed)[0];
ok(eq.values.outdoorAir === 500 && eq.values.outdoorAirHeating === undefined, 'placed with outdoor air; heating empty', JSON.stringify(eq.values));
ed.modelChange(EQ.changeEquipment(eq.guid, { values: { outdoorAirHeating: 200 } }), { label: 'x' });
const log = console.log; console.log = () => {}; const bytes = ed.save ? await ed.save() : ed.api.SaveModel(ed.mid); console.log = log;
const again = read(await open(bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(bytes.text ?? bytes)))[0];
ok(again?.values.outdoorAir === 500 && again?.values.outdoorAirHeating === 200 && again?.values.scheduledFlow === 800, 'saved and reopened: the values are back', JSON.stringify(again?.values));
ed.modelChange(EQ.changeEquipment(eq.guid, { values: { outdoorAir: '' } }), { label: 'x' });
ok(read(ed)[0].values.outdoorAir === undefined && read(ed)[0].values.outdoorAirHeating === 200, 'an emptied value is taken away');
ok(EQ.equipmentValues('pump', { outdoorAir: 5 }).outdoorAir === undefined && EQ.equipmentValues('fan', { outdoorAir: 0 }).outdoorAir === 0, 'only units that handle air keep it');
let threw = false; try { EQ.equipmentValues('ahu', { outdoorAir: -1 }); } catch { threw = true; }
ok(threw, 'a negative flow is refused');
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
