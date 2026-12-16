/* SPDX-License-Identifier: Apache-2.0 */
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
// the public repo keeps the build in app/ (this file in tests/); the site keeps it in public_html/assets/apps/bimcraft/dev (this file in bin/)
const app = [path.join(here, '../app'), path.join(here, '../../app'), path.join(here, '../public_html/assets/apps/bimcraft/dev')]
  .find((d) => fs.existsSync(path.join(d, 'model-tools.js')));
const { snapPoint, wallPath } = await import(pathToFileURL(path.join(app, 'model-tools.js')));
const { openingType, windowParts, openingSymbol, windowWell } = await import(pathToFileURL(path.join(app, 'model-openings.js')));
const close = (p, q) => p.every((x, i) => Math.abs(x - q[i]) < 1e-6);
const ctx = { walls: [{ a: [4000, 5000], b: [6000, 5000], t: 200 }] };
let s = snapPoint([4020, 2000], ctx, { tol: 50, align: true });
assert.equal(s.kind, 'align'); assert.deepEqual(s.p, [4000, 2000]);
assert.deepEqual(s.guides, [[4000, 5000, 4000, 2000]]);
assert.equal(snapPoint([4020, 2000], ctx, { tol: 50 }).kind, 'free');
assert.equal(snapPoint([4060, 2000], ctx, { tol: 50, align: true }).kind, 'free');
s = snapPoint([4020, 4990], ctx, { tol: 50, align: true }); assert.equal(s.kind, 'end');
s = snapPoint([5000, 5010], ctx, { tol: 50, align: true }); assert.equal(s.kind, 'mid');
s = snapPoint([4020, 20], ctx, { tol: 50, from: [0, 0], ortho: true, round: 127, align: true });
assert.equal(s.kind, 'align'); assert(close(s.p, [4000, 0]));
s = snapPoint([25, 5010], ctx, { tol: 50, from: [0, 0], ortho: true, align: true });
assert.equal(s.kind, 'align'); assert(close(s.p, [0, 5000]));
s = snapPoint([5010, 5000], { points: [[0, 5000]] }, { tol: 50, from: [0, 0], step: 15, align: true });
assert.equal(s.kind, 'align'); assert(close(s.p, [5000, 5000]));
s = snapPoint([1000, 3010], { points: [[0, 3000]] }, { tol: 50, align: true });
assert.deepEqual(s.p, [1000, 3000]);
const pts = [[0, 0], [4000, 0], [4000, 3000], [0, 3000], [0, 0]];
for (const side of ['left', 'right']) for (const reference of ['center', 'inside', 'outside']) {
  const segs = wallPath(pts, 200, reference, side);
  assert.equal(segs.length, 4);
  for (let i = 0; i < 4; i++) assert(close(segs[i].b, segs[(i + 1) % 4].a));
  const off = (reference === 'center' ? 0 : reference === 'outside' ? -100 : 100) * (side === 'left' ? 1 : -1);
  assert(Math.abs(segs[0].a[1] - off) < 1e-6); assert.equal(segs[1].b[0], 4000 - off);
}
assert.deepEqual(wallPath([[0, 0], [0, 0]], 200), []);
const diag = wallPath([[0, 0], [1000, 1000]], 200, 'outside', 'left')[0];
assert(Math.abs(Math.hypot(...diag.a) - 100) < 1e-6);
assert(wallPath([[0, 0], [1000, 0], [1, 1]], 200, 'outside').flatMap((x) => [...x.a, ...x.b]).every(Number.isFinite));
const type = openingType('win-basement-egress');
assert(type.well && type.casement);
for (const face of ['left', 'right']) {
  const op = { ...type, typeKey: type.key, face, offset: 1000, hand: 'a' };
  const parts = windowParts(type, op, 200), well = parts.slice(-3);
  assert.equal(well.length, 3);
  assert(parts.every(({ box: b }) => b[0] < b[3] && b[1] < b[4] && b[2] < b[5]));
  assert(well.every(({ box: b }) => face === 'left' ? b[1] >= 100 : b[4] <= -100));
  const sym = openingSymbol(op, { a: [0, 0], b: [6000, 0], t: 200 });
  assert.equal(sym.dashed.length, 3);
  assert.equal(windowWell(op, 200).far - windowWell(op, 200).near, 914.4);
}
assert.equal(windowWell({ width: 2000, height: 1000 }, 200).x1 - windowWell({ width: 2000, height: 1000 }, 200).x0, 2304.8);
console.log('Drafting regression checks passed: alignment, snap priority, face offsets, corners, egress well geometry and symbols.');

// ---- MW.660 drafting splines: the curve, the IFC round trip in IFC4 and IFC2X3, DXF, Convert to polyline, detail pieces, Trim ----
{
  const { register } = await import('node:module');
  const root = path.resolve(app, '../../../../..');
  register('data:text/javascript,' + encodeURIComponent(`import { pathToFileURL } from 'node:url';
export async function resolve(spec, ctx, next) {
  if (spec === 'manifold-3d') return { url: ${JSON.stringify(pathToFileURL(path.join(root, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)}, shortCircuit: true };
  if (spec === 'proj4') return { url: ${JSON.stringify(pathToFileURL(path.join(root, 'public_html/assets/vendor/proj4/current/proj4.esm.min.js')).href)}, shortCircuit: true };
  if (spec === 'delaunator') return { url: ${JSON.stringify(pathToFileURL(path.join(root, 'public_html/assets/vendor/delaunator/current/index.js')).href)}, shortCircuit: true };
  if (spec === 'robust-predicates') return { url: ${JSON.stringify(pathToFileURL(path.join(root, 'public_html/assets/vendor/robust-predicates/current/index.js')).href)}, shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
  const load = (f) => import(pathToFileURL(path.join(app, f)));
  const S = await load('drafting-spline.js');
  const five = [[0, 0], [1000, 800], [2000, -200], [3000, 900], [4000, 0]];
  const nearest = (pts, p) => Math.min(...pts.map((q) => Math.hypot(q[0] - p[0], q[1] - p[1])));
  for (const closed of [false, true]) {
    const c = S.splineCurve({ mode: 'through', pts: five, closed }), s = S.sampleCurve(c, 0.1).pts;
    assert(five.every((p) => nearest(s, p) < 1e-6), 'a through spline passes through every point');
    assert.equal(c.knots.length, c.ctrl.length + c.degree + 1);
  }
  const open = S.splineCurve({ mode: 'control', pts: five });
  assert(close(S.evalCurve(open, open.knots[0]), five[0]) && close(S.evalCurve(open, open.knots.at(-1)), five[4]), 'a control spline ends on its end points');
  for (const mode of S.SPLINE_MODES) for (const closed of [false, true]) {
    const pc = S.curvePieces(S.splineCurve({ mode, pts: five, closed }), 50);
    const lens = pc.slice(1).map((q, i) => Math.hypot(q[0] - pc[i][0], q[1] - pc[i][1]));
    assert(Math.max(...lens) <= 50 + 1e-6 && Math.min(...lens) > 45, 'pieces of at most 50 mm');
  }
  const WebIFC = await import(pathToFileURL(path.join(app, 'ifc/api.js')));
  const [{ IfcModel }, N, OPS, DR, DP, CAD, LE, TR] = await Promise.all(['ifc-model.js', 'new-model.js', 'model-ops.js', 'drafting.js', 'drafting-pieces.js', 'plan-cad.js', 'line-elements.js', 'model-trim.js'].map(load));
  const { IfcEditor } = await load('ifc-edit.js');
  const { ModelWriter } = await load('model-write.js');
  const quiet = (fn) => async (...a) => { const l = console.log; console.log = () => {}; try { return await fn(...a); } finally { console.log = l; } };
  const open_ = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); const ed = new IfcEditor(WebIFC, eng); return { ed, w: () => new ModelWriter(WebIFC, ed.api, ed.mid) }; };
  const dec = (b) => new TextDecoder().decode(b);
  const text = N.newBuilding({ name: 'Spline', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 's.ifc', now: new Date('2026-12-13T12:00:00Z') });
  for (const x3 of [false, true]) {
    const src = x3 ? text.replace(/FILE_SCHEMA\(\('IFC4[^']*'\)\)/, "FILE_SCHEMA(('IFC2X3'))") : text;
    const A = await open_(new TextEncoder().encode(src)), L = OPS.snapshotModel(A.ed).levels[0].guid, view = 'plan:' + L;
    let n = A.ed.changes.length;
    const a = A.ed.modelChange(DR.addDrafting({ level: L, view, kind: 'spline', mode: 'control', ctl: five }));
    A.ed.modelChange(DR.addDrafting({ level: L, view, kind: 'spline', mode: 'through', ctl: five.map(([x, y]) => [x, y + 3000]), closed: true }));
    assert.equal(A.ed.changes.length, n + 2, 'each spline one undo step');
    const saved = A.ed.save(), file = dec(saved);
    if (x3) assert(!/IFCBSPLINECURVEWITHKNOTS/.test(file) && /IFCPOLYLINE\(/.test(file), 'IFC2X3: chords');
    else assert.equal((file.match(/IFCBSPLINECURVEWITHKNOTS\(3,\(#\d+/g) || []).length, 2, 'IFC4: two B-spline curves');
    const B = await open_(saved), back = DR.readDrafting(B.w());
    assert.deepEqual(back.map((d) => [d.kind, d.mode, d.closed, d.ctl.length]), [['spline', 'control', false, 5], ['spline', 'through', true, 5]]);
    assert(back[0].pts.length > 40 && back[1].pts.length > 40, 'chords made again');
    // edit, move, undo
    B.ed.modelChange(DR.changeDrafting([a.guid], { ctl: [...five, [5000, 500]] }));
    B.ed.modelChange(DR.moveDrafting([a.guid], 100, -100));
    assert.deepEqual(DR.readDrafting(B.w())[0].ctl[5], [5100, 400]);
    B.ed.undo(); B.ed.undo();
    assert.equal(DR.readDrafting(B.w())[0].ctl.length, 5);
    if (x3) continue;
    // DXF: a SPLINE each, with fit points for the through one
    const scene = { walls: [], symbols: [], rooms: [], drafting: DR.readDrafting(B.w()).map((d, i) => DR.draftingItem(d, i)) };
    const dxf = dec(new TextEncoder().encode(String(CAD.cadFile(CAD.planCad(scene, { units: 'mm' }), 'dxf').text ?? dec(CAD.cadFile(CAD.planCad(scene, { units: 'mm' }), 'dxf').bytes))));
    const g = dxf.split(/\r?\n/).map((x) => x.trim()), ents = g.flatMap((x, i) => (x === 'SPLINE' && g[i - 1] === '0' ? [i] : []));
    assert.equal(ents.length, 2, 'two SPLINE entities in the DXF');
    const count = (i, code) => { for (let k = i + 1; k < g.length; k += 2) { if (g[k] === code) return +g[k + 1]; if (g[k] === '0') break; } return null; };
    assert.equal(count(ents[0], '74'), 0); assert.equal(count(ents[1], '74'), 6, 'fit points: the five and the first again');
    const { readDwg } = await load('dwg/read.js');
    const dwg = await readDwg(CAD.cadFile(CAD.planCad(scene, { units: 'mm' }), 'dwg').bytes);
    const found = (dwg.blocks || []).flatMap((k) => k.entities || []).filter((e) => e.type === 'SPLINE');
    assert.deepEqual(found.map((e) => e.control.length), scene.drafting.map((d) => d.spline.ctrl.length), 'two SPLINE objects in the DWG, with their control points');
    // Properties › Closed
    B.ed.modelChange(DR.changeDrafting([a.guid], { closed: true }));
    assert(DR.readDrafting(B.w())[0].closed); B.ed.undo(); assert(!DR.readDrafting(B.w())[0].closed);
    // detail piece placed twice, mirrored: still splines
    const items = DP.plainItems(B.w(), DR.readDrafting(B.w()).map((d) => d.guid));
    const p = B.ed.modelChange(DP.savePiece({ name: 'Wave', base: [0, 0], items }));
    for (const x of [8000, 16000]) B.ed.modelChange(DP.placePiece({ piece: p.piece, view, level: L, at: [x, 0], mirror: x > 9000 }));
    const placed = DR.readDrafting(B.w()).filter((d) => d.kind === 'piece');
    assert.equal(placed.length, 2);
    const ex = DP.expandPiece(DP.readPieces(B.w())[0], placed[1]);
    assert(ex.every((it) => it.kind === 'spline' && it.pts.length > 40) && DR.draftingItem(ex[0], 1).spline, 'a placed piece draws its splines');
    // convert: one step, a polyline in its place; Trim cuts it
    n = B.ed.changes.length;
    B.ed.modelChange(DR.splineToPolyline([a.guid], 50));
    assert.equal(B.ed.changes.length, n + 1);
    const poly = DR.readDrafting(B.w()).find((d) => d.kind === 'lines');
    assert(poly && poly.pts.length > 60 && !DR.readDrafting(B.w()).some((d) => d.guid === a.guid));
    B.ed.modelChange(DR.addDrafting({ level: L, view, kind: 'lines', pts: [[2000, -2000], [2000, 2000]] }));
    const els = LE.readLineElements(B.w(), OPS.snapshotModel(B.ed).levels[0].id);
    const cut = els.find((e) => e.kind === 'draftline' && e.guid === poly.guid), edge = els.find((e) => e.kind === 'drawn' && Math.abs(e.a[0] - 2000) < 1e-6 && Math.abs(e.b[0] - 2000) < 1e-6);
    const r = TR.trimPlan(cut, edge, [500, 300]);
    assert(!r.error, r.error);
    B.ed.modelChange(LE.setLines([{ el: cut, guid: cut.guid, a: r.a, b: r.b, pts: r.pts }]));
    const after = DR.readDrafting(B.w()).find((d) => d.guid === poly.guid);
    assert(Math.abs(after.pts.at(-1)[0] - 2000) < 0.01 && after.pts.length < poly.pts.length, 'trimmed at the edge');
  }
  console.log('Drafting spline checks passed: curve, IFC4 / IFC2X3 round trip, DXF SPLINE, detail piece, Convert to polyline, Trim.');
}

// ---- MW.717 Trim and Break cut the spline itself: exact pieces, closed cuts, v:1 read, v:2 round trip, IFC4 and DXF knots ----
{
  const load = (f) => import(pathToFileURL(path.join(app, f)));
  const S = await load('drafting-spline.js'), CUT = await load('drafting-cut.js');
  const five = [[0, 0], [1000, 800], [2000, -200], [3000, 900], [4000, 0]];
  const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const range = (c) => [c.knots[c.degree], c.knots[c.ctrl.length]];
  const off = (piece, whole) => {   // the farthest any of 200 samples of the piece stands from the whole curve (mm)
    const [lo, hi] = range(piece);
    let m = 0;
    for (let i = 0; i <= 200; i++) { const p = S.evalCurve(piece, lo + (hi - lo) * i / 200); m = Math.max(m, gap(p, S.evalCurve(whole, S.paramNear(whole, p)))); }
    return m;
  };
  const ends = (c) => range(c).map((u) => S.evalCurve(c, u));
  for (const mode of S.SPLINE_MODES) for (const closed of [false, true]) {
    const c = S.splineCurve({ mode, pts: five, closed }), [lo, hi] = range(c), u = lo + (hi - lo) * 0.37, v = lo + (hi - lo) * 0.81;
    const pieces = closed ? [S.openAt(c, u), S.between(c, u, v), S.between(c, v, u)] : [...S.splitAt(c, u), S.subCurve(c, u, v)];
    for (const p of pieces) {
      assert(off(p, c) < 1e-6, `${mode} ${closed ? 'closed' : 'open'}: a piece stays on the curve`);
      assert.equal(p.knots.length, p.ctrl.length + p.degree + 1);
      assert(S.exactCurve(p.degree, p.ctrl, p.knots), 'a piece is a curve that reads back');
    }
    if (closed) assert(gap(...ends(pieces[0])) < 1e-9 && gap(ends(pieces[0])[0], S.evalCurve(c, u)) < 1e-9 && gap(ends(pieces[1])[1], ends(pieces[2])[0]) < 1e-9, 'a closed cut starts again at the cut');
    else assert(gap(ends(pieces[0])[1], ends(pieces[1])[0]) < 1e-9, 'two halves meet');
    for (const h of S.intersectSpline(c, { a: [1500, -3000], b: [1500, 3000] })) assert(Math.abs(h.p[0] - 1500) < 1e-7, 'a crossing is on the edge');
  }
  const c0 = S.splineCurve({ mode: 'through', pts: five });
  assert.equal(S.splitAt(c0, range(c0)[0] + 1e-9), null, 'no zero-length piece');
  assert(S.intersectSpline(c0, { c: [0, 0], r: 900, a0: 0, a1: 2 * Math.PI }).every((h) => Math.abs(Math.hypot(...h.p) - 900) < 1e-6), 'arc edge');
  assert(S.intersectSpline(c0, S.splineCurve({ mode: 'through', pts: [[500, -2000], [600, 2000]] })).length === 1, 'curve edge');

  // Trim: the clicked part goes; two crossings cut the stretch between them; an edge not met is refused
  const sh = CUT.shapeOf({ kind: 'spline', curve: c0, closed: false }), edge = { pts: [[3500, -3000], [3500, 3000]], t: 0 };
  const t1 = CUT.trimPlan(sh, edge, [3900, 100]);
  assert(t1.pieces.length === 1 && gap(ends(t1.pieces[0].curve)[0], five[0]) < 1e-9 && Math.abs(ends(t1.pieces[0].curve)[1][0] - 3500) < 1e-6, 'trimmed: the far end cut at the edge');
  const wave = { pts: [[-100, 200], [4100, 200]], t: 0 }, X = S.intersectSpline(c0, { a: wave.pts[0], b: wave.pts[1] });
  assert(X.length >= 3);
  const t2 = CUT.trimPlan(sh, wave, S.evalCurve(c0, (X[0].u + X[1].u) / 2));
  assert(t2.pieces.length === 2 && gap(ends(t2.pieces[0].curve)[1], X[0].p) < 1e-6 && gap(ends(t2.pieces[1].curve)[0], X[1].p) < 1e-6, 'only the stretch between the crossings beside the click goes');
  assert.equal(CUT.trimPlan(sh, { pts: [[9000, 0], [9000, 100]], t: 0 }, [3900, 100]).error, 'model.err.spline.extend');
  assert.equal(CUT.breakPlan(sh, range(c0)[0]).error, 'line.err.split.end');
  const shut = CUT.shapeOf({ kind: 'spline', curve: S.splineCurve({ mode: 'through', pts: five, closed: true }), closed: true });
  const a = shut.near(five[1]), b = shut.near(five[2]);
  const longer = CUT.breakPlan(shut, a, b).pieces[0].curve, clicked = CUT.breakPlan(shut, a, b, (a + b) / 2).pieces[0].curve;
  assert(S.curveLength(longer, ...range(longer)) > S.curveLength(clicked, ...range(clicked)), 'the longer side, or the side clicked');
  assert(S.paramNear(clicked, five[0]) !== undefined && gap(S.evalCurve(clicked, S.paramNear(clicked, five[0])), five[0]) > 100);
  const line = CUT.shapeOf({ kind: 'lines', pts: [[0, 0], [1000, 0], [1000, 1000]], closed: false });
  assert.deepEqual(CUT.breakPlan(line, 500, 1500).pieces.map((p) => p.pts), [[[0, 0], [500, 0]], [[1000, 500], [1000, 1000]]]);

  // in the file
  const WebIFC = await import(pathToFileURL(path.join(app, 'ifc/api.js')));
  const [{ IfcModel }, N, OPS, DR, CAD, DV] = await Promise.all(['ifc-model.js', 'new-model.js', 'model-ops.js', 'drafting.js', 'plan-cad.js', 'drafting-pieces.js'].map(load));
  const { IfcEditor } = await load('ifc-edit.js');
  const { ModelWriter } = await load('model-write.js');
  const quiet = (fn) => async (...x) => { const l = console.log; console.log = () => {}; try { return await fn(...x); } finally { console.log = l; } };
  const open_ = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((q) => eng.load(q))(bytes); const ed = new IfcEditor(WebIFC, eng); return { ed, w: () => new ModelWriter(WebIFC, ed.api, ed.mid) }; };
  const dec = (q) => new TextDecoder().decode(q);
  const A = await open_(new TextEncoder().encode(N.newBuilding({ name: 'Cut', levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: 'c.ifc', now: new Date('2026-12-13T12:00:00Z') })));
  const L = OPS.snapshotModel(A.ed).levels[0].guid, view = 'plan:' + L;
  const made = A.ed.modelChange(DR.addDrafting({ level: L, view, kind: 'spline', mode: 'through', ctl: five, style: 'A-WAVE' }));
  assert(/"v":1,"mode":"through"/.test(dec(A.ed.save())), 'an uncut spline stays version 1');
  const before = DR.readDrafting(A.w())[0], n = A.ed.changes.length;
  const half = CUT.shapeOf(before);
  A.ed.modelChange(DR.cutDrafting(made.guid, CUT.breakPlan(half, half.near(five[2])).pieces));
  assert.equal(A.ed.changes.length, n + 1, 'one cut, one undo step');
  let two = DR.readDrafting(A.w());
  assert(two.length === 2 && two.every((d) => d.kind === 'spline' && d.mode === 'exact' && d.style === 'A-WAVE' && d.view === view), 'two splines on the same style and view');
  assert(two[0].guid === made.guid && two.every((d) => off(d.curve, before.curve) < 1e-5));
  A.ed.undo();
  assert.deepEqual(DR.readDrafting(A.w()).map((d) => [d.mode, d.ctl.length]), [['through', 5]], 'Undo brings the whole spline back');
  A.ed.modelChange(DR.cutDrafting(made.guid, CUT.breakPlan(half, half.near(five[2])).pieces));
  two = DR.readDrafting(A.w());
  const saved = A.ed.save(), file = dec(saved);
  assert(/"v":2,"mode":"exact"/.test(file) && (file.match(/IFCBSPLINECURVEWITHKNOTS\(3,/g) || []).length === 2, 'IFC4: two B-spline curves, version 2');
  const B = await open_(saved), back = DR.readDrafting(B.w());
  assert.deepEqual(back.map((d) => [d.mode, d.deg, d.ctl.length, d.knots.length]), two.map((d) => [d.mode, d.deg, d.ctl.length, d.knots.length]));
  assert(back.every((d) => off(d.curve, before.curve) < 1e-5), 'opened again: the same curves');
  // the IfcBSplineCurveWithKnots takes the stored knots as they are
  for (const d of back) {
    const uniq = [...new Set(d.curve.knots)], nums = [...file.matchAll(/IFCBSPLINECURVEWITHKNOTS\(3,\([^)]*\),[^,]*,[^,]*,[^,]*,\(([^)]*)\),\(([^)]*)\)/g)].map((m) => m[2].split(',').map(Number));
    assert(nums.some((k) => k.length === uniq.length && k.every((x, i) => Math.abs(x - uniq[i]) < 1e-9)), 'the knots in the IFC');
  }
  // grips move control points; move, detail piece
  const ctl = back[0].ctl.map((q) => q.slice()); ctl[1][1] += 50;
  B.ed.modelChange(DR.changeDrafting([back[0].guid], { ctl }));
  B.ed.modelChange(DR.moveDrafting([back[0].guid], 10, 10));
  assert(Math.abs(DR.readDrafting(B.w())[0].ctl[1][1] - ctl[1][1] - 10) < 1e-6);
  B.ed.undo(); B.ed.undo();
  const p = B.ed.modelChange(DV.savePiece({ name: 'Half', base: [0, 0], items: DV.plainItems(B.w(), [back[1].guid]) }));
  B.ed.modelChange(DV.placePiece({ piece: p.piece, view, level: L, at: [9000, 0] }));
  assert(DV.expandPiece(DV.readPieces(B.w())[0], DR.readDrafting(B.w()).find((d) => d.kind === 'piece'))[0].pts.length > 10, 'a cut piece saves as a detail piece');
  // DXF: SPLINE with the same knots
  const scene = { walls: [], symbols: [], rooms: [], drafting: back.map((d, i) => DR.draftingItem(d, i)) };
  const out = CAD.cadFile(CAD.planCad(scene, { units: 'mm' }), 'dxf'), g = String(out.text ?? dec(out.bytes)).split(/\r?\n/).map((x) => x.trim());
  const ents = g.flatMap((x, i) => (x === 'SPLINE' && g[i - 1] === '0' ? [i] : []));
  assert.equal(ents.length, 2);
  ents.forEach((i, j) => {
    const knots = [];
    for (let k = i + 1; k < g.length; k += 2) { if (g[k] === '0') break; if (g[k] === '40') knots.push(+g[k + 1]); }
    assert(knots.length === back[j].knots.length && knots.every((x, m) => Math.abs(x - back[j].knots[m]) < 1e-9), 'DXF SPLINE knots');
  });
  console.log('Spline cutting checks passed: split, closed cut, Trim, Break, v:1 / v:2 round trip, IFC4 and DXF knots, detail piece.');
}
