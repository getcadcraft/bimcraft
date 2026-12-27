#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-text-types.mjs — IFC value types that are text although their names read like a number's. IFCDURATION and
 * IFCTEXTDECORATION hold "RATIO", IFCDESCRIPTIVEMEASURE holds "MEASURE": a new text such as P5Y was refused with "Use a
 * number." Real number types still refuse text.
 *   node bin/test-bimcraft-text-types.mjs [--verbose]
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
const { editOf, writeProperty } = await app('schedule-cells.js');
const { propsTable, tableToCsv, readPropsTable, planChanges } = await app('props-sheet.js');

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 300))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };

/** One wall with its own set of three texts and two numbers. */
const FILE = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION((''),'2;1');
FILE_NAME('','',(''),(''),'','','');
FILE_SCHEMA(('IFC4'));
ENDSEC;
DATA;
#1=IFCPROJECT('0YvCtVUKr0kugbFTf53O90',$,'P',$,$,$,$,(#3),#2);
#2=IFCUNITASSIGNMENT((#4));
#3=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#5,$);
#4=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#5=IFCAXIS2PLACEMENT3D(#6,$,$);
#6=IFCCARTESIANPOINT((0.,0.,0.));
#7=IFCWALL('0YvCtVUKr0kugbFTf53O91',$,'A',$,$,$,$,$,$);
#9=IFCBUILDINGSTOREY('0YvCtVUKr0kugbFTf53O93',$,'S',$,$,$,$,$,.ELEMENT.,0.);
#10=IFCPROPERTYSET('0YvCtVUKr0kugbFTf53O94',$,'Pset_Test',$,(#11,#12,#13,#14,#15));
#11=IFCPROPERTYSINGLEVALUE('ServiceLife',$,IFCDURATION('P1Y'),$);
#12=IFCPROPERTYSINGLEVALUE('Note',$,IFCDESCRIPTIVEMEASURE('about a metre'),$);
#13=IFCPROPERTYSINGLEVALUE('Decoration',$,IFCTEXTDECORATION('underline'),$);
#14=IFCPROPERTYSINGLEVALUE('Share',$,IFCPOSITIVERATIOMEASURE(0.5),$);
#15=IFCPROPERTYSINGLEVALUE('Panes',$,IFCINTEGER(2),$);
#14000=IFCRELCONTAINEDINSPATIALSTRUCTURE('0YvCtVUKr0kugbFTf53O96',$,$,$,(#7),#9);
#14001=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O98',$,$,$,(#7),#10);
ENDSEC;
END-ISO-10303-21;
`;
const GUID = '0YvCtVUKr0kugbFTf53O91';
const TEXTS = [['ServiceLife', 'IFCDURATION', 11, 'P5Y'], ['Note', 'IFCDESCRIPTIVEMEASURE', 12, 'two bricks'], ['Decoration', 'IFCTEXTDECORATION', 13, 'overline']];
const NUMBERS = [['Share', 'IFCPOSITIVERATIOMEASURE', 14, '0.75'], ['Panes', 'IFCINTEGER', 15, '3']];
const enc = (s) => new TextEncoder().encode(s), dec = (b) => new TextDecoder().decode(b);
const open = async () => {
  const log = console.log, warn = console.warn;
  console.log = console.warn = () => {};   // the engine's load report
  try { const engine = await IfcModel.create(WebIFC, null); await engine.load(enc(FILE)); return new IfcEditor(WebIFC, engine); } finally { console.log = log; console.warn = warn; }
};
const caught = (fn) => { try { return { value: fn() }; } catch (e) { return { error: String(e?.message || e) }; } };

await section('Properties panel (ifc-edit.js)', async () => {
  const ed = await open();
  for (const [name, type, propId, next] of TEXTS) {
    const r = caught(() => ed.setProperty(7, { psetId: 10, propId }, next));
    ok(r.value === true && dec(ed.save()).includes(`${type}('${next}')`), name + ': a new text is written as ' + type, r.error);
  }
  for (const [name, , propId, next] of NUMBERS) {
    ok(!!caught(() => ed.setProperty(7, { psetId: 10, propId }, 'abc')).error, name + ': text is still refused');
    ok(caught(() => ed.setProperty(7, { psetId: 10, propId }, next)).value === true, name + ': a number is still taken');
  }
});

await section('Schedule cells (schedule-cells.js)', async () => {
  for (const [name, type, , next] of TEXTS) {
    const e = editOf({ kind: 'prop', id: 7, prop: name, hint: { type } }, next);
    ok(!!e.edit && !e.error, name + ': the cell takes a text', e.error);
  }
  for (const [name, type] of NUMBERS) ok(editOf({ kind: 'prop', id: 7, prop: name, hint: { type } }, 'abc').error === 'ifcedit.err.number', name + ': the cell still refuses text');
  const ed = await open();
  for (const [name, type, , next] of TEXTS) {
    const r = caught(() => ed.modelChange(() => new ModelWriter(ed.W, ed.api, ed.mid).run((w) => { writeProperty(w, 7, { name: 'Pset_Test.' + name, value: next }); })));
    ok(!r.error && dec(ed.save()).includes(`${type}('${next}')`), name + ': written to the file as ' + type, r.error);
  }
});

await section('Properties spreadsheet (props-sheet.js)', async () => {
  const ed = await open();
  const table = propsTable(ed, [GUID]);
  const csv = tableToCsv(table);
  ok(/P1Y/.test(csv) && /about a metre/.test(csv) && /underline/.test(csv), 'the texts are exported as they are', csv.slice(-200));
  const edited = csv.replace('P1Y', 'P5Y').replace('about a metre', 'two bricks').replace('underline', 'overline');
  const plan = planChanges(ed, await readPropsTable(enc(edited), 'props.csv'));
  const s = JSON.stringify(plan);
  ok(['P5Y', 'two bricks', 'overline'].every((v) => s.includes(v)) && !/"reason":"(number|whole)"/.test(s), 'the new texts are accepted back', s.slice(0, 300));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
