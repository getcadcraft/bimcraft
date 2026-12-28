#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * save-left-out-test.mjs — what Save as IFC does not carry (ifc-save-left-out.js).
 *   node tools/bimcraft-test/save-left-out-test.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === 'manifold-3d') return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)}, shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const { ModelWriter } = await imp('model-write.js');
const OPS = await imp('model-ops.js');
const SP = await imp('spaces-ops.js');
const N = await imp('new-model.js');

let pass = 0, fail = 0;
const ok = (c, m, detail = '') => { if (c) pass++; else { fail++; console.log('  FAIL ' + m + (detail ? ' (' + detail + ')' : '')); } };
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
const dec = (b) => new TextDecoder().decode(b);
const enc = (s) => new TextEncoder().encode(s);
async function open(bytes) {
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(bytes);
  return new IfcEditor(WebIFC, eng);
}
const building = (name) => enc(N.newBuilding({ name, levels: N.stackLevels(3, 3000, (i) => 'Level ' + (i + 1)), fileName: 'x.ifc', now: new Date('2026-12-17T12:00:00Z') }));
const ring = (pts) => pts.map((p, i) => ({ a: p, b: pts[(i + 1) % pts.length] }));

const { notCarried, textOf } = await imp('ifc-save-left-out.js');
const { addLink } = await imp('model-links.js');
const V = await imp('views-model.js');
const { writeViewsOp } = await imp('views-bim.js');
const { saveSetupsOp } = await imp('schedule-layouts.js');
const by = (rows) => Object.fromEntries(rows.map((r) => [r.group + ':' + r.id, r.failed ? 'failed' : r.count]));
const run = (ed, ctx) => notCarried(ed.api, ed.mid, ed.W, ctx);

console.log('== a new, empty building');
const empty = await open(enc(N.newBuilding({ name: 'Empty', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'e.ifc', now: new Date('2026-12-17T12:00:00Z'), sheet: { number: 'A-101', title: 'Plan' } })));
ok(run(empty).length === 0, 'nothing is listed (the starter sheet of an empty building is not)', JSON.stringify(run(empty)));
ok(run(empty, { mapLayers: () => 0, clouds: () => 0, issues: () => 0 }).length === 0, 'zero counts are left out');

const SC = await imp('view-schemes.js');
empty.modelChange(SC.addReadyMade());
ok(run(empty).length === 0, 'the two ready-made browser schemes a new project is given are not listed', JSON.stringify(run(empty)));
const shell = (rows) => OPS.op((w) => { const pj = (w.api.GetLineIDsWithType(w.mid, w.W.IFCPROJECT)).get(0); w.upsertPset(pj, 'CadCraft_Shell', rows); return { id: pj, ids: [] }; });
empty.modelChange(shell([['DocInfo', 'IFCTEXT', '{}']]));
ok(run(empty).length === 0, 'the drawing details a new building starts with are not listed', JSON.stringify(run(empty)));
empty.modelChange(saveSetupsOp([{ id: 'doors-a', name: 'Doors', source: 'doors', layout: {}, props: [] }]));
ok(by(run(empty))['own:schedules'] === 1, 'a saved schedule set-up alone is counted', JSON.stringify(run(empty)));

console.log('== a house with each kind');
const h = await open(building('House'));
const LV = OPS.snapshotModel(h).levels;
h.modelChange(OPS.drawWalls({ storey: LV[0].guid, segs: ring([[0, 0], [6000, 0], [6000, 4000], [0, 4000]]), height: 3000 }));
h.modelChange(addLink({ name: 'garage.ifc', location: 'garage.ifc' }));
h.modelChange(V.saveSheet({ number: 'A-101', title: 'Plans', paper: 'A1', views: [{ kind: 'plan', ref: LV[0].guid, x: 200, y: 150, ratio: 100 }, { kind: 'schedule', ref: 'doors', x: 500, y: 150, ratio: 0 }] }));
h.modelChange(V.saveSheet({ number: 'A-102', title: 'Elevations', paper: 'A1', views: [{ kind: 'elevation', ref: 'north', x: 200, y: 150, ratio: 100 }] }));
h.modelChange(writeViewsOp({ views: [{ name: 'Front', pos: [0, -10, 2], dir: [0, 1, 0], fov: 45 }], walks: [] }));
h.modelChange(V.saveTemplate({ name: 'Working', cut: 1200, top: 0, bottom: 0, depth: 50, hidden: [], scale: 100 }));
const before = h.save();
const ctx = { mapLayers: () => 1, clouds: () => 1, issues: () => 2, siteRoads: () => 0 };
const rows = run(h, ctx), got = by(rows);
ok(got['absent:links'] === 1 && got['absent:maps'] === 1 && got['absent:clouds'] === 1 && got['absent:issues'] === 2, 'not in the file: links, maps, point clouds, issues', JSON.stringify(got));
ok(!('absent:roads' in got) && !('absent:pictures.outside' in got), 'zero lines are left out', JSON.stringify(got));
ok(got['own:sheets'] === 2 && got['own:schedules'] === 1 && got['own:views.saved'] === 1 && got['own:views.settings'] === 1, 'CadCraft data: sheets, schedule, saved view, template', JSON.stringify(got));
ok(got['own:elements'] === 5 && got['own:settings'] === 1, 'CadCraft data: the four walls and their room; the material list', JSON.stringify(got));
run(h, ctx); const again = h.save();
const body = (b) => dec(b).slice(dec(b).indexOf('DATA;'));
ok(body(before) === body(again), 'reading the list does not change the bytes saved');

h.modelChange(saveSetupsOp([{ id: 'set1', name: 'Doors', source: 'doors', layout: {}, props: [] }]));
ok(by(run(h, ctx))['own:schedules'] === 1, 'a set-up and the same schedule on a sheet count once', JSON.stringify(by(run(h, ctx))));
console.log('== a reader that fails');
const e = console.error; console.error = () => {};
const bad = run(h, { mapLayers: () => { throw new Error('broken'); }, issues: () => 3 });
console.error = e;
ok(by(bad)['absent:maps'] === 'failed' && by(bad)['absent:issues'] === 3 && by(bad)['own:sheets'] === 2, 'its line says it could not be counted, the others are counted', JSON.stringify(by(bad)));

console.log('== the plain text');
const heads = { absent: 'Not in the file', own: 'As data', notes: 'Changed for IFC 4.3', none: 'Everything in the model is written to the file.' };
const txt = textOf(rows, (r) => r.id + ' ' + r.count, heads, ['a note']);
ok(txt.startsWith('Not in the file\n- links 1\n') && txt.includes('\nAs data\n- sheets 2\n') && txt.endsWith('Changed for IFC 4.3\n- a note\n'), 'headings, lines, notes', txt);
ok(textOf([], String, heads) === heads.none + '\n', 'an empty list says so');

console.log(`${fail ? 'FAIL' : 'ok'}  save-left-out: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
