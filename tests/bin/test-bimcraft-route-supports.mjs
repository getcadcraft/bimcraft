#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-bimcraft-route-supports.mjs — FX.1406: supports along a pipe run. The placing rules (mep/run-supports.js: where along the run,
 * what each is fixed to), and in a building with walls and floors: placed against the loaded model's own meshes, written to IFC as
 * IfcDiscreteAccessory, read back, scheduled, worked out again, and placed or removed in one undo step (mep/run-supports-model.js).
 * Above all that only BimCraft's own supports are ever touched: an add-on's, a pasted copy and a person's own bracket stay as they are.
 * Last the Properties rows (mep/run-supports-ui.js) on a small stand-in for the page.
 *   node bin/test-bimcraft-route-supports.mjs [--verbose]        (npm test; or node tests/bin/test-bimcraft-route-supports.mjs from the clone)
 */
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');   // in .cc-test (npm test), or straight from the clone (tests/bin)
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
const OWN = await imp('mep/run-supports-own.js');
const PIN = await imp('pin.js');
const B = await imp('relevel-branch.js');
const OPT = await imp('design-options.js');
const { toPlanOf } = await imp('mep/autoroute.js');
const { elementsOf, clashes } = await imp('clash.js');
const LE = await imp('line-elements.js');
const PI = await imp('mep/place-inline.js');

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
ok(S.supportStations([[0, 0, 0], [20, 0, 0]], [seg([0, 0, 0], [20, 0, 0])], { spacing: 2000, end: 150 }).length === 0, 'a leg with no room for a clamp takes none');
st = S.supportStations([[0, 0, 0], [1000, 0, 0], [2000, 0, 0]], [seg([0, 0, 0], [1000, 0, 0]), seg([1000, 0, 0], [2000, 0, 0])], { spacing: 5000, end: 150 });
ok(st.length === 2 && near(st[1].s, 1850), 'corners in one line are one leg', list(at(st)));
const slant = [7071.068, 7071.068, 0];   // 10 m at 45°, its corner kept to 0.001 mm: 10000.0002 mm
st = S.supportStations([[0, 0, 0], slant], [seg([0, 0, 0], slant)], { spacing: 5000, end: 0 });
ok(st.length === 3 && near(st[1].s, 5000), '10 m at 45° at 5 m: three, not one more for a rounded corner', list(at(st)));
st = S.supportStations([[0, 0, 0], [310, 0, 0]], [seg([0, 0, 0], [310, 0, 0])], { spacing: 2000, end: 150 });
ok(st.length === 1 && near(st[0].s, 155), 'no room for two clamps side by side: one, in the middle', list(at(st)));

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
ok(S.fixingAt([3000, 110, 1500], X, room, { radius: 25, reach: 1000 }).why === 'inside' && S.fixingAt([3000, 2000, 10], X, room, { radius: 25, reach: 1000 }).why === 'inside', 'a pipe that cuts into a wall or floor: listed, not fixed to its far side');
ok(S.fixingAt([3000, 124.5, 1500], X, room, { radius: 25, reach: 1000 }).kind === 'bracket' && S.fixingAt([3000, 2000, 2390], X, [...room, ceil], { radius: 25, reach: 1000 }).host === 3, 'one that touches it is fixed; one through a suspended ceiling hangs from the slab');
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
const surfacesFor = (v, m) => (w, r, near) => S.surfacesNear(S.hostsFrom(m.batches, m.classOf, { keyBase: m.keyBase || 0 }), toPlanOf(v.api.GetCoordinationMatrix(m.modelID), w.storeyWorld(r.storey)), near);
const EVERYWHERE = [-1e6, -1e6, -1e6, 1e6, 1e6, 1e6];
/** Boxes of the loaded elements of one class, plan mm in a level. */
const boxesOf = (v, m, cls, storey) => S.surfacesNear(S.hostsFrom(m.batches, new Map([...m.classOf].map(([k, c]) => [k, c === cls ? 'IfcWall' : ''])), { keyBase: m.keyBase || 0 }), toPlanOf(v.api.GetCoordinationMatrix(m.modelID), W().storeyWorld(storey)), EVERYWHERE);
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
ok(new Set(b.map((s) => s.guid)).size === b.length && b.every((s) => s.storey === run(beside).storey && !s.moved), 'each in the level of its run, where its record says');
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
const meshes = boxesOf(back.e, back.m, 'IfcDiscreteAccessory', run(beside).storey);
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
ok(threw === 'mep.err.sup.pipe', 'no pipe run picked: refused', threw);

console.log('== an IFC2X3 file');
const e3 = await quiet(IfcModel.create)(WebIFC, null);
await quiet((x) => e3.load(x))(new TextEncoder().encode(text.replace("FILE_SCHEMA(('IFC4'))", "FILE_SCHEMA(('IFC2X3'))")));
const ed3 = new IfcEditor(WebIFC, e3), W3 = () => new ModelWriter(WebIFC, ed3.api, ed3.mid);
ed3.modelChange(M.placeRun({ storey: OPS.snapshotModel(ed3).levels[0].guid, kind: 'pipe', system: 'cw', mat: 'copper', cls: 'L', size: '1', slope: 0, points: [[0, 400, 1500], [3000, 400, 1500]] }), { label: 'pipe' });
ed3.modelChange(SM.placeSupports({ runs: [M.readRuns(W3())[0].guid], settings: { spacing: 2000, end: 150, reach: 1000 }, surfacesOf: () => [solid('wall', 0, [0, -100, 0], [6000, 100, 3000])] }), { label: 'supports' });
const ifc3 = new TextDecoder().decode(ed3.save()), kept = SM.readSupports(W3());
ok(W3().v4 === false && kept.length === 3 && kept.every((x) => x.kind === 'bracket') && /IFCDISCRETEACCESSORY\([^;]*'Pipe bracket'[^;]*\);/.test(ifc3) && !/\.BRACKET\./.test(ifc3), 'written without the IFC4 predefined type, and read back', kept.length);

/** Everything an element is in the file: its own line and all that lines and sets under it say, without line numbers. */
function facts(w, id) {
  const deep = (x, d) => {
    if (Array.isArray(x)) return x.map((y) => deep(y, d));
    if (!x || typeof x !== 'object') return x;
    if (x.type === 5 && d < 12) { const l = w.api.GetLine(w.mid, x.value, false); return l ? [l.constructor.name, ...Object.entries(l).filter(([k]) => k !== 'expressID' && k !== 'type').map(([k, v]) => [k, deep(v, d + 1)])] : 'gone'; }
    return x.value !== undefined ? x.value : null;
  };
  const line = w.api.GetLine(w.mid, id, false);
  if (!line) return 'gone';
  return JSON.stringify([deep({ type: 5, value: id }, 0), w.defs(id).map((d) => deep({ type: 5, value: d.def }, 0)), w.storeyOf().get(id) ?? null]);
}
const said = (fn) => { try { fn(); return ''; } catch (e) { return e.key || String(e); } };
const change = (o) => ed.modelChange(o, { label: 'x' });
const load2 = async () => { ({ e: view, m: model } = await load(ed.save())); return surfacesFor(view, model); };
const setsOf = (id) => { const w = W(); return w.defs(id).map((d) => { const n = w.api.GetLine(w.mid, d.def, false).Name; return n?.value ?? n; }); };

console.log('== only BimCraft\'s own supports are touched');
{
  const ADDON = 'CadCraft_PipeSupport';
  ok(OWN.SUPPORT_PSET === 'CadCraft_BimRunSupport' && SM.RUN_SUPPORTS_PSET === 'CadCraft_BimRunSupportSettings', 'the sets have names of their own');
  // an add-on's support on the same run, one an add-on took over, one a person drew
  const foreign = (name, sets) => { let id; change(OPS.op((w) => { id = w.make('IFCDISCRETEACCESSORY', w.guid(), w.ownerHistory(), w.L(name), null, w.L('Pipe bracket'), w.H(w.placeAt(w.api.GetLine(w.mid, run(beside).storey, false).ObjectPlacement.value, 0, 0, 0, 0)), null, null, 'BRACKET'); for (const [n, rows] of sets(w.guidOf(id))) w.upsertPset(id, n, rows); w.contain(id, run(beside).storey); return { id, ids: [id] }; })); return W().guidOf(id); };
  const L = 'IFCLABEL', theirs = [['Run', L, beside], ['Kind', L, 'bracket'], ['System', L, 'cw'], ['Station', 'IFCLENGTHMEASURE', 150]];
  const addon = foreign('Add-on support', () => [[ADDON, theirs]]);
  const taken = foreign('Taken over', (g) => [[OWN.SUPPORT_PSET, [['Support', L, g], ...theirs]], [ADDON, theirs]]);
  const plain = foreign('My own bracket', () => []);
  const from = supports(beside)[0];
  const copy = W().guidOf(ed.pasteElements(ed.snapshot([from.id]), { dx: 700 }).ids[0]);
  ok(setsOf(W().productByGuid(copy)).includes(OWN.SUPPORT_PSET), 'a pasted copy carries the set of the support it was copied from');
  const others = { addon, taken, plain, copy }, look = () => Object.fromEntries(Object.entries(others).map(([k, g]) => [k, facts(W(), W().productByGuid(g))]));
  const was = look(), same = () => { const now = look(); return Object.keys(was).filter((k) => now[k] !== was[k]).join(); };
  const listed = (guids) => guids.some((g) => Object.values(others).includes(g));
  ok(Object.values(was).every((x) => x !== 'gone' && x.length > 100), 'four that are not the run\'s: an add-on\'s, one an add-on took over, a person\'s own, a pasted copy');
  ok(!listed(supports().map((s) => s.guid)) && !listed(SM.supportSchedule(W()).flatMap((r) => r.ids.map((i) => W().guidOf(i)))) && !listed(OWN.supportIdsOf(W(), [run(beside)]).map((i) => W().guidOf(i))), 'none of them is read, scheduled or taken for a support of the run');
  const surf = await load2(), n0 = supports(beside).length;
  change(SM.placeSupports({ runs: [beside], settings: { spacing: 900, end: 150, reach: 800 }, surfacesOf: surf }));
  ok(supports(beside).length > n0 && same() === '', 'placed closer together: they are exactly as they were', same());
  change(SM.placeSupports({ runs: [beside], settings: { spacing: 4000, end: 150, reach: 800 }, surfacesOf: surf }));
  ok(supports(beside).length < n0 + 1 && same() === '', 'placed further apart, ours fewer: they are exactly as they were', same());
  change(SM.removeSupports([beside]));
  ok(supports(beside).length === 0 && same() === '', 'ours removed: they stay', same());
  ed.undo();
  change(M.removeRuns([beside]));
  ok(!run(beside) && supports(beside).length === 0 && same() === '', 'the run deleted: they stay', same());
  ed.undo();
  ok(run(beside) && supports(beside).length > 0, 'undo brings the run and its supports back');
  const own = new Set(supports().map((s) => s.id));
  ok([...own].every((id) => !setsOf(id).includes(ADDON)) && [...own].every((id) => setsOf(id).includes(OWN.SUPPORT_PSET)), 'no support made here carries the add-on\'s set');
  ok(['mep/run-supports.js', 'mep/run-supports-model.js', 'mep/run-supports-ui.js', 'mep-model.js', 'mep-ui.js'].every((f) => !fs.readFileSync(path.join(APP, f), 'utf8').includes(ADDON)), 'and nothing that writes, changes or deletes names it: only the check that leaves such an element alone');
}

console.log('== worked out again: the same elements');
{
  let surf = await load2();
  change(SM.placeSupports({ runs: [beside], settings: { spacing: 1500, end: 150, reach: 800 }, surfacesOf: surf }));
  const before = supports(beside), all = before.map((s) => s.guid);
  const rest = () => supports(beside).map((s) => facts(W(), s.id)).join('\n'), was = rest();
  const r = change(SM.placeSupports({ runs: [beside], surfacesOf: surf }));
  ok(rest() === was && r.journal.created.length === 0, 'nothing changed: nothing is written', r.journal.created.length + ' new lines');
  // what a person adds to one
  const mine = before[1];
  change(OPS.op((w) => { w.upsertPset(mine.id, 'Site notes', [['Checked', 'IFCLABEL', 'yes']]); const l = w.touch(mine.id); l.Name = w.L('Bracket at the door'); w.write(l); return { id: mine.id, ids: [mine.id] }; }));
  const number = (id) => W().readPset(id, 'CadCraft_ElementNumber')?.Number;
  const numbers = new Map(before.map((s) => [s.guid, number(s.id)]));
  ok([...numbers.values()].every((x) => x !== undefined) && new Set(numbers.values()).size === before.length, 'each has a number of its own', JSON.stringify([...numbers.values()]));
  change(M.changeRun(beside, { points: [[500, 450, 1600], [4000, 450, 1600], [4000, 2000, 1600]] }));
  surf = await load2();
  change(SM.placeSupports({ runs: [beside], surfacesOf: surf }));
  let now = supports(beside);
  ok(now.length === before.length && now.map((s) => s.guid).sort().join() === all.slice().sort().join() && now.every((s) => near(s.at[2], 1600) && !s.moved), 'the run moved: the same supports, in their new places', JSON.stringify(now.map((s) => list(s.at))));
  ok(now.every((s) => number(s.id) === numbers.get(s.guid)), 'their numbers stay');
  const m2 = now.find((s) => s.guid === mine.guid), name = (id) => W().api.GetLine(ed.mid, id, false).Name.value;
  ok(W().readPset(m2.id, 'Site notes')?.Checked === 'yes' && name(m2.id) === 'Bracket at the door', 'and so do the properties and the name a person gave one');
  change(M.changeRun(beside, { size: '2' }));
  surf = await load2();
  change(SM.placeSupports({ runs: [beside], surfacesOf: surf }));
  now = supports(beside);
  ok(now.map((s) => s.guid).sort().join() === all.slice().sort().join() && now.every((s) => s.label === '2"') && now.filter((s) => s.guid !== mine.guid).every((s) => /2"/.test(name(s.id))) && name(now.find((s) => s.guid === mine.guid).id) === 'Bracket at the door', 'a larger pipe: the clamps and the names follow, not the name a person gave', now.map((s) => name(s.id)).join(' | '));
  // moved and deleted by hand
  const first = now[0], second = now[2];
  change(OPS.op((w) => { w.movePlacement(w.api.GetLine(w.mid, first.id, false).ObjectPlacement.value, 300, 0, 0, 0); return { id: first.id, ids: [first.id] }; }));
  ed.removeElements([second.id], { label: 'x' });
  ok(supports(beside).find((s) => s.guid === first.guid).moved && supports(beside).length === now.length - 1, 'one moved by hand is seen to have moved, one deleted is gone');
  change(SM.placeSupports({ runs: [beside], surfacesOf: surf }));
  ok(supports(beside).length === now.length && supports(beside).every((s) => !s.moved) && supports(beside).some((s) => s.guid === first.guid), 'worked out again: back in its place, and the missing one made');
  // pinned
  const pin = supports(beside)[0];
  change(PIN.setPinned([pin.guid], true));
  change(SM.placeSupports({ runs: [beside], surfacesOf: surf }));
  ok(supports(beside).length === now.length, 'one is pinned and nothing changes for it: not refused');
  change(M.changeRun(beside, { points: [[500, 500, 1500], [4000, 500, 1500], [4000, 2000, 1500]] }));
  surf = await load2();
  const pinned = supports(beside).map((s) => facts(W(), s.id)).join('\n');
  const why = [said(() => change(SM.placeSupports({ runs: [beside], surfacesOf: surf }))), said(() => change(SM.removeSupports([beside]))), said(() => change(M.removeRuns([beside])))];
  ok(why.every((k) => /pin/.test(k)) && supports(beside).map((s) => facts(W(), s.id)).join('\n') === pinned && run(beside), 'a pinned support is not moved or deleted: refused, and nothing is written', why.join());
  change(PIN.setPinned([pin.guid], false));
}

console.log('== the spacing is the person\'s own');
{
  const surf = await load2(), fresh = pipe([[500, 1000, 1500], [3500, 1000, 1500]]);
  const ask = (settings, runs = [fresh]) => said(() => change(SM.placeSupports({ runs, settings, surfacesOf: surf })));
  ok(ask(null) === 'mep.err.sup.typed' && ask({ spacing: null, end: null, reach: 1000 }) === 'mep.err.sup.typed' && ask({ spacing: 2000, end: null, reach: 1000 }) === 'mep.err.sup.typed' && ask({ spacing: 0, end: 0, reach: 1000 }) === 'mep.err.sup.typed', 'nothing typed: refused, no figure is made up');
  ok(supports(fresh).length === 0 && ask({ spacing: 2000, end: 0, reach: 1000 }) === '' && supports(fresh).length > 0, 'typed: placed (0 from the ends is a figure too)');
  const long = pipe([[-300000, 9000, 1500], [0, 9000, 1500]]), n = supports().length;
  ok(ask({ spacing: 100, end: 0, reach: 1000 }, [long]) === 'mep.err.sup.many' && supports().length === n, 'a slip that would make thousands is refused');
  const words = JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8'));
  ok(['pipe', 'typed', 'many', 'model'].every((k) => typeof words['mep.err.sup.' + k] === 'string') && ['bracket', 'hanger', 'floor'].every((k) => words['mep.sup.kind.' + k]), 'every refusal and every kind has its words');
}

console.log('== a run moved to another level');
{
  const branch = pipe([[1500, 2500, 300], [3500, 2500, 300]]);
  let surf = await load2();
  change(SM.placeSupports({ runs: [branch], settings: { spacing: 700, end: 120, reach: 600 }, surfacesOf: surf }));
  const was = supports(branch), up = OPS.snapshotModel(ed).levels[1].id;
  const mv = OPS.op((w) => { const r = M.readRuns(w).find((x) => x.guid === branch); B.moveBranch(w, { runs: [r], parts: r.parts, junctions: [] }, r.storey, up); return { id: null, ids: [] }; });
  change(mv);
  const st = stateOf(branch);
  ok(was.length > 2 && run(branch).storey === up && st && st.spacing === 700 && st.end === 120 && st.reach === 600 && st.stale && st.n === was.length, 'the figures typed are kept, and the supports marked as out of date', JSON.stringify(st));
  surf = await load2();
  change(SM.placeSupports({ runs: [branch], surfacesOf: surf }));
  const now = supports(branch);
  ok(now.length === was.length && now.every((s) => s.storey === up && !s.moved) && now.map((s) => s.guid).sort().join() === was.map((s) => s.guid).sort().join() && !stateOf(branch).stale, 'worked out again: the same supports, on the other level', JSON.stringify(now.map((s) => [s.storey, s.moved])));
  const w = W(), holds = [...ed.api.GetLineIDsWithType(ed.mid, WebIFC.IFCRELCONTAINEDINSPATIALSTRUCTURE)].map((i) => w.api.GetLine(w.mid, i, false)).filter(Boolean);
  ok(now.every((s) => holds.filter((r) => r.RelatedElements.some((h) => h.value === s.id)).length === 1), 'each contained in one level only');
}

console.log('== a run cut in two');
{
  const long = pipe([[500, 350, 700], [5500, 350, 700]]), surf = await load2();
  change(SM.placeSupports({ runs: [long], settings: { spacing: 900, end: 150, reach: 400 }, surfacesOf: surf }));
  const all = supports(long), last = all[all.length - 1], was = all.map((s) => s.guid).sort().join();
  change(OPS.op((w) => { w.upsertPset(last.id, 'Site notes', [['Checked', 'IFCLABEL', 'yes']]); return { id: last.id, ids: [last.id] }; }));
  change(LE.splitLine(LE.readLineElements(W(), run(long).storey).find((x) => x.guid === long), 2000));
  const rest = M.readRuns(W()).find((r) => r.guid !== long && near(r.points[0][0], 2500) && near(r.points[0][2], 700)).guid;
  const one = supports(long), two = supports(rest);
  ok(all.length === 7 && one.length === 3 && two.length === 4 && one.every((s) => s.at[0] < 2500) && two.every((s) => s.at[0] > 2500) && [...one, ...two].map((s) => s.guid).sort().join() === was, 'split: each part has the supports along it, the same elements', one.length + ' ' + two.length);
  ok(stateOf(long).stale && stateOf(rest).stale && stateOf(rest).spacing === 900 && stateOf(rest).end === 150 && stateOf(rest).reach === 400, 'both say the run changed, and the figures typed are there for both', JSON.stringify(stateOf(rest)));
  change(M.removeRuns([long]));
  ok(supports(long).length === 0 && supports(rest).length === 4 && W().readPset(W().productByGuid(last.guid), 'Site notes')?.Checked === 'yes', 'the first part deleted: the second keeps its supports and what a person added');
  ed.undo(); ed.undo();
  ok(!run(rest) && supports(long).map((s) => s.guid).sort().join() === was, 'undo: all of them are the one run\'s again');
  ed.redo();
  change(SM.placeSupports({ runs: [long, rest], surfacesOf: surf }));
  ok(!stateOf(long).stale && !stateOf(rest).stale && supports(long).length === 3 && supports(rest).some((s) => s.guid === last.guid), 'worked out again: each part its own');
  const unit = PI.inlineOnRun(W(), { run: rest, s: 1500, kind: 'pump' });
  const n = supports(rest).length;
  change(unit.op);
  const [p1, p2] = unit.runs.map((g) => supports(g));
  ok(p1.length > 0 && p2.length > 0 && p1.length + p2.length === n && Math.max(...p1.map((s) => s.at[0])) < Math.min(...p2.map((s) => s.at[0])), 'a pump put in a run: the same', p1.length + ' ' + p2.length);
}

console.log('== clear of the pipe it holds, and design options');
{
  const surf = await load2();
  change(SM.placeSupports({ runs: [beside, high, low], settings: { spacing: 1500, end: 150, reach: 800 }, surfacesOf: surf }));
  await load2();
  const cls = (re) => new Set([...model.classOf].filter(([, c]) => re.test(c)).map(([k]) => k)), sups = elementsOf(model.batches, cls(/^IfcDiscreteAccessory$/)), pipes = elementsOf(model.batches, cls(/^IfcPipe(Segment|Fitting)$/));
  const kb = model.keyBase || 0, runOf = new Map(supports().map((s) => [s.id + kb, s.run])), partOf = new Map(M.readRuns(W()).flatMap((r) => r.parts.map((q) => [q + kb, r.guid])));
  const hits = clashes(sups.filter((e) => runOf.has(e.key)), pipes, { tolerance: 0 }).filter((h) => runOf.get(h.a) === partOf.get(h.b));
  ok(runOf.size > 10 && sups.length >= runOf.size && pipes.length > 3 && hits.length === 0, 'a support is no clash with its own pipe', hits.length + ' of ' + runOf.size);
  // a wall of an option that is not in force, 100 mm from the pipe
  const alone = pipe([[-6000, 0, 1500], [-3000, 0, 1500]]);
  const id = change(OPS.drawWalls({ storey: L1, segs: [{ a: [-6500, 300], b: [-2500, 300] }], typeKey: 'concrete-200', height: 3000 })).id, wg = W().guidOf(id);
  change(OPT.addSet('Shaft', 'A')); change(OPT.addOption('Shaft', 'B')); change(OPT.assign([wg], 'Shaft', 'B'));
  const skipping = async () => { await load2(); return (w, r, box) => { const o = SM.otherOptions(w, r); return S.surfacesNear(S.hostsFrom(model.batches, model.classOf, { keyBase: model.keyBase || 0 }), toPlanOf(view.api.GetCoordinationMatrix(model.modelID), w.storeyWorld(r.storey)), box, (x) => o.has(x)); }; };
  const set = { spacing: 1500, end: 150, reach: 800 };
  change(SM.placeSupports({ runs: [alone], settings: set, surfacesOf: await skipping() }));
  ok(!supports(alone).some((s) => s.host === wg) && stateOf(alone).unsupported.length > 0, 'a wall of a design option that is not in force carries nothing');
  change(OPT.assign([alone, ...run(alone).parts.map((p) => W().guidOf(p))], 'Shaft', 'B'));
  change(SM.placeSupports({ runs: [alone], settings: set, surfacesOf: await skipping() }));
  ok(supports(alone).length > 0 && supports(alone).every((s) => s.host === wg), 'for a run in that same option it does');
}

console.log('== the types are BimCraft\'s own');
{
  const e4 = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((x) => e4.load(x))(new TextEncoder().encode(text));
  const ed4 = new IfcEditor(WebIFC, e4), W4 = () => new ModelWriter(WebIFC, ed4.api, ed4.mid), sameName = 'Pipe bracket';
  let theirType;
  ed4.modelChange(OPS.op((w) => { theirType = w.make('IFCDISCRETEACCESSORYTYPE', w.guid(), w.ownerHistory(), w.L(sameName), null, null, null, null, null, null, 'BRACKET'); return { id: null, ids: [] }; }), { label: 'x' });
  ed4.modelChange(M.placeRun({ storey: OPS.snapshotModel(ed4).levels[0].guid, kind: 'pipe', system: 'cw', mat: 'copper', cls: 'L', size: '1', slope: 0, points: [[0, 400, 1500], [3000, 400, 1500]] }), { label: 'pipe' });
  for (let i = 0; i < 2; i++) ed4.modelChange(SM.placeSupports({ runs: [M.readRuns(W4())[0].guid], settings: { spacing: 2000 / (i + 1), end: 150, reach: 1000 }, surfacesOf: () => [solid('wall', 0, [0, -100, 0], [6000, 100, 3000])] }), { label: 'supports' });
  const w = W4(), rel = [...ed4.api.GetLineIDsWithType(ed4.mid, WebIFC.IFCRELDEFINESBYTYPE)].map((i) => w.api.GetLine(w.mid, i, false)).filter(Boolean), ours = SM.readSupports(w).map((s) => s.id);
  const used = new Set(ours.map((x) => rel.find((r) => r.RelatedObjects.some((h) => h.value === x))?.RelatingType.value));
  ok(ours.length === 4 && used.size === 1 && !used.has(theirType) && !used.has(undefined), 'another tool\'s type of the same name is not used, and ours is made once', JSON.stringify([ours.length, [...used], theirType]));
}

console.log('== Properties of a pipe run (mep/run-supports-ui.js)');
{
  class Node {   // the little of the page these rows use
    constructor(tag) { this.tagName = tag.toUpperCase(); this.attributes = new Map(); this.childNodes = []; this.listeners = {}; this.style = {}; this.dataset = {}; this.className = ''; this.value = ''; }
    setAttribute(k, v) { this.attributes.set(k, String(v)); if (k === 'value') this.value = String(v); }
    getAttribute(k) { return this.attributes.get(k) ?? null; }
    append(...kids) { this.childNodes.push(...kids.filter((k) => k !== null && k !== undefined)); }
    replaceChildren(...kids) { this.childNodes = kids; }
    get textContent() { return this.childNodes.map((c) => (c instanceof Node ? c.textContent : String(c))).join(''); }
    set textContent(v) { this.childNodes = [String(v)]; }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    fire(type) { for (const fn of this.listeners[type] || []) fn({ target: this, preventDefault() {}, stopPropagation() {} }); }
  }
  globalThis.Node ??= Node;
  globalThis.document = { documentElement: { lang: '', dir: '' }, createElement: (tag) => new Node(tag), createTextNode: (s) => s, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const { t } = await imp('i18n.js'), UI = await imp('mep/run-supports-ui.js'), { fmtLen, parseLen } = await imp('model-units.js');
  let units = 'mm', shown = { e: view, m: model }, status = '';
  const R = { runs: [] };
  const A = { units: () => units, kb: () => 0, host: { status: (s) => { status = s; }, ifc: () => shown && { api: shown.e.api }, model: () => shown && shown.m } };
  const commit = (o, meta) => { try { ed.modelChange(o, meta); } catch (e) { if (!e.key) throw e; status = t(e.key, e.fill || {}); } };
  const rows = (guid) => {
    R.runs = M.readRuns(W()).map((r) => Object.assign(r, { sec: M.sectionOf(r), verts: M.runVertices(r) }));
    R.sups = UI.seatedSupports(W(), R.runs);
    const list = [], at = new Map(), put = (n, attr) => { at.set(attr, n); return n; };
    const kit = {
      rows: list, field: (label, a, b) => list.push(label, a, b),
      lenInput: (v, attr, onLen) => { const i = put(new Node('input'), attr); i.value = Number.isFinite(v) ? fmtLen(v, units) : ''; i.type = (s) => { i.value = s; onLen(parseLen(s, units)); }; return i; },
      button: (label, attr, fn) => { const b = put(new Node('button'), attr); b.append(label); b.click = fn; return b; },
    };
    UI.supportRows(R.runs.find((r) => r.guid === guid), kit, { A, R, t, L: (mm) => fmtLen(mm, units), W, commit });
    for (const n of list) if (n instanceof Node) for (const k of n.attributes.keys()) at.set(k, n);
    return at;
  };
  const one = pipe([[500, 500, 1200], [3500, 500, 1200]]), two = pipe([[500, 600, 900], [3500, 600, 900]]);
  await load2(); shown = { e: view, m: model };
  let p = rows(one);
  ok(p.get('data-mp-supspacing').value === '' && p.get('data-mp-supend').value === '' && parseLen(p.get('data-mp-supreach').value, units) === 1000 && !p.has('data-mp-supremove'), 'a new run: spacing and distance from ends are empty, for the person to type');
  units = 'ftin';
  ok(near(parseLen(rows(one).get('data-mp-supreach').value, units), 914.4, 0.5), 'in feet and inches the reach starts at 3 ft', rows(one).get('data-mp-supreach').value);
  units = 'mm';
  p.get('data-mp-supplace').click();
  ok(supports(one).length === 0 && status === t('mep.err.sup.typed'), 'Place supports before they are typed: says so, places none', status);
  p = rows(one); p.get('data-mp-supspacing').type('1200'); p.get('data-mp-supend').type('200');
  ok(rows(one).get('data-mp-supspacing').value === fmtLen(1200, units), 'what is typed stays while the panel is drawn again');
  const keep = shown; shown = null;
  p = rows(one); p.get('data-mp-supplace').click();
  ok(supports(one).length === 0 && status === t('mep.err.sup.model'), 'the model not loaded yet: refused in words', status);
  shown = keep;
  rows(one).get('data-mp-supplace').click();
  ok(supports(one).length === 4 && supports(one).every((s) => near(s.at[1], 500) && s.kind === 'bracket') && stateOf(one).end === 200, 'typed: placed', supports(one).length + ' ' + status);
  p = rows(one);
  ok(p.get('data-mp-supcount').textContent === t('mep.sup.count', { n: 4 }) && p.get('data-mp-supplace').textContent === t('mep.sup.again') && p.has('data-mp-supremove') && !p.has('data-mp-supstale') && p.get('data-mp-supspacing').value === fmtLen(1200, units), 'then: how many, the run\'s own figures, Work out again and Remove');
  p = rows(two);
  ok(p.get('data-mp-supspacing').value === fmtLen(1200, units) && p.get('data-mp-supend').value === fmtLen(200, units) && p.has('data-mp-supall'), 'the next run starts with what was typed last, and every run that has supports has one button');
  shown = null; const had = supports().map((s) => facts(W(), s.id)).join('\n');
  p.get('data-mp-supall').click();
  ok(supports().map((s) => facts(W(), s.id)).join('\n') === had, 'every run, with no model loaded: nothing is lost');
  shown = keep;
  change(M.changeRun(one, { points: [[500, 520, 1200], [3500, 520, 1200]] }));
  ok(rows(one).has('data-mp-supstale'), 'the run changed: said in Properties');
  await load2(); shown = { e: view, m: model };
  p = rows(lost);
  ok(p.has('data-mp-supnone') && p.get('data-mp-supnone').textContent.includes(fmtLen(stateOf(lost).unsupported[0].s, units)), 'places with nothing in reach are listed with their distance');
  const scene = () => { const sc = { symbols: [] }; rows(one); UI.supportMarks(sc, { A, R, elevOf: () => 0, visible: (r) => r.guid === one, range: { lo: -1, hi: 3001, hidden: new Set() }, color: () => '--ink' }); return sc.symbols; };
  ok(scene().length === 4 && scene().every((s) => s.lines.length === 2 && supports(one).some((x) => x.id === s.key)), 'on the plan: a cross at each');
  const mv = supports(one)[0];
  change(OPS.op((w) => { w.movePlacement(w.api.GetLine(w.mid, mv.id, false).ObjectPlacement.value, 0, 400, 0, 0); return { id: mv.id, ids: [mv.id] }; }));
  ok(scene().length === 3, 'one moved by hand is not drawn where it no longer is');
  ok(UI.placedSupports(W()).length === supports().length && UI.placedSupports(W()).some((x) => x.id === mv.id), 'the takeoff counts it with the others, as the schedule does');
  const say = console.error; let logged = 0; console.error = () => { logged++; };
  const broken = W(); broken.readPset = () => { throw new Error('unreadable'); };
  const none = UI.seatedSupports(broken, R.runs); console.error = say;
  ok(none.length === 0 && logged === 1, 'supports that cannot be read are none, and said in the console: the pipes are still drawn');
  rows(one).get('data-mp-supremove').click();
  ok(supports(one).length === 0 && !rows(one).has('data-mp-supremove'), 'Remove supports');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);