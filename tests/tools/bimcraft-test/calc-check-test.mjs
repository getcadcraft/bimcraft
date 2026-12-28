#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** calc-check.js (MW.1473): the fingerprint of checked figures and the record. node tools/bimcraft-test/calc-check-test.mjs */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const DEV = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/bimcraft/dev');
const C = await import(pathToFileURL(path.join(DEV, 'calc-check.js')).href);
let bad = 0, n = 0;
const ok = (c, what) => { n++; if (!c) { bad++; console.log('FAIL', what); } };

const fig = { sets: [{ key: 'case:D', name: 'Dead', reactions: [{ node: 'n1', F: [0, 0, 12345.678], M: [0, 2.5e6, 0] }], members: [{ id: 'g1', F: [100000, -100000], M: [5e7, -1e6], D: 3.14159 }] }] };
const copy = () => structuredClone(fig);
const p = C.resultPrint(fig);
ok(/^cc53-[0-9a-f]{14}$/.test(p), 'the print is cc53- and 14 hex digits');
const s0 = fig.sets[0];
ok(C.resultPrint({ sets: [{ members: s0.members.map((m) => ({ D: m.D, M: m.M, F: m.F, id: m.id })), name: s0.name, reactions: s0.reactions, key: s0.key }] }) === p, 'the same figures with the keys in another order: the same print');
let q = copy(); q.sets[0].members[0].D = 3.14159001; ok(C.resultPrint(q) === p, 'a change in the ninth digit: the same print');
q = copy(); q.sets[0].reactions[0].F[2] = 12345.6781; ok(C.resultPrint(q) === p, 'a change in the ninth digit of a reaction: the same print');
q = copy(); q.sets[0].reactions[0].F[2] = 12346; ok(C.resultPrint(q) !== p, 'a changed reaction: another print');
q = copy(); q.sets[0].members[0].D = 3.15; ok(C.resultPrint(q) !== p, 'a changed deflection: another print');
q = copy(); q.sets[0].name = 'Own weight'; ok(C.resultPrint(q) !== p, 'a renamed case: another print');
q = copy(); q.sets[0].members[0].id = 'g2'; ok(C.resultPrint(q) !== p, 'another member: another print');
q = copy(); q.sets[0].reactions[0].F[0] = 1e-9; q.sets[0].reactions[0].M[2] = -3e-4; ok(C.resultPrint(q) === p, 'noise where a figure is nothing (beside the largest of its kind): the same print');
q = copy(); q.sets[0].reactions[0].F[0] = -0; ok(C.resultPrint(q) === p, 'minus zero is zero');
q = copy(); q.sets[0].reactions[0].F[0] = 5; ok(C.resultPrint(q) !== p, 'a small but real force counts');
// ten runs with noise at the level of double arithmetic (1e-13 relative)
let same = 0;
for (let k = 1; k <= 10; k++) { const j = copy(); const m = j.sets[0].members[0]; m.F = m.F.map((v, i) => v * (1 + (k % 2 ? 1 : -1) * 1e-13 * (i + k))); m.D *= 1 + 1e-13 * k; j.sets[0].reactions[0].F[1] = 1e-10 * k; if (C.resultPrint(j) === p) same++; }
ok(same === 10, 'ten runs with solver noise: the same print (' + same + '/10)');

const good = { by: 'Ada Example', on: '2026-12-23', note: 'n', print: p };
ok(JSON.stringify(C.cleanCheck(good)) === JSON.stringify(good), 'a good record stays');
ok(C.cleanCheck({ ...good, by: 'x'.repeat(200), note: 'y'.repeat(900) }).by.length === 80 && C.cleanCheck({ ...good, note: 'y'.repeat(900) }).note.length === 300, 'name 80, note 300');
ok(C.cleanCheck({ ...good, by: 'a\nb\u0007' }).by === 'a b', 'control characters out');
for (const bad2 of [null, 7, [], {}, { ...good, by: '  ' }, { ...good, on: '2026-13-40' }, { ...good, on: '23/12/2026' }, { ...good, print: 'cc53-zz' }]) ok(C.cleanCheck(bad2) === null, 'refused: ' + JSON.stringify(bad2));
ok(C.parseCheck('') === null && C.parseCheck('{') === null && C.parseCheck(JSON.stringify(good)).by === 'Ada Example', 'the file property is untrusted text');
ok(C.checkState(null, p) === 'none' && C.checkState(good, p) === 'checked' && C.checkState(good, 'cc53-00000000000000') === 'fallen', 'none, checked, fallen');
ok(C.today(new Date(2026, 0, 5, 23, 59)) === '2026-01-05', 'the day in the local time zone');

const rooms = [{ guid: 'b', heat: { total: 500 }, cool: { total: 700 } }, { guid: 'a', heat: { total: 400 }, cool: { total: 300 } }];
const rp = C.resultPrint(C.roomFigures(rooms));
ok(C.resultPrint(C.roomFigures([...rooms].reverse())) === rp, 'rooms in another order: the same print');
ok(C.resultPrint(C.roomFigures([{ ...rooms[0], heat: { total: 520 } }, rooms[1]])) !== rp, 'a changed heat loss: another print');

console.log(bad ? bad + ' of ' + n + ' FAILED' : 'calc-check: ' + n + ' checks ok');
process.exit(bad ? 1 : 0);
