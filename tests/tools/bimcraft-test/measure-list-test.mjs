#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1702: measure-list.js (no DOM, no IFC). */
import * as L from '../../public_html/assets/apps/bimcraft/dev/measure-list.js';
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) pass++; else { fail++; console.log('FAIL ' + m, d ?? ''); } };
const dist = { k: 'distance', name: '', v: 1.25, d: [-1.25, 0, 0], p: [[2, 0, 0], [0.75, 0, 0]], ends: [{ g: 'G1', m: 'a.ifc', box: [0, 0, 0, 1, 1, 1], name: 'W-1', level: 'Ground' }, null] };
const area = { k: 'area', name: '=SUM(A1)', v: 18, p: [[1, 1, 1]], tris: [0, 0, 0, 1, 0, 0, 0, 1, 0], ends: [] };
const loc = { k: 'point', name: 'a "quoted" \\ name %5C', v: undefined, p: [[0, 0, 0]], text: '-33.1, 151.2 · H 4 m', label: '-33.1, 151.2', ends: [] };
let list = [];
for (const r of [dist, area, loc, dist, dist]) list = L.add(list, r);
ok(list.map((r) => r.id).join() === '1,2,3,4,5', 'ids count up');
const three = L.remove(list, 3);
ok(three.length === 4 && three.map((r) => r.id).join() === '1,2,4,5', 'deleting the third of five leaves four, in order');
ok(L.add(three, dist).at(-1).id === 6, 'a deleted id is not taken again while a later one stands');
ok(L.rename(list, 2, '  Roof\tface  ')[1].name === 'Roof face', 'a name is trimmed of control characters');
ok(L.move(list, 1, 1).map((r) => r.id).join() === '2,1,3,4,5' && L.move(list, 1, -1) === list, 'order');
const rows = L.encodeList(list);
ok(rows[0][0] === 'Version' && rows.length === 6 && rows.every((r) => !r[2].includes('\\')), 'property rows: a version row, then one a measurement, no backslash in any value');
const back = L.decodeRows(rows.map(([n, , v]) => [n, v]));
ok(back.length === 5 && back[2].name === loc.name && back[0].ends[0].g === 'G1' && back[1].tris.length === 9, 'read back as written', back[2]?.name);
ok(L.decodeRows([['Version', '1']]).length === 0 && L.decodeRows([['M0001', 'not json'], ['M0002', '{"k":"distance","id":1,"p":[[0,0,0]]}']]).length === 0, 'an empty or damaged set reads as an empty list');

const words = { head: Object.fromEntries(L.HEAD_KEYS.map((k) => [k, k.toUpperCase()])), kind: (k) => k };
const tb = L.tableRows(list.slice(0, 3), 'm', words);
ok(tb.head.length === 14 && tb.rows.length === 3 && tb.rows[0][5] === -1.25 && typeof tb.rows[0][3] === 'number' && tb.rows[0][4] === 'm', 'numbers are numbers, signed, unit in its own column', tb.rows[0]);
const tsv = L.toTsv(tb).split('\n');
ok(tsv[1].split('\t')[5] === '-1.25' && !tsv[1].includes("'"), 'clipboard: -1.25 without an apostrophe', tsv[1]);
ok(tsv[1].split('\t')[8] === 'W-1' && tsv[1].split('\t')[10] === 'Ground', 'From and Level');
const csv = L.toCsv(tb).split('\r\n');
ok(csv[1].split(',')[5] === '-1.25', 'CSV: a negative NUMBER cell stays a number', csv[1]);
ok(csv[2].includes("'=SUM(A1)"), 'CSV: a TEXT cell that starts like a formula is guarded', csv[2]);
ok(csv[3].includes("'-33.1"), 'CSV: a location text that starts with a minus is guarded (it is text)', csv[3]);
const ft = L.tableRows(list.slice(0, 2), 'ftin', words);
ok(ft.rows[0][4] === 'ft' && Math.abs(ft.rows[0][3] - 4.1010) < 1e-3 && ft.rows[0][5] === -4.101 && ft.rows[1][4] === 'ft²' && Math.abs(ft.rows[1][3] - 193.75) < 0.01, 'feet and inches copy as decimal feet', ft.rows);
ok(L.tableRows(list, 'mm', words, new Set([4])).rows[0][0] === 4 && L.tableRows(list, 'mm', words, new Set([4])).rows.length === 1, 'selected rows keep their numbers');
ok(L.stamped([0, 0, 0, 1, 1, 1], [0.001, 0, 0, 1, 1, 1]) && !L.stamped([0, 0, 0, 1, 1, 1], [0.01, 0, 0, 1.01, 1, 1]) && !L.stamped([0, 0, 0, 1, 1, 1], null), 'the stamp: 2 mm; moved or gone is an earlier state');
console.log(`measure-list: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
