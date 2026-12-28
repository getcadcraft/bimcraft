/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1587's sample (tmp/shots/hydronic/hydronic.ifc) for browser-hydronic.mjs: three rooms with a radiator each, a boiler and a pump on flow and return pipes, a fan coil
 *  on a chiller, a stray pipe with no leg and a cold water pipe.   node tools/bimcraft-test/make-hydronic.mjs */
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
const NM = await import(APP + '/new-model.js'), OPS = await import(APP + '/model-ops.js'), M = await import(APP + '/mep-model.js'), E = await import(APP + '/mep/equipment.js'),
  C = await import(APP + '/mep-calc.js'), { ModelWriter } = await import(APP + '/model-write.js'), { readPorts } = await import(APP + '/mep/ports.js');
const RD = await import(APP + '/room-draw.js');
await import(APP + '/mep/equip-more.js'); await import(APP + '/mep/hvac.js');
const eng = await IfcModel.create(WebIFC, null);
await eng.load(new TextEncoder().encode(NM.newBuilding({ name: 'Hydronic', levels: NM.stackLevels(1, 3000, () => 'Level 1'), fileName: 'hydronic.ifc', now: new Date('2026-12-24T12:00:00Z') })));
const ed = new IfcEditor(WebIFC, eng), w = () => new ModelWriter(WebIFC, ed.api, ed.mid), go = (op) => ed.modelChange(op, { label: 'x' });
const lvl = OPS.snapshotModel(ed).levels[0].guid;
for (const [x0, x1] of [[0, 4000], [4400, 8400], [8800, 14800]]) go(RD.drawRoom({ storey: lvl, points: [[x0, 0], [x1, 0], [x1, 4000], [x0, 4000]], typeKey: 'ext-2x6' }));
go(E.placeEquipment({ storey: lvl, kind: 'boiler', values: {}, x: -1800, y: 1500, tag: 'B-1' }));
go(E.placeEquipment({ storey: lvl, kind: 'pump', values: { system: 'hhw', size: '1' }, x: -800, y: 2500, z: 1300, tag: 'P-1' }));
for (const [i, x] of [[1, 2000], [2, 6400], [3, 12800]]) go(E.placeEquipment({ storey: lvl, kind: 'radiator', values: {}, x, y: 60, z: 150, tag: 'R-' + i }));
go(E.placeEquipment({ storey: lvl, kind: 'chiller-air', values: { capacity: '100' }, x: 18000, y: 2000, tag: 'CH-1' }));
go(E.placeEquipment({ storey: lvl, kind: 'fancoil', values: {}, x: 11000, y: 2500, z: 2400, tag: 'FC-1' }));
const eqs = E.readEquipment(w());
const port = (tag, name) => { const e = eqs.find((x) => x.tag === tag); const p = readPorts(w()).find((p) => p.owner === e.id && (p.portName || p.name) === name); if (!p) throw new Error(tag + ' ' + name); return p.at; };
const pipe = (system, leg, points) => go(M.placeRun({ storey: lvl, kind: 'pipe', system, mat: 'steel', cls: '40', size: '1/2', points, slope: 0, ...(leg ? { leg } : {}) }));
const bs = port('B-1', 'supply'), br = port('B-1', 'return'), pin = port('P-1', 'in'), pout = port('P-1', 'out');
const f = [1, 2, 3].map((i) => port('R-' + i, 'flow')), r = [1, 2, 3].map((i) => port('R-' + i, 'return'));
pipe('hhw', '', [bs, [bs[0], pin[1], bs[2]], [pin[0], pin[1], bs[2]], pin]);
pipe('hhw', '', [pout, [pout[0], 1000, pout[2]], [pout[0], 1000, 2700], [f[2][0], 1000, 2700]]);
for (const p of f) pipe('hhw', '', [[p[0], 1000, 2700], [p[0], p[1], 2700], p]);
pipe('hhw', '', [br, [br[0], 1400, br[2]], [br[0], 1400, 2550], [r[2][0], 1400, 2550]]);
for (const p of r) pipe('hhw', '', [[p[0], 1400, 2550], [p[0], p[1], 2550], p]);
pipe('hhw', '', [[2000, 3500, 900], [3500, 3500, 900]]);   // a stray pipe: nothing reaches it
const cs = port('CH-1', 'chw-out'), cr = port('CH-1', 'chw-in'), fi = port('FC-1', 'coil-in'), fo = port('FC-1', 'coil-out');
pipe('chw', 'flow', [cs, [16500, cs[1], cs[2]], [16500, cs[1], fi[2]], [fi[0], cs[1], fi[2]], [fi[0], fi[1], fi[2]]]);
pipe('chw', 'return', [cr, [16200, cr[1], cr[2]], [16200, cr[1], fo[2] + 150], [fo[0], cr[1], fo[2] + 150], [fo[0], fo[1], fo[2] + 150], [fo[0], fo[1], fo[2]]]);
go(M.placeRun({ storey: lvl, kind: 'pipe', system: 'cw', mat: 'copper', cls: 'L', size: '1/2', points: [[0, 6000, 2400], [6000, 6000, 2400]], slope: 0 }));
const HM = await import(APP + '/mep/hydronic-model.js'), EB = await import(APP + '/energy-bim.js');
const rooms = [{ name: 'A', x0: 0, x1: 4200 }, { name: 'B', x0: 4200, x1: 8600 }, { name: 'C', x0: 8600, x1: 15000 }].map((q) => ({ guid: q.name, name: q.name, heatW: 1000, coolW: 1500, has: (p) => p[0] >= q.x0 && p[0] < q.x1 }));
for (const system of ['hhw', 'chw']) { const res = HM.calcHydronic(w(), { system, rooms, names: (k) => k }); console.log(system, res.ok, res.key || '', res.circuits.map((c) => c.name + ' ' + c.totalKpa.toFixed(2) + (c.index ? '*' : '')), res.undecided.map((u) => u.why), res.notes.map((n) => n.key), res.pipes.length); }
fs.mkdirSync(ROOT + '/tmp/shots/hydronic', { recursive: true });
fs.writeFileSync(ROOT + '/tmp/shots/hydronic/hydronic.ifc', ed.save());
console.log('wrote');
