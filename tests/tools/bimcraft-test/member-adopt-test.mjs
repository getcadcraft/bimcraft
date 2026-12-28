#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * member-adopt-test.mjs — MW.1409: imported straight beams and upright columns made editable (dev/member-adopt.js). DOM-free:
 *   nice -n 10 timeout 120 node tools/bimcraft-test/member-adopt-test.mjs
 * Our own file only (member-adopt-fixture.mjs): not tried on files of other programs.
 */
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { memberFixture, GUID, TAKEN, LEFT } from './member-adopt-fixture.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
const imp = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await imp('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(spec, ctx, next) {
  const m = { 'manifold-3d': 'manifold-3d/current/manifold.js', proj4: 'proj4/current/proj4.esm.min.js', delaunator: 'delaunator/current/index.js', 'robust-predicates': 'robust-predicates/current/index.js' };
  if (m[spec]) return { url: ${JSON.stringify(pathToFileURL(path.join(ROOT, 'public_html/assets/vendor/')).href)} + m[spec], shortCircuit: true };
  return next(spec, ctx);
}`), import.meta.url);
const WebIFC = await imp('ifc/api.js');
const { IfcModel } = await imp('ifc-model.js');
const { IfcEditor } = await imp('ifc-edit.js');
const { ModelWriter } = await imp('model-write.js');
const { productTriangles } = await imp('ifc-util.js');
const M = await imp('member-adopt.js'), F = await imp('floor-adopt.js'), C = await imp('model-columns.js'), B = await imp('model-beams.js'), MW = await imp('model-walls.js');
const quiet = (fn) => async (...a) => { const l = console.log, w = console.warn, e = console.error; console.log = console.warn = console.error = () => {}; try { return await fn(...a); } finally { console.log = l; console.warn = w; console.error = e; } };

let bad = 0;
const ok = (c, m, d = '') => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); };
const near = (a, b, e = 1) => Math.abs(a - b) <= e;
const load = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };

const get = (W, no) => W.productByGuid(GUID(no));
const measure = (ed, no) => M.measure(new ModelWriter(WebIFC, ed.api, ed.mid), new ModelWriter(WebIFC, ed.api, ed.mid).productByGuid(GUID(no)));
const same = (a, b) => (!a && !b) || M.sameShape(a, b);
const ALL = [...TAKEN, ...Object.keys(LEFT).map(Number), 98];

for (const metres of [false, true]) {
  console.log('== ' + (metres ? 'file in metres' : 'file in millimeters'));
  const ed = await load(new TextEncoder().encode(memberFixture({ metres })));
  (await imp('element-numbers.js')).numberOnOpen(ed);
  const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const guids = ALL.map(GUID);
  const state = () => JSON.stringify([C.readColumns(W()).length, B.readBeams(W()).length, ALL.map((n) => measure(ed, n)), ALL.map((n) => [W().readPset(get(W(), n), 'Maker_Data'), W().readPset(get(W(), n), 'Pset_ColumnCommon')])]);
  const before = state(), shapes = Object.fromEntries(ALL.map((n) => [n, measure(ed, n)]));
  ok(C.readColumns(W()).length === 0 && B.readBeams(W()).length === 0, 'no column or beam of ours');
  const plan = M.memberAdoptPlan(W(), guids);
  ok(plan.convert.length === TAKEN.length + 1, 'plan: ' + (TAKEN.length + 1) + ' to convert', { c: plan.convert.map((c) => c.name), r: plan.refused.map((r) => r.name + ':' + r.reason) });
  for (const [no, why] of Object.entries(LEFT)) ok(plan.refused.find((x) => x.guid === GUID(+no))?.reason === why, 'refused ' + no + ': ' + why, plan.refused.find((x) => x.guid === GUID(+no))?.reason);
  ok(/307 x 151/.test(plan.refused.find((x) => x.guid === GUID(83))?.vars?.size || ''), 'the odd section names its sizes', plan.refused.find((x) => x.guid === GUID(83))?.vars);
  ok(state() === before, 'planning writes nothing');
  ok(M.fixedMembersAll(W()).length === ALL.length - 1 + 0, 'fixed members on levels are listed (the one on no level is not)', M.fixedMembersAll(W()).length);
  {
    const ep = await load(new TextEncoder().encode(memberFixture({ metres }))), wp = new ModelWriter(WebIFC, ep.api, ep.mid);
    wp.run((x) => x.upsertPset(x.productByGuid(GUID(71)), 'CadCraft_Pin', [['Pinned', 'IFCBOOLEAN', true]]));
    ok(M.memberAdoptPlan(new ModelWriter(WebIFC, ep.api, ep.mid), [GUID(71)]).refused[0]?.reason === 'pinned', 'a pinned beam is left alone');
  }

  console.log('== the write');
  const r = ed.modelChange(M.adoptMembers(guids), { label: 'Make editable' });
  ok(r.converted.length === TAKEN.length, TAKEN.length + ' converted', { n: r.converted.length, r: r.refused.map((x) => x.name + ':' + x.reason) });
  ok(r.refused.find((x) => x.guid === GUID(98))?.reason === 'differs', 'a section that would change the solid is taken back and refused', r.refused.find((x) => x.guid === GUID(98)));
  ok(!W().readPset(get(W(), 98), 'CadCraft_Beam') && same(measure(ed, 98), shapes[98]), '... and is as it was');
  for (const n of ALL) ok(same(measure(ed, n), shapes[n]) || (console.log(JSON.stringify([shapes[n], measure(ed, n)])), false), 'same shape ' + n);
  const cols = C.readColumns(W()), beams = B.readBeams(W());
  const col = (n) => cols.find((x) => x.guid === GUID(n)), bm = (n) => beams.find((x) => x.guid === GUID(n));
  ok(cols.length === 5 && beams.length === 4, 'five columns and four beams of ours', [cols.length, beams.length]);
  ok(col(72)?.shape === 'round' && near(col(72).width, 400) && near(col(72).h, 3000), 'round column 400, 3000 high', col(72));
  ok(col(73)?.shape === 'steel' && col(73).section === 'HEB200' && near(col(73).angle, 30, 0.01), 'steel column HEB200 at 30 degrees', col(73));
  ok(col(75)?.shape === 'rect' && near(col(75).width, 300) && near(col(75).depth, 450) && near(col(75).at[0], 14200) && near(col(75).at[1], 12100), 'the mapped column stands where it did', col(75));
  ok(col(77)?.material === 'timber' && near(col(77).baseOffset, -200) && near(col(77).h, 3000), 'timber column, base 200 below the level', col(77));
  ok(col(78)?.material === 'concrete' && r.notes.length === 1 && r.notes[0].material === 'Mystery mix', 'unknown material: concrete, and said', r.notes);
  ok(bm(71)?.shape === 'rect' && near(bm(71).width, 300) && near(bm(71).depth, 500) && near(bm(71).len, 6000) && near(bm(71).top, 3000), 'concrete beam 300 x 500, 6 m, top at 3000', bm(71));
  ok(bm(74)?.section === 'IPE300' && near(bm(74).a[0], 1000) && near(bm(74).b[1], 16500 + 5000, 1), 'the mapped IPE300 runs where it did', bm(74) && [bm(74).a, bm(74).b, bm(74).top]);
  ok(bm(76) && near(bm(76).endRise, 1000, 1) && near(bm(76).len, 4000, 130), 'sloped beam: the end rises 1000', bm(76) && [bm(76).endRise, bm(76).len, bm(76).top]);
  ok(bm(79)?.section === 'UPN200' && near(bm(79).a[0], 2000) && near(bm(79).b[0], 6000), 'channel: the direction keeps its web on the same side', bm(79) && [bm(79).a, bm(79).b]);
  const maker = (n) => W().readPset(get(W(), n), 'Maker_Data')?.Mark;
  ok(TAKEN.every((n) => maker(n) === 'M' + n && W().guidOf(get(W(), n)) === GUID(n)), 'GlobalIds, names and property sets stay');
  const cm = W().readPset(get(W(), 72), 'Pset_ColumnCommon');
  ok(/T|true/i.test(String(cm.IsExternal)) && !/T|true/i.test(String(cm.LoadBearing)), 'IsExternal and LoadBearing stay as the file had them', cm);
  ok(W().readPset(get(W(), 72), 'Maker_Type_Data')?.Series === 'R400', 'what the old type said stays on the column');
  const matName = (n) => { const w = W(); let m = w.materialRel(get(w, n)); const l = w.api.GetLine(w.mid, m.def, false); return l.Name?.value ?? l.constructor.name; };
  ok(matName(71) === 'C30/37' && matName(77) === 'Glulam GL24h', 'the material name stays', [matName(71), matName(77), matName(73)]);
  {
    const re = await load(ed.save());
    const w2 = () => new ModelWriter(WebIFC, re.api, re.mid);
    ok(C.readColumns(w2()).length === 5 && B.readBeams(w2()).length === 4 && same(measure(re, 76), shapes[76]), 'saved and read again: still ours, same shape');
    ok(M.memberAdoptPlan(w2(), [GUID(71), GUID(72)]).already.length === 2, 'and already editable');
  }

  console.log('== undo, redo');
  ed.undo();
  ok(state() === before, 'one undo brings every element back');
  ed.redo();
  ok(C.readColumns(W()).length === 5 && B.readBeams(W()).length === 4, 'redo');
  ed.undo();

  console.log('== walls and members in one step');
  const all = ed.modelChange(F.adoptBoth([1, 2].map(GUID), [], guids), { label: 'Make editable' });
  const nw = metres ? 0 : 2;   // the wall fixture's numbers are millimeters: read as meters its walls are refused
  ok(all.converted.length === nw + TAKEN.length && all.convertedMembers.length === TAKEN.length && MW.readWalls(W()).length === nw, 'walls, beams and columns', all.converted.length);
  ed.undo();
  ok(state() === before && MW.readWalls(W()).length === 0, 'one undo takes all of them back');
}
console.log('== a steel beam with bolt holes (s-3325, s-3323)');
{
  const ed = await load(new TextEncoder().encode(memberFixture({ holes: true })));
  const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const at = (e, no) => M.measure(new ModelWriter(WebIFC, e.api, e.mid), new ModelWriter(WebIFC, e.api, e.mid).productByGuid(GUID(no)));
  const where = (no) => { const w = W(), m = w.api.GetWorldTransformMatrix(w.mid, w.api.GetLine(w.mid, w.productByGuid(GUID(no)), false).ObjectPlacement.value); return [m[12], m[13], m[14]].map((v) => Math.round(v * w.unitMm)); };
  const spot = () => [where(182), where(183), where(184)];
  const moved = (a, b, d) => a.every((v, i) => Math.abs(b[i] - v - d[i]) <= 1);
  const holes = () => (W().hostIndex().voids.get(get(W(), 97)) || []).length;
  const was = at(ed, 97), spots = spot(), bystander = at(ed, 184);
  ok(M.memberAdoptPlan(W(), [GUID(97)]).convert.length === 1 && M.memberAdoptPlan(W(), [GUID(92)]).refused[0].reason === 'opening', 'the steel beam is taken; a concrete one with an opening is still left');
  ed.modelChange(M.adoptMembers([GUID(97)]), { label: 'Make editable' });
  ok(B.readBeams(W()).length === 1 && holes() === 2 && M.sameShape(was, at(ed, 97)), 'editable, both holes still cut it');
  ok(spot().every((p, i) => moved(spots[i], p, [0, 0, 0])) && M.sameShape(bystander, at(ed, 184)), 'holes and the object sharing the placement are where they were', [spots, spot()]);
  const b = () => B.readBeams(W())[0], s1 = spot(), x = b();
  ed.modelChange(B.changeBeam(GUID(97), { a: [x.a[0], x.a[1] + 700], b: [x.b[0], x.b[1] + 700] }), { label: 'Move' });
  const s2 = spot();
  ok(moved(s1[0], s2[0], [0, 700, 0]) && moved(s1[1], s2[1], [0, 700, 0]) && moved(s1[2], s2[2], [0, 0, 0]), 'moved: the holes go with the beam, the other object stays', [s1, s2]);
  ed.modelChange(B.changeBeam(GUID(97), { height: b().height + 400, topLevel: '' }), { label: 'Raise' });
  const s3 = spot();
  ok(moved(s2[2], s3[2], [0, 0, 0]) && Math.abs(at(ed, 97).vol - was.vol) < was.vol * 1e-4, 'raised', [s3, at(ed, 97).vol, was.vol]);
  ok(W().hostIndex().voids.get(get(W(), 97)).every((o) => Math.abs(Number(W().readPset(o, B.KEPT_OPENING_PSET).Top) * W().unitMm - b().top) < 0.5), 'the holes know the new top');
  ok(moved(s2[0], s3[0], [0, 0, 400]) && moved(s2[1], s3[1], [0, 0, 400]), 'raised: the holes go up with it', [s2, s3]);
  const re = await load(ed.save());
  ok(at(re, 97) && M.sameShape(at(ed, 97), at(re, 97)), 'saved and read again');
  ed.modelChange(B.removeBeams([GUID(97)]), { label: 'Delete' });
  ok(!W().productByGuid(GUID(182)) && !W().productByGuid(GUID(183)), 'deleted: its holes go with it');
  ed.undo(); ed.undo(); ed.undo(); ed.undo();
  ok(B.readBeams(W()).length === 0 && holes() === 2 && spot().every((p, i) => moved(spots[i], p, [0, 0, 0])) && M.sameShape(was, at(ed, 97)), 'undo puts it all back');
}
{
  const en = JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8'));
  const missing = M.REASONS.filter((r) => !en['adopt.why.member.' + r.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())] && !en['adopt.why.' + r]);
  ok(!missing.length, 'every reason has words in English', missing);
}
console.log(bad ? bad + ' FAILED' : 'all passed');
process.exit(bad ? 1 : 0);
