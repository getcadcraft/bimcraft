#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-route-supports.mjs — FX.1406: supports along a pipe run. The placing rules (mep/run-supports.js: where along the run,
 * what each is fixed to), and in a building with walls and floors: placed against the loaded model's own meshes, written to IFC as
 * IfcDiscreteAccessory, read back, scheduled, worked out again, and placed or removed in one undo step (mep/run-supports-model.js).
 *   node bin/test-bimcraft-route-supports.mjs [--verbose]
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const VERBOSE = process.argv.includes('--verbose');
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  if (spec === 'manifold-3d') return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current/manifold.js')).href)}, shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
(await import(pathToFileURL(path.join(APP, 'i18n.js')).href)).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const { ModelWriter } = await imp('model-write.js');
const OPS = await imp('model-ops.js');
const N = await imp('new-model.js');
const M = await imp('mep-model.js');
const S = await imp('mep/run-supports.js');
const SM = await imp('mep/run-supports-model.js');
const { toPlanOf } = await imp('mep/autoroute.js');

let pass = 0, fail = 0;
const ok = (c, m, detail = '') => { if (c) { pass++; if (VERBOSE) console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (detail ? ' (' + detail + ')' : '')); } };
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn; console.log = console.warn = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; } };
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const list = (a) => a.map((x) => Math.round(x)).join(', ');

console.log('== where along a run (mep/run-supports.js)');
const seg = (a, b) => ({ kind: 'segment', a, b });
const at = (st) => st.map((q) => q.s);
let st = S.supportStations([[0, 0, 0], [10000, 0, 0]], [seg([0, 0, 0], [10000, 0, 0])], { spacing: 2000, end: 150 });
ok(st.length === 6 && near(at(st)[0], 150) && near(at(st)[5], 9850) && at(st).every((s, i) => !i || s - at(st)[i - 1] <= 2000), 'a 10 m straight run at 2 m: one 150 mm in from each end, the rest evenly and no further apart than 2 m', list(at(st)));
ok(S.supportStations([[0, 0, 0], [10000, 0, 0]], [seg([0, 0, 0], [10000, 0, 0])], { spacing: 4000, end: 150 }).length === 4, 'the spacing typed decides how many');
// an L: the straight pieces stop 100 mm short of the corner (the elbow)
st = S.supportStations([[0, 0, 0], [3000, 0, 0], [3000, 2000, 0]], [seg([0, 0, 0], [2900, 0, 0]), { kind: 'bend' }, seg([3000, 100, 0], [3000, 2000, 0])], { spacing: 5000, end: 150 });
ok(st.length === 4 && near(st[0].at[0], 150) && near(st[1].at[0], 2750) && near(st[2].at[1], 250) && near(st[3].at[1], 1850), 'one near each end and each side of the bend, on straight pipe', JSON.stringify(st.map((q) => list(q.at))));
// a valve from 4.9 m to 5.1 m, where the middle support would go
st = S.supportStations([[0, 0, 0], [10000, 0, 0]], [seg([0, 0, 0], [4900, 0, 0]), { kind: 'valve' }, seg([5100, 0, 0], [10000, 0, 0])], { spacing: 4850, end: 150 });
ok(at(st).every((s) => s <= 4900 - 15 || s >= 5100 + 15) && at(st).every((s, i) => !i || s - at(st)[i - 1] <= 4851), 'none on a valve, and still no gap over the spacing', list(at(st)));
st = S.supportStations([[0, 0, 0], [200, 0, 0]], [seg([0, 0, 0], [200, 0, 0])], { spacing: 2000, end: 150 });
ok(st.length === 1 && near(st[0].s, 100), 'a leg shorter than the two end distances takes one, in its middle', list(at(st)));
ok(S.supportStations([[0, 0, 0], [20, 0, 0]], [seg([0, 0, 0], [20, 0, 0])], {}).length === 0, 'a leg with no room for a clamp takes none');
st = S.supportStations([[0, 0, 0], [1000, 0, 0], [2000, 0, 0]], [seg([0, 0, 0], [1000, 0, 0]), seg([1000, 0, 0], [2000, 0, 0])], { spacing: 5000, end: 150 });
ok(st.length === 2 && near(st[1].s, 1850), 'corners in one line are one leg', list(at(st)));

console.log('== what each is fixed to');
/** A box as a closed surface (12 triangles), turned `deg` about the Z axis. */
function solid(role, id, [x0, y0, z0], [x1, y1, z1], deg = 0) {
  const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180), P = [];
  for (let i = 0; i < 8; i++) { const x = i & 1 ? x1 : x0, y = i & 2 ? y1 : y0; P.push([x * c - y * s, x * s + y * c, i & 4 ? z1 : z0]); }
  const F = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
  const tris = new Float64Array(F.flatMap(([a, b, c2, d]) => [...P[a], ...P[b], ...P[c2], ...P[a], ...P[c2], ...P[d]]));
  const box = [0, 1, 2].map((k) => Math.min(...P.map((p) => p[k]))).concat([0, 1, 2].map((k) => Math.max(...P.map((p) => p[k]))));
  return { id, role, box, tris };
}
const wall = solid('wall', 1, [0, -100, 0], [6000, 100, 3000]), slab = solid('slab', 2, [0, 0, -200], [6000, 4000, 0]), lid = solid('slab', 3, [0, 0, 3000], [6000, 4000, 3200]),
  ceil = solid('ceiling', 4, [0, 0, 2400], [6000, 4000, 2420]);
const X = [1, 0, 0], room = [wall, slab, lid];
let f = S.fixingAt([3000, 400, 1500], X, room, { radius: 25, reach: 1000 });
ok(f.kind === 'bracket' && f.host === 1 && near(f.foot[1], 100) && near(f.u[1], -1, 1e-6) && near(f.gap, 275), '300 mm off a wall: a bracket, square to the wall', JSON.stringify(f));
f = S.fixingAt([3000, 2000, 2600], X, room, { radius: 25, reach: 1000 });
ok(f.kind === 'hanger' && f.host === 3 && near(f.foot[2], 3000) && near(f.gap, 375), 'under a slab: a hanger to its underside', JSON.stringify(f));
f = S.fixingAt([3000, 2000, 300], X, room, { radius: 25, reach: 1000 });
ok(f.kind === 'floor' && f.host === 2 && near(f.foot[2], 0) && near(f.gap, 275), 'above a floor: a floor support', JSON.stringify(f));
f = S.fixingAt([3000, 2000, 1500], X, room, { radius: 25, reach: 1000 });
ok(f.why === 'none' && !f.kind, 'nothing within reach: none is guessed', JSON.stringify(f));
ok(S.fixingAt([3000, 400, 1500], X, room, { radius: 25, reach: 200 }).why === 'none' && S.fixingAt([3000, 400, 1500], X, room, { radius: 125, reach: 200 }).kind === 'bracket', 'reach is measured from the outside of the pipe and its insulation');
f = S.fixingAt([3000, 2000, 2000], X, [...room, ceil], { radius: 25, reach: 1000 });
ok(f.kind === 'hanger' && f.host === 4, 'a ceiling under the slab is the nearer: the hanger goes to it', JSON.stringify(f));
ok(S.fixingAt([3000, 2000, 2600], X, [...room, ceil], { radius: 25, reach: 1000 }).host === 3, 'above a suspended ceiling nothing stands on the ceiling: the hanger goes to the slab');
ok(S.fixingAt([3000, 0, 1500], X, room, { radius: 25, reach: 1000 }).why === 'inside', 'a pipe inside a wall there: listed, not fixed');
ok(S.fixingAt([3000, 2000, 300], [0, 0, 1], room, { radius: 25, reach: 1000 }).why === 'none', 'a riser takes no floor support or hanger');
ok(S.fixingAt([3000, 500, 1500], [0, 0, 1], room, { radius: 25, reach: 1000 }).kind === 'bracket', 'a riser beside a wall takes a bracket');
ok(S.fixingAt([3000, 400, 1500], [0, 1, 0], room, { radius: 25, reach: 1000 }).why === 'none', 'the wall a run heads into is not one to bracket it from');
const turned = solid('wall', 5, [0, -100, 0], [6000, 100, 3000], 30), c30 = Math.cos(Math.PI / 6), s30 = 0.5;
f = S.fixingAt([3000 * c30 - 500 * s30, 3000 * s30 + 500 * c30, 1500], [c30, s30, 0], [turned], { radius: 25, reach: 1000 });
ok(f.kind === 'bracket' && near(f.gap, 375) && near(f.u[0], s30, 1e-6) && near(f.u[1], -c30, 1e-6), 'a wall at 30° to the axes: the bracket is square to it', JSON.stringify(f));

console.log('== in a building');
const text = N.newBuilding({ name: 'Supports', levels: N.stackLevels(2, 3000, (i) => 'L' + (i + 1)), fileName: 's.ifc', now: new Date('2026-12-26T12:00:00Z') });
const eng = await quiet(IfcModel.create)(WebIFC, null);
await quiet((b) => eng.load(b))(new TextEncoder().encode(text));
const ed = new IfcEditor(WebIFC, eng);
const [L1, L2] = OPS.snapshotModel(ed).levels.map((l) => l.guid);
const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
const RECT = [[0, 0], [6000, 0], [6000, 4000], [0, 4000]];
for (const [lv, top] of [[L1, L2], [L2, '']]) ed.modelChange(OPS.drawWalls({ storey: lv, segs: RECT.map((p, i) => ({ a: p, b: RECT[(i + 1) % 4] })), typeKey: 'concrete-200', topLevel: top, height: top ? 0 : 3000 }), { label: 'walls' });
for (const lv of [L1, L2]) ed.modelChange(OPS.placeFloor({ storey: lv, seed: [3000, 2000], kind: 'concrete', thickness: 200 }), { label: 'floor' });

const pipe = (points, extra = {}) => {
  const before = new Set(M.readRuns(W()).map((r) => r.guid));
  ed.modelChange(M.placeRun({ storey: L1, kind: 'pipe', system: 'cw', mat: 'copper', cls: 'L', size: '1', slope: 0, points, ...extra }), { label: 'pipe' });
  return M.readRuns(W()).find((r) => !before.has(r.guid)).guid;
};
// 300 mm off the wall at y = 0 (its face at y = 100), then turning into the room
const beside = pipe([[500, 400, 1500], [4000, 400, 1500], [4000, 2000, 1500]]);
const high = pipe([[500, 2000, 2500], [3000, 2000, 2500]]);
const low = pipe([[500, 3000, 300], [3000, 3000, 300]]);
const lost = pipe([[1500, 1800, 1400], [2500, 1800, 1400]]);
const od = M.sectionOf(M.readRuns(W())[0]).od;

/** What the app does: the model written out, loaded and meshed, and the run's level read from it. */
async function load(bytes) {
  const e = await quiet(IfcModel.create)(WebIFC, null);
  const m = await quiet((b) => e.load(b))(bytes);
  return { e, m };
}
let { e: view, m: model } = await load(ed.save());
const surfacesFor = (v, m) => (storey, w) => S.surfacesFrom(m.batches, m.classOf, toPlanOf(v.api.GetCoordinationMatrix(m.modelID), w.storeyWorld(storey)), { keyBase: m.keyBase || 0 });
const surfacesOf = surfacesFor(view, model);
const run = (guid) => M.readRuns(W()).find((r) => r.guid === guid);
const stateOf = (guid) => SM.runSupports(W(), run(guid));
const supports = (guid) => SM.readSupports(W()).filter((s) => !guid || s.run === guid).sort((a, b) => a.s - b.s);
const hostClass = (s) => { const w = W(); const id = w.byGuid(s.host) ?? w.productByGuid(s.host); return id ? w.api.GetLine(w.mid, id, false).constructor.name : ''; };

ok(stateOf(beside) === null && supports().length === 0, 'a new run has no supports');
ed.modelChange(SM.placeSupports({ runs: [beside, high, low, lost], settings: { spacing: 1500, end: 150, reach: 800 }, surfacesOf }), { label: 'supports' });
let b = supports(beside), h = supports(high), l = supports(low);
ok(b.length >= 4 && b.every((s) => s.kind === 'bracket'), 'beside a wall: brackets', JSON.stringify(b.map((s) => s.kind + ' ' + list(s.at))));
ok(b.filter((s) => near(s.at[1], 400, 1)).every((s) => near(s.length, 300 - od / 2, 1)), 'their arms reach the wall face', list(b.map((s) => s.length)));
ok(h.length === 3 && h.every((s) => s.kind === 'hanger' && near(s.length, 300 - od / 2, 1)), 'under the slab above: hangers to its underside', JSON.stringify(h.map((s) => s.kind + ' ' + Math.round(s.length))));
ok(l.length === 3 && l.every((s) => s.kind === 'floor' && near(s.length, 300 - od / 2, 1)), 'above the floor: floor supports', JSON.stringify(l.map((s) => s.kind + ' ' + Math.round(s.length))));
ok(/IfcSlab/i.test(hostClass(h[0])) && /IfcWall/i.test(hostClass(b[0])), 'each says what it is fixed to', hostClass(h[0]) + ' ' + hostClass(b[0]));
let state = stateOf(lost);
ok(supports(lost).length === 0 && state.unsupported.length === 2 && state.unsupported.every((u) => u.why === 'none') && near(state.unsupported[0].s, 150) && near(state.unsupported[1].s, 850), 'out of reach: no support, and the places are listed', JSON.stringify(state));
ok(stateOf(beside).spacing === 1500 && stateOf(beside).reach === 800 && !stateOf(beside).stale, 'the run keeps what was typed');
const placed = supports().map((s) => s.guid).sort();

let rows = SM.supportSchedule(W());
ok(rows.length === 3 && rows.map((r) => r.kind).join() === 'bracket,floor,hanger' && rows.reduce((n, r) => n + r.n, 0) === placed.length && rows.every((r) => r.ids.length === r.n && r.length > 0 && r.label === '1"'), 'the schedule counts them by kind and size', JSON.stringify(rows.map((r) => [r.kind, r.n, r.label])));

console.log('== one undo step, and the IFC file');
ed.undo();
ok(supports().length === 0 && stateOf(beside) === null && M.readRuns(W()).length === 4, 'one undo takes every support away again');
ed.redo();
ok(supports().map((s) => s.guid).sort().join() === placed.join(), 'redo places the same ones');
const saved = ed.save(), ifc = new TextDecoder().decode(saved);
ok((ifc.match(/IFCDISCRETEACCESSORY\(/g) || []).length === placed.length && /IFCDISCRETEACCESSORY\([^;]*\.BRACKET\.\)/.test(ifc) && /IFCDISCRETEACCESSORY\([^;]*'Pipe hanger'[^;]*\.USERDEFINED\.\)/.test(ifc), 'written as IfcDiscreteAccessory');
ok((ifc.match(/IFCDISCRETEACCESSORYTYPE\(/g) || []).length === 3, 'with one type for each kind');
const back = await load(saved);
const meshes = S.surfacesFrom(back.m.batches, new Map([...back.m.classOf].map(([k, c]) => [k, c === 'IfcDiscreteAccessory' ? 'IfcWall' : ''])), toPlanOf(back.e.api.GetCoordinationMatrix(back.m.modelID), W().storeyWorld(run(beside).storey)), { keyBase: back.m.keyBase || 0 });
ok(meshes.length === placed.length, 'every support has a body in the loaded model', meshes.length + ' of ' + placed.length);
const boxOf = (s) => meshes.find((q) => W().guidOf(q.id) === s.guid)?.box;
const bk = boxOf(b[0]), hk = boxOf(h[0]), lk = boxOf(l[0]);
ok(bk && near(bk[1], 100, 2) && hk && near(hk[5], 2800, 2) && lk && near(lk[2], 0, 2), 'the body reaches from the pipe to the wall, the slab above and the floor', JSON.stringify([bk, hk, lk].map((x) => x && list(x))));
const ed2 = new IfcEditor(WebIFC, back.e), W2 = () => new ModelWriter(WebIFC, ed2.api, ed2.mid);
const again = SM.readSupports(W2());
ok(again.map((s) => s.guid).sort().join() === placed.join() && again.every((s) => s.run && s.host && s.at) && SM.runSupports(W2(), M.readRuns(W2()).find((r) => r.guid === beside)).reach === 800, 'read back from the file: the same supports, and what was typed');

console.log('== worked out again, and removed');
ed.modelChange(M.changeRun(beside, { points: [[500, 500, 1500], [4000, 500, 1500], [4000, 2000, 1500]] }), { label: 'move' });
ok(stateOf(beside).stale && !stateOf(high).stale, 'the run moved: its supports are marked as of its earlier shape');
({ e: view, m: model } = await load(ed.save()));
ed.modelChange(SM.placeSupports({ runs: [beside], surfacesOf: surfacesFor(view, model) }), { label: 'update' });
b = supports(beside);
ok(!stateOf(beside).stale && b.length >= 4 && b.filter((s) => near(s.at[1], 500, 1)).every((s) => near(s.length, 400 - od / 2, 1)) && supports(high).length === 3, 'one command works them out again, with the run\'s own numbers; the others stay', list(b.map((s) => s.length)));
ok(new Set(supports().map((s) => s.guid)).size === supports().length && supports().length === b.length + 6, 'the old ones are gone');
ed.modelChange(SM.removeSupports([high]), { label: 'remove' });
ok(supports(high).length === 0 && stateOf(high).unsupported.length === 0 && !stateOf(high).stale && supports(low).length === 3, 'removing one run\'s supports leaves the others');
ed.undo();
ok(supports(high).length === 3, 'undo brings them back');
const count = supports().length, onLow = supports(low).length;
ed.modelChange(M.removeRuns([low]), { label: 'delete run' });
ok(supports().length === count - onLow && !supports().some((s) => s.run === low), 'a run deleted takes its supports with it');
ed.undo();
ok(supports(low).length === onLow, 'and undo brings both back');
let threw = '';
try { ed.modelChange(SM.placeSupports({ runs: ['nothing'], surfacesOf }), { label: 'x' }); } catch (e) { threw = e.key; }
ok(threw === 'mep.sup.err.pipe', 'no pipe run picked: refused', threw);

console.log('== an IFC2X3 file');
const e3 = await quiet(IfcModel.create)(WebIFC, null);
await quiet((x) => e3.load(x))(new TextEncoder().encode(text.replace("FILE_SCHEMA(('IFC4'))", "FILE_SCHEMA(('IFC2X3'))")));
const ed3 = new IfcEditor(WebIFC, e3), W3 = () => new ModelWriter(WebIFC, ed3.api, ed3.mid);
ed3.modelChange(M.placeRun({ storey: OPS.snapshotModel(ed3).levels[0].guid, kind: 'pipe', system: 'cw', mat: 'copper', cls: 'L', size: '1', slope: 0, points: [[0, 400, 1500], [3000, 400, 1500]] }), { label: 'pipe' });
ed3.modelChange(SM.placeSupports({ runs: [M.readRuns(W3())[0].guid], surfacesOf: () => [solid('wall', 0, [0, -100, 0], [6000, 100, 3000])] }), { label: 'supports' });
const ifc3 = new TextDecoder().decode(ed3.save()), kept = SM.readSupports(W3());
ok(W3().v4 === false && kept.length === 3 && kept.every((x) => x.kind === 'bracket') && /IFCDISCRETEACCESSORY\([^;]*'Pipe bracket'[^;]*\);/.test(ifc3) && !/\.BRACKET\./.test(ifc3), 'written without the IFC4 predefined type, and read back', kept.length);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
