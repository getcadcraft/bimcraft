/* SPDX-License-Identifier: Apache-2.0 */
/** grid-head-jog-test.mjs — MW.1248: grid heads that crowd each other on a plan are moved apart (grid-head-jog.js), the setting in
 * the file, and what sheets, PDF and DXF draw.   node bin/test-bimcraft.mjs --gridjog */
import path from 'node:path';

export async function gridJogMode({ APP, WebIFC, IfcModel, quiet }) {
  let good = 0, bad = 0;
  const ok = (c, m, d = '') => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && d !== '' ? ' (' + d + ')' : '')); };
  const imp = (f) => import(path.join(APP, f));
  const J = await imp('grid-head-jog.js'), G = await imp('model-grids.js'), OPS = await imp('model-ops.js'), N = await imp('new-model.js');
  const { ModelWriter } = await imp('model-write.js'), { IfcEditor } = await imp('ifc-edit.js');
  const PDF = await imp('model-pdf.js'), SH = await imp('res-sheets.js'), CAD = await imp('plan-cad.js');
  const near = (p, q, e = 1e-6) => !!p && !!q && Math.hypot(p[0] - q[0], p[1] - q[1]) < e;

  console.log('== layout (paper mm)');
  const E = (tag, x, y = 0, dir = [0, -1]) => ({ at: [x, y], dir, tag });
  let r = J.jogHeads([E('1', -60), E('2', 0), E('2.1', 3), E('3', 60)]);
  ok(r[0] === null && r[1] === null && r[3] === null && !!r[2], 'two crowded: only the later label moves');
  ok(near(r[2].elbow, [3, 0]) && near(r[2].head, [8, -5]), 'it goes away from its neighbor by 5 mm (7 mm head + 1 mm gap) on a 45 degree piece', JSON.stringify(r[2]));
  r = J.jogHeads([E('2', 0), E('2.1', -3)]);
  ok(r[0] === null && near(r[1].head, [-8, -5]), 'the other side: it goes the other way', JSON.stringify(r[1]));
  r = J.jogHeads([E('1', 0), E('2', 3), E('3', 6)]);
  ok(r[1] === null && near(r[0].head, [-5, -5]) && near(r[2].head, [11, -5]), 'three crowded: the middle one stays, the others fan out', JSON.stringify(r));
  r = J.jogHeads([E('1', 0), E('2', 1), E('3', 2), E('4', 3), E('5', 4)]);
  const xs = r.map((q, i) => (q ? q.head[0] : i));
  ok(xs.every((v, i) => !i || v - xs[i - 1] >= 8 - 1e-9), 'five crowded: all 8 mm apart or more', xs.join(' '));
  r = J.jogHeads([E('1', 0), E('2', 10), E('3', 12)]);
  ok(r[1] === null && near(r[2].head, [18, -6]) && r[0] === null, 'a neighbor outside the run keeps its place');
  r = J.jogHeads([E('1', 0), E('2', 9), E('3', 15)]);
  ok(!!r[2] && r[0] === null && r[1] === null, 'two apart by 9 mm are left; the next pair is moved');
  ok(J.jogHeads([E('1', 0), E('2', 8)]).every((q) => q === null), 'exactly the gap apart: not moved');
  ok(J.jogHeads([E('1', 0), E('A', 3, 0, [1, 0])]).every((q) => q === null), 'lines that are not parallel are not compared');
  ok(J.jogHeads([E('1', 0, 0, [0, -1]), E('2', 3, 500, [0, -1])]).every((q) => q === null), 'heads far apart along the lines are not crowded');
  const many = [E('1', 0), E('2', 3), E('3', 6), E('9', 40), E('10', 43), E('A', 0, 50, [1, 0]), E('B', 0, 52, [1, 0])];
  const want = J.jogHeads(many), perm = [4, 6, 0, 2, 5, 1, 3], got = J.jogHeads(perm.map((i) => many[i]));
  ok(perm.every((i, j) => JSON.stringify(got[j]) === JSON.stringify(want[i])), 'the order of the input does not matter');
  const c = Math.cos(0.5), s = Math.sin(0.5), T = (p) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
  r = J.jogHeads([E('2', 0), E('2.1', 3)].map((e) => ({ ...e, at: T(e.at), dir: T(e.dir) })));
  ok(r[0] === null && near(r[1].head, T([8, -5])), 'slanted grid lines: the same, turned', JSON.stringify(r[1]));

  console.log('== on a model');
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(N.newBuilding({ name: 'Jog', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'j.ifc', now: new Date('2026-12-22T12:00:00Z') })));
  const ed = new IfcEditor(WebIFC, eng);
  const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const run = (o) => ed.modelChange(o);
  const storey = OPS.snapshotModel(ed).levels[0].guid;
  const line = (tag, x) => ({ tag, a: [x, 0], b: [x, 12000], fam: 'u' });
  run(G.placeGrid({ storey, axes: [line('1', 0), line('2', 6000), line('2.1', 6300), line('3', 12000)] }));
  const grid = () => G.toPlan(W(), W().byGuid(storey), G.readGrids(W()))[0];
  const scene = () => { const g = grid(); return { walls: [], symbols: [], rooms: [], dims: [], cut: [], above: [], below: [], grids: g.axes.map((x) => ({ tag: x.tag, a: x.a, b: x.b, bubbles: g.bubbles, ...(g.jog === false ? { jog: false } : {}) })) }; };
  const places = (ratio, sc = scene()) => J.placeGridHeads(sc.grids, ratio);
  let p = places(100);
  ok(p.filter((q) => q.start || q.end).length === 1 && !!p[2].start && !!p[2].end, '1:100: only 2.1 is moved, at both ends');
  ok(near(p[2].end, [6800, 12500], 0.01) && near(p[2].start, [6800, -500], 0.01) && near(p[2].b, [6300, 12000], 0.01), 'its line ends where it did; the head is 500 mm aside and out', JSON.stringify(p[2]));
  ok(places(20).every((q) => !q.start && !q.end), '1:20: none is moved');
  const g3 = scene().grids.map((x, i) => ({ ...x, bubbles: i === 2 ? 'start' : 'both' }));
  ok(!J.placeGridHeads(g3, 100)[2].end && !!J.placeGridHeads(g3, 100)[2].start, 'an end with no head takes no part');
  ok(J.placeGridHeads(g3.map((x) => ({ ...x, style: { start: 'none', end: 'none' } })), 100).every((q) => !q.start && !q.end), 'a head type of None takes no part');
  const cropped = J.placeGridHeads(scene().grids, 100, { crop: [-2000, -700, 14000, 12700] });
  ok(cropped[2].end[1] <= 12000 + 1e-6 && cropped[2].b[1] < 12000 && cropped[2].b[1] >= 11400 - 1e-6, 'a crop: the angled piece starts further back, the head stays inside', JSON.stringify(cropped[2]));

  console.log('== outputs');
  const bytesOn = () => JSON.stringify(G.readGrids(W())[0].axes.map((x) => [x.tag, x.a, x.b]));
  const lines = bytesOn();
  const sheetItems = () => SH.planSheet('A-101', 'Plan', scene(), { paper: 'a1', units: 'mm' }).items;
  const slant = (items) => items.filter((i) => i.t === 'line' && i.pts.length === 2 && Math.abs(Math.abs(i.pts[1][0] - i.pts[0][0]) - Math.abs(i.pts[1][1] - i.pts[0][1])) < 1e-6 && Math.abs(i.pts[1][0] - i.pts[0][0]) > 1);
  const s100 = SH.planSheet('A-101', 'Plan', { ...scene(), scale: 100 }, { paper: 'a1', units: 'mm' });
  ok(slant(s100.items).length === 2, 'sheet at 1:100: two angled pieces', String(slant(s100.items).length) + ' ' + JSON.stringify(s100.scale));
  const dxf = (ratio) => CAD.planCad(scene(), { units: 'mm', ratio }).blocks[0].entities;
  const angled = (ents) => ents.filter((e) => e.type === 'LINE' && e.layer === 'A-GRID' && Math.abs(Math.abs(e.end.x - e.start.x) - Math.abs(e.end.y - e.start.y)) < 1e-6 && Math.abs(e.end.x - e.start.x) > 1);
  ok(angled(dxf(100)).length === 2 && angled(dxf(20)).length === 0, 'DXF: two angled pieces at 1:100, none at 1:20', angled(dxf(100)).length + ' ' + JSON.stringify(dxf(100).filter((e) => e.layer === 'A-GRID')[0]));
  const pdf = (sc) => new TextDecoder('latin1').decode(PDF.planPdf(sc, { units: 'mm', paper: 'a4', scale: 100 }).bytes);
  const onPdf = pdf(scene()), offPdf = pdf({ ...scene(), grids: scene().grids.map((x) => ({ ...x, jog: false })) });
  ok(onPdf !== offPdf, 'PDF: differs with the setting');

  console.log('== dimensions and the setting');
  const dimsNow = () => JSON.stringify(G.gridDims(grid().axes, String));
  const spacing = () => G.gridSpacing(grid().axes, '2.1');
  const d0 = dimsNow(), s0 = JSON.stringify(spacing());
  ok(spacing().from === '2' && Math.abs(spacing().gap - 300) < 1e-6, '2.1 is 300 from 2');
  ok(grid().jog === true && !W().readPset(G.readGrids(W())[0].id, G.GRID_PSET).hasOwnProperty('JogHeads'), 'on: nothing extra in the file');
  run(G.changeGrid({ jog: false }));
  ok(grid().jog === false && String(W().readPset(G.readGrids(W())[0].id, G.GRID_PSET).JogHeads) === 'false', 'off: kept in CadCraft_Grid');
  ok(places(100).every((q) => !q.start && !q.end), 'off: no head moved');
  ok(dimsNow() === d0 && JSON.stringify(spacing()) === s0 && bytesOn() === lines, 'off: dimensions and grid lines byte equal');
  run(G.changeGridAxis('3', { tag: '4' }));
  ok(grid().jog === false, 'off stays off through another grid change');
  run(G.changeGridAxis('4', { tag: '3' }));
  const out = ed.api.SaveModel(ed.mid);
  const eng2 = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng2.load(b))(out);
  const ed2 = new IfcEditor(WebIFC, eng2), back = G.readGrids(new ModelWriter(WebIFC, ed2.api, ed2.mid))[0];
  ok(back.jog === false && back.axes.length === 4, 'saved and opened again: still off');
  ok(JSON.stringify(back.axes.map((x) => [x.tag, x.a, x.b]).sort()) === JSON.stringify(JSON.parse(lines).sort()), 'and the grid lines as before');
  run(G.changeGrid({ jog: true }));
  ok(grid().jog === true && !('JogHeads' in W().readPset(G.readGrids(W())[0].id, G.GRID_PSET)), 'on again: the property is gone');
  ok(!!places(100)[2].end, 'and the head is moved again');

  console.log(`\n${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}
