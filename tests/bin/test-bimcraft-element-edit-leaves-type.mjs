#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * An edit of a property set that an element has changes that element only (Help: "Why your edit changes only one element"):
 * also when the element's type lists the same set, when two relations give the element the set, and when a relation lists
 * its sets without IFCPROPERTYSETDEFINITIONSET, (#10,#11), which is not valid IFC but is read. Undo gives every value back,
 * also one that a type's edit had changed before the element got its own set.
 *
 *   node tests/bin/test-bimcraft-element-edit-leaves-type.mjs [--verbose]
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
const { adoptMembers } = await app('member-adopt.js');
const { ModelWriter } = await app('model-write.js');
const { applyChanges } = await app('own-psets-ifc.js');

const VERBOSE = process.argv.includes('--verbose');
let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 500))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Walls A (#7), B (#8) and C (#9), all of type T (#30). `rels` gives them the sets Fire (#10) and Maker (#11); T lists `typeSets`. */
const file = (schema, rels, typeSets = '$') => {
  const wall = (id, name) => `#${id}=IFCWALL('0YvCtVUKr0kugbFTf53O9${id}',$,'${name}',$,$,$,$,$${schema === 'IFC2X3' ? '' : ',$'});`;
  return `ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('','',(''),(''),'','','');
FILE_SCHEMA(('${schema}'));
ENDSEC;
DATA;
#1=IFCPROJECT('0YvCtVUKr0kugbFTf53O01',$,'P',$,$,$,$,(#3),#2);
#2=IFCUNITASSIGNMENT((#4));
#3=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#5,$);
#4=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#5=IFCAXIS2PLACEMENT3D(#6,$,$);
#6=IFCCARTESIANPOINT((0.,0.,0.));
${[[7, 'A'], [8, 'B'], [9, 'C']].map((w) => wall(...w)).join('\n')}
#10=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O10',$,'Fire',$,(#12));
#11=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O11',$,'Maker',$,(#13));
#12=IFCPROPERTYSINGLEVALUE('Rating',$,IFCLABEL('60'),$);
#13=IFCPROPERTYSINGLEVALUE('Name',$,IFCLABEL('north'),$);
#14=IFCRELCONTAINEDINSPATIALSTRUCTURE('0YvCtVUKr0kugbFTf53O14',$,$,$,(#7,#8,#9),#16);
#15=IFCRELAGGREGATES('0YvCtVUKr0kugbFTf53O15',$,$,$,#1,(#16));
#16=IFCBUILDINGSTOREY('0YvCtVUKr0kugbFTf53O16',$,'S',$,$,$,$,$,.ELEMENT.,0.);
#30=IFCWALLTYPE('0YvCtVUKr0kugbFTf53O30',$,'T',$,$,${typeSets},$,$,$,.STANDARD.);
#31=IFCRELDEFINESBYTYPE('0YvCtVUKr0kugbFTf53O31',$,$,$,(#7,#8,#9),#30);
${rels.map(([objs, sets], i) => `#${20 + i}=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O${20 + i}',$,$,$,${objs},${sets});`).join('\n')}
ENDSEC;
END-ISO-10303-21;
`;
};
const NAMES = { 7: 'A', 8: 'B', 9: 'C' };

async function openBytes(bytes) {
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(bytes);
  return { engine, ed: new IfcEditor(WebIFC, engine) };
}
const open = (...a) => openBytes(new TextEncoder().encode(file(...a)));
/** What Properties lists for the walls: 'Fire.Rating=60', 'Fire (type).Rating=60' … A set listed twice is there twice. */
async function shown(engine, walls) {
  const out = {};
  for (const id of walls) {
    const { sets } = await engine.properties(id);
    out[NAMES[id] || 'copy'] = sets.filter((s) => s.name !== 'CadCraft_ElementNumber').flatMap((s) => s.rows.map((r) => s.name + '.' + r.name + '=' + r.value));
  }
  return out;
}
/** The same after saving and opening again, which must not differ. */
async function list(t, walls = [7, 8, 9]) {
  const now = await shown(t.engine, walls);
  const then = await shown((await openBytes(t.ed.save())).engine, walls);
  ok(same(now, then), 'the saved file, opened again, shows the same', [now, then]);
  return now;
}
/** Change a value as Properties does: by the row the element shows. */
async function edit(t, id, set, prop, value) {
  const row = (await t.engine.properties(id)).sets.find((s) => s.name === set)?.rows.find((r) => r.name === prop);
  if (!row?.edit) throw new Error('No row ' + set + '.' + prop + ' on #' + id);
  return t.ed.setProperty(id, row.edit, value);
}
/** What the block for the project's own sets does to one wall: type a value, or take the set off. */
const put = (t, c, id = 7) => t.ed.modelChange((ed) => new ModelWriter(WebIFC, ed.api, ed.mid).run((w) => applyChanges(w, [{ guid: w.guidOf(id), set: 'Fire', ...c }])), {});
const lines = (t) => new TextDecoder().decode(t.ed.save()).split('\n').filter((l) => /^#\d+/.test(l));

for (const schema of ['IFC2X3', 'IFC4', 'IFC4X3_ADD2']) {
  const own = (r) => 'Fire.Rating=' + r, type = (r) => 'Fire (type).Rating=' + r;

  await section(schema + ': the type lists the set that a relation gives to the wall', async () => {
    const t = await open(schema, [['(#7)', '#10']], '(#10)');
    const were = await list(t);
    ok(same(were, { A: [own(60), type(60)], B: [type(60)], C: [type(60)] }), 'A shows it as its own and as its type’s, B and C as their type’s', were);
    await edit(t, 7, 'Fire', 'Rating', '90');
    const now = { A: [own(90), type(60)], B: [type(60)], C: [type(60)] };
    ok(same(await list(t), now), 'editing A’s own row changes A alone', await shown(t.engine, [7, 8, 9]));
    t.ed.undo();
    ok(same(await list(t), were), 'Undo gives the value back');
    t.ed.redo();
    ok(same(await list(t), now), 'Redo changes A alone', await shown(t.engine, [7, 8, 9]));
    const n = lines(t).length;
    await edit(t, 7, 'Fire', 'Rating', '120');
    ok(lines(t).length === n, 'A’s own set is then written where it is');
    await edit(t, 8, 'Fire (type)', 'Rating', '30');
    ok(same(await list(t), { A: [own(120), type(30)], B: [type(30)], C: [type(30)] }), 'editing the type’s row changes it for every wall, and A keeps its own', await shown(t.engine, [7, 8, 9]));
  });

  await section(schema + ': two walls share the set that their type lists', async () => {
    const t = await open(schema, [['(#7,#8)', '#10']], '(#10)');
    await edit(t, 7, 'Fire', 'Rating', '90');
    await edit(t, 8, 'Fire', 'Rating', '120');   // the last one in the relation: nobody shares the set with it but the type
    ok(same(await list(t), { A: [own(90), type(60)], B: [own(120), type(60)], C: [type(60)] }), 'each edited in turn: the type keeps its value', await shown(t.engine, [7, 8, 9]));
    t.ed.undo(); t.ed.undo();
    ok(same(await list(t), { A: [own(60), type(60)], B: [own(60), type(60)], C: [type(60)] }), 'Undo of both', await shown(t.engine, [7, 8, 9]));
  });

  for (const rel of ['(#7)', '(#7,#8)']) await section(schema + ': the type’s value changed first, then the wall’s, the set given to ' + rel, async () => {
    const t = await open(schema, [[rel, '#10']], '(#10)');
    const were = await list(t);
    await edit(t, 9, 'Fire (type)', 'Rating', '30');
    const typed = await list(t);
    await edit(t, 7, 'Fire', 'Rating', '90');
    const now = { ...typed, A: [own(90), type(30)] };
    ok(same(await list(t), now), 'A has its own value, the type its own', await shown(t.engine, [7, 8, 9]));
    t.ed.undo();
    ok(same(await list(t), typed), 'Undo of A’s', await shown(t.engine, [7, 8, 9]));
    t.ed.undo();
    ok(same(await list(t), were), 'Undo of the type’s: every wall is as it was, A too', await shown(t.engine, [7, 8, 9]));
    t.ed.redo(); t.ed.redo();
    ok(same(await list(t), now), 'Redo of both', await shown(t.engine, [7, 8, 9]));
    t.ed.undo(); t.ed.undo();
    ok(same(await list(t), were), 'Undo of both once more', await shown(t.engine, [7, 8, 9]));
  });

  await section(schema + ': a wall copied after an edit that is then undone', async () => {
    const t = await open(schema, [['(#7,#8)', '#10']], '(#10)');
    const were = await list(t);
    await edit(t, 7, 'Fire', 'Rating', '90');
    const snap = t.ed.snapshot([7]);
    t.ed.undo();
    const copy = t.ed.pasteElements(snap, { dx: 1000 }).ids[0];
    ok((await list(t, [copy])).copy.length === 2, 'the copy has the set', await shown(t.engine, [copy]));
    ok(same(await list(t), were), 'the others are as they were', await shown(t.engine, [7, 8, 9]));
    const all = lines(t), have = new Set(all.map((l) => /^#\d+/.exec(l)[0]));
    const lost = all.filter((l) => (l.replace(/'[^']*'/g, '').match(/#\d+/g) || []).some((r) => !have.has(r)));
    ok(!lost.length, 'every line named in the saved file is in it', lost);
  });

  await section(schema + ': a set of the project’s own that the type lists too', async () => {
    const t = await open(schema, [['(#7)', '#10']], '(#10)');
    const were = await list(t);
    put(t, { op: 'put', prop: 'Rating', type: 'IFCLABEL', value: '90' });
    ok(same(await list(t), { ...were, A: [own(90), type(60)] }), 'a value typed in its block changes A alone', await shown(t.engine, [7, 8, 9]));
    t.ed.undo();
    ok(same(await list(t), were), 'Undo of it');
    put(t, { op: 'drop' });
    ok(same(await list(t), { ...were, A: [type(60)] }), 'taken off A, the type keeps it', await shown(t.engine, [7, 8, 9]));
    t.ed.undo();
    ok(same(await list(t), were), 'Undo of that');
  });

  await section(schema + ': a set taken off a wall leaves the values that another wall’s own set shares with it', async () => {
    const t = await openBytes(new TextEncoder().encode(file(schema, [['(#7,#8)', '#10']]).replace("'Fire',$,(#12)", "'Fire',$,(#12,#13)")));
    await edit(t, 7, 'Fire', 'Rating', '90');   // A's own set now has a Rating of its own, and still the Name line of B's
    put(t, { op: 'drop' }, 8);
    ok(same(await list(t), { A: ['Fire.Rating=90', 'Fire.Name=north'], B: [], C: [] }), 'A keeps both values', await shown(t.engine, [7, 8, 9]));
  });

  await section(schema + ': a set that no type lists', async () => {
    const t = await open(schema, [['(#7)', '#10']], '(#11)');
    const was = lines(t);
    await edit(t, 7, 'Fire', 'Rating', '90');
    const changed = lines(t).filter((l, i) => l !== was[i]);
    ok(changed.length === 1 && changed[0].startsWith('#12=') && lines(t).length === was.length, 'is written where it is', changed);
  });
}

await section('Make editable gives a column the sets of the type it had: an edit of them leaves that type', async () => {
  const col = (id, x) => `#${id}=IFCCOLUMN('0YvCtVUKr0kugbFTf53O${id}',$,'${id}',$,$,#${id + 1},#${id + 2},$,$);
#${id + 1}=IFCLOCALPLACEMENT(#17,#${id + 3});
#${id + 2}=IFCPRODUCTDEFINITIONSHAPE($,$,(#${id + 4}));
#${id + 3}=IFCAXIS2PLACEMENT3D(#${id + 5},$,$);
#${id + 4}=IFCSHAPEREPRESENTATION(#3,'Body','SweptSolid',(#${id + 6}));
#${id + 5}=IFCCARTESIANPOINT((${x}.,0.,0.));
#${id + 6}=IFCEXTRUDEDAREASOLID(#19,#5,#18,3000.);`;
  const text = file('IFC4', []).replace(/#7=[^]*#9=[^\n]*\n/, '').replace(/#30=[^]*ENDSEC/, `#17=IFCLOCALPLACEMENT($,#5);
#18=IFCDIRECTION((0.,0.,1.));
#19=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,400.,400.);
#30=IFCCOLUMNTYPE('0YvCtVUKr0kugbFTf53O30',$,'T',$,$,(#10),$,$,$,.COLUMN.);
#31=IFCRELDEFINESBYTYPE('0YvCtVUKr0kugbFTf53O31',$,$,$,(#40,#50),#30);
${col(40, 0)}
${col(50, 5000)}
ENDSEC`).replace('(#7,#8,#9),#16', '(#40,#50),#16').replace("'S',$,$,$", "'S',$,$,#17");
  const t = await openBytes(new TextEncoder().encode(text));
  const fire = async (id) => (await t.engine.properties(id)).sets.filter((s) => s.name.startsWith('Fire')).map((s) => s.name + '=' + s.rows[0].value);
  ok(same([await fire(40), await fire(50)], [['Fire (type)=60'], ['Fire (type)=60']]), 'both columns have the set from their type', [await fire(40), await fire(50)]);
  t.ed.modelChange(adoptMembers(['0YvCtVUKr0kugbFTf53O40']), { label: 'Make editable' });
  ok(same(await fire(40), ['Fire=60']), 'made editable, the first has it as its own', await fire(40));
  await edit(t, 40, 'Fire', 'Rating', '90');
  ok(same([await fire(40), await fire(50)], [['Fire=90'], ['Fire (type)=60']]), 'an edit of it leaves the other column and the type', [await fire(40), await fire(50)]);
});

for (const [schema, typeSets] of [['IFC2X3', '$'], ['IFC2X3', '(#10)'], ['IFC4', '$'], ['IFC4', '(#10)']]) {
  const named = 'IFCPROPERTYSETDEFINITIONSET((#10,#11))';
  for (const rels of [
    [['(#7,#8)', '#10'], ['(#7,#9)', '#10']],
    [['(#7,#9)', '#10'], ['(#7,#8)', '#10']],
    [['(#7)', '#10'], ['(#7,#9)', '#10']],
    [['(#7,#9)', '#10'], ['(#7)', '#10']],
    [['(#7,#9)', '#10'], ['(#7,#9)', '#10']],
    ...(schema === 'IFC4' ? [[['(#7,#8)', '#10'], ['(#7,#9)', named]], [['(#7,#9)', named], ['(#7,#8)', '#10']], [['(#7,#9)', named], ['(#7,#8,#9)', named]]] : []),
  ]) {
    await section(`${schema}: two relations give A the set, ${rels.map((r) => r.join(' ')).join(' and ')}, type ${typeSets}`, async () => {
      const t = await open(schema, rels, typeSets);
      const were = await list(t);
      t.ed.removeElements([9]);
      const gone = await list(t, [7, 8]);
      ok(same(gone, { A: were.A, B: were.B }), 'C deleted: A and B as they were', gone);
      await edit(t, 7, 'Fire', 'Rating', '90');
      const now = await list(t, [7, 8]);
      ok(same(now, { A: were.A.map((x) => x.replace('Fire.Rating=60', 'Fire.Rating=90')), B: were.B }), 'A has the new value, once', now);
      t.ed.undo();
      ok(same(await list(t, [7, 8]), gone), 'Undo of the edit');
      t.ed.undo();
      ok(same(await list(t), were), 'Undo of the Delete: A has the set once', await shown(t.engine, [7, 8, 9]));
      t.ed.redo();
      ok(same(await list(t, [7, 8]), gone), 'Redo of the Delete', await shown(t.engine, [7, 8]));
      t.ed.redo();
      ok(same(await list(t, [7, 8]), now), 'Redo of the edit', await shown(t.engine, [7, 8]));
      t.ed.undo(); t.ed.undo();
      ok(same(await list(t), were), 'Undo of both once more', await shown(t.engine, [7, 8, 9]));
    });
  }
}

for (const schema of ['IFC2X3', 'IFC4', 'IFC4X3_ADD2']) {
  await section(schema + ': a relation that lists its sets without a type name', async () => {
    const t = await open(schema, [['(#7,#8)', '(#10,#11)']]);
    const were = await list(t);
    ok(same(were, { A: ['Fire.Rating=60', 'Maker.Name=north'], B: ['Fire.Rating=60', 'Maker.Name=north'], C: [] }), 'both walls show both sets', were);
    await edit(t, 7, 'Fire', 'Rating', '90');
    ok(same(await list(t), { ...were, A: ['Fire.Rating=90', 'Maker.Name=north'] }), 'an edit changes A alone, and A keeps the other set', await shown(t.engine, [7, 8]));
    await edit(t, 8, 'Maker', 'Name', 'south');
    const now = { A: ['Fire.Rating=90', 'Maker.Name=north'], B: ['Fire.Rating=60', 'Maker.Name=south'], C: [] };
    ok(same(await list(t), now), 'then one of the other set changes B alone', await shown(t.engine, [7, 8]));
    t.ed.undo(); t.ed.undo();
    ok(same(await list(t), were), 'Undo of both');
    t.ed.redo(); t.ed.redo();
    ok(same(await list(t), now), 'Redo of both', await shown(t.engine, [7, 8]));

    const copy = t.ed.pasteElements(t.ed.snapshot([7]), { dx: 1000 }).ids[0];
    ok(same((await list(t, [copy])).copy, now.A), 'a copy of A has A’s sets', await shown(t.engine, [copy]));
    await edit(t, copy, 'Maker', 'Name', 'west');
    ok(same(await list(t), now), 'an edit of the copy leaves A and B', await shown(t.engine, [7, 8]));
  });

  await section(schema + ': the same, a wall deleted before the edit and both undone', async () => {
    const t = await open(schema, [['(#7,#9)', '(#10,#11)']], '(#10)');
    const were = await list(t);
    t.ed.removeElements([9]);
    await edit(t, 7, 'Fire', 'Rating', '90');
    ok(same(await list(t, [7, 8]), { A: ['Fire.Rating=90', 'Fire (type).Rating=60', 'Maker.Name=north'], B: ['Fire (type).Rating=60'] }), 'the edit changes A alone, not the type', await shown(t.engine, [7, 8]));
    t.ed.undo(); t.ed.undo();
    ok(same(await list(t), were), 'Undo of both', await shown(t.engine, [7, 8, 9]));
  });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
