/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1536: relations and dimensions on a family's sketch. Run: node tools/bimcraft-test/families-sketch-test.mjs (dev build; no browser). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
const I18n = await load('i18n.js');
I18n.init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const M = await load('family-model.js');
const K = await load('family-sketch.js');
const E = await load('family-edit.js');

let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { if (c) pass++; else { fail++; console.log('  FAIL ' + name + (extra ? ' — ' + extra : '')); } };
const near = (a, b, t = 0.01) => Math.abs(a - b) <= t;

const P = (key, value, kind = 'length') => ({ key, kind, value });
const raw = { format: 'cadcraft-family', version: 1, key: 'fam-sketch01', name: 'Sketched', kind: 'generic', host: 'none', params: [P('W', 600), P('H', 400), P('N', 3, 'integer'), P('A', 45, 'angle'), P('R', 80)],
  planes: [{ name: 'Left', axis: 'x', offset: '0' }],
  solids: [{ id: 's1', op: 'extrude', plane: 'xy', at: '0', depth: '100', style: 'solid', profile: [['0', '0'], ['600', '0'], ['600', '400'], ['0', '400']] }] };
let fam = M.readFamily(raw).family;
const stateOf = (f, vals = {}) => {
  const ev = M.evaluateFamily(f, vals), s = f.solids[0];
  return { pts: s.profile.map((p) => [Number(p[0]), Number(p[1]), p[2] || 0]), lit: s.profile.map(() => [true, true]), planes: (f.planes || []).map((p) => ({ name: p.name, axis: p.axis, at: Number(p.offset) })), env: ev.values || Object.fromEntries(f.params.map((p) => [p.key, p.value])) };
};
/** Add a relation as the editor does; a value typed afterwards. */
function add(f, t, refs, patch = null, i = 0) {
  const s = f.solids[i], st = stateOf(f), con = K.makeCon(s, st, t, refs);
  if (!con) return { ok: false, why: 'pick' };
  let r = K.tryCon(s, st, con);
  if (!r.ok) return r;
  if (patch) {
    const c = { ...r.solid.cons.find((x) => x.id === r.id), ...patch };
    r = K.tryCon(r.solid, r.state, c, { replace: c.id });
    if (!r.ok) return r;
  }
  const solids = f.solids.slice();
  solids[i] = { ...r.solid, profile: r.state.pts.map((p) => (p[2] ? [String(p[0]), String(p[1]), p[2]] : [String(p[0]), String(p[1])])) };
  const read = M.readFamily({ ...f, solids });
  if (!read.ok) return { ok: false, why: JSON.stringify(read.errors) };
  return { ok: true, fam: read.family, id: r.id };
}
const must = (r, name) => { ok(r.ok, name, r.why + ' ' + (r.with || [])); if (r.ok) fam = r.fam; return r; };
const prof = (vals = {}, f = fam) => M.evaluateFamily(f, vals).solids.get('s1').profile;

// (a) rectangle: width W, height H, left edge aligned to the plane and locked
const w = must(add(fam, 'dist', ['s0'], { val: 'W' }), 'width labeled W');
const h = must(add(fam, 'dist', ['s1'], { val: 'H' }), 'height labeled H');
const al = must(add(fam, 'align', ['s3', 'pl:Left'], { locked: true }), 'left edge aligned and locked');
ok(fam.version === 3, 'a recipe with relations is version 3');
let p = prof({ W: 900 });
ok(near(p[1][0], 900) && near(p[2][0], 900) && near(p[0][0], 0) && near(p[3][0], 0), '(a) W 900: the right edge moves, the left stays', JSON.stringify(p));
p = prof({ W: 900, H: 250 });
ok(near(p[2][1] - p[1][1], 250) && near(p[1][0], 900), '(a) H follows too', JSON.stringify(p));

// (e) a conflicting dimension is refused, naming W
const bad = add(fam, 'dist', ['s2'], { val: 700 });
ok(!bad.ok && bad.with.includes(w.id), '(e) a conflicting dimension is refused naming W', JSON.stringify(bad.with) + bad.why);
ok(K.conNames(fam.solids[0].cons, bad.with || [], { W: 600, H: 400 }).includes('W'), '(e) in words');

// (b) three inner upright guide lines, equal spacing across the width
{
  const s = { ...fam.solids[0], guides: [[100, 0, 100, 400], [200, 0, 200, 400], [500, 0, 500, 400]] };
  const cons = [...s.cons, { id: 'c90', t: 'vertical', r: ['g0'] }, { id: 'c91', t: 'vertical', r: ['g1'] }, { id: 'c92', t: 'vertical', r: ['g2'] }];
  fam = M.readFamily({ ...fam, solids: [{ ...s, cons }] }).family;
  must(add(fam, 'eqspace', ['s3', 'g2', 'g0', 'g1', 's1']), 'equal spacing over five lines');
  const g = M.evaluateFamily(fam, { W: 900 }).solids.get('s1').guides;
  ok(g && near(g[0][0], 225) && near(g[1][0], 450) && near(g[2][0], 675), '(b) 225, 450, 675 at W 900', JSON.stringify(g));
}

// (f) locked dimension at 100: dragging its end does not move it
{
  const tri = M.readFamily({ ...raw, solids: [{ ...raw.solids[0], profile: [['0', '0'], ['100', '0'], ['100', '50'], ['0', '50']] }] }).family;
  const r = add(tri, 'dist', ['s0'], { locked: true });
  ok(r.ok, '(f) dimension 100 locked', r.why);
  const d = K.drag(r.fam.solids[0], stateOf(r.fam), 'v1', [150, 0]);
  ok(!d.ok && d.held.includes(r.id), '(f) its end does not drag; the lock holds it', JSON.stringify(d));
  const free = K.drag(r.fam.solids[0], stateOf(r.fam), 'v2', [100, 80]);
  ok(free.ok && near(free.pts[2][1], 80), 'a free point drags');
}

// (c) angle between a sloped edge and the base, then labeled A
{
  let f = M.readFamily({ ...raw, solids: [{ ...raw.solids[0], profile: [['0', '0'], ['600', '0'], ['400', '300'], ['0', '300']] }] }).family;
  const base = add(f, 'align', ['s3', 'pl:Left'], { locked: true }); ok(base.ok, 'trapezoid aligned', base.why); f = base.fam;
  const len = add(f, 'dist', ['s0'], { val: 'W' }); ok(len.ok, 'trapezoid base', len.why); f = len.fam;
  const a = add(f, 'angle', ['s1', 's0'], { val: 60 }); ok(a.ok, '(c) angle 60', a.why); f = a.fam;
  const angle = (pp) => Math.atan2(pp[2][1] - pp[1][1], pp[1][0] - pp[2][0]) * 180 / Math.PI;
  ok(near(angle(prof({}, f)), 60, 1e-4), '(c) the edge stands at 60 degrees', String(angle(prof({}, f))));
  const lab = add({ ...f }, 'parallel', ['s0', 's2']); ok(!lab.ok && lab.why === 'implied', 'a relation that already holds is refused', JSON.stringify(lab));
  const s = f.solids[0], c = { ...s.cons.find((x) => x.id === a.id), val: 'A' };
  const t = K.tryCon(s, stateOf(f), c, { replace: c.id });
  ok(t.ok, '(c) labeled A', t.why);
  if (t.ok) ok(near(angle(t.state.pts), 45, 1e-4), '(c) the edge turns to 45', String(angle(t.state.pts)));
}

// (d) radius on an arc corner, labeled R
{
  const q = Math.tan(Math.PI / 8);
  let f = M.readFamily({ ...raw, solids: [{ ...raw.solids[0], profile: [['0', '0'], ['600', '0'], ['600', '300'], ['500', '400', 0], ['0', '400']] }] }).family;
  f.solids[0].profile = [['0', '0'], ['600', '0'], ['600', '320', q], ['520', '400'], ['0', '400']];
  for (const [t, refs] of [['tangent', ['s1', 's2']], ['tangent', ['s3', 's2']], ['align', ['s4', 'pl:Left']], ['dist', ['au', 'v1']], ['dist', ['av', 'v3']]]) {
    const r = add(f, t, refs); ok(r.ok, 'rounded corner ' + t + ' ' + refs, r.why + ' ' + (r.with || [])); if (r.ok) f = r.fam;
  }
  const rad = add(f, 'radius', ['s2'], { val: 'R' }); ok(rad.ok, '(d) radius labeled R', rad.why + ' ' + (rad.with || [])); if (rad.ok) f = rad.fam;
  for (const R of [80, 150, 40]) {
    const pp = prof({ R }, f);
    ok(near(600 - pp[3][0], R) && near(400 - pp[2][1], R) && near(pp[2][2], q, 1e-6), '(d) R ' + R + ' drives the corner', JSON.stringify(pp));
  }
}

// failure keeps the last good points and says which
{
  const s = fam.solids[0];
  const broken = M.readFamily({ ...fam, solids: [{ ...s, cons: [...s.cons, { id: 'c99', t: 'dist', r: ['s2'], val: 'H' }] }] }).family;
  const ev = M.evaluateFamily(broken, { W: 900 });
  ok(ev.ok && ev.notes.some((n) => n.key === 'fam.sk.failed' && n.fill.what), 'a sketch that cannot be solved says which relation and keeps the shape', JSON.stringify(ev.notes));
  ok(near(ev.solids.get('s1').profile[1][0], 600), 'the last good points are kept');
}

// points added and removed keep the relations right
{
  const r = E.insertPoint(fam, 's1', 0, [300, 0]);
  ok(r.ok && r.fam.solids[0].cons.some((c) => c.t === 'dist' && c.r.join() === 'v0,v2'), 'a split edge keeps its length between the ends', JSON.stringify(r.fam?.solids[0].cons));
  ok(near(prof({ W: 900 }, r.fam)[2][0], 900), 'and still drives');
  const x = E.removePoint(r.fam, 's1', 2);
  ok(x.ok && x.gone?.length > 0 && !x.fam.solids[0].cons.some((c) => c.r.includes('v4')), 'relations on a removed point go', JSON.stringify(x.gone));
  const ren = E.renameParam(fam, 'W', 'Wide');
  ok(ren.ok && ren.fam.solids[0].cons.some((c) => c.val === 'Wide'), 'renaming a parameter renames its labels');
  ok(!E.removeParam(fam, 'H').ok, 'a parameter a label uses cannot be removed');
}

// a hotspot that drives a labeled dimension
{
  const h = E.addHotspot(fam, { axis: 'x', drives: 'W', at: ['W', '0', '0'] });
  const d = h.ok && E.dragHotspot(h.fam, {}, h.fam.hotspots[0].id, [750, 0, 0]);
  ok(d && d.ok && near(M.evaluateFamily(d.fam || h.fam, d.values).solids.get('s1').profile[1][0], 750, 1), 'a hotspot drives a labeled dimension', JSON.stringify([h.error, d && d.error, d && d.values]));
}

ok(K.makeCon(fam.solids[0], stateOf(fam), 'dist', ['s0', 's1']) === null, 'no gap dimension between edges that cross');

// (h) round trip and older recipes
{
  const again = M.readFamily(JSON.parse(JSON.stringify(fam)));
  ok(again.ok && JSON.stringify(again.family.solids[0].cons) === JSON.stringify(fam.solids[0].cons), 'the relations read back');
  const old = M.readFamily(raw).family;
  ok(old.version === 1 && !old.solids[0].cons, 'a recipe without relations stays as it was');
  ok(JSON.stringify(M.evaluateFamily(old, {}).solids.get('s1').profile) === JSON.stringify([[0, 0, 0], [600, 0, 0], [600, 400, 0], [0, 400, 0]]), 'and evaluates the same');
}

console.log('\n' + pass + ' ok, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
