/* SPDX-License-Identifier: Apache-2.0 */
// MW.1124: verifyApplied and diffElements on hand-made snapshots.  node tools/bimcraft-test/batch-verify-test.mjs
import { diffElements, verifyApplied } from '../../public_html/assets/apps/bimcraft/dev/batch-run.js';
import { errorKey, newErrors, sharedRun } from '../../public_html/assets/apps/bimcraft/dev/build-errors.js';
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d ? ' (' + d + ')' : '')); } };
let n = 0;
const el = (guid, sig, kind = 'IfcWall', name = guid) => [guid, { id: ++n, kind, name, sig, deps: [n] }];
const snap = (...x) => new Map(x);
const before = snap(el('A', '1'), el('B', '1'), el('C', '1'), el('D', '1', 'IfcDoor'));
// the plan: two walls made, door D changed, nothing removed
const planned = { counts: { made: 2, changed: 1, removed: 0, remade: 0 }, made: [{ kind: 'IfcWall', name: 'w1', guid: 'p1' }, { kind: 'IfcWall', name: 'w2', guid: 'p2' }], changed: [{ kind: 'IfcDoor', name: 'D', guid: 'D' }], removed: [], remade: [] };

let after = snap(el('A', '1'), el('B', '1'), el('C', '1'), el('D', '2', 'IfcDoor'), el('N1', 'x'), el('N2', 'y'));
let d = diffElements(before, after);
ok(d.made.length === 2 && d.changed.length === 1 && d.removed.length === 0, 'diff counts');
let v = verifyApplied({ before, after, planned });
ok(v.as_planned === true && v.differs.length === 0 && v.made === 2 && v.changed === 1 && v.removed === 0, 'as planned', JSON.stringify(v));
v = verifyApplied({ before, after });
ok(v.as_planned === null && v.made === 2, 'no plan: as_planned null');

after = snap(el('A', '1'), el('B', '2'), el('C', '1'), el('D', '2', 'IfcDoor'), el('N1', 'x'), el('N2', 'y'));
v = verifyApplied({ before, after, planned });
ok(v.as_planned === false && v.differs.length === 1 && v.differs[0].id === 'B' && v.differs[0].what === 'changed-unplanned', 'one more changed than planned', JSON.stringify(v.differs));

after = snap(el('A', '1'), el('B', '1'), el('C', '1'), el('D', '1', 'IfcDoor'), el('N1', 'x'), el('N2', 'y'));
v = verifyApplied({ before, after, planned });
ok(v.as_planned === false && v.differs.length === 1 && v.differs[0].id === 'D' && v.differs[0].what === 'planned-unchanged', 'planned but untouched', JSON.stringify(v.differs));

after = snap(el('A', '1'), el('C', '1'), el('D', '2', 'IfcDoor'), el('N1', 'x'), el('N2', 'y'));
v = verifyApplied({ before, after, planned });
ok(v.removed === 1 && v.as_planned === false && v.differs[0].what === 'removed-unplanned' && v.differs[0].id === 'B', 'removed', JSON.stringify(v.differs));

after = snap(el('A', '1'), el('B', '1'), el('C', '1'), el('D', '2', 'IfcDoor'), el('N1', 'x'));
v = verifyApplied({ before, after, planned });
ok(v.as_planned === false && v.differs[0].what === 'made-missing', 'one wall short', JSON.stringify(v.differs));

// remade: removed and made again with the same values and a new id is not a difference when the plan said remade
after = snap(el('A', '1'), el('B', '1'), el('C', '1'), el('D', '2', 'IfcDoor'), el('N1', 'x'), el('N2', 'y'), el('R', '1'));
const rb = new Map(before); rb.delete('A');
v = verifyApplied({ before: rb.set('A2', before.get('A')), after: new Map([...after].filter(([g]) => g !== 'A')), planned: { ...planned, counts: { ...planned.counts, remade: 1 }, remade: [{ kind: 'IfcWall', guid: 'A2' }] } });
ok(v.remade === 1 && v.as_planned === true, 'remade as planned', JSON.stringify(v));

// the list cap
const big = new Map(), bigAfter = new Map();
for (let i = 0; i < 130; i++) { big.set('g' + i, el('g' + i, '1')[1]); bigAfter.set('g' + i, el('g' + i, '2')[1]); }
v = verifyApplied({ before: big, after: bigAfter, planned: { counts: { made: 0, changed: 0, removed: 0, remade: 0 }, made: [], changed: [], removed: [], remade: [] }, limit: 100 });
ok(v.changed === 130 && v.differs.length === 100 && v.more === 30 && v.lists.changed.length === 100, 'list cap and more', v.more + '/' + v.differs.length);
// a plan whose list was cut short compares counts only
v = verifyApplied({ before: big, after: bigAfter, planned: { counts: { made: 0, changed: 130, removed: 0, remade: 0 }, made: [], changed: [], removed: [], remade: [] } });
ok(v.as_planned === true, 'cut-short plan list: counts only', JSON.stringify(v.differs));
// MW.1628: which build errors are new, and where two walls run over each other (by hand-made values)
const err = (kind, guids, figures = {}) => ({ kind, guids, figures });
ok(errorKey(err('walls_overlap', ['b', 'a'])) === errorKey(err('walls_overlap', ['a', 'b'], { length: 5 })), 'the same error keeps its key when its figures move');
ok(newErrors([err('walls_overlap', ['a', 'b'])], [err('walls_overlap', ['b', 'a']), err('zero_size', ['c'])]).map((e) => e.kind).join() === 'zero_size', 'only what was not there before is new');
const wl = (a, b, t = 100, bulge = 0) => ({ a, b, t, bulge });
ok(Math.abs(sharedRun(wl([0, 0], [6000, 0]), wl([3000, 0], [9000, 0])).len - 3000) < 1, 'half over: 3000 mm shared');
ok(sharedRun(wl([0, 0], [6000, 0]), wl([6000, 0], [9000, 0])) === null, 'end to end: nothing shared');
ok(sharedRun(wl([0, 0], [6000, 0]), wl([0, 100], [6000, 100])) === null && sharedRun(wl([0, 0], [6000, 0]), wl([0, 60], [6000, 60])).len > 5999, 'face to face is not over; closer than half the two thicknesses is');
ok(sharedRun(wl([0, 0], [6000, 0]), wl([0, 0], [6000, 200])) === null, 'more than 1 degree apart is not parallel');
ok(sharedRun(wl([0, 0], [4000, 0], 100, 0.5), wl([0, 0], [4000, 0], 100, 0.5)).len > 4600, 'two curved walls on one arc share its length');

// MW.1793: one set of written lines per step, so each row carries its own step (and the later ones that touched it)
{
  const b = snap(el('D', '1', 'IfcDoor'), el('G', '1'));
  const d0 = b.get('D'), gone = b.get('G');
  const a = snap(el('M1', 'x'), el('M2', 'y'), ['D', { ...d0, sig: '2' }]);
  const m1 = a.get('M1').id, m2 = a.get('M2').id;
  const touched = [new Set([m1]), new Set([m2]), new Set([d0.id]), new Set([m1, gone.id])];
  const row = (l, g) => l.find((x) => x.guid === g);
  v = verifyApplied({ before: b, after: a, touched });
  ok(row(v.lists.made, 'M1').step === 1 && row(v.lists.made, 'M2').step === 2 && row(v.lists.changed, 'D').step === 3 && row(v.lists.removed, 'G').step === 4, 'each row carries its own step', JSON.stringify(v.lists));
  ok(JSON.stringify(row(v.lists.made, 'M1').alsoSteps) === '[4]', 'a later step that touched a made element is told', JSON.stringify(row(v.lists.made, 'M1')));
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
