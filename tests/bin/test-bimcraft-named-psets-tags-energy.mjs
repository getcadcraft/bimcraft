#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-named-psets-tags-energy.mjs — tags, Number by rule, U-values and property sets of your own, with property sets that
 * come through a named set: IFC4 lets one relation give elements several sets at once, IFCPROPERTYSETDEFINITIONSET((#10,#11)).
 * Properties, Find and schedules read those (test-bimcraft-named-psets-shown.mjs, -elsewhere.mjs). And an edit of one element: a
 * set, or a value, that something else in the file has too stays as it is there.
 *   node bin/test-bimcraft-named-psets-tags-energy.mjs [--verbose]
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
const { planContext, noteText } = await app('plan-annos.js');
const { propsFor } = await app('tag-style-store.js');
const { collect } = await app('number-rules-model.js');
const { uValues, uOp, uOps } = await app('energy-bim.js');
const { saveDefsOp, tagOp, tagValues } = await app('tags.js');
const { assignOp, saveSetOp } = await app('hardware-sets.js');
const { readHolders, applyChanges } = await app('own-psets-ifc.js');
const { cellsOf, editOf, writeCells } = await app('schedule-cells.js');
const { mergeJournals } = await app('trust-agents.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };

/** Doors A (#7) and B (#8) have three sets: Pset_DoorCommon (#10), Handover (#11, a set of your own) and CadCraft_Tags (#12).
 *  `rels` says how: both through one named set, or A through plain relations and B through a named set. */
const GA = '0YvCtVUKr0kugbFTf53O91', GB = '0YvCtVUKr0kugbFTf53O92', SET = 'IFCPROPERTYSETDEFINITIONSET';
const rel = (n, id, who, def) => `#${n}=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O${id}',$,$,$,(${who}),${def});\n`;
const NAMED = rel(30, 'A0', '#7,#8', SET + '((#10,#11,#12))');
const MIXED = rel(30, 'A0', '#7', '#10') + rel(31, 'A1', '#7', '#11') + rel(32, 'A2', '#7', '#12') + rel(33, 'A3', '#8', SET + '((#10,#11,#12))');
const WAYS = [['both doors through one named set', NAMED], ['A plain, B through a named set', MIXED]];
const file = (schema, more) => `ISO-10303-21;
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
#7=IFCDOOR('${GA}',$,'A',$,$,$,$,$,2100.,900.,$,$,$);
#8=IFCDOOR('${GB}',$,'B',$,$,$,$,$,2100.,900.,$,$,$);
#9=IFCBUILDINGSTOREY('0YvCtVUKr0kugbFTf53O93',$,'S',$,$,$,$,$,.ELEMENT.,0.);
#10=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O94',$,'Pset_DoorCommon',$,(#13,#14));
#11=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O95',$,'Handover',$,(#15,#16));
#12=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O96',$,'CadCraft_Tags',$,(#17));
#13=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('EI30'),$);
#14=IFCPROPERTYSINGLEVALUE('ThermalTransmittance',$,IFCTHERMALTRANSMITTANCEMEASURE(1.5),$);
#15=IFCPROPERTYSINGLEVALUE('Installer','Who put it in',IFCTEXT('Ana'),$);
#16=IFCPROPERTYSINGLEVALUE('Serial',$,IFCTEXT('n1'),$);
#17=IFCPROPERTYSINGLEVALUE('Finish',$,IFCLABEL('oak'),$);
#18=IFCRELCONTAINEDINSPATIALSTRUCTURE('0YvCtVUKr0kugbFTf53O97',$,$,$,(#7,#8),#9);
#19=IFCRELAGGREGATES('0YvCtVUKr0kugbFTf53O98',$,$,$,#1,(#9));
${more}ENDSEC;
END-ISO-10303-21;
`;
const START = { Pset_DoorCommon: { FireRating: 'EI30', ThermalTransmittance: '1.5' }, Handover: { Installer: 'Ana', Serial: 'n1' }, CadCraft_Tags: { Finish: 'oak' } };
const enc = (s) => new TextEncoder().encode(s), dec = (b) => new TextDecoder().decode(b);
const sorted = (o) => (o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : o);
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const with_ = (base, set, props) => { const s = { ...base[set], ...props }; for (const k of Object.keys(s)) if (s[k] === undefined) delete s[k]; return { ...base, [set]: s }; };
const without = (base, set) => { const o = { ...base }; delete o[set]; return o; };

async function openText(text) {
  const engine = await IfcModel.create(WebIFC, null);
  await engine.load(enc(text));
  return { engine, ed: new IfcEditor(WebIFC, engine) };
}
/** { set name: { property: value } } as Properties lists it; a name listed twice gets "name (2)". BimCraft's element numbers are left out. */
async function shown(engine, id) {
  const out = {};
  for (const s of (await engine.properties(id)).sets) {
    if (/^CadCraft_(?!Tags)/.test(s.name)) continue;
    let name = s.name, n = 1;
    while (out[name]) name = s.name + ' (' + (++n) + ')';
    out[name] = Object.fromEntries(s.rows.map((r) => [r.name, r.value]));
  }
  return out;
}
/** What Properties shows of both doors, now and after saving and opening again; and the saved file names no line that is not in it. */
async function both(t, what) {
  const now = { A: await shown(t.engine, 7), B: await shown(t.engine, 8) };
  const step = dec(t.ed.save()), again = await openText(step);
  ok(same(now, { A: await shown(again.engine, 7), B: await shown(again.engine, 8) }), what + ': the saved file, opened again, shows the same');
  const data = step.replace(/'(?:[^']|'')*'/g, "''"), has = new Set([...data.matchAll(/^#(\d+)\s*=/gm)].map((m) => m[1]));
  const lost = [...new Set([...data.matchAll(/#(\d+)/g)].map((m) => m[1]))].filter((id) => !has.has(id));
  ok(!lost.length && !/IFCRELDEFINESBYPROPERTIES\([^;]*\(\)/.test(data), what + ': every line the saved file names is in it', lost);
  return now;
}
const writer = (t) => new ModelWriter(WebIFC, t.ed.api, t.ed.mid);
/** A step on one door: the door shows `A` after it and the other one `B`; Undo and Redo too. */
async function step(t, what, run, A, B) {
  const was = { A: await shown(t.engine, 7), B: await shown(t.engine, 8) };
  run();
  let now = await both(t, what);
  ok(same(now.A, A), what + ': door A', now.A);
  ok(same(now.B, B), what + ': door B', now.B);
  t.ed.undo();
  now = await both(t, what + ', Undo');
  ok(same(now, was), what + ', Undo: both doors are as they were', now);
  t.ed.redo();
  now = await both(t, what + ', Redo');
  ok(same(now, { A, B }), what + ', Redo: the same again', now);
}

const guid = { 7: GA, 8: GB };
/** One property as a note's field code, a door tag, Number by rule and (for the tags set) the tag itself read it. */
function read(t, id, set, prop) {
  const w = writer(t), ctx = { ...planContext(w, 9), openings: [{ id, guid: guid[id] }] }, field = set + '.' + prop;
  const style = { door: { second: 'p:' + field }, window: { second: 'none' } };
  return {
    note: noteText({ text: '{p:' + field + '}', ref: { k: 'o', open: guid[id] } }, ctx, 9, 'mm'),
    tag: propsFor(w, style).get(guid[id])?.['p:' + field],
    rule: collect(t.ed, { cls: 'IFCDOOR', pattern: '{prop ' + field + '}' }).elements.find((e) => e.id === id).props[field],
  };
}
const reads = (t, id, set, prop, value, what) => { const got = read(t, id, set, prop); ok(same(got, { note: value, tag: value, rule: value }), what, got); };
const uOf = (t, id) => { const u = uValues(WebIFC, t.ed.api, t.ed.mid, [7, 8]).get(id); return [u.u, u.source, u.shared]; };
function schedule(t, column, text) {
  const table = { cols: [{ id: 'c', prop: column }], ids: [[7], [8]] };
  const cell = cellsOf({ source: 'doors', table, laid: { lines: table.ids.map((ids) => ({ kind: 'row', ids })), colIds: ['c'] }, snap: null, w: writer(t) });
  t.ed.modelChange(writeCells([editOf(cell(0, 0), text, {}).edit], { merge: mergeJournals }));
}
const own = (t, changes) => t.ed.modelChange((ed) => { const w = new ModelWriter(ed.W, ed.api, ed.mid); return w.run(() => { applyChanges(w, changes); return { id: 7, ids: [7, 8], made: new Map() }; }); });
const DEFS = [{ name: 'Finish', kind: 'text' }, { name: 'Zone', kind: 'text' }], PROJECT = { sets: [{ name: 'Handover', fields: [] }] };
const holders = (t) => Object.fromEntries(readHolders(writer(t), PROJECT).map((h) => [h.guid === GA ? 'A' : 'B', h.sets.Handover]));

for (const schema of ['IFC4', 'IFC4X3_ADD2']) for (const [way, rels] of WAYS) {
  const at = schema + ', ' + way + ': ';
  const open = (more = '') => openText(file(schema, rels + more));

  await section(at + 'tags, Number by rule and U-values read the sets', async () => {
    const t = await open();
    for (const id of [7, 8]) {
      reads(t, id, 'Pset_DoorCommon', 'FireRating', 'EI30', '#' + id + ' FireRating');
      ok(same(uOf(t, id), [1.5, 'ifc', 2]), '#' + id + ' has the U-value of the file, which two doors share', uOf(t, id));
      ok(same(tagValues(writer(t), id, DEFS), { Finish: 'oak' }), '#' + id + ' has its tag');
    }
    ok(same(holders(t), { A: START.Handover, B: START.Handover }), 'both doors hold the set of your own', holders(t));
    schedule(t, 'Pset_DoorCommon.FireRating', 'EI60');
    reads(t, 7, 'Pset_DoorCommon', 'FireRating', 'EI60', 'a value typed in a schedule is on the tag');
    reads(t, 8, 'Pset_DoorCommon', 'FireRating', 'EI30', 'and not on the other door’s');
    schedule(t, 'Pset_DoorCommon.ThermalTransmittance', '0.9');
    ok(same([uOf(t, 7), uOf(t, 8)], [[0.9, 'ifc', 1], [1.5, 'ifc', 1]]), 'a U-value typed in a schedule counts for that door', [uOf(t, 7), uOf(t, 8)]);
  });

  await section(at + 'a tag', async () => {
    for (const [id, name] of [[7, 'A'], [8, 'B']]) for (const [what, values, props] of [
      ['a new value', { Finish: 'white' }, { Finish: 'white' }], ['a second tag', { Zone: 'east' }, { Zone: 'east' }], ['cleared', { Finish: null }, null]]) {
      const t = await open();
      t.ed.modelChange(saveDefsOp(DEFS));
      const next = props ? with_(START, 'CadCraft_Tags', props) : without(START, 'CadCraft_Tags');
      await step(t, 'tag of ' + name + ', ' + what, () => t.ed.modelChange(tagOp([guid[id]], values)), id === 7 ? next : START, id === 8 ? next : START);
    }
    const t = await open(), all = with_(START, 'CadCraft_Tags', { Finish: undefined, Colour: 'oak' });
    t.ed.modelChange(saveDefsOp(DEFS));
    await step(t, 'a tag renamed', () => t.ed.modelChange(saveDefsOp([{ name: 'Colour', kind: 'text' }], { renames: { Finish: 'Colour' } })), all, all);
  });

  await section(at + 'a door hardware set', async () => {
    const t = await open();
    t.ed.modelChange(saveSetOp({ name: 'HW1', items: [] }));
    const one = with_(START, 'CadCraft_Tags', { 'Hardware set': 'HW1' });
    await step(t, 'given to A', () => t.ed.modelChange(assignOp([GA], 'HW1')), one, START);
    await step(t, 'given to B', () => t.ed.modelChange(assignOp([GB], 'HW1')), one, one);
    const two = with_(START, 'CadCraft_Tags', { 'Hardware set': 'HW2' });
    await step(t, 'renamed', () => t.ed.modelChange(saveSetOp({ name: 'HW2', items: [] }, { previous: 'HW1' })), two, two);
    await step(t, 'taken off A', () => t.ed.modelChange(assignOp([GA], null)), START, two);
  });

  await section(at + 'a property set of your own', async () => {
    for (const [id, name] of [[7, 'A'], [8, 'B']]) for (const [what, change, next] of [
      ['a new value', { op: 'put', prop: 'Installer', type: 'IFCTEXT', value: 'Ben' }, with_(START, 'Handover', { Installer: 'Ben' })],
      ['a new field', { op: 'put', prop: 'Floor', type: 'IFCTEXT', value: '2' }, with_(START, 'Handover', { Floor: '2' })],
      ['a field renamed', { op: 'rename', prop: 'Serial', to: 'Number' }, with_(START, 'Handover', { Serial: undefined, Number: 'n1' })],
      ['a field removed', { op: 'drop', prop: 'Serial' }, with_(START, 'Handover', { Serial: undefined })],
      ['taken off', { op: 'drop' }, without(START, 'Handover')]]) {
      const t = await open();
      await step(t, 'set of ' + name + ', ' + what, () => own(t, [{ guid: guid[id], set: 'Handover', ...change }]), id === 7 ? next : START, id === 8 ? next : START);
    }
    const t = await open();
    own(t, [{ op: 'put', guid: GB, set: 'Handover', prop: 'Installer', type: 'IFCTEXT', value: 'Ben' }]);
    ok(same(holders(t), { A: START.Handover, B: { Installer: 'Ben', Serial: 'n1' } }), 'the block reads each door’s own value', holders(t));
    ok(/IFCPROPERTYSINGLEVALUE\('Installer','Who put it in',IFCTEXT\('Ben'\)/.test(dec(t.ed.save())), 'the new value keeps the description');
  });

  await section(at + 'a U-value', async () => {
    for (const id of [7, 8]) {
      const t = await open(), next = with_(START, 'Pset_DoorCommon', { ThermalTransmittance: '0.8' });
      await step(t, 'typed for #' + id + ', both doors that share the set', () => t.ed.modelChange(uOp(guid[id], 0.8)), next, next);
      ok(same(uOf(t, id), [0.8, 'ifc', 2]), 'the message can say 2 doors', uOf(t, id));
      const none = with_(START, 'Pset_DoorCommon', { ThermalTransmittance: undefined });
      await step(t, 'cleared for #' + id, () => t.ed.modelChange(uOp(guid[id], '')), none, none);
      ok(uOf(t, id)[1] === 'default', 'then the typical value', uOf(t, id));
    }
  });
}

await section('values something else in the file has too', async () => {
  const other = (n, line) => `#40=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53OB0',$,'Other',$,(${n}));\n` + rel(41, 'B1', '#8', '#40') + line;
  const places = [['another set', (p) => other(p, '')], ['a complex property in another set', (p) => other('#42', `#42=IFCCOMPLEXPROPERTY('Group',$,'Use',(${p}));\n`)]];
  const only = (sets) => `#10=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O94',$,'Pset_DoorCommon',$,(${sets}));`;
  const edits = [
    ['Properties', '#13', "IFCLABEL('EI30')", async (t) => { const row = (await t.engine.properties(7)).sets.find((s) => s.name === 'Pset_DoorCommon').rows.find((r) => r.name === 'FireRating'); t.ed.setProperty(7, row.edit, 'EI90'); }],
    ['a schedule', '#13', "IFCLABEL('EI30')", async (t) => schedule(t, 'Pset_DoorCommon.FireRating', 'EI90')],
    ['a tag', '#17', "IFCLABEL('oak')", async (t) => t.ed.modelChange(tagOp([GA], { Finish: 'white' })), 'tag'],
    ['a tag cleared', '#17', "IFCLABEL('oak')", async (t) => t.ed.modelChange(tagOp([GA], { Finish: null })), 'tag'],
    ['a set of your own', '#15', "IFCTEXT('Ana')", async (t) => own(t, [{ op: 'put', guid: GA, set: 'Handover', prop: 'Installer', type: 'IFCTEXT', value: 'Ben' }])],
    ['a field of it renamed', '#15', "IFCTEXT('Ana')", async (t) => own(t, [{ op: 'rename', guid: GA, set: 'Handover', prop: 'Installer', to: 'Who' }])],
    ['a field of it removed', '#15', "IFCTEXT('Ana')", async (t) => own(t, [{ op: 'drop', guid: GA, set: 'Handover', prop: 'Installer' }])],
    ['the set taken off', '#15', "IFCTEXT('Ana')", async (t) => own(t, [{ op: 'drop', guid: GA, set: 'Handover' }])],
    ['a U-value', '#14', 'IFCTHERMALTRANSMITTANCEMEASURE(1.5)', async (t) => t.ed.modelChange(uOp(GA, 0.8))],
    ['a U-value cleared', '#14', 'IFCTHERMALTRANSMITTANCEMEASURE(1.5)', async (t) => t.ed.modelChange(uOp(GA, ''))],
  ];
  // door A alone has the three sets; door B has the one value of it in a set of its own
  const alone = rel(30, 'A0', '#7', '#10') + rel(31, 'A1', '#7', '#11') + rel(32, 'A2', '#7', '#12');
  for (const schema of ['IFC4', 'IFC4X3_ADD2']) for (const [where, more] of places) for (const [edit, prop, value, run, tag] of edits) {
    const t = await openText(file(schema, alone + more(prop))), what = schema + ', ' + where + ', ' + edit;
    if (tag) t.ed.modelChange(saveDefsOp(DEFS));
    const line = () => (new RegExp('^' + prop + "=IFCPROPERTYSINGLEVALUE\\('(\\w+)',(?:\\$|'[^']*'),([^;]*),\\$\\);", 'm').exec(dec(t.ed.save())) || []).slice(1).join(' ');
    const was = line(), A = await shown(t.engine, 7), B = await shown(t.engine, 8);
    ok(was.endsWith(value.replace('.5)', '.5)')), what + ': the file as it starts', was);
    await run(t);
    const now = await both(t, what);
    ok(line() === was, what + ': the value of the other set is as it was', line());
    ok(!same(now.A, A) && same(now.B, B), what + ': door A changes, door B does not', now);
    t.ed.undo();
    const back = await both(t, what + ', Undo');
    ok(line() === was && same(back, { A, B }), what + ', Undo', back);
  }
  // the last value of a set, and a set that a type lists too
  for (const schema of ['IFC4', 'IFC4X3_ADD2']) {
    const t = await openText(file(schema, NAMED).replace(/#10=.*/, only('#14'))), none = without(START, 'Pset_DoorCommon');
    await step(t, schema + ': the only value of a shared set cleared', () => t.ed.modelChange(uOp(GA, '')), none, none);
    const typed = "#40=IFCDOORTYPE('0YvCtVUKr0kugbFTf53OB0',$,'T',$,$,(#10,#11),$,$,$,.DOOR.,.NOTDEFINED.,$,$);\n#41=IFCRELDEFINESBYTYPE('0YvCtVUKr0kugbFTf53OB1',$,$,$,(#7,#8),#40);\n";
    for (const [way, rels] of WAYS) for (const [edit, run] of [
      ['a field', (x) => own(x, [{ op: 'put', guid: GA, set: 'Handover', prop: 'Installer', type: 'IFCTEXT', value: 'Ben' }])],
      ['taken off', (x) => own(x, [{ op: 'drop', guid: GA, set: 'Handover' }])],
      ['the only U-value cleared', (x) => x.ed.modelChange(uOp(GA, ''))]]) {
      const x = await openText(file(schema, rels + typed).replace(/#10=.*/, only('#14'))), was = (await shown(x.engine, 8))['Handover (type)'];
      run(x);
      const now = await both(x, schema + ', ' + way + ', a type lists the set, ' + edit);
      ok(same([now.A['Handover (type)'], now.B['Handover (type)']], [was, was]) && now.B['Pset_DoorCommon (type)'], schema + ', ' + way + ', a type lists the set, ' + edit + ': the type keeps its sets', now);
    }
  }
});

await section('a U-value: a set that a type lists, and one door twice in a paste', async () => {
  const type = "#40=IFCDOORTYPE('0YvCtVUKr0kugbFTf53OB0',$,'T',$,$,(#10),$,$,$,.DOOR.,.NOTDEFINED.,$,$);\n#41=IFCRELDEFINESBYTYPE('0YvCtVUKr0kugbFTf53OB1',$,$,$,(#7,#8),#40);\n";
  for (const [way, def] of [['plain', '#10'], ['named', SET + '((#10,#11))']]) {
    const t = await openText(file('IFC4', rel(30, 'A0', '#7', def) + type));
    ok(same(uOf(t, 7), [1.5, 'ifc', 2]), way + ': the door that has it from its type only is counted too', uOf(t, 7));
    t.ed.modelChange(uOp(GA, 0.8));
    ok(same([uOf(t, 7), uOf(t, 8)], [[0.8, 'ifc', 2], [0.8, 'ifc-type', 1]]), way + ': and it changes with the value typed', [uOf(t, 7), uOf(t, 8)]);
    t.ed.modelChange(uOp(GB, 0.5));
    ok(same([uOf(t, 7), uOf(t, 8)], [[0.8, 'ifc', 1], [0.5, 'ifc', 1]]), way + ': not once it has a value of its own', [uOf(t, 7), uOf(t, 8)]);
  }
  // an element that bounds two rooms has two rows in the Envelope schedule, so a paste can name it twice
  for (const [what, rels] of [['no set', ''], ...WAYS]) {
    const t = await openText(file('IFC4', rels)), was = dec(t.ed.save()), of = () => uOf(t, 7)[1];
    t.ed.modelChange(uOps([{ guid: GA, value: 0.8 }, { guid: GA, value: '' }]));
    await both(t, what + ', a value and then an empty cell');
    ok(of() === 'default', what + ', a value and then an empty cell: no U-value', of());
    t.ed.undo();
    ok(dec(t.ed.save()) === was, what + ', a value and then an empty cell, Undo');
  }
});

await section('a property that is a list of choices is not written over', async () => {
  const picked = "#16=IFCPROPERTYENUMERATEDVALUE('Serial',$,(IFCLABEL('one')),#40);\n", list = "#40=IFCPROPERTYENUMERATION('Serials',(IFCLABEL('one'),IFCLABEL('two')),$);\n";
  for (const [way, rels] of WAYS) {
    const t = await openText(file('IFC4', rels + list).replace(/#16=.*\n/, picked)), was = dec(t.ed.save());
    let said = null;
    try { own(t, [{ op: 'put', guid: GA, set: 'Handover', prop: 'Serial', type: 'IFCTEXT', value: 'three' }]); } catch (e) { said = e.key; }
    ok(said === 'ifcedit.err.single_value' && dec(t.ed.save()) === was && !t.ed.changes.length, way + ': refused, and the file is as it was', said);
    own(t, [{ op: 'put', guid: GA, set: 'Handover', prop: 'Installer', type: 'IFCTEXT', value: 'Ben' }]);
    const now = await both(t, way + ', another field of it');
    ok(now.A.Handover.Serial === now.B.Handover.Serial && now.B.Handover.Installer === 'Ana' && now.A.Handover.Installer === 'Ben', way + ': and it stays in the copy made for another field', now);
  }
});

await section('a second set of the name, made by an earlier version', async () => {
  const more = NAMED + "#40=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53OB0',$,'Handover',$,(#42,#43));\n#42=IFCPROPERTYSINGLEVALUE('Installer',$,IFCTEXT('typed'),$);\n#43=IFCPROPERTYSINGLEVALUE('Serial',$,IFCTEXT(''),$);\n" + rel(41, 'B1', '#7', '#40')
    + "#50=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53OB2',$,'CadCraft_Tags',$,(#52));\n#52=IFCPROPERTYSINGLEVALUE('Finish',$,IFCLABEL('typed'),$);\n" + rel(51, 'B3', '#7', '#50');
  const t = await openText(file('IFC4', more));
  reads(t, 7, 'Handover', 'Installer', 'typed', 'the value typed then is still the one shown');
  reads(t, 7, 'Handover', 'Serial', 'n1', 'and the file’s where that one is empty');
  ok(same(holders(t), { A: { Installer: 'typed', Serial: 'n1' }, B: START.Handover }), 'the block says the same', holders(t));
  own(t, [{ op: 'put', guid: GA, set: 'Handover', prop: 'Installer', type: 'IFCTEXT', value: 'again' }, { op: 'put', guid: GA, set: 'Handover', prop: 'Serial', type: 'IFCTEXT', value: 'n2' }]);
  ok(same(holders(t), { A: { Installer: 'again', Serial: 'n2' }, B: START.Handover }), 'an edit shows', holders(t));
  own(t, [{ op: 'drop', guid: GA, set: 'Handover' }]);
  t.ed.modelChange(saveDefsOp(DEFS));
  t.ed.modelChange(tagOp([GA], { Finish: null }));
  const now = await both(t, 'taken off and cleared');
  ok(same(now.A, { Pset_DoorCommon: START.Pset_DoorCommon }) && same(now.B, START), 'the set taken off and the tag cleared are gone from that door, in both sets', now);
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
