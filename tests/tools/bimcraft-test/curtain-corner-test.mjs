/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtain-corner-test.mjs — MW.1675, in Node: a curtain system's top that follows a level, its base offset, and the corner of two systems.
 *   node bin/test-bimcraft.mjs --curtain-corner
 */
import fs from 'node:fs';
import path from 'node:path';

export async function curtainCornerMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : '')); };
  const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
  const imp = (f) => import(path.join(APP, f));
  const P = await imp('workplane/plane.js'), OPS = await imp('model-ops.js'), CW = await imp('model-curtain.js'), LE = await imp('line-elements.js');
  const { ModelWriter } = await imp('model-write.js');
  const { IfcEditor } = await imp('ifc-edit.js');
  const { ids, val, productTriangles } = await imp('ifc-util.js');
  const N = await imp('new-model.js'), I18 = await imp('i18n.js');
  I18.init({ locale: 'en', strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
  const boot = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };
  const fresh = (levels = 2) => boot(new TextEncoder().encode(N.newBuilding({ name: 'Corner', levels: N.stackLevels(levels, 3000, (i) => 'Level ' + (i + 1)), fileName: 'c.ifc', now: new Date('2026-11-11T12:00:00Z') })));
  const W = (ed) => new ModelWriter(WebIFC, ed.api, ed.mid);
  const reopen = async (ed) => boot(ed.save());
  const refusal = (ed, run) => { try { ed.modelChange(run); return ''; } catch (e) { return e.key || e.message; } };
  const sys = (ed, i = 0) => CW.readCurtains(W(ed))[i];
  const levels = (ed) => OPS.snapshotModel(ed).levels;
  const psetOf = (ed, c) => W(ed).readPset(c.id, 'CadCraft_CurtainSystem');
  const height = (c) => c.totals.vMax - c.totals.vMin;
  const draw = (ed, a, b, extra = {}, z = 0) => {
    const lv = levels(ed)[0].guid, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return ed.modelChange(CW.placeCurtain({ storey: lv, frame: P.linePlane(a, b, z), outline: [[0, 0], [L, 0], [L, 3000 - z], [0, 3000 - z]], source: 'line', spacingU: 1500, spacingV: 1000, ...extra })).guid;
  };
  /** World vertices [x, y, z] (mm, z up) of products' bodies. */
  const verts = (ed, list) => list.flatMap((id) => { const p = productTriangles(ed.api, ed.mid, id, W(ed).unitMm).positions, out = []; for (let i = 0; i < p.length; i += 3) out.push([p[i] * W(ed).unitMm, p[i + 1] * W(ed).unitMm, p[i + 2] * W(ed).unitMm]); return out; });
  const qto = (ed, id, set) => { const w = W(ed), o = {}; for (const h of w.defNamed(id, set)?.line.Quantities || []) { const q = w.api.GetLine(w.mid, h.value, false); o[val(q.Name)] = Number(val(q.LengthValue ?? q.AreaValue ?? q.VolumeValue)); } return o; };

  console.log('== MW.1675 top that follows a level');
  {
    const ed = await fresh(), l2 = levels(ed)[1].guid, l1 = levels(ed)[0].guid;
    const plain = draw(ed, [0, 9000], [6000, 9000]);
    ok(psetOf(ed, sys(ed)).TopLevel === undefined && psetOf(ed, sys(ed)).TopOffset === undefined && psetOf(ed, sys(ed)).BaseOffset === undefined, 'a typed-height system writes none of the new properties');
    const g = draw(ed, [0, 0], [6000, 0], { topLevel: l2 });
    const c0 = () => CW.readCurtains(W(ed)).find((c) => c.guid === g);
    ok(c0().topLevel === l2 && near(height(c0()), 3000) && c0().linesV.length === 2, 'drawn to Level 2: 3000 high, two level lines', [c0().topLevel, height(c0()), c0().linesV]);
    const panes0 = c0().totals.panels;
    ed.modelChange(OPS.changeLevel(l2, { elevation: 3500 }));
    ok(near(height(c0()), 3500) && c0().linesV.length === 3 && c0().totals.panels === panes0 + 4, 'Level 2 up 500: 3500 high, a spaced line carried on, panes remade', [height(c0()), c0().linesV, c0().totals.panels]);
    ok(near(height(sys(ed, 0).guid === plain ? sys(ed, 0) : sys(ed, 1)), 3000), 'the typed system keeps its height');
    ed.undo();
    ok(near(height(c0()), 3000) && c0().totals.panels === panes0, 'one Undo gives level and system back', [height(c0()), c0().totals.panels]);
    ed.redo();
    ok(near(height(c0()), 3500), 'redo');
    ed.modelChange(CW.changeCurtain(g, { topOffset: -200 }));
    ed.modelChange(CW.changeCurtain(g, { baseOffset: 100 }));
    const c = c0();
    ok(near(height(c), 3200) && near(c.frame.o[2], 100) && near(Number(psetOf(ed, c).BaseOffset) * W(ed).unitMm, 100), 'top offset -200 and base offset 100: 3200 high from 100', [height(c), c.frame.o[2], psetOf(ed, c).BaseOffset]);
    ed.modelChange(OPS.changeLevel(l1, { elevation: 1000, shiftAbove: false }));
    ok(near(c0().frame.o[2], 1100) && near(height(c0()), 2200), 'its own level up 1000: the base goes with it, the top stays at Level 2', [c0().frame.o[2], height(c0())]);
    const flat = CW.readCurtains(W(ed)).find((x) => x.guid === plain);
    ok(near(flat.frame.o[2], 1000) && near(height(flat), 3000), 'a typed system on the moved level moves with it (origin too)', flat.frame.o);
    ed.modelChange(CW.changeCurtain(plain, { panel: { thickness: 30 } }));
    ok(near(CW.readCurtains(W(ed)).find((x) => x.guid === plain).frame.o[2], 1000), 'and a later change leaves it there');
    ed.undo(); ed.undo();
    ok(refusal(ed, OPS.changeLevel(l2, { elevation: 100, shiftAbove: false })) === 'model.err.cw.topbelow' && near(height(c0()), 3200) && near(levels(ed)[1].elevation, 3500), 'a level brought to the base is refused, nothing changed', [height(c0()), levels(ed)[1].elevation]);
    ok(refusal(ed, CW.changeCurtain(g, { topOffset: -3500 })) === 'model.err.cw.topbelow', 'an offset that puts the top below the base is refused');
    const saved = await reopen(ed), r = CW.readCurtains(W(saved)).find((x) => x.guid === g);
    ok(r.topLevel === l2 && near(r.topOffset, -200) && near(height(r), 3200), 'save and reopen', [r.topLevel, r.topOffset, height(r)]);
    ed.modelChange(CW.changeCurtain(g, { topLevel: '' }));
    ed.modelChange(OPS.changeLevel(l2, { elevation: 5000 }));
    ok(near(height(c0()), 3200) && !c0().topLevel, 'back to Height: a level move leaves it', height(c0()));
  }

  // two systems meeting at (6000, 0): A along X, B turned `deg` from A (the angle between the two as seen from the corner)
  const pair = async (deg = 90, a = {}, b = {}) => {
    const ed = await fresh(), C = [6000, 0], th = deg * Math.PI / 180, end = [C[0] - 4000 * Math.cos(th), C[1] + 4000 * Math.sin(th)];
    const A = draw(ed, [0, 0], C, a), B = draw(ed, C, end, b);
    const get = (g) => CW.readCurtains(W(ed)).find((c) => c.guid === g);
    const bis = [-1 + (end[0] - C[0]) / 4000, (end[1] - C[1]) / 4000];
    const side = (p) => { const L = Math.hypot(bis[0], bis[1]); return (bis[0] * (p[1] - C[1]) - bis[1] * (p[0] - C[0])) / L; };
    return { ed, A, B, get, side, C };
  };
  const posts = (c) => c.corner?.p || [];
  const span = (list, f) => { const v = list.map(f); return [Math.min(...v), Math.max(...v)]; };
  /** The two systems' solids lie on their own side of the bisector and reach it. */
  const meets = (t, kind) => {
    const a = span(verts(t.ed, t.get(t.A)[kind]), t.side), b = span(verts(t.ed, t.get(t.B)[kind]), t.side);
    const sa = a[1] <= 0.05 && b[0] >= -0.05 ? [a[1], b[0]] : [a[0], b[1]];
    const apart = (a[1] <= 0.05 && b[0] >= -0.05) || (a[0] >= -0.05 && b[1] <= 0.05);
    return { ok: apart && sa.every((x) => Math.abs(x) < 0.05), a, b };
  };

  console.log('== MW.1675 the corner');
  {
    const t = await pair(90), { ed, A, B, get } = t;
    ok(posts(get(A)).length === 1 && posts(get(A))[0].q.length === 4 && near(get(A).corner.e[1], 75) && near(get(B).corner.e[0], 75) && psetOf(ed, get(A)).CornerSet === undefined, 'default: today\'s block post, no new property', get(A).corner);
    const glass0 = get(A).totals.glass + get(B).totals.glass;
    ed.modelChange(CW.curtainCorner(B, 0, { width: 120 }));
    let p = posts(get(A))[0];
    ok(near(get(A).corner.e[1], 60) && near(get(B).corner.e[0], 75) && near(span(p.q, (q) => q[0])[1] - span(p.q, (q) => q[0])[0], 120), 'width 120 (typed on the other system): the post is 120 wide, its owner holds it, panes end at its faces', [get(A).corner, get(B).corner.e]);
    ok(psetOf(ed, get(A)).CornerSet !== undefined && psetOf(ed, get(B)).CornerSet === undefined, 'the owner keeps the settings');
    ed.modelChange(CW.curtainCorner(A, 1, { depth: 100 }));
    ok(near(get(B).corner.e[0], 50) && near(get(A).corner.e[1], 60), 'depth 100: the other system ends at 50', get(B).corner.e);
    ed.modelChange(CW.curtainCorner(A, 1, { section: 'angle', width: 200 }));
    p = posts(get(A))[0];
    ok(p.q.length === 6 && near(get(A).corner.e[1], 200) && near(get(B).corner.e[0], 200), 'angle, legs 200 long', [p.q, get(A).corner.e]);
    ok(refusal(ed, CW.curtainCorner(A, 1, { width: 40 })) === 'model.err.cw.cornersize' && near(get(A).corner.e[1], 200), 'legs shorter than the corner itself: refused, nothing changed');
    ed.modelChange(CW.curtainCorner(A, 1, { section: 'round', width: 180, material: 'Steel' }));
    p = posts(get(A))[0];
    ok(p.q.length === 32 && p.m === 'Steel' && near(get(A).corner.e[1], 90) && near(get(B).corner.e[0], 90), 'round 180: both end at the tangent, own material', [p.q.length, p.m, get(A).corner.e]);
    ed.modelChange(CW.curtainCorner(A, 1, { section: 'block', width: 120, depth: 0, material: '', kind: 'none' }));
    ok(!posts(get(A)).length && get(A).corner.e[1].c === 0 && near(Math.abs(get(A).corner.e[1].k), 1), 'No mullion: no post, the end is a mitre', get(A).corner);
    let m = meets(t, 'plates'); ok(m.ok, 'glass of both meets on the bisector', m);
    m = meets(t, 'members'); ok(m.ok, 'level and border pieces of both meet on the bisector', m);
    const glass1 = get(A).totals.glass + get(B).totals.glass, strips = 2 * 75 * 2900;
    ok(glass1 > glass0 + strips * 0.8 && glass1 < glass0 + strips * 1.2, 'glass area up by about the two strips', (glass1 - glass0) / 1e6);
    const vol = get(A).plates.reduce((n, id) => n + qto(ed, id, 'Qto_PlateBaseQuantities').NetVolume, 0);
    ok(vol > 0, 'plate quantities', vol);
    ed.modelChange(CW.curtainCorner(A, 1, { joint: 10 }));
    const a = span(verts(ed, get(A).plates), t.side), b = span(verts(ed, get(B).plates), t.side);
    const gapAB = Math.min(Math.abs(a[0]), Math.abs(a[1])) + Math.min(Math.abs(b[0]), Math.abs(b[1]));
    ok(near(gapAB, 10, 0.1), 'joint 10: the two plates 10 apart', [a, b]);
    ed.modelChange(CW.curtainCorner(A, 1, { joint: 0 }));
    const saved = await reopen(ed), r = CW.readCurtains(W(saved));
    ok(r.every((c) => c.cornerSet.concat([]).length === 2) && r[0].corner?.e[1]?.k !== undefined && r[0].cornerSet[1]?.kind === 'none' && !saved.save().includes('NaN'), 'save and reopen: the same corner', r[0].corner);
    // parted and met again
    const move = (d) => ed.modelChange(CW.moveCurtain(B, d));
    move([500, 0, 0]);
    ok(!get(A).corner?.e?.[1] && !get(B).corner?.e?.[0], 'moved away: both have their own end posts', [get(A).corner, get(B).corner]);
    move([-500, 0, 0]);
    ok(get(A).corner?.e?.[1]?.k !== undefined, 'moved back: the corner returns with its settings', get(A).corner);
    ok(refusal(ed, CW.curtainInfill(A, { at: [5600, 500], kind: 'window', typeKey: 'win-fixed' })) === 'model.err.cw.in.mitred', 'no window into a mitred pane');
    ed.modelChange(CW.curtainCorner(A, 1, { kind: 'mullion' }));
    ed.modelChange(CW.curtainInfill(A, { at: [5600, 500], kind: 'window', typeKey: 'win-fixed' }));
    let why = ''; try { ed.modelChange(CW.curtainCorner(A, 1, { kind: 'none' })); } catch (e) { why = e.key + ' ' + (e.fill?.what || ''); }
    ok(why.startsWith('model.err.cw.cornerdoor ') && why.length > 24 && posts(get(A)).length === 1, 'No mullion with a window in the end pane: refused, naming it', why);
  }
  for (const deg of [135, 45]) {
    const t = await pair(deg);
    ok(posts(t.get(t.A)).length === 1 && t.get(t.A).corner.e[1] > 0, deg + ' degrees: block post', t.get(t.A).corner);
    for (const section of ['angle', 'round']) { t.ed.modelChange(CW.curtainCorner(t.A, 1, { section })); ok(posts(t.get(t.A))[0].q.length > 4 && t.get(t.A).corner.e[1] > 0, deg + ' degrees: ' + section, t.get(t.A).corner.e); }
    t.ed.modelChange(CW.curtainCorner(t.A, 1, { section: 'block', kind: 'none' }));
    const m = meets(t, 'plates'), m2 = meets(t, 'members');
    ok(m.ok && m2.ok, deg + ' degrees, No mullion: glass and level pieces meet', [m, m2]);
    ok(near(Math.abs(t.get(t.A).corner.e[1].k), 1 / Math.tan(deg * Math.PI / 360), 1e-4), deg + ' degrees: the mitre follows the angle');
  }
  {
    const t = await pair(90, { mullion: { width: 50, depth: 100 } }, { mullion: { width: 50, depth: 200 } });
    t.ed.modelChange(CW.curtainCorner(t.A, 1, { kind: 'none' }));
    ok(meets(t, 'plates').ok && meets(t, 'members').ok, 'unequal depths: still on the bisector', meets(t, 'members'));
  }
  {
    const t = await pair(90, {}, {});
    t.ed.modelChange(CW.changeCurtain(t.B, { outline: [[0, 0], [4000, 0], [4000, 2400], [0, 2400]] }));
    t.ed.modelChange(CW.curtainCorner(t.A, 1, { kind: 'none' }));
    const a = t.get(t.A), b = t.get(t.B);
    ok(a.corner.e[1].upto === 2400 && b.corner.e[0].upto === undefined, 'unequal heights: the taller mitred up to the lower', [a.corner.e, b.corner.e]);
    const hi = verts(t.ed, a.plates).filter((p) => p[2] > 2410), lo = verts(t.ed, a.plates).filter((p) => p[2] < 2390);
    ok(near(span(hi, (p) => p[0])[1], 5950) && span(lo, (p) => p[0])[1] > 5999, 'above it the glass ends square at the end post, below it at the mitre', [span(hi, (p) => p[0])[1], span(lo, (p) => p[0])[1]]);
    const post = verts(t.ed, a.members).filter((p) => p[0] > 5999 && p[2] > 2399 && Math.abs(p[1]) < 80);
    ok(post.length > 0 && near(span(post, (p) => p[2])[0], 2400), 'an end post over that height', span(post, (p) => p[2]));
    ok(meets({ ...t }, 'plates').ok, 'the two still meet below');
  }
  {
    const t = await pair(90), { ed, A, B, get } = t;
    ed.modelChange(CW.curtainCorner(A, 1, { section: 'round', width: 200 }));
    const el = (g) => LE.readLineElements(W(ed), levels(ed)[0].id).find((x) => x.guid === g);
    ed.modelChange(LE.setLines([{ el: el(A), a: [-1500, 0], b: el(A).b }]));
    ok(get(A).cornerSet[1]?.section === 'round' && near(get(A).corner.e[1], 100) && near(get(A).totals.uMax - get(A).totals.uMin, 7500), 'extended: the settings stay', get(A).cornerSet);
    // a drag off the line turns the system about its other end
    ed.modelChange(LE.setLines([{ el: el(B), a: el(B).a, b: [8000, 4000] }]));
    const bb = el(B);
    ok(near(bb.b[0], 8000, 0.5) && near(bb.b[1], 4000, 0.5) && near(bb.a[0], 6000, 0.5) && near(bb.a[1], 0, 0.5) && get(A).corner?.p?.length === 1, 'an end dragged off the line: the system turns, the corner follows', [bb.a, bb.b]);
    ed.modelChange(LE.splitLine(el(A), 3000));
    const all = CW.readCurtains(W(ed)), kept = all.filter((c) => c.cornerSet[1]?.section === 'round');
    ok(all.length === 3 && kept.length === 1 && near(kept[0].corner?.e?.[1], 100) && all.reduce((n, c) => n + (c.corner?.p?.length || 0), 0) === 1 && all.every((c) => !c.cornerSet[0]), 'split: the half at the corner keeps the settings, one round post', all.map((c) => [c.cornerSet, c.corner?.e]));
    const txt = new TextDecoder().decode(ed.save()), ifc = await reopen(ed);
    ok(!txt.includes('NaN') && CW.readCurtains(W(ifc)).length === 3, 'save and reopen after a split');
  }
  console.log(`\n${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
