#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-named-psets-elsewhere.mjs — Find, Color by property, the table of properties, the spreadsheet and the
 * schedules with property sets that come through a named set. IFC4 lets one relation give elements several sets at once,
 * IFCPROPERTYSETDEFINITIONSET((#10,#11)). Properties lists those (test-bimcraft-named-psets-shown.mjs); these places left
 * them out, so a value typed there made a second set of the same name, or was written in a set another element still had.
 *   node bin/test-bimcraft-named-psets-elsewhere.mjs [--verbose]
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
const { ModelWriter } = await app('model-write.js');
const { propReader } = await app('schedule-layouts.js');
const { cellsOf, editOf, writeCells } = await app('schedule-cells.js');
const { setLoadBearing } = await app('load-bearing.js');
const { propertyIndex, colorBy } = await app('ifc-props.js');
const { propsTable, readPropsTable, planChanges, applyChanges } = await app('props-sheet.js');
const { mergeJournals } = await app('trust-agents.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 500))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };

/** Walls A (#7) and B (#8). #20 gives both CustomA (#10) and Pset_WallCommon (#11) through one named set; #21 gives A alone a set of its
 *  own (#16) through a named set of one; #22 gives A the set Plain (#18) through a plain relation and #23 gives B the same through a named one. */
const GA = '0YvCtVUKr0kugbFTf53O91', GB = '0YvCtVUKr0kugbFTf53O92', NAMED = 'IFCPROPERTYSETDEFINITIONSET((#10,#11))';
const file = (schema, more = '') => `ISO-10303-21;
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
#7=IFCWALL('${GA}',$,'A',$,$,$,$,$,$);
#8=IFCWALL('${GB}',$,'B',$,$,$,$,$,$);
#9=IFCBUILDINGSTOREY('0YvCtVUKr0kugbFTf53O93',$,'S',$,$,$,$,$,.ELEMENT.,0.);
#10=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O94',$,'CustomA',$,(#12,#24));
#11=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O95',$,'Pset_WallCommon',$,(#13,#25));
#12=IFCPROPERTYSINGLEVALUE('Maker','Who made it',IFCLABEL('north'),$);
#13=IFCPROPERTYSINGLEVALUE('LoadBearing',$,IFCBOOLEAN(.F.),$);
#14=IFCRELCONTAINEDINSPATIALSTRUCTURE('0YvCtVUKr0kugbFTf53O96',$,$,$,(#7,#8),#9);
#15=IFCRELAGGREGATES('0YvCtVUKr0kugbFTf53O97',$,$,$,#1,(#9));
#16=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O99',$,'Alone',$,(#17));
#17=IFCPROPERTYSINGLEVALUE('Mark',$,IFCLABEL('only A'),$);
#18=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O9A',$,'Plain',$,(#19));
#19=IFCPROPERTYSINGLEVALUE('Note',$,IFCLABEL('plain'),$);
#20=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O98',$,$,$,(#7,#8),${NAMED});
#21=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9B',$,$,$,(#7),IFCPROPERTYSETDEFINITIONSET((#16)));
#22=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9C',$,$,$,(#7),#18);
#23=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9D',$,$,$,(#8),IFCPROPERTYSETDEFINITIONSET((#18)));
#24=IFCPROPERTYSINGLEVALUE('Weight',$,IFCREAL(12.5),$);
#25=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('EI30'),$);
${more}ENDSEC;
END-ISO-10303-21;
`;
const enc = (s) => new TextEncoder().encode(s), dec = (b) => new TextDecoder().decode(b);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const guidOf = { 7: GA, 8: GB };

async function openText(text) {
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(enc(text));
  return { engine, ed: new IfcEditor(WebIFC, engine) };
}
/** { set name: { property: value } } as Properties lists it; a name listed twice gets "name (2)". BimCraft's own records are left out. */
async function shown(engine, id) {
  const out = {};
  for (const s of (await engine.properties(id)).sets.filter((x) => !x.name.startsWith('CadCraft_'))) {
    let name = s.name, n = 1;
    while (out[name]) name = s.name + ' (' + (++n) + ')';
    out[name] = Object.fromEntries(s.rows.map((r) => [r.name, r.value]));
  }
  return out;
}
/** What Properties shows of walls A and B, now and after saving and opening the file again. */
async function both(t) {
  const now = { 7: await shown(t.engine, 7), 8: await shown(t.engine, 8) };
  const step = dec(t.ed.save());
  const again = await openText(step);
  const then = { 7: await shown(again.engine, 7), 8: await shown(again.engine, 8) };
  ok(same(now, then), 'the saved file, opened again, shows the same', [now, then]);
  ok(!step.includes('[object') && !/IFCRELDEFINESBYPROPERTIES\([^;]*\(\)/.test(step), 'every relation is written whole');
  return now;
}
const index = (t) => propertyIndex(WebIFC, t.ed.api, t.ed.mid, { keyBase: 0, classOf: new Map([[7, 'IfcWall'], [8, 'IfcWall']]), storeys: [], storeyOf: new Map() });
const writer = (t) => new ModelWriter(WebIFC, t.ed.api, t.ed.mid);
/** One value as Find and Color by property, the table of properties and a schedule column read it: one entry when they agree. */
function read(t, id, column) {
  const table = propsTable(t.ed, [guidOf[id]]), at = table.head.indexOf(column);
  return [...new Set([index(t).value('p:' + column, id), at < 0 ? undefined : table.rows[0][at], propReader(writer(t))(id, column)?.value])];
}
const reads = (t, id, column, value, m) => { const got = read(t, id, column); ok(same(got, [value]), m, got); };

/** Type `text` in the cells of a schedule column that stand for these walls: one undo step. */
function schedule(t, walls, column, text) {
  const table = { cols: [{ id: 'c', prop: column }], ids: [[7], [8]] };
  const cell = cellsOf({ source: 'walls', table, laid: { lines: table.ids.map((ids) => ({ kind: 'row', ids })), colIds: ['c'] }, snap: null, w: writer(t) });
  const edits = walls.map((id) => editOf(cell(id === 7 ? 0 : 1, 0), text, {}).edit);
  t.ed.modelChange(writeCells(edits, { merge: mergeJournals }));
}
/** The same through a spreadsheet file with that one column. */
async function sheet(t, walls, column, text) {
  const csv = await readPropsTable('GlobalId,' + column + '\n' + walls.map((id) => guidOf[id] + ',' + text + '\n').join(''), 'x.csv');
  applyChanges(t.ed, planChanges(t.ed, csv));
}
const WAYS = [['a schedule cell', schedule], ['a spreadsheet', sheet]];
const COMMON = { LoadBearing: 'No', FireRating: 'EI30' };
const A = { CustomA: { Maker: 'north', Weight: '12.5' }, Pset_WallCommon: COMMON, Alone: { Mark: 'only A' }, Plain: { Note: 'plain' } };
const B = { CustomA: { Maker: 'north', Weight: '12.5' }, Pset_WallCommon: COMMON, Plain: { Note: 'plain' } };
const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)));
const is = (got, want) => same(sorted(Object.fromEntries(Object.entries(got).map(([k, v]) => [k, sorted(v)]))), sorted(Object.fromEntries(Object.entries(want).map(([k, v]) => [k, sorted(v)]))));
const with_ = (base, set, prop, value) => ({ ...base, [set]: { ...base[set], [prop]: value } });

for (const schema of ['IFC4', 'IFC4X3_ADD2']) {
  await section(schema + ': a value typed for one wall is written in its own set, and only there', async () => {
    for (const [how, write] of WAYS) for (const [id, other, set, prop, value] of [
      [7, 8, 'CustomA', 'Maker', 'south'],          // both walls have it through one named set
      [8, 7, 'CustomA', 'Maker', 'south'],
      [7, 8, 'Plain', 'Note', 'new'],               // A through a plain relation, B through a named set
      [8, 7, 'Plain', 'Note', 'new'],
      [7, 8, 'Pset_WallCommon', 'FireRating', 'EI60'],
      [7, 8, 'CustomA', 'Colour', 'red'],           // a property the set does not have yet
      [7, 8, 'Alone', 'Mark', 'changed'],           // a set A alone has
      [7, 8, 'Alone', 'Size', 'large'],
    ]) {
      const what = how + ', ' + set + '.' + prop + ' of ' + (id === 7 ? 'A' : 'B') + ': ';
      const t = await openText(file(schema)), were = { 7: A, 8: B };
      await write(t, [id], set + '.' + prop, value);
      let now = await both(t);
      ok(is(now[id], with_(were[id], set, prop, value)), what + 'the wall has the value, and each set once', now[id]);
      ok(is(now[other], were[other]), what + 'the other wall is as it was', now[other]);
      reads(t, id, set + '.' + prop, value, what + 'the three places read the new value');
      t.ed.undo();
      now = await both(t);
      ok(is(now[7], A) && is(now[8], B), what + 'Undo gives both walls back', now);
      t.ed.redo();
      now = await both(t);
      ok(is(now[id], with_(were[id], set, prop, value)) && is(now[other], were[other]), what + 'Redo changes the one wall again', now);
    }
  });

  await section(schema + ': Find, the table of properties and schedules read them', async () => {
    const t = await openText(file(schema));
    for (const id of [7, 8]) {
      reads(t, id, 'CustomA.Maker', 'north', '#' + id + ' CustomA.Maker');
      reads(t, id, 'CustomA.Weight', 12.5, '#' + id + ' CustomA.Weight, a number');
      reads(t, id, 'Plain.Note', 'plain', '#' + id + ' Plain.Note');
    }
    reads(t, 7, 'Alone.Mark', 'only A', 'a set of one');
    reads(t, 8, 'Alone.Mark', undefined, 'a set the wall does not have');
    const c = colorBy(index(t), 'p:CustomA.Maker', { theme: 'light' });
    ok(c.legend.length === 1 && c.legend[0].count === 2 && c.legend[0].label === 'north', 'Color by property has both walls under the value', c.legend);
  });

  await section(schema + ': one edit after another', async () => {
    for (const [how, write] of WAYS) {
      const t = await openText(file(schema));
      await write(t, [7], 'CustomA.Maker', 'south');
      await write(t, [8], 'CustomA.Maker', 'west');
      await write(t, [8], 'Pset_WallCommon.FireRating', 'EI90');   // still shared, now through two relations
      await write(t, [7], 'CustomA.Weight', '13');
      let now = await both(t);
      const a = with_(with_(A, 'CustomA', 'Maker', 'south'), 'CustomA', 'Weight', '13'), b = with_(with_(B, 'CustomA', 'Maker', 'west'), 'Pset_WallCommon', 'FireRating', 'EI90');
      ok(is(now[7], a) && is(now[8], b), how + ': each wall has its own values', now);
      for (let i = 0; i < 4; i++) t.ed.undo();
      now = await both(t);
      ok(is(now[7], A) && is(now[8], B), how + ': four times Undo gives the file’s values back', now);
      for (let i = 0; i < 4; i++) t.ed.redo();
      now = await both(t);
      ok(is(now[7], a) && is(now[8], b), how + ': four times Redo gives them again', now);
    }
  });

  await section(schema + ': both walls in one step', async () => {
    for (const [how, write] of WAYS) {
      const t = await openText(file(schema));
      await write(t, [7, 8], 'CustomA.Maker', 'south');
      let now = await both(t);
      ok(is(now[7], with_(A, 'CustomA', 'Maker', 'south')) && is(now[8], with_(B, 'CustomA', 'Maker', 'south')), how + ': both have the value, each set once', now);
      t.ed.undo();
      now = await both(t);
      ok(is(now[7], A) && is(now[8], B), how + ': one Undo takes both back', now);
    }
  });

  await section(schema + ': then an edit in Properties, a Delete and a Paste', async () => {
    for (const [how, write] of WAYS) {
      const t = await openText(file(schema));
      await write(t, [7], 'CustomA.Maker', 'south');
      const row = (await t.engine.properties(8)).sets.find((s) => s.name === 'CustomA').rows.find((r) => r.name === 'Maker');
      t.ed.setProperty(8, row.edit, 'west');
      let now = await both(t);
      ok(is(now[7], with_(A, 'CustomA', 'Maker', 'south')) && is(now[8], with_(B, 'CustomA', 'Maker', 'west')), how + ': Properties changes B alone', now);
      const copy = t.ed.pasteElements(t.ed.snapshot([7]), { dx: 1000 }).ids[0];
      ok((await shown(t.engine, copy)).CustomA?.Maker === 'south', how + ': a copy of A has A’s value');
      t.ed.undo();
      t.ed.removeElements([7]);
      now = await shown(t.engine, 8);
      ok(is(now, with_(B, 'CustomA', 'Maker', 'west')), how + ': deleting A leaves B', now);
      t.ed.undo();
      now = await both(t);
      ok(is(now[7], with_(A, 'CustomA', 'Maker', 'south')) && is(now[8], with_(B, 'CustomA', 'Maker', 'west')), how + ': Undo brings A back', now);
    }
  });

  await section(schema + ': a second set of the name that an earlier version made', async () => {
    const more = "#30=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O9E',$,'CustomA',$,(#31));\n#31=IFCPROPERTYSINGLEVALUE('Maker',$,IFCLABEL('typed'),$);\n#32=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9F',$,$,$,(#7),#30);\n";
    for (const [how, write] of WAYS) {
      const t = await openText(file(schema, more));
      reads(t, 7, 'CustomA.Maker', 'typed', how + ': the value typed then is still the one read');
      await write(t, [7], 'CustomA.Maker', 'again');
      reads(t, 7, 'CustomA.Maker', 'again', how + ': and the one a new edit changes');
      const now = await both(t);
      ok(is(now[7], { ...A, 'CustomA (2)': { Maker: 'again' } }) || is(now[7], { ...with_(A, 'CustomA', 'Maker', 'again'), CustomA: { Maker: 'again' }, 'CustomA (2)': A.CustomA }), how + ': no third set', now[7]);
      ok(is(now[8], B), how + ': B is as it was', now[8]);
    }
  });

  await section(schema + ': a set a type lists too', async () => {
    const more = "#30=IFCWALLTYPE('0YvCtVUKr0kugbFTf53O9H',$,'T',$,$,(#16,#18),$,$,$,.STANDARD.);\n#31=IFCRELDEFINESBYTYPE('0YvCtVUKr0kugbFTf53O9I',$,$,$,(#7,#8),#30);\n";
    for (const [how, write] of WAYS) for (const [set, prop] of [['Alone', 'Mark'], ['Plain', 'Note']]) {
      const t = await openText(file(schema, more)), were = await both(t);
      await write(t, [7], set + '.' + prop, 'changed');
      const now = await both(t);
      ok(is(now[7], with_(were[7], set, prop, 'changed')), how + ', ' + set + ': A’s own value changes, the type’s stays', now[7]);
      ok(is(now[8], were[8]), how + ', ' + set + ': B has what it had from the type', now[8]);
    }
  });

  await section(schema + ': a value two sets hold', async () => {
    const more = "#30=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O9E',$,'Third',$,(#17));\n#31=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9F',$,$,$,(#8),IFCPROPERTYSETDEFINITIONSET((#30)));\n";
    for (const [how, write] of WAYS) {
      const t = await openText(file(schema, more));
      await write(t, [7], 'Alone.Mark', 'changed');
      const now = await both(t);
      ok(is(now[7], with_(A, 'Alone', 'Mark', 'changed')) && is(now[8], { ...B, Third: { Mark: 'only A' } }), how + ': changes in the one set', now);
    }
    const load = "#30=IFCSIUNIT(*,.MASSUNIT.,.KILO.,.GRAM.);\n#31=IFCPROPERTYSINGLEVALUE('Load','as built',IFCMASSMEASURE(3.5),#30);\n" + ['L1', 'L2'].map((n, i) => '#' + (32 + i) + "=IFCPROPERTYSET('0YvCtVUKr0kugbFTf5" + (3200 + i) + "',$,'" + n + "',$,(#31));\n").join('') + "#34=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9F',$,$,$,(#7),IFCPROPERTYSETDEFINITIONSET((#32,#33)));\n";
    for (const [how, write] of WAYS) {
      const t = await openText(file(schema, load));
      await write(t, [7], 'L1.Load', '9.25');
      const step = dec(t.ed.save());
      ok(step.includes("IFCPROPERTYSINGLEVALUE('Load','as built',IFCMASSMEASURE(9.25),#30)") && step.includes("#31=IFCPROPERTYSINGLEVALUE('Load','as built',IFCMASSMEASURE(3.5),#30)"), how + ': the copy of the value keeps its description and unit', step.match(/.*'Load'.*/g));
    }
  });

  await section(schema + ': the same set through a plain and a named relation', async () => {
    for (const [how, write] of WAYS) {
      const t = await openText(file(schema).replace("(#7),IFCPROPERTYSETDEFINITIONSET((#16))", "(#7),IFCPROPERTYSETDEFINITIONSET((#16,#18))"));
      await write(t, [7], 'Plain.Note', 'new');
      const now = await both(t);
      ok(is(now[7], with_(A, 'Plain', 'Note', 'new')), how + ': A has it once, with the new value', now[7]);
      ok(is(now[8], B), how + ': B is as it was', now[8]);
    }
  });

  await section(schema + ': a list of sets written without its name (not valid IFC, but Properties lists it)', async () => {
    const text = file(schema).replaceAll('IFCPROPERTYSETDEFINITIONSET((#18))', '(#18)').replace(NAMED, '(#10,#11)');
    for (const [how, write] of WAYS) {
      const t = await openText(text), were = await both(t);
      ok(were[8].Plain?.Note === 'plain' && were[8].CustomA?.Maker === 'north', 'Properties lists it', were[8]);
      await write(t, [7], 'Plain.Note', 'new');
      const now = await both(t);
      ok(is(now[7], with_(were[7], 'Plain', 'Note', 'new')) && is(now[8], were[8]), how + ': an edit of A leaves B', now);
    }
  });

  await section(schema + ': what a typed text cannot replace', async () => {
    const more = "#30=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O9E',$,'Enum',$,(#31));\n#31=IFCPROPERTYENUMERATEDVALUE('Status',$,(IFCLABEL('NEW')),$);\n#33=IFCELEMENTQUANTITY('0YvCtVUKr0kugbFTf53O9G',$,'Sizes',$,$,(#34));\n#34=IFCQUANTITYLENGTH('Run',$,$,1200.,$);\n";
    const given = (who, named) => [30, 33].map((set) => '#' + (set + 2) + "=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O" + set + "',$,$,$,(" + who + '),' + (named ? 'IFCPROPERTYSETDEFINITIONSET((#' + set + '))' : '#' + set) + ');\n').join('');
    for (const who of ['#7', '#7,#8']) for (const named of [true, false]) for (const column of ['Enum.Status', 'Sizes.Run', 'Sizes.Height']) {
      const t = await openText(file(schema, more + given(who, named))), were = await both(t);
      let key = '';
      try { schedule(t, [7], column, 'text'); } catch (e) { key = e.key; }
      ok(key === 'ifcedit.err.single_value', column + ' of ' + who + (named ? ', a named set' : '') + ': the schedule says it cannot be typed', key);
      const now = await both(t);
      ok(same(now, were), column + ' of ' + who + (named ? ', a named set' : '') + ': and nothing changes', now);
    }
  });

  await section(schema + ': a quantity set in a named set', async () => {
    const more = "#30=IFCELEMENTQUANTITY('0YvCtVUKr0kugbFTf53O9E',$,'Sizes',$,$,(#31));\n#31=IFCQUANTITYLENGTH('Run',$,$,1200.,$);\n";
    const t = await openText(file(schema, more).replace('SET((#10,#11))', 'SET((#10,#11,#30))'));
    ok(index(t).value('p:Sizes.Run', 7) === 1200, 'Find reads it', index(t).value('p:Sizes.Run', 7));
    const table = propsTable(t.ed, [GA, GB]), at = table.head.indexOf('Sizes.Run');
    ok(table.kinds[at] === 'read only' && table.rows[0][at] === 1200, 'the table has it, read only', [table.kinds[at], table.rows[0][at]]);
    schedule(t, [7], 'CustomA.Maker', 'south');
    const now = await both(t);
    ok(is(now[7], { ...with_(A, 'CustomA', 'Maker', 'south'), Sizes: { Run: '1200' } }) && is(now[8], { ...B, Sizes: { Run: '1200' } }), 'both walls keep it when another set is edited', now);
  });

  await section(schema + ': the Load-bearing column beside a second Pset_WallCommon that an earlier version made', async () => {
    const more = "#30=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O9E',$,'Pset_WallCommon',$,(#31));\n#31=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('EI60'),$);\n#32=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9F',$,$,$,(#7),#30);\n";
    const t = await openText(file(schema, more)), were = await both(t);
    schedule(t, [7], 'Load-bearing', 'Yes');
    const now = await both(t), values = (o) => Object.entries(o[7]).filter(([k]) => k.startsWith('Pset_WallCommon')).flatMap(([, s]) => Object.entries(s).map((x) => x.join('='))).sort();
    ok(same(values(now), ['FireRating=EI30', 'FireRating=EI60', 'LoadBearing=Yes']), 'the value is changed where it is, not added to the other set', values(now));
    ok(is(now[8], were[8]), 'B is as it was', now[8]);
  });

  await section(schema + ': the Load-bearing column', async () => {
    const lb = (t, id) => propReader(writer(t))(id, 'Load-bearing')?.value;
    for (const [how, set] of [['a schedule cell', (t, id, v) => schedule(t, [id], 'Load-bearing', v ? 'Yes' : 'No')], ['Properties', (t, id, v) => t.ed.modelChange(setLoadBearing([guidOf[id]], v))]]) {
      for (const [with1, text] of [['both through a named set', file(schema)], ['A through a plain relation', file(schema, "#30=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O9F',$,$,$,(#7),#11);\n").replace('(#7,#8),IFC', '(#8),IFC')], ['both through one plain relation', file(schema).replace(NAMED, '#11')]]) {
        const t = await openText(text), were = await both(t), what = how + ', ' + with1 + ': ';
        ok(lb(t, 7) === false && lb(t, 8) === false, what + 'reads the file’s value', [lb(t, 7), lb(t, 8)]);
        ok(index(t).value('lb', 7) === 'No', what + 'and so does Color by property', index(t).value('lb', 7));
        set(t, 7, true);
        let now = await both(t);
        ok(is(now[7], with_(were[7], 'Pset_WallCommon', 'LoadBearing', 'Yes')), what + 'Yes is written in the wall’s own set', now[7]);
        ok(is(now[8], were[8]) && lb(t, 7) === true && lb(t, 8) === false, what + 'and leaves the other wall', now[8]);
        t.ed.undo();
        now = await both(t);
        ok(is(now[7], were[7]) && is(now[8], were[8]), what + 'Undo gives both back', now);
      }
    }
  });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
