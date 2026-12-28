/* SPDX-License-Identifier: Apache-2.0 */
/**
 * `node bin/test-bimcraft.mjs --precheck` (MW.1561): the check before "Route automatically" (mep/route-precheck.js). A two-storey
 * model made with the app's own ops (per storey 3 supply diffusers, 1 return grille, 2 basins, 1 toilet; an air handler on the
 * first): counts per storey and in all, differences against the expected numbers, parts without a connector per system, the
 * CadCraft_MepExpected property set saved and read back. --write keeps the models the browser check opens (fixtures/mep-route/).
 */
import path from 'node:path';
import fs from 'node:fs';

export async function precheckMode({ APP, ROOT, WebIFC, IfcModel, quiet, args = [] }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail ? ' (' + detail + ')' : '')); };
  const imp = (p) => import(path.join(APP, p));
  const { IfcEditor } = await imp('ifc-edit.js');
  const { ModelWriter } = await imp('model-write.js');
  const OPS = await imp('model-ops.js');
  const N = await imp('new-model.js');
  const FO = await imp('family-ops.js');
  const FS = await imp('family-starters.js');
  const E = await imp('mep/equipment.js');
  await imp('mep/hvac.js');
  const P = await imp('mep/route-precheck.js');

  async function editorFor(bytes) {
    const eng = await quiet(IfcModel.create)(WebIFC, null);
    await quiet((b) => eng.load(b))(bytes);
    const ed = new IfcEditor(WebIFC, eng);
    return { ed, levels: OPS.snapshotModel(ed).levels, w: () => new ModelWriter(WebIFC, ed.api, ed.mid) };
  }
  const b = await editorFor(new TextEncoder().encode(N.newBuilding({ name: 'Pre-route check', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'precheck.ifc', now: new Date('2026-12-24T12:00:00Z') })));
  const go = (opr) => b.ed.modelChange(opr, { label: 'test' });
  const levels = b.levels.map((l) => l.guid);
  const equip = (storey, kind, x, y, tag, values = {}, z = 2400) => [...go(E.placeEquipment({ storey, kind, values, x, y, z, tag, name: tag })).made.keys()][0];
  const put = (storey, family, x, y) => go(FO.placeFamily({ storey, family, x, y, rot: 0 }));
  equip(levels[0], 'ahu', 1500, 4000, 'AHU-1', { supplyW: 450, supplyH: 250 }, 0);
  const dif = [];
  for (const [n, st] of levels.entries()) {
    for (let i = 0; i < 3; i++) dif.push(equip(st, 'diffuser', 5000 + 2000 * i, 2000, 'S-' + (n + 1) + (i + 1), { system: 'supply' }));
    equip(st, 'grille', 7000, 6000, 'R-' + (n + 1), { system: 'return' });
    put(st, 'fam-lavatory', 3000, 7000); put(st, 'fam-lavatory', 4500, 7000); put(st, 'fam-wc', 6000, 7000);
  }
  const full = b.ed.save();

  console.log('== counts, nothing stated');
  let r = P.precheck(b.w(), 'ducts');
  const row = (res, key, s) => res.rows.find((x) => x.key === key && x.storey === s);
  ok(row(r, 'air:supply', '*')?.found === 6 && row(r, 'air:supply', levels[1])?.found === 3 && row(r, 'air:return', '*')?.found === 2 && row(r, 'eq:ahu', '*')?.found === 1, '6 supply (3 on level 2), 2 return, 1 air handler', JSON.stringify(r.rows.map((x) => [x.key, x.storeyName, x.found])));
  ok(r.ready && r.rows.every((x) => x.expected === null && x.diff === null), 'no expected numbers: nothing to report, ready');
  let d = P.precheck(b.w(), 'drain');
  ok(d.ready && row(d, 'fx:lav', '*')?.found === 4 && row(d, 'fx:wc', '*')?.found === 2 && !d.rows.some((x) => x.key.startsWith('air:')), 'drain: 4 basins, 2 toilets, no terminals; ready', JSON.stringify([d.findings, d.rows.map((x) => [x.key, x.found])]));
  let wt = P.precheck(b.w(), 'water', { hot: true });
  ok(wt.ready, 'water with hot: every fixture has cold, the basins hot; a toilet without hot is not a finding', JSON.stringify(wt.findings));

  console.log('== expected numbers: take from the model, the property set, save and reopen');
  let rows = P.fromModel(P.readExpected(b.w()), r);
  rows = P.fromModel(rows, d);
  go(OPS.op((w) => ({ id: P.writeExpected(w, rows), ids: [] })));
  ok(P.precheck(b.w(), 'ducts').ready && P.precheck(b.w(), 'drain').ready, 'after "take the numbers": ready for ducts and drain');
  const c = await editorFor(b.ed.save());
  const back = P.readExpected(c.w());
  ok(back.length === rows.length && back.every((x) => rows.some((y) => y.k === x.k && y.s === x.s && y.n === x.n)), 'the ' + rows.length + ' rows are the same after save and reopen', JSON.stringify(back.length));
  ok(P.setExpected(rows, 'fx:wc', '*', null).length === rows.length - 1 && P.setExpected(rows, 'fx:wc', '*', 9).find((x) => x.k === 'fx:wc' && x.s === '*').n === 9, 'one row typed or cleared, the others stay');
  if (args.includes('--write')) {
    const out = path.join(ROOT, 'fixtures/mep-route'); fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'precheck-two-storeys.ifc'), full);
  }

  console.log('== a supply terminal deleted on level 2');
  go(E.removeEquipment ? E.removeEquipment([dif[5]]) : OPS.op((w) => { w.dropProduct([w.byGuid(dif[5])]); return { id: null, ids: [] }; }));
  r = P.precheck(b.w(), 'ducts');
  ok(r.findings.length === 1 && r.findings[0].key === 'air:supply' && r.findings[0].storey === levels[1] && r.findings[0].found === 2 && r.findings[0].expected === 3 && !r.ready,
    'one finding: level 2, 2 supply terminals found, 3 expected (the all-levels count is not said twice)', JSON.stringify(r.findings));
  ok(row(r, 'air:supply', '*')?.diff === -1, 'the all-levels row still shows the difference');
  go(OPS.op((w) => ({ id: P.writeExpected(w, P.setExpected(P.readExpected(w), 'air:supply', levels[1], null)), ids: [] })));
  r = P.precheck(b.w(), 'ducts');
  ok(r.findings.length === 1 && r.findings[0].storey === '*', 'with no number for level 2, the all-levels number still finds it', JSON.stringify(r.findings));

  console.log('== a basin whose family has no drain connector');
  const fam = FS.starterRecipe('fam-lavatory');
  go(FO.importFamily({ ...fam, key: 'fam-nodrain', name: 'Basin without drain', connectors: fam.connectors.filter((x) => x.system !== 'san') }, { key: 'fam-nodrain' }));
  put(levels[0], 'fam-nodrain', 8000, 7000);
  d = P.precheck(b.w(), 'drain');
  const miss = d.findings.filter((x) => x.type === 'connector');
  ok(miss.length === 1 && miss[0].system === 'drain' && miss[0].storeyName === 'Level 1', 'drain: that basin, level 1, no drain connector', JSON.stringify(miss));
  ok(P.precheck(b.w(), 'ducts').findings.every((x) => x.type !== 'connector'), 'ducts: no connector finding for it (nor for any toilet or basin)');
  ok(P.precheck(b.w(), 'water').findings.every((x) => x.type !== 'connector'), 'water: it has its cold connector');
  ok(d.findings.some((x) => x.type === 'count' && x.key === 'fx:lav' && x.found === 3 && x.expected === 2), 'and level 1 now holds one basin more than expected');
  if (args.includes('--write')) fs.writeFileSync(path.join(ROOT, 'fixtures/mep-route/precheck-no-drain.ifc'), b.ed.save());

  console.log('== ports another program wrote');
  const H = P.hasConnector;
  ok(H([{ domain: 'pipe', system: '', flow: 'SOURCE' }], 'drain') && !H([{ domain: 'pipe', system: '', flow: 'SINK' }], 'drain') && !H([{ domain: 'pipe', system: 'cw', flow: 'SOURCE' }], 'drain'), 'drain: a plain outlet counts, a plain inlet or a water port does not');
  ok(H([{ domain: null, system: '', flow: 'SINK' }], 'duct') && H([{ domain: null, system: 'supply', flow: 'SINK' }], 'duct') && !H([{ domain: 'pipe', system: 'cw', flow: 'SINK' }], 'duct'), 'ducts: a plain port or a supply port counts, a water pipe does not');
  ok(H([{ domain: 'pipe', system: '', flow: 'SINK' }], 'cw') && !H([{ domain: 'pipe', system: '', flow: 'SINK' }], 'hw') && H([{ domain: 'pipe', system: '', flow: 'SINK' }, { domain: 'pipe', system: '', flow: 'SINK' }], 'hw'), 'water: one plain inlet is cold only; two count as cold and hot');
  ok(P.routesOfKey('eq:boiler').length === 0 && P.routesOfKey('eq:ahu').includes('ducts') && P.routesOfKey('eq:refnet').length === 0, 'a boiler\'s flue is not ductwork; the router\'s own joints are not counted', JSON.stringify([P.routesOfKey('eq:boiler'), P.routesOfKey('eq:ahu')]));

  console.log('\n' + good + ' passed, ' + bad + ' failed');
  return bad ? 1 : 0;
}
