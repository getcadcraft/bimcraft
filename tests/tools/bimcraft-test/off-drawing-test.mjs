/* SPDX-License-Identifier: Apache-2.0 */
/**
 * off-drawing-test.mjs — Design checks › Against the drawing (off-drawing.js, off-drawing-read.js): walls and columns against
 * the drawing kept under the plan. node bin/test-bimcraft.mjs --offdrawing
 */
import fs from 'node:fs';
import path from 'node:path';

export async function offDrawingMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + JSON.stringify(detail).slice(0, 700) + ')' : '')); };
  const near = (a, b, e = 0.5) => Math.abs(a - b) <= e;
  const mod = (f) => import(path.join(APP, f));
  const O = await mod('off-drawing.js');

  const line = (x0, y0, x1, y1) => [x0, y0, x1, y1];
  const drawing = (lines, points = [], straight = lines.length, storey = 1) => ({ storey, lines, points, straight });
  const wall = (guid, a, b, t = 114, extra = {}) => ({ guid, storey: 1, name: guid, a, b, t, ...extra });
  const col = (guid, x, y) => ({ guid, storey: 1, name: guid, at: [x, y] });
  const run = (walls, columns, drawings, fig = {}) => O.offDrawingFindings({ walls, columns, drawings }, O.cleanOffDrawing(fig));
  // a wall drawn as two faces 114 apart, its center line at y = 0
  const faces = [line(0, 57, 6000, 57), line(0, -57, 6000, -57)];

  console.log('== figures');
  let c = O.cleanOffDrawing({ tol: 25, share: 'x', search: 0 });
  ok(c.values.tol === 25 && c.from.tol === 'yours' && c.values.share === 80 && c.values.search === 600 && c.problems.length === 1 && c.problems[0].field === 'share', 'typed over the start; junk and 0 read as the start', c);

  console.log('== walls: the three references');
  for (const [y, what] of [[0, 'center line between the faces'], [57, 'center line on a face line'], [-114, 'left face on a face line'], [114, 'right face on a face line']]) {
    const d = y === 0 ? [line(0, 0, 6000, 0)] : [line(0, 57, 6000, 57)];
    const yy = y === 0 ? 0 : y === 57 ? 57 : y === -114 ? 57 - 57 : 57 + 57;
    ok(run([wall('W', [0, yy], [6000, yy])], [], [drawing(d)]).findings.length === 0, what + ': passes');
  }
  let f = run([wall('W', [0, 80], [6000, 80])], [], [drawing(faces)]).findings;
  ok(f.length === 1 && f[0].kind === 'walloff' && near(f[0].vars.dist, 80) && f[0].out[1] > 0 && f[0].level === 'look' && f[0].figures[0].id === 'offBy' && f[0].basis.kind === 'ours', 'moved 80 sideways off two faces: off by 80, on the far side of the move', f);
  f = run([wall('W', [6000, 80], [0, 80])], [], [drawing(faces)]).findings;
  ok(f.length === 1 && near(f[0].vars.dist, 80) && f[0].out[1] > 0, 'drawn the other way round: the same side', f);
  f = run([wall('W', [3080, 0], [3080, 4000])], [], [drawing([line(3057, 0, 3057, 4000), line(2943, 0, 2943, 4000)])]).findings;
  ok(f.length === 1 && near(f[0].vars.dist, 80) && f[0].out[0] > 0, 'a wall running up the plan moved right: off to the right', f);
  ok(run([wall('W', [0, 80], [6000, 80])], [], [drawing(faces)], { tol: 100 }).findings.length === 0, 'tolerance 100: the 80 mm clears');
  ok(run([wall('W', [0, 10], [6000, 10])], [], [drawing([line(0, 0, 6000, 0)])]).findings.length === 0, 'at the tolerance (10): passes');
  f = run([wall('W', [0, 11.5], [6000, 11.5])], [], [drawing([line(0, 0, 6000, 0)])]).findings;
  ok(f.length === 1 && f[0].kind === 'walloff' && near(f[0].vars.dist, 11.5), 'just past the tolerance: off by 11.5', f);

  console.log('== walls: partly, no line, gaps, ends, angle');
  f = run([wall('W', [0, 3000], [6000, 3000])], [], [drawing(faces)]).findings;
  ok(f.length === 1 && f[0].kind === 'wallnoline', 'no line within the search distance: no line near this wall', f);
  ok(run([wall('W', [0, 600], [6000, 600])], [], [drawing(faces)], { search: 700 }).findings[0].kind === 'walloff', 'the search distance is the typed one');
  ok(run([wall('W', [0, 0], [6000, 0])], [], [drawing([line(0, 0, 2000, 0), line(2700, 0, 4000, 0), line(4400, 0, 6000, 0)])]).findings.length === 0, 'door gaps: pieces in line add up to 80 % or more');
  f = run([wall('W', [0, 0], [6000, 0])], [], [drawing([line(0, 0, 3000, 0)])]).findings;
  ok(f.length === 1 && f[0].kind === 'wallpartly' && f[0].vars.share >= 49 && f[0].vars.share <= 51, 'half on a line: partly, about 50 %', f);
  ok(run([wall('W', [0, 0], [6000, 0])], [], [drawing([line(0, 0, 3000, 0)])], { share: 45 }).findings.length === 0, 'share typed 45 %: passes');
  ok(run([wall('W', [-57, 0], [457, 0])], [], [drawing([line(0, 0, 400, 0)])]).findings.length === 0, 'a short wall running into its neighbors: the half thickness at each end is not measured');
  const tilt = (deg) => wall('W', [0, 0], [6000 * Math.cos(deg * Math.PI / 180), 6000 * Math.sin(deg * Math.PI / 180)]);
  ok(run([tilt(2)], [], [drawing([line(0, 0, 6000, 0)])], { share: 30 }).findings[0].kind === 'wallnoline', '2 degrees off: not parallel');
  f = run([tilt(0.5)], [], [drawing([line(0, 0, 6000, 0)])]).findings;
  ok(f.length === 1, 'half a degree off over 6 m leaves the tolerance: listed', f);
  ok(run([wall('W', [0, 0], [6000, 0])], [], [drawing([line(0, 0, 3000, 0)]), drawing([line(3000, 0, 6000, 0)])]).findings.length === 0, 'two drawings on one level add up');

  console.log('== curved walls and levels with no drawing');
  let r = run([wall('C', [0, 3000], [4000, 3000], 114, { bulge: 0.4 }), wall('U', [0, 0], [6000, 0], 114, { storey: 2 })], [{ ...col('k', 0, 0), storey: 2 }], [drawing(faces)]);
  ok(r.findings.length === 0 && r.skipped.curved === 1 && r.skipped.levels === 1 && r.skipped.elements === 2 && r.counted.walls === 0, 'a curved wall is counted as skipped, a level with no drawing too', r);

  console.log('== columns');
  const rectLines = [line(1000, 1000, 1300, 1000), line(1300, 1000, 1300, 1400), line(1300, 1400, 1000, 1400), line(1000, 1400, 1000, 1000)];
  const closed = [2000, 2000, 2400, 2000, 2400, 2400, 2000, 2400, 2000, 2000];
  const big = [0, 5000, 3000, 5000, 3000, 6000, 0, 6000, 0, 5000];
  const d = drawing([...rectLines, closed, big], [[8000, 8000]]);
  ok(O.closedCenters(d.lines).length === 2, 'closed shapes: four lines end to end and one closed polyline; the 3 m one is too big', O.closedCenters(d.lines));
  r = run([], [col('a', 1150, 1200), col('b', 2200, 2200), col('p', 8000, 8000)], [d]);
  ok(r.findings.length === 0 && r.counted.columns === 3 && r.counted.levels === 1, 'on the middle of a rectangle, of a closed polyline and on a point: nothing', r);
  r = run([], [col('a', 1210, 1200), col('b', 2200, 2140), col('p', 8000, 8060), col('z', 20000, 0)], [d]);
  f = r.findings;
  ok(f.length === 4 && f.slice(0, 3).every((x) => x.kind === 'columnoff' && near(x.vars.dist, 60)) && f[0].out[0] > 0 && f[1].out[1] < 0 && f[3].kind === 'columnnomark', 'moved 60: off by 60 with the side; far from all marks: no mark', f);
  // a curve (after `straight`) is no line for a wall
  ok(run([wall('W', [0, 0], [6000, 0])], [], [drawing([line(0, 0, 6000, 0)], [], 0)]).findings[0].kind === 'wallnoline', 'curve entries are not straight lines');

  console.log('== 20,000 segments and a dense patch');
  const many = [];
  for (let i = 0; i < 20000; i++) { const x = (i % 200) * 300, y = Math.floor(i / 200) * 300; many.push(line(x, y, x + 200, y)); }
  for (let i = 0; i < 400; i++) many.push(line(0, -6000 + i * 0.3, 6000, -6000 + i * 0.3));
  many.push(line(0, -9000, 6000, -9000));
  const walls = [];
  for (let i = 0; i < 300; i++) walls.push(wall('w' + i, [0, i * 100], [6000, i * 100 ]));
  walls.push(wall('dense', [0, -5940], [6000, -5940]), wall('alone', [0, -9000], [6000, -9000]));
  const t0 = performance.now();
  r = run(walls, [], [drawing(many)]);
  const ms = performance.now() - t0;
  ok(ms < 5000, '20,000 segments, 302 walls in ' + Math.round(ms) + ' ms');
  ok(!r.findings.some((x) => x.guids[0] === 'alone') && !r.findings.some((x) => x.guids[0] === 'dense'), 'a wall inside 400 crowded lines and one beside a single line are both found on the drawing', r.findings.filter((x) => ['alone', 'dense'].includes(x.guids[0])));

  console.log('== in a model: a traced drawing, the figures in the file, moving and hiding the drawing');
  const { ModelWriter } = await mod('model-write.js');
  const DC = await mod('design-checks.js'), DR = await mod('design-read.js'), TR = await mod('model-trace.js'), MW = await mod('model-walls.js'), MC = await mod('model-columns.js'), R = await mod('off-drawing-read.js');
  const OPS = await mod('model-ops.js'), N = await mod('new-model.js'), { IfcEditor } = await mod('ifc-edit.js'), I18 = await mod('i18n.js');
  I18.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
  const boot = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };
  const ed = await boot(new TextEncoder().encode(N.newBuilding({ name: 'Off', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'a.ifc', now: new Date('2026-12-22T12:00:00Z') })));
  const levels = OPS.snapshotModel(ed).levels;
  const edit = (fn) => { let v; ed.modelChange((e) => new ModelWriter(e.W, e.api, e.mid).run((w) => { v = fn(w); return { ids: [] }; }), { label: 'x', verb: '' }); return v; };
  const doOp = (o) => ed.modelChange(o, { label: 'x', verb: '' });
  const rect = (x, y, w, h) => [x, y, x + w, y, x + w, y + h, x, y + h, x, y];
  doOp(TR.traceDrawing({ storey: levels[0].guid, walls: [], underlay: { name: 'p.dxf', units: 'mm', lines: [line(0, 57.15, 6000, 57.15), line(0, -57.15, 6000, -57.15), rect(2000, 2000, 300, 300)], points: [[4000, 2000]] } }));
  const wg = edit((w) => MW.addWall(w, { storey: levels[0].id, a: [0, 0], b: [6000, 0], typeKey: 'int-2x4', height: 2700 }).guid);
  doOp(MC.placeColumns({ storey: levels[0].guid, points: [[2150, 2150], [4000, 2000]], width: 300, depth: 300 }));
  edit((w) => MW.addWall(w, { storey: levels[1].id, a: [0, 0], b: [6000, 0], typeKey: 'int-2x4', height: 2700 }));
  const cache = new Map();
  const check = (opts = {}) => DC.runDesignChecks(DR.readDesignInput(ed, { t: I18.t, drawingCache: cache, ...opts }), {});
  const mine = (res) => res.findings.filter((x) => x.group === 'offdrawing');
  r = check();
  ok(mine(r).length === 0 && r.offDrawing.counted.walls === 1 && r.offDrawing.counted.columns === 2 && r.offDrawing.counted.levels === 1 && r.offDrawing.skipped.levels === 1 && r.offDrawing.skipped.elements === 1, 'untouched: nothing; one wall and two columns on one level, the level with no drawing skipped', [mine(r), r.offDrawing]);
  ok(cache.size === 1, 'the drawing is read once into the cache');
  doOp(OPS.changeWall(wg, { a: [0, 80], b: [6000, 80] }));
  r = check();
  f = mine(r);
  ok(f.length === 1 && f[0].kind === 'walloff' && near(f[0].vars.dist, 80) && f[0].guids[0] === wg && f[0].storey === levels[0].id && !f[0].zoomAt, 'the wall moved 80: one finding with its guid (Show frames the whole wall)', f);
  doOp(R.setOffDrawingFigures({ tol: 100 }));
  ok(mine(check()).length === 0, 'tolerance 100 in the file clears it');
  const bytes = ed.save();
  const again = await boot(bytes);
  ok(near(R.readOffDrawingFigures(new ModelWriter(WebIFC, again.api, again.mid)).tol, 100), 'saved and opened again: the figure is there');
  doOp(R.setOffDrawingFigures({ tol: 0 }));
  ok(mine(check()).length === 1, 'back to the start: listed again');
  ok(check({ drawingShown: () => false }).offDrawing.skipped.levels === 2, 'a hidden drawing does not count');
  const u = TR.readUnderlays(new ModelWriter(WebIFC, ed.api, ed.mid))[0];
  doOp(TR.moveUnderlay(u.guid, { dx: 0, dy: 1000 }));
  r = check();
  ok(mine(r).length === 3 && cache.size === 1, 'the drawing moved 1 m: the wall and both columns are reported, the old reading dropped', mine(r).map((x) => x.kind));

  console.log('\n' + good + ' ok, ' + bad + ' failed');
  return bad ? 1 : 0;
}
