#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * What is pasted after a Cut has the values it had when it was cut, also when the elements that shared its property sets have been
 * given others since, and also the second time it is pasted. And Undo and Redo put back all that the first time did: no copy of a
 * property set that names lines which are gone, the paint on the element that was painted, and after a delete the joins and the
 * hosted walls that go with it. Each is run as the page does it, the model loaded again from its own bytes after every change of
 * geometry, and without that; what is saved is opened again.
 *
 *   node tests/bin/test-bimcraft-cut-then-edit.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const app = (f) => import(pathToFileURL(path.join(ROOT, 'app', f)).href);
(await app('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(ROOT, 'app/lang/en.json'), 'utf8')) });
const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js'), { IfcEditor } = await app('ifc-edit.js'), { ModelWriter } = await app('model-write.js');
const { mergeJournal } = await app('element-numbers.js'), { writeCells } = await app('schedule-cells.js'), { uOp } = await app('energy-bim.js');
const { paintOp, readPaint } = await app('paint-bim.js'), { readJoins } = await app('joins-model.js'), { hostWallOn } = await app('wall-host.js');
const N = await app('new-model.js'), OPS = await app('model-ops.js'), { ids } = await app('ifc-util.js');

const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 500))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const g = (n) => '0YvCtVUKr0kugbFTf5' + String(n).padStart(4, '0');

const file = (schema, lines) => `ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('','',(''),(''),'','','');
FILE_SCHEMA(('${schema}'));
ENDSEC;
DATA;
#1=IFCPROJECT('${g(1)}',$,'P',$,$,$,$,(#3),#2);
#2=IFCUNITASSIGNMENT((#4));
#3=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#5,$);
#4=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#5=IFCAXIS2PLACEMENT3D(#6,$,$);
#6=IFCCARTESIANPOINT((0.,0.,0.));
#9=IFCBUILDINGSTOREY('${g(9)}',$,'S',$,$,#17,$,$,.ELEMENT.,0.);
#15=IFCRELAGGREGATES('${g(15)}',$,$,$,#1,(#9));
#17=IFCLOCALPLACEMENT($,#5);
#18=IFCDIRECTION((0.,0.,1.));
${lines}
ENDSEC;
END-ISO-10303-21;
`;
const box = (n, x, y, h, at = 5, up = 18) => `#${n}=IFCPRODUCTDEFINITIONSHAPE($,$,(#${n + 1}));
#${n + 1}=IFCSHAPEREPRESENTATION(#3,'Body','SweptSolid',(#${n + 2}));
#${n + 2}=IFCEXTRUDEDAREASOLID(#${n + 3},#${at},#${up},${h}.);
#${n + 3}=IFCRECTANGLEPROFILEDEF(.AREA.,$,#${n + 4},${x}.,${y}.);
#${n + 4}=IFCAXIS2PLACEMENT2D(#${n + 5},$);
#${n + 5}=IFCCARTESIANPOINT((0.,0.));`;
/** Walls A (#20), B (#21) and C (#22) of another program's file. One set (#30) is given to A and B, by a plain relation or in a named
 *  set, with a U-value or without; C has a set of its own by the same name. */
const walls = (schema, set, named = false, u = true) => file(schema, `${['A', 'B', 'C'].map((name, i) => `#${20 + i}=IFCWALL('${g(20 + i)}',$,'${name}',$,$,#${25 + i},#${50 + i * 10},$${schema === 'IFC2X3' ? '' : ',$'});
#${25 + i}=IFCLOCALPLACEMENT(#17,#5);
${box(50 + i * 10, 4000, 200, 3000)}`).join('\n')}
#28=IFCRELCONTAINEDINSPATIALSTRUCTURE('${g(28)}',$,$,$,(#20,#21,#22),#9);
#30=IFCPROPERTYSET('${g(30)}',$,'${set}',$,(#31${u ? ',#32' : ''}));
#31=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('60'),$);
${u ? "#32=IFCPROPERTYSINGLEVALUE('ThermalTransmittance',$,IFCTHERMALTRANSMITTANCEMEASURE(0.5),$);" : ''}
#33=IFCRELDEFINESBYPROPERTIES('${g(33)}',$,$,$,(#20,#21),${named ? 'IFCPROPERTYSETDEFINITIONSET((#30))' : '#30'});
#40=IFCPROPERTYSET('${g(40)}',$,'${set}',$,(#41));
#41=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('90'),$);
#43=IFCRELDEFINESBYPROPERTIES('${g(43)}',$,$,$,(#22),#40);`);
const [A, B, C] = [20, 21, 22].map(g);
/** Wall A (#20) and floor F (#21), joined: the floor goes through the wall, so the wall has an opening (#70) where the floor is, on lines
 *  of its own, as the app writes it. */
const joined = file('IFC4', `#20=IFCWALL('${g(20)}',$,'A',$,$,#25,#50,$,$);
#21=IFCSLAB('${g(21)}',$,'F',$,$,#26,#60,$,.FLOOR.);
#25=IFCLOCALPLACEMENT(#17,#5);
#26=IFCLOCALPLACEMENT(#17,#5);
${box(50, 4000, 200, 3000)}
${box(60, 9000, 9000, 200)}
#28=IFCRELCONTAINEDINSPATIALSTRUCTURE('${g(28)}',$,$,$,(#20,#21),#9);
#30=IFCPROPERTYSET('${g(30)}',$,'CadCraft_Joins',$,(#31));
#31=IFCPROPERTYSINGLEVALUE('List',$,IFCTEXT('${[g(20), g(21), g(21)]}'),$);
#32=IFCRELDEFINESBYPROPERTIES('${g(32)}',$,$,$,(#1),#30);
#70=IFCOPENINGELEMENT('${g(70)}',$,'Join','','CadCraft.Join',#71,#80,$,.OPENING.);
#71=IFCLOCALPLACEMENT(#25,#90);
${[90, 92].map((n) => `#${n}=IFCAXIS2PLACEMENT3D(#${n + 1},$,$);\n#${n + 1}=IFCCARTESIANPOINT((0.,0.,0.));`).join('\n')}
#94=IFCDIRECTION((0.,0.,1.));
${box(80, 4000, 200, 200, 92, 94)}
#72=IFCRELVOIDSELEMENT('${g(72)}',$,$,$,#20,#70);
#73=IFCPROPERTYSET('${g(73)}',$,'CadCraft_JoinOpening',$,(#74,#75,#76));
#74=IFCPROPERTYSINGLEVALUE('Winner',$,IFCLABEL('${g(21)}'),$);
#75=IFCPROPERTYSINGLEVALUE('Element',$,IFCLABEL('${g(20)}'),$);
#76=IFCPROPERTYSINGLEVALUE('Key',$,IFCLABEL('k'),$);
#77=IFCRELDEFINESBYPROPERTIES('${g(77)}',$,$,$,(#70),#73);`);

async function openBytes(bytes, reload) {
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(bytes);
  const t = { engine, ed: new IfcEditor(WebIFC, engine) };
  /** What the page does after a change of geometry, its Undo and its Redo. */
  t.loaded = async () => { if (reload) { await engine.load(t.ed.save(), undefined, { coordination: engine.api.GetCoordinationMatrix(engine.modelID) }); t.ed.reindex(); } };
  t.change = async (run) => { const r = t.ed.modelChange(run, { label: 'x' }); await t.loaded(); return r; };
  t.cut = async (...guids) => { const snap = t.copy(...guids); await t.remove(...guids); return snap; };
  t.copy = (...guids) => t.ed.snapshot(guids.map(t.id));
  t.remove = async (...guids) => { t.ed.removeElements(guids.map(t.id)); await t.loaded(); };
  t.paste = async (snap, by = {}) => { const r = t.ed.pasteElements(snap, by), guids = r.ids.map((id) => t.w.guidOf(id)); await t.loaded(); return guids.length > 1 ? guids : guids[0]; };
  t.undo = async (n = 1) => { while (n--) if (t.ed.undo().journal) await t.loaded(); };
  t.redo = async (n = 1) => { while (n--) if (t.ed.redo().journal) await t.loaded(); };
  /** A tool that says no when it has written `k` lines: the numbers after it are others. */
  t.no = async (k) => { try { await t.change(OPS.op((w) => { for (let i = 0; i < k; i++) w.make('IFCCARTESIANPOINT', [0, 0].map((x) => w.T('IFCLENGTHMEASURE', x))); throw new Error('no'); })); } catch (e) { if (e.message !== 'no') throw e; } };
  t.id = (guid) => t.w.productByGuid(guid);
  t.rows = async (guid) => (t.id(guid) ? (await engine.properties(t.id(guid))).sets.flatMap((s) => s.rows.map((r) => ({ key: s.name + '.' + r.name, value: r.value, edit: r.edit }))) : []);
  t.values = async (guid, set) => (await t.rows(guid)).filter((r) => r.key.startsWith(set + '.')).map((r) => String(r.value)).sort();
  t.edit = async (guid, key, value) => t.ed.setProperty(t.id(guid), (await t.rows(guid)).find((r) => r.key === key).edit, value);
  t.cell = (guid, prop, value) => t.change(writeCells([{ kind: 'prop', id: t.id(guid), prop, value, yes: 'Yes', no: 'No' }], { merge: mergeJournal }));
  t.sets = (name) => t.ed.api.GetLineIDsWithType(t.ed.mid, WebIFC.IFCPROPERTYSET).a.filter((id) => t.ed.api.GetLine(t.ed.mid, id, false)?.Name?.value === name).length;
  Object.defineProperty(t, 'w', { get: () => new ModelWriter(t.ed.W, t.ed.api, t.ed.mid) });
  return t;
}
const open = (text, reload) => openBytes(new TextEncoder().encode(text), reload);

/** Every line named in the saved file, opened again, is there. */
async function whole(t, what) {
  const { api, modelID: mid } = (await openBytes(t.ed.save())).engine, all = api.GetAllLines(mid), out = [];
  for (let i = 0; i < all.size(); i++) {
    const line = api.GetLine(mid, all.get(i), false), name = (x) => api.GetNameFromTypeCode(x.type);
    for (const k of Object.keys(line)) for (const v of [line[k], line[k]?.value].flat(3)) if (v?.type === 5 && !api.GetLine(mid, v.value, false)) out.push(`#${all.get(i)}=${name(line)}.${k} → #${v.value}`);
  }
  ok(!out.length, what + ': every line named in the saved file is there', out);
}

for (const reload of [false, true]) {
  const how = reload ? 'as in the page' : 'without loading again';
  for (const [schema, named] of [['IFC2X3'], ['IFC4'], ['IFC4', true], ['IFC4X3_ADD2']]) for (const set of ['Maker', 'Pset_WallCommon']) await section(`${schema}, ${set}${named ? ' in a named set' : ''}, ${how}: cut, change what shared its set, paste`, async () => {
    const WAS = ['0.5', '60'], key = set + '.FireRating';
    for (const [tool, run, now] of [
      ['a value typed in Properties', (t) => t.edit(B, key, '30'), ['0.5', '30']],
      ...(named ? [] : [['a value typed in a schedule', (t) => t.cell(B, key, '30'), ['0.5', '30']]]),
      ...(named || set === 'Maker' ? [] : [['a U-value', (t) => t.change(uOp(B, 0.9)), ['0.9', '60']], ['the U-value taken off', (t) => t.change(uOp(B, '')), ['60']]]),
      ['B deleted', (t) => t.remove(B), []],
    ]) {
      const t = await open(walls(schema, set, named), reload), snap = await t.cut(A);
      await run(t);
      const c = await t.paste(snap), all = async () => [await t.values(c, set), await t.values(B, set), await t.values(C, set)], want = [WAS, now, ['90']];
      ok(same(await all(), want), `${tool}: A has what it had when it was cut, B what was typed`, await all());
      await t.undo(3);
      ok(same([await t.values(A, set), await t.values(B, set)], [WAS, WAS]), `${tool}: Undo of all three`, [await t.values(A, set), await t.values(B, set)]);
      await t.redo(3);
      ok(same(await all(), want), `${tool}: and Redo`, await all());
      await t.edit(c, key, '120');
      ok(same(await all(), [['0.5', '120'], now, ['90']]), `${tool}: a value typed for the pasted A is its own`, await all());
      const d = await t.paste(snap, { dx: 9000 });
      ok(same([await t.values(d, set), ...await all()], [WAS, ['0.5', '120'], now, ['90']]), `${tool}: pasted once more`, [await t.values(d, set), ...await all()]);
      await whole(t, tool);
    }
  });
  for (const set of ['Maker', 'Pset_WallCommon']) await section(`${set}, ${how}: copies`, async () => {
    const key = set + '.FireRating', WAS = ['0.5', '60'];
    let t = await open(walls('IFC4', set), reload), snap = t.copy(A);
    await t.edit(A, key, '45'); await t.edit(B, key, '30');
    let c = await t.paste(snap);
    ok(same([await t.values(c, set), await t.values(A, set), await t.values(B, set)], [WAS, ['0.5', '45'], ['0.5', '30']]), 'copied, then a value typed for it and another for what shared its set: pasted as it was copied', [await t.values(c, set), await t.values(A, set), await t.values(B, set)]);

    t = await open(walls('IFC4', set), reload); snap = t.copy(C);
    await t.edit(C, key, '45');
    c = await t.paste(snap);
    ok(same([await t.values(c, set), await t.values(C, set)], [['45'], ['45']]), 'copied, then a value typed for it, in a set of its own: pasted with what it has now, as before', [await t.values(c, set), await t.values(C, set)]);
    await t.remove(C); await t.edit(c, key, '15');
    const d = await t.paste(snap, { dx: 9000 });
    ok(same([await t.values(d, set), await t.values(c, set)], [['90'], ['15']]), 'it is deleted, another value typed for the copy, and pasted once more: as it was copied', [await t.values(d, set), await t.values(c, set)]);

    t = await open(walls('IFC4', set), reload); snap = t.copy(C);
    await t.edit(C, key, '45'); await t.paste(snap); await t.undo(2); await t.remove(C);
    c = await t.paste(snap);
    ok(same(await t.values(c, set), ['90']), 'copied, a value typed, pasted, Undo of both, and deleted: the value taken back does not come with the next paste', await t.values(c, set));

    t = await open(walls('IFC4', set), reload); snap = t.copy(A, B);
    await t.remove(A); await t.edit(B, key, '30');
    const both = await t.paste(snap);
    ok(same([await t.values(both[0], set), await t.values(B, set)], [WAS, ['0.5', '30']]), 'the two that share a set copied together, one deleted, a value typed for the other: the deleted one is pasted with its own', [await t.values(both[0], set), await t.values(B, set)]);

    t = await open(walls('IFC4', set), reload); snap = t.copy(await t.paste(await t.cut(C)));
    await t.undo(2); await t.edit(C, key, '45');
    c = await t.paste(snap);
    ok(same([await t.values(c, set), await t.values(C, set)], [['90'], ['45']]), 'a pasted element copied, its paste and the cut undone, a value typed for the first one: pasted as it was copied', [await t.values(c, set), await t.values(C, set)]);

    t = await open(walls('IFC4', set).replace(`'${B}'`, `'${A}'`), reload); snap = t.ed.snapshot([20]);   // a file where A and B have one GlobalId
    t.ed.removeElements([20]); await t.loaded(); await t.edit(A, key, '30');
    c = await t.paste(snap);
    ok(same([await t.values(c, set), await t.values(A, set)], [WAS, ['0.5', '30']]), 'the same GlobalId on two elements: what is pasted is still the one that was cut', [await t.values(c, set), await t.values(A, set)]);

    t = await open(walls('IFC4', set), reload); snap = await t.cut(A, B);
    const was = t.sets(set), two = await t.paste(snap);
    ok(t.sets(set) === was, 'two cut together and pasted, with nothing typed between: they have the set they had, not a copy of it', [t.sets(set), was]);
    await t.edit(two[0], key, '30'); await t.edit(two[1], key, '45');
    const all = [...two, ...await t.paste(snap, { dx: 9000 })], got = []; for (const x of all) got.push(await t.values(x, set));
    ok(same(got, [['0.5', '30'], ['0.5', '45'], WAS, WAS]), 'each is given a value, and both are pasted once more', got);
    await whole(t, 'after it');
  });

  await section(`${how}: a U-value, another value of its set, and Undo of both`, async () => {
    const set = 'Pset_WallCommon', t = await open(walls('IFC4', set, false, false), reload), was = t.sets(set), all = async () => [await t.values(A, set), await t.values(B, set)];
    await t.change(uOp(A, 0.9)); await t.edit(A, set + '.FireRating', '30');
    for (const n of [1, 2]) {
      if (n === 2) await t.redo(2);
      ok(same(await all(), [['0.9', '30'], ['0.9', '60']]), 'both are written, time ' + n, await all());
      await whole(t, 'then');
      await t.undo(2);
      ok(same(await all(), [['60'], ['60']]) && t.sets(set) === was, 'Undo twice leaves no copy of the set, time ' + n, [await all(), t.sets(set), was]);
      await whole(t, 'after Undo');
    }
  });

  await section(`${how}: paint on a pasted element`, async () => {
    const paint = (t) => Object.fromEntries([...readPaint(t.ed.api, t.ed.mid)].map(([id, x]) => [t.ed.api.GetLine(t.ed.mid, id, false)?.Name?.value + (t.w.guidOf(id) === g(20) ? '' : ' (copy)'), x.all || x.sides])), bad = [];
    for (const axis of [null, 'Y+']) for (let k = 0; k <= 20; k++) {
      const t = await open(walls('IFC4', 'Maker'), reload), c = await t.paste(t.copy(A), { dx: 5000 }), d = await t.paste(t.copy(B), { dx: 5000 });
      await t.change(paintOp({ ids: [t.id(c)], mat: 'brick-red', axis }));
      const want = paint(t);
      await t.undo(3); await t.no(k); await t.redo(3);
      if (!same(paint(t), want) || !t.id(c) || !t.id(d)) bad.push([axis, k, paint(t)]);
      await t.undo(3); await t.redo(3);
      if (!same(paint(t), want)) bad.push([axis, k, 'the second time', paint(t)]);
    }
    ok(!bad.length, 'Undo, a tool that says no, and Redo', [bad.length, ...bad.slice(0, 3)]);
  });
}

for (const reload of [false, true]) await section(`Redo of a delete, ${reload ? 'as in the page' : 'without loading again'}`, async () => {
  let t = await open(joined, reload);
  const joins = () => [readJoins(t.w).length, ids(t.ed.api, t.ed.mid, 'IFCOPENINGELEMENT').length];
  ok(same(joins(), [1, 1]), 'a floor that is joined to a wall has its opening in it', joins());
  await t.remove(g(21));
  ok(same(joins(), [0, 0]), 'deleting the floor takes the join and the opening', joins());
  for (const n of [1, 2]) {
    await t.undo();
    ok(same(joins(), [1, 1]), 'Undo brings both back, time ' + n, joins());
    await t.redo();
    ok(same(joins(), [0, 0]) && t.id(g(20)) && !t.id(g(21)), 'Redo takes both again, time ' + n, joins());
    await whole(t, 'after it');
  }

  t = await open(N.newBuilding({ name: 'N', levels: N.stackLevels(1, 3000, () => 'L1'), fileName: 'n.ifc', now: new Date('2026-12-09T12:00:00Z') }), reload);
  const drawn = () => OPS.snapshotModel(t.ed).walls, storey = OPS.snapshotModel(t.ed).levels[0].guid;
  for (const y of [0, 1000]) await t.change(OPS.drawWalls({ storey, segs: [{ a: [0, y], b: [6000, y] }], typeKey: 'int-2x4', height: 2700 }));
  const [host, lining] = drawn().map((w) => w.guid), on = () => drawn().find((w) => w.guid === lining)?.hostTie?.host ?? null;
  await t.change(hostWallOn(lining, host));
  ok(on() === host, 'a wall is hosted on another', on());
  await t.remove(host);
  ok(on() === null && drawn().length === 1, 'deleting the host leaves the other one free', on());
  for (const n of [1, 2]) {
    await t.undo();
    ok(on() === host && drawn().length === 2, 'Undo hosts it again, time ' + n, on());
    await t.redo();
    ok(on() === null && drawn().length === 1, 'Redo leaves it free again, time ' + n, on());
  }
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
