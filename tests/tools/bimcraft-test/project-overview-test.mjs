/* SPDX-License-Identifier: Apache-2.0 */
/** `node bin/test-bimcraft.mjs --overview` (MW.1638): the Project overview's cards (project-overview.js), no DOM. */
import fs from 'node:fs';
import path from 'node:path';

export async function overviewMode({ APP, WebIFC, IfcModel, quiet }) {
  const load = (f) => import(path.join(APP, f));
  const i18n = await load('i18n.js');
  const en = JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8'));
  i18n.init({ strings: en });
  const W0 = await load('project-overview-words.js'); W0.seedWords();
  const N = await load('new-model.js'), { IfcEditor } = await load('ifc-edit.js'), { ModelWriter } = await load('model-write.js');
  const P = await load('project-overview.js'), D = await load('deliverables.js'), R = await load('responsibilities.js'), DS = await load('date-schedules.js');
  const V = await load('views-model.js'), IS = await load('issue-set.js'), SL = await load('schedule-layouts.js'), CS = await load('clash-store.js'), DO = await load('design-options.js');
  let bad = 0;
  const ok = (c, label, d = '') => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + label + (!c && d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); };
  const open = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); return { eng, ed: new IfcEditor(WebIFC, eng) }; };
  const text = N.newBuilding({ name: 'Sample house', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 't.ifc', now: new Date('2026-12-01T12:00:00Z') });
  const { ed } = await open(new TextEncoder().encode(text));
  const W = () => new ModelWriter(ed.W, ed.api, ed.mid);
  for (const s of V.readSheets(W())) ed.modelChange(V.deleteSheet(s.id));
  const ctx = (o = {}) => ({ w: W(), models: [{ name: 't.ifc' }], active: 't.ifc', issues: [], requirements: null, changes: { unsaved: 0 }, now: '2026-12-10', ...o });
  const by = (o) => Object.fromEntries(o.cards.map((c) => [c.id, c]));
  const vals = (c, label) => c.lines.filter((l) => l.label === label).map((l) => l.value);

  console.log('== Empty model');
  let c = by(P.overview(ctx()));
  ok(Object.keys(c).join() === P.CARD_IDS.join(), 'every card is there, in order');
  ok(['sheets', 'schedules', 'deliverables', 'dates', 'parties', 'issues', 'clash', 'requirements', 'options'].every((id) => c[id].empty && !c[id].lines.length), 'cards with no data say what is missing', Object.values(c).filter((x) => x.empty).map((x) => x.id));
  ok(c.changes.note === 'Saved.' && vals(c.project, 'Length unit').length === 1, 'changes says saved; the project card has the length unit', c.project.lines);
  ok(Object.values(c).every((x) => (x.id === 'project' ? x.opens === 'projectinfo' : x.opens === x.id) && x.title && !/^po\./.test(x.title) && i18n.has('po.go.' + x.opens)), 'every card has a title in words and a tool to open');
  c = by(P.overview(ctx({ w: null, models: [], active: '', changes: null })));
  ok(c.project.empty && c.models.empty && c.changes.empty, 'no model at all: no error');

  console.log('== Every kind present');
  const sheet = (number) => ed.modelChange(V.saveSheet({ number, title: 'Plan ' + number, paper: 'a3', views: [] })).sheet;
  const s1 = sheet('A-101'); sheet('A-102');
  ed.modelChange(R.saveOp({ parties: [{ id: 'p1', name: 'Architect', role: '' }], tasks: [] }));
  const dl = (id, title, due, status = 'not started') => ({ id, title, kind: 'document', party: 'p1', due, status });
  ed.modelChange(D.saveOp({ stages: [], deliverables: [dl('d1', 'Late one', '2026-12-01'), dl('d2', 'Done early', '2026-11-01', 'issued'), dl('d3', 'Fourth', '2027-03-01'), dl('d4', 'First', '2026-12-10'), dl('d5', 'Second', '2026-12-11'), dl('d6', 'Third', '2027-01-05')] }));
  ed.modelChange(DS.saveOp({ schedules: [{ id: 'x1', name: 'Client', parties: ['p1'], items: [], milestones: [{ id: 'm1', title: 'Past', date: '2026-12-01' }, { id: 'm2', title: 'Later', date: '2027-02-01' }, { id: 'm3', title: 'Permit', date: '2026-12-15' }] }, { id: 'x2', name: 'Site', parties: [], items: [], milestones: [{ id: 'm4', title: 'Dig', date: '2026-12-12' }, { id: 'm5', title: 'Roof', date: '2027-05-01' }] }] }));
  ed.modelChange(IS.setHistoryOp({ issues: [{ id: 'i1', code: 'A', name: 'Council', date: '2026-11-20', sheets: [{ id: s1, number: 'A-101', title: 'Plan', hash: 'x', rev: 'A' }] }], records: [] }));
  ed.modelChange(SL.saveSetupsOp([{ id: 'mine', name: 'My doors', source: 'doors', layout: {}, props: [] }]));
  ed.modelChange(CS.saveOp({ result: { runAt: '2026-12-09T10:00:00Z', rules: 'all', tol: 0.001, resolved: [], groups: [], hits: [{ id: 'h1', kind: 'hard' }, { id: 'h2', kind: 'soft' }, { id: 'h3', kind: 'hard', approved: true }] } }));
  ed.modelChange(DO.addSet('Stair', 'Straight'));
  const issues = [{ guid: 'a', status: 'Open' }, { guid: 'b', status: 'Closed' }, { guid: 'c' }];
  c = by(P.overview(ctx({ issues, requirements: { pass: 3, specs: 4, fail: 1, name: 'Rules' }, changes: { unsaved: 7 } })));
  ok(vals(c.sheets, 'Sheets')[0] === '2' && vals(c.sheets, 'Issued')[0] === '1' && vals(c.sheets, 'Latest issue')[0] === 'A Council 2026-11-20', 'sheets: count, issued, latest issue', c.sheets.lines);
  ok(vals(c.schedules, 'Saved set-ups')[0] === '1', 'schedule set-ups counted', c.schedules);
  ok(vals(c.deliverables, 'Total')[0] === '6' && vals(c.deliverables, 'Done')[0] === '1' && vals(c.deliverables, 'Late')[0] === '1', 'deliverables: total, done, late', c.deliverables.lines);
  ok(c.deliverables.lines.find((l) => l.label === 'Late').tone === 'alert', 'late has the alert tone');
  ok(vals(c.deliverables, 'Next due').join('|') === 'First, 2026-12-10, Architect|Second, 2026-12-11, Architect|Third, 2027-01-05, Architect', 'next three due, in date order, today counts, with party', vals(c.deliverables, 'Next due'));
  ok(c.dates.lines.map((l) => l.value).join('|') === 'Dig (Site)|Permit (Client)|Later (Client)', 'next three milestones over all schedules', c.dates.lines);
  ok(vals(c.parties, 'Names')[0] === 'Architect', 'parties');
  ok(vals(c.issues, 'Open')[0] === '2' && vals(c.issues, 'Closed')[0] === '1', 'issues: open and by status', c.issues.lines);
  ok(vals(c.clash, 'Last run')[0] === '2026-12-09' && vals(c.clash, 'Open')[0] === '2' && vals(c.clash, 'Overlap')[0] === '1' && vals(c.clash, 'Too close')[0] === '1', 'clash: date, open, by kind', c.clash.lines);
  ok(vals(c.requirements, 'Specifications')[0] === '3 of 4 pass' && vals(c.requirements, 'Failed')[0] === '1', 'requirements from the last result');
  ok(vals(c.options, 'Sets')[0] === '1' && vals(c.options, 'Stair')[0] === 'Straight', 'design options: sets and the one in force', c.options.lines);
  ok(vals(c.changes, 'Unsaved steps')[0] === '7', 'unsaved steps');
  D.setToday(() => '2026-12-12');
  ok(vals(by(P.overview(ctx({ now: '' }))).deliverables, 'Late')[0] === '3', 'the late rule follows the set clock');
  D.setToday(null);
  const [docs, fold] = await P.overviewFiles();
  ok(docs.empty && fold.empty && !docs.loading, 'no vault and no folder: two empty cards');
  const [d2, f2] = await P.overviewFiles({ vault: { id: 'f1', fs: null, rec: { revs: [{ rev: 'A', sha: 'a'.repeat(64), at: '2026-12-01T00:00:00Z', by: 'me', note: 'first' }] } }, folder: { name: 'Job', files: 9, models: [{ backups: [1, 2] }], ifc: [{}], links: [{ status: 'missing' }] } });
  ok(vals(d2, 'A')[0] === '2026-12-01, me, first' && vals(f2, 'Linked files missing')[0] === '1' && vals(f2, 'Models in it')[0] === '2' && vals(f2, 'Backup copies')[0] === '2', 'revisions and folder cards', [d2.lines, f2.lines]);

  console.log('== A file with damaged or foreign data');
  const pj = ed.api.GetLineIDsWithType(ed.mid, WebIFC.IFCPROJECT).get(0);
  ed.modelChange(() => { const w = W(); return w.run(() => { for (const set of ['CadCraft_Deliverables', 'CadCraft_DateSchedules', 'CadCraft_Responsibilities', 'CadCraft_Issues', 'CadCraft_Sheets', 'CadCraft_Schedules', 'CadCraft_Clash']) w.upsertPset(pj, set, [['Data', 'IFCTEXT', '{bad'], ['Table', 'IFCTEXT', '{bad'], ['History', 'IFCTEXT', '{bad'], ['Result', 'IFCTEXT', '{bad']]); return { id: pj, ids: [pj] }; }); });
  const warn = console.warn; console.warn = () => {};
  let out = null; try { out = P.overview(ctx()); } catch (e) { out = String(e); }
  console.warn = warn;
  ok(Array.isArray(out?.cards) && out.cards.length === P.CARD_IDS.length, 'no card throws', out);
  console.log(bad ? bad + ' failed' : 'all passed');
  return bad ? 1 : 0;
}
