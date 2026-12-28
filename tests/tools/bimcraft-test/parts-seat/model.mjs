/* SPDX-License-Identifier: Apache-2.0 */
/**
 * MW.1482: the test models of seating any part on a linked model's walls, made with the app's own modules.
 * Link: two walls, south (0,0)-(8000,0) and west (0,0)-(0,6000), int-2x4: faces at 57.15 from the centre line.
 * Own model: basin, radiator, diffuser, ceiling light, cupboard, pipe (elbow and branch), duct, a crossing pipe, a chair 6 m away.
 */
import fs from 'node:fs';
import path from 'node:path';

export async function partsModels({ APP, ROOT, open }) {
  const imp = (f) => import(path.join(APP, f));
  const N = await imp('new-model.js'), OPS = await imp('model-ops.js'), WT = await imp('wall-tools.js'), EL = await imp('res-elec.js');
  const EQ = await imp('mep/equipment.js'), M = await imp('mep-model.js');
  await imp('mep/equip-more.js');
  const enc = (s) => new TextEncoder().encode(s);
  const blank = async (name) => open(enc(N.newBuilding({ name, levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: name + '.ifc', now: new Date('2026-12-23T10:00:00Z') })));
  const link = await blank('Walls');
  const LL = OPS.snapshotModel(link).levels[0];
  for (const pts of [[[0, 0], [8000, 0]], [[0, 0], [0, 6000]]]) link.modelChange(WT.drawPath({ storey: LL.guid, path: { points: pts }, typeKey: 'int-2x4', reference: 'center', height: 2700 }), { label: 'wall' });
  const own = await blank('Parts');
  const L1 = OPS.snapshotModel(own).levels[0];
  const base = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/library/seed/range.item.json'), 'utf8'));
  const item = (name, cls, w, d, h, z = 0) => ({ ...base, name, uuid: 'mw1482-0000-4000-8000-' + name.toLowerCase().padEnd(12, '0').slice(0, 12), version: 1, category: 'test/parts', ifc: { class: cls, predefined: 'NOTDEFINED' }, params: { width: w, depth: d, height: h },
    plan: { layers: [{ name: 'EQUIP', color: 7 }], entities: [{ type: 'poly', layer: 'EQUIP', color: null, closed: true, pts: [[-w / 2, -d], [w / 2, -d], [w / 2, 0], [-w / 2, 0]] }] },
    body: { type: 'box', x: -w / 2, y: -d, z, w, d, h } });
  const place = (it, x, y, rot, num) => own.placeItem(it, { storey: L1.id, x, y, rot, itemNumber: num, quantity: 1 });
  const ids = {};
  ids.basin = place(item('Basin', 'IfcSanitaryTerminal', 500, 400, 200, 700), 1000, 250, 0, '1').id;
  ids.cupboard = place(item('Cupboard', 'IfcFurniture', 800, 450, 1800), 500, 3000, 10, '2').id;
  ids.chair = place(item('Chair', 'IfcFurniture', 450, 450, 900), 6500, 5800, 0, '3').id;
  const eq = (spec) => { const r = own.modelChange(EQ.placeEquipment({ storey: L1.guid, ...spec }), { label: spec.kind }); return [...r.made.values()][0]; };
  ids.radiator = eq({ kind: 'radiator', x: 2500, y: 300, z: 150, rot: 0 });
  ids.terminal = eq({ kind: 'diffuser', x: 500, y: 4400, z: 2700, rot: 0 });
  const lamp = own.modelChange(EL.placeDevice({ level: L1.guid, kind: 'luminaire', units: 'mm', at: [3500, 400], angle: Math.PI / 2 }), { label: 'light' });
  ids.light = [...lamp.made.values()][0];
  const run = (kind, system, points, more = {}) => { const r = own.modelChange(M.placeRun({ storey: L1.guid, ...M.runDefaults(kind, system, undefined, 'us'), points, ...more }), { label: kind }); return [...r.made.values()][0]; };
  ids.pipe = run('pipe', 'cw', [[4000, 500, 2400], [6500, 520, 2400]]);
  ids.elbow = run('pipe', 'cw', [[6500, 520, 2400], [6500, 2000, 2400]]);
  ids.branch = run('pipe', 'cw', [[5000, 1500, 2400], [5000, 508, 2400]]);
  ids.duct = run('duct', 'supply', [[400, 4900, 2600], [420, 5800, 2600]]);
  ids.cross = run('pipe', 'cw', [[7400, 250, 2000], [7400, 900, 2000]]);
  const guidOf = (id) => own.api.GetLine(own.mid, id, false).GlobalId.value;
  const guids = Object.fromEntries(Object.entries(ids).map(([k, id]) => [k, guidOf(id)]));
  return { own, link, guids, level: L1 };
}
