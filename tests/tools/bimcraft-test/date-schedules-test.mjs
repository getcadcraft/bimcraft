/* SPDX-License-Identifier: Apache-2.0 */
/** `node bin/test-bimcraft.mjs --date-schedules` (MW.1417): the date schedules store (date-schedules.js), no DOM. */
import path from 'node:path';

export async function dateSchedulesMode({ APP, WebIFC, IfcModel, quiet }) {
  const N = await import(path.join(APP, 'new-model.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const D = await import(path.join(APP, 'deliverables.js'));
  const R = await import(path.join(APP, 'responsibilities.js'));
  const S = await import(path.join(APP, 'date-schedules.js'));
  let bad = 0;
  const ok = (c, label, d = '') => { if (!c) bad++; console.log((c ? '  ok   ' : '  FAIL ') + label + (!c && d !== '' ? ' (' + JSON.stringify(d) + ')' : '')); };

  console.log('== Clean and limits');
  const c = S.cleanData({ schedules: [{ id: 'x1', name: ' Client ', parties: ['p1', 'p1', 'zz', 4], milestones: [{ id: 'm1', title: 'A', date: '2026-02-30' }, { title: '', date: '2026-01-01' }, { id: '../', title: 'B', date: '2026-03-01' }], items: ['d1', 'd9'] }, { name: 'client' }, { name: '' }, 7] }, { partyIds: new Set(['p1']), itemIds: new Set(['d1']) });
  ok(c.data.schedules.length === 1 && c.data.schedules[0].name === 'Client' && c.data.schedules[0].parties.join() === 'p1' && c.data.schedules[0].items.join() === 'd1', 'names trimmed, unknown party and deliverable dropped', c.data);
  ok(c.data.schedules[0].milestones.length === 1 && c.data.schedules[0].milestones[0].id === 'm1' && c.errors.length >= 4, 'bad dates, titles and names dropped and said', c.errors);
  const many = S.cleanData({ schedules: Array.from({ length: 105 }, (_, i) => ({ name: 'S' + i, milestones: i ? [] : Array.from({ length: 205 }, (_, k) => ({ title: 'm' + k, date: '2026-01-01' })) })) });
  ok(many.data.schedules.length === 100 && many.data.schedules[0].milestones.length === 200, '100 schedules and 200 milestones each at most');
  let key = ''; try { S.saveOp('{bad'); } catch (e) { key = e.key; }
  ok(key === 'dlv.ds.err.json', 'broken JSON refused');

  console.log('== Order, late, days left, per party');
  const dl = (id, title, due, status = 'in work') => ({ id, title, kind: 'document', ref: '', party: '', stage: '', due, status, issue: null, note: '' });
  const items = [dl('d1', 'Late report', '2026-05-01'), dl('d2', 'Issued late', '2026-05-02', 'issued'), dl('d3', 'Later', '2026-07-01'), dl('d4', 'No date', ''), dl('d5', 'Other', '2026-06-20')];
  const sch = { id: 'x1', name: 'Client dates', parties: ['p1'], milestones: [{ id: 'm1', title: 'Old meeting', date: '2026-06-01', note: '' }, { id: 'm2', title: 'Handover', date: '2026-06-25', note: '' }], items: ['d3', 'd1', 'd2', 'd4'] };
  const r = S.datesOf(sch, items, '2026-06-15');
  ok(r.map((x) => x.title).join() === 'Late report,Issued late,Old meeting,Handover,Later', 'in date order, the undated one left out', r.map((x) => x.title));
  ok(r[0].late && !r[1].late && r[2].late && !r[3].late && r[3].days === 10 && r[2].days === -14, 'late by the deliverables rule and past milestones; days left', r.map((x) => [x.late, x.days]));
  ok(S.daysLeft('2028-03-01', '2028-02-28') === 2 && S.daysLeft('2026-03-30', '2026-03-28') === 2, 'days across a leap day and a clock change');
  const data = { schedules: [sch, { id: 'x2', name: 'Contractor dates', parties: ['p2'], milestones: [], items: ['d5', 'd1'] }] };
  ok(S.forParty(data, 'p1').map((s) => s.id).join() === 'x1' && S.forParty(data, 'p2').map((s) => s.id).join() === 'x2' && S.forParty(data, '').length === 2, 'per party and everyone');
  const both = S.rowsOf(data.schedules, items, '2026-06-15');
  ok(both.filter((x) => x.id === 'd1').length === 1 && both.find((x) => x.id === 'd1').schedules.join() === 'Client dates,Contractor dates', 'a deliverable in two schedules is one row');

  console.log('== CSV and calendar text');
  const long = 'A very long title, with commas; and a \\ backslash that goes on and on until the line must be folded twice over';
  const rows = S.rowsOf([{ id: 'x1', name: 'Dates, client', parties: [], milestones: [{ id: 'm1', title: long, date: '2026-12-31', note: 'n' }, { id: 'm2', title: 'Ünïcode заседание 会議 🏗 '.repeat(5), date: '2026-03-01', note: '' }, { id: 'm3', title: '=SUM(A1)', date: '2026-01-01', note: '' }], items: [] }], [], '2026-06-15');
  const csv = S.csvOf(rows, ['Schedule', 'Date', 'What', 'Type', 'Days left', 'Late', 'Note']);
  ok(csv.split('\r\n').filter(Boolean).length === 4 && csv.includes('"Dates, client",2026-12-31,"A very long title, with commas;') && csv.includes("'=SUM(A1)") && csv.includes(',-165,late,'), 'CSV: a header and a row per date, quoted, formulas marked', csv);
  const ics = S.icsOf(rows, { stamp: new Date('2026-06-15T10:00:00.123Z'), seed: '2O2Fr$t4X7Zf8NOew3FLOH', calName: 'All, dates' });
  const lines = ics.split('\r\n');
  ok(lines.every((l) => Buffer.byteLength(l, 'utf8') <= 75) && !ics.includes('�'), 'no line over 75 octets, no character split');
  const un = ics.replace(/\r\n /g, '');
  ok((un.match(/BEGIN:VEVENT/g) || []).length === 3 && un.includes('DTSTART;VALUE=DATE:20261231') && un.includes('DTEND;VALUE=DATE:20270101') && un.includes('DTSTAMP:20260615T100000Z'), 'one all-day event per date, the end is the next day');
  ok(un.includes('SUMMARY:A very long title\\, with commas\\; and a \\\\ backslash') && un.includes('SUMMARY:' + 'Ünïcode заседание 会議 🏗 '.repeat(5)) && un.includes('X-WR-CALNAME:All\\, dates') && un.includes('DESCRIPTION:Dates\\, client\\nn'), 'text escaped; non-Latin kept');
  ok(new Set(un.match(/^UID:.*$/gm)).size === 3 && un.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0') && un.trimEnd().endsWith('END:VCALENDAR'), 'distinct event ids, calendar framed');

  console.log('== The model: beside Deliverables, deletions, undo');
  const text = N.newBuilding({ name: 'Sample house', levels: N.stackLevels(2, 3000, (i) => 'Level ' + (i + 1)), fileName: 't.ifc', now: new Date('2026-12-01T12:00:00Z') });
  const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(new TextEncoder().encode(text));
  const ed = new IfcEditor(WebIFC, eng);
  const W = () => new ModelWriter(ed.W, ed.api, ed.mid);
  ok(S.readSchedules(W()).schedules.length === 0, 'a file with none reads empty');
  const parties = [{ id: 'p1', name: 'Client', role: '' }, { id: 'p2', name: 'Contractor', role: '' }, { id: 'p3', name: 'Architect', role: '' }];
  const ddata = { stages: [], deliverables: items };
  ed.modelChange(D.saveOp(ddata, { parties }), {});
  const before = JSON.stringify(D.readDeliverables(W()));
  ed.modelChange(S.saveOp({ schedules: data.schedules }), {});
  ok(S.readSchedules(W()).schedules.length === 2 && JSON.stringify(D.readDeliverables(W())) === before, 'round trip beside CadCraft_Deliverables, which is untouched');
  const table = () => R.readResponsibilities(W());
  ed.modelChange(R.saveOp({ ...table(), parties: table().parties.filter((p) => p.id !== 'p1') }), {});
  let s = S.readSchedules(W());
  ok(s.schedules[0].parties.length === 0 && s.notes.length === 1 && s.notes[0].kind === 'party' && s.notes[0].name === 'Client' && s.notes[0].schedules.join() === 'Client dates', 'a deleted party leaves its schedules, with a line', s);
  ed.undo(); s = S.readSchedules(W());
  ok(s.schedules[0].parties.join() === 'p1' && s.notes.length === 0 && table().parties.length === 3, 'one undo brings it back');
  ed.modelChange(D.saveOp({ stages: [], deliverables: items.filter((x) => x.id !== 'd1') }), {});
  s = S.readSchedules(W());
  ok(!s.schedules.some((x) => x.items.includes('d1')) && s.notes[0].kind === 'item' && s.notes[0].name === 'Late report' && s.notes[0].schedules.length === 2, 'a deleted deliverable leaves its schedules', s.notes);
  ed.undo(); s = S.readSchedules(W());
  ok(s.schedules[0].items.includes('d1') && s.schedules[1].items.includes('d1') && s.notes.length === 0, 'one undo brings it back');
  ed.modelChange(D.saveOp(ddata, { parties: parties.slice(0, 1) }), {});
  ok(S.readSchedules(W()).schedules[1].parties.length === 0, 'a party dropped by a Deliverables save leaves too');

  console.log(bad ? bad + ' FAILED' : 'all ok');
  return bad ? 1 : 0;
}
