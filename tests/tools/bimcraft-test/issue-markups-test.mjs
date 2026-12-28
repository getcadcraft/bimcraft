#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** MW.1659: issue markups without a page: the model, the drawing, storage, BCF both ways, merge, the PDF layer. */
import assert from 'node:assert';
const DEV = '../../public_html/assets/apps/bimcraft/dev';
const M = await import(DEV + '/issue-markups.js');
const BCF = await import(DEV + '/bcf.js');
const RS = await import(DEV + '/res-sheets.js');
const PDFM = await import(DEV + '/model-pdf.js');
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('  ok ' + name); };
const guid = '11111111-2222-3333-4444-555555555555';
const marks = M.cleanMarkups([
  { id: 'a', kind: 'cloud', anchor: { view: 'sheet:sheet-1' }, pts: [[20, 20], [80, 60]] },
  { id: 'b', kind: 'arrow', anchor: { view: 'sheet:sheet-1' }, pts: [[100, 100], [140, 90]], text: 'Move this' },
  { id: 'c', kind: 'stamp', anchor: { view: 'sheet:sheet-1' }, pts: [[200, 100]], text: 'Approved', author: 'DP', date: '2026-12-25T00:00:00Z' },
  { id: 'd', kind: 'dimcheck', anchor: { view: 'plan:abc' }, pts: [[0, 0], [4000, 0]], len: 4000, s: 50 },
  { id: 'e', kind: 'arrow', anchor: { world: true }, pts: [[1, 2, 3], [4, 5, 6]] },
  { id: 'f', kind: 'text', anchor: { world: true }, pts: [[1, 2, 3]], text: 'Beam' },
  { id: 'bad', kind: 'cloud', anchor: { view: 'nowhere' }, pts: [[0, 0], [1, 1]] },
  { id: 'bad2', kind: 'arrow', anchor: { view: 'plan:x' }, pts: [[0, NaN]] },
]);
const topic = { guid, title: 'Beam clash', status: 'Open', type: 'Issue', author: 'DP', created: '2026-12-25T00:00:00Z', comments: [], markups: marks,
  viewpoints: [{ guid: '22222222-2222-3333-4444-555555555555', camera: { kind: 'perspective', viewPoint: [0, 0, 5], direction: [0, 1, 0], up: [0, 0, 1], fov: 60 }, selection: [], visibility: { defaultVisible: true, exceptions: [] }, clipping: [], snapshot: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) },
    { guid: '33333333-2222-3333-4444-555555555555', camera: { kind: 'perspective', viewPoint: [0, 0, 5], direction: [0, 1, 0], up: [0, 0, 1], fov: 60 }, selection: [], visibility: { defaultVisible: true, exceptions: [] }, clipping: [], view2d: { key: 'plan:abc', extent: [0, 0, 100, 100], name: 'Plan L1' }, snapshot: null }] };

await test('untrusted markups are cleaned', () => assert.deepEqual(marks.map((m) => m.id), ['a', 'b', 'c', 'd', 'e', 'f']));
await test('every kind draws lines or words', () => { for (const m of marks) assert.ok(M.markupItems(m, { pts: m.anchor.world ? [[0, 0], [10, 10]] : m.pts, s: m.s, label: '4.00 m' }).length); });
await test('kept text: no pictures, read back whole', () => {
  const back = M.readIssuesText(M.issuesText([topic]));
  assert.equal(back.length, 1); assert.equal(back[0].markups.length, 6); assert.equal(back[0].viewpoints[1].view2d.key, 'plan:abc'); assert.equal(back[0].viewpoints[0].snapshot, null);
  assert.equal(M.issuesText([]), ''); assert.deepEqual(M.readIssuesText('{bad'), []);
});
for (const version of ['2.1', '3.0']) await test('BCF ' + version + ': our file and Lines go out and come back editable', async () => {
  const bytes = await BCF.writeBcf({ topics: M.bcfOut([topic]), version });
  const r = await BCF.readBcf(bytes), [tp] = M.bcfIn(r.topics);
  assert.equal(tp.markups.length, 6); assert.deepEqual(tp.markups.find((m) => m.id === 'e').pts, [[1, 2, 3], [4, 5, 6]]);
  assert.equal(tp.viewpoints.length, 2); assert.ok(tp.viewpoints[0].lines, 'Lines of the camera view'); assert.ok(!tp.viewpoints[1].lines);
  assert.equal(tp.viewpoints[1].view2d.name, 'Plan L1');
  assert.ok(!tp.kept.files.some(([f]) => f === M.MARKUPS_FILE));
  // the same file again: nothing doubles
  const again = M.mergeTopics([tp], M.bcfIn((await BCF.readBcf(bytes)).topics));
  assert.deepEqual([again.added, again.comments, again.views, again.markups, again.list.length], [0, 0, 0, 0, 1]);
  // another program: its Lines come in as 3D line markups
  const r2 = await BCF.readBcf(bytes); r2.topics[0].kept.files = [];
  const [other] = M.bcfIn(r2.topics);
  assert.equal(other.markups.length, 1); assert.equal(other.markups[0].kind, 'line'); assert.equal(other.markups[0].anchor.world, true);
});
await test('import merges new comments, views and markups into a known issue', () => {
  const old = { ...topic, markups: marks.slice(0, 2), viewpoints: topic.viewpoints.slice(0, 1) };
  const r = M.mergeTopics([old], [{ ...topic, comments: [{ guid: 'c1', text: 'x' }] }]);
  assert.deepEqual([r.added, r.comments, r.views, r.markups], [0, 1, 1, 4]); assert.equal(r.list[0].markups.length, 6);
});
await test('sheet PDF: one "Markups" layer, on, with the content inside; without it when printing is off', () => {
  M.setMarkupSource(() => ({ markups: marks, label: () => '4.00 m' }));
  const sheet = RS.composeSheet({ id: 'sheet-1', number: 'A1', title: 'T', views: [] }, { plans: [], elevations: [], sections: [], schedules: [] }, { paper: 'a3', units: 'mm' });
  assert.ok(sheet.items.filter((i) => i.markup).length > 3 && sheet.items.every((i) => !i.markup || i.layer === 'MARKUPS'));
  assert.ok(sheet.items.some((i) => i.own));
  const placed = RS.composeSheet({ id: 'sheet-2', views: [{ kind: 'plan', ref: 'abc', x: 200, y: 150, ratio: 50 }] }, { plans: [{ ref: 'abc', title: 'P', scene: { walls: [{ poly: [[0, 0], [4000, 0], [4000, 200], [0, 200]] }] } }], elevations: [], sections: [], schedules: [] }, { paper: 'a3', units: 'mm' });
  const brought = placed.items.filter((i) => i.markup);
  assert.ok(brought.length && brought.every((i) => !i.own), 'a placed plan brings its markups');
  const pdf = new TextDecoder('latin1').decode(RS.setPdf([sheet], { paper: 'a3' }));
  assert.ok(/\/OCProperties << \/OCGs \[(\d+) 0 R\] \/D << \/Order \[\1 0 R\] \/ON \[\1 0 R\]/.test(pdf)); assert.ok(/<< \/Type \/OCG \/Name \(Markups\) >>/.test(pdf));
  const block = pdf.slice(pdf.indexOf('/OC /MK BDC'), pdf.indexOf('EMC'));
  assert.ok(block.includes('(Approved)') && block.includes('(Move this)')); assert.ok(!pdf.slice(0, pdf.indexOf('/OC /MK BDC')).includes('(Approved)'));
  assert.ok(/\/Properties << \/MK \d+ 0 R >>/.test(pdf));
  M.setMarkupSource(null);
  const plain = new TextDecoder('latin1').decode(RS.setPdf([RS.composeSheet({ id: 'sheet-1', views: [] }, { plans: [], elevations: [], sections: [], schedules: [] }, { paper: 'a3' })], { paper: 'a3' }));
  assert.ok(!plain.includes('/OCG') && !plain.includes('BDC'));
});
await test('plan PDF: the same layer', () => {
  const items = M.markupItems(marks[3], { label: 'DIMCHECK 4000' });
  const r = PDFM.planPdf({ walls: [{ poly: [[0, 0], [4000, 0], [4000, 200], [0, 200]] }], markups: items }, { title: 'P', paper: 'a4', units: 'mm' });
  const pdf = new TextDecoder('latin1').decode(r.bytes);
  assert.ok(pdf.includes('/Name (Markups)') && pdf.includes('/OC /MK BDC') && pdf.includes('(DIMCHECK 4000)') && pdf.includes('/MK '));
});
await test('DXF: a plan and a sheet put them on the MARKUPS layer', async () => {
  const CAD = await import(DEV + '/plan-cad.js');
  const items = M.markupItems(marks[3], { label: 'DIMCHECK' });
  const plan = CAD.cadFile(CAD.planCad({ walls: [{ poly: [[0, 0], [4000, 0], [4000, 200], [0, 200]] }], markups: items }, { units: 'mm', ratio: 50 }), 'dxf');
  const text = new TextDecoder().decode(plan.bytes);
  assert.ok(text.includes('MARKUPS') && text.includes('DIMCHECK'));
  const sheet = CAD.cadFile(CAD.sheetAsCad({ size: [420, 297], items: M.toSheet(M.markupItems(marks[0], { s: 1 })) }), 'dxf');
  assert.ok(new TextDecoder().decode(sheet.bytes).includes('MARKUPS'));
});
await test('a set of plan sheets in one PDF has the one layer', () => {
  const r = PDFM.planPdf({ walls: [], markups: M.markupItems(marks[3], { label: 'x' }) }, { units: 'mm' });
  const pdf = new TextDecoder('latin1').decode(PDFM.assemblePages([{ content: r.content, w: 100, h: 100 }, { content: 'q Q', w: 100, h: 100 }]));
  assert.equal(pdf.split('/Type /OCG').length, 2); assert.ok(pdf.includes('/OCProperties') && /\/Properties << \/MK \d+ 0 R >>/.test(pdf));
  assert.equal(M.viewMarkups(M.issuesText([topic]), 'plan:abc').length > 0, true);
});
await test('a 3D view on a sheet projects a world point into its box', () => {
  const P = (p) => M.projectBox([0, 0, 10], [0, 0, -1], 60, p, [0, 0, 100, 80]);
  const mid = P([0, 0, 0]), right = P([1, 0, 0]), up = P([0, 1, 0]);
  assert.ok(Math.abs(mid[0] - 50) < 1e-6 && Math.abs(mid[1] - 40) < 1e-6 && right[0] > 50 && up[1] > 40, JSON.stringify([mid, right, up]));
  assert.equal(P([0, 0, 20]), null);
});
console.log(n + ' passed');
