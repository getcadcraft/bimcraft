#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-copy-element-number.mjs — a copy never shares the sets BimCraft writes for one element. BimCraft writes its own
 * records (CadCraft_), the standard sets (Pset_) and quantities where they are, so a paste that put the copy in the original's
 * CadCraft_ElementNumber set gave the ORIGINAL the copy's new number. Also a file already saved that way.
 *   node bin/test-bimcraft-copy-element-number.mjs [--verbose]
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
const E = await app('element-numbers.js'), { ModelWriter } = await app('model-write.js');
const N = await app('new-model.js'), OPS = await app('model-ops.js');
const { moveElements } = await app('model-modify.js'), X = await app('model-xform.js'), { reflection, translation } = await app('xform.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };

const enc = (s) => new TextEncoder().encode(s), dec = (b) => new TextDecoder().decode(b);
const guid = (n) => '0YvCtVUKr0kugbFTf5' + String(n).padStart(4, '0');
const pset = (id, name, prop, value) => `#${id}=IFCPROPERTYSET('${guid(id)}',$,'${name}',$,(#${id + 1}));\n#${id + 1}=IFCPROPERTYSINGLEVALUE('${prop}',$,${value},$);\n`;
const qto = (id, mm) => `#${id}=IFCELEMENTQUANTITY('${guid(id)}',$,'Qto_WallBaseQuantities',$,$,(#${id + 1}));\n#${id + 1}=IFCQUANTITYLENGTH('Length',$,$,${mm}.,$);\n`;
const rel = (id, objects, set) => `#${id}=IFCRELDEFINESBYPROPERTIES('${guid(id)}',$,$,$,(${objects.map((o) => '#' + o).join(',')}),#${set});\n`;
/** Another program's file: two plain walls, #7 and #8, on one storey, with the property data in `data`. */
const file = (data) => `ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('','',(''),(''),'','','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCPROJECT('${guid(1)}',$,'P',$,$,$,$,(#3),#2);
#2=IFCUNITASSIGNMENT((#4));
#3=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#5,$);
#4=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#5=IFCAXIS2PLACEMENT3D(#6,$,$);
#6=IFCCARTESIANPOINT((0.,0.,0.));
#7=IFCWALL('${guid(7)}',$,'A',$,$,#21,$,$,$);
#8=IFCWALL('${guid(8)}',$,'B',$,$,#23,$,$,$);
#9=IFCBUILDINGSTOREY('${guid(9)}',$,'S',$,$,#20,$,$,.ELEMENT.,0.);
#14=IFCRELCONTAINEDINSPATIALSTRUCTURE('${guid(14)}',$,$,$,(#7,#8),#9);
#15=IFCRELAGGREGATES('${guid(15)}',$,$,$,#1,(#9));
#20=IFCLOCALPLACEMENT($,#5);
#21=IFCLOCALPLACEMENT(#20,#5);
#22=IFCCARTESIANPOINT((0.,3000.,0.));
#23=IFCLOCALPLACEMENT(#20,#24);
#24=IFCAXIS2PLACEMENT3D(#22,$,$);
${data}ENDSEC;
END-ISO-10303-21;
`;
/** Each wall its own standard set and quantities; A also a record of BimCraft's and a set by a name of its own. */
const PLAIN = file(pset(30, 'Pset_WallCommon', 'Reference', "IFCIDENTIFIER('W1')") + qto(32, 4000) + pset(34, 'CadCraft_Record', 'Note', "IFCLABEL('a')")
  + pset(36, 'Own', 'Note', "IFCLABEL('mine')") + pset(38, 'Pset_WallCommon', 'Reference', "IFCIDENTIFIER('W2')")
  + rel(50, [7], 30) + rel(51, [7], 32) + rel(52, [7], 34) + rel(53, [7], 36) + rel(54, [8], 38));
/** What 0.17.0 saved after A was copied: both walls in every one of A's relations, the number the copy was given in the one set. */
const SHARED = file(pset(30, 'Pset_WallCommon', 'Reference', "IFCIDENTIFIER('W1')") + qto(32, 4000) + pset(34, 'CadCraft_Record', 'Note', "IFCLABEL('a')")
  + pset(36, 'Own', 'Note', "IFCLABEL('mine')") + pset(40, 'CadCraft_ElementNumber', 'Number', "IFCIDENTIFIER('100003')")
  + rel(50, [7, 8], 30) + rel(51, [7, 8], 32) + rel(52, [7, 8], 34) + rel(53, [7, 8], 36) + rel(55, [7, 8], 40));

async function load(bytes) {
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(bytes);
  return new IfcEditor(WebIFC, engine);
}
/** As the page opens a file: numbered on open (MW.492). */
async function open(text) { const ed = await load(enc(text)); E.numberOnOpen(ed); return ed; }
const writer = (ed) => new ModelWriter(ed.W, ed.api, ed.mid);
const num = (ed, id) => E.numberOf(writer(ed), id);
/** The lines of the property and quantity sets an element has, by set name. */
function sets(ed, id) {
  const w = writer(ed), out = {};
  for (const d of w.defs(id)) { const l = ed.api.GetLine(ed.mid, d.def, false); (out[l.Name.value] ||= []).push(d.def); }
  return out;
}
const value = (ed, id, set, prop) => {
  const d = writer(ed).defNamed(id, set);
  for (const h of d?.line.HasProperties || d?.line.Quantities || []) { const p = ed.api.GetLine(ed.mid, h.value, false); if (p.Name.value === prop) return (p.NominalValue || p.LengthValue)?.value; }
  return undefined;
};
/** The names of the sets two elements both have. */
const both = (ed, a, b) => { const x = sets(ed, a), y = sets(ed, b); return Object.keys(x).filter((n) => y[n]?.some((s) => x[n].includes(s))).sort(); };
/** BimCraft's tools write an element's sets where they are. */
const edit = (ed, id) => writer(ed).run((w) => {
  w.upsertPset(id, 'Pset_WallCommon', [['Reference', 'IFCIDENTIFIER', 'W9']]);
  w.upsertQto(id, 'Qto_WallBaseQuantities', [['Length', 'length', 5000]]);
  w.upsertPset(id, 'CadCraft_Record', [['Note', 'IFCLABEL', 'b']]);
});
const data = (ed, id) => [num(ed, id), value(ed, id, 'Pset_WallCommon', 'Reference'), value(ed, id, 'Qto_WallBaseQuantities', 'Length'), value(ed, id, 'CadCraft_Record', 'Note'), value(ed, id, 'Own', 'Note')];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const paste = (ed, list, opts = { dx: 1000 }) => ed.pasteElements(ed.snapshot(list), opts).ids;
/** Every element has one number set, its own, and a number no other has. */
function numbered(ed, what) {
  const w = writer(ed), list = E.numberable(w), numbers = list.map((id) => E.numberOf(w, id)), own = list.map((id) => sets(ed, id).CadCraft_ElementNumber);
  ok(numbers.every(Boolean) && new Set(numbers).size === list.length, what + ': every element has a number no other has', numbers);
  ok(own.every((s) => s?.length === 1) && new Set(own.flat()).size === list.length, what + ': in a set of its own', own);
}

await section('Copy, Paste in place: the original keeps its number', async () => {
  const ed = await open(PLAIN);
  ok(num(ed, 7) === '100001' && num(ed, 8) === '100002', 'numbered on open', [num(ed, 7), num(ed, 8)]);
  const before = data(ed, 7);
  const [copy] = paste(ed, [7]);
  ok(num(ed, 7) === '100001' && num(ed, copy) === '100003', 'the original 100001, the copy 100003', [num(ed, 7), num(ed, copy)]);
  numbered(ed, 'pasted');
  ok(same(data(ed, copy).slice(1), before.slice(1)), 'the copy has the original’s values', data(ed, copy));
  ok(same(both(ed, 7, copy), ['Own']), 'they share only the set by a name of its own', both(ed, 7, copy));
  const again = await load(ed.save());
  ok(num(again, 7) === '100001' && num(again, copy) === '100003', 'saved and reopened', [num(again, 7), num(again, copy)]);
  edit(ed, copy);
  ok(same(data(ed, 7), before), 'writing the copy’s sets leaves the original’s', data(ed, 7));
  ok(same(data(ed, copy), ['100003', 'W9', 5000, 'b', 'mine']), 'and writes the copy’s', data(ed, copy));
  ed.undo();
  ok(same(data(ed, 7), before) && E.numberable(writer(ed)).length === 2, 'Undo takes the copy away', data(ed, 7));
  ed.redo();
  const redone = ed.changes[ed.changes.length - 1].ids[0];
  ok(num(ed, 7) === '100001' && num(ed, redone) === '100003', 'Redo makes it again with a number of its own', [num(ed, 7), num(ed, redone)]);
  numbered(ed, 'after Redo');
});

await section('a property edit of the copy, undone and redone', async () => {
  const ed = await open(PLAIN);
  const [copy] = paste(ed, [7]);
  const d = writer(ed).defNamed(copy, 'Pset_WallCommon');
  ed.setProperty(copy, { psetId: d.def, propId: d.line.HasProperties[0].value, setName: 'Pset_WallCommon', propName: 'Reference' }, 'edited');
  const read = (id) => value(ed, id, 'Pset_WallCommon', 'Reference'), last = () => ed.changes[ed.changes.length - 1].id;
  ok(read(7) === 'W1' && read(copy) === 'edited', 'only the copy changes', [read(7), read(copy)]);
  ed.undo(); ed.undo();
  ed.redo(); ed.redo();   // the paste made again gives the copy new sets: the edit goes into those
  ok(read(7) === 'W1' && read(last()) === 'edited', 'Redo of both', [read(7), read(last())]);
  ed.undo();
  ok(read(7) === 'W1' && read(last()) === 'W1', 'and Undo of the edit again', [read(7), read(last())]);
});

/** The first line of a relation class that `fits`. */
const relation = (ed, cls, fits) => {
  const v = ed.api.GetLineIDsWithType(ed.mid, WebIFC[cls]);
  for (let i = 0; i < v.size(); i++) { const r = ed.api.GetLine(ed.mid, v.get(i), false); if (fits(r)) return r; }
};
await section('later changes of a part of the copy, undone and redone', async () => {
  const SET = 'Pset_BuildingElementPartCommon';
  const text = file(pset(60, SET, 'Reference', "IFCIDENTIFIER('P1')") + rel(62, [63], 60)
    + `#63=IFCBUILDINGELEMENTPART('${guid(63)}',$,'layer',$,$,$,$,$,$);\n#64=IFCRELAGGREGATES('${guid(64)}',$,$,$,#7,(#63));\n`);
  const partOf = (ed, whole) => relation(ed, 'IFCRELAGGREGATES', (r) => r.RelatingObject.value === whole)?.RelatedObjects[0].value;
  const pasted = async () => { const ed = await open(text), [copy] = paste(ed, [7]); return { ed, part: partOf(ed, copy) }; };
  const newPart = (ed) => partOf(ed, ed.changes[0].ids[0]);
  const read = (ed, id) => [value(ed, id, SET, 'Reference'), ed.api.GetLine(ed.mid, id, false).Name.value];

  const { ed, part } = await pasted(), d = writer(ed).defNamed(part, SET);
  ed.setProperty(part, { psetId: d.def, propId: d.line.HasProperties[0].value, setName: SET, propName: 'Reference' }, 'edited');
  ed.setAttribute(part, 'Name', 'renamed');
  ed.undo(); ed.undo(); ed.undo();
  ed.redo(); ed.redo(); ed.redo();   // the paste made again gives the part a new id too
  ok(same(read(ed, newPart(ed)), ['edited', 'renamed']) && same(read(ed, 63), ['P1', 'layer']), 'Redo writes the new part, not the original', [read(ed, newPart(ed)), read(ed, 63)]);

  const gone = await pasted();
  gone.ed.removeElements([gone.part]);
  gone.ed.undo(); gone.ed.undo(); gone.ed.redo(); gone.ed.redo();
  ok(newPart(gone.ed) === undefined && partOf(gone.ed, 7) === 63, 'and a delete of the part is done again', [newPart(gone.ed), partOf(gone.ed, 7)]);
});

await section('a property edit of the type a placement made, undone and redone', async () => {
  const ed = await open(PLAIN);
  const item = { name: 'Table', category: 'furniture', uuid: '11111111-1111-4111-8111-111111111111', version: 1, body: { type: 'box', x: 0, y: 0, z: 0, w: 600, d: 600, h: 800 } };
  const table = ed.placeItem(item, { storey: 9, x: 2000, y: 2000, itemNumber: '1' }).id;
  const typeProp = (id) => {
    const type = relation(ed, 'IFCRELDEFINESBYTYPE', (r) => r.RelatedObjects.some((h) => h.value === id)).RelatingType.value;
    for (const h of ed.api.GetLine(ed.mid, type, false).HasPropertySets) {
      const set = ed.api.GetLine(ed.mid, h.value, false);
      for (const x of set.HasProperties) { const p = ed.api.GetLine(ed.mid, x.value, false); if (p.Name.value === 'Library') return { psetId: h.value, propId: x.value, fromType: true, setName: set.Name.value, propName: 'Library', value: p.NominalValue.value }; }
    }
  };
  const was = typeProp(table).value, last = () => ed.changes[ed.changes.length - 1].id;
  ed.setProperty(table, typeProp(table), 'edited');
  ed.undo(); ed.undo();
  ed.redo(); ed.redo();   // the placement made again makes the type again
  ok(typeProp(last()).value === 'edited', 'Redo writes the new type', typeProp(last()).value);
  ed.undo();
  ok(typeProp(last()).value === was, 'and Undo of the edit again', typeProp(last()).value);
});

await section('several walls, and a copy of a copy', async () => {
  const ed = await open(PLAIN);
  const [a, b] = paste(ed, [7, 8]);
  numbered(ed, 'two pasted');
  ok(value(ed, b, 'Pset_WallCommon', 'Reference') === 'W2' && same(both(ed, a, b), []), 'each has its own original’s data');
  paste(ed, [a]);
  numbered(ed, 'a copy pasted again');
  ok(num(ed, 7) === '100001' && num(ed, 8) === '100002', 'the originals keep theirs', [num(ed, 7), num(ed, 8)]);
});

await section('Cut, Paste, Paste again', async () => {
  const ed = await open(PLAIN);
  const had = sets(ed, 7);
  const snap = ed.snapshot([7]);
  ed.removeElements([7]);
  const first = ed.pasteElements(snap, { dx: 1000, keepNumbers: true }).ids[0];
  ok(num(ed, first) === '100001' && same(sets(ed, first), had), 'the first paste is the wall moved: its own sets and number', [num(ed, first), sets(ed, first)]);
  const second = ed.pasteElements(snap, { dx: 2000 }).ids[0];
  ok(num(ed, first) === '100001' && num(ed, second) !== '100001', 'the second paste is a copy', [num(ed, first), num(ed, second)]);
  numbered(ed, 'cut, pasted twice');
  ok(same(both(ed, first, second), ['Own']), 'with sets of its own', both(ed, first, second));
});

await section('Cut, Undo, Paste: the original is back', async () => {
  const ed = await open(PLAIN);
  const snap = ed.snapshot([7]);
  ed.removeElements([7]);
  ed.undo();
  const copy = ed.pasteElements(snap, { dx: 1000, keepNumbers: true }).ids[0];
  ok(num(ed, 7) === '100001' && num(ed, copy) !== '100001', 'the original keeps its number', [num(ed, 7), num(ed, copy)]);
  numbered(ed, 'pasted');
});

await section('a file saved with shared sets', async () => {
  const ed = await open(SHARED);
  ok(num(ed, 7) === '100003' && num(ed, 8) !== '100003', 'on open the first wall keeps the number', [num(ed, 7), num(ed, 8)]);
  numbered(ed, 'opened');
  ok(same(both(ed, 7, 8), ['Own']), 'the second wall has its own sets', both(ed, 7, 8));
  ok(!ed.dirty && !ed.changes.length, 'nothing to undo and not marked changed');
  const before = data(ed, 7);
  edit(ed, 8);
  ok(same(data(ed, 7), before), 'writing the second wall’s sets leaves the first’s', data(ed, 7));
  const again = await open(dec(ed.save()));
  ok(num(again, 7) === '100003' && num(again, 8) === num(ed, 8), 'saved and reopened: the same numbers', [num(again, 7), num(again, 8)]);
});

await section('a file whose numbers already differ, with another set still shared', async () => {
  const text = file(pset(34, 'CadCraft_Record', 'Note', "IFCLABEL('a')") + pset(40, 'CadCraft_ElementNumber', 'Number', "IFCIDENTIFIER('100001')")
    + pset(42, 'CadCraft_ElementNumber', 'Number', "IFCIDENTIFIER('100002')") + rel(52, [7, 8], 34) + rel(55, [7], 40) + rel(56, [8], 42));
  const ed = await open(text);
  ok(same(both(ed, 7, 8), []), 'on open each wall gets its own', both(ed, 7, 8));
  ok(num(ed, 7) === '100001' && num(ed, 8) === '100002', 'the numbers stay', [num(ed, 7), num(ed, 8)]);
  ok(!ed.dirty && !ed.changes.length, 'nothing to undo and not marked changed');
});

await section('a set other programs share between walls', async () => {
  const text = file(pset(30, 'Pset_WallCommon', 'Reference', "IFCIDENTIFIER('W1')") + rel(50, [7, 8], 30));
  const ed = await open(text);
  ok(same(both(ed, 7, 8), ['Pset_WallCommon']), 'is left as it is on open', both(ed, 7, 8));
  const [copy] = paste(ed, [7]);
  ok(same(both(ed, 7, 8), ['Pset_WallCommon']) && same(both(ed, 7, copy), []), 'and a copy has its own', [both(ed, 7, 8), both(ed, 7, copy)]);
});

await section('a placed library item copied with a wall', async () => {
  const ed = await open(PLAIN);
  const item = { name: 'Table', category: 'furniture', uuid: '11111111-1111-4111-8111-111111111111', version: 1, body: { type: 'box', x: 0, y: 0, z: 0, w: 600, d: 600, h: 800 } };
  const table = ed.placeItem(item, { storey: 9, x: 2000, y: 2000, itemNumber: '1' }).id;
  const had = Object.keys(sets(ed, table)).sort();
  const [t2] = paste(ed, [table, 7]);
  numbered(ed, 'pasted');
  ok(same(Object.keys(sets(ed, t2)).sort(), had) && same(both(ed, table, t2), []), 'the copied item has every set, each its own', [had, both(ed, table, t2)]);
});

/** Walls BimCraft drew: every way of copying them. */
async function drawn() {
  const ed = await load(enc(N.newBuilding({ name: 'N', levels: N.stackLevels(1, 3000, () => 'L1'), fileName: 'n.ifc', now: new Date('2026-12-09T12:00:00Z') })));
  const storey = OPS.snapshotModel(ed).levels[0].guid;
  ed.modelChange(OPS.drawWalls({ storey, segs: [{ a: [0, 0], b: [6000, 0] }], typeKey: 'int-2x4', height: 2700 }));
  const w = writer(ed), id = E.numberable(w)[0];
  return { ed, id, guid: w.guidOf(id) };
}
for (const [what, copy] of [
  ['Duplicate / Cut and Paste twice (the element paste)', ({ ed, id }) => { paste(ed, [id]); }],
  ['copy by drag (Move with Copy)', ({ ed, guid: g }) => { ed.modelChange(moveElements([{ guid: g, dx: 0, dy: 2000 }], { copy: true })); }],
  ['Mirror with copy', ({ ed, guid: g }) => { ed.modelChange(X.xformElements([g], reflection([0, 2000], [1000, 2000]), { copy: true })); }],
  ['Array', ({ ed, guid: g }) => { ed.modelChange(X.arrayElements([g], [translation(0, 2000), translation(0, 4000)])); }],
]) {
  await section('a drawn wall: ' + what, async () => {
    const d = await drawn();
    copy(d);
    numbered(d.ed, what);
    ok(num(d.ed, d.id) === '100001', 'the original keeps 100001', num(d.ed, d.id));
    const others = E.numberable(writer(d.ed)).filter((x) => x !== d.id);
    ok(others.length && others.every((x) => !both(d.ed, d.id, x).length), 'no set is shared with the original', others.map((x) => both(d.ed, d.id, x)));
  });
}

/** The paste gives the two one shape. With sets of its own a wall is drawn again alone, so that shape has to stay. */
const shaped = (ed, id) => { const r = ed.api.GetLine(ed.mid, id, false).Representation?.value; return !!(r && ed.api.GetLine(ed.mid, r, false)); };
await section('a drawn wall duplicated, then the copy changed or deleted by a tool', async () => {
  const changed = await drawn(), [copy] = paste(changed.ed, [changed.id], { dy: 2000 });
  changed.ed.modelChange(OPS.changeWall(writer(changed.ed).guidOf(copy), { height: 3300 }));
  ok(shaped(changed.ed, changed.id) && shaped(changed.ed, copy), 'a change of the copy leaves the original its shape');
  const gone = await drawn(), [other] = paste(gone.ed, [gone.id], { dy: 2000 });
  writer(gone.ed).run((w) => { w.dropProduct(other); });
  ok(shaped(gone.ed, gone.id), 'and so does a tool’s delete of the copy');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
