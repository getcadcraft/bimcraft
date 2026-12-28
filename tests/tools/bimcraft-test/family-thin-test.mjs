#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-thin-test.mjs (MW.1802): thin sheet forms in the family editor's recipe. Run alone:
 *   node tools/bimcraft-test/family-thin-test.mjs
 * The ring of an open line (lines, arcs, sides, ends, corners, refusals), each form (extrude, revolve, loft, sweep, a void),
 * formulas, version 8 only for these, the editor's functions, scripts, and a file written and read back (IFC4 and IFC2X3).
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

const T = await imp('family-thin.js');

// ------------------------------------------------------------------------------------------- the ring of a line
const ELL = [[0, 0], [100, 0], [100, 100]];
const area = (ring) => {
  const flat = [];
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; flat.push(a); if (a[2]) flat.push(...FM.arcPoints(a, b, a[2])); });
  return Math.abs(flat.reduce((s, p, i) => { const q = flat[(i + 1) % flat.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
};
const has = (ring, x, y) => ring.some((p) => Math.hypot(p[0] - x, p[1] - y) < 1e-6);
const left = T.thinRing(ELL, { t: 5, side: 'left' }), right = T.thinRing(ELL, { t: 5, side: 'right' }), mid = T.thinRing(ELL, { t: 10, side: 'center' });
ok(left.ok && has(left.ring, 95, 5) && has(left.ring, 0, 5) && has(left.ring, 100, 100), 'left: an L grows to the inside with a mitred corner');
near(area(left.ring), 5 * (195 + 0), 1e-9, 'left: area');
ok(right.ok && has(right.ring, 105, -5) && has(right.ring, 0, -5), 'right: it grows the other way');
near(area(right.ring), 5 * 205, 1e-9, 'right: area');
near(area(mid.ring), 10 * 200, 1e-9, 'centre: area');
const round = T.thinRing([[0, 0], [100, 0]], { t: 10, side: 'center', ends: 'round' });
ok(round.ok && round.ring.filter((p) => p[2] === -1).length === 2, 'round ends are two half circles');
near(area(round.ring), 1000 + Math.PI * 25, 1.5, 'round ends bulge past the line');
const half = T.thinRing([[10, 0, 1], [-10, 0]], { t: 2, side: 'left' });
near(area(half.ring), Math.PI * (100 - 64) / 2, 1, 'an arc offsets to an arc about the same centre');
ok(T.thinRing([[0, 0], [10, 0, Math.tan(Math.PI / 8)], [20, 10]], { t: 2 }).ok, 'a line running into a tangent arc');
ok(T.thinRing([[3, 0, 1], [-3, 0]], { t: 10, side: 'left' }).why === 'arc', 'an arc of radius 3 with 10 inward is refused');
ok(T.thinRing([[3, 0, 1], [-3, 0]], { t: 10, side: 'right' }).ok, 'and accepted outward');
const sharp = T.thinRing([[0, 0], [100, 0], [0, 5]], { t: 2, side: 'right' });
ok(sharp.ok && Math.max(...sharp.ring.map((p) => p[0])) < 110, 'a very sharp corner is bevelled, not spiked');
ok(T.thinRing([[0, 0], [100, 0], [100, 100], [50, -50]], { t: 2 }).why === 'cross', 'a line that crosses itself is refused');
ok(T.thinRing([[0, 0], [100, 0], [100, 10], [0, 10]], { t: 30, side: 'left' }).why === 'cross', 'a thickness that eats the line is refused');
ok(T.thinRing([[0, 0]], { t: 2 }).why === 'points' && T.thinRing([[0, 0], [0, 0]], { t: 2 }).why === 'points', 'fewer than two points are refused');
ok(T.thinRing(ELL, { t: 0 }).why === 'thickness', 'no thickness is refused');

// ------------------------------------------------------------------------------------------- each form
const fam = (solids, params = []) => ({ format: 'cadcraft-family', version: 1, key: 'fam-thintest', name: 'Thin', kind: 'generic', host: 'none', ifc: { class: 'IfcBuildingElementProxy' }, params, solids });
const thin = (t = '5', side = 'left', ends = 'square') => ({ t, side, ends });
const eL = [['0', '0'], ['200', '0'], ['200', '150']];
const read = (s, p) => { const r = FM.readFamily(fam(s, p)); ok(r.ok, 'reads (' + s[0].op + ')', JSON.stringify(r.errors)); return r.family; };
const evalOf = (f, v = {}) => FM.evaluateFamily(f, v);
const vol = (e, id = 's1') => P.meshVolume(e.solids.get(id).mesh);
const ex = read([{ id: 's1', op: 'extrude', plane: 'xy', at: '0', depth: '300', profile: eL, thin: thin('Wall') }], [{ key: 'Wall', kind: 'length', value: 5 }]);
ok(ex.version === 8 && ex.solids[0].profile.length === 3, 'a thin extrusion keeps its open line and is version 8');
const x5 = evalOf(ex), x9 = evalOf(ex, { Wall: 9 });
near(area(x5.solids.get('s1').profile), 5 * 345, 1e-9, 'its outline at 5');
near(area(x9.solids.get('s1').profile), 9 * 341, 1e-9, 'the thickness parameter changes it');
ok(x5.solids.get('s1').line.length === 3, 'the line is kept beside the outline');
ok(FE.usesOf(ex, 'Wall').length > 0 && FE.renameParam(ex, 'Wall', 'Sheet').fam.solids[0].thin.t === 'Sheet', 'the parameter is known and renaming follows');
const bowl = read([{ id: 's1', op: 'revolve', plane: 'xz', at: '0', axis: ['0', '0', '0', '1'], angle: '360', profile: [['0', '0', 0.41421356], ['150', '150']], thin: thin() }]);
ok(evalOf(bowl).ok && evalOf(bowl).solids.get('s1').profile.length === 4, 'a revolved arc makes a shell');
const across = FM.readFamily(fam([{ id: 's1', op: 'revolve', plane: 'xz', at: '0', axis: ['0', '0', '0', '1'], angle: '360', profile: [['0', '0'], ['150', '0']], thin: thin('5', 'center', 'round') }]));
ok(evalOf(across.family).error?.key === 'fam.err.axis', 'an outline whose round end crosses the axis is refused');
const u = (h) => [[String(-h), String(h)], [String(-h), '0'], [String(h), '0'], [String(h), String(h)]];
const loft = read([{ id: 's1', op: 'loft', sections: [{ at: '0', profile: u(100) }, { at: '1', profile: u(50) }], path: [['0', '0', '0'], ['0', '0', '1000']], thin: thin() }]);
const le = evalOf(loft);
ok(loft.version === 8 && le.ok, 'two open lines loft', JSON.stringify(le.error));
near(vol(le) / (1000 * 5 * (390 + 190) / 2), 1, 0.01, 'a tapering channel (ratio)');
const two = read([{ id: 's1', op: 'loft', sections: [{ at: '0', profile: [['0', '0'], ['100', '0']] }, { at: '1', profile: [['0', '0'], ['50', '0']] }], path: [['0', '0', '0'], ['0', '0', '100']], thin: thin() }]);
ok(evalOf(two).ok, 'a section may be a line of two points');
const many = read([{ id: 's1', op: 'loft', sections: [0, 1].map((at) => ({ at: String(at), profile: Array.from({ length: 40 }, (_, i) => [String(i * 10), String(i % 2)]) })), path: [['0', '0', '0'], ['0', '0', '100']], thin: thin('0.5') }]);
ok(evalOf(many).error?.key === 'fam.err.thin.long', 'an outline past 64 points is refused in words');
const gut = read([{ id: 's1', op: 'sweep', path: [['0', '0', '0'], ['2000', '0', '0'], ['2000', '1500', '0']], profile: u(60), thin: thin('3', 'right') }]);
const ge = evalOf(gut);
ok(gut.version === 8 && ge.ok && ge.solids.get('s1').op === 'mesh', 'a line swept along a path', JSON.stringify(ge.error));
near(vol(ge) / (3 * (60 + 120 + 60 + 6) * 3500), 1, 0.05, 'a gutter (ratio)');
const bar = read([{ id: 's1', op: 'sweep', path: [['0', '0', '0'], ['0', '0', '300']], radius: '15' }]);
ok(bar.version === 1 && evalOf(bar).solids.get('s1').op === 'sweep', 'the round bar is as before');
const vd = read([{ id: 's1', op: 'box', x0: 0, y0: 0, z0: 0, x1: 100, y1: 100, z1: 100 }, { id: 'v1', op: 'extrude', void: true, plane: 'xy', at: '0', depth: '100', profile: eL, thin: thin() }]);
ok(vd.version === 8 && evalOf(vd).ok && evalOf(vd).voids.get('v1').profile.length === 6, 'a void takes a thickness too', JSON.stringify(evalOf(vd).error));
const refused = read([{ id: 's1', op: 'extrude', plane: 'xy', at: '0', depth: '10', profile: [['3', '0', 1], ['-3', '0']], thin: thin('10') }]);
ok(evalOf(refused).error?.key === 'fam.err.thin.arc', 'the tight arc is refused when evaluated');
ok(FM.readFamily({ ...ex, version: 9 }).errors[0]?.key === 'fam.err.thin.newer' && FM.readFamily(ex).ok, 'version 8 reads, 9 is refused');
const yz = read([{ id: 's1', op: 'extrude', plane: 'yz', at: '0', depth: '10', profile: eL, thin: thin() }]);
const outer = fam([], []); outer.key = 'fam-outer001';
ok(evalOf(yz).ok, 'on the yz plane');

// ------------------------------------------------------------------------------------------- the editor's functions
const plain = FM.readFamily(fam([{ id: 's1', op: 'extrude', plane: 'xy', at: '0', depth: '100', profile: [['0', '0'], ['200', '0'], ['200', '200'], ['0', '200']] }])).family;
const open1 = FE.setThin(plain, 's1', {});
ok(open1.ok && FM.readFamily(open1.fam).family.version === 8 && open1.fam.solids[0].thin.t === '5', 'Open line: a thickness of 5 on the left', JSON.stringify([open1.error, open1.fam?.version, open1.fam?.solids[0].thin]));
const cut = FE.removePoint(open1.fam, 's1', 3);
ok(cut.ok && FE.removePoint(cut.fam, 's1', 2).ok && !FE.removePoint(FE.removePoint(cut.fam, 's1', 2).fam, 's1', 1).ok, 'an open line keeps two points');
const back = FE.setThin(FE.removePoint(cut.fam, 's1', 2).fam, 's1', null);
ok(back.ok && FM.readFamily(back.fam).family.version === 1 && back.fam.solids[0].profile.length === 3, 'Closed outline again: a two-point line gets a third', JSON.stringify(back.error));
ok(FE.setThin(cut.fam, 's1', { t: 'Nope' }).error?.key === 'fam.err.unknown', 'an unknown name in the thickness is refused');
ok(FE.setThin(cut.fam, 's1', { side: 'right' }).fam.solids[0].thin.side === 'right', 'the side switches');
ok(FE.setBulge(cut.fam, 's1', 0, 0.4).fam.solids[0].profile[0][2] === 0.4, 'a piece of the line turns into an arc');
const sw = FE.setThin(bar, 's1', {});
ok(sw.ok && sw.fam.solids[0].profile.length === 4 && sw.fam.solids[0].radius === undefined, 'a round bar becomes a swept line', JSON.stringify(sw.error));
ok(FE.pointsOf(sw.fam.solids[0]).length === 4 && FE.pointsOf(sw.fam.solids[0], 'guide').length === 2, 'its line and its path are two lists');
ok(FE.insertPoint(sw.fam, 's1', 1, [500, 0], 'guide').fam.solids[0].path.length === 3, 'a point added to the path');
ok(FE.setThin(sw.fam, 's1', null).fam.solids[0].radius === '15', 'and a round bar again');

// relations on an open line's sketch: solved as a line, never closed back on itself
{
  const solid = { id: 's1', op: 'extrude', plane: 'xy', at: '0', depth: '10', profile: [['0', '0'], ['200', '2'], ['200', '150']], thin: thin(),
    cons: [{ id: 'c1', t: 'horizontal', r: ['s0'] }, { id: 'c2', t: 'dist', r: ['s0'], val: '300' }] };
  const rr = FM.readFamily(fam([solid]));
  const e = rr.ok ? evalOf(rr.family) : null, line = e?.ok ? e.solids.get('s1').line : null;
  ok(!!line && !e.solids.get('s1').failed && Math.abs(line[1][1] - line[0][1]) < 1e-6 && Math.abs(line[1][0] - line[0][0] - 300) < 1e-4, 'relations on an open line are solved', JSON.stringify([rr.errors, e?.error, line]));
  const K = await imp('family-sketch.js');
  const lv = K.levelCons({ ...solid, cons: [] }, { pts: [[0, 0, 0], [200, 0, 0], [200, 150, 0], [0, 150, 0]] });
  ok(lv.length === 3 && !lv.some((c) => c.r[0] === 's3'), 'an open line has no closing segment to keep level');
}

// ------------------------------------------------------------------------------------------- scripts
{
  const R = await imp('family-script-run.js');
  const { runLua } = await import(path.join(ROOT, 'lib/pyhost/lua-runner.js'));
  const LV = path.join(ROOT, 'public_html/assets/vendor/wasmoon/current/');
  R.setRunner(async (job) => {
    let out = '';
    const res = await runLua({ ...job, app: 'BimCraft', tools: [] }, { runtime: { luaJs: LV + 'index.js', luaWasm: LV + 'glue.wasm' }, out: (s2, t) => { if (s2 === 'out') out += t; }, call: async () => { throw new Error('no tools'); } });
    return { ...res, out };
  });
  const text = `extrude("xy", 0, { {0,0}, {100,0} }, 50, 4)
revolve("xz", 0, { {100,0}, {150,100} }, { 0,0,0,1 }, 360, { t = 3, side = "right" })
loft({ { 0, { {0,0}, {100,0} } }, { 1, { {0,0}, {50,0} } } }, { {0,0,0}, {0,0,800} }, false, { t = 3, ends = "round" })
sweep({ {0,0,0}, {500,0,0} }, { {-20,20}, {-20,0}, {20,0}, {20,20} }, 2)`;
  const s = FM.readFamily({ format: 'cadcraft-family', version: 1, key: 'fam-thinscr1', name: 'S', kind: 'generic', host: 'none', ifc: { class: 'IfcBuildingElementProxy' }, script: { lang: 'lua', text } }).family;
  const b = await R.ensureBuilt(s, {});
  const e = b.ok ? FM.evaluateFamily(s, {}) : null;
  ok(e?.ok && e.solids.size === 4, 'a Lua script makes the four thin forms', JSON.stringify(b.error || e?.error));
  const kept = FM.readFamily({ ...s, script: { ...s.script, builds: { 's1-1': { solids: [{ id: 's1', op: 'extrude', plane: 'xy', at: 0, depth: 5, profile: [[0, 0], [10, 0]], thin: { t: 1 } }] } } } });
  ok(kept.ok && kept.family.version === 8, 'a script family whose builds hold a thin form is version 8', JSON.stringify(kept.errors));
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
  const { ed, w } = await open(x3 || new TextEncoder().encode(N.newBuilding({ name: 'Thin', levels: N.stackLevels(1, 3000, (i) => 'Level ' + (i + 1)), fileName: 't.ifc', now: new Date('2026-12-27T00:00:00Z') })));
  const L1 = OPS.snapshotModel(ed).levels[0].guid;
  const save = (f) => ed.modelChange(FO.saveFamily(f), { label: f.name, verb: 'Saved' });
  const k = ed.modelChange(FO.newFamily({ name: 'Plate ' + schema, kind: 'furniture', host: 'none', base: '' }), { label: 'x', verb: 'Made' }).key;
  const rc = JSON.parse(JSON.stringify(FM.familyFor(w(), k)));
  rc.params = ex.params; rc.booleans = [];
  rc.solids = [ex.solids[0], { ...bowl.solids[0], id: 's2' }, { ...loft.solids[0], id: 's3' }, { ...gut.solids[0], id: 's4' }];
  const rd = FM.readFamily(rc);
  ok(rd.ok, schema + ': the family reads', JSON.stringify(rd.errors));
  save(rd.family);
  ed.modelChange(FO.placeFamily({ storey: L1, family: k, x: 1000, y: 1000 }));
  const bytes = ed.save(), text = new TextDecoder().decode(bytes);
  const kinds = [...new Set(text.match(/IFC(EXTRUDEDAREASOLID|REVOLVEDAREASOLID|TRIANGULATEDFACESET|FACETEDBREP|SWEPTDISKSOLID|CSGSOLID)\b/g))];
  ok(/TRIANGULATEDFACESET|FACETEDBREP/.test(kinds.join()) && kinds.includes('IFCEXTRUDEDAREASOLID') && kinds.includes('IFCREVOLVEDAREASOLID'), schema + ': written as ordinary solids', kinds.join());
  const again = await open(bytes);
  const f2 = FM.familyFor(again.w(), k);
  ok(f2?.solids.every((s) => s.thin) && f2.version === 8 && FO.readFamilyElements(again.w()).length === 1, schema + ': reopened, the forms and the element are there');
}
console.log(bad ? bad + ' of ' + n + ' failed' : 'all ' + n + ' passed');
process.exit(bad ? 1 : 0);
