/* SPDX-License-Identifier: Apache-2.0 */
/**
 * model-tabs-test.mjs (MW.1683): project tabs, DOM-free:  node bin/test-bimcraft.mjs --tabs
 * Documents and their limit, names, a duplicate that shares nothing, interleaved undo in three tabs, the view order of recovered
 * copies, the already-open test, and the differences that have no shape. (View state is per tab in the page: browser-model-tabs.mjs.)
 */
import path from 'node:path';

export async function modelTabsMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ')' : '')); };
  const T = await import(path.join(APP, 'model-tabs.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const MW = await import(path.join(APP, 'model-walls.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const N = await import(path.join(APP, 'new-model.js'));

  console.log('== documents');
  const set = new T.TabSet();
  const a = set.add({ name: 'House.ifc' }); set.frontId = a.id;
  for (let i = 0; i < 5; i++) set.add({ name: 'x' + i, from: a.id });
  ok(set.size === 6 && set.full && set.add({ name: 'seventh' }) === null, 'six tabs, the seventh is not added');
  ok(set.rename(a.id, '  Original ') && a.name === 'Original' && !set.rename(a.id, '  '), 'rename trims, refuses empty');
  const last = set.tabs[5];
  ok(set.move(last.id, 0) && set.tabs[0] === last, 'move to the front of the strip');
  ok(set.remove(last.id) === null && set.size === 5, 'closing a tab behind brings none forward');
  ok(set.remove(a.id) === set.tabs[0], 'closing the front tab brings its neighbor forward');
  ok(T.copyName('House.ifc') === 'House copy.ifc', 'first copy name');
  ok(T.copyName('House copy.ifc', ['House copy.ifc']) === 'House copy 2.ifc', 'a copy of a copy is numbered');
  ok(T.copyName('House.ifc', ['house COPY.ifc', 'House copy 2.ifc']) === 'House copy 3.ifc', 'names compared without case');
  ok(T.sameFile({ name: 'a.ifc', size: 3, lastModified: 5 }, { name: 'a.ifc', size: 3, lastModified: 5 }) && !T.sameFile({ name: 'a.ifc', size: 3, lastModified: 5 }, { name: 'a.ifc', size: 3, lastModified: 6 }), 'the same file again');

  console.log('== duplicate and undo');
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  const bytes = new TextEncoder().encode(N.newBuilding({ name: 'Tabs', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 'tabs.ifc', now: new Date('2026-12-25T12:00:00Z') }));
  await quiet((b) => eng.load(b))(bytes);
  const A = { ifc: eng, editor: new IfcEditor(WebIFC, eng) };
  const W = (d) => new ModelWriter(WebIFC, d.editor.api, d.editor.mid);
  const walls = (d) => MW.readWalls(W(d)).map((w) => w.guid + ':' + w.a.map(Math.round) + '-' + w.b.map(Math.round)).sort().join(';');
  const draw = (d, y) => d.editor.modelChange(OPS.op((w) => { MW.addWall(w, { storey: OPS.snapshotModel(d.editor).levels[0].id, a: [0, y], b: [4000, y], typeKey: 'int-2x4', height: 2700 }); return { id: 0, ids: [] }; }));
  draw(A, 0);
  const copy = () => quiet(T.loadCopy)({ IfcModel, IfcEditor, WebIFC, like: eng, editor: A.editor });
  const B = await copy(), C = await copy();
  ok(B.editor !== A.editor && B.ifc.modelID !== A.ifc.modelID && B.ifc.api === A.ifc.api, 'a copy has its own model and editor on the same engine');
  ok(walls(B) === walls(A) && walls(C) === walls(A), 'it holds what the original holds');
  ok(B.editor.changes.length === 0 && A.editor.changes.length === 1, 'its undo list starts empty');
  const seed = walls(A);
  draw(A, 1000); draw(B, 2000); draw(C, 3000); draw(A, 4000); draw(B, 5000);
  ok(!walls(A).includes(',2000') && !walls(B).includes(',1000') && !walls(C).includes(',4000'), 'edits stay in their tab');
  const b0 = walls(B), c0 = walls(C);
  A.editor.undo();
  ok(walls(B) === b0 && walls(C) === c0 && A.editor.changes.length === 2 && !walls(A).includes(',4000'), 'undo in A takes back A’s newest step only, after later edits in B');
  C.editor.undo(); B.editor.undo(); B.editor.undo();
  ok(walls(B) === seed && walls(C) === seed && A.editor.changes.length === 2, 'B and C undo to the copy point in any order');
  A.editor.redo(); B.editor.redo();
  ok(walls(A).includes(',4000') && walls(B).includes(',2000') && !walls(B).includes(',5000'), 'redo works in each');
  B.ifc.close();
  ok(walls(A).includes(',1000'), 'closing a copy leaves the original open');

  console.log('== recovery order');
  const rec = (id, order) => ({ key: id, meta: { tab: { id, order } } });
  const list = T.recoveryOrder([rec('b', 1), { key: 'plain', meta: {} }, rec('a', 0)]);
  ok(list.map((r) => r.key).join() === 'a,b,plain', 'tabs in their order, other copies after', list.map((r) => r.key));
  ok(T.recoveryOrder([rec('a', 0), rec('b', 1)], { a: { order: 1 }, b: { order: 0 } }).map((r) => r.key).join() === 'b,a', 'a later reorder wins over the copy’s own note');

  console.log('== differences with no shape');
  const lv = (guid, name, elevation) => ({ guid, name, elevation });
  const v = (id, name, body) => ({ id, name, body });
  const d = T.compareTables({ levels: [lv('1', 'Ground', 0), lv('2', 'Upper', 3000), lv('3', 'Attic', 6000)], views: [v('Entry', 'Entry', 'cam1'), v('s1', 'A-101', 'x'), v('Old', 'Old', 'o')] },
    { levels: [lv('1', 'Ground', 0), lv('2', 'Upper', 3250), lv('4', 'Roof', 7000)], views: [v('Front door', 'Front door', 'cam1'), v('s1', 'A-101', 'y')] });
  ok(d.levels.length === 3 && d.levels.find((l) => l.guid === '2').b.elevation === 3250 && d.levels.find((l) => l.guid === '3').b === null && d.levels.find((l) => l.guid === '4').a === null, 'level height, level removed and added', d.levels);
  ok(d.views.map((x) => x.kind).sort().join() === 'changed,removed,renamed', 'a view renamed, changed, removed', d.views);
  console.log(`${good} passed, ${bad} failed`);
  return bad ? 1 : 0;
}
