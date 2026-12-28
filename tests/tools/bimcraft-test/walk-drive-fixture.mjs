#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * walk-drive-fixture.mjs (MW.1600): a small site for the drive tests, made with the app's own placing: a floor, three of our
 * library cars (facing +x), a wall ahead of the first, a 10 % ramp ahead of the second, a placed person ahead of the third.
 *   node tools/bimcraft-test/walk-drive-fixture.mjs out.ifc
 *   import { siteIfc, SITE } from './walk-drive-fixture.mjs'   →  await siteIfc() = the bytes (run in its own process: it maps imports)
 */
import { register } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
export const SITE = { carA: [0, 0], wallX: 12000, carB: [0, -14000], ramp: [8000, 18000], carC: [0, 12000], person: [11000, 12000] };

export async function siteIfc() {
  const V = (n, f) => pathToFileURL(path.join(ROOT, 'public_html/assets/vendor', n, 'current', f)).href;
  register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) {
    const m = ${JSON.stringify({ 'manifold-3d': V('manifold-3d', 'manifold.js'), proj4: V('proj4', 'proj4.esm.min.js'), three: V('three', 'three.module.js'), delaunator: V('delaunator', 'index.js'), 'robust-predicates': V('robust-predicates', 'index.js') })};
    return m[s] ? { url: m[s], shortCircuit: true } : next(s, c);
  }`), import.meta.url);
  const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
  (await load('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
  const WebIFC = await load('ifc/api.js'), { IfcModel } = await load('ifc-model.js'), { IfcEditor } = await load('ifc-edit.js');
  const N = await load('new-model.js'), OPS = await load('model-ops.js'), { ModelWriter } = await load('model-write.js');
  const E = await import(path.join(ROOT, 'lib/entourage/entourage.js'));
  const w0 = console.warn, l0 = console.log;
  console.warn = () => {}; console.log = () => {};
  try {
    const text = N.newBuilding({ name: 'Drive test', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'drive.ifc', now: new Date('2026-12-25T00:00:00Z') });
    const engine = await IfcModel.create(WebIFC, null);
    await engine.load(new TextEncoder().encode(text));
    const ed = new IfcEditor(WebIFC, engine);
    const storey = new ModelWriter(ed.W, ed.api, ed.mid).byGuid(OPS.snapshotModel(ed).levels[0].guid);
    let n = 0;
    const place = (item, x, y) => { n++; ed.placeItem({ ...item, uuid: 'e0000000-0000-4000-8000-0000000000' + String(10 + n), version: 1 }, { storey, x, y, rot: 0, sha256: 's' + n }); };
    const lib = (slug) => E.libraryItem(E.entourage().find((e) => e.slug === slug));
    // a plain solid: eight corners (bottom four, top four, anticlockwise)
    const solid = (name, p) => ({ ...lib('rock-small'), name, category: 'site/landscape', source_attrs: {}, plan: { layers: [], entities: [] },
      body: { type: 'mesh', positions: p.flat(), indices: [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].flat() } });
    const box = (name, x0, y0, z0, x1, y1, z1) => solid(name, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
    place(box('Yard slab', -20000, -30000, -200, 40000, 30000, 0), 0, 0);
    place(box('Yard wall', 0, -3000, 0, 200, 3000, 2500), SITE.wallX, 0);
    const [r0, r1] = SITE.ramp;
    place(solid('Yard ramp', [[0, -2000, -1], [r1 - r0, -2000, -1], [r1 - r0, 2000, -1], [0, 2000, -1], [0, -2000, 0], [r1 - r0, -2000, (r1 - r0) / 10], [r1 - r0, 2000, (r1 - r0) / 10], [0, 2000, 0]]), r0, SITE.carB[1]);
    place(box('Yard deck', 0, -2000, 0, 8000, 2000, (r1 - r0) / 10), r1, SITE.carB[1]);
    for (const at of [SITE.carA, SITE.carB, SITE.carC]) place(lib('car-sedan'), at[0], at[1]);
    place(lib('person-standing'), SITE.person[0], SITE.person[1]);
    return ed.save();
  } finally { console.warn = w0; console.log = l0; }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] || path.join(ROOT, 'tmp/walk-drive-site.ifc');
  fs.writeFileSync(out, await siteIfc());
  console.log('wrote ' + out);
}
