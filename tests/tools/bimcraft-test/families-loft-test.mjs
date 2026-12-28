#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * families-loft-test.mjs (MW.1735): a loft in the family editor's recipe. Run alone:
 *   node tools/bimcraft-test/families-loft-test.mjs
 * A closed outward mesh, exact volume of a straight prism, a taper within 1 %, no twist on an S guide, 4 points against 12,
 * outlines drawn opposite ways, the refusals, formulas, version 7 only with a loft, the face set in the file (IFC4 and IFC2X3),
 * and a loft void cutting a wall (a window) and a floor (a fixture).
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const V = (p) => JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor', p)).href);
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  const map = { 'manifold-3d': ${V('manifold-3d/current/manifold.js')}, proj4: ${V('proj4/current/proj4.esm.min.js')}, three: ${V('three/current/three.module.js')}, delaunator: ${V('delaunator/current/index.js')}, 'robust-predicates': ${V('robust-predicates/current/index.js')} };
  return map[spec] ? { url: map[spec], shortCircuit: true } : next(spec, ctx);
}`), import.meta.url);
const imp = (f) => import(path.join(APP, f));
(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const own = path.join(APP, 'ifc/api.js');
const WebIFC = await import(fs.existsSync(own) ? own : path.join(ROOT, 'lib/ifc/api.js'));
const [{ IfcModel }, L, P, FM, FE, FO, OPS, N, MW, ED, MO, MF, CM] = await Promise.all(['ifc-model.js', 'family-loft.js', 'family-points.js', 'family-model.js', 'family-edit.js', 'family-ops.js', 'model-ops.js', 'new-model.js', 'model-write.js', 'ifc-edit.js', 'model-openings.js', 'model-floors.js', 'cutters-model.js'].map(imp));
const quiet = (fn) => async (...a) => { const { log, warn } = console; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = log; console.warn = warn; } };

let bad = 0, n = 0;
const ok = (cond, label, detail = '') => { n++; if (!cond) bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + detail + ')' : '')); };
const near = (a, b, tol, label) => ok(Math.abs(a - b) <= tol, label + ' = ' + Math.round(a * 1e6) / 1e6, 'want ' + b);

// ------------------------------------------------------------------------------------------- the geometry
const sq = (h) => [[-h, -h], [h, -h], [h, h], [-h, h]];
const gon = (k, r) => Array.from({ length: k }, (_, i) => [r * Math.cos(2 * Math.PI * i / k), r * Math.sin(2 * Math.PI * i / k)]);
const up = [[0, 0, 0], [0, 0, 1000]];
const closed = (m) => {
  const e = new Map();
  for (const t of m.tris) for (let i = 0; i < 3; i++) { const k = t[i] + '>' + t[(i + 1) % 3]; e.set(k, (e.get(k) || 0) + 1); }
  return [...e].every(([k, v]) => { const [a, b] = k.split('>'); return v === 1 && e.get(b + '>' + a) === 1; });
};
const faceClosed = (m) => closed({ tris: m.faces.flatMap((f) => f.slice(1, -1).map((_, i) => [f[0], f[i + 1], f[i + 2]])) }) || m.faces.every((f) => f.length > 2);
const loft = (sections, p = up, smooth = true) => L.loftMesh({ sections: sections.map(([at, profile]) => ({ at, profile })), path: p, smooth, name: 't' });

const prism = loft([[0, sq(100)], [1, sq(100)]]);
ok(prism.ok && closed(prism.mesh) && faceClosed(prism.mesh), 'a straight loft is a closed mesh');
near(P.meshVolume(prism.mesh), 200 * 200 * 1000, 1e-3, 'prism volume exact, outward');
const A1 = 160000, A2 = 0.5 * 12 * 100 * 100 * Math.sin(Math.PI / 6);
const taper = loft([[0, sq(200)], [1, gon(12, 100)]]);
const mid = (() => { const R = taper.mesh.points.length / 2; return P.meshVolume(taper.mesh); })();
ok(taper.ok && closed(taper.mesh), 'square to 12-sided is closed');
// prismatoid: V = h/6 (A1 + 4 Am + A2), Am the area of the half-way outline (corresponding points averaged)
const ring = taper.mesh.points.length / 2, am = (() => { let a = 0; const q = (i) => [0, 1].map((c) => (taper.mesh.points[i][c] + taper.mesh.points[ring + i][c]) / 2); for (let i = 0; i < ring; i++) { const p = q(i), r = q((i + 1) % ring); a += p[0] * r[1] - r[0] * p[1]; } return a / 2; })();
near(mid / (1000 / 6 * (A1 + 4 * am + A2)), 1, 0.01, 'taper volume within 1 % of the prismatoid (ratio)');
ok(mid > 0.03e9 && mid < 0.16e9, 'taper volume is plausible (m3 ' + (mid / 1e9).toFixed(4) + ')');
const corners = (m, z, pts) => pts.every((c) => m.points.some((p) => Math.abs(p[2] - z) < 1e-6 && Math.hypot(p[0] - c[0], p[1] - c[1]) < 0.5));
ok(corners(taper.mesh, 0, sq(200)) && corners(taper.mesh, 1000, gon(12, 100)), '4 against 12: every corner of both outlines is kept');
const opposite = loft([[0, sq(100)], [1, sq(100).slice().reverse()]]);
ok(opposite.ok, 'outlines drawn opposite ways make a loft');
near(P.meshVolume(opposite.mesh), 200 * 200 * 1000, 1e-3, 'and it does not twist (volume of the prism)');
const turned = loft([[0, sq(100)], [1, [[100, 100], [-100, 100], [-100, -100], [100, -100]]]]);
near(P.meshVolume(turned.mesh), 200 * 200 * 1000, 1e-3, 'a different start corner does not twist either');
for (const smooth of [true, false]) {
  const S = loft([[0, sq(50)], [1, sq(50)]], [[0, 0, 0], [0, 0, 1000], [400, 0, 2000], [400, 0, 3000]], smooth);
  ok(S.ok && closed(S.mesh), 'S guide, smooth ' + smooth + ': closed', JSON.stringify(S.error));
  if (!S.ok) continue;
  ok(S.mesh.points.every((p) => Math.abs(Math.abs(p[1]) - 50) < 1e-6), 'no twist: the sides stay in their planes');
  const end = S.ends[1].map((i) => S.mesh.points[i]);
  ok(end.every((p) => Math.abs(p[2] - 3000) < 0.1 && Math.abs(Math.abs(p[0] - 400) - 50) < 0.1), 'the end is square to the guide and unturned');
}
const straight = loft([[0, sq(50)], [1, sq(50)]], [[0, 0, 0], [0, 0, 500], [500, 0, 1000]], false);
near(P.meshVolume(straight.mesh) / (100 * 100 * (500 + Math.hypot(500, 500))), 1, 1e-6, 'straight runs with a mitred corner: volume exact (ratio)');
const three = loft([[0, sq(200)], [0.5, sq(50)], [1, sq(200)]]);
ok(three.ok && closed(three.mesh) && three.mesh.points.length > 40, 'three sections: a rounded run through them');
ok(corners(three.mesh, 500, sq(50)), 'it passes through the middle section');
ok(P.meshVolume(loft([[0, sq(200)], [0.5, sq(50)], [1, sq(200)]], up, false).mesh) !== P.meshVolume(three.mesh), 'without smooth the blend is straight');
// sections close to the guide's own points, a wide section on a mild bend: not a fold
const bent = L.loftMesh({ sections: [{ at: 0, profile: sq(200) }, { at: 0.5, profile: gon(12, 100) }, { at: 1, profile: gon(12, 100) }], path: [[0, 0, 0], [0, 0, 500], [500, 0, 1000]], smooth: true });
ok(bent.ok && closed(bent.mesh) && bent.mesh.points.every((p) => Math.abs(p[1]) <= 200.001), 'a bent guide with three sections follows without folding or twisting', JSON.stringify(bent.error));
const why = (r) => r.error?.key;
ok(why(loft([[0, [[0, 0], [100, 100], [100, 0], [0, 100]]], [1, sq(50)]])) === 'fam.err.loft.cross', 'a self-crossing outline is refused');
ok(why(loft([[0.6, sq(50)], [0.4, sq(50)]])) === 'fam.err.loft.order', 'sections out of order are refused');
ok(why(loft([[0, sq(200)], [1, sq(200)]], [[0, 0, 0], [0, 0, 300], [100, 0, 320], [100, 0, 0]], false)) === 'fam.err.loft.bend', 'a bend tighter than the section is refused');
ok(why(loft([[0, sq(50)]])) === 'fam.err.loft.count', 'one section is refused');

// ------------------------------------------------------------------------------------------- the recipe
const fam0 = { format: 'cadcraft-family', version: 1, key: 'fam-lofttest', name: 'Loft', kind: 'generic', host: 'none', ifc: { class: 'IfcBuildingElementProxy' },
  params: [{ key: 'Top', kind: 'length', value: 100 }],
  solids: [{ id: 's1', op: 'loft', sections: [{ at: 0, profile: sq(200) }, { at: 1, profile: [['(-Top)', '(-Top)'], ['Top', '(-Top)'], ['Top', 'Top'], ['(-Top)', 'Top']] }], path: up, style: 'solid' }] };
const r = FM.readFamily(fam0);
ok(r.ok && r.family.version === 7, 'a family with a loft is version 7', JSON.stringify(r.errors));
ok(FM.readFamily({ ...fam0, solids: [{ id: 's1', op: 'box', x0: 0, y0: 0, z0: 0, x1: 1, y1: 1, z1: 1 }] }).family.version === 1, 'without a loft the version does not rise');
ok(FM.readFamily({ ...r.family, version: 9 }).errors[0]?.key === 'fam.err.thin.newer', 'a version a reader does not know is refused in words');
ok(FM.readFamily(r.family).ok, 'the read recipe reads again');
const e1 = FM.evaluateFamily(r.family, {}), e2 = FM.evaluateFamily(r.family, { Top: 50 });
const vol = (e) => P.meshVolume(e.solids.get('s1').mesh);
ok(e1.ok && e2.ok && vol(e1) > vol(e2) + 1e6, 'a parameter on the top size: each size differs');
ok(FE.usesOf(r.family, 'Top').length > 0, 'the parameter is known to be used by the section');
const ren = FE.renameParam(r.family, 'Top', 'Head');
ok(ren.ok && ren.fam.solids[0].sections[1].profile[1][0] === 'Head', 'renaming the parameter follows into the sections', JSON.stringify(ren.error));
const added = FE.addSection(r.family, 's1', 0);
ok(added.ok && added.fam.solids[0].sections.length === 3 && added.fam.solids[0].sections[1].at === '0.5' && added.sec === 1, 'add a section half way');
ok(FE.removeSection(added.fam, 's1', 1).ok && !FE.removeSection(r.family, 's1', 0).ok, 'remove a section; two must stay');
const ins = FE.insertPoint(r.family, 's1', 0, [0, -250], 0);
ok(ins.ok && ins.fam.solids[0].sections[0].profile.length === 5, 'a point added to a section');
ok(FE.movePoint(ins.fam, 's1', 1, [0, -300], 0).fam.solids[0].sections[0].profile[1][1] === '-300', 'and moved');
const g = FE.insertPoint(r.family, 's1', 0, [0, 0], 'guide');
ok(g.ok === true && g.fam.solids[0].path.length === 3, 'a point added to the guide', JSON.stringify(g.error));
ok(FE.addSolid(r.family, 'loft').ok, 'Add a loft');
ok(FE.setSolid(r.family, 's1', { smooth: false }).fam.solids[0].smooth === false, 'smooth off is kept');

// ------------------------------------------------------------------------------------------- from a script
{
  const S = await imp('family-script.js'), R = await imp('family-script-run.js');
  const { runLua } = await import(path.join(ROOT, 'lib/pyhost/lua-runner.js'));
  const { runScript } = await import(path.join(ROOT, 'lib/pyhost/runner.js'));
  const LV = path.join(ROOT, 'public_html/assets/vendor/wasmoon/current/'), PV = path.join(ROOT, 'public_html/assets/vendor/cpython-wasi/current/');
  R.setRunner(async (job) => {
    let out = '';
    const io = { out: (s2, t) => { if (s2 === 'out') out += t; }, call: async () => { throw new Error('no tools'); } };
    const res = job.lang === 'python' ? await runScript({ ...job, app: 'BimCraft', tools: [] }, { runtime: { wasm: PV + 'python.wasm', stdlib: PV + 'python-stdlib.zip' }, ...io })
      : await runLua({ ...job, app: 'BimCraft', tools: [] }, { runtime: { luaJs: LV + 'index.js', luaWasm: LV + 'glue.wasm' }, ...io });
    return { ...res, out };
  });
  const { jspiAvailable } = await import(path.join(ROOT, 'lib/pyhost/runner.js'));   // Python needs `node --experimental-wasm-jspi`
  for (const [lang, text] of [['lua', 'loft({ { 0, { {-100,-100}, {100,-100}, {100,100}, {-100,100} } }, { 1, { {-50,-50}, {50,-50}, {50,50} } } }, { {0,0,0}, {0,0,800} }, false)'],
    ['python', 'loft([(0, [(-100,-100), (100,-100), (100,100), (-100,100)]), (1, [(-50,-50), (50,-50), (50,50)])], [(0,0,0), (0,0,800)])']]) {
    const fam = FM.readFamily({ format: 'cadcraft-family', version: 1, key: 'fam-loftscr' + lang[0], name: 'S', kind: 'generic', host: 'none', ifc: { class: 'IfcBuildingElementProxy' }, script: { lang, text } }).family;
    if (lang === 'python' && !jspiAvailable()) { console.log('  --   python: skipped (run with --experimental-wasm-jspi)'); continue; }
    const b = await R.ensureBuilt(fam, {});
    const e = b.ok ? FM.evaluateFamily(fam, {}) : null;
    ok(e?.ok && [...e.solids.values()].some((x) => x.from === 'loft' && x.mesh.tris.length > 0), lang + ': a script makes a loft', JSON.stringify(b.error || e?.error));
  }
}

// ------------------------------------------------------------------------------------------- in a file
const open = async (bytes) => {
  const manifold = await (await import(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js'))).default(); manifold.setup();
  const eng = await quiet(IfcModel.create)(WebIFC, null, { manifold });
  await quiet((b) => eng.load(b))(bytes);
  const ed = new ED.IfcEditor(WebIFC, eng);
  return { ed, w: () => { const w = new MW.ModelWriter(WebIFC, ed.api, ed.mid); FO.familyWriter(w); return w; } };
};
for (const schema of ['IFC4', 'IFC2X3']) {
  const x3 = schema === 'IFC2X3' ? fs.readFileSync(path.join(ROOT, 'tools/detailcraft-test/fixtures/ios-steel-ifc2x3.ifc')) : null;
  const { ed, w } = await open(x3 || new TextEncoder().encode(N.newBuilding({ name: 'Loft', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'l.ifc', now: new Date('2026-12-25T12:00:00Z') })));
  const was = x3 ? (new TextDecoder().decode(x3).match(/IFCFACETEDBREP\(/g) || []).length : 0;
  const [L1, L2] = OPS.snapshotModel(ed).levels.map((l) => l.guid);
  const save = (fam) => ed.modelChange(FO.saveFamily(fam), { label: fam.name, verb: 'Saved' });
  const k = ed.modelChange(FO.newFamily({ name: 'Cone ' + schema, kind: 'furniture', host: 'none', base: '' }), { label: 'x', verb: 'Made' }).key;
  const rc = JSON.parse(JSON.stringify(FM.familyFor(w(), k)));
  rc.params = r.family.params; rc.solids = r.family.solids; rc.booleans = [];
  const rd = FM.readFamily(rc);
  ok(rd.ok, schema + ': the family reads', JSON.stringify(rd.errors));
  save(rd.family);
  ed.modelChange(FO.placeFamily({ storey: L1, family: k, x: 1000, y: 1000 }));
  const text = new TextDecoder().decode(ed.save());
  ok(schema === 'IFC4' ? /IFCTRIANGULATEDFACESET/.test(text) : (text.match(/IFCFACETEDBREP\(/g) || []).length > was, schema + ': the file holds the loft as facets');
  const again = await open(ed.save());
  ok(FM.familyFor(again.w(), k)?.solids[0]?.op === 'loft' && FO.readFamilyElements(again.w()).length === 1, schema + ': reopened, the loft and its element are there');
  if (schema !== 'IFC4') continue;

  // a loft void in a window: the wall is cut
  ed.modelChange(OPS.drawWalls({ storey: L1, segs: [{ a: [0, 4000], b: [8000, 4000] }], typeKey: 'ext-2x6', height: 3000 }));
  const wall = () => OPS.snapshotModel(ed).walls[0];
  const wallVol = () => CM.volumeOf(w(), w().byGuidAny(wall().guid));
  const kw = ed.modelChange(FO.newFamily({ name: 'Loft window', kind: 'window', host: 'wall', base: 'win-fixed' }), { label: 'x', verb: 'Made' }).key;
  const wf = JSON.parse(JSON.stringify(FM.familyFor(w(), kw)));
  wf.params.find((p) => p.key === 'Width').value = 1000; wf.params.find((p) => p.key === 'Height').value = 1000;
  const hole = { id: 'v1', op: 'loft', void: true, style: 'solid', sections: [{ at: 0, profile: sq(200) }, { at: 1, profile: sq(200) }], path: [['(Width / 2)', '(-WallThickness / 2)', '500'], ['(Width / 2)', '(WallThickness / 2)', '500']] };
  wf.solids.push(hole);
  const rw = FM.readFamily(wf);
  ok(rw.ok && rw.family.version === 7, 'window family with a loft void reads', JSON.stringify(rw.errors));
  save(rw.family);
  const v0 = wallVol(), t = wall().t;
  ed.modelChange(OPS.placeOpening({ wall: wall().guid, family: kw, offset: 1000, width: 1000, height: 1000, sill: 900 }));
  near((v0 - wallVol()) / (0.4 * 0.4 * t / 1000), 1, 0.02, 'the wall is cut by the loft (ratio)');
  ok(MO.readOpenings(w()).find((o) => o.family === kw)?.head?.kind === 'outline', 'the opening reads its outline');
  let refusal = '';
  try { const short = JSON.parse(JSON.stringify(FM.familyFor(w(), kw))); short.solids.at(-1).path[1][1] = '0'; save(short); } catch (e) { refusal = e.key || e.message; }
  ok(refusal === 'fam.err.loft.through', 'a loft void that does not go through is refused', refusal);

  // a loft void in an unhosted family cuts the floor it is on
  const kf = ed.modelChange(FO.newFamily({ name: 'Floor pit', kind: 'fixture', host: 'none', base: '' }), { label: 'x', verb: 'Made' }).key;
  const lf = JSON.parse(JSON.stringify(FM.familyFor(w(), kf)));
  lf.solids = [{ id: 's1', op: 'box', x0: -100, y0: -100, z0: 0, x1: 100, y1: 100, z1: 20, style: 'metal' },
    { id: 'v1', op: 'loft', void: true, style: 'solid', sections: [{ at: 0, profile: sq(150) }, { at: 1, profile: sq(150) }], path: [[0, 0, -80], [0, 0, 80]] }];
  lf.booleans = [];
  save(FM.readFamily(lf).family);
  ed.modelChange(MF.placeDrawnFloor({ storey: L2, points: [[0, 1000], [6000, 1000], [6000, 6000], [0, 6000]], kind: 'concrete', thickness: 200 }));
  const slab = CM.candidatesOf(w()).find((c) => c.kind !== 'wall' && c.kind !== 'mass');
  const before = CM.volumeOf(w(), slab.id);
  ed.modelChange(FO.placeFamily({ storey: L2, family: kf, x: 2000, y: 3000, hosting: { mode: 'face', hostGuid: slab.guid, height: -200 } }));
  near((before - CM.volumeOf(w(), slab.id)) / (0.3 * 0.3 * 0.08), 1, 0.02, 'the floor is cut by the loft void (ratio)');
}
console.log(bad ? bad + ' of ' + n + ' failed' : 'all ' + n + ' passed');
process.exit(bad ? 1 : 0);
