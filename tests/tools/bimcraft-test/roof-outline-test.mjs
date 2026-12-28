/* SPDX-License-Identifier: Apache-2.0 */
/**
 * roof-outline-test.mjs — MW.1654: the outline of a roof made from walls (roof-outline.js, roof-outline-ops.js), DOM-free on real IFC:
 *   node bin/test-bimcraft.mjs --roof-outline
 */
import fs from 'node:fs';
import path from 'node:path';

export async function roofOutlineMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else { bad++; console.log('  FAIL ' + label + (detail !== '' ? ' (' + JSON.stringify(detail).slice(0, 400) + ')' : '')); } };
  const near = (a, b, e = 0.5) => Math.abs(a - b) <= e;
  const imp = (f, app = APP) => import(path.join(app, f));
  const OPS = await imp('model-ops.js'), RO = await imp('roof-outline.js'), RP = await imp('roof-outline-ops.js'), MS = await imp('model-slabs.js'), N = await imp('new-model.js'), I18 = await imp('i18n.js');
  const { IfcEditor } = await imp('ifc-edit.js'), { ModelWriter } = await imp('model-write.js'), FM = await imp('model-floor-edit.js'), RD = await imp('res-dormer.js');
  I18.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
  const boot = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };
  const area = (p) => Math.abs(p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - q[1] * r[0]; }, 0) / 2);

  console.log('== the index upkeep (pure)');
  const sq = [[0, 0], [4, 0], [4, 4], [0, 4]].map((p) => [p[0] * 1000, p[1] * 1000]);
  ok(RO.cornerMap(sq, FM.addCorner(sq, 1)).join() === '0,1,1,2,3', 'a corner added on edge 1: the new edge takes its settings', RO.cornerMap(sq, FM.addCorner(sq, 1)));
  ok(RO.cornerMap(sq, FM.addCorner(sq, 3)).join() === '0,1,2,3,3', 'a corner added on the last edge');
  const five = FM.addCorner(sq, 1, [5000, 2000]);
  for (let i = 0; i < 5; i++) {
    const m = RO.cornerMap(five, FM.removeCorner(five, i));
    const want = [0, 1, 2, 3, 4].filter((k) => k !== i);
    if (i === 0) want.splice(0, want.length, 1, 2, 3, 4);
    ok(m.join() === want.join(), 'corner ' + i + ' removed: the edges after it move down, the joined edge keeps the one before', m);
  }
  ok(RO.lineMap(sq, [[0, 0], [2000, 0], [2000, 4000], [0, 4000]]).join() === '0,,2,3', 'a redraw keeps the settings of edges on the same line', RO.lineMap(sq, [[0, 0], [2000, 0], [2000, 4000], [0, 4000]]));
  const rr = { edges: '@0=g;@1=p:45:800', gables: [], points: sq, gutters: { edges: [1, 2], outlets: [{ edge: 1, t: 0.5 }] }, glazing: { edges: [2] } };
  let got = RO.reshape(rr, [], sq, FM.addCorner(sq, 0), RO.cornerMap(sq, FM.addCorner(sq, 0)));
  ok(got.edges === '@0=g;@1=g;@2=p:45:800' && got.gutters.edges.join() === '2,3' && got.gutters.outlets[0].edge === 2 && near(got.gutters.outlets[0].t, 0.5, 1e-3) && got.glazing.edges.join() === '3', 'edges, gutter edges, outlets and glazed edges all shift', got);
  got = RO.reshape(rr, [], sq, sq.slice().reverse(), RO.lineMap(sq, sq));
  ok(area(got.points) > 0 && got.points.length === 4, 'a clockwise outline is stored anticlockwise', got.points);

  console.log('== on a model: an L-shaped house with a hip roof');
  const lv = N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1));
  const ed = await boot(new TextEncoder().encode(N.newBuilding({ name: 'R', levels: lv, fileName: 'r.ifc', now: new Date('2026-12-25T00:00:00Z') })));
  const levels = OPS.snapshotModel(ed).levels;
  const LB = [[0, 0], [10000, 0], [10000, 4000], [4000, 4000], [4000, 9000], [0, 9000]];
  ed.modelChange(OPS.drawWalls({ storey: levels[0].guid, segs: LB.map((p, i) => ({ a: p, b: LB[(i + 1) % LB.length] })), typeKey: 'ext-2x6', topLevel: levels[1].guid, height: 3000, extSide: 'right' }));
  ed.modelChange(OPS.placeRoof({ storey: levels[0].guid, seed: [2000, 2000], pitch: 26.565, overhang: 300 }));
  const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const snap = () => OPS.snapshotModel(ed);
  const roof = () => snap().derived.roofs[0];
  const loops = () => MS.storeyLoops(W(), levels[0].id);
  const outline = () => RO.roofOutline(roof(), loops()).poly;
  const wallText = () => JSON.stringify(snap().walls.map((x) => [x.a, x.b]));
  const txt = () => new TextDecoder().decode(ed.save());
  const faces = () => (txt().match(/\.ROOF\.\)/g) || []).length;
  const eaveLen = () => Number(txt().match(/'EaveLength',\$,IFCLENGTHMEASURE\(([\d.E+-]+)/)[1]);
  const gableCount = () => (txt().match(/IFCWALL\([^;]*'Gable end'/g) || []).length;
  const refused = (op) => { try { ed.modelChange(op); return null; } catch (e) { return e.key || String(e.message); } };
  const walls0 = wallText(), base = outline(), n0 = faces(), e0 = eaveLen();
  ok(roof().points === null && base.length === 6 && n0 === 6, 'no own outline yet', [base.length, n0]);
  const iE = base.findIndex((p, i) => near(p[0], base[(i + 1) % 6][0], 1) && p[0] > 9000);   // the east end
  const wallId = (await imp('res-roof.js')).edgeWalls(base, snap().walls)[iE];
  ed.modelChange(OPS.changeDerived([roof().guid], { edges: wallId + '=p:40:500' }));

  const e1 = eaveLen();
  console.log('== drag a corner / edge');
  const moved = FM.moveEdge(base, iE, [1000, 0]);
  ed.modelChange(RP.changeRoofOutline(roof().guid, moved, 'corners'));
  ok(roof().points?.length === 6 && near(area(outline()) - area(base), area(moved) - area(base), 1) && wallText() === walls0, 'the roof takes its own outline, 1 m wider; the walls did not move');
  ok(roof().edges === `@${iE}=p:40:500`, 'the wall-keyed setting became an edge number', roof().edges);
  ok(eaveLen() > e0 + 100, 'the eaves are longer', [e0, eaveLen()]);
  ed.undo();
  ok(roof().points === null && roof().edges === wallId + '=p:40:500' && near(eaveLen(), e1, 0.1), 'one undo: the walls outline and the wall-keyed setting are back', [roof().points, roof().edges]);
  ed.redo();
  ok(roof().points?.length === 6, 'redo');

  console.log('== a corner added on the long edge and pulled out, a gable, one edge 45 degrees and 800');
  let cur = outline();
  const iS = cur.findIndex((p, i) => near(p[1], cur[(i + 1) % cur.length][1], 1) && p[1] < 0);   // the south side
  const a = cur[iS], b = cur[(iS + 1) % cur.length], mid = [(a[0] + b[0]) / 2, a[1] - 2000];
  ed.modelChange(RP.changeRoofOutline(roof().guid, FM.addCorner(cur, iS, mid), 'corners'));
  ok(outline().length === 7 && faces() === 7, 'seven edges, a new hip', [outline().length, faces()]);
  ok(roof().edges === `@${iE + (iE > iS ? 1 : 0)}=p:40:500`, 'the setting moved with its edge', roof().edges);
  const iEa = iE + (iE > iS ? 1 : 0);
  ed.modelChange(OPS.changeDerived([roof().guid], { edges: `@${iEa}=g` }));
  ok(gableCount() === 1, 'that edge as a gable makes a gable wall', gableCount());
  ed.modelChange(OPS.changeDerived([roof().guid], { edges: `@${iEa}=g;@${iS}=p:45:800` }));
  ok(/'PitchDegrees',\$,IFCREAL\(45\./.test(txt()) && gableCount() === 1, 'and one edge at 45 degrees, 800 mm overhang');
  ok(refused(RP.changeRoofOutline(roof().guid, [[0, 0], [5000, 5000], [5000, 0], [0, 5000]], 'redraw')) === 'model.err.ol.shape', 'a crossing outline is refused');
  const before = outline().length;
  ed.modelChange(RP.changeRoofOutline(roof().guid, FM.removeCorner(outline(), iS + 1), 'corners'));
  ok(outline().length === before - 1 && roof().edges.includes(`@${iE}=g`) && roof().edges.includes(`@${iS}=p:45:800`), 'the corner taken away: the numbers move back', roof().edges);

  console.log('== gutters, moving a wall, save and reopen');
  ed.modelChange(OPS.changeDerived([roof().guid], { gutters: { on: true } }));
  const gl = () => snap().derived.roofs[0].gutterTotals?.gutter || 0;
  ok(gl() > 10000, 'gutters along the eaves of the own outline', gl());
  const keep = JSON.stringify(outline());
  const wn = snap().walls.find((x) => near(x.a[1], 9000, 1) && near(x.b[1], 9000, 1));
  ed.modelChange(OPS.changeWall(wn.guid, { a: [wn.a[0], 9500], b: [wn.b[0], 9500] }));
  ok(JSON.stringify(outline()) === keep, 'a moved wall leaves a roof with its own outline where it is');
  ed.undo();
  const bytes = ed.save();
  const ed2 = await boot(bytes);
  const back = OPS.snapshotModel(ed2).derived.roofs[0];
  ok(back.points && JSON.stringify(back.points.map((p) => p.map(Math.round))) === JSON.stringify(outline().map((p) => p.map(Math.round))) && back.edges === roof().edges, 'saved and read back: the same outline and settings');

  console.log('== an older build keeps Points');
  const REL = path.join(ROOT, 'public_html/assets/apps/bimcraft/0.15.1');
  if (fs.existsSync(path.join(REL, 'model-ops.js'))) {
    const O = await imp('model-ops.js', REL), OE = (await imp('ifc-edit.js', REL)).IfcEditor, OI = await imp('i18n.js', REL), OM = (await imp('cc-ifc.js', REL).catch(() => ({}))).IfcModel || IfcModel;
    OI.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(REL, 'lang/en.json'), 'utf8')) });
    const eng = await quiet(OM.create)(WebIFC, null); await quiet((x) => eng.load(x))(bytes);
    const old = new OE(WebIFC, eng);
    const g = O.snapshotModel(old).derived.roofs[0].guid;
    old.modelChange(O.changeDerived([g], { pitch: 30 }));
    const ed3 = await boot(old.save());
    ok(OPS.snapshotModel(ed3).derived.roofs[0].points?.length === back.points.length, 'saved by 0.15.1 after a change: Points are still there');
  } else console.log('  (no released build to read with)');

  console.log('== framing and the takeoff area follow');
  const FR = await imp('res-framing.js');
  ed.modelChange(FR.frameHosts({ hosts: [roof().guid] }));
  const sticks = () => FR.readFraming(W())[0].parts.length, projected = () => Number(txt().match(/'ProjectedArea',\$,\$,([\d.E+-]+)/)[1]);
  const s0 = sticks(), a1 = projected();
  cur = outline();
  const iW = cur.findIndex((p, i) => near(p[0], cur[(i + 1) % cur.length][0], 1) && p[0] < 0);
  ed.modelChange(RP.changeRoofOutline(roof().guid, FM.moveEdge(cur, iW, [-2000, 0]), 'corners'));
  ok(sticks() > s0 && projected() > a1 + 5, 'more rafters and a larger roof area after the west edge moves 2 m out', [s0, sticks(), a1, projected()]);
  ed.undo();
  ok(sticks() === s0 && near(projected(), a1, 1e-6), 'one undo takes both back', [sticks(), projected()]);
  console.log('== a dormer left off the roof is named, not deleted');
  const plan = RD.roofPlans(W())[0].plan, f = plan.faces.slice().sort((x, y) => Math.abs(y.len || 0) - Math.abs(x.len || 0));
  let placed = false, last = null;
  for (let x = 1500; x < 9000 && !placed; x += 250) for (let y = -200; y < 2500 && !placed; y += 100) { last = refused(RD.placeDormer({ roof: roof().guid, at: [x, y], width: 900, height: 600, pitch: 20 })); if (last === null) placed = true; }
  ok(placed, 'a dormer on the roof', last);
  ok(RP.offRoof(W(), roof().guid).dormers.length === 0, 'on its face: nothing named');
  ed.modelChange(RP.changeRoofOutline(roof().guid, [[0, 5000], [4000, 5000], [4000, 9000], [0, 9000]], 'redraw'));
  ok(outline().length === 4 && gableCount() === 0 && RP.offRoof(W(), roof().guid).dormers.length === 1 && RD.readDormers(W()).length === 1, 'drawn again as a rectangle: a plain hip, the dormer named and kept', [gableCount(), RP.offRoof(W(), roof().guid)]);
  ed.undo();

  console.log('== mansard and barrel take their own outline');
  for (const kind of ['mansard', 'barrel']) {
    const e5 = await boot(new TextEncoder().encode(N.newBuilding({ name: 'S', levels: lv, fileName: 's.ifc', now: new Date('2026-12-25T00:00:00Z') })));
    const ls = OPS.snapshotModel(e5).levels, box = [[0, 0], [8000, 0], [8000, 6000], [0, 6000]];
    e5.modelChange(OPS.drawWalls({ storey: ls[0].guid, segs: box.map((q, i) => ({ a: q, b: box[(i + 1) % 4] })), typeKey: 'ext-2x6', topLevel: ls[1].guid, height: 3000, extSide: 'right' }));
    e5.modelChange(OPS.placeRoof({ storey: ls[0].guid, seed: [2000, 2000], pitch: 30, overhang: 300, shape: { kind } }));
    const r5 = () => OPS.snapshotModel(e5).derived.roofs[0];
    const ring = RO.roofOutline(r5(), MS.storeyLoops(new ModelWriter(WebIFC, e5.api, e5.mid), ls[0].id)).poly;
    const e2 = ring.findIndex((q, i) => q[0] > 7000 && ring[(i + 1) % 4][0] > 7000);
    let err = null;
    try { e5.modelChange(RP.changeRoofOutline(r5().guid, FM.moveEdge(ring, e2, [1500, 0]), 'corners')); } catch (x) { err = x.key || x.message; }
    ok(!err && r5().shape?.kind === kind && r5().points?.length === 4 && near(Math.max(...r5().points.map((q) => q[0])), Math.max(...ring.map((q) => q[0])) + 1500, 1), kind + ': the edge moves out, the shape stays', err);
  }
  console.log('== follow the walls again');
  const before2 = roof();
  const L = loops(); L.walls = snap().walls.filter((x) => x.storey === levels[0].id);
  ok(RP.followLoss(before2, loops()) === 0 || RP.followLoss(before2, loops()) === 1, 'the loss is counted before', RP.followLoss(before2, loops()));
  ed.modelChange(RP.followWalls(roof().guid));
  ok(roof().points === null && outline().length === 6 && JSON.stringify(outline()) === JSON.stringify(base), 'the roof returns to the walls', roof().edges);
  ok(!/@\d/.test(roof().edges), 'settings are keyed by wall again', roof().edges);
  ed.undo();
  ok(roof().points?.length === before2.points.length, 'one undo gives the own outline back');

  console.log('== scale and paste carry Points');
  const SC = await imp('scale-extra.js'), CP = await imp('drawn-clip.js');
  const was = outline();
  const data = CP.collectDrawn(W(), { walls: snap().walls.map((x) => x.guid), roofs: [roof().guid] });
  ok(data.roofs?.[0]?.points?.length === was.length, 'the copy holds the points', data.roofs?.[0]?.points);
  const ed4 = await boot(new TextEncoder().encode(N.newBuilding({ name: 'P', levels: lv, fileName: 'p.ifc', now: new Date('2026-12-25T00:00:00Z') })));
  ed4.modelChange(CP.pasteDrawn(data, { mode: 'place', inPlace: true }));
  const pr = OPS.snapshotModel(ed4).derived.roofs[0];
  ok(pr?.points?.length === was.length && near(area(pr.points), area(was), 100), 'pasted into another model with its own outline', pr?.points);
  ok(typeof SC.scaleExtrasIn === 'function', 'scale module loads');

  console.log(`roof-outline: ${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}
