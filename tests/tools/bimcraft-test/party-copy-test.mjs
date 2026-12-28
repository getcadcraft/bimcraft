/* SPDX-License-Identifier: Apache-2.0 */
/** `node bin/test-bimcraft.mjs --party-copy` (MW.1639): notes private to a party and the copy made for another (party-copy.js), no DOM. */
import path from 'node:path';

export async function partyCopyMode({ APP, WebIFC, IfcModel, quiet }) {
  const load = (f) => import(path.join(APP, f));
  const N = await load('new-model.js'), { IfcEditor } = await load('ifc-edit.js'), { ModelWriter } = await load('model-write.js');
  const R = await load('responsibilities.js'), S = await load('date-schedules.js'), A = await load('plan-annos.js'), V = await load('views-model.js');
  const D = await load('deliverables.js'), P = await load('party-copy.js'), { KEEP_MARK } = await load('issue-package.js'), { ids } = await load('ifc-util.js');
  let bad = 0;
  const ok = (c, label, d = '') => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + label + (!c && d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); };
  const text = N.newBuilding({ name: 'Sample house', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 't.ifc', now: new Date('2026-12-01T12:00:00Z') });
  const open = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return new IfcEditor(WebIFC, eng); };
  const ed = await open(new TextEncoder().encode(text));
  const writer = (e) => new ModelWriter(e.W, e.api, e.mid);
  const W = () => writer(ed);
  const str = (b) => new TextDecoder().decode(b);
  const parties = [{ id: 'p1', name: 'Architect', role: '' }, { id: 'p2', name: 'Contractor', role: '' }, { id: 'p3', name: 'Client', role: '' }];

  console.log('== An older file is left as it is');
  const old = ed.save();
  const same = P.copyFor(ed, old, 'p2');
  ok(same.bytes === old && !same.left.planNotes.length && !same.left.noteSets.length && !same.left.schedules.length && same.left.keptCopies === 0, 'nothing to leave out: the same bytes');

  console.log('== Notes and schedules');
  ed.modelChange(R.saveOp({ parties, groups: [] }), {});
  const level = W().guidOf(ids(ed.api, ed.mid, 'IFCBUILDINGSTOREY')[0]);
  const note = (t, privateTo) => A.savePlanAnno({ kind: 'text', view: 'plan:' + level, level, p: [100, 100], text: t, rot: 0, ...(privateTo !== undefined ? { privateTo } : {}) });
  ed.modelChange(note('NOTE-open'), {});
  ed.modelChange(note('NOTE-archi', 'p1'), {});
  ed.modelChange(note('NOTE-contr', 'p2'), {});
  const set = (name, t, privateTo) => { let id; const op = V.saveNoteSet({ name, text: t, privateTo }); ed.modelChange((e) => { const r = op(e); id = r.noteSet; return r; }, {}); return id; };
  const idOpen = set('Open notes', 'SET-open text');
  const idA = set('Architect notes', 'SET-archi text', 'p1');
  const idC = set('Contractor notes', 'SET-contr text', 'p2');
  ok(Number(idA.slice(6)) >= 5000 && idOpen === 'notes-1', 'a private set takes a high number', [idOpen, idA, idC]);
  ed.modelChange(V.saveSheet({ name: 'S1', size: 'A3', views: [], ownNotes: [{ set: idOpen, columns: 1 }, { set: idA, columns: 1 }] }), {});
  ed.modelChange(D.saveOp({ stages: [], deliverables: [] }, { parties }), {});
  ed.modelChange(S.saveOp({ schedules: [{ name: 'For architect', parties: ['p1'], milestones: [{ title: 'MS-archi', date: '2026-02-01' }] }, { name: 'For contractor', parties: ['p2'], milestones: [{ title: 'MS-contr', date: '2026-02-02' }] }, { name: 'For both', parties: ['p1', 'p2'], milestones: [{ title: 'MS-both', date: '2026-02-03' }] }] }), {});
  const keptOp = (ed_) => { const w = new ModelWriter(ed_.W, ed_.api, ed_.mid); return w.run(() => { w.upsertPset(ids(w.api, w.mid, 'IFCPROJECT')[0], 'CadCraft_Issues', [['Model', 'IFCTEXT', KEEP_MARK + 'QUJD']]); return { id: null, ids: [] }; }); };
  ed.modelChange(keptOp, {});
  // a note edited without naming the mark keeps it
  const archi = A.readPlanAnnos(W()).find((a) => a.text === 'NOTE-archi');
  ed.modelChange(A.savePlanAnno({ kind: 'text', view: archi.view, level, guid: archi.guid, p: [200, 200], text: 'NOTE-archi', rot: 0 }), {});
  ok(A.readPlanAnnos(W()).find((a) => a.text === 'NOTE-archi').privateTo === 'p1', 'moving a private note keeps it private');

  const before = ed.save(), steps = ed.changes.length;
  const forA = P.copyFor(ed, before, 'p1'), forC = P.copyFor(ed, before, 'p2');
  ok(str(ed.save()) === str(before) && ed.changes.length === steps, 'the open model and its undo list are untouched');
  const a = str(forA.bytes), c = str(forC.bytes);
  ok(a.includes('NOTE-archi') && a.includes('SET-archi') && !a.includes('NOTE-contr') && !a.includes('SET-contr') && a.includes('NOTE-open') && a.includes('SET-open'), 'the architect keeps its own notes and not the contractor’s');
  ok(c.includes('NOTE-contr') && c.includes('SET-contr') && !c.includes('NOTE-archi') && !c.includes('SET-archi') && c.includes('NOTE-open') && c.includes('SET-open'), 'the contractor keeps its own notes and not the architect’s');
  ok(a.includes('MS-archi') && a.includes('MS-both') && !a.includes('MS-contr') && !c.includes('MS-archi') && c.includes('MS-both') && c.includes('MS-contr'), 'date schedules per party; the one for both is in both');
  ok(forC.left.planNotes.length === 1 && forC.left.noteSets.length === 1 && forC.left.schedules.length === 1 && forC.left.schedules[0].name === 'For architect' && forC.left.planNotes[0].party === 'Architect', 'the list of what was left out', forC.left);
  ok(forC.left.keptCopies === 1 && !c.includes(KEEP_MARK + 'QUJD') && str(before).includes(KEEP_MARK + 'QUJD'), 'kept earlier copies are emptied');
  ok(str(P.copyFor(ed, before, 'p2', { keepIssuesHistory: true }).bytes).includes(KEEP_MARK + 'QUJD'), 'kept when asked');
  const none = str(P.copyFor(ed, before, '', { schedules: 'all' }).bytes);
  ok(!none.includes('NOTE-archi') && !none.includes('NOTE-contr') && !none.includes('SET-archi') && none.includes('MS-archi'), 'no party: every private note goes (a session), schedules untouched');
  ok(!str(P.copyFor(ed, before, '', { schedules: 'everyone' }).bytes).includes('MS-both'), 'guests see only the schedules made for every party');

  console.log('== The copy reopens');
  const ced = await open(forC.bytes);
  const cw = writer(ced);
  ok(A.readPlanAnnos(cw).map((x) => x.text).sort().join() === 'NOTE-contr,NOTE-open' && V.readNoteSets(cw).map((s) => s.name).sort().join() === 'Contractor notes,Open notes' && S.readSchedules(cw).schedules.length === 2, 'reads back');
  const sheet = V.readSheets(cw)[0];
  ok(sheet.ownNotes.length === 1 && sheet.ownNotes[0].set === idOpen, 'the sheet lets go of the set it no longer holds', sheet.ownNotes);
  const f = ced.api.file ? ced.api.file(ced.mid) : null;
  let dangling = 0;
  const refs = (v) => { if (Array.isArray(v)) v.forEach(refs); else if (v && typeof v === 'object') { if ('ref' in v) { if (!f.has(v.ref)) dangling++; } else if ('value' in v) refs(v.value); } };
  for (const id of f.ids()) refs(f.params(id));
  ok(dangling === 0, 'no dangling references', dangling);

  console.log('== Issues and comments');
  const topics = [{ guid: 't1', title: 'open', description: 'CMT-a', comments: [{ guid: 'c1', text: 'CMT-a', privateTo: 'p1' }, { guid: 'c2', text: 'CMT-b' }] }, { guid: 't2', title: 'secret', privateTo: 'p1', comments: [] }];
  const ft = P.filterTopics(topics, 'p2');
  ok(ft.topics.length === 1 && ft.topics[0].comments.length === 1 && ft.topics[0].description === '' && ft.left.issues === 1 && ft.left.comments === 1, 'private issues and comments of another party go', ft);
  ok(P.filterTopics(topics, 'p1').topics.length === 2 && topics[0].comments.length === 2, 'its own stay; the list given is untouched');

  console.log(bad ? bad + ' FAILED' : 'all ok');
  return bad ? 1 : 0;
}
