/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft.mjs --equipweights` (MW.1241): the weights of MEP equipment. The sums and the list (mep/equip-weights.js), and
 * written and read back on a real editor in IFC4 (CadCraft_MepEquipment + the class's GrossWeight quantity), with undo.
 */
import path from 'node:path';
import fs from 'node:fs';

export async function equipWeightsMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + detail + ')' : '')); };
  const W = await import(path.join(APP, 'mep/equip-weights.js'));
  const E = await import(path.join(APP, 'mep/equipment.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const N = await import(path.join(APP, 'new-model.js'));

  // ---- the figures
  ok(W.cleanWeight(0) === 0 && W.cleanWeight('850') === 850 && W.cleanWeight(1e6) === 1e6, 'cleanWeight keeps 0, a text number and the top of the range');
  ok([null, undefined, '', ' ', -1, 1e6 + 1, NaN, Infinity, 'x', true].every((v) => W.cleanWeight(v) === null), 'cleanWeight refuses everything else');
  ok(W.parseWeight('') === null && W.parseWeight('1,010') === 1010 && W.parseWeight('12,5') === 12.5 && W.parseWeight('40 kg') === 40 && W.parseWeight('0') === 0, 'parseWeight: empty, thousands, decimal comma, unit, zero');
  ok(W.parseWeight('-3') === undefined && W.parseWeight('abc') === undefined && W.parseWeight('2000000') === undefined, 'parseWeight: what is not a weight');
  ok(Math.abs(W.parseWeight('100 lb', true) - 45.359237) < 1e-9 && W.showWeight(45.359237, true) === '100' && W.showWeight(1010) === '1,010', 'pounds in an inch model, and the separators');
  const full = W.operating({ weights: { dry: 850, fill: 40, curb: 120 } });
  ok(full.total === 1010 && full.missing.length === 0, 'operating weight 850 + 40 + 120');
  ok(W.operating({ weights: { dry: 90, fill: 0, curb: 5 } }).total === 95, 'a fill of 0 counts as typed');
  const part = W.operating({ weights: { dry: 850 } });
  ok(part.total === null && part.missing.join() === 'fill,curb', 'no total while something is missing', part.missing.join());

  const levels = [{ id: 2, name: 'Level 2', elev: 3000 }, { id: 1, name: 'Level 1', elev: 0 }];
  const r = W.weightRows([
    { guid: 'a', tag: 'AHU-1', kind: 'ahu', storey: 2, weights: { dry: 850, fill: 40, curb: 120 } },
    { guid: 'b', tag: 'B-1', kind: 'boiler', storey: 1, weights: {} },
    { guid: 'c', tag: 'P-10', kind: 'pump', storey: 1, weights: { dry: 30, fill: 2, curb: 3 } },
    { guid: 'd', tag: 'P-2', kind: 'pump', storey: 1, weights: { dry: 30, fill: 2, curb: 8 } },
    { guid: 'e', tag: 'D-1', kind: 'diffuser', storey: 2, weights: {} },
    { guid: 'f', tag: 'D-2', kind: 'diffuser', storey: 2, weights: { dry: 4 } },
  ], levels, { small: (e) => e.kind === 'diffuser' });
  ok(r.rows.map((x) => x.tag).join() === 'B-1,P-2,P-10,AHU-1,D-2', 'rows by level, then tag', r.rows.map((x) => x.tag).join());
  ok(r.levels.length === 2 && r.levels[0].total === 75 && r.levels[0].done === 2 && r.levels[0].of === 3, 'level 1: 75 kg, 2 of 3', JSON.stringify(r.levels[0]));
  ok(r.top.name === 'Level 2' && r.top.total === 1010 && r.top.done === 1 && r.top.of === 2 && r.notWeighed === 1, 'top level and the not-weighed count', JSON.stringify(r.top));
  const none = W.weightRows([{ guid: 'b', tag: '', kind: 'boiler', storey: 1, weights: {} }], levels);
  ok(none.levels[0].total === null && none.top.of === 0, 'nothing complete: no total; an empty top level');

  // ---- in the file
  const dec = (b) => new TextDecoder().decode(b);
  async function editorFor(bytes) {
    const eng = await quiet(IfcModel.create)(WebIFC, null);
    await quiet((b) => eng.load(b))(bytes);
    const ed = new IfcEditor(WebIFC, eng);
    return { ed, levels: OPS.snapshotModel(ed).levels, w: () => new ModelWriter(WebIFC, ed.api, ed.mid) };
  }
  const b = await editorFor(new TextEncoder().encode(N.newBuilding({ name: 'Weights', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'w.ifc', now: new Date('2026-12-22T12:00:00Z') })));
  const [L1, L2] = b.levels.map((l) => l.guid);
  const place = (spec) => [...b.ed.modelChange(E.placeEquipment(spec), { label: 'place' }).made.keys()][0];
  const ahu = place({ storey: L2, kind: 'ahu', values: {}, x: 3000, y: 2000, tag: 'AHU-1' });
  const boiler = place({ storey: L1, kind: 'boiler', values: {}, x: 6000, y: 2000, tag: 'B-1' });
  const get = (g, x = b) => E.readEquipment(x.w()).find((e) => e.guid === g);
  const text = () => dec(b.ed.save());
  const change = (g, ch) => b.ed.modelChange(E.changeEquipment(g, ch), { label: 'weight' });
  ok(!/DryWeightKg|IFCQUANTITYWEIGHT/.test(text()), 'nothing is written while nothing is typed');
  change(ahu, { weights: { dry: 850 } });
  ok(get(ahu).weights.dry === 850 && get(ahu).weights.fill === null && !/IFCQUANTITYWEIGHT/.test(text()), 'dry alone: a property, no gross weight yet');
  change(ahu, { weights: { fill: 40 } });
  change(ahu, { weights: { curb: 120 } });
  let s = text();
  ok(/Qto_UnitaryEquipmentBaseQuantities/.test(s) && /IFCQUANTITYWEIGHT\('GrossWeight',\$,#\d+,1010\.,\$\)/.test(s) && /IFCSIUNIT\(\*,\.MASSUNIT\.,\.KILO\.,\.GRAM\.\)/.test(s), 'complete: GrossWeight 1010 kg in the class\'s quantity set', (s.match(/IFCQUANTITYWEIGHT.*|IFCSIUNIT\(\*,\.MASS.*/g) || []).join(' '));
  change(ahu, { x: 3500 });
  ok(E.readEquipment(b.w()).find((e) => e.guid === ahu).weights.curb === 120 && (text().match(/IFCQUANTITYWEIGHT/g) || []).length === 1, 'a move keeps the weights, one quantity');
  change(boiler, { weights: { fill: 0 } });
  ok(get(boiler).weights.fill === 0 && get(boiler).weights.dry === null, '0 is written and read as typed');
  const again = await editorFor(b.ed.save());
  ok(JSON.stringify(get(ahu, again).weights) === '{"dry":850,"fill":40,"curb":120}' && get(boiler, again).weights.fill === 0, 'saved and opened again: the weights are there', JSON.stringify(get(ahu, again)?.weights));
  change(ahu, { weights: { curb: null } });
  s = text();
  ok(get(ahu).weights.curb === null && !/CurbWeightKg[^\n]*\b120\b|IFCQUANTITYWEIGHT|Qto_UnitaryEquipment|MASSUNIT/.test(s), 'curb taken away: the property and the gross weight go');
  b.ed.undo();
  ok(get(ahu).weights.curb === 120 && /IFCQUANTITYWEIGHT/.test(text()), 'undo brings them back');
  b.ed.undo(); b.ed.undo();   // the boiler's 0, then the move
  b.ed.undo();
  ok(get(ahu).weights.curb === null && get(ahu).weights.fill === 40, 'undo steps back through each entry', JSON.stringify(get(ahu).weights));
  change(ahu, { weights: { curb: -5 } });
  ok(get(ahu).weights.curb === null, 'a bad value is not written');
  const tank = place({ storey: L1, kind: 'tank', values: {}, x: 9000, y: 2000, tag: 'T-1', weights: { dry: 100, fill: 1000, curb: 0 } });
  ok(get(tank).weights.fill === 1000 && /Qto_TankBaseQuantities/.test(text()), 'weights given when placed');
  b.ed.modelChange(E.removeEquipment([tank]), { label: 'remove' });
  ok(!/Qto_TankBaseQuantities|IFCQUANTITYWEIGHT|MASSUNIT/.test(text()), 'a removed piece leaves no weight lines behind');
  const txt = text();
  const defined = new Set([...txt.matchAll(/^#(\d+)=/gm)].map((m) => m[1]));
  const dangling = [...txt.replace(/^#\d+=/gm, '').replace(/'(?:[^']|'')*'/g, '').matchAll(/#(\d+)/g)].filter((m) => !defined.has(m[1]));
  ok(!dangling.length, 'no dangling references', dangling.length);
  // ---- an IFC2X3 file (DetailCraft's public steel fixture)
  const c = await editorFor(fs.readFileSync(path.join(ROOT, 'tools/detailcraft-test/fixtures/ios-steel-ifc2x3.ifc')));
  const fan = [...c.ed.modelChange(E.placeEquipment({ storey: c.levels[0].guid, kind: 'fan', values: {}, x: 0, y: 0, weights: { dry: 20, fill: 0, curb: 3 } }), { label: 'place' }).made.keys()][0];
  const c2 = await editorFor(c.ed.save());
  ok(JSON.stringify(get(fan, c2)?.weights) === '{"dry":20,"fill":0,"curb":3}' && /IFCQUANTITYWEIGHT\('GrossWeight',\$,#\d+,23\.\)/.test(dec(c2.ed.save())), 'IFC2X3: written and read back');
  console.log(`equip-weights: ${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}
