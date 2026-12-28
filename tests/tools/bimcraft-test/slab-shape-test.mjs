/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft.mjs --shape` (MW.1655): the slab shaped by points (floor-shape.js): the body, volumes, openings, save and
 * reopen, one undo step, moves and reshapes, the finish with falls on top; point copy and paste; the ground's break lines; regions.
 */
import path from 'node:path';

export async function shapeMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (c, label, d = '') => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + label + (!c && d !== '' ? ' (' + JSON.stringify(d).slice(0, 500) + ')' : '')); };
  const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
  const imp = (f) => import(path.join(APP, f));
  const N = await imp('new-model.js'), OPS = await imp('model-ops.js'), { IfcEditor } = await imp('ifc-edit.js'), { ModelWriter } = await imp('model-write.js');
  const F = await imp('model-floors.js'), FM = await imp('floor-falls-model.js'), S = await imp('floor-shape.js'), ME = await imp('model-floor-edit.js');
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const wr = (ed) => new ModelWriter(WebIFC, ed.api, ed.mid);
  async function load(bytes) {
    const eng = await quiet(IfcModel.create)(WebIFC, null);
    const model = await quiet((b) => eng.load(b))(bytes);
    return { eng, model, ed: new IfcEditor(WebIFC, eng) };
  }
  async function drawn(ed, set) {
    const { model } = await load(ed.save());
    let v = 0, lo = Infinity, hi = -Infinity;
    for (const b of model.batches) for (let i = 0; i < b.elems.ids.length; i++) if (set.has(b.elems.ids[i])) {
      const P = b.positions, I = b.indices;
      for (let k = b.elems.t0[i]; k < b.elems.t0[i] + b.elems.tn[i]; k++) { const a = I[k * 3] * 3, c = I[k * 3 + 1] * 3, d = I[k * 3 + 2] * 3; v += (P[a] * (P[c + 1] * P[d + 2] - P[c + 2] * P[d + 1]) - P[a + 1] * (P[c] * P[d + 2] - P[c + 2] * P[d]) + P[a + 2] * (P[c] * P[d + 1] - P[c + 1] * P[d])) / 6; for (const q of [a, c, d]) { lo = Math.min(lo, P[q + 1]); hi = Math.max(hi, P[q + 1]); } }
    }
    return { v, lo, hi };
  }
  const key = (fn) => { try { fn(); return ''; } catch (e) { return e.key || e.message; } };

  const text = N.newBuilding({ name: 'Shape', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 's.ifc', now: new Date('2026-12-25T12:00:00Z') });
  const { ed } = await load(new TextEncoder().encode(text));
  const L1 = OPS.snapshotModel(ed).levels[0].guid;
  const run = (op) => ed.modelChange(op, { label: 'x' });
  run(F.placeDrawnFloor({ storey: L1, points: rect(0, 0, 6000, 4000), kind: 'concrete', thickness: 200 }));
  const floors = () => F.readDrawnFloors(wr(ed));
  const floor = () => floors()[0];
  const g = floor().guid;
  const dip = { under: 'follow', least: 50, points: [{ p: [3000, 2000], h: -40 }], corners: [], lines: [] };

  console.log('== MW.1655 (a): the warped slab');
  run(F.changeDrawnFloor(g, { shape: dip }));
  let f = floor();
  ok(f.shape && f.shape.under === 'follow' && near(f.shape.points[0].h, -40) && f.shape.corners.length === 4, 'the shape is read back', f.shape);
  let s = S.solidOf(f);
  ok(near(s.volume, 24e6 * 200, 1) && near(s.thinnest, 200), 'underside follows: volume = area x thickness', s.volume);
  let d = await drawn(ed, new Set([f.id]));
  ok(near(d.v, 4.8, 1e-4) && near(d.hi - d.lo, 0.24, 1e-3), 'the 3D body: 4.8 m3, its underside dips to -240', d);
  run(F.changeDrawnFloor(g, { shape: { ...dip, under: 'flat' } }));
  f = floor(); s = S.solidOf(f);
  const wantFlat = 24e6 * 200 - 24e6 * 40 / 3;
  ok(near(s.volume, wantFlat, 100) && near(s.thinnest, 160), 'flat underside: the volume falls by the pyramid, 160 at the middle', [s.volume, wantFlat, s.thinnest]);
  d = await drawn(ed, new Set([f.id]));
  ok(near(d.v, wantFlat / 1e9, 1e-4) && near(d.hi - d.lo, 0.2, 1e-3), 'the 3D body says the same, underside flat at -200', d);
  const LQ = await imp('layer-quantities.js');
  const lq = LQ.layerQuantities({ walls: [] }, LQ.layerInputs(wr(ed), { walls: [] }, () => null)).filter((r) => r.element === 'floor');
  ok(lq.length === 1 && near(lq[0].volume, wantFlat, 100), 'the materials quantities count the shaped volume', lq.map((r) => r.volume));
  // the app's own section cut through the middle of the drawn body (viewer metres → plan mm)
  const { modelTriangles, projectView } = await imp('res-views.js');
  const thickAtMiddle = async () => {
    const { model } = await load(ed.save()), id = floor().id;
    const els = modelTriangles(model, [1000, 0, 0, 0, 0, 0, 1000, 0, 0, -1000, 0, 0, 0, 0, 0, 1]).filter((e) => e.key - (model.keyBase || 0) === id);
    const xs = [], ys = [];
    for (const e of els) for (let i = 0; i < e.tris.length; i += 3) { xs.push(e.tris[i]); ys.push(e.tris[i + 1]); }
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    const v = projectView(els, { dir: [0, 1], cut: { o: [mx, my] } });   // exactly through the point
    const pts = v.cuts.flatMap((c) => c.loops.flat());
    const mid = pts.filter((q) => Math.abs(q[0] - mx) < 2).map((q) => q[1]), all = pts.map((q) => q[1]);
    return { mid: Math.max(...mid) - Math.min(...mid), all: Math.max(...all) - Math.min(...all), n: pts.length };
  };
  let sc = await thickAtMiddle();
  ok(near(sc.mid, 160, 0.5) && near(sc.all, 200, 0.5), 'a section: 160 at the middle, 200 at the ends', sc);
  ed.undo();
  sc = await thickAtMiddle();
  ok(near(sc.mid, 200, 0.5) && near(sc.all, 240, 0.5), 'a section with the underside following: 200 at the middle, dipped 40', sc);
  ok(floor().shape.under === 'follow', 'one Undo: the underside follows again');
  ed.undo();
  ok(!floor().shape, 'one more Undo: a flat slab again', floor().shape);
  ok(key(() => run(F.changeDrawnFloor(g, { shape: { ...dip, under: 'flat', least: 170 } }))) === 'shape.err.thin', 'a flat underside thinner than the least thickness is refused');
  ok(key(() => run(F.changeDrawnFloor(g, { shape: { ...dip, points: [{ p: [3000, 2000], h: -3000 }] } }))) === 'shape.err.range', 'out of range refused');

  console.log('== (b): openings, outline changes, finish');
  run(F.changeDrawnFloor(g, { shape: dip }));
  run(F.addFloorOpening(g, rect(500, 500, 1500, 1500)));
  f = floor(); s = S.solidOf(f);
  ok(near(s.volume, 23e6 * 200, 10), 'an opening is cut from the net volume (follow)', s.volume);
  d = await drawn(ed, new Set([f.id]));
  ok(near(d.v, 4.6, 1e-3), 'and from the 3D body', d.v);
  run(F.changeDrawnFloor(g, { shape: { ...dip, under: 'flat' } }));
  f = floor(); s = S.solidOf(f);
  d = await drawn(ed, new Set([f.id]));
  ok(near(d.v, s.volume / 1e9, 2e-3), 'flat underside with an opening: the 3D body matches', [d.v, s.volume / 1e9]);
  run(F.changeDrawnFloor(g, { shape: dip }));
  run(ME.reshapeDrawnFloor(g, rect(0, 0, 8000, 4000)));
  f = floor();
  ok(f.shape.points.length === 1 && near(f.shape.points[0].p[0], 3000) && f.shape.corners.length === 4, 'a redrawn outline keeps the points still inside', f.shape);
  run(ME.reshapeDrawnFloor(g, rect(0, 0, 2000, 4000)));
  ok(floor().shape.points.length === 0, 'and drops those outside');
  ed.undo(); ed.undo();
  run(FM.setFalls(g, { mode: 'heights', edge: 30, points: [], corners: [null, null, null, null], lines: [], drains: [] }));
  f = floor();
  let x = FM.readFalls(wr(ed))[0];
  let m = FM.fallsOf(f, x.falls);
  ok(near(Math.min(...m.closed.points.map((p) => p[2])), -40) && near(m.stats.volume, 23e6 * 30, 1), 'a finish on the shaped slab sits on the warped top', [m.stats.volume]);
  d = await drawn(ed, new Set([x.id]));
  ok(near(d.v, 23e6 * 30 / 1e9, 1e-4) && near(d.hi - d.lo, 0.07, 1e-3), 'its body lies on the dip', d);
  run(F.changeDrawnFloor(g, { shape: null }));
  x = FM.readFalls(wr(ed))[0];
  ok(!floor().shape && near(Math.min(...FM.fallsOf(floor(), x.falls).closed.points.map((p) => p[2])), 0), 'shape off: slab and finish flat again');
  ed.undo();

  console.log('== (c): save, reopen, copy');
  const again = await load(ed.save());
  const f2 = F.readDrawnFloors(wr(again.ed))[0];
  ok(f2.shape && near(f2.shape.points[0].h, -40) && near(S.solidOf(f2).volume, S.solidOf(floor()).volume, 1), 'reopened: the points come back', f2.shape);
  run((ed2) => new ModelWriter(ed2.W, ed2.api, ed2.mid).run((w) => F.writeDrawnFloor(w, { storey: L1, points: rect(10000, 0, 16000, 4000), kind: 'concrete', thickness: 200, shape: floor().shape })));
  const c = floors()[1];
  ok(c.shape && near(c.shape.points[0].p[0], 13000) && near(c.shape.points[0].h, -40), 'a copy of the floor carries its shape with it', c.shape);

  const rest = await import('./slab-paste-test.mjs').catch(() => null);
  if (rest) await rest.pasteTests({ APP, ed, run, floors, wr, ok, near, key, drawn, load, L1, quiet });
  console.log(`${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}
