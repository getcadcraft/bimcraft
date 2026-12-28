/* SPDX-License-Identifier: Apache-2.0 */
/**
 * curtain-roof-attach-test.mjs: MW.494 lane 2 and 3 on a real model, no page: a curtain system attached to a gable roof (Attach top),
 * re-cut when the roof pitch changes, detached, undone, saved and reopened, counted, the audit, the refusals.
 *   node bin/test-bimcraft.mjs --curtroof        (CURTROOF_FIXTURE=<file> also writes the model, roof and system unattached, for the page run)
 */
import path from 'node:path';
import fs from 'node:fs';

export async function curtRoofMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (c, m, d = '') => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); };
  const near = (a, b, e = 1) => Math.abs(a - b) <= e;
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const WS = await import(path.join(APP, 'wall-shape.js'));
  const CW = await import(path.join(APP, 'model-curtain.js'));
  const AB = await import(path.join(APP, 'audit-bim.js'));
  const N = await import(path.join(APP, 'new-model.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const open = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); const model = await quiet((b) => eng.load(b))(bytes); const ed = new IfcEditor(WebIFC, eng); return { eng, model, ed, w: () => new ModelWriter(WebIFC, ed.api, ed.mid) }; };
  const text = N.newBuilding({ name: 'Roof', siteName: 'Site', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'roof.ifc', now: new Date('2026-12-11T12:00:00Z') });
  let Q = await open(new TextEncoder().encode(text));
  const lv = () => OPS.snapshotModel(Q.ed).levels;
  const box4 = (x1, y1) => [[[0, 0], [x1, 0]], [[x1, 0], [x1, y1]], [[x1, y1], [0, y1]], [[0, y1], [0, 0]]].map(([a, b]) => ({ a, b }));
  Q.ed.modelChange(OPS.drawWalls({ storey: lv()[0].guid, segs: box4(5000, 4000), typeKey: 'concrete-200', height: 2700 }));
  const W1 = OPS.snapshotModel(Q.ed).walls.filter((x) => x.storey === lv()[0].id);
  Q.ed.modelChange(OPS.placeRoof({ storey: lv()[0].guid, seed: [2500, 2000], overhang: 0, rake: 0, edges: W1.filter((x) => x.a[0] === x.b[0]).map((x) => x.guid + '=g').join(';') }));
  const roof = OPS.snapshotModel(Q.ed).derived.roofs[0];
  ok(!!roof, 'a house with a gable roof');
  // a system along the ridge's cross line: from y = 100 to 3900 at x = 2500, 4000 high, a line every 1500
  const spec = { storey: lv()[0].guid, ...CW.wallCurtain({ a: [2500, 100], b: [2500, 3900], z: 0, height: 4000 }), source: 'line', spacingU: 1500 };
  const made = Q.ed.modelChange(CW.placeCurtain(spec));
  const read = () => CW.readCurtains(Q.w())[0];
  let c = read();
  ok(c && c.totals.panels === 3 * 1 && c.attachTop === '', 'a square system: 3 panes, not attached', c && c.totals.panels);
  const sq = { panes: c.totals.panels, net: c.totals.net, m: c.totals.mullions };
  if (process.env.CURTROOF_FIXTURE) fs.writeFileSync(process.env.CURTROOF_FIXTURE, Q.ed.save());
  void made;
  console.log('== Attach top');
  Q.ed.modelChange(CW.attachCurtainTop([c.guid], roof.guid));
  c = read();
  ok(c.attachTop === roof.guid && !!c.cut, 'the record names the roof', c.attachTop);
  ok(c.cut && c.cut.heads >= 2, 'a head member runs along each slope', c.cut && c.cut.heads);
  ok(c.totals.net < sq.net, 'the glass is less than the square system', [c.totals.net, sq.net]);
  const plates = c.plates.length, members = c.members.length;
  ok(plates === c.totals.panels && members === c.totals.mullions, 'the parts made are the counts', { plates, members, t: c.totals });
  const peak = Math.max(...c.cut.top.map((p) => p[1]));
  ok(near(peak, 3750, 5), 'the line peaks at the ridge (2750 + 1000 mm)', peak);
  const eave = c.cut.top.filter((p) => p[0] < 1 || p[0] > 3799).map((p) => p[1]);
  ok(eave.length === 2 && eave.every((z) => near(z, 2800, 5)), 'the ends sit low by the eaves (2750 + 100 x 0.5)', eave);
  const sumNet = c.totals.net, cutPanes = c.totals.panels;
  ok(cutPanes >= 3 && sumNet > 0, 'panes counted from the cut pieces', [cutPanes, sumNet]);
  console.log('== the roof changes');
  const before = JSON.stringify(c.cut.top);
  Q.ed.modelChange(OPS.changeDerived([roof.guid], { pitch: 40 }));
  c = read();
  ok(JSON.stringify(c.cut.top) !== before && Math.max(...c.cut.top.map((p) => p[1])) > 3750, 'a steeper roof: the system is cut again', Math.max(...c.cut.top.map((p) => p[1])));
  Q.ed.undo();
  c = read();
  ok(JSON.stringify(c.cut.top) === before, 'Undo takes the pitch back, and the cut with it');
  console.log('== the audit');
  let q = AB.runAudit({ ed: Q.ed, model: Q.model, sets: ['roofcover'] });
  ok(q.problems.length === 0, 'the cut system under its roof: nothing found', q.problems.map((p) => p.text));
  console.log('== save and reopen');
  const saved = Q.ed.save();
  const R = await open(saved);
  const c2 = CW.readCurtains(R.w())[0];
  ok(c2.attachTop === roof.guid && c2.totals.panels === c.totals.panels && near(c2.totals.net, c.totals.net, 1), 'the same after reopening', [c2.totals, c.totals]);
  console.log('== Detach top, then one Undo');
  Q.ed.modelChange(CW.attachCurtainTop([c.guid], ''));
  c = read();
  ok(c.attachTop === '' && c.totals.panels === sq.panes && near(c.totals.net, sq.net, 1) && c.totals.mullions === sq.m, 'detached: the square system is back', c.totals);
  Q.ed.undo();
  c = read();
  ok(c.attachTop === roof.guid && c.totals.net < sq.net, 'one Undo takes the detach back');
  Q.ed.undo();
  c = read();
  ok(c.attachTop === '' && c.totals.net === sq.net, 'a second Undo takes the attach back: the square system');
  console.log('== refusals');
  let key = '';
  try { Q.ed.modelChange(CW.attachCurtainTop([c.guid], 'no-such-roof')); } catch (e) { key = e.key || e.message; }
  ok(key === 'model.err.cw.attachroof', 'a top can only be attached to a roof', key);
  console.log('== MW.1408: a top profile of its own');
  {
    const LE = await import(path.join(APP, 'line-elements.js'));
    const gable = [[0, 3000], [3000, 4500], [6000, 3000]], same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const all = () => CW.readCurtains(Q.w()), get = (g) => all().find((x) => x.guid === g);
    const r0 = Q.ed.modelChange(CW.placeCurtain({ storey: lv()[0].guid, ...CW.wallCurtain({ a: [0, 8000], b: [6000, 8000], z: 0, height: 3000 }), source: 'line', spacingU: 1500, spacingV: 1500 }));
    const g = r0.guid ?? all().at(-1).guid;
    const flat = get(g);
    Q.ed.modelChange(CW.setCurtainTopProfile(g, gable));
    let p = get(g);
    ok(same(p.topProfile, gable) && p.cut && p.cut.heads === 2, 'the gable is kept and a head runs along each slope', p.cut);
    ok(flat.totals.panels === 8 && p.totals.panels === 12, 'pane count: 8 level, 12 under the gable', [flat.totals.panels, p.totals.panels]);
    ok(near(p.totals.vMax, 4500) && Math.max(...p.outline.map((q) => q[1])) === 3000, 'made up to 4500; the file keeps the typed 3000', p.outline);
    ok(p.plates.length === p.totals.panels && p.members.length === p.totals.mullions, 'the parts made are the counts');
    ok(near(p.totals.net, flat.totals.net * (6000 * 3000 + 6000 * 1500 / 2) / (6000 * 3000), 6000 * 1500 * 0.2), 'glass grows with the gable', [p.totals.net, flat.totals.net]);
    Q.ed.modelChange(CW.setCurtainTopProfile(g, null));
    let q = get(g);
    ok(q.topProfile === null && q.totals.panels === 8 && near(q.totals.vMax, 3000) && near(q.totals.net, flat.totals.net), 'Reset: level at 3000 again', q.totals);
    Q.ed.undo();
    ok(same(get(g).topProfile, gable) && get(g).totals.panels === 12, 'one Undo brings the gable back');
    let k = '';
    for (const [line, want] of [[[[0, 3000], [7000, 3000]], 'past'], [[[0, 3000]], 'few']]) {
      try { k = ''; Q.ed.modelChange(CW.setCurtainTopProfile(g, line)); } catch (e) { k = e.key || e.message; }
      ok(k === 'model.err.cw.top.' + want && same(get(g).topProfile, gable), 'refused (' + want + '), nothing changed', k);
    }
    const R2 = await open(Q.ed.save()), back = CW.readCurtains(R2.w()).find((x) => x.guid === g);
    ok(same(back.topProfile, gable) && back.totals.panels === 12, 'saved and reopened');
    const el = () => LE.readLineElements(Q.w(), lv()[0].id).find((e) => e.kind === 'curtain' && e.guid === g);
    const sp = Q.ed.modelChange(LE.splitLine(el(), 3000));
    void sp;
    const halves = all().filter((x) => x.guid !== c.guid);
    ok(halves.length === 2 && same(get(g).topProfile, [[0, 3000], [3000, 4500]]) && halves.some((h) => h.guid !== g && same(h.topProfile, [[0, 4500], [3000, 3000]])), 'split in the middle: each half keeps its slope', halves.map((h) => h.topProfile));
    Q.ed.undo();
    const e1 = el();
    Q.ed.modelChange(LE.setLines([{ el: e1, a: [e1.a[0] + 1000, e1.a[1]], b: e1.b }]));
    ok(same(get(g).topProfile, [[0, 3500], [2000, 4500], [5000, 3000]]), 'trimmed at the start', get(g).topProfile);
    Q.ed.undo();
    const e2 = el();
    Q.ed.modelChange(LE.setLines([{ el: e2, a: e2.b, b: e2.a }]));
    ok(same(get(g).topProfile, gable), 'ends swapped: the top stays where it stands', get(g).topProfile);
    Q.ed.modelChange(LE.moveLines([{ el: el(), dx: 500, dy: 500 }]));
    ok(same(get(g).topProfile, gable), 'moved: kept');
    const cp = Q.ed.modelChange(LE.offsetLine(el(), 1000));
    void cp;
    ok(all().filter((x) => same(x.topProfile, gable)).length === 2, 'copied (offset): kept');
    // with a roof: the lower of the two at each point
    Q.ed.modelChange(CW.setCurtainTopProfile(c.guid, [[0, 3200], [3800, 3200]]));
    Q.ed.modelChange(CW.attachCurtainTop([c.guid], roof.guid));
    const both = get(c.guid);
    ok(both.cut && near(Math.max(...both.cut.top.map((x) => x[1])), 3200, 2) && near(Math.min(...both.cut.top.map((x) => x[1])), 2800, 5), 'profile and roof: the lower of the two', both.cut?.top);
    ok(CW.regenCurtainRoofs(Q.w()) === 0, 'nothing to cut again when the roof did not change');
  }
  console.log(`${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
