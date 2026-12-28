#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.574: ventilation need per room, what the terminals supply, duct speed against a limit (ventilation-need.js).  node tools/bimcraft-test/ventilation-need-test.mjs */
import path from 'node:path';
const APP = '/var/www/CADCRAFT/getcadcraft.com/public_html/assets/apps/bimcraft/dev';
const V = await import(path.join(APP, 'ventilation-need.js'));
const U = await import(path.join(APP, 'mep-calc-units.js'));
const { sectionLoss } = await import(path.join(APP, 'mep/sizing.js'));
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) pass++; else { fail++; console.log('FAIL ' + m + (d !== '' ? ' (' + d + ')' : '')); } };
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
const sq = (x0, y0, w, h) => [[x0, y0], [x0 + w, y0], [x0 + w, y0 + h], [x0, y0 + h]];
const room = { id: 'r1', name: 'Room', level: 'L0', use: 'office', areaM2: 20, volumeM3: 60, poly: sq(0, 0, 5000, 4000) };
const ach2 = { mode: 'ach', ach: 2 }, pp = { mode: 'people', perPersonLps: 10, perM2Lps: 1, areaPerPersonM2: 5 };
const term = (id, p, lps, system = 'supply', extra = {}) => ({ id, p, level: 'L0', lps, system, ...extra });

// 1: 5 x 4 x 3 m at 2 air changes = 120 m3/h = 33.3 L/s
ok(near(V.need(room, ach2).lps, 33.3333, 1e-3), 'acceptance 1: 33.3 L/s', V.need(room, ach2).lps);
// 2: 4 people, 10 L/s each + 1 L/s per m2 = 60
ok(near(V.need({ ...room, people: 4 }, pp).lps, 60, 1e-9), 'acceptance 2: 60 L/s');
ok(near(V.need(room, pp).lps, 4 * 10 + 20, 1e-9) && V.need(room, pp).people === 4, 'people from area / area per person');
const none = V.need(room, { ...pp, areaPerPersonM2: 0 });
ok(none.people === 0 && none.notes.includes('vent.nopeople') && near(none.lps, 20), 'no count and no area per person: 0 people with a note', JSON.stringify(none));
ok(V.need({ ...room, volumeM3: 0 }, ach2).notes.includes('vent.novolume'), 'no volume: a note');
ok(V.need(room, null).notes.includes('vent.norule'), 'no rule: a note');
// 3: one 40 L/s supply terminal: Short by 20; raised to 60: Meets
let r = V.rows([{ ...room, people: 4, use: 'office' }], { office: pp }, [term('t1', [2500, 2000], 40)]);
ok(!r.rows[0].meets && near(r.rows[0].shortLps, 20, 1e-9) && r.totals.short === 1, 'acceptance 3: Short by 20', JSON.stringify(r.rows[0]));
r = V.rows([{ ...room, people: 4, use: 'office' }], { office: pp }, [term('t1', [2500, 2000], 60)]);
ok(r.rows[0].meets && r.rows[0].shortLps === 0 && r.totals.short === 0, 'acceptance 3: 60 L/s meets');
ok(near(r.rows[0].achReached, 60 * 3.6 / 60), 'air changes reached = 3.6 per hour');
// a room with a need and no terminal is short by its whole need
r = V.rows([room], { all: ach2 }, []);
ok(!r.rows[0].meets && near(r.rows[0].shortLps, 33.3333, 1e-3) && r.rows[0].supplyLps === 0, 'no terminal: short by the whole need');
ok(V.rows([room], {}, []).rows[0].meets && V.rows([room], {}, []).rows[0].notes[0] === 'vent.norule', 'no rule row: needs nothing, says so');
// a terminal outside every room; on another level; exhaust apart; return not counted
const T = [term('out', [9000, 9000], 50), term('up', [1000, 1000], 30, 'supply', { level: 'L1' }), term('ex', [1000, 1000], 15, 'exhaust'), term('rt', [1000, 1000], 99, 'return'), term('oa', [1000, 1000], 25, 'outside')];
r = V.rows([room], { all: ach2 }, T);
ok(r.outsideTerminals.includes('out') && r.outsideTerminals.includes('up') && r.rows[0].supplyLps === 25 && r.rows[0].exhaustLps === 15, 'outside / other level / exhaust / return', JSON.stringify([r.outsideTerminals, r.rows[0].supplyLps, r.rows[0].exhaustLps]));
ok(r.totals.levels.L0 && near(r.totals.levels.L0.supply, 25) && near(r.totals.supply, 25), 'totals per level');
// boundary: UNTESTED against real model geometry; here only the rule: the neck decides, else the first room
const a = { ...room, id: 'a' }, b = { ...room, id: 'b', poly: sq(5000, 0, 5000, 4000) };
const edge = V.terminalsIn([a, b], [term('e1', [5000, 2000], 10, 'supply', { neck: [6000, 2000] }), term('e2', [5000, 1000], 7)]);
ok(edge.by.get('b').supply === 10 && edge.by.get('a').supply === 7, 'boundary terminal: neck room, else the first (boundary case untested on a real model)');
// 4: 200 mm round, 100 L/s: about 3.2 m/s; limit 3: over; limit 4: under; no limit: none
const sl = sectionLoss({ q: 100, shape: 'round', w: 200, h: 200, u: 'mm', mat: 'galv' });
const segs = [{ run: 'd1', size: 'Ø200', flow: 0.1, V: sl.V }];
ok(near(sl.V, 3.18, 0.02), 'acceptance 4: about 3.2 m/s', sl.V);
ok(V.ductRows(segs, { supply: 3 })[0].status === 'over' && V.ductRows(segs, { supply: 4 })[0].status === 'under' && V.ductRows(segs, {})[0].status === 'none', 'over / under / none');
ok(near(V.ductRows(segs, { supply: 3 })[0].flowLps, 100, 1e-9), 'duct flow in L/s');
// 5: feet and inches: the same rows in cfm and fpm
ok(U.show('airflow', 33.3333, true) === '71' && U.mark('airflow', true) === 'cfm' && U.show('airspeed', sl.V, true) === '627' && U.mark('airspeed', true) === 'ft/min', 'inch project: cfm and ft/min', U.show('airspeed', sl.V, true));
// MW.1418: the rates list as CSV, both ways (all values are round made-up numbers, not from any code)
const C = await import(path.join(APP, 'ventilation-uses.js'));
const list = { all: { mode: 'ach', ach: 1, perPersonLps: 0, perM2Lps: 0, areaPerPersonM2: 0 }, 'Class, "A"': { mode: 'people', ach: 0, perPersonLps: 10, perM2Lps: 0.5, areaPerPersonM2: 2 }, '=x': { mode: 'people', ach: 0, perPersonLps: 1, perM2Lps: 0, areaPerPersonM2: 0 } };
for (const imperial of [false, true]) {
  const text = C.ratesCsv(list, { imperial }), back = C.readRatesCsv(text), m = C.mergeRates(list, back.rows);
  ok(back.ok && m.changed === 0 && m.added === 0 && Object.keys(back.rows).join('|') === Object.keys(list).join('|'), 'CSV round trip ' + (imperial ? 'cfm' : 'L/s'), text + JSON.stringify(back));
}
ok(C.ratesCsv(list).split('\n')[0].includes('(L/s)') && C.ratesCsv(list, { imperial: true }).split('\n')[0].includes('(cfm)') && C.ratesCsv(list).includes("'=x"), 'units in the heading; a formula-like name is made plain');
const HEADING = 'Use,Rule,ACH (1/h),Per person (L/s),Per area (L/s/m²),Area per person (m²)';
let c = C.readRatesCsv(HEADING.replaceAll(',', ';') + '\r\nStudio;people;0;7,5;0,5;4\r\n');
ok(c.ok && c.rows.Studio.perPersonLps === 7.5 && c.rows.Studio.perM2Lps === 0.5, 'semicolon file with decimal commas', JSON.stringify(c));
c = C.readRatesCsv(HEADING + '\nStudio,people,0,"7,5",0.5,4\n\n');
ok(c.ok && c.rows.Studio.perPersonLps === 7.5, 'quoted decimal comma in a comma file', JSON.stringify(c));
for (const [bad, why] of [['B,people,0,ten,0,0', 'number'], ['B,people,0,-1,0,0', 'negative'], ['B,sometimes,0,1,0,0', 'rule'], ['B,people,0,1', 'columns'], [',people,0,1,0,0', 'name'], ['a,people,0,1,0,0', 'twice'], ['B,people,0,7,5,0,0', 'columns'], ['"B,people,0,1,0,0', 'quote']]) {
  const res = C.readRatesCsv(HEADING + '\nA,ach,1,0,0,0\n' + bad + '\nZ,ach,1,0,0,0\n');
  ok(!res.ok && res.line === 3 && res.reason === why, 'bad third line: ' + why, JSON.stringify(res));
}
ok(C.readRatesCsv('A,ach,1,0,0,0\n').reason === 'heading' && C.readRatesCsv(HEADING + '\n').reason === 'empty', 'no heading, or no rows');
const mg = C.mergeRates({ all: list.all, Classroom: { mode: 'ach', ach: 2 } }, C.readRatesCsv(HEADING + '\nAll rooms,ach,1,0,0,0\nclassroom,ach,3,0,0,0\nOffice,ach,1,0,0,0\n', { allNames: ['All rooms'] }).rows);
ok(mg.changed === 1 && mg.added === 1 && mg.rates.Classroom.ach === 3 && mg.rates.Office && !mg.rates.classroom, 'merge: 1 changed, 1 added, same name any case', JSON.stringify(mg));
// MW.1418: the gap rule
ok(V.ruleGap(null) === 'missing' && V.ruleGap({ mode: 'ach', ach: 0, perPersonLps: 5 }) === 'zero' && V.ruleGap({ mode: 'people', ach: 9, areaPerPersonM2: 5 }) === 'zero' && V.ruleGap(ach2) === null && V.ruleGap(pp) === null, 'gap rule');
let g = V.rows([{ ...room, use: 'all', saidUse: 'Lab', noRow: true }], { all: ach2 }, []).rows[0];
ok(g.notes.includes('vent.norow') && g.saidUse === 'Lab' && near(g.needLps, 33.3333, 1e-3), 'no row for the use: All rooms for the number, marked', JSON.stringify(g));
g = V.rows([{ ...room, use: 'office' }], { office: { mode: 'ach', ach: 0 } }, []).rows[0];
ok(g.notes.includes('vent.norate') && g.needLps === 0, 'all rates zero: marked', JSON.stringify(g));
// MW.1547: return air, the balance and the two findings of rooms with exhaust
{
  const office = { ...room, id: 'of', name: 'Office', use: 'office' }, corr = { ...room, id: 'co', name: 'Corridor', poly: sq(5000, 0, 5000, 4000) }, wc = { ...room, id: 'wc', name: 'Toilet', wet: true, poly: sq(10000, 0, 5000, 4000) };
  const at = (id, x, lps, system) => term(id, [x, 2000], lps, system, { name: id });
  const run = (T, o) => V.rows([office, corr, wc], { all: ach2 }, T, o);
  const wcOf = (T, o) => run(T, o).rows[2];
  let x = wcOf([at('ex', 12000, 25, 'exhaust')]);
  ok(x.balance === 'in' && near(x.balanceLps, -25, 1e-9) && !x.findings.length && x.exhaustRoom, '1547a: draws in 25, no finding', JSON.stringify(x));
  x = wcOf([at('ex', 12000, 25, 'exhaust'), at('grille', 12000, 20, 'return')]);
  ok(x.findings.join() === 'return' && x.returnLps === 20 && x.exhaustLps === 25 && x.supplyLps === 0 && x.air.filter((a) => a.kind === 'return')[0].name === 'grille', '1547b: the return grille finding names the grille', JSON.stringify(x));
  x = wcOf([at('s', 12000, 40, 'supply'), at('ex', 12000, 25, 'exhaust')]);
  ok(x.findings.join() === 'surplus' && x.balance === 'out' && near(x.balanceLps, 15, 1e-9), '1547c: surplus 15', JSON.stringify(x));
  x = wcOf([at('s', 12000, 26, 'supply'), at('ex', 12000, 25, 'exhaust')]);
  ok(x.balance === 'even' && !x.findings.length, '1547d: even', JSON.stringify(x));
  let y = run([at('s', 2000, 50, 'supply'), at('r', 2000, 50, 'return')]).rows[0];
  ok(y.balance === 'even' && !y.findings.length && !y.exhaustRoom && y.returnLps === 50 && y.supplyLps === 50 && y.exhaustLps === 0, '1547e: office with return: even, no finding', JSON.stringify(y));
  x = wcOf([]);
  ok(x.notes.includes('vent.noexhaust') && !x.findings.length && x.balance === 'even', '1547: a wet room with no exhaust terminal gets a note only', JSON.stringify(x));
  x = wcOf([at('grille', 12000, 20, 'return')]);
  ok(x.findings.join() === 'return' && x.notes.includes('vent.noexhaust'), '1547: by use, a room with exhaust even with no exhaust terminal');
  ok(run([at('s', 2000, 30, 'supply'), at('ex', 2000, 10, 'exhaust')]).rows[0].findings.join() === 'surplus', '1547: an exhaust terminal makes any room one with exhaust');
  const T = [at('s', 2000, 50, 'supply'), at('r', 2000, 45, 'return'), at('c', 7000, 30, 'supply'), at('ex', 12000, 25, 'exhaust'), at('far', 90000, 9, 'return')];
  const v = run(T), L = v.totals.levels.L0;
  ok(L.supply === 80 && L.ret === 45 && L.exhaust === 25 && L.balance === 10 && v.totals.ret === 45 && v.totals.balance === 10 && !v.outsideTerminals.includes('far'), '1547f: level and building totals add up', JSON.stringify(v.totals));
  ok(V.balance(1000, 0, 940, 5).state === 'out' && V.balance(1000, 0, 960, 5).state === 'even' && V.balance(1000, 0, 940, 10).state === 'even' && V.balance(10, 0, 5, 0).state === 'even', '1547: tolerance: the larger of 5 L/s and the percentage');
}
console.log('ventilation-need: ' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exitCode = 1;
