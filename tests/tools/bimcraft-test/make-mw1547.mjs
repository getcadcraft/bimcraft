/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1547's sample (tmp/shots/mw1547/mw1547.ifc) for browser-mw1547.mjs. Level 1: Office (supply 50, return 50), Corridor (supply 30), Toilet A (exhaust 25,
 *  return 20). Level 2: Toilet B (exhaust 25), Toilet C (supply 40, exhaust 25), Toilet D (supply 26, exhaust 25). All L/s, made-up.
 *    node tools/bimcraft-test/make-mw1547.mjs */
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
const E = await import(APP + '/mep/equipment.js'), C = await import(APP + '/mep-calc.js'), { nameRoom } = await import(APP + '/spaces-ops.js');
const VM = await import(APP + '/ventilation-model.js');
const eng = await IfcModel.create(WebIFC, null);
await eng.load(new TextEncoder().encode(NM.newBuilding({ name: 'Exhaust', levels: NM.stackLevels(2, 3000, (n) => 'Level ' + n), fileName: 'mw1547.ifc', now: new Date('2026-12-24T12:00:00Z') })));
const ed = new IfcEditor(WebIFC, eng), go = (op) => ed.modelChange(op, { label: 'x' }), w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const levels = OPS.snapshotModel(ed).levels.slice(0, 2);
for (const lv of levels) {
  const segs = [[[0, 0], [12000, 0]], [[12000, 0], [12000, 4000]], [[12000, 4000], [0, 4000]], [[0, 4000], [0, 0]], [[4000, 0], [4000, 4000]], [[8000, 0], [8000, 4000]]].map(([a, b]) => ({ a, b }));
  go(OPS.drawWalls({ storey: lv.guid, segs, typeKey: 'ext-2x6' }));
}
const NAMES = [['Office', 'Corridor', 'Toilet A'], ['Toilet B', 'Toilet C', 'Toilet D']];
let rooms = VM.readRooms(w());
const nth = (lv) => rooms.filter((r) => r.level === rooms.map((x) => x.level).filter((v, i, a) => a.indexOf(v) === i)[lv]).sort((a, b) => a.poly[0][0] + a.poly[2][0] - b.poly[0][0] - b.poly[2][0]);
for (const l of [0, 1]) for (const [k, r] of nth(l).entries()) go(nameRoom(w().guidOf(r.space), { name: NAMES[l][k] }));
const put = (lv, room, dx, system, lps, name) => {
  const d = go(E.placeEquipment({ storey: levels[lv].guid, kind: system === 'supply' ? 'diffuser' : 'grille', values: system === 'supply' ? { neck: 200, face: 600, system } : { faceW: 300, faceH: 300, neckW: 200, neckH: 200, system }, x: room * 4000 + dx, y: 2000, z: 2525, rot: 0, tag: name, name }));
  go(C.setLoad([...d.made.keys()][0], { airflowLps: lps }));
};
put(0, 0, 1000, 'supply', 50, 'S-office'); put(0, 0, 2500, 'return', 50, 'R-office'); put(0, 1, 2000, 'supply', 30, 'S-corr');
put(0, 2, 1000, 'exhaust', 25, 'E-A'); put(0, 2, 2500, 'return', 20, 'R-A');
put(1, 0, 2000, 'exhaust', 25, 'E-B');
put(1, 1, 1000, 'supply', 40, 'S-C'); put(1, 1, 2500, 'exhaust', 25, 'E-C');
put(1, 2, 1000, 'supply', 26, 'S-D'); put(1, 2, 2500, 'exhaust', 25, 'E-D');
const v = VM.ventilation(w(), VM.readSettings(w()));
console.log(JSON.stringify(v.rows.map((r) => [r.name, r.levelName, r.supplyLps, r.returnLps, r.exhaustLps, r.balance, r.findings.join()])));
console.log(VM.problemsOf(v, (k, x) => k + (x ? JSON.stringify(x) : ''), false).filter((p) => p.guids).map((p) => p.text));
fs.mkdirSync(ROOT + '/tmp/shots/mw1547', { recursive: true });
fs.writeFileSync(ROOT + '/tmp/shots/mw1547/mw1547.ifc', ed.save());
console.log('wrote');
