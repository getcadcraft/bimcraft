/* SPDX-License-Identifier: Apache-2.0 */
/** mw1507-house.mjs: the MW.1507 test house (two levels, plot with setbacks, hip roof, ceilings, kitchen, two bathrooms, a stair, three wall
 *  types, a floor, roof and ceiling build-up, a note set), made with BimCraft's own operations. buildHouse({ APP, WebIFC, IfcModel, quiet }) → { text, ed, w }. */
import path from 'node:path';

export async function buildHouse({ APP, WebIFC, IfcModel, quiet = (f) => f }) {
  const m = async (f) => import(path.join(APP, f));
  const N = await m('new-model.js'), { IfcEditor } = await m('ifc-edit.js'), { ModelWriter } = await m('model-write.js'), O = await m('model-ops.js'),
    Lv = await m('model-levels.js'), Site = await m('model-site.js'), SC = await m('model-site-constraints.js'), Sp = await m('spaces-ops.js'), St = await m('res-stair.js'), VM = await m('views-model.js'), Sl = await m('model-slabs.js');
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(N.newBuilding({ name: 'House', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'house.ifc', now: new Date('2026-12-09T12:00:00Z') })));
  const ed = new IfcEditor(WebIFC, eng), w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const [l1, l2] = Lv.readLevels(w()).sort((a, b) => a.elevation - b.elevation);
  const seg = (a, b, typeKey) => ({ a, b, typeKey });
  const ly = (mat, t, fn, core) => ({ mat, t, function: fn, core, kind: 'material', materialId: 'material-' + mat });
  const partition = { version: 1, key: 'wall-mw1507', name: 'Test partition', exterior: false, layers: [ly('gypsum', 12.5, 'finish', false), ly('studs', 90, 'structure', true), ly('gypsum', 12.5, 'finish', false)] };
  ed.modelChange(O.saveWallAssembly(partition));
  // 12 x 8 m: kitchen, living, two bathrooms on the ground floor, the same walls upstairs
  for (const l of [l1, l2]) {
    ed.modelChange(O.drawWalls({ storey: l.guid, segs: [seg([0, 0], [12000, 0], 'ext-2x6'), seg([12000, 0], [12000, 8000], 'ext-2x6'), seg([12000, 8000], [0, 8000], 'brick-2x4'), seg([0, 8000], [0, 0], 'brick-2x4'),
      seg([5000, 0], [5000, 8000], 'wall-mw1507'), seg([9000, 0], [9000, 8000], 'wall-mw1507'), seg([9000, 4000], [12000, 4000], 'wall-mw1507')], typeKey: 'ext-2x6' }));
  }
  const rooms = () => Sl.readDerived(w()).spaces;
  const nameAt = (l, x, name, use) => {
    const r = rooms().filter((s) => s.storey === l.id).find((s) => Math.abs(s.seed[0] - x[0]) < 2000 && Math.abs(s.seed[1] - x[1]) < 2000);
    if (r) ed.modelChange(Sp.nameRoom(r.guid, { name, use }));
    return !!r;
  };
  nameAt(l1, [2500, 4000], 'Kitchen', 'Kitchen'); nameAt(l1, [7000, 4000], 'Living room', 'Living'); nameAt(l1, [10500, 2000], 'Bathroom', 'Bathroom'); nameAt(l1, [10500, 6000], 'Bathroom 2', 'Bathroom');
  nameAt(l2, [2500, 4000], 'Bedroom', 'Bedroom'); nameAt(l2, [7000, 4000], 'Stair hall', 'Stair'); nameAt(l2, [10500, 2000], 'Study', 'Office'); nameAt(l2, [10500, 6000], 'Store', 'Storage');
  ed.modelChange(St.placeStair({ level: l1.guid, start: [5600, 1500], angle: 90, kind: 'straight', railings: 'both' }));
  ed.modelChange(O.placeFloor({ storey: l1.guid, seed: [2500, 4000], mode: 'building', typeKey: 'floor-timber-joist' }));
  for (const l of [l1, l2]) ed.modelChange(O.placeCeilings({ storey: l.guid, typeKey: 'ceiling-gypsum', height: 2500 }));
  ed.modelChange(O.placeRoof({ storey: l2.guid, seed: [2500, 4000], pitch: 30, typeKey: 'roof-timber' }));
  ed.modelChange(Site.setSiteOutline({ storey: l1.guid, points: [[-8000, -6000], [22000, -6000], [22000, 16000], [-8000, 16000]] }));
  ed.modelChange(SC.setSetbacks({ setbacks: [3000, 2000, 2000, 2000] }));
  ed.modelChange(VM.saveNoteSet({ name: 'Site notes', text: '# General\n- All dimensions to be checked on site.\n- Work to the drawings and the engineer\'s details.' }));
  // a chimney as another program writes one (BimCraft has no chimney tool): a 600 x 450 shaft through the roof
  ed.modelChange((e) => new ModelWriter(e.W, e.api, e.mid).run((x) => {
    const st = x.byGuid(l2.guid), line = x.api.GetLine(x.mid, st, false), lp = x.placeAt(line.ObjectPlacement.value, 0, 0, 0, 0);
    const id = x.make('IFCCHIMNEY', x.guid(), x.ownerHistory(), x.L('Chimney'), null, null, x.H(lp), null, null, null);
    const solid = x.extrude(x.profile([[2000, 2000], [2600, 2000], [2600, 2450], [2000, 2450]]), 0, 6000);
    x.setShape(id, [x.rep('body', 'Body', 'SweptSolid', [solid])]);
    x.make('IFCRELCONTAINEDINSPATIALSTRUCTURE', x.guid(), x.ownerHistory(), null, null, [x.H(id)], x.H(st));
    return { id, ids: [id] };
  }));
  const bytes = await ed.save();
  return { bytes: typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes, ed, w, l1, l2 };
}

// run directly: write tmp/mw1507/house.ifc for browser-sheet-drawn.mjs
if (process.argv[1]?.endsWith('mw1507-house.mjs')) {
  const fs = await import('node:fs');
  const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), APP = path.join(ROOT, 'public_html/assets/apps/bimcraft/dev');
  const WebIFC = await import(fs.existsSync(path.join(APP, 'ifc/api.js')) ? path.join(APP, 'ifc/api.js') : path.join(ROOT, 'lib/ifc/api.js'));
  const { IfcModel } = await import(path.join(APP, 'ifc-model.js'));
  const H = await buildHouse({ APP, WebIFC, IfcModel });
  fs.mkdirSync(path.join(ROOT, 'tmp/mw1507'), { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'tmp/mw1507/house.ifc'), H.bytes);
  console.log('wrote tmp/mw1507/house.ifc');
}
