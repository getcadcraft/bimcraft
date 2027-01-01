#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * Nothing in the file names a line that is not there, or a line that has become something else, after copy, paste, change, Undo
 * and Redo in an order that takes away what was copied. Each order is run as the page does it, the model loaded again from its
 * own bytes after every change of geometry (the numbers of the lines an Undo took away then go to new lines), and without that.
 * Nor does a Redo whose lines get other numbers than they had write to, delete or paste a neighbour that has the old number now.
 * And: "Make editable" leaves the element's type, and the elements that share a property set with it, as they are; a value typed
 * in a schedule for a pasted element comes back with Redo.
 *
 *   node tests/bin/test-bimcraft-paste-after-undo.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const app = (f) => import(pathToFileURL(path.join(ROOT, 'app', f)).href);
(await app('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(ROOT, 'app/lang/en.json'), 'utf8')) });
const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js');
const { IfcEditor } = await app('ifc-edit.js');
const { ModelWriter } = await app('model-write.js');
const { mergeJournal } = await app('element-numbers.js');
const { writeCells } = await app('schedule-cells.js');
const { setPinned } = await app('pin.js');
const { adoptMembers } = await app('member-adopt.js'), { adoptWalls } = await app('wall-adopt.js'), { adoptFloors } = await app('floor-adopt.js');
const { changeDrawnFloor } = await app('model-floors.js'), N = await app('new-model.js'), OPS = await app('model-ops.js');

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
/** Walls A (#7) and B (#8) of another program's file, with no element numbers; the set Maker (#30) is given to both. */
const twoWalls = (schema) => file(schema, `${[7, 8].map((id) => `#${id}=IFCWALL('${g(id)}',$,'${id === 7 ? 'A' : 'B'}',$,$,#${id + 14},$,$${schema === 'IFC2X3' ? '' : ',$'});\n#${id + 14}=IFCLOCALPLACEMENT(#17,#5);`).join('\n')}
#14=IFCRELCONTAINEDINSPATIALSTRUCTURE('${g(14)}',$,$,$,(#7,#8),#9);
#30=IFCPROPERTYSET('${g(30)}',$,'Maker',$,(#31));
#31=IFCPROPERTYSINGLEVALUE('Name',$,IFCLABEL('north'),$);
#32=IFCRELDEFINESBYPROPERTIES('${g(32)}',$,$,$,(#7,#8),#30);`);

async function openBytes(bytes, reload) {
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(bytes);
  const t = { engine, ed: new IfcEditor(WebIFC, engine) };
  /** What the page does after a change of geometry, its Undo and its Redo. */
  t.loaded = async () => { if (reload) { await engine.load(t.ed.save(), undefined, { coordination: engine.api.GetCoordinationMatrix(engine.modelID) }); t.ed.reindex(); } };
  t.change = async (run) => { const r = t.ed.modelChange(run, { label: 'x' }); await t.loaded(); return r; };
  t.paste = async (snap, by) => { const r = t.ed.pasteElements(snap, by); const guids = r.ids.map((id) => t.w.guidOf(id)); await t.loaded(); return guids[0]; };
  t.undo = async (n = 1) => { while (n--) if (t.ed.undo().journal) await t.loaded(); };
  t.redo = async (n = 1) => { while (n--) if (t.ed.redo().journal) await t.loaded(); };
  t.copy = (...guids) => t.ed.snapshot(guids.map(t.id));
  t.id = (guid) => t.w.productByGuid(guid);
  t.cell = (guid, prop, value) => t.change(writeCells([{ kind: 'prop', id: t.id(guid), prop, value, yes: 'Yes', no: 'No' }], { merge: mergeJournal }));
  t.rows = async (guid) => (t.id(guid) ? (await engine.properties(t.id(guid))).sets.flatMap((s) => s.rows.map((r) => ({ key: s.name + '.' + r.name, value: r.value, edit: r.edit }))) : []);
  t.value = async (guid, key) => (await t.rows(guid)).find((r) => r.key === key)?.value;
  t.edit = async (guid, key, value) => t.ed.setProperty(t.id(guid), (await t.rows(guid)).find((r) => r.key === key).edit, value);
  Object.defineProperty(t, 'w', { get: () => new ModelWriter(t.ed.W, t.ed.api, t.ed.mid) });
  return t;
}
const open = (text, reload) => openBytes(new TextEncoder().encode(text), reload);

const IS = {
  ObjectPlacement: /^IFCLOCALPLACEMENT/, PlacementRelTo: /^IFCLOCALPLACEMENT/, RelativePlacement: /^IFCAXIS2PLACEMENT/, Representation: /^IFCPRODUCTDEFINITIONSHAPE/,
  RelatingPropertyDefinition: /^IFC(PROPERTYSET|ELEMENTQUANTITY)/, HasPropertySets: /^IFC(PROPERTYSET|ELEMENTQUANTITY)/, HasProperties: /^IFC(PROPERTY(SINGLE|ENUM|LIST|BOUNDED|TABLE|REF)|COMPLEXPROPERTY)/, Quantities: /^IFC(QUANTITY|PHYSICAL)/,
  RelatingType: /(TYPE|STYLE)$/, RelatingMaterial: /^IFCMATERIAL/, RelatingStructure: /^IFC(BUILDING|SITE|SPACE|PROJECT)/, RelatedElements: /^IFC(WALL|DOOR|WINDOW|COLUMN|SLAB|FURN|BUILDINGELEMENTPROXY|SYSTEM)/, RelatingBuildingElement: /^IFC(WALL|SLAB)/, RelatedOpeningElement: /^IFCOPENING/,
};
/** The references of the saved file, opened again, to lines it does not have or to lines of another kind than belong there. */
async function faults(t) {
  const { api, modelID: mid } = (await openBytes(t.ed.save())).engine, all = api.GetAllLines(mid), out = [];
  const cls = (id) => { const l = api.GetLine(mid, id, false); return l && api.GetNameFromTypeCode(l.type).toUpperCase(); };
  for (let i = 0; i < all.size(); i++) {
    const line = api.GetLine(mid, all.get(i), false);
    for (const k of Object.keys(line)) for (const v of [line[k]].flat(3)) {
      if (v?.type !== 5) continue;
      const c = cls(v.value);
      if (!c || (IS[k] && !IS[k].test(c))) out.push(`#${all.get(i)}=${cls(all.get(i))}.${k} → #${v.value}=${c || 'not there'}`);
    }
  }
  return out;
}
const whole = async (t, what) => { const f = await faults(t); ok(!f.length, what + ': every line named in the saved file is there', f); };
const refused = async (run) => { try { await run(); return null; } catch (e) { return e.userFacing ? e.message : 'not in words: ' + e.message; } };

/** A new building with one drawn wall on its one level. */
async function drawn(reload) {
  const t = await open(N.newBuilding({ name: 'N', levels: N.stackLevels(1, 3000, () => 'L1'), fileName: 'n.ifc', now: new Date('2026-12-09T12:00:00Z') }), reload);
  t.walls = () => OPS.snapshotModel(t.ed).walls;
  t.draw = async (y) => { const had = new Set(t.walls().map((w) => w.guid)); await t.change(OPS.drawWalls({ storey: OPS.snapshotModel(t.ed).levels[0].guid, segs: [{ a: [0, y], b: [6000, y] }], typeKey: 'int-2x4', height: 2700 })); return t.walls().find((w) => !had.has(w.guid)).guid; };
  t.height = (guid) => t.walls().find((w) => w.guid === guid)?.height;
  t.wall = await t.draw(0);
  return t;
}

for (const reload of [false, true]) {
  const how = reload ? 'as in the page' : 'without loading again';
  for (const schema of ['IFC2X3', 'IFC4', 'IFC4X3_ADD2']) await section(`${schema}, ${how}: copy, Undo of a paste before it, paste`, async () => {
    const A = g(7), B = g(8);
    let t = await open(twoWalls(schema), reload);
    await t.paste(t.copy(A), { dx: 1000 });   // gives every element its number
    let snap = t.copy(B);
    await t.undo();
    let c = await t.paste(snap, { dx: 3000 });
    await whole(t, 'paste A, copy B, Undo, paste');
    ok(await t.value(c, 'Maker.Name') === 'north', 'the copy has the set of B', await t.rows(c));
    await t.undo(); await whole(t, 'Undo');
    await t.redo(); await whole(t, 'Redo');

    t = await open(twoWalls(schema), reload);
    c = await t.paste(t.copy(A), { dx: 1000 });
    await t.cell(c, 'Fire.Rating', '60');
    snap = t.copy(c);
    await t.undo(2);
    c = await t.paste(snap, { dx: 3000 });
    await whole(t, 'paste A, type a value, copy the copy, Undo of both, paste');
    ok(await t.value(c, 'Fire.Rating') === '60' && await t.value(c, 'Maker.Name') === 'north', 'it is pasted as it was copied', await t.rows(c));
    ok(await t.value(A, 'Fire.Rating') === undefined, 'A is left alone', await t.rows(A));
    await t.edit(c, 'Maker.Name', 'south');
    ok(await t.value(A, 'Maker.Name') === 'north' && await t.value(c, 'Maker.Name') === 'south', 'an edit of the copy is its own');
    await t.undo(2); await t.redo(2);
    ok(await t.value(c, 'Maker.Name') === 'south' && await t.value(c, 'Fire.Rating') === '60', 'Undo and Redo of it', await t.rows(c));
    await whole(t, 'after them');

    t = await open(twoWalls(schema), reload);
    await t.change(setPinned([A], true));
    snap = t.copy(A);
    await t.undo();
    await t.cell(B, 'Fire.Rating', '30');   // new lines take the numbers the pin had
    c = await t.paste(snap, { dx: 1000 });
    await whole(t, 'pin A, copy A, Undo, type a value for B, paste');
    ok(await t.value(c, 'Fire.Rating') === undefined, 'nothing of B is on the copy', await t.rows(c));

    t = await open(twoWalls(schema), reload);
    await t.cell(A, 'Fire.Rating', '60');
    await t.cell(B, 'Fire.Rating', '30');
    await t.ed.setProperty(t.id(A), (await t.rows(A)).find((r) => r.key === 'Maker.Name').edit, 'south');
    await t.undo(); await t.undo(2);
    await whole(t, 'a value typed in Properties and two in a schedule, all undone');
    await t.redo(3);
    ok(await t.value(A, 'Maker.Name') === 'south' && await t.value(A, 'Fire.Rating') === '60' && await t.value(B, 'Maker.Name') === 'north', 'and Redo of them', [await t.rows(A), await t.rows(B)]);
    await whole(t, 'and Redo');
  });

  await section(`a drawn wall, ${how}`, async () => {
    let t = await drawn(reload), snap, c;
    await t.change(OPS.changeWall(t.wall, { height: 2400 }));
    snap = t.copy(t.wall);
    await t.undo();
    c = await t.paste(snap, { dy: 2000 });
    await whole(t, 'change the height, copy, Undo, paste');
    ok(t.height(t.wall) === 2700 && t.height(c) === 2700, 'its shape and its height agree: the wall as it is now', [t.height(t.wall), t.height(c)]);

    t = await drawn(reload);
    snap = t.copy(t.wall);
    await t.change(OPS.changeWall(t.wall, { height: 2400 }));
    c = await t.paste(snap, { dy: 2000 });
    await whole(t, 'copy, change the height, paste');
    ok(t.height(c) === 2400, 'the copy is the wall as it is now', t.height(c));

    t = await drawn(reload);
    const other = await t.draw(9000);
    snap = t.copy(other);
    await t.undo();
    await t.draw(5000);   // new lines take the numbers it had
    const before = t.ed.save().length, said = await refused(() => t.paste(snap, { dy: 2000 }));
    ok(/no longer in the model/.test(said || ''), 'copy a drawn wall, Undo the drawing, draw another, paste: refused in words', said);
    ok(t.ed.save().length === before && t.walls().length === 2, 'and nothing was written', t.walls().length);
    await whole(t, 'after it');

    t = await drawn(reload);
    snap = t.copy(t.wall);
    await t.undo(); await t.redo();
    c = await t.paste(snap, { dy: 2000 });
    await whole(t, 'copy a drawn wall, Undo, Redo, paste');
    ok(t.walls().length === 2 && t.height(c) === 2700, 'the copy is a wall of its own', t.walls().length);

    if (reload) {   // the numbers are the same again, so Redo finds what was cut
      t = await drawn(reload);
      snap = t.copy(t.wall);
      t.ed.removeElements([t.id(t.wall)]); await t.loaded();
      c = await t.paste(snap, { dy: 2000, keepNumbers: true });
      await t.undo(3); await t.redo(3);
      ok(same(t.walls().map((w) => [w.guid, w.height]), [[c, 2700]]), 'draw a wall, cut it, paste it, Undo and Redo of all three', t.walls().length);
      await whole(t, 'after them');
    }

    t = await drawn(reload);
    await t.change(OPS.placeOpening({ wall: t.wall, typeKey: 'door-single', offset: 1000 }));
    const doors = () => OPS.snapshotModel(t.ed).openings, doorOf = (wall) => doors().find((d) => d.wallGuid === wall).guid;
    c = await t.paste(t.copy(t.wall, doorOf(t.wall)), { dy: 2000 });
    const at = () => doors().map((d) => [d.wallGuid === c ? 'copy' : 'wall', d.offset]).sort();
    await t.change(OPS.changeOpening(doorOf(c), { offset: 3000 }));
    await whole(t, 'paste a wall with a door, move the door of the copy');
    ok(same(at(), [['copy', 3000], ['wall', 1000]]), 'the door of the wall stays', at());
    await t.undo();
    snap = t.copy(c, doorOf(c));
    await t.undo();
    c = await t.paste(snap, { dy: 5000 });
    await whole(t, 'copy the copy, Undo its paste, paste');
    ok(same(at(), [['copy', 1000], ['wall', 1000]]), 'it has its door', at());
  });

  await section(`a value typed in a schedule for a pasted element, ${how}`, async () => {
    const t = await drawn(reload), c = await t.paste(t.copy(t.wall), { dy: 2000 });
    await t.cell(c, 'Pset_WallCommon.FireRating', '60');
    await t.change(writeCells([{ kind: 'mark', id: t.id(c), value: 'W2' }], { merge: mergeJournal }));
    const now = async () => [await t.value(c, 'Pset_WallCommon.FireRating'), t.ed.api.GetLine(t.ed.mid, t.id(c), false)?.Tag?.value, await t.value(t.wall, 'Pset_WallCommon.FireRating')];
    for (const round of ['once', 'twice']) {
      await t.undo(3); await t.redo(3);
      ok(same(await now(), ['60', 'W2', undefined]), 'Undo and Redo of the paste, the value and the mark, ' + round, await now());
    }
    await t.undo(3);
    await refused(() => t.change(OPS.op((w) => { w.make('IFCCARTESIANPOINT', [0, 0].map((x) => w.T('IFCLENGTHMEASURE', x))); throw new Error('no'); })));   // a tool that says no when it has begun: the numbers after it are others
    await t.redo(3);
    ok(same(await now(), ['60', 'W2', undefined]), 'the same with a tool between that says no', await now());
    await whole(t, 'after them');

    // an edit in Properties is not followed by a load, so the numbers after it are others the second time
    const u = await open(twoWalls('IFC4'), reload), item = { name: 'Table', category: 'furniture', uuid: '11111111-1111-4111-8111-111111111111', version: 1, body: { type: 'box', x: 0, y: 0, z: 0, w: 600, d: 600, h: 800 } };
    await u.edit(g(8), 'Maker.Name', 'south');
    const id = u.ed.placeItem(item, { storey: 9, x: 2000, y: 2000, itemNumber: '1' }).id;
    await u.loaded();
    await u.change(writeCells([{ kind: 'prop', id, prop: 'Fire.Rating', value: '90', yes: 'Yes', no: 'No' }], { merge: mergeJournal }));
    await u.undo(3); await u.redo(3);
    const placed = u.w.guidOf(u.ed.changes[1].id);
    ok(await u.value(placed, 'Fire.Rating') === '90', 'the same for a library item', await u.rows(placed));
    await whole(u, 'after it');
  });
}

/** A wall with a door, and three property sets that each hold a Reference. */
const doorWall = file('IFC4', `#30=IFCWALL('${g(30)}',$,'W',$,$,#31,$,$,$);
#31=IFCLOCALPLACEMENT(#17,#5);
#40=IFCOPENINGELEMENT('${g(40)}',$,'O',$,$,#41,$,$,$);
#41=IFCLOCALPLACEMENT(#31,#5);
#50=IFCDOOR('${g(50)}',$,'D',$,$,#51,$,$,$,$,$,$,$);
#51=IFCLOCALPLACEMENT(#41,#5);
#60=IFCRELVOIDSELEMENT('${g(60)}',$,$,$,#30,#40);
#61=IFCRELFILLSELEMENT('${g(61)}',$,$,$,#40,#50);
#62=IFCRELCONTAINEDINSPATIALSTRUCTURE('${g(62)}',$,$,$,(#30,#50),#9);
${['Pset_WallCommon', 'Pset_Mine', 'Pset_Third'].map((name, i) => `#${70 + i * 5}=IFCPROPERTYSET('${g(70 + i * 5)}',$,'${name}',$,(#${71 + i * 5}));
#${71 + i * 5}=IFCPROPERTYSINGLEVALUE('Reference',$,IFCLABEL('r${i}'),$);
#${72 + i * 5}=IFCRELDEFINESBYPROPERTIES('${g(72 + i * 5)}',$,$,$,(#30),#${70 + i * 5});`).join('\n')}`);
const KINDS = ['IFCWALL', 'IFCOPENINGELEMENT', 'IFCDOOR', 'IFCFURNISHINGELEMENT', 'IFCFURNITURE', 'IFCBUILDINGELEMENTPROXY'];
for (const reload of [false, true]) await section(`a Redo that gives other numbers, ${reload ? 'as in the page' : 'without loading again'}`, async () => {
  /** A tool that says no when it has written `k` lines: the numbers after it are others. */
  const no = async (t, k) => { if (k) await refused(() => t.change(OPS.op((w) => { for (let i = 0; i < k; i++) w.make('IFCCARTESIANPOINT', [0, 0].map((x) => w.T('IFCLENGTHMEASURE', x))); throw new Error('no'); }))); };
  /** Every element: its name, its description, where it is and its rows, without the element number. */
  const all = async (t) => { const out = []; for (const c of KINDS) for (const id of new Set(t.ed.api.GetLineIDsWithType(t.ed.mid, WebIFC[c]))) { const l = t.ed.api.GetLine(t.ed.mid, id, false); if (l) out.push([l.Name.value, l.Description?.value, t.ed.api.GetWorldTransformMatrix(t.ed.mid, l.ObjectPlacement.value)[12], ...(await t.rows(l.GlobalId.value)).filter((r) => !/ElementNumber/.test(r.key)).map((r) => r.key + '=' + r.value).sort()].join(' ')); } return out.sort(); };
  const TO = 20;
  /** `run` after a paste of the wall with its door, then Undo, a tool that says no after 0 to 20 lines, and Redo. */
  const shifted = async (what, run) => {
    const bad = [];
    for (let k = 0; k <= TO; k++) {
      const t = await open(doorWall, reload), r = t.ed.pasteElements(t.copy(g(30), g(50)), { dx: 900 }), guids = r.all.map((id) => t.w.guidOf(id));
      await t.loaded();
      const n = t.ed.changes.length, part = (name) => t.id(guids.find((x) => t.ed.api.GetLine(t.ed.mid, t.id(x), false)?.Name.value === name));
      await run(t, part); await t.loaded();
      const want = await all(t), back = t.ed.changes.length - n + 1;
      await t.undo(back); await no(t, k);
      const said = await refused(() => t.redo(back));
      if (said || !same(await all(t), want)) bad.push([k, said || (await all(t)).filter((x) => !want.includes(x))]);
      await t.undo(back); await t.redo(back);
      if (!same(await all(t), want)) bad.push([k, 'the second time']);
    }
    ok(!bad.length, what + ', Undo, a tool that says no, Redo, twice', bad.slice(0, 3));
  };
  for (const name of ['W', 'O', 'D']) {
    await shifted('a description typed for ' + name + ' of a pasted wall with a door', (t, part) => t.ed.setAttribute(part(name), 'Description', 'd'));
    await shifted('a delete of ' + name + ' of it', (t, part) => t.ed.removeElements([part(name)]));
  }
  for (const set of ['Pset_WallCommon', 'Pset_Mine', 'Pset_Third']) await shifted('a value typed in ' + set + ' of it', (t, part) => t.edit(t.w.guidOf(part('W')), set + '.Reference', 'typed'));
  const item = (name, n) => ({ name, category: 'furniture', uuid: '11111111-1111-4111-8111-11111111111' + n, version: 1, body: { type: 'box', x: 0, y: 0, z: 0, w: 600, d: 600, h: 800 } });
  await shifted('a library item placed, pasted, swapped and given a value in its type, and the first one pasted again', async (t) => {
    const like = (guid, x) => t.w.guidOf(t.ed.placeLike(t.id(guid), { storey: 9, x, y: 0, itemNumber: String(x) }).id);
    const a = t.w.guidOf(t.ed.placeItem(item('Table', 1), { storey: 9, x: 1, y: 0, itemNumber: '1' }).id); await t.loaded();
    const b = like(a, 2); await t.loaded();
    t.ed.swapItem(t.id(b), item('Chair', 2)); await t.loaded();
    await t.edit(b, 'CadCraft_LibraryItem (type).Library', 'mine');
    like(a, 3); await t.loaded();
    t.ed.removeElements([t.id(a)]);
  });

  // the wall is given the set that the others have too, so a value that lands in it shows on them
  let t = await open(twoWalls('IFC4'), reload), c = await t.paste(t.copy(g(7)), { dx: 1000 });
  await t.edit(c, 'Maker.Name', 'mine');
  await t.undo(2); await no(t, 3); await t.redo(2); await t.undo(2); await t.redo(2);
  const names = async () => [await t.value(c, 'Maker.Name'), await t.value(g(7), 'Maker.Name'), await t.value(g(8), 'Maker.Name')];
  ok(same(await names(), ['mine', 'north', 'north']), 'a value typed in Properties for a pasted wall stays its own', await names());

  const bad = [];
  for (let k = 1; k <= TO; k++) {
    t = await open(doorWall, reload);
    await t.paste(t.copy(g(30), g(50)), { dx: 900 });
    await t.undo(); await no(t, k); await t.redo(); await t.undo();
    const r = t.ed.pasteElements(t.copy(g(30), g(50)), { dx: 5000 }), door = r.all.map((id) => t.w.guidOf(id)).find((x) => t.ed.api.GetLine(t.ed.mid, t.id(x), false).Name.value === 'D');
    await t.loaded();
    t.ed.removeElements([t.id(door)]); await t.loaded();
    if (t.id(door) || (await all(t)).filter((x) => x.startsWith('W')).length !== 2) bad.push([k, await all(t)]);
  }
  ok(!bad.length, 'a new element with a number that such a Redo gave before: Delete takes the one that is picked', bad.slice(0, 2));

  t = await open(twoWalls('IFC4'), reload);
  await t.edit(g(7), 'Maker.Name', 'south');
  const older = t.copy(g(7));
  await t.undo(); t.copy(g(8));
  t.ed.setAttribute(t.id(g(8)), 'Description', 'd');
  await t.cell(g(8), 'Fire.Rating', '30'); await t.undo(2);
  await t.cell(g(8), 'Fire.Rating', '60'); await t.cell(g(8), 'Smoke.Rating', '60');
  c = await t.paste(older, { dx: 1000 });
  ok(await t.value(c, 'Maker.Name') === 'south', 'an older copy is pasted as it was copied when another has been made since', await t.rows(c));
  await whole(t, 'after it');

  // the command line folds the steps of a batch into one that it puts in the list itself
  t = await open(twoWalls('IFC4'), reload);
  await t.cell(g(7), 'Fire.Rating', '60');
  const { kind, id, ids, journal, label, again } = t.ed.changes.pop();
  t.ed.changes.push({ kind, id, ids, journal, label, again });
  const batch = t.copy(g(7));
  await t.undo(); await t.redo(); await t.undo();
  await t.cell(g(8), 'Smoke.Rating', '30');
  c = await t.paste(batch, { dx: 1000 });
  ok(await t.value(c, 'Fire.Rating') === '60' && await t.value(c, 'Smoke.Rating') === undefined, 'a step that the command line made: Undo, Redo, and a copy of what it wrote', await t.rows(c));
  await whole(t, 'after that');
});

/** Elements #40, #50 and #60 of one type (#30), with one common set (#10) given by `rels` and listed by the type when `typed`. */
const three = (cls, [x, y, h], set, rels, typed, extra = '') => file('IFC4', `#10=IFCPROPERTYSET('${g(10)}',$,'${set}',$,(#11,#12,#13));
#11=IFCPROPERTYSINGLEVALUE('LoadBearing',$,IFCBOOLEAN(.F.),$);
#12=IFCPROPERTYSINGLEVALUE('IsExternal',$,IFCBOOLEAN(.F.),$);
#13=IFCPROPERTYSINGLEVALUE('Reference',$,IFCIDENTIFIER('T400'),$);
#14=IFCRELCONTAINEDINSPATIALSTRUCTURE('${g(14)}',$,$,$,(#40,#50,#60),#9);
#30=${cls}TYPE('${g(30)}',$,'T',$,$,${typed ? '(#10)' : '$'},$,$,$,.NOTDEFINED.);
#31=IFCRELDEFINESBYTYPE('${g(31)}',$,$,$,(#40,#50,#60),#30);
${rels.map((r, i) => `#${20 + i}=IFCRELDEFINESBYPROPERTIES('${g(20 + i)}',$,$,$,${r},#10);`).join('\n')}
${extra}${[40, 50, 60].map((id, i) => `#${id}=${cls}('${g(id)}',$,'E',$,$,#${id + 1},#${id + 2},$,$);
#${id + 1}=IFCLOCALPLACEMENT(#17,#${id + 3});
#${id + 2}=IFCPRODUCTDEFINITIONSHAPE($,$,(#${id + 4}${cls === 'IFCWALL' ? ',#' + (id + 100) : ''}));
#${id + 3}=IFCAXIS2PLACEMENT3D(#${id + 5},$,$);
#${id + 4}=IFCSHAPEREPRESENTATION(#3,'Body','SweptSolid',(#${id + 6}));
#${id + 5}=IFCCARTESIANPOINT((${i * 9000}.,0.,0.));
#${id + 6}=IFCEXTRUDEDAREASOLID(#${id + 7},#5,#18,${h}.);
#${id + 7}=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,${x}.,${y}.);${cls === 'IFCWALL' ? `
#${id + 100}=IFCSHAPEREPRESENTATION(#3,'Axis','Curve2D',(#${id + 101}));
#${id + 101}=IFCPOLYLINE((#${id + 102},#${id + 103}));
#${id + 102}=IFCCARTESIANPOINT((${-x / 2}.,0.));
#${id + 103}=IFCCARTESIANPOINT((${x / 2}.,0.));` : ''}`).join('\n')}`);
const LAYERS = `#70=IFCMATERIAL('Brick',$,$);
#71=IFCMATERIALLAYER(#70,200.,$,$,$,$,$);
#72=IFCMATERIALLAYERSET((#71),'L',$);
#73=IFCMATERIALLAYERSETUSAGE(#72,.AXIS2.,.POSITIVE.,-100.,$);
#74=IFCRELASSOCIATESMATERIAL('${g(74)}',$,$,$,(#40,#50,#60),#73);
#75=IFCRELASSOCIATESMATERIAL('${g(75)}',$,$,$,(#30),#72);
`;
const ME = g(40);
for (const [cls, size, set, adopt, extra, later] of [
  ['IFCCOLUMN', [400, 400, 3000], 'Pset_ColumnCommon', adoptMembers, '', null],
  ['IFCWALL', [4000, 200, 3000], 'Pset_WallCommon', adoptWalls, LAYERS, null],
  ['IFCSLAB', [4000, 4000, 200], 'Pset_SlabCommon', adoptFloors, '', () => changeDrawnFloor(ME, { use: 'roof' })],
]) await section(`Make editable: ${cls}`, async () => {
  for (const [how, rels, typed, before] of [
    ['its type lists the set too', ['(#40)'], true], ['a relation for all, and its type lists the set', ['(#40,#50,#60)'], true],
    ['two relations give the set', ['(#40)', '(#50,#60)'], false], ['two relations give it the set', ['(#40)', '(#40,#50,#60)'], false],
    ['one relation for all', ['(#40,#50,#60)'], false], ['one relation for all, a value edited before', ['(#40,#50,#60)'], false, true],
  ]) {
    const t = await open(three(cls, size, set, rels, typed, extra), true);
    if (before) await t.edit(ME, set + '.LoadBearing', 'Yes');
    const rest = async () => JSON.stringify([(await t.rows(g(50))).filter((r) => r.key.startsWith(set)).map((r) => r.key + '=' + r.value), (await t.rows(g(60))).filter((r) => r.key.startsWith(set)).map((r) => r.key + '=' + r.value)]);
    const were = await rest();
    await t.change(adopt([ME]));
    if (later) await t.change(later());
    ok(await rest() === were, how + ': the type and the others keep their values', [were, await rest()]);
    ok((await t.rows(ME)).filter((r) => r.key === set + '.Reference').length === 1, how + ': it has the set once', await t.rows(ME));
    await whole(t, how);
    const n = later ? 2 : 1;
    await t.undo(n);
    ok(await rest() === were, how + ': Undo');
    await t.redo(n);
    ok(await rest() === were, how + ': Redo');
    await whole(t, how + ', Undo and Redo');
  }
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
