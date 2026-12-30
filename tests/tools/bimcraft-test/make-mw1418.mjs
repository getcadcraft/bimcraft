/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1418's sample (tmp/shots/mw1418/mw1418.ifc): six rooms, three on each of two levels, for browser-mw1418.mjs.
 *    node tools/bimcraft-test/make-mw1418.mjs */
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
const ROOT = '/var/www/CADCRAFT/getcadcraft.com', APP = ROOT + '/public_html/assets/apps/bimcraft/dev', V = ROOT + '/public_html/assets/vendor/';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  const m = { 'manifold-3d': 'manifold-3d/current/manifold.js', proj4: 'proj4/current/proj4.esm.min.js', delaunator: 'delaunator/current/index.js', 'robust-predicates': 'robust-predicates/current/index.js' };
  return m[spec] ? { url: ${JSON.stringify(pathToFileURL(V).href)} + m[spec], shortCircuit: true } : next(spec, ctx);
}`), import.meta.url);
(await import(APP + '/i18n.js')).init({ strings: JSON.parse(fs.readFileSync(APP + '/lang/en.json', 'utf8')) });
const WebIFC = await import(APP + '/ifc/api.js').catch(() => import(ROOT + '/lib/ifc/api.js'));
const { IfcModel } = await import(APP + '/ifc-model.js'), { IfcEditor } = await import(APP + '/ifc-edit.js');
const NM = await import(APP + '/new-model.js'), OPS = await import(APP + '/model-ops.js'), { ModelWriter } = await import(APP + '/model-write.js');
const eng = await IfcModel.create(WebIFC, null);
await eng.load(new TextEncoder().encode(NM.newBuilding({ name: 'Uses', levels: NM.stackLevels(2, 3000, (n) => 'Level ' + n), fileName: 'mw1418.ifc', now: new Date('2026-12-23T12:00:00Z') })));
const ed = new IfcEditor(WebIFC, eng), go = (op) => ed.modelChange(op, { label: 'x' });
for (const lv of OPS.snapshotModel(ed).levels.slice(0, 2)) {
  const segs = [[[0, 0], [12000, 0]], [[12000, 0], [12000, 4000]], [[12000, 4000], [0, 4000]], [[0, 4000], [0, 0]], [[4000, 0], [4000, 4000]], [[8000, 0], [8000, 4000]]].map(([a, b]) => ({ a, b }));
  go(OPS.drawWalls({ storey: lv.guid, segs, typeKey: 'ext-2x6' }));
}
const { readRooms } = await import(APP + '/ventilation-model.js');
console.log(JSON.stringify(readRooms(new ModelWriter(WebIFC, ed.api, ed.mid)).map((r) => [r.name, r.levelName, r.space])));
fs.mkdirSync(ROOT + '/tmp/shots/mw1418', { recursive: true });
fs.writeFileSync(ROOT + '/tmp/shots/mw1418/mw1418.ifc', ed.save());
console.log('wrote');
