#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-copy-named-psets.mjs — Copy and Cut of an element whose property sets come through a named set. IFC4 lets
 * one relation give elements several sets at once, IFCPROPERTYSETDEFINITIONSET((#10,#11)). Copy and Cut took the list for
 * one set and stopped with "Cannot read properties of null"; the copy must be given every set in the list.
 *   node bin/test-bimcraft-copy-named-psets.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const VENDOR = path.join(ROOT, 'public_html/assets/vendor');
const VERBOSE = process.argv.includes('--verbose');
const MAP = {
  'manifold-3d': 'manifold-3d/current/manifold.js', proj4: 'proj4/current/proj4.esm.min.js', three: 'three/current/three.module.js',
  delaunator: 'delaunator/current/index.js', 'robust-predicates': 'robust-predicates/current/index.js',
};
const urls = Object.fromEntries(Object.entries(MAP).map(([k, v]) => [k, pathToFileURL(path.join(VENDOR, v)).href]));
register('data:text/javascript,' + encodeURIComponent(`const map = ${JSON.stringify(urls)};
export async function resolve(spec, ctx, next) { return Object.hasOwn(map, spec) ? { url: map[spec], shortCircuit: true } : next(spec, ctx); }`), import.meta.url);

const app = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await app('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const WebIFC = await app('ifc/api.js');
const { IfcModel } = await app('ifc-model.js');
const { IfcEditor } = await app('ifc-edit.js');

let pass = 0, fail = 0, skipped = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };

/** Two walls. #20 gives both the sets #10 and #11 through one named set; wall A also has a library placement (#16) through
 *  a named set of one, a plain set (#18), and #11 a second time through a plain relation. */
const file = (schema) => `ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('','',(''),(''),'','','');
FILE_SCHEMA(('${schema}'));
ENDSEC;
DATA;
#1=IFCPROJECT('0YvCtVUKr0kugbFTf53O90',$,'P',$,$,$,$,(#3),#2);
#2=IFCUNITASSIGNMENT((#4));
#3=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#5,$);
#4=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#5=IFCAXIS2PLACEMENT3D(#6,$,$);
#6=IFCCARTESIANPOINT((0.,0.,0.));
#7=IFCWALL('0YvCtVUKr0kugbFTf53O91',$,'A',$,$,$,$,$,$);
#8=IFCWALL('0YvCtVUKr0kugbFTf53O92',$,'B',$,$,$,$,$,$);
#9=IFCBUILDINGSTOREY('0YvCtVUKr0kugbFTf53O93',$,'S',$,$,$,$,$,.ELEMENT.,0.);
#10=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O94',$,'Pset_WallCommon',$,(#12));
#11=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O95',$,'Pset_Condition',$,(#13));
#12=IFCPROPERTYSINGLEVALUE('Reference',$,IFCIDENTIFIER('W1'),$);
#13=IFCPROPERTYSINGLEVALUE('AssessmentDescription',$,IFCTEXT('good'),$);
#14=IFCRELCONTAINEDINSPATIALSTRUCTURE('0YvCtVUKr0kugbFTf53O96',$,$,$,(#7,#8),#9);
#15=IFCRELAGGREGATES('0YvCtVUKr0kugbFTf53O97',$,$,$,#1,(#9));
#16=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O99',$,'CadCraft_Placement',$,(#17));
#17=IFCPROPERTYSINGLEVALUE('ItemNumber',$,IFCIDENTIFIER('3'),$);
#18=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O9A',$,'Own',$,(#19));
#19=IFCPROPERTYSINGLEVALUE('Note',$,IFCLABEL('plain'),$);
#20=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O98',$,$,$,(#7,#8),IFCPROPERTYSETDEFINITIONSET((#10,#11)));
#21=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9B',$,$,$,(#7),IFCPROPERTYSETDEFINITIONSET((#16)));
#22=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9C',$,$,$,(#7),#18);
#23=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9D',$,$,$,(#7),#11);
ENDSEC;
END-ISO-10303-21;
`;
const enc = (s) => new TextEncoder().encode(s), dec = (b) => new TextDecoder().decode(b);
const lineOf = (step, id) => (step.match(new RegExp('^#' + id + '=.*;', 'm')) || [''])[0].replace(/\s+/g, '');
/** [{ id, objects, sets }] of the property relations in a saved file. */
const relations = (step) => [...step.matchAll(/^#(\d+)\s*=\s*IFCRELDEFINESBYPROPERTIES\(.*?,\(([#\d,\s]*)\),(.*)\);/gm)]
  .map((m) => ({ id: +m[1], objects: [...m[2].matchAll(/#(\d+)/g)].map((x) => +x[1]), sets: [...m[3].matchAll(/#(\d+)/g)].map((x) => +x[1]) }));
/** The sets an element has, one entry each time a relation gives it one. */
const setsOf = (step, id) => relations(step).flatMap((r) => r.objects.filter((o) => o === id).flatMap(() => r.sets)).sort((a, b) => a - b);
/** { set name: its values } of an element in the saved file, read line by line. */
function read(step, id) {
  const api = new WebIFC.IfcAPI(), mid = api.OpenModel(enc(step));
  const out = {};
  for (const ps of setsOf(step, id).map((x) => api.GetLine(mid, x, true))) out[ps.Name?.value] = (ps.HasProperties || []).map((p) => p.NominalValue?.value);
  return out;
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function open(schema) {
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(enc(file(schema)));
  return new IfcEditor(WebIFC, engine);
}
/** Whether this engine can write a named set back as it read it. */
function writesNamedSets(schema) {
  const api = new WebIFC.IfcAPI(), mid = api.OpenModel(enc(file(schema)));
  api.WriteLine(mid, api.GetLine(mid, 20, false));
  return lineOf(dec(api.SaveModel(mid)), 20).includes('((#10,#11))');
}

/** The copy of wall A: every set of A once. #18 is shared as any set is; #10 and #11, given through a named set, and the
 *  library placement are the copy's own. */
function checkCopy(step, copy, what, number) {
  const sets = setsOf(step, copy);   // and new ones of its own: a placement set, an element number
  ok(sets.includes(18) && ![10, 11, 16].some((x) => sets.includes(x)) && new Set(sets).size === sets.length, what + ': the copy shares the plain set and has its own for the named ones, each once', sets);
  const values = read(step, copy);
  ok(same(values.Pset_WallCommon, ['W1']) && same(values.Pset_Condition, ['good']) && same(values.Own, ['plain']), what + ': read back, the copy has their values', values);
  ok(same(values.CadCraft_Placement?.slice(0, 1), [number]), what + ': the copy’s library placement is numbered ' + number, values);
}

for (const schema of ['IFC4', 'IFC4X3_ADD2']) {
  const whole = writesNamedSets(schema);

  await section(schema + ': Copy and Paste', async () => {
    const ed = await open(schema);
    const before = dec(ed.save());
    const snap = ed.snapshot([7]);
    const copy = ed.pasteElements(snap, { dx: 1000 }).ids[0];
    let step = dec(ed.save());
    checkCopy(step, copy, 'pasted', '4');
    ok([20, 21].every((id) => lineOf(step, id) === lineOf(before, id)), 'the relations to named sets are not rewritten', [lineOf(step, 20), lineOf(step, 21)]);
    ok(!step.includes('[object'), 'nothing is saved as text in place of a reference');
    ed.undo();
    step = dec(ed.save());
    ok(!lineOf(step, copy) && relations(step).every((r) => !r.objects.includes(copy)) && same(setsOf(step, 7), setsOf(before, 7)), 'Undo takes the copy away');
    ed.redo();
    step = dec(ed.save());
    const again = ed.changes[ed.changes.length - 1].ids[0];
    checkCopy(step, again, 'after Redo', '4');
  });

  await section(schema + ': Copy of both walls', async () => {
    const ed = await open(schema);
    const ids = ed.pasteElements(ed.snapshot([7, 8]), { dx: 1000 }).ids;
    const step = dec(ed.save());
    const b = read(step, ids[1]);
    ok(same(b.Pset_WallCommon, ['W1']) && same(b.Pset_Condition, ['good']) && !b.Own && !b.CadCraft_Placement, 'B’s copy has both sets of the named set, and none of A’s', b);
    ok(setsOf(step, ids[1]).filter((x) => setsOf(step, ids[0]).includes(x)).length === 2, 'the two copies share their two, as the originals do', ids.map((id) => setsOf(step, id)));
  });

  await section(schema + ': editing a property of the copy', async () => {
    const ed = await open(schema);
    const copy = ed.pasteElements(ed.snapshot([7]), { dx: 1000 }).ids[0];
    const set = setsOf(dec(ed.save()), copy).map((x) => ed.api.GetLine(ed.mid, x, false)).find((ps) => ps.Name?.value === 'Pset_WallCommon');
    ed.setProperty(copy, { psetId: set.expressID, propId: set.HasProperties[0].value }, 'W2');
    const step = dec(ed.save());
    const [a, b, c] = [read(step, 7), read(step, 8), read(step, copy)];
    ok(same(c.Pset_WallCommon, ['W2']) && same(a.Pset_WallCommon, ['W1']) && same(b.Pset_WallCommon, ['W1']), 'changes the copy alone, not the walls it was copied from', [a.Pset_WallCommon, b.Pset_WallCommon, c.Pset_WallCommon]);
  });

  await section(schema + ': Cut and Paste', async () => {
    const ed = await open(schema);
    const snap = ed.snapshot([7]);
    ed.removeElements([7]);
    const copy = ed.pasteElements(snap, { dx: 1000, keepNumbers: true }).ids[0];
    checkCopy(dec(ed.save()), copy, 'cut and pasted', '3');
  });

  // Cut deletes the originals, and Undo writes their relations back: both write a named set as it was read.
  if (!whole) { skipped++; console.log('== ' + schema + ': what Cut leaves behind is not checked: this engine writes a named set back as text'); continue; }

  await section(schema + ': Cut one wall, Paste, Undo', async () => {
    const ed = await open(schema);
    const before = dec(ed.save());
    const snap = ed.snapshot([7]);
    ed.removeElements([7]);
    let step = dec(ed.save());
    ok(!lineOf(step, 7) && same(setsOf(step, 8), [10, 11]), 'after Cut, B still has both sets', setsOf(step, 8));
    ed.pasteElements(snap, { dx: 1000 });
    step = dec(ed.save());
    ok(same(setsOf(step, 8).filter((x) => x <= 18), [10, 11]), 'Paste leaves B’s as they were', setsOf(step, 8));
    ok(lineOf(step, 20).includes('IFCPROPERTYSETDEFINITIONSET((#10,#11))'), 'and the relation B was in is still a named set', lineOf(step, 20));
    ed.undo(); ed.undo();
    step = dec(ed.save());
    ok(same(setsOf(step, 7), setsOf(before, 7)) && same(setsOf(step, 8), [10, 11]), 'Undo of both restores A with its sets', [setsOf(step, 7), setsOf(step, 8)]);
    ok([20, 21, 22, 23].every((id) => lineOf(step, id) === lineOf(before, id)), 'and every property relation is as it was', [20, 21, 22, 23].map((id) => lineOf(step, id)));
  });

  await section(schema + ': Cut of both walls, Undo', async () => {
    const ed = await open(schema);
    const before = dec(ed.save());
    ed.snapshot([7, 8]);
    ed.removeElements([7, 8]);
    ok(!relations(dec(ed.save())).length, 'no relation is left without an element');
    ed.undo();
    const step = dec(ed.save());
    ok([20, 21, 22, 23].every((id) => lineOf(step, id) === lineOf(before, id)), 'Undo restores the relations as they were', [20, 21, 22, 23].map((id) => lineOf(step, id)));
  });
}

// Several tools write a property or quantity line where it is when one set holds it: the copy's lines must be its own.
await section('the lines under a copied set', async () => {
  const more = "#30=IFCELEMENTQUANTITY('0YvCtVUKr0kugbFTf53O9F',$,'Qto_WallBaseQuantities',$,$,(#31));\n#31=IFCQUANTITYLENGTH('Length',$,$,4000.,$);\n"
    + "#32=IFCCOMPLEXPROPERTY('Layers',$,'layers',(#33));\n#33=IFCPROPERTYSINGLEVALUE('Core',$,IFCLABEL('brick'),$);\n#14=";
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(enc(file('IFC4').replace('SET((#10,#11))', 'SET((#10,#11,#30))').replace('(#13));', '(#13,#32));').replace('#14=', more)));
  const ed = new IfcEditor(WebIFC, engine);
  const copy = ed.pasteElements(ed.snapshot([7]), { dx: 1000 }).ids[0];
  const step = dec(ed.save());
  const api = new WebIFC.IfcAPI(), mid = api.OpenModel(enc(step));
  const under = (at) => { const l = api.GetLine(mid, at, false); return ['HasProperties', 'Quantities'].flatMap((k) => (l[k] || []).flatMap((h) => [h.value, ...under(h.value)])); };
  const theirs = [12, 13, 31, 32, 33], own = setsOf(step, copy).filter((x) => x !== 18).flatMap(under);
  ok(theirs.every((x) => !own.includes(x)) && own.length >= theirs.length, 'properties, quantities and the properties under them are copied', own);
  const length = setsOf(step, copy).map((x) => api.GetLine(mid, x, true)).find((l) => l.Name?.value === 'Qto_WallBaseQuantities')?.Quantities?.[0];
  ok(length?.LengthValue?.value === 4000, 'with their values', length);
});

// Swapping a placed library item takes it out of the relations of its old item sets. A named set gives other sets too, and
// taking the element out of it means writing it: such a swap is refused before anything changes.
const ITEM = { name: 'Table', category: 'furniture', uuid: '11111111-1111-4111-8111-111111111111', version: 1, body: { type: 'box', x: 0, y: 0, z: 0, w: 600, d: 600, h: 800 } };
const LIBRARY = "#24=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O9E',$,'CadCraft_LibraryItem',$,(#25));\n#25=IFCPROPERTYSINGLEVALUE('ItemUuid',$,IFCIDENTIFIER('old'),$);\n";
for (const [what, text] of [
  ['through a named set', file('IFC4').replace('SET((#16))', 'SET((#16,#24))').replace('#20=', LIBRARY + '#20=')],
  ['through a plain relation', file('IFC4').replace('#20=', LIBRARY + "#26=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9G',$,$,$,(#7),#24);\n#20=")],
]) {
  await section('swap: a library set given ' + what, async () => {
    const engine = await IfcModel.create(WebIFC, null);
    await engine.load(enc(text));
    const ed = new IfcEditor(WebIFC, engine);
    const before = dec(ed.save());
    let said = '';
    try { ed.swapItem(7, ITEM, { keepClass: true }); } catch (e) { said = e.message; }
    const step = dec(ed.save());
    if (what === 'through a named set') ok(/named set/.test(said) && !ed.changes.length && step === before, 'the swap is refused and nothing changes', [said, ed.changes.length]);
    else {
      ok(!said && !relations(step).some((r) => r.objects.includes(7) && r.sets.includes(24)), 'the swap leaves the old library set', said || setsOf(step, 7));
      ok([20, 21].every((id) => lineOf(step, id) === lineOf(before, id)), 'and the named sets it has stay as they are', [lineOf(step, 20), lineOf(step, 21)]);
    }
  });
}

console.log(`\n${pass} passed, ${fail} failed` + (skipped ? `, what Cut leaves behind not checked for ${skipped} schema(s)` : ''));
process.exit(fail ? 1 : 0);
