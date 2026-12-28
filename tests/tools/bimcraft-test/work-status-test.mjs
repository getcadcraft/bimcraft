/* SPDX-License-Identifier: Apache-2.0 */
/**
 * work-status-test.mjs: MW.1665, work status, cost and dates per element from a status file. node bin/test-bimcraft.mjs --workstatus
 * The reader, the mapping, dates and numbers, the report and the status and cost on a day; the values round-trip through the IFC (the small
 * house, changed through BimCraft's own ops). Every expected value is worked out in the comment beside it. The page run is browser-work-status.mjs.
 */
import path from 'node:path';
import fs from 'node:fs';

export async function workStatusMode({ APP, ROOT, WebIFC, IfcModel, quiet }) {
  let good = 0, bad = 0;
  const ok = (c, m, d = '') => { if (c) good++; else { bad++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)) + ')' : '')); } };
  const WS = await import(path.join(APP, 'work-status.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { parseDay: D } = await import(path.join(APP, 'ifc-4d.js'));

  console.log('== numbers and dates');
  ok(WS.parseNumber('1.234,56', ',') === 1234.56 && WS.parseNumber('1,234.56', '.') === 1234.56, 'both decimal marks');
  ok(WS.parseNumber('€ 1 200', '.') === 1200 && WS.parseNumber('USD 75.5', '.') === 75.5 && WS.parseNumber('1200 EUR', '.') === 1200, 'currency marks and spaces are dropped');
  ok(WS.parseNumber('12x', '.') === null && WS.parseNumber('1,2,3', '.') === null && WS.parseNumber('-5', '.') === null && WS.parseNumber('', '.') === '', 'bad numbers are null, empty is empty');
  ok(WS.guessDecimal(['1.200,50', '80']) === ',' && WS.guessDecimal(['1,200', '2,500.00']) === '.' && WS.guessDecimal(['45,5']) === ',' && WS.guessDecimal(['1,200']) === '.', 'the decimal mark is guessed from the column');
  ok(WS.parseDate('2026-03-04') === '2026-03-04' && WS.parseDate('03.04.2026', 'dmy') === '2026-04-03' && WS.parseDate('03/04/2026', 'mdy') === '2026-03-04', 'ISO, day.month.year, month/day/year');
  ok(WS.parseDate('31.02.2026', 'dmy') === null && WS.parseDate('soon') === null && WS.parseDate('') === '', 'a day that does not exist is refused');
  ok(WS.parseDate('46023', 'dmy', true) === '2026-01-01' && WS.parseDate('46023') === null, 'a spreadsheet day number only from a workbook');
  ok(WS.guessDateOrder(['01/13/2026']) === 'mdy' && WS.guessDateOrder(['13/01/2026']) === 'dmy' && WS.guessDateOrder(['01.02.2026']) === 'dmy', 'the order is guessed');

  console.log('== words and columns');
  ok(WS.guessState('In progress') === 'started' && WS.guessState('Not_Started') === 'notstarted' && WS.guessState('COMPLETE') === 'done' && WS.guessState('parked') === '', 'status words');
  const g = WS.guessColumns(['Element GUID', 'Work state', 'Amount EUR', 'Start date', 'End date']);
  ok(g.key === 'Element GUID' && g.status === 'Work state' && g.cost === 'Amount EUR' && g.start === 'Start date' && g.finish === 'End date', 'columns are guessed from the header words', g);

  console.log('== the files');
  const csv = await WS.readStatusFile('\uFEFFGlobalId;state;cost;start;finish\r\nA;done;1.200,50;01.12.2026;05.12.2026\r\n', 'x.csv');
  ok(csv.kind === 'csv' && csv.columns.join() === 'GlobalId,state,cost,start,finish' && csv.rows.length === 1 && csv.rows[0].line === 2, 'CSV with semicolons and a BOM', csv);
  const m0 = WS.guessMapping(csv);
  ok(m0.decimal === ',' && m0.dateOrder === 'dmy' && m0.words.done === 'done', 'the mapping of it', m0);
  const json = await WS.readStatusFile('{"T1":{"status":"open","cost":5},"T2":{"status":"done","x":{"y":1}}}', 'x.json');
  ok(json.kind === 'json' && json.columns.join() === 'id,status,cost' && json.rows[0].cells.id === 'T1' && json.rows[0].cells.cost === '5' && !('x' in json.rows[1].cells), 'JSON keyed by id', json);
  const arr = await WS.readStatusFile(new TextEncoder().encode('[{"Tag":"T1","status":"open"}]'), 'a.json');
  ok(arr.rows.length === 1 && arr.columns.join() === 'Tag,status', 'JSON array of objects');
  let code = ''; try { await WS.readStatusFile('{nope', 'x.json'); } catch (e) { code = e.code; }
  ok(code === 'json', 'broken JSON is refused', code);
  const { writeXlsx } = await import(path.join(APP, 'tables/xlsx.js'));
  const xl = await WS.readStatusFile(new Uint8Array(await writeXlsx([{ name: 'S', rows: [['GlobalId', 'status', 'start'], ['A', 'done', 46023]] }])), 'x.xlsx');
  ok(xl.kind === 'xlsx' && WS.parseDate(xl.rows[0].cells.start, 'dmy', true) === '2026-01-01', 'XLSX, with a date as a day number', xl.rows);

  console.log('== a day');
  const r = { status: 'started', cost: 100, start: '2026-12-01', finish: '2026-12-10' };
  ok(WS.stateAt(r, D('2026-11-30')) === 'notstarted' && WS.stateAt(r, D('2026-12-01')) === 'started' && WS.stateAt(r, D('2026-12-10')) === 'started' && WS.stateAt(r, D('2026-12-11')) === 'done', 'before, from the start, through the finish, after');
  ok(WS.costAt(r, D('2026-12-05')).value === 50 && WS.costAt(r, D('2026-12-11')).value === 100 && WS.costAt(r, D('2026-11-30')).value === 0, 'day 5 of 10 = half; done = all');
  ok(WS.stateAt({ status: 'done' }, 1) === 'done' && WS.stateAt({ status: '' }, 1) === null && WS.costAt({ status: '', cost: 7 }, 1).value === 7, 'no dates: the status word; cost alone counts in full');
  ok(WS.costAt({ status: 'started', cost: 7 }, 1).unknown === true, 'started with no dates: not counted, said');
  const mk = { status: '', cost: null, start: '2026-12-01', finish: '2026-12-10', mark: { state: 'done', on: '2026-12-03' } };
  ok(WS.stateAt(mk, D('2026-12-02')) === 'started' && WS.stateAt(mk, D('2026-12-03')) === 'done', 'a site mark holds from its date, the schedule before');
  const recs = new Map([[1, { status: '', cost: 100, start: '2026-12-01', finish: '2026-12-10' }], [2, { status: '', cost: 400, start: '2026-12-05', finish: '2026-12-08' }], [3, { status: '', cost: 50, start: '2026-12-20', finish: '2026-12-21' }]]);
  let v = WS.viewOf({ mode: 'status', records: recs, day: D('2026-12-10'), keys: [1, 2, 3, 4] });
  ok(v.legend.map((l) => l.id + ':' + l.count).join() === 'notstarted:1,started:1,done:1' && !v.colors.has(4), 'status colors and counts; an element with nothing keeps its own color', v.legend);
  v = WS.viewOf({ mode: 'cost', records: recs, day: D('2026-12-06'), keys: [1, 2, 3, 4] });
  // 1: 6 of 10 days of 100 = 60; 2: 2 of 4 days of 400 = 200; 3 not started. total 260 of 550. 3 and 4 grey.
  ok(Math.abs(v.total - 260) < 1e-9 && v.costAll === 550 && v.legend.find((l) => l.id === 'grey').count === 2 && v.legend.filter((l) => l.id.startsWith('cost')).length === 6, 'cost on a day, grey for the rest, six steps', v);
  ok(v.min === 0 && v.max === 400, 'the ends from the full costs', [v.min, v.max]);
  v = WS.viewOf({ mode: 'cost', records: recs, day: D('2026-12-30'), keys: [1, 2, 3], min: 0, max: 100 });
  ok(v.total === 550 && v.colors.get(2) === v.colors.get(1), 'typed ends: above the top takes the top color');
  const planned = new Map([[1, { status: 'started', cost: null, start: '2026-12-01', finish: '2026-12-10', planFinish: '2026-12-05' }], [2, { status: '', cost: null, start: '2026-12-01', finish: '2026-12-03', planFinish: '2026-12-05' }]]);
  v = WS.viewOf({ mode: 'dates', records: planned, day: D('2026-12-04'), keys: [1, 2] });
  ok(v.legend.find((l) => l.id === 'late')?.keys.join() === '1' && v.colors.get(2) !== WS.LATE_COLOR, 'finishing after the plan is late, in the warning color', v.legend);
  ok(JSON.stringify(WS.daySpan(recs)) === JSON.stringify({ first: D('2026-12-01'), last: D('2026-12-21') }) && WS.daySpan(new Map()) === null, 'the slider runs from the earliest start to the latest finish');

  console.log('== the report and the IFC');
  const eng = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng.load(b))(new Uint8Array(fs.readFileSync(path.join(ROOT, 'fixtures/bimcraft/small-house.ifc'))));
  const ed = new IfcEditor(WebIFC, eng), W = () => new ModelWriter(WebIFC, ed.api, ed.mid);
  const all = [...WS.elementKeys(ed).byGuid.values()];
  const { snapshotModel } = await import(path.join(APP, 'model-ops.js'));
  const wg = snapshotModel(ed).walls.map((x) => x.guid);
  ok(wg.length >= 4 && all.length > wg.length, 'the house has walls', wg.length);
  const text = 'GlobalId,state,cost,start,finish\n' + [
    wg[0] + ',done,1200.5,2026-12-01,2026-12-05', wg[1] + ',in progress,800,2026-12-04,2026-12-12', wg[2] + ',open,500,2026-12-15,2026-12-20',
    'nobody1,done,1,2026-12-01,2026-12-02', 'nobody2,done,1,,', wg[3] + ',parked,x,05.99.2026,', wg[0] + ',done,1300,2026-12-01,2026-12-05'].join('\n') + '\n';
  const file = await WS.readStatusFile(text, 'work.csv'), map = WS.guessMapping(file);
  const plan = WS.planStatus(ed, file, map);
  ok(plan.rows === 7 && plan.matched === 4 && plan.unmatched.map((u) => u.key).join() === 'nobody1,nobody2', 'rows, matched, the two unmatched', plan);
  ok(plan.duplicates.length === 1 && plan.duplicates[0].lines.join() === '2,8' && plan.records.get(wg[0]).cost === 1300, 'a key met twice: said, last wins');
  ok(plan.bad.map((b) => b.line + ':' + b.what).join() === '7:number,7:date' && plan.unknownWords.join() === 'parked', 'bad number and date by line; the unknown word', [plan.bad, plan.unknownWords]);
  ok(plan.changes.length === 3 && plan.same === 1, 'three elements get values (the fourth has none)', [plan.changes.length, plan.same]);
  ok(WS.readWorkStatus(W()).length === 0, 'planning writes nothing');
  WS.applyStatus(ed, plan, { file: 'work.csv', mapping: map, readOn: '2026-12-25' });
  let list = WS.readWorkStatus(W());
  const at = (guid) => list.find((x) => x.guid === guid)?.record;
  ok(list.length === 3 && at(wg[0]).cost === 1300 && at(wg[1]).status === 'started' && at(wg[2]).status === 'notstarted' && at(wg[1]).finish === '2026-12-12' && at(wg[0]).source === 'work.csv', 'a different value per element', list);
  ok(WS.readSource(W())?.file === 'work.csv' && WS.readSource(W()).mapping.columns.status === 'state', 'the file and mapping are kept with the project');
  ed.undo();
  ok(WS.readWorkStatus(W()).length === 0 && WS.readSource(W()) === null, 'ONE undo takes every value back', WS.readWorkStatus(W()));
  ed.redo();
  ok(WS.readWorkStatus(W()).length === 3, 'redo');
  // three rows changed: only those three are written
  const text2 = text.replace('in progress,800', 'done,900').replace('open,500', 'open,').replace('1300,2026-12-01,2026-12-05', '1400,2026-12-01,2026-12-06');
  const p2 = WS.planStatus(ed, await WS.readStatusFile(text2, 'work.csv'), WS.readSource(W()).mapping);
  ok(p2.changes.length === 3 && p2.changes.slice().sort().join() === [wg[0], wg[1], wg[2]].sort().join(), 'the update finds the three changed', p2.changes);
  WS.applyStatus(ed, p2, { file: 'work.csv', mapping: map, readOn: '2026-12-26' });
  list = WS.readWorkStatus(W());
  ok(at(wg[1]).status === 'done' && at(wg[1]).cost === 900 && at(wg[2]).cost === null && at(wg[0]).finish === '2026-12-06', 'and writes them, a cost taken out of the file too', list);
  ok(WS.planStatus(ed, await WS.readStatusFile(text2, 'work.csv'), map).changes.length === 0, 'read again: nothing changes');
  const saved = ed.save();
  const eng2 = await quiet(IfcModel.create)(WebIFC, null);
  await quiet((b) => eng2.load(b))(saved);
  const ed2 = new IfcEditor(WebIFC, eng2), W2 = new ModelWriter(WebIFC, ed2.api, ed2.mid);
  ok(JSON.stringify(WS.readWorkStatus(W2).map((x) => [x.guid, x.record])) === JSON.stringify(list.map((x) => [x.guid, x.record])) && WS.readSource(W2)?.mapping.decimal === '.', 'saved and opened again: values and mapping are there');

  console.log(`\nwork-status: ${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}
