/* SPDX-License-Identifier: Apache-2.0 */
/** The second half of `node bin/test-bimcraft.mjs --shape` (MW.1655): copy and paste of shape points, the ground's break lines and regions. */
import path from 'node:path';

export async function pasteTests({ APP, ed, run, floors, wr, ok, near, load, L1 }) {
  const imp = (f) => import(path.join(APP, f));
  const F = await imp('model-floors.js'), P = await imp('slab-points.js'), S = await imp('floor-shape.js');
  const T = await imp('res-terrain.js'), RG = await imp('res-terrain-regions.js'), QS = await imp('quantity-schedules.js');
  const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

  console.log('== MW.1655 (d): copy and paste between floors');
  run(F.placeDrawnFloor({ storey: L1, points: rect(20000, 0, 26000, 4000), kind: 'concrete', thickness: 200, use: 'roof' }));
  const src = floors()[0], roof = floors().find((f) => f.use === 'roof');
  const set = P.copyFloor(src);
  const r = P.pasteOnFloor(set, roof, [20000, 0]);
  ok(!r.err && r.pasted === 5 && r.left === 0 && near(r.shape.points[0].p[0], 23000) && near(r.shape.points[0].h, -40), 'the same dip on a flat roof', r);
  run(F.changeDrawnFloor(roof.guid, { shape: r.shape }));
  ok(near(S.solidOf(floors().find((f) => f.guid === roof.guid)).zMin, -40 + roof.offset), 'written on the roof');
  const off = P.pasteOnFloor(set, roof, [23500, 2500]);
  ok(!off.err && off.left > 0, 'points outside the outline are left out and counted', off);
  ok(P.pasteOnFloor(set, roof, [90000, 90000]).err === 'shape.err.pasteoff', 'none on the floor: said');

  console.log('== (e): the ground');
  await T.loadTin();
  const spots = [];
  for (const x of [-10000, 0, 10000, 20000]) for (const y of [-10000, 0, 10000]) spots.push({ x, y, z: -300 });
  run(T.placeTerrain({ source: 'sketch', points: spots, interval: 500 }));
  const trn = () => T.readTerrain(wr(ed));
  const vol = () => trn().layerVolumes.reduce((a, v) => a + v, 0);
  const before = vol(), n0 = T.groundPoints(trn()).length;
  const g = P.pasteOnGround(set, [1000, 1000], -300);
  ok(g.points.length === 5 && near(g.points[4].z, -340) && near(g.points[0].z, -300) && g.lines.length === 4, 'heights from the base point; the sides are break lines', g);
  run(T.editPoints(trn().guid, g));
  ok(T.groundPoints(trn()).length === n0 + 5 && T.groundLines(wr(ed), trn()).length === 4, 'five points and four break lines on the ground', [T.groundPoints(trn()).length, T.groundLines(wr(ed), trn())]);
  const surf = () => T.finishedSurface(wr(ed));
  ok(near(surf().elevationAt(4000, 3000), -340, 0.5) && near(surf().elevationAt(1000, 3000), -300, 0.5) && near(surf().elevationAt(500, 3000), -300, 0.5), 'a hollow, flat outside its break lines', [surf().elevationAt(4000, 3000), surf().elevationAt(500, 3000)]);
  const hollow = before - vol(), want = 6 * 4 * 0.04 / 3;
  ok(near(hollow + 30 * 20 * 0.04, want, 0.01), 'the ground lost the pyramid (and its base went 40 mm lower with its low point)', [hollow, want]);
  const faces = T.shapedFaces(trn()).faces, pts = T.shapedFaces(trn()).pts;
  const has = (a, b) => faces.some((f) => f.includes(a) && f.includes(b));
  ok(T.groundLines(wr(ed), trn()).every(([a, b]) => has(a, b)), 'the triangles keep the lines as edges', pts.length);
  ed.undo();
  ok(T.groundPoints(trn()).length === n0 && near(vol(), before, 0.001), 'one Undo removes the hollow');
  const back = P.copyGround(T.groundPoints(trn()), []);
  const onF = P.pasteOnFloor(back, roof, [20000, 0]);
  ok(onF.err || onF.shape, 'ground to floor answers', onF);

  console.log('== (f): a region with height, material and color');
  const whole = vol();
  run(RG.placeRegion({ points: rect(0, 0, 8000, 3000), kind: 'gravel', depth: 150, lift: 20, material: 'Asphalt' }));
  const rg = () => RG.readRegions(wr(ed))[0];
  ok(near(rg().depth, 150) && near(rg().lift, 20) && rg().material === 'Asphalt', 'height and material are read back', rg());
  const q = RG.rgQuantities(wr(ed), rg());
  ok(near(q.volume, 24 * 0.15, 0.01), 'region volume', q);
  ok(near(whole - vol(), 24 * 0.13, 0.02), 'the ground is down by what the region takes below the old surface', [whole - vol(), 24 * 0.13]);
  run(RG.changeRegion(rg().guid, { lift: 0 }));
  ok(near(whole - vol(), 24 * 0.15, 0.02), 'at height 0 the ground is down by the region\'s whole volume', whole - vol());
  run(RG.changeRegion(rg().guid, { colour: '#ff0000', lift: 20 }));
  const again = await load(ed.save());
  const r2 = RG.readRegions(wr(again.ed))[0];
  ok(r2.colour === '#ff0000' && near(r2.lift, 20) && r2.material === 'Asphalt' && near(r2.depth, 150), 'reopened: color, height, material, depth kept', r2);
  const rows = QS.regionInputs(wr(again.ed));
  ok(rows.length === 1 && rows[0].material === 'Asphalt' && near(rows[0].volume / 1e9, 3.6, 0.01), 'the schedule has the region', rows);
  run(RG.removeRegions([rg().guid]));
  ok(near(vol(), whole, 0.001), 'removed: the ground is whole again', [vol(), whole]);
  for (const [name, ring] of [['a slanted triangle', [[1000, 1000], [9000, 1000], [9000, 4000]]], ['an L', [[-5000, -5000], [3000, -5000], [3000, -2000], [0, -2000], [0, 3000], [-5000, 3000]]], ['one across many ground triangles', [[-8000, -8000], [17000, -6000], [15000, 7000], [-2000, 9000]]]]) {
    run(RG.placeRegion({ points: ring, kind: 'gravel', depth: 150, lift: 0 }));
    const a = RG.rgQuantities(wr(ed), rg()).area;
    ok(near(whole - vol(), a * 0.15, 0.02), name + ': the ground is down by the region', [whole - vol(), a * 0.15]);
    run(RG.removeRegions([rg().guid]));
  }
}
