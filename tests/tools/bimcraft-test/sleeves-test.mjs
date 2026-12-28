// SPDX-License-Identifier: Apache-2.0
/**
 * MW.1279: sleeves by a rule. node bin/test-bimcraft.mjs --sleeves
 * A room 6 × 4 m on two levels, a floor, a 2" steel pipe through the south wall and down through the floor, a 300 × 200 duct through
 * the east wall, a column on the pipe's line. The crossings are read the way the viewer reads them (mesh triangles), the cuts are
 * measured on the engine's own mesh.
 */
import path from 'node:path';

export async function sleevesMode({ APP, WebIFC, IfcModel, quiet }) {
  const imp = (f) => import(path.join(APP, f));
  const N = await imp('new-model.js'), OPS = await imp('model-ops.js'), MW = await imp('model-walls.js'), M = await imp('mep-model.js');
  const ST = await imp('mep/structure.js'), SL = await imp('sleeves-model.js'), CM = await imp('cutters-model.js'), COL = await imp('model-columns.js');
  const { ModelWriter } = await imp('model-write.js'), { IfcEditor } = await imp('ifc-edit.js');
  const { elementsOf } = await imp('clash.js');
  let bad = 0, good = 0;
  const ok = (cond, label, d = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); };
  const near = (a, b, e = 0.5) => Math.abs(a - b) <= e;

  console.log('== the rule');
  const o = { kind: 'pipe', system: 'cw', insulation: 0, outer: { w: 60.325, h: 60.325 } };
  ok(ST.sizeByRule(o, []).w === 120, 'no table: 60.3 + 2 × 25 rounded up to 10 = 120', ST.sizeByRule(o, []).w);
  ok(ST.sizeByRule({ ...o, insulation: 25 }, []).w === 170, 'with 25 mm insulation: 170', ST.sizeByRule({ ...o, insulation: 25 }, []).w);
  const rules = ST.sleeveRules([{ system: 'pipe:cw', from: '0', to: '100', clearance: '10', round: '25' }, { system: 'any', from: 0, to: null, clearance: 50, round: 50 }]);
  ok(ST.sizeByRule(o, rules).w === 100 && ST.sizeByRule(o, rules).row === 0, 'the first matching row: 80.3 rounded up to 25 = 100', ST.sizeByRule(o, rules));
  ok(ST.sizeByRule({ ...o, system: 'hw' }, rules).w === 200 && ST.sizeByRule({ ...o, outer: { w: 200, h: 200 } }, rules).row === 1, 'another system or a size past the range takes the next row');
  ok(ST.sizeByRule({ ...o, outer: { w: 100, h: 100 } }, [{ system: 'any', from: 0, to: null, clearance: 25, round: 0 }]).w === 150, 'round 0 = not rounded');
  ok(ST.sleeveRules([{ system: '<x>', clearance: -4, round: 'a' }, null])[0].system === 'any' && ST.sleeveRules('x').length === 0, 'a table from a file is checked');

  const text = N.newBuilding({ name: 'Sleeves', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 's.ifc', now: new Date('2026-12-22T12:00:00Z') });
  const engine = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => engine.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, engine);
  const [L1, L2] = OPS.snapshotModel(ed).levels.map((l) => l.guid);
  const P4 = [[0, 0], [6000, 0], [6000, 4000], [0, 4000]];
  ed.modelChange(OPS.drawWalls({ storey: L1, segs: P4.map((p, i) => ({ a: p, b: P4[(i + 1) % 4] })), typeKey: 'ext-2x6', topLevel: L2 }));
  ed.modelChange(OPS.placeFloor({ storey: L1, seed: [2000, 2000], mode: 'room', kind: 'concrete' }));
  ed.modelChange(COL.placeColumns({ storey: L1, points: [[3000, 700]] }));
  const pts = [[3000, -1500, 600], [3000, 1500, 600], [3000, 1500, -900]];
  ed.modelChange(M.placeRun({ storey: L1, kind: 'pipe', system: 'cw', mat: 'steel', cls: '40', size: '2', points: pts }));
  ed.modelChange(M.placeRun({ storey: L1, kind: 'duct', system: 'supply', shape: 'rect', w: 300, h: 200, points: [[5000, 2000, 2400], [7000, 2000, 2400]] }));
  const W = () => new ModelWriter(ed.W, ed.api, ed.mid);
  const runs = () => M.readRuns(W()), pipe = () => runs().find((r) => r.kind === 'pipe');

  /** The model as the viewer has it, and the list's crossings. */
  async function crossings() {
    const eng = await quiet(IfcModel.create)(WebIFC, null), m = await quiet((x) => eng.load(x))(ed.save());
    const ed2 = new IfcEditor(WebIFC, eng), w2 = new ModelWriter(WebIFC, ed2.api, ed2.mid);
    const C = eng.api.GetCoordinationMatrix(m.modelID);
    const ap = (Mx, v) => [Mx[0] * v[0] + Mx[4] * v[1] + Mx[8] * v[2] + Mx[12], Mx[1] * v[0] + Mx[5] * v[1] + Mx[9] * v[2] + Mx[13], Mx[2] * v[0] + Mx[6] * v[1] + Mx[10] * v[2] + Mx[14]];
    const toViewer = (st, p) => { const q = ap(w2.storeyWorld(st), p).map((x) => x / 1000); return ap(C, [q[0], q[2], -q[1]]); };
    const st = elementsOf(m.batches, ST.setKeys(m.classOf, 'structure'));
    for (const e of st) e.cls = m.classOf.get(e.key);
    return { rows: ST.openings({ runs: M.readRuns(w2), structure: st, toViewer, keyOf: (id) => id, members: true }), eng };
  }
  const sleeves = () => SL.readSleeves(W());
  const asRows = (rows) => rows.filter((r) => !r.member).map((r) => ({ ...r, hostId: r.element }));

  console.log('== the crossings');
  const first = (await crossings()).rows, cut = asRows(first);
  ok(cut.length === 3 && first.filter((r) => r.member).length === 1, 'pipe through wall and floor, duct through wall; one column listed as a member', first.map((r) => [r.cls, r.sizeLabel, !!r.member]));
  const vol = (id) => CM.volumeOf(W(), id);
  const hosts = cut.map((r) => r.element), V0 = hosts.map(vol);

  console.log('== make sleeves');
  const before = ed.changes.length;
  const made = ed.modelChange(SL.addSleeves(cut));
  let s = sleeves();
  ok(made.added === 3 && s.length === 3 && ed.changes.length === before + 1, 'three sleeves in one change', [made.added, s.length]);
  const pw = s.find((x) => x.shape === 'cylinder' && x.at[1] < 100), du = s.find((x) => x.shape === 'box');
  ok(pw?.diameter === 120 && du?.width === 350 && du?.depth === 250, 'sizes by the default rule: Ø120, 350 × 250', s.map((x) => [x.shape, x.diameter, x.width, x.depth]));
  ok(s.every((x) => x.openings === 1 && !x.state && !x.failed.length), 'each cuts its one element', s.map((x) => [x.openings, x.state, x.failed]));
  const took = hosts.map((id, i) => (V0[i] - vol(id)));
  const want = (r, i) => (r.shape === 'round' ? Math.PI * 0.06 ** 2 : 0.35 * 0.25) * r.through / 1000;
  ok(cut.every((r, i) => near(took[i], want(r, i), want(r, i) * 0.02)), 'the hole is the sleeve times the thickness', cut.map((r, i) => [took[i], want(r, i)]));
  const after = (await crossings()).rows;
  ok(after.filter((r) => !r.member).length === 0, 'a sleeved crossing is no longer a crossing of the mesh', after.map((r) => r.cls));
  const again = ed.modelChange(SL.addSleeves(cut));
  ok(again.changed === 3 && again.added === 0 && sleeves().length === 3, 'Make again changes the same three, never adds', [again.added, again.changed, sleeves().length]);
  ed.undo();

  console.log('== the run moves 200 mm');
  ed.modelChange(M.changeRun(pipe().guid, { points: pts.map((p) => [p[0] + 200, p[1], p[2]]) }));
  s = sleeves();
  ok(s.filter((x) => x.shape === 'cylinder').every((x) => near(x.at[0], 3200) && !x.state && x.openings === 1), 'both pipe sleeves followed to x 3200', s.map((x) => [x.at, x.state, x.openings]));
  ok(near(V0[0] - vol(hosts[0]), took[0], 1e-5) && near(V0[1] - vol(hosts[1]), took[1], 1e-5), 'the old holes are closed, the new ones are the same size');
  console.log('== the rule changes: sleeves follow');
  ed.modelChange(ST.saveSleeveRules([{ system: 'any', from: 0, to: null, clearance: 40, round: 50 }]));
  ok(ST.readSleeveRules(W()).length === 1 && sleeves().filter((x) => x.shape === 'cylinder').every((x) => x.diameter === 150), 'saved in the project; Ø150', sleeves().map((x) => x.diameter || x.width));
  ed.undo();
  ok(sleeves().filter((x) => x.shape === 'cylinder').every((x) => x.diameter === 120), 'undo: Ø120 again');

  console.log('== the run leaves the wall, then is deleted');
  ed.modelChange(M.changeRun(pipe().guid, { points: [[3000, 1000, 600], [3000, 1500, 600], [3000, 1500, -900]] }));
  s = sleeves();
  ok(s.filter((x) => x.state === 'moved').length === 1, 'the wall sleeve is flagged moved, the floor one stays', s.map((x) => x.state));
  const stale = s.find((x) => x.state === 'moved');
  ed.modelChange(SL.addSleeves([], { drop: [stale.guid] }));
  ok(sleeves().length === 2 && near(vol(hosts[0]), V0[0], 1e-5), 'dropped with nothing to make: the wall is whole');
  ed.undo(); ed.undo();
  ed.modelChange(M.removeRuns([pipe().guid]));
  s = sleeves();
  ok(s.filter((x) => x.state === 'norun').length === 2, 'run deleted: its two sleeves say so', s.map((x) => x.state));
  ed.modelChange(SL.removeSleeves(s.filter((x) => x.state === 'norun').map((x) => x.guid)));
  ok(sleeves().length === 1 && near(vol(hosts[0]), V0[0], 1e-5), 'removed: one sleeve left, the wall whole');
  ed.undo(); ed.undo();
  ed.undo();   // the move
  ed.undo();   // the sleeves
  ok(sleeves().length === 0 && hosts.every((id, i) => near(vol(id), V0[i], 1e-5)), 'undone back to no sleeve and whole walls', sleeves().length);
  ed.modelChange(SL.addSleeves(cut));
  const re = await quiet(IfcModel.create)(WebIFC, null), rm = await quiet((x) => re.load(x))(ed.save());
  ok([...rm.classOf.values()].filter((c) => c === 'IfcOpeningElement').length >= 3 || rm.batches.length > 0, 'the saved IFC opens again');
  const ed3 = new IfcEditor(WebIFC, re);
  ok(SL.readSleeves(new ModelWriter(WebIFC, ed3.api, ed3.mid)).length === 3, 'and its three sleeves are read back');

  console.log('== ' + good + ' ok, ' + bad + ' failed');
  return bad ? 1 : 0;
}
