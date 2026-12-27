#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-typed-refs.mjs — lines named inside a typed value. IFC4 lets one relation give elements several property
 * sets at once, IFCPROPERTYSETDEFINITIONSET((#10,#11)). Writing such a relation back (one of its walls deleted, say) must
 * keep the references: app/ifc/api.js put the text '[object Object]' in their place, and the sets were lost on save.
 *   node bin/test-bimcraft-typed-refs.mjs [--verbose]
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

let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra === undefined ? '' : '  → ' + JSON.stringify(extra).slice(0, 400))); } };
const section = async (title, fn) => { console.log('== ' + title); try { await fn(); } catch (e) { ok(false, title + ' stopped', String(e?.stack || e).split('\n').slice(0, 3).join(' | ')); } };

/** Two walls in one storey; #20 gives both of them the sets #10 and #11 through one named set. */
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
#20=IFCRELDEFINESBYPROPERTIES('0YvCtVUKr0kugbFTf53O98',$,$,$,(#7,#8),IFCPROPERTYSETDEFINITIONSET((#10,#11)));
ENDSEC;
END-ISO-10303-21;
`;
const enc = (s) => new TextEncoder().encode(s), dec = (b) => new TextDecoder().decode(b);
const lineOf = (step, id) => (step.match(new RegExp('^#' + id + '=.*;', 'm')) || [''])[0].replace(/\s+/g, '');
const NAMED = 'IFCPROPERTYSETDEFINITIONSET((#10,#11))';

for (const schema of ['IFC4', 'IFC4X3_ADD2']) {
  const open = () => { const api = new WebIFC.IfcAPI(); return [api, api.OpenModel(enc(file(schema)))]; };

  await section(schema + ': a relation to a named set of property sets, written back', () => {
    let [api, mid] = open();
    const before = lineOf(dec(api.SaveModel(mid)), 20);
    ok(before.includes(NAMED), 'the file is read as it was written', before);
    api.WriteLine(mid, api.GetLine(mid, 20, false));
    ok(lineOf(dec(api.SaveModel(mid)), 20) === before, 'written back unchanged, the line is the same', lineOf(dec(api.SaveModel(mid)), 20));

    [api, mid] = open();
    const l = api.GetLine(mid, 20, false);
    l.RelatedObjects = l.RelatedObjects.filter((h) => h.value !== 7);
    api.WriteLine(mid, l);
    const step = dec(api.SaveModel(mid)), out = lineOf(step, 20);
    ok(out.includes('(#8),' + NAMED), 'one wall taken out: the other keeps both sets', out);
    ok(!step.includes('[object'), 'no object is written as text');
    const again = new WebIFC.IfcAPI(), m2 = again.OpenModel(enc(step));
    const refs = again.GetLine(m2, 20, false).RelatingPropertyDefinition.value.map((r) => again.GetLine(m2, r.ref ?? r.value, false)?.Name?.value);
    ok(refs.join() === 'Pset_WallCommon,Pset_Condition', 'the saved file opens again with both sets', refs);
  });

  await section(schema + ': a named set made from handles', () => {
    const [api, mid] = open();
    const l = api.GetLine(mid, 20, false);
    l.RelatingPropertyDefinition = api.CreateIfcType(mid, WebIFC.IFCPROPERTYSETDEFINITIONSET, [new WebIFC.Handle(11), new WebIFC.Handle(10)]);
    api.WriteLine(mid, l);
    ok(lineOf(dec(api.SaveModel(mid)), 20).includes('IFCPROPERTYSETDEFINITIONSET((#11,#10))'), 'CreateIfcType with handles', lineOf(dec(api.SaveModel(mid)), 20));
    l.RelatingPropertyDefinition = { type: 1, name: 'IFCPROPERTYSETDEFINITIONSET', value: [new WebIFC.Handle(10)] };
    api.WriteLine(mid, l);
    ok(lineOf(dec(api.SaveModel(mid)), 20).includes('IFCPROPERTYSETDEFINITIONSET((#10))'), 'a value holding handles', lineOf(dec(api.SaveModel(mid)), 20));
  });

  const editor = async () => {
    const log = console.log, warn = console.warn;
    console.log = console.warn = () => {};   // the engine's load report
    try { const engine = await IfcModel.create(WebIFC, null); await engine.load(enc(file(schema))); return new IfcEditor(WebIFC, engine); } finally { console.log = log; console.warn = warn; }
  };
  const deleted = (step, how) => {
    ok(!lineOf(step, 7), how + ': the wall is gone');
    ok(lineOf(step, 20).includes('(#8),' + NAMED), how + ': the other wall keeps both property sets', lineOf(step, 20));
    ok(!!lineOf(step, 10) && !!lineOf(step, 11) && !step.includes('[object'), how + ': the sets are still in the file, and no object is written as text');
  };

  await section(schema + ': a wall deleted in the app, then Undo and Redo', async () => {
    const ed = await editor();
    const before = lineOf(dec(ed.save()), 20);
    ed.removeElements([7]);   // what Delete calls (edit-menu-ui.js)
    deleted(dec(ed.save()), 'Delete');
    ed.undo();
    const undone = dec(ed.save());
    ok(!!lineOf(undone, 7) && lineOf(undone, 20) === before, 'Undo puts the wall and the relation back', lineOf(undone, 20));
    ed.redo();
    deleted(dec(ed.save()), 'Redo');
  });

  await section(schema + ': a wall dropped by a modelling tool', async () => {
    const ed = await editor();
    ed.modelChange(() => new ModelWriter(ed.W, ed.api, ed.mid).run((w) => { w.dropProduct(7); }));
    deleted(dec(ed.save()), 'dropProduct');
  });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
