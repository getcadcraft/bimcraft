/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1366: the freeform cage and its tools (no DOM). node tools/bimcraft-test/mass-cage-test.mjs */
const D = '../../public_html/assets/apps/bimcraft/dev/';
const C = await import(D + 'mass-cage.js');
const T = await import(D + 'mass-cage-tools.js');
const { measure } = await import(D + 'mass-faces.js');
let pass = 0, fail = 0;
const ok = (what, c, extra) => { if (c) pass++; else { fail++; console.log('FAIL', what, extra ?? ''); } };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const throwsKey = (fn, key, what) => { try { fn(); ok(what, false, 'did not throw'); } catch (e) { ok(what, e.key === key, e.key || e.message); } };
const top = (c) => c.f.map((_, i) => i).filter((i) => C.faceNormalOf(c, i)[2] > 0.999).sort((a, b) => c.v[c.f[b][0]][2] - c.v[c.f[a][0]][2])[0];
const closed = (c, what) => ok(what + ': closed', !C.closedProblem(c) && !C.closedProblem(C.limitOfCage(c)) && !C.crossesItself(c));

const box = { pts: [[0, 0], [20000, 0], [20000, 30000], [0, 30000]], z0: 0, h: 40000 };
const cage = C.cageOfSolid(box);
closed(cage, 'box');
const m0 = C.measureCage(cage, 4000), mp = measure(box, 4000);
for (const k of ['footprint_m2', 'gross_m2', 'volume_m3', 'floors', 'envelope_m2']) ok('box ' + k + ' as measure', near(m0[k], mp[k], 0.01), [m0[k], mp[k]]);

// setback: inset the top by 3 m, extrude the inner face 8 m
const a = T.inset(cage, [top(cage)], 3000);
closed(a, 'inset');
ok('inset keeps the volume', near(C.measureCage(a, 4000).volume_m3, 24000, 0.01));
const b = T.extrude(a, [top(a)].map(() => a.f.map((_, i) => i).find((i) => C.faceNormalOf(a, i)[2] > 0.999 && C.faceArea(a, i) === 14000 * 24000)), 8000);
closed(b, 'extrude');
ok('setback volume by hand', near(C.measureCage(b, 4000).volume_m3, 26688, 26.7), C.measureCage(b, 4000).volume_m3);
ok('setback floors', C.measureCage(b, 4000).floors === 12 && near(C.measureCage(b, 4000).floorAreas_m2[11], 336, 0.01) && near(C.measureCage(b, 4000).floorAreas_m2[0], 600, 0.01));
ok('zero extrude makes nothing', T.extrude(b, [0], 0).f.length === b.f.length);
// taper the new top to 50 percent: 7 x 12
const t = T.taper(b, [top(b)], { percent: 50 });
closed(t, 'taper');
const tp = t.f[top(t)].map((i) => t.v[i]), xs = tp.map((p) => p[0]), ys = tp.map((p) => p[1]);
ok('tapered top 7 x 12', near(Math.max(...xs) - Math.min(...xs), 7000, 1) && near(Math.max(...ys) - Math.min(...ys), 12000, 1));
ok('taper by angle leans', (() => { const q = T.taper(b, [top(b)], { angle: 10 }); const P = q.f[top(q)].map((i) => q.v[i][0]); return Math.max(...P) - Math.min(...P) < 14000 - 2000; })());
throwsKey(() => T.taper(b, [top(b)], { percent: 0 }), 'model.err.massfree.taper', 'taper below 1 percent refused');
throwsKey(() => T.inset(b, [top(b)], 8000), 'model.err.massfree.inset', 'collapsing inset refused');
throwsKey(() => T.extrude(cage, [top(cage)], -50000), 'model.err.massfree.cross', 'push through refused');
// move a top corner down 2 m: the face splits, stays closed
const corner = t.f[top(t)][0];
const mv = T.move(t, { points: [corner] }, [0, 0, -2000]);
ok('point move splits bent faces', mv.split >= 1, mv.split);
closed(mv.cage, 'point move');
// subdivide level 2
const s = T.setLevel(mv.cage, 2), ms = C.measureCage(s, 4000), mm = C.measureCage(mv.cage, 4000);
closed(s, 'subdivide');
const lim = C.limitOfCage(s), foot = C.sliceAt(lim, 0.01).area / 1e6;
ok('footprint unchanged', near(foot, 600, 1), foot);
ok('ground points on the outline', lim.v.filter((p) => Math.abs(p[2]) < 0.01).every((p) => p[0] > -0.01 && p[0] < 20000.01));
ok('smoothed volume lower, above 60 percent', ms.volume_m3 < mm.volume_m3 && ms.volume_m3 > 0.6 * mm.volume_m3, ms.volume_m3 / mm.volume_m3);
ok('floor areas are the slices', ms.floorAreas_m2.every((v, k) => near(v, C.sliceAt(lim, ms.base + (k + 0.5) * 4000).area / 1e6, 0.01)));
throwsKey(() => T.setLevel(s, 4), 'model.err.massfree.level', 'level above 3 refused');
// split picked faces, sharp edges
const sp = T.splitFaces(b, [top(b)]);
closed(sp, 'split'); ok('split makes four', sp.f.length === b.f.length + 3 && near(C.measureCage(sp, 4000).volume_m3, 26688, 1));
const sh = T.toggleSharp(cage, ['0,1']);
ok('sharp on and off', sh.crease.length === 1 && T.toggleSharp(sh, ['0,1']).crease.length === 0);
// round trip
const back = C.readCage(JSON.parse(JSON.stringify(C.cageJSON(s))));
ok('store and read', back && back.level === 2 && back.crease.length === s.crease.length && back.corner.length === s.corner.length && near(C.measureCage(back, 4000).volume_m3, ms.volume_m3, 0.1));
// move faces; as one region
const two = T.splitFaces(cage, [top(cage)]), tops = two.f.map((_, i) => i).filter((i) => C.faceNormalOf(two, i)[2] > 0.999);
closed(T.inset(two, tops, 2000, { region: true }), 'region inset');
ok('region inset one ring', T.inset(two, tops, 2000, { region: true }).f.length === two.f.length + 8);
ok('each alone', T.inset(two, tops, 2000).f.length === two.f.length + 16);
closed(T.extrude(two, [tops[0], tops[1]], 3000), 'region extrude');
// pulled blocks join into one cage
for (const [name, solid, vol] of [
  ['block on a side', { bodies: [box, { pts: [[20000, 5000], [25000, 5000], [25000, 15000], [20000, 15000]], z0: 8000, h: 8000 }] }, 24400],
  ['block on the roof', { bodies: [box, { pts: [[5000, 5000], [15000, 5000], [15000, 15000], [5000, 15000]], z0: 40000, h: 4000 }] }, 24400],
  ['block beside, full height', { bodies: [box, { pts: [[20000, 0], [25000, 0], [25000, 30000], [20000, 30000]], z0: 0, h: 40000 }] }, 30000],
]) {
  try {
    const c = C.cageOfSolid(solid);
    closed(c, name);
    ok(name + ' volume', near(C.measureCage(c, 4000).volume_m3, vol, 0.1), C.measureCage(c, 4000).volume_m3);
    if (name.includes('beside')) ok('full height joins to a box', c.f.length === 6, c.f.length);
  } catch (e) { ok(name, false, e.stack); }
}
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
