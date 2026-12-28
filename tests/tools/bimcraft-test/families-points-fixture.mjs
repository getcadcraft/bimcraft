/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1657: the building the browser test's 3D sections open: two levels, columns at x 1000, 4000 (both) and 7000 (level 2), a brace and a panel family. */
export async function famPointsFixture({ APP, WebIFC, IfcModel, quiet, out, fs, path }) {
  const FM = await import(path.join(APP, 'family-model.js'));
  const FO = await import(path.join(APP, 'family-ops.js'));
  const N = await import(path.join(APP, 'new-model.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const C = await import(path.join(APP, 'model-columns.js'));
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(N.newBuilding({ name: 'Braces', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'b.ifc', now: new Date('2026-12-25T12:00:00Z') })));
  const ed = new IfcEditor(WebIFC, eng);
  const lv = OPS.snapshotModel(ed).levels;
  ed.modelChange(C.placeColumns({ storey: lv[0].guid, points: [[1000, 0], [4000, 0]] }));
  ed.modelChange(C.placeColumns({ storey: lv[1].guid, points: [[4000, 0], [7000, 0]] }));
  const rec = (key, name, points, solids) => FM.readFamily({ format: FM.FAMILY_FORMAT, version: 1, key, name, kind: 'generic', host: 'none', params: [], points, solids }).family;
  ed.modelChange(FO.saveFamily(rec('fam-brace000', 'Brace', [{ name: 'Foot', at: [0, 0, 0] }, { name: 'Head', at: [3000, 0, 2000] }], [{ id: 's1', op: 'span', from: 1, to: 2, shape: 'rect', width: 100, height: 100 }])));
  ed.modelChange(FO.saveFamily(rec('fam-panel000', 'Panel', [[0, 0, 0], [1200, 0, 0], [1200, 0, 900], [0, 0, 900]].map((at, i) => ({ name: 'C' + (i + 1), at })), [{ id: 's1', op: 'panel', pts: [1, 2, 3, 4], thickness: 20, side: 'front' }])));
  void ModelWriter;
  const bytes = ed.save ? ed.save() : eng.api.SaveModel(eng.mid);
  fs.writeFileSync(out, bytes);
  console.log('wrote ' + out + ' ' + bytes.length);
  return 0;
}
