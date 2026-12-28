// SPDX-License-Identifier: Apache-2.0
// MW.1722: a family checked over every size, switch and number range (dev/family-check.js). Run by
// bin/test-bimcraft.mjs --families --only check.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function familyCheckSection({ APP, ROOT, ok, WebIFC, IfcModel, quiet, building }) {
  console.log('== a family checked over every size, switch and range (family-check.js, MW.1722)');
  const imp = (f) => import(path.join(APP, f));
  const C = await imp('family-check.js'), FM = await imp('family-model.js'), FO = await imp('family-ops.js'), FE = await imp('family-edit.js'), O = await imp('model-openings.js'), { familyScratch } = await imp('family-ifc.js');
  const dir = path.join(ROOT, 'public_html/assets/vendor/manifold-3d/current');
  const man = await (await import(pathToFileURL(path.join(dir, 'manifold.js')).href)).default({ locateFile: (f) => path.join(dir, f) });
  man.setup();

  const P = (key, value, extra = {}) => ({ key, kind: 'length', value, ...extra });
  const glassW = 'Width - 2 * Frame - if(Louvre, 300, 0)';
  const win = (extra = {}) => ({ format: 'cadcraft-family', version: 1, key: 'fam-chkwin01', name: 'Check window', kind: 'window', host: 'wall', base: 'win-double-hung', ifc: { class: 'IfcWindow' },
    params: [P('Width', 900, { min: 250, max: 1500 }), P('Height', 1200), P('Frame', 50), { key: 'Louvre', kind: 'yesno', value: 0 }, { key: 'Idle', kind: 'yesno', value: 0 }],
    solids: [{ id: 's1', name: 'Jamb', op: 'box', x0: '0', y0: '-60', z0: '0', x1: 'Frame', y1: '60', z1: 'Height', style: 'frame' },
      { id: 's2', name: 'Glass', op: 'box', x0: 'Frame', y0: '-5', z0: 'Frame', x1: 'Frame + ' + glassW, y1: '5', z1: 'Height - Frame', style: 'glass' }],
    booleans: [], ...extra });
  const sizes = [600, 900, 1200].map((w) => ({ name: 'W' + w, values: { Width: w, Height: 1200, Frame: 50 } }));

  // ---- ranges read and written
  const r = FM.readFamily(win());
  ok(r.ok && r.family.version === 6 && r.family.params[0].min === 250 && r.family.params[0].max === 1500, 'a range is read; the family is version 6', JSON.stringify(r.errors));
  const plain = FM.readFamily(win({ params: [P('Width', 900), P('Height', 1200), P('Frame', 50), { key: 'Louvre', kind: 'yesno', value: 0 }] }));
  ok(plain.ok && plain.family.version === 1 && !/"min"|"max"/.test(JSON.stringify(plain.family)), 'a family without ranges reads as before: version 1, no new fields', JSON.stringify(plain.errors));
  const driven = FM.readFamily(win({ params: [P('Width', 900), P('Height', 1200), P('Frame', 50, { formula: 'Width / 20', min: 1, max: 2 }), { key: 'Louvre', kind: 'yesno', value: 0 }] }));
  ok(driven.ok && driven.family.params[2].min === undefined, 'a formula parameter takes no range');
  const badv = FM.readFamily(win({ params: [P('Width', 900, { max: 500 }), P('Height', 1200), P('Frame', 50), { key: 'Louvre', kind: 'yesno', value: 0 }] }));
  ok(!badv.ok && badv.errors[0].key === 'fam.err.range.max', 'a default outside its range is refused', JSON.stringify(badv.errors));
  const set = FE.setParam(r.family, 'Width', { min: 100 }), clear = FE.setParam(r.family, 'Width', { min: null, max: null }), order = FE.setParam(r.family, 'Width', { min: 1600 });
  ok(set.ok && set.fam.params[0].min === 100 && clear.ok && FM.readFamily(clear.fam).family.version === 1 && !order.ok && order.error.key === 'fam.err.range.order', 'the editor sets, clears and refuses a range', JSON.stringify([set.error, order.error]));

  // ---- case counts and the pairwise cover
  const sw = C.switchesOf(r.family);
  ok(sw.used.map((u) => u.key).join() === 'Louvre' && sw.unused.join() === 'Idle', 'a switch nothing reads is left out and listed', JSON.stringify(sw));
  const plan = C.planCases({ nSizes: 3, switches: sw.used, ranges: C.rangesOf(r.family, sizes), budget: 2000 });
  ok(plan.cases === 3 * 2 * 10 && plan.list.length === plan.cases && !plan.sampled, '3 sizes × 2 switch settings × (as it is + 9 steps) = 60 cases', String(plan.cases));
  const domains = Array.from({ length: 12 }, () => [0, 1]), rows = C.pairwiseRows(domains);
  let missing = 0;
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (const a of [0, 1]) for (const b of [0, 1]) if (!rows.some((x) => x[i] === a && x[j] === b)) missing++;
  ok(missing === 0 && rows.length < 20 && JSON.stringify(rows) === JSON.stringify(C.pairwiseRows(domains)), '12 switches: every pair present in ' + rows.length + ' rows, the same every time', String(missing));
  const big = C.planCases({ nSizes: 200, switches: domains.map((v, i) => ({ key: 'S' + i, values: v })), ranges: [], budget: 2000 });
  ok(big.sampled && big.partial && big.list.length === 2000 && big.cases === 200 * 4096, '200 sizes × 12 switches: sampled, held to the budget', JSON.stringify([big.cases, big.list.length]));

  // ---- the worked window
  let rep = await C.checkFamily(r.family, {}, { sizes });
  const lv = rep.failures.filter((f) => f.param === 'Width');
  ok(lv.length === 1 && lv[0].lo === 250 && Math.abs(lv[0].hi - 400) <= 1 && lv[0].switches.Louvre === 1 && lv[0].sizes.join() === 'W600,W900,W1200' && rep.failures.length === 1,
    'with Louvre on: one line, Width from 250 to about 400, all three sizes; nothing with Louvre off', JSON.stringify(rep.failures.map((f) => [f.param, f.lo, f.hi, f.sizes, f.switches, f.key])));
  ok(rep.ran === 60 && rep.cases === 60 && !rep.sampled && rep.unused.join() === 'Idle' && /Width from 250 to (399|400|401)/.test(lv[0]?.text || ''), 'counts and words', lv[0]?.text);
  rep = await C.checkFamily(r.family, {}, { sizes: [...sizes, { name: 'W350', values: { Width: 350, Height: 1200, Frame: 50 } }] });
  const own = rep.failures.find((f) => f.type === 'own');
  ok(own && own.sizes.join() === 'W350' && own.switches.Louvre === 1, 'a size of 350 is reported under Louvre on only', JSON.stringify(rep.failures.map((f) => [f.type, f.sizes, f.switches])));
  // a solid mirrored by a switch is not inside out
  const hand = FM.readFamily({ format: 'cadcraft-family', version: 1, key: 'fam-chkhand1', name: 'Hand', kind: 'generic', host: 'none', params: [{ key: 'Right', kind: 'yesno', value: 0 }],
    solids: [{ id: 's1', op: 'box', x0: '0', y0: '0', z0: '0', x1: 'if(Right, 100, -100)', y1: '100', z1: '100' }] });
  ok(hand.ok && !(await C.checkFamily(hand.family, {}, {})).failures.length, 'a solid a switch turns to the other side is not a failure');

  // ---- a folding profile, with Frame ranged
  const fold = FM.readFamily({ format: 'cadcraft-family', version: 1, key: 'fam-chkfold1', name: 'Fold', kind: 'generic', host: 'none', params: [P('Width', 600), P('Frame', 50, { min: 20, max: 500 })],
    solids: [{ id: 's1', name: 'Head', op: 'extrude', plane: 'xz', at: '0', depth: '50', profile: [['0', '0'], ['Width', '0'], ['Width - Frame', '400'], ['Frame', '400']] }] });
  rep = await C.checkFamily(fold.family, {}, {});
  const f1 = rep.failures.find((f) => f.key === 'fam.err.folds');
  ok(f1 && f1.param === 'Frame' && Math.abs(f1.lo - 300) <= 1 && f1.hi === 500, 'a profile that folds is reported with the range of Frame (from Width / 2)', JSON.stringify(rep.failures));
  ok(C.selfCrosses([[0, 0], [10, 10], [10, 0], [0, 10]]) && !C.selfCrosses([[0, 0], [10, 0], [10, 10], [0, 10]]) && !C.selfCrosses([[-5, 0, 1], [5, 0, 1]]), 'crossing outlines, plain ones and arcs');

  // ---- nothing left: by formula (boxes) and built in full (another shape)
  const cutter = (op) => ({ format: 'cadcraft-family', version: 1, key: 'fam-chkcut01', name: 'Cut', kind: 'generic', host: 'none', params: [{ key: 'Big', kind: 'yesno', value: 0 }],
    solids: [{ id: 's1', name: 'Block', op: 'box', x0: '0', y0: '0', z0: '0', x1: '100', y1: '100', z1: '100' }, op === 'box'
      ? { id: 's2', op: 'box', x0: 'if(Big, -10, 20)', y0: 'if(Big, -10, 20)', z0: 'if(Big, -10, 20)', x1: 'if(Big, 110, 60)', y1: 'if(Big, 110, 60)', z1: 'if(Big, 110, 60)' }
      : { id: 's2', op: 'extrude', plane: 'xy', at: 'if(Big, -10, 20)', depth: 'if(Big, 120, 40)', profile: [['if(Big, -10, 20)', 'if(Big, -10, 20)'], ['if(Big, 110, 60)', 'if(Big, -10, 20)'], ['if(Big, 110, 60)', 'if(Big, 110, 60)'], ['if(Big, -10, 20)', 'if(Big, 110, 60)']] }],
    booleans: [{ id: 'b1', op: 'difference', a: 's1', b: 's2' }] });
  rep = await C.checkFamily(FM.readFamily(cutter('box')).family, {}, {});
  ok(rep.failures.length === 1 && rep.failures[0].key === 'fam.err.nothing' && rep.failures[0].switches.Big === 1 && rep.failures[0].found === 'formula', 'a box cut away whole under one switch: nothing left, by formula', JSON.stringify(rep.failures));
  const scratch = await quiet(familyScratch)(WebIFC, IfcModel, { manifold: man });
  const ex = FM.readFamily(cutter('extrude')).family;
  rep = await quiet(C.checkFamily)(ex, {}, { build: C.checkBuild(scratch, ex) });
  ok(rep.built >= 1 && rep.failures.length === 1 && rep.failures[0].found === 'build' && rep.failures[0].switches.Big === 1 && rep.failures[0].key === 'fam.err.nothing', 'the same with another shape: found building in full', JSON.stringify([rep.built, rep.failures]));
  rep = await quiet(C.checkFamily)(r.family, {}, { sizes, build: C.checkBuild(scratch, r.family) });
  ok(rep.built > 0 && rep.built <= 40 && rep.failures.length === 1, 'the window built in full: nothing more than the formulas say', JSON.stringify([rep.built, rep.failures.map((f) => f.text)]));

  // ---- a sketch that cannot be solved counts
  const sk = FM.readFamily({ format: 'cadcraft-family', version: 1, key: 'fam-chksk001', name: 'Sketch', kind: 'generic', host: 'none', params: [P('W', 100), P('H', 100, { min: 50, max: 200 })],
    solids: [{ id: 's1', name: 'Plate', op: 'extrude', plane: 'xy', at: '0', depth: '10', profile: [['0', '0'], ['W', '0'], ['W', 'W'], ['0', 'W']], cons: [{ id: 'c1', t: 'dist', r: ['s0'], val: 'W' }, { id: 'c2', t: 'dist', r: ['s0'], val: 'H' }] }] });
  if (sk.ok) {
    rep = await C.checkFamily(sk.family, {}, {});
    ok(rep.failures.some((f) => f.key === 'fam.sk.failed'), 'a sketch that cannot be solved is a failure', JSON.stringify(rep.failures.map((f) => [f.key, f.lo, f.hi])));
  } else ok(false, 'sketch fixture reads', JSON.stringify(sk.errors));

  // ---- budget and stop
  const many = FM.readFamily({ format: 'cadcraft-family', version: 1, key: 'fam-chkmany1', name: 'Many', kind: 'generic', host: 'none', params: Array.from({ length: 12 }, (_, i) => ({ key: 'S' + i, kind: 'yesno', value: 0 })),
    solids: Array.from({ length: 12 }, (_, i) => ({ id: 's' + i, op: 'box', x0: String(i * 100), y0: '0', z0: '0', x1: String(i * 100 + 50), y1: '50', z1: '50', visible: 'S' + i })) }).family;
  const msizes = Array.from({ length: 200 }, (_, i) => ({ name: 'n' + i, values: {} }));
  let t0 = Date.now();
  rep = await C.checkFamily(many, {}, { sizes: msizes });
  ok(rep.sampled && rep.ran === 2000 && !rep.failures.length, '12 switches and 200 sizes: 2000 cases, sampled, ' + (Date.now() - t0) + ' ms', JSON.stringify([rep.ran, rep.failures.length]));
  let n = 0;
  rep = await C.checkFamily(many, {}, { sizes: msizes, stop: () => ++n > 100 });
  ok(rep.stopped && rep.ran === 100, 'Stop ends it', String(rep.ran));

  // ---- the values a person types are refused outside the range; the check from a model and from a file
  const B = await building();
  B.ed.modelChange(FO.importFamily({ ...win(), sizes }, { key: 'fam-chkwin01' }));
  const refuse = (op) => { try { B.ed.modelChange(op); return null; } catch (e) { return e; } };
  let e = refuse(FO.newSize('fam-chkwin01', { values: { Width: 2000, Height: 1200, Frame: 50 } }));
  ok(e?.key === 'fam.err.range' && e.fill.min === '250 mm' && e.fill.max === '1500 mm', 'a new size of Width 2000 is refused with the range', String(e?.key));
  const OPS = await imp('model-ops.js'), { snapshotModel } = OPS;
  {
    const snap = snapshotModel(B.ed);
    if (!snap.walls.length) B.ed.modelChange(OPS.drawWalls({ storey: snap.levels[0].guid, segs: [{ a: [0, 0], b: [6000, 0] }], typeKey: 'ext-2x6', height: 3000 }));
    const wall = snapshotModel(B.ed).walls[0].guid;
    e = refuse(OPS.placeOpening({ wall, family: 'fam-chkwin01', values: { Width: 2000, Height: 1200 }, offset: 500, width: 2000, height: 1200, sill: 900 }));
    ok(e?.key === 'fam.err.range', 'placing it 2000 wide is refused', String(e?.key || e?.message));
    e = refuse(OPS.placeOpening({ wall, family: 'fam-chkwin01', offset: 500, width: 900, height: 1200, sill: 900 }));
    ok(!e, 'placing it 900 wide works', String(e?.message));
    const o = O.readOpenings(B.w())[0];
    e = o ? refuse(OPS.changeOpenings([o.guid], { width: 2000 })) : new Error('no opening');
    ok(e?.key === 'fam.err.range', 'typing Width 2000 on the placed window is refused', String(e?.key || e?.message));
  }
  const file = FO.familyFile(B.w(), 'fam-chkwin01');
  ok(file.version === 6 && file.params[0].max === 1500, 'the family file carries the range');
  const fromModel = await quiet(C.checkFromModel)(scratch, B.w(), { family: 'Check window' });
  const fromFile = await quiet(C.checkFromFile)(scratch, file, {});
  ok(fromModel.findings.length === 1 && fromModel.findings[0].parameter === 'Width' && JSON.stringify(fromModel.findings) === JSON.stringify(fromFile.findings), 'family_check: the same findings from the model and from the file', JSON.stringify([fromModel.findings, fromFile.findings]));
  scratch.close();
}
