/* SPDX-License-Identifier: Apache-2.0 */
/**
 * mass-cage-ifc-test.mjs: freeform masses written to IFC and read back, developed and followed (MW.1366), DOM-free:
 *   node bin/test-bimcraft.mjs --masscage
 */
import path from 'node:path';

export async function massCageMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + JSON.stringify(detail) + ')' : '')); };
  const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
  const imp = (f) => import(path.join(APP, f));
  const { ModelWriter } = await imp('model-write.js');
  const OPS = await imp('model-ops.js'), MO = await imp('mass-options.js'), MS = await imp('model-site-mass.js'), LK = await imp('mass-link.js');
  const C = await imp('mass-cage.js'), T = await imp('mass-cage-tools.js'), N = await imp('new-model.js');
  const { IfcEditor } = await imp('ifc-edit.js');
  const boot = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };
  let ed = await boot(new TextEncoder().encode(N.newBuilding({ name: 'Free', levels: N.stackLevels(2, 4000, (i) => 'Level ' + (i + 1)), fileName: 'mc.ifc', now: new Date('2026-12-22T12:00:00Z') })));
  const W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const opts = () => MO.readOptionSets(W()).flatMap((s) => s.options);
  const bar = () => opts().find((o) => o.option === 'Bar');
  const faceUp = (c, area) => c.f.map((_, i) => i).find((i) => C.faceNormalOf(c, i)[2] > 0.999 && near(C.faceArea(c, i), area, 1000));
  ed.modelChange(MO.addMassOption({ set: 'A', name: 'Bar', pts: [[0, 0], [20000, 0], [20000, 30000], [0, 30000]], floors: 10, floorHeight: 4000 }));
  const guid = bar().guid;
  const reshape = (cage) => ed.modelChange(MO.reshapeOption(guid, { cage }));
  let cage = C.cageOfSolid(MO.solidOf(bar()));
  reshape(cage);
  ok(bar().cage && near(bar().volume_m3, 24000, 0.1) && near(bar().gross_m2, 6000, 0.1) && bar().spaces === 10, 'made freeform: the same figures, 10 floor spaces', [bar().volume_m3, bar().gross_m2, bar().spaces]);
  cage = T.inset(cage, [faceUp(cage, 600e6)], 3000);
  cage = T.extrude(cage, [faceUp(cage, 336e6)], 8000);
  reshape(cage);
  ok(near(bar().volume_m3, 26688, 27) && bar().floors === 12 && near(bar().floorAreas_m2[11], 336, 0.01) && bar().spaces === 12, 'setback: 26688 m3, 12 floors, the top ones 336 m2', [bar().volume_m3, bar().floors, bar().floorAreas_m2]);
  ed.undo();
  ok(near(bar().volume_m3, 24000, 0.1) && bar().floors === 10, 'one undo takes the setback back');
  ed.redo();
  cage = T.setLevel(cage, 2);
  reshape(cage);
  const smooth = bar().volume_m3;
  ok(smooth < 26688 && smooth > 0.6 * 26688 && near(bar().footprint_m2, 600, 1), 'subdivided 2: smaller, footprint kept', [smooth, bar().footprint_m2]);
  let bytes = ed.save ? ed.save() : ed.api.SaveModel(ed.mid);
  ed = await boot(new Uint8Array(await bytes));
  const back = bar();
  ok(back && back.cage && back.cage.level === 2 && back.cage.crease.length === cage.crease.length && near(back.volume_m3, smooth, 1), 'saved and read again: the same shape, level and creases', back && [back.volume_m3, back.cage?.level]);
  const text = new TextDecoder().decode(new Uint8Array(await (ed.save ? ed.save() : ed.api.SaveModel(ed.mid))));
  ok(/IFCFACETEDBREP/.test(text), 'the IFC carries a faceted BREP');
  // another file takes it as a freeform option
  ed.modelChange(MO.addMassOption(MO.specOf(bar(), 'B')));
  const copy = opts().find((o) => o.guid !== guid);
  ok(copy?.cage && near(copy.volume_m3, smooth, 1), 'taken over from another file it stays freeform', copy?.volume_m3);
  ok(MO.optionFootprints(W()).length >= 1, 'the site check reads its outlines');

  console.log('== walls, floors, roof on a freeform mass');
  cage = T.setLevel(bar().cage, 0);
  reshape(cage);
  const run = LK.makeOnFaces(guid, { sides: [0, 1, 2, 3, 4, 5, 6, 7], floors: true, roof: true });
  ed.modelChange(run);
  ok(run.info.walls === 8 && run.info.floors === 12 && run.info.roofs === 3 && run.info.leaning === 0, '8 walls, 12 floors, 3 roof pieces (the ring joined in two, the top)', run.info);
  ok(LK.planFollow(W(), guid).every((r) => r.status === 'same'), 'all match the mass', LK.planFollow(W(), guid).filter((r) => r.status !== 'same'));
  const wider = C.cloneCage(cage);
  for (const p of wider.v) if (p[0] > 16999) p[0] += 1000;
  reshape(wider);
  const plan = LK.planFollow(W(), guid);
  ok(plan.some((r) => r.status === 'update') && !plan.some((r) => r.status === 'gone'), 'after a change they want updating', plan.map((r) => r.status));
  ed.modelChange(LK.followMass(guid));
  ok(LK.planFollow(W(), guid).every((r) => r.status === 'same'), 'update from mass moves them', LK.planFollow(W(), guid).filter((r) => r.status !== 'same'));
  ed.undo(); ed.undo(); ed.undo();
  const t = T.taper(bar().cage, [faceUp(bar().cage, 336e6)], { percent: 50 });
  reshape(t);
  const dev = MO.developOption(guid);
  ed.modelChange(dev);
  ok(dev.info.walls === 4 && dev.info.leaning === 4 && dev.info.floors === 12 && !opts().some((o) => o.guid === guid), 'Develop: walls only upright, 4 leaning faces counted, floors at every level, the mass gone', dev.info);
  ed.undo();
  ok(bar()?.cage, 'undo brings the mass back');
  const dev2 = MS.developMass({ guid });
  try { ed.modelChange(dev2); ok(dev2.info.walls === 4, 'the card develops it the same way', dev2.info); } catch (e) { ok(e.key === 'model.err.mass.nostoreys', 'the card: ' + e.key); }
  console.log(`${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
