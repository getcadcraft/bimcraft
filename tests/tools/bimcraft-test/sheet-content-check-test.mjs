/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer test. */
/**
 * sheet-content-check-test.mjs: MW.1790 the drawings checked against the model (sheet-content-check.js, sheet-content-read.js):
 *   node bin/test-bimcraft.mjs --sheet-content
 */
import path from 'node:path';

export async function sheetContentMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (c, m, d = '') => { if (c) good++; else bad++; console.log((c ? '  ok   ' : '  FAIL ') + m + (!c && d !== '' ? ' ' + JSON.stringify(d) : '')); };
  const imp = (f) => import(path.join(APP, f));
  const [C, R, N, OPS, VM, RS, PA, PM, EM, MP, SL] = await Promise.all(['sheet-content-check.js', 'sheet-content-read.js', 'new-model.js', 'model-ops.js', 'views-model.js', 'res-sheets.js', 'plan-annos.js', 'plan-marks.js', 'elev-marks.js', 'model-slabs.js', 'model-levels.js'].map(imp));
  const { IfcEditor } = await imp('ifc-edit.js');
  const { ModelWriter } = await imp('model-write.js');
  console.log('== MW.1790 drawings checked against the model');

  // ---- the rules on plain facts
  const view = (extra) => ({ i: 0, key: 'plan:L', title: 'Plan', marks: [], openings: [], orphans: [], rooms: [], hidden: [], ratio: 0, own: 0, ...extra });
  const one = (v, placed = new Set()) => C.checkAll({ placed, sheets: [{ id: 'sheet-1', number: 'A-1', facts: () => [v] }] });
  const marks = [{ target: 'section:S', guid: 'S', name: 'Section A', what: 'section' }];
  ok(one(view({ marks })).map((f) => f.rule + ':' + f.fix.kind).join() === 'mark-unplaced:place', 'mark-unplaced: a section on no sheet');
  ok(one(view({ marks }), new Set(['section:S'])).length === 0, 'mark-unplaced: placed, nothing');
  const op = [{ guid: 'd1', kind: 'door', label: 'D1', tagged: false }, { guid: 'd2', kind: 'window', label: 'W1', tagged: true }];
  ok(one(view({ openings: op, tagFix: () => ({ kind: 'tag' }) })).map((f) => f.key + ':' + f.about).join() === 'shs.check.f.untagged.door:d1', 'untagged: only the one without a tag');
  ok(one(view({ openings: [op[1]] })).length === 0, 'untagged: all tagged');
  const orphans = [{ what: 'planmark', ref: 'a1' }];
  const two = C.checkAll({ sheets: [{ id: 'sheet-1', facts: () => [view({ orphans })] }, { id: 'sheet-2', facts: () => [view({ orphans })] }] });
  ok(two.length === 1 && two[0].fix.ref === 'a1', 'tag-orphan: one line although two views show it');
  ok(one(view({ rooms: [{ guid: 'r', name: 'Kitchen', number: '1' }] })).length === 0, 'room-unnamed: named and numbered');
  ok(one(view({ rooms: [{ guid: 'r', name: 'Room 3', number: '3', auto: true }, { guid: 's', name: 'Hall', number: '' }, { guid: 't', name: '', number: '' }] })).map((f) => f.key.split('.').pop()).join() === 'name,number,both', 'room-unnamed: program name, no number, neither');
  const h = one(view({ hidden: ['a', 'b'], hiddenFix: { level: 'L', viewKind: 'plan' } }));
  ok(h.length === 1 && h[0].level === 'note' && h[0].params.n === 2 && h[0].fix.kind === 'show' && h[0].fix.viewKind === 'plan', 'hidden-one: one note with the count', h);
  ok(one(view({ ratio: 50, own: 100 }))[0]?.fix.ratio === 100 && one(view({ ratio: 100, own: 100 })).length === 0 && one(view({ ratio: 0, own: 100 })).length === 0 && one(view({ ratio: 50, own: 0 })).length === 0, 'scale-differs both ways');
  ok(one(view({ marks }))[0].id === 'mark-unplaced|sheet-1|plan:L|section:S', 'the id is rule, sheet, view, element');
  // stop part-way: forty sheets, only as many read as were asked for
  let read = 0;
  const forty = { sheets: Array.from({ length: 40 }, (_, i) => ({ id: 'sheet-' + i, facts: () => { read++; return [view({ ratio: 50, own: 100 })]; } })) };
  const g = C.checkSteps(forty);
  let step;
  for (let i = 0; i < 20; i++) step = g.next();
  ok(read === 20 && step.value.done === 20 && step.value.total === 40 && step.value.findings.length === 20, 'stopped at 20 of 40: 20 read, 20 findings');

  // ---- the reading, on a real model
  const text = N.newBuilding({ name: 'Check', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'sc.ifc', now: new Date('2026-12-26T12:00:00Z') });
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, eng), w = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const L1 = SL.readLevels(w())[0];
  ed.modelChange(OPS.drawWalls({ storey: L1.guid, segs: [{ a: [0, 0], b: [0, 8000] }, { a: [0, 8000], b: [12000, 8000] }, { a: [12000, 8000], b: [12000, 0] }, { a: [12000, 0], b: [0, 0] }], typeKey: 'ext-2x6' }));
  const walls = OPS.snapshotModel(ed).walls;
  const south = walls.find((x) => Math.abs(x.a[1]) < 1 && Math.abs(x.b[1]) < 1), north = walls.find((x) => Math.abs(x.a[1] - 8000) < 1 && Math.abs(x.b[1] - 8000) < 1);
  for (let i = 0; i < 3; i++) ed.modelChange(OPS.placeOpening({ wall: south.guid, typeKey: 'door-single', offset: 500 + i * 3500, width: 900 }));
  for (let i = 0; i < 3; i++) ed.modelChange(OPS.placeOpening({ wall: north.guid, typeKey: 'win-casement', offset: 500 + i * 3500, width: 1200 }));
  ed.modelChange(RS.placeSectionLine({ level: L1.guid, a: [-1000, 4000], b: [13000, 4000], look: 'left', name: 'A' }));
  let snap = OPS.snapshotModel(ed);
  ok(snap.openings.length === 6 && (snap.derived.spaces || []).length >= 1, 'six openings and a room', [snap.openings.length, snap.derived.spaces?.length]);
  ed.modelChange(VM.saveSheet({ number: 'A-101', title: 'Ground', paper: 'a1', views: [{ kind: 'plan', ref: L1.guid, x: 300, y: 300, ratio: 100 }] }));
  const run = () => C.checkAll(R.readCheck(ed));
  const of = (list, rule) => list.filter((f) => f.rule === rule);
  let f = run();
  ok(of(f, 'untagged').length === 6, 'no marks yet: six untagged', f.map((x) => x.rule));
  ok(of(f, 'mark-unplaced').length === 1 && of(f, 'mark-unplaced')[0].fix.target.startsWith('section:'), 'the section has no sheet');
  ok(of(f, 'room-unnamed').length >= 1, 'the room the program named is listed');
  // tag four
  const four = of(f, 'untagged').slice(0, 4);
  for (const x of four) ed.modelChange(R.fixOp(ed, x.fix));
  f = run();
  ok(of(f, 'untagged').length === 2, 'four tagged: two left', of(f, 'untagged').length);
  const before = ed.changes.length;
  ed.modelChange(R.fixOp(ed, of(f, 'untagged')[0].fix));
  ok(run().filter((x) => x.rule === 'untagged').length === 1 && ed.changes.length === before + 1, 'Tag it: one step, the line goes');
  ed.undo();
  ok(of(run(), 'untagged').length === 2, 'undo: the line is back');
  // tag all in a view
  ed.modelChange(R.fixOp(ed, R.tagAllFix(run())));
  ok(of(run(), 'untagged').length === 0, 'tag all in this view');
  ed.undo();
  // delete a tagged opening
  snap = OPS.snapshotModel(ed);
  const gone = four[0].about[0];
  ed.modelChange(OPS.removeElements({ openings: [gone] }));
  f = run();
  ok(of(f, 'tag-orphan').length === 1 && of(f, 'tag-orphan')[0].fix.what === 'planmark', 'the mark of a deleted opening is a leftover', of(f, 'tag-orphan'));
  ed.modelChange(R.fixOp(ed, of(f, 'tag-orphan')[0].fix));
  ok(of(run(), 'tag-orphan').length === 0, 'Delete the leftover removes it');
  // hide two walls; the openings on them are not asked for
  const hide = [south.guid, walls.find((x) => x !== south && x !== north).guid];
  ed.modelChange(VM.setPlanView(L1.guid, { hiddenGuids: hide, scale: 50 }));
  f = run();
  ok(of(f, 'hidden-one').length === 1 && of(f, 'hidden-one')[0].params.n === 2, 'two walls hidden: one note', of(f, 'hidden-one'));
  ok(of(f, 'untagged').every((x) => snap.openings.find((o) => o.guid === x.about[0])?.wall !== south.id), 'no openings asked for on a hidden wall');
  ok(of(f, 'scale-differs').length === 1 && of(f, 'scale-differs')[0].params.own === 50, 'placed 1:100, view 1:50');
  ed.modelChange(R.fixOp(ed, of(f, 'scale-differs')[0].fix));
  ok(of(run(), 'scale-differs').length === 0 && VM.readSheets(w())[0].views[0].ratio === 50, 'Use the view\u2019s scale');
  ed.modelChange(R.fixOp(ed, of(run(), 'hidden-one')[0].fix));
  ok(of(run(), 'hidden-one').length === 0, 'Show them');
  // crop: only the first door's part of the plan; a callout takes its parent's view and crops it
  ed.modelChange(VM.setPlanView(L1.guid, { crop: [-500, -500, 2500, 2500], scale: 0 }));
  ok(of(run(), 'untagged').length <= 1, 'the crop limits which openings are asked for', of(run(), 'untagged').length);
  ed.modelChange(VM.setPlanView(L1.guid, { crop: null }));
  const co = ed.modelChange(VM.saveCallout({ name: 'Corner', parent: 'plan:' + L1.guid, crop: [7000, 7000, 12500, 8500], scale: 20 }));
  const callout = VM.readCallouts(w())[0];
  f = run();
  ok(!!co && of(f, 'mark-unplaced').some((x) => x.fix.target === 'callout:' + callout.id), 'a callout drawn on the plan has no sheet');
  ed.modelChange(VM.saveSheet({ number: 'A-501', title: 'Details', paper: 'a3', views: [{ kind: 'callout', ref: callout.id, x: 100, y: 100, ratio: 20 }] }));
  f = run();
  ok(!of(f, 'mark-unplaced').some((x) => x.fix.target === 'callout:' + callout.id), 'placed, the callout line goes');
  const inCo = of(f, 'untagged').filter((x) => x.viewKey === 'callout:' + callout.id);
  ok(inCo.length >= 1 && inCo.every((x) => snap.openings.find((o) => o.guid === x.about[0])?.wall === north.id), 'the callout asks only for what its crop shows', inCo.map((x) => x.about[0]));
  // hidden section line draws no mark
  const sec = RS.readSectionLines(w())[0];
  ed.modelChange(VM.setPlanView(L1.guid, { hiddenGuids: [sec.guid] }));
  ok(!of(run(), 'mark-unplaced').some((x) => x.fix.target === 'section:' + sec.guid), 'a section hidden in the view draws no mark');
  ed.modelChange(VM.setPlanView(L1.guid, { hiddenGuids: [] }));
  // outside elevation: facing openings with a mark tag themselves
  ed.modelChange(VM.saveSheet({ number: 'A-201', title: 'North', paper: 'a1', views: [{ kind: 'elevation', ref: 'north', x: 300, y: 300, ratio: 100 }] }));
  const onElev = () => of(run(), 'untagged').filter((x) => x.viewKey === 'elevation:north');
  const facing = () => OPS.snapshotModel(ed).openings.filter((o) => o.wall === north.id);
  const setTag = (guid, tag) => ed.modelChange(OPS.op((mw) => { const line = mw.touch(mw.byGuid(guid)); line.Tag = tag ? mw.L(tag) : null; mw.write(line); return { id: null, ids: [] }; }));
  ok(facing().length === 3 && facing().every((o) => o.mark) && onElev().length === 0, 'north elevation: windows with a mark that face it are tagged by the elevation itself', onElev().length);
  setTag(facing()[0].guid, '');
  ok(onElev().length === 1, 'a window with no mark draws no tag there', onElev().length);
  const t1 = onElev()[0];
  const fixed = R.fixOp(ed, t1.fix);
  if (fixed) ed.modelChange(fixed);
  ok(!fixed || EM.readViewMarks(w(), 'elevation:north').length === 1, 'Tag it on an elevation places a view mark');
  // a view mark and a wall dimension whose element is gone
  const WD = await imp('wall-dimensions.js');
  const marked = EM.readViewMarks(w(), 'elevation:north')[0];
  const sides = OPS.snapshotModel(ed).walls.filter((x) => x.storey === L1.id && Math.abs(x.a[0] - x.b[0]) < 1);
  ed.modelChange(WD.saveWallDimension({ version: 1, level: L1.guid, view: 'plan:' + L1.guid, axis: 'x', offset: 500, refs: sides.map((x) => ({ wall: x.guid, reference: 'center', station: 0.5 })) }));
  ok(of(run(), 'tag-orphan').length === 0, 'a whole dimension and a live view mark: no leftover', of(run(), 'tag-orphan'));
  if (marked) ed.modelChange(OPS.removeElements({ openings: [marked.el] }));
  ok(!!marked && of(run(), 'tag-orphan').some((x) => x.fix.what === 'viewmark'), 'the elevation tag of a deleted window is a leftover');
  for (const x of of(run(), 'tag-orphan')) ed.modelChange(R.fixOp(ed, x.fix));
  ed.modelChange(OPS.removeElements({ walls: [sides[0].guid] }));
  const dim = of(run(), 'tag-orphan').find((x) => x.fix.what === 'dim');
  ok(!!dim, 'a dimension that lost a wall is a leftover', of(run(), 'tag-orphan'));
  if (dim) ed.modelChange(R.fixOp(ed, dim.fix));
  ok(!of(run(), 'tag-orphan').some((x) => x.fix.what === 'dim'), 'and is deleted');
  console.log(`\nsheet content check: ${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}
