/* SPDX-License-Identifier: Apache-2.0 */
/**
 * outline-reshape-test.mjs — MW.1181: the arc edge (outline-arc.js: three clicks to pieces, the chord tolerance) and what the outline
 * grips do to a ceiling by outline, a roof plane, a shaft and a vertical opening (outline-reshape.js). DOM-free, on real IFC models:
 *   node bin/test-bimcraft.mjs --outline-reshape
 */
import fs from 'node:fs';
import path from 'node:path';

export async function outlineReshapeMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else { bad++; console.log('  FAIL ' + label + (detail !== '' ? ' (' + JSON.stringify(detail).slice(0, 300) + ')' : '')); } };
  const near = (a, b, e = 0.5) => Math.abs(a - b) <= e;
  const imp = (f) => import(path.join(APP, f));
  const { arcPieces } = await imp('outline-arc.js');
  const R = await imp('outline-reshape.js');
  const OPS = await imp('model-ops.js'), SP = await imp('spaces-ops.js'), MS = await imp('model-slabs.js'), RP = await imp('res-roofplane.js'), SO = await imp('slab-openings.js');
  const PIN = await imp('pin-core.js'), { ModelWriter } = await imp('model-write.js'), N = await imp('new-model.js'), I18 = await imp('i18n.js'), { IfcEditor } = await imp('ifc-edit.js');
  I18.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });

  // ---- the arc: a half circle of radius 1000 from (1000,0) over (0,1000) to (-1000,0) ----
  let a = arcPieces([1000, 0], [0, 1000], [-1000, 0]);
  ok(!a.error && near(a.radius, 1000, 1e-6) && a.points.length === 24, 'half circle r 1000: 180 / 7.5 = 24 pieces (the angle gives more than the 5 mm rule)', a);
  ok(a.points.at(-1)[0] === -1000 && a.points.every((p) => near(Math.hypot(p[0], p[1]), 1000, 1e-6) && p[1] >= -1e-6), 'the pieces lie on the arc, on the side of the passing point, ending on the end click');
  a = arcPieces([1000, 0], [0, -1000], [-1000, 0]);
  ok(a.points.every((p) => p[1] <= 1e-6), 'the passing point below: the arc goes below');
  // radius 20 m: a piece may turn 2 acos(1 - 5/20000) = 2.5624 degrees: 180 / 2.5624 = 70.2 -> 71 pieces
  a = arcPieces([20000, 0], [0, 20000], [-20000, 0]);
  const sag = (p, q, r) => r - Math.hypot((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  ok(a.points.length === 71 && sag([20000, 0], a.points[0], 20000) <= 5.0001, 'r 20 m: the 5 mm chord rule gives 71 pieces', [a.points.length, sag([20000, 0], a.points[0], 20000)]);
  ok(arcPieces([200000, 0], [0, 200000], [-200000, 0]).points.length === 96, 'never more than 96 pieces');
  // more than half a circle: from (1000,0) over (-1000,0) to (0,-1000) is 270 degrees -> 36 pieces
  ok(arcPieces([1000, 0], [-1000, 0], [0, -1000]).points.length === 36, 'a three-quarter arc: 36 pieces');
  ok(arcPieces([0, 0], [500, 0], [1000, 0]).error && arcPieces([0, 0], [500, 0.5], [1000, 0]).error && arcPieces([0, 0], [0, 0], [1000, 0]).error && arcPieces([0, 0], [5, 5], [0, 0]).error, 'a straight "arc" is refused (in line, within 1 mm, the same point twice)');
  // far from the origin the maths keeps its precision
  a = arcPieces([5e8 + 1000, 0], [5e8, 1000], [5e8 - 1000, 0]);
  ok(near(a.radius, 1000, 1e-3) && a.points.length === 24, 'the same arc 500 km from the origin', a.radius);

  // ---- the ops ----
  const boot = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };
  const ed = await boot(new TextEncoder().encode(N.newBuilding({ name: 'O', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'a.ifc', now: new Date('2026-12-23T00:00:00Z') })));
  const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const snap = () => OPS.snapshotModel(ed);
  const lv = () => snap().levels;
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const refused = (op) => { try { ed.modelChange(op); return null; } catch (e) { return e.key || String(e.message); } };
  const area = (p) => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - q[1] * r[0]; }, 0) / 2);

  console.log('== a ceiling by outline keeps its height, thickness and grid');
  ed.modelChange(OPS.placeCeiling({ storey: lv()[0].guid, mode: 'outline', points: rect(0, 0, 4000, 3000), height: 2500, thickness: 20 }));
  const ce = () => snap().derived.ceilings[0];
  ed.modelChange(OPS.changeDerived([ce().guid], { pattern: '600x600' }));
  ed.modelChange(R.reshapeCeiling(ce().guid, rect(0, 0, 5000, 3000)));
  let c = ce();
  ok(near(area(c.points), 15e6) && near(c.height, 2500) && near(c.thickness, 20) && c.pattern === '600x600' && c.mode === 'outline', 'reshaped: 15 m2, height 2500, thickness 20, grid kept', c);
  ed.undo();
  ok(near(area(ce().points), 12e6), 'one undo takes it back');
  ok(R.ceilingProblem([[0, 0], [4000, 3000], [4000, 0], [0, 3000]], rect(0, 0, 4000, 3000)) === 'model.err.ol.shape' && R.ceilingProblem(rect(0, 0, 100, 100), rect(0, 0, 4000, 3000)) === 'model.err.ol.small', 'crossing and too small are refused');

  console.log('== a roof plane keeps its pitch, eave height and eave');
  ed.modelChange(RP.placeRoofPlane({ level: lv()[0].guid, points: rect(0, 0, 6000, 3000), pitch: 20, base: 3000 }));
  const rp = () => RP.readRoofPlanes(W())[0];
  ed.modelChange(R.reshapeRoofPlane(rp().guid, rect(0, 0, 6000, 4000)));
  let p = rp();
  ok(near(p.pitch, 20, 1e-3) && near(p.base, 3000) && near(area(p.points), 24e6) && near(RP.planeZ(p, [3000, 4000]), 3000 + 4000 * Math.tan(20 * Math.PI / 180), 1), 'pitch 20, base 3000, the slope worked out over the new depth', p);
  const five = [[0, 0], [6000, 0], [6000, 4000], [3000, 5000], [0, 4000]];
  ok(JSON.stringify(R.removeRoofCorner(five, 0)) === JSON.stringify([[0, 4000], [6000, 0], [6000, 4000], [3000, 5000]]) && R.removeRoofCorner(five, 3).length === 4 && R.removeRoofCorner([[0, 0], [1, 0], [1, 1]], 0) === null, 'taking corner 0 away keeps the eave side first; never under three');
  ok(R.roofProblem(five, p) === null, 'a plain plane takes any outline');
  ed.modelChange(RP.changeRoofPlane(p.guid, { glazed: {} }));
  p = rp();
  ok(p.glazed && R.roofProblem(rect(0, 0, 7000, 4000), p) === null && R.roofProblem(five, p) === 'res.err.glazedrect', 'a glazed plane stays a rectangle');
  ok(refused(R.reshapeRoofPlane(p.guid, five)) === 'res.err.glazedrect' && rp().points.length === 4, 'and the op refuses with nothing changed');

  console.log('== a shaft reshaped is cut again in the same step');
  ed.modelChange(SP.placeShaft({ kind: 'shaft', storey: lv()[0].guid, points: rect(1000, 1000, 2000, 2000), base: lv()[0].guid, top: lv()[1].guid, baseOffset: 0, topOffset: 3000 }));
  const sh = () => SO.readShafts(W())[0];
  const taken = () => sh().openings.reduce((s, o) => s + o.area, 0);
  const n0 = sh().openings.length, a0 = taken();
  ok(n0 >= 1 && near(a0, n0 * 1e6, 10), 'the shaft cuts the ceiling (1 m2)', [n0, a0]);
  ed.modelChange(R.reshapeShaft(sh().guid, rect(1000, 1000, 3000, 2000)));
  ok(sh().openings.length === n0 && near(taken(), n0 * 2e6, 10), 'recut to 2 m2', taken());
  ed.undo();
  ok(near(taken(), a0, 10), 'one undo takes outline and cuts back', taken());
  ok(R.shaftProblem([[0, 0], [10, 10], [10, 0], [0, 10]], sh().points) !== null, 'a crossing shaft outline is refused');

  console.log('== a vertical opening');
  ed.modelChange(SP.placeShaft({ kind: 'vertical', storey: lv()[0].guid, points: rect(3000, 500, 3500, 1000), host: ce().guid }));
  const vo = () => SO.readShafts(W()).find((s) => s.kind === 'vertical');
  ed.modelChange(R.reshapeShaft(vo().guid, rect(3000, 500, 3900, 1000)));
  ok(near(vo().openings.reduce((s, o) => s + o.area, 0), 900 * 500, 10), 'the opening is cut to its new outline', vo().openings);

  console.log('== MW.1642: drawing a placed outline again');
  const RD = await imp('outline-redraw.js'), { outlineSketch } = await imp('outline-sketch.js');
  const eave = rect(1000, 1000, 5000, 3000);
  ok(RD.eaveKept(rect(1000, 1000, 6000, 3500), eave), 'a bigger rectangle drawn from the eave keeps the eave');
  ok(!RD.eaveKept([[5000, 3000], [1000, 3000], [1000, 1000], [5000, 1000]], eave), 'started on the far side: refused');
  ok(!RD.eaveKept([[5000, 1000], [5000, 3000], [1000, 3000], [1000, 1000]], eave), 'started on a side edge: refused');
  ok(!RD.eaveKept([[1000, 1000], [3000, 1000], [3000, 500], [5000, 500], [5000, 3000], [1000, 3000]], eave), 'a corner below the first edge: refused');
  ok(RD.eaveKept([[1000, 1000], [5000, 1400], [5000, 3000], [1000, 3000]], eave), 'a skewed eave under 45 degrees is allowed');
  const turned = RD.eaveFirst([[6000, 3500], [1000, 3500], [1000, 1000], [6000, 1000]], eave);
  ok(turned[0][1] === 1000 && turned[1][1] === 1000 && RD.eaveKept(turned, eave), 'a rectangle clicked from the top starts at the eave side', turned);
  ok(RD.word('model.redraw.eave').includes('eave'), 'the words are there in English');
  const said = [], fake = { S: { data: { walls: [] }, level: 1 }, t: (k) => k, host: { status: (m) => said.push(m) }, drawOverlay() {}, pv: () => ({ pxToMm: (n) => n }), root: { querySelector: () => null } };
  let refuseIt = 'no, not that';
  const state = {}, sk = outlineSketch({ api: () => fake, state, done() {}, rule: () => refuseIt });
  for (const q of rect(0, 0, 3000, 2000)) sk.click(q, q);
  ok(sk.take() === null && state.pts.length === 4 && state.items.length === 4 && said.at(-1) === refuseIt, 'a refused outline is said and the sketch is kept', [state.pts, said]);
  refuseIt = null;
  ok(sk.take()?.length === 4 && state.items.length === 0, 'once it passes, it is taken');

  console.log('== pinned elements refuse');
  const pin = (guid) => ed.modelChange((e) => new ModelWriter(e.W, e.api, e.mid).run((w) => { const id = w.productByGuid(guid) ?? w.byGuid(guid); w.upsertPset(id, PIN.PIN_PSET || 'CadCraft_Pin', [['Pinned', 'IFCBOOLEAN', true]]); return { id, ids: [id] }; }));
  pin(ce().guid); pin(rp().guid);
  ok(refused(R.reshapeCeiling(ce().guid, rect(0, 0, 4500, 3000))) === 'model.pin.err', 'a pinned ceiling');
  ok(refused(R.reshapeRoofPlane(rp().guid, rect(0, 0, 6500, 4000))) === 'model.pin.err', 'a pinned roof plane');

  console.log(`outline reshape: ${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}
