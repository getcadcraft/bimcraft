#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-named-psets-shown.mjs — Properties of an element whose property sets come through a named set. IFC4 lets
 * one relation give elements several sets at once, IFCPROPERTYSETDEFINITIONSET((#10,#11)). Properties did not list them.
 * Listed, they can be edited, and an edit must still change only the element picked.
 *   node bin/test-bimcraft-named-psets-shown.mjs [--verbose]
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

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 500))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };

/** Walls A (#7) and B (#8). #20 gives both CustomA (#10) and CustomB (#11) through one named set; #21 gives A alone a set
 *  of its own (#16) through a named set of one; #22 gives A a plain set (#18). */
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
#10=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O94',$,'CustomA',$,(#12));
#11=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O95',$,'CustomB',$,(#13));
#12=IFCPROPERTYSINGLEVALUE('Maker',$,IFCLABEL('north'),$);
#13=IFCPROPERTYSINGLEVALUE('Grade',$,IFCLABEL('first'),$);
#14=IFCRELCONTAINEDINSPATIALSTRUCTURE('0YvCtVUKr0kugbFTf53O96',$,$,$,(#7,#8),#9);
#15=IFCRELAGGREGATES('0YvCtVUKr0kugbFTf53O97',$,$,$,#1,(#9));
#16=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O99',$,'Alone',$,(#17));
#17=IFCPROPERTYSINGLEVALUE('Mark',$,IFCLABEL('only A'),$);
#18=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O9A',$,'Plain',$,(#19));
#19=IFCPROPERTYSINGLEVALUE('Note',$,IFCLABEL('plain'),$);
#20=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O98',$,$,$,(#7,#8),IFCPROPERTYSETDEFINITIONSET((#10,#11)));
#21=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9B',$,$,$,(#7),IFCPROPERTYSETDEFINITIONSET((#16)));
#22=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9C',$,$,$,(#7),#18);
ENDSEC;
END-ISO-10303-21;
`;
const enc = (s) => new TextEncoder().encode(s), dec = (b) => new TextDecoder().decode(b);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lineOf = (step, id) => (step.match(new RegExp('^#' + id + '=.*;', 'm')) || [''])[0].replace(/\s+/g, '');

async function openText(text) {
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(enc(text));
  return { engine, ed: new IfcEditor(WebIFC, engine) };
}
const open = (schema) => openText(file(schema));
/** { set name: { property: value } } as Properties lists it; a name listed twice gets "name (2)". A paste numbers the walls: left out. */
async function shown(engine, id) {
  const out = {};
  for (const s of (await engine.properties(id)).sets.filter((x) => x.name !== 'CadCraft_ElementNumber')) {
    let name = s.name, n = 1;
    while (out[name]) name = s.name + ' (' + (++n) + ')';
    out[name] = Object.fromEntries(s.rows.map((r) => [r.name, r.value]));
  }
  return out;
}
/** What Properties shows of walls A and B, now and after saving and opening the file again. */
async function both(t) {
  const now = [await shown(t.engine, 7), await shown(t.engine, 8)];
  const step = dec(t.ed.save());
  const again = await openText(step);
  const then = [await shown(again.engine, 7), await shown(again.engine, 8)];
  ok(same(now, then), 'the saved file, opened again, shows the same', [now, then]);
  ok(!step.includes('[object'), 'nothing is saved as text in place of a reference');
  return now;
}
/** Change one value the way Properties does: by the row the element shows. */
async function edit(t, id, set, prop, value) {
  const row = (await t.engine.properties(id)).sets.find((s) => s.name === set)?.rows.find((r) => r.name === prop);
  if (!row?.edit) throw new Error('No row ' + set + '.' + prop + ' on #' + id);
  return t.ed.setProperty(id, row.edit, value);
}
const A = { Alone: { Mark: 'only A' }, CustomA: { Maker: 'north' }, CustomB: { Grade: 'first' }, Plain: { Note: 'plain' } };
const B = { CustomA: { Maker: 'north' }, CustomB: { Grade: 'first' } };
const with_ = (base, set, prop, value) => ({ ...base, [set]: { ...base[set], [prop]: value } });

for (const schema of ['IFC4', 'IFC4X3_ADD2']) {
  await section(schema + ': Properties lists the sets a relation names as a set', async () => {
    const t = await open(schema);
    const [a, b] = [await shown(t.engine, 7), await shown(t.engine, 8)];
    ok(same(a, A), 'wall A lists them, the set of one too', a);
    ok(same(b, B), 'wall B lists them', b);
  });

  await section(schema + ': editing a shared value changes the wall picked alone', async () => {
    const t = await open(schema);
    await edit(t, 7, 'CustomA', 'Maker', 'south');
    let [a, b] = await both(t);
    ok(same(a, with_(A, 'CustomA', 'Maker', 'south')), 'A has the new value, each set listed once', a);
    ok(same(b, B), 'B is as it was', b);

    // CustomB is still shared, now through two relations: an edit of it from either wall must not reach the other
    await edit(t, 8, 'CustomB', 'Grade', 'second');
    [a, b] = await both(t);
    ok(same(a, with_(A, 'CustomA', 'Maker', 'south')), 'A keeps its CustomB when B changes its own', a);
    ok(same(b, with_(B, 'CustomB', 'Grade', 'second')), 'B has its new value', b);

    // each wall now holds its own: written where they are
    const lines = () => dec(t.ed.save()).split('\n').filter((l) => /^#\d+/.test(l)).length;
    const before = lines();
    await edit(t, 7, 'CustomB', 'Grade', 'third');
    await edit(t, 8, 'CustomA', 'Maker', 'west');
    ok(lines() === before, 'a set one wall holds is written where it is', [before, lines()]);
    [a, b] = await both(t);
    ok(same(a, with_(with_(A, 'CustomA', 'Maker', 'south'), 'CustomB', 'Grade', 'third')), 'A has only its own changes', a);
    ok(same(b, with_(with_(B, 'CustomB', 'Grade', 'second'), 'CustomA', 'Maker', 'west')), 'B has only its own changes', b);
  });

  await section(schema + ': the other set of the named set, edited after the first', async () => {
    const t = await open(schema);
    await edit(t, 7, 'CustomA', 'Maker', 'south');
    await edit(t, 7, 'CustomB', 'Grade', 'second');
    const [a, b] = await both(t);
    ok(same(a, with_(with_(A, 'CustomA', 'Maker', 'south'), 'CustomB', 'Grade', 'second')), 'A has both new values', a);
    ok(same(b, B), 'B is as it was', b);
  });

  await section(schema + ': Undo and Redo of an edit', async () => {
    const t = await open(schema);
    await edit(t, 7, 'CustomA', 'Maker', 'south');
    t.ed.undo();
    let [a, b] = await both(t);
    ok(same(a, A) && same(b, B), 'Undo gives the value back', [a, b]);
    t.ed.redo();
    [a, b] = await both(t);
    ok(same(a, with_(A, 'CustomA', 'Maker', 'south')) && same(b, B), 'Redo changes A alone', [a, b]);
  });

  await section(schema + ': a set only this wall has, through a named set', async () => {
    const t = await open(schema);
    const before = dec(t.ed.save());
    await edit(t, 7, 'Alone', 'Mark', 'changed');
    const step = dec(t.ed.save());
    ok([16, 20, 21, 22].every((id) => lineOf(step, id) === lineOf(before, id)), 'is written where it is', [lineOf(step, 16), lineOf(step, 21)]);
    const [a, b] = await both(t);
    ok(same(a, with_(A, 'Alone', 'Mark', 'changed')) && same(b, B), 'and A shows it', [a, b]);
  });

  await section(schema + ': a set one wall gets through a named set and the other through a plain relation', async () => {
    const text = file(schema).replace('SET((#16))', 'SET((#16,#18))').replace('(#7),#18);', '(#8),#18);');
    for (const [from, other] of [[7, 8], [8, 7]]) {
      const t = await openText(text);
      const were = { 7: await shown(t.engine, 7), 8: await shown(t.engine, 8) };
      ok(were[7].Plain?.Note === 'plain' && were[8].Plain?.Note === 'plain', 'both list it', were);
      await edit(t, from, 'Plain', 'Note', 'new');
      const [a, b] = await both(t);
      const now = { 7: a, 8: b };
      ok(same(now[from], with_(were[from], 'Plain', 'Note', 'new')), 'editing #' + from + ' changes it', now[from]);
      ok(same(now[other], were[other]), 'and leaves #' + other, now[other]);
    }
  });

  await section(schema + ': a set given by a plain and a named relation to the same wall', async () => {
    const t = await openText(file(schema).replace('(#7),#18);', '(#7),#11);'));
    const listed = () => shown(t.engine, 7).then((a) => Object.keys(a).filter((n) => n.startsWith('CustomB')));
    ok(same(await listed(), ['CustomB']), 'is listed once', await listed());
    await edit(t, 7, 'CustomB', 'Grade', 'second');
    const [a, b] = await both(t);
    ok(same(await listed(), ['CustomB']) && a.CustomB?.Grade === 'second', 'after an edit A shows it once, with no old copy', a);
    ok(same(b, B), 'B is as it was', b);
  });

  await section(schema + ': a quantity set in the same named set', async () => {
    const more = "#40=IFCELEMENTQUANTITY('0YvCtVUKr0kugbFTf53O9J',$,'Sizes',$,$,(#41));\n#41=IFCQUANTITYLENGTH('Run',$,$,1200.,$);\n#20=";
    const t = await openText(file(schema).replace('#20=', more).replace('SET((#10,#11))', 'SET((#10,#11,#40))'));
    await edit(t, 7, 'CustomA', 'Maker', 'south');
    const [a, b] = await both(t);
    ok(same(a, { ...with_(A, 'CustomA', 'Maker', 'south'), Sizes: { Run: '1200' } }), 'A keeps it when another set is edited', a);
    ok(same(b, { ...B, Sizes: { Run: '1200' } }), 'and so does B', b);
  });

  await section(schema + ': a set a type lists too', async () => {
    const more = "#30=IFCWALLTYPE('0YvCtVUKr0kugbFTf53O9H',$,'T',$,$,(#16),$,$,$,.STANDARD.);\n#31=IFCRELDEFINESBYTYPE('0YvCtVUKr0kugbFTf53O9I',$,$,$,(#7,#8),#30);\n#20=";
    const t = await openText(file(schema).replace('#20=', more));
    ok((await shown(t.engine, 8))['Alone (type)']?.Mark === 'only A', 'B has it from the type');
    await edit(t, 7, 'Alone', 'Mark', 'changed');
    const [a, b] = await both(t);
    ok(a.Alone?.Mark === 'changed' && a['Alone (type)']?.Mark === 'only A', 'editing A’s own row leaves the type’s', a);
    ok(b['Alone (type)']?.Mark === 'only A', 'and every other wall of the type', b);
  });

  await section(schema + ': an edit after a Delete or a Paste, both undone and redone', async () => {
    const more = "#40=IFCWALL('0YvCtVUKr0kugbFTf53O9K',$,'C',$,$,$,$,$,$);\n#20=";
    const named = 'IFCPROPERTYSETDEFINITIONSET((#10,#11))';
    for (const [how, def, set, prop, before] of [
      ['named set, wall C deleted', named, 'CustomA', 'Maker', (t) => t.ed.removeElements([40])],
      ['plain relation, wall C deleted', '#10', 'CustomA', 'Maker', (t) => t.ed.removeElements([40])],
      ['a set A alone had, A pasted', named, 'Plain', 'Note', (t) => t.ed.pasteElements(t.ed.snapshot([7]), { dx: 1000 })],
    ]) {
      const t = await openText(file(schema).replace('#20=', more).replace('(#7,#8),' + named, '(#7,#8,#40),' + def));
      const were = [await shown(t.engine, 7), await shown(t.engine, 8)];
      before(t);
      await edit(t, 7, set, prop, 'new');
      t.ed.undo(); t.ed.undo();
      let now = await both(t);
      ok(same(now, were), how + ': Undo of both gives A each set once', now);
      t.ed.redo(); t.ed.redo();
      now = await both(t);
      ok(same(now, [with_(were[0], set, prop, 'new'), were[1]]), how + ': Redo of both changes A alone, and A has no old copy', now);
    }
  });

  await section(schema + ': Delete and Paste after an edit', async () => {
    const t = await open(schema);
    await edit(t, 7, 'CustomA', 'Maker', 'south');
    const copy = t.ed.pasteElements(t.ed.snapshot([7]), { dx: 1000 }).ids[0];
    const c = await shown(t.engine, copy);
    ok(c.CustomA?.Maker === 'south' && c.CustomB?.Grade === 'first' && c.Alone?.Mark === 'only A', 'the copy has A’s values', c);
    await edit(t, copy, 'CustomB', 'Grade', 'copy');
    let [a, b] = await both(t);
    ok(a.CustomB.Grade === 'first' && b.CustomB.Grade === 'first', 'editing the copy leaves A and B', [a, b]);
    t.ed.removeElements([7]);
    b = await shown(t.engine, 8);
    ok(same(b, B), 'deleting A leaves B’s sets', b);
    t.ed.undo();
    [a, b] = await both(t);
    ok(same(a, with_(A, 'CustomA', 'Maker', 'south')) && same(b, B), 'Undo brings A back as it was', [a, b]);
  });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
