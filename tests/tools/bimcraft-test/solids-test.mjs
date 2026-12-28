// SPDX-License-Identifier: Apache-2.0
/**
 * Free solids (MW.1658). node tools/bimcraft-test/solids-test.mjs
 * A new building, a wall and a floor; the volumes are read from the engine's own mesh. Hand values beside each check.
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { register } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === 'manifold-3d') return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)}, shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
(await import(path.join(APP, 'i18n.js'))).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const W = await import(path.join(APP, 'ifc/api.js'));
const { IfcModel } = await import(path.join(APP, 'ifc-model.js'));
const N = await import(path.join(APP, 'new-model.js'));
const OPS = await import(path.join(APP, 'model-ops.js'));
const MW = await import(path.join(APP, 'model-walls.js'));
const SM = await import(path.join(APP, 'solids-model.js'));
const SO = await import(path.join(APP, 'solids-ops.js'));
const SH = await import(path.join(APP, 'solids-shape.js'));
const CM = await import(path.join(APP, 'cutters-model.js'));
const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
let bad = 0, good = 0;
const ok = (cond, label, d = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); };
const rel = (a, b, e = 0.01) => Math.abs(a - b) <= e * Math.abs(b);
const throwsKey = (fn, key) => { try { fn(); return false; } catch (e) { return e.key === key ? e : (console.log(e.key || e.message), false); } };

console.log('== Shape');
const L = [[0, 0], [2000, 0], [2000, 800], [800, 800], [800, 2000], [0, 2000]];   // 1.6 + 0.96 = 2.56 m²
ok(rel(SH.ringArea(SH.outlineRing(L)), 2.56e6, 1e-9), 'L outline 2.56 m²');
const m0 = SH.extrudeMesh(SH.outlineRing(L), 1200, 300, 0);
ok(rel(SH.meshVolume(m0), 2.56e6 * 1500, 1e-9), 'untapered mesh volume, both ways, outward');
const m5 = SH.extrudeMesh(SH.outlineRing(L), 1200, 300, 5);
ok(m5 && SH.meshVolume(m5) < 2.56e6 * 1500 && SH.meshVolume(m5) > 2.56e6 * 1500 * 0.8, 'tapered mesh is smaller');
const edges = new Map();
for (let i = 0; i < m5.indices.length; i += 3) for (let k = 0; k < 3; k++) { const a = m5.indices[i + k], b = m5.indices[i + (k + 1) % 3], key = a < b ? a + '-' + b : b + '-' + a; edges.set(key, (edges.get(key) || 0) + (a < b ? 1 : -1)); }
ok([...edges.values()].every((v) => v === 0), 'tapered mesh closed and consistently wound');
const mt = SH.maxTaper(SH.outlineRing(L), 1200);
ok(SH.offsetRing(SH.outlineRing(L), 1200 * Math.tan(mt * Math.PI / 180)) && !SH.offsetRing(SH.outlineRing(L), 1200 * Math.tan((mt + 0.5) * Math.PI / 180)), 'max taper ' + mt + '° is the limit (400 mm = half the 800 leg at 18.4°)', mt);
ok(rel(SM.exactArea(SH.circleOutline([0, 0], 500)), Math.PI * 250000, 1e-9), 'circle area exact');

const text = N.newBuilding({ name: 'Solids', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 's.ifc', now: new Date('2026-12-25T08:00:00Z') });
const quiet = (f) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await f(...a); } finally { console.log = l; console.warn = w; } };
const engine = await quiet((x) => IfcModel.create(x, null))(W);
await quiet((b) => engine.load(b))(new TextEncoder().encode(text));
const ed = new IfcEditor(W, engine);
let snap = OPS.snapshotModel(ed);
const [L1, L2] = snap.levels.map((l) => l.guid);
ed.modelChange(OPS.drawWalls({ storey: L1, segs: [{ a: [0, 0], b: [4000, 0] }], typeKey: MW.typeAt('int-2x4', 150), height: 3000 }));
const wall = OPS.snapshotModel(ed).walls[0];
const mw = () => new ModelWriter(ed.W, ed.api, ed.mid);
const solids = () => SM.readSolids(mw());
const one = (g) => solids().find((s) => s.guid === g);
const plan = (z = 0) => ({ o: [6000, 3000, z], x: [1, 0, 0], n: [0, 0, 1] });
const add = (spec) => { const before = new Set(solids().map((s) => s.guid)); ed.modelChange(SO.placeSolidOp(spec)); return solids().find((s) => !before.has(s.guid)); };

console.log('== Extrude both ways, then a taper');
const a = add({ storey: L1, frame: plan(), kind: 'extrude', outline: L, d1: 1200, d2: 300 });
ok(a && rel(a.volume, 2.56 * 1.5, 0.001), 'volume 2.56 × 1.5 = 3.84 m³', a?.volume);
const pts = () => CM.worldPoints(mw(), one(a.guid).id);
const zr = () => { const z = pts().map((p) => p[2]); return [Math.min(...z), Math.max(...z)]; };
ok(rel(zr()[1], 1200, 0.001) && rel(zr()[0], -300, 0.001), 'from -300 to 1200', zr());
ed.modelChange(SO.changeSolidOp(a.guid, { taper: 5 }));
ok(one(a.guid).rec.taper === 5 && rel(one(a.guid).volume, SM.recipeVolume(one(a.guid).rec) / 1e9, 0.001) && one(a.guid).volume < 3.84, 'tapered face set, volume from the mesh', one(a.guid).volume);
ok(/IFCTRIANGULATEDFACESET/.test(new TextDecoder().decode(ed.api.SaveModel(ed.mid))), 'written as a face set');
const err = throwsKey(() => ed.modelChange(SO.changeSolidOp(a.guid, { taper: 40 })), 'model.err.solid.taper');
ok(err && err.fill.max > 5 && err.fill.max < 40, 'a taper that crosses itself is refused with the largest that works', err?.fill);
ed.modelChange(SO.changeSolidOp(a.guid, { taper: 0, outline: [[0, 0], [1000, 0], [1000, 1000], [0, 1000]] }));
ok(rel(one(a.guid).volume, 1.5, 0.001), 'the outline is edited: 1 × 1 × 1.5 m³', one(a.guid).volume);
ed.modelChange(SO.changeSolidOp(a.guid, { category: 'furniture' }));
ok(one(a.guid) && one(a.guid).rec.category === 'furniture' && rel(one(a.guid).volume, 1.5, 0.001), 'the category changes the class, the GlobalId stays');
ed.modelChange(SO.moveSolidOp(a.guid, [500, 0, 100]));
ok(Math.abs(one(a.guid).frame.o[0] - 6500) < 0.1 && Math.abs(zr()[0] + 200) < 0.5, 'moved');

console.log('== Turned');
const prof = [[100, 0], [500, 0], [500, 300], [100, 300]];   // about x = 0: 2π × 0.3 × 0.4 × 0.3
const upright = { o: [9000, 3000, 0], x: [1, 0, 0], n: [0, -1, 0] };
const t = add({ storey: L1, frame: upright, kind: 'turn', outline: prof, axis: [0, 0, 0, 1000], angle: 360 });
const full = 2 * Math.PI * 0.3 * 0.4 * 0.3;
ok(t && rel(t.volume, full, 0.02), 'full turn ' + full.toFixed(4) + ' m³', t?.volume);
ed.modelChange(SO.changeSolidOp(t.guid, { angle: 180 }));
ok(rel(one(t.guid).volume, full / 2, 0.02), 'half turn', one(t.guid).volume);
ok(throwsKey(() => ed.modelChange(SO.changeSolidOp(t.guid, { axis: [300, 0, 300, 1000] })), 'model.err.solid.axisside'), 'an axis through the profile is refused');

console.log('== A round cut through the wall');
const wv = () => CM.volumeOf(mw(), wall.id);
const V0 = wv();
const sect = { o: [2000, 0, 1500], x: [1, 0, 0], n: [0, -1, 0] };
const c = add({ storey: L1, frame: sect, kind: 'extrude', outline: SH.circleOutline([0, 0], 300), d1: 400, d2: 400, cut: true });
const hole = Math.PI * 0.09 * 0.15;
ok(c && rel(V0 - wv(), hole, 0.03), 'the wall loses π × 0.3² × 0.15 = ' + hole.toFixed(4), V0 - wv());
ok(CM.readCutters(mw()).filter((x) => x.ofSolid === c.guid).length === 1, 'one hidden cutting solid');
ed.modelChange(SO.moveSolidOp(c.guid, [800, 0, 0]));
const xs = (id) => CM.worldPoints(mw(), id).map((p) => p[0]);
ok(rel(V0 - wv(), hole, 0.03) && CM.readCutters(mw()).filter((x) => x.ofSolid).length === 1, 'moved: the hole moves with it', V0 - wv());
const before = V0 - wv();
const undone = ed.undo ? ed.undo() : null; void undone;
ok(rel(V0 - wv(), before, 0.01) && Math.abs(one(c.guid).frame.o[0] - 2000) < 0.1, 'one Undo puts solid and hole back', one(c.guid)?.frame.o);
ed.modelChange(SO.changeSolidOp(c.guid, { cut: false }));
ok(Math.abs(V0 - wv()) < 1e-6 && !CM.readCutters(mw()).some((x) => x.ofSolid), 'not a cut any more: the wall is whole');
ed.modelChange(SO.changeSolidOp(c.guid, { cut: true }));
ed.modelChange(SO.removeSolidsOp([c.guid]));
ok(Math.abs(V0 - wv()) < 1e-6 && !CM.readCutters(mw()).some((x) => x.ofSolid), 'deleted: the wall is whole, no record left');

console.log('== Up to a face');
ed.modelChange(OPS.placeFloor({ storey: L2, seed: [11000, 7500], loop: { poly: [[9000, 6000], [13000, 6000], [13000, 9000], [9000, 9000]], holes: [] } }));
const floorId = () => CM.candidatesOf(mw()).find((x) => x.kind === 'floor' || x.kind === 'drawnfloor');
const fl = floorId();
ok(!!fl, 'a floor above', fl);
const fz = () => Math.min(...CM.worldPoints(mw(), fl.id).map((p) => p[2]));
const under = fz();
const face = SM.faceAlong(mw(), fl.guid, [10500, 7500, 0], [0, 0, 1]);
ok(face && Math.abs(face.point[2] - under) < 1 && face.normal[2] < -0.99, 'the underside is found', face);
const u = add({ storey: L1, frame: { o: [10000, 7000, 0], x: [1, 0, 0], n: [0, 0, 1] }, kind: 'extrude', outline: [[0, 0], [1000, 0], [1000, 1000], [0, 1000]], d1: 100, d2: 0, limit: { guid: fl.guid, point: face.point, normal: face.normal, side: 1 } });
ok(u && Math.abs(u.rec.d1 - under) < 1, 'depth is the distance to the face (' + under + ')', u?.rec.d1);
ed.modelChange(OPS.changeLevel(L2, { elevation: 3500 }));
ok(Math.abs(fz() - under - 500) < 1 && Math.abs(one(u.guid).rec.d1 - under - 500) < 1, 'the floor is raised 500: the solid grows', [fz(), one(u.guid).rec.d1]);

console.log('== Save and open again');
const bytes = ed.api.SaveModel(ed.mid);
const again = await quiet((x) => IfcModel.create(x, null))(W);
await quiet((b) => again.load(b))(bytes);
const ed2 = new IfcEditor(W, again);
const back = SM.readSolids(new ModelWriter(ed2.W, ed2.api, ed2.mid));
ok(back.length === solids().length && back.every((s) => s.rec.outline.length >= 2), 'the same recipes are read back', back.length);
ed2.modelChange(SO.changeSolidOp(u.guid, { d1: 700, limit: null }));
ok(SM.readSolids(new ModelWriter(ed2.W, ed2.api, ed2.mid)).find((s) => s.guid === u.guid).rec.d1 === 700, 'and still editable');

{ // the cut face a plan hatches: a 1 m box cut at half its height is one loop of 1 m²
  const { cutLoops, hatchLoops } = await import('../../public_html/assets/apps/bimcraft/dev/trim-section.js');
  const q = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]], tris = [];
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; tris.push([[...a, 0], [...b, 0], [...b, 1000]], [[...a, 0], [...b, 1000], [...a, 1000]]); }
  const l = cutLoops(tris, 500), area = l.length ? Math.abs(l[0].reduce((s, p, i) => { const n = l[0][(i + 1) % l[0].length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2 : 0;
  ok(l.length === 1 && Math.abs(area - 1e6) < 1 && hatchLoops(l, 'diagonal', 1).length > 0, 'the cut face for the material hatch');
}
console.log('== 50 cut solids (timing)');
const t0 = performance.now();
ed.modelChange(OPS.op((w) => { for (let i = 0; i < 49; i++) SM.addSolid(w, { storey: L1, frame: { o: [100 + i * 75, 0, 500], x: [1, 0, 0], n: [0, -1, 0] }, kind: 'extrude', outline: SH.circleOutline([0, 0], 25), d1: 300, d2: 300, cut: true }); return { id: null, ids: [] }; }));
const t1 = performance.now();
ed.modelChange(SO.moveSolidOp(a.guid, [10, 0, 0]));
const t2 = performance.now();
console.log('  49 cut solids added in ' + Math.round(t1 - t0) + ' ms; one later change with them ' + Math.round(t2 - t1) + ' ms');
console.log(good + ' passed, ' + bad + ' failed');
process.exit(bad ? 1 : 0);
