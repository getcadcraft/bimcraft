#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * family-tables-test.mjs — size tables in a family and the parameters read from them. Node, no browser.
 *   node bin/test-bimcraft.mjs --families [--only tables]
 */
import path from 'node:path';

export async function familyTablesSection({ APP, ROOT, ok, WebIFC, IfcModel, quiet }) {
  console.log('== size tables: a parameter read from a row');
  const FT = await import(path.join(APP, 'family-tables.js'));
  const FM = await import(path.join(APP, 'family-model.js'));
  const FE = await import(path.join(APP, 'family-edit.js'));
  const FO = await import(path.join(APP, 'family-ops.js'));
  const N = await import(path.join(APP, 'new-model.js'));
  const OPS = await import(path.join(APP, 'model-ops.js'));
  const { ModelWriter } = await import(path.join(APP, 'model-write.js'));
  const { IfcEditor } = await import(path.join(APP, 'ifc-edit.js'));
  const near = (a, b) => Math.abs(a - b) < 1e-6;

  const paste = FT.tableFromText('DN\tOD\tWall\n40\t48.3\t3.2\n50\t60.3\t3.6\n80\t88.9\t4,0\n', { units: 'mm', name: 'Pipe' });
  ok(paste.ok && paste.table.columns.map((c) => c.kind).join() === 'number,length,length' && paste.table.rows[2][2] === 4, 'pasted rows: DN a number, OD and Wall lengths; a decimal comma is read', JSON.stringify(paste));
  const pipe = paste.table;
  const base = { format: 'cadcraft-family', version: 1, key: 'fam-pipe0001', name: 'Pipe thing', kind: 'generic', host: 'none',
    params: [{ key: 'Nominal', kind: 'number', value: 50 }, { key: 'Outside', kind: 'length', value: 10 }],
    solids: [{ id: 'b', op: 'box', x0: '0', y0: '0', z0: '0', x1: 'Outside', y1: 'Outside', z1: '100' }] };
  const plain = JSON.stringify(FM.readFamily(base).family);
  ok(!plain.includes('tables') && !plain.includes('lookup') && JSON.stringify(FM.readFamily({ ...base, tables: [] }).family) === plain, 'a family without tables is written byte for byte as before');

  let f = FE.putTable(FM.readFamily(base).family, pipe).fam;
  const look = (match) => ({ table: 'Pipe', read: 'OD', keys: [{ col: 'DN', param: 'Nominal' }], match });
  const at = (fam, nominal) => { const ev = FM.evaluateFamily(fam, { Nominal: nominal }); return ev.ok ? [ev.values.Outside, ev.notes[0]?.key || ''] : ev.error.key; };
  f = FE.setLookup(f, 'Outside', look('exact')).fam;
  ok(near(at(f, 50)[0], 60.3) && at(f, 50)[1] === '', 'Exact at 50 reads 60.3');
  ok(at(f, 65)[0] === 10 && at(f, 65)[1] === 'fam.err.lookup.norow', 'Exact at 65: no row, the default stays and a note says so', JSON.stringify(at(f, 65)));
  const m = (match, n) => at(FE.setLookup(f, 'Outside', look(match)).fam, n);
  ok(near(m('lower', 65)[0], 60.3) && near(m('higher', 65)[0], 88.9) && near(m('between', 65)[0], 74.6), 'Next lower 60.3, next higher 88.9, between 74.6');
  ok(near(m('lower', 80)[0], 88.9) && near(m('higher', 40)[0], 48.3) && near(m('between', 50)[0], 60.3), 'a value on a row is that row in every mode');
  ok(m('between', 30)[1] === 'fam.err.lookup.below' && m('between', 90)[1] === 'fam.err.lookup.above' && m('lower', 30)[1] === 'fam.err.lookup.below' && m('higher', 90)[1] === 'fam.err.lookup.above', 'outside the table nothing is extrapolated');
  ok(FT.lookup({ name: 'e', columns: pipe.columns, rows: [] }, { read: 'OD', keys: [{ col: 'DN', value: 50 }] }).why === 'empty', 'an empty table says so');
  const tie = { name: 'tie', columns: pipe.columns, rows: [[50, 1, 0], [50, 2, 0], [40, 9, 0]] };
  ok(['exact', 'lower', 'higher', 'between'].every((mt) => FT.lookup(tie, { read: 'OD', keys: [{ col: 'DN', value: 50 }], match: mt }).value === 1) && FT.lookup(tie, { read: 'OD', keys: [{ col: 'DN', value: 60 }], match: 'lower' }).value === 1, 'of two equal rows the first wins');

  // two keys, the second a word
  const two = FT.tableFromText('Class,DN,OD\nA,40,48\nA,80,88\nB,40,50\nB,80,90', { units: 'mm', name: 'Two' }).table;
  ok(two.columns[0].kind === 'words', 'a column of words is words');
  let g = FE.addParam(FM.readFamily(base).family, { key: 'Grade', kind: 'text', value: 'B' }).fam;
  g = FE.putTable(g, two).fam;
  const r2 = FE.setLookup(g, 'Outside', { table: 'Two', read: 'OD', keys: [{ col: 'Class', param: 'Grade' }, { col: 'DN', param: 'Nominal' }], match: 'between' });
  const ev2 = (grade, dn) => { const e = FM.evaluateFamily(r2.fam, { Grade: grade, Nominal: dn }); return e.values.Outside; };
  ok(r2.ok && near(ev2('A', 40), 48) && near(ev2('B', 40), 50) && near(ev2('B', 60), 70), 'two keys: the word key exact, the last one between');
  ok(FM.evaluateFamily(r2.fam, { Grade: 'C', Nominal: 40 }).notes[0]?.key === 'fam.err.lookup.norow', 'an unknown word finds no row');

  // units
  const inch = FT.tableFromText('DN\tOD\n50\t2.375 in\n', { units: 'mm', name: 'In' }).table;
  ok(near(inch.rows[0][1], 60.325), 'a length pasted in inches into a millimeter family is kept in mm');
  const asNum = FT.convertColumn(inch, 'OD', 'number', 'mm');
  ok(asNum.ok && near(asNum.table.rows[0][1], 60.325) && near(FT.convertColumn(asNum.table, 'OD', 'length', 'in').table.rows[0][1], 60.325 * 25.4), 'changing a column\'s kind reads its numbers in the unit shown');
  const bad = FT.tableFromText('A,A\n1,2', {});
  ok(!bad.ok && bad.errors[0].key === 'fam.err.table.header', 'two columns of one name are refused');
  const csv = FT.tableToCsv(two);
  ok(JSON.stringify(FT.tableFromText(csv, { units: 'ft', name: 'Two' }).table) === JSON.stringify(two), 'Save CSV and Open CSV give the same table whatever unit is shown', csv);
  ok(FT.tableToCsv({ name: 'x', columns: [{ key: 'w', kind: 'words' }], rows: [['=1+1']] }).includes("'=1+1"), 'a formula-looking cell is saved as text');

  // cycles, both, used names
  let c = FE.addParam(f, { key: 'P', kind: 'number', value: 1 }).fam;
  c = FE.setParam(c, 'P', { formula: 'Outside' }).fam;
  const cyc = FE.setLookup(c, 'Outside', { table: 'Pipe', read: 'OD', keys: [{ col: 'DN', param: 'P' }], match: 'exact' });
  ok(!cyc.ok && cyc.error.key === 'fam.err.cycle', 'a lookup that depends on itself is refused like a formula', JSON.stringify(cyc.error));
  const both = FM.readFamily({ ...f, params: f.params.map((p) => (p.key === 'Outside' ? { ...p, formula: '5' } : p)) });
  ok(!both.ok && both.errors[0].key === 'fam.err.lookup.both', 'formula and lookup together are refused');
  let ren = FE.renameParam(f, 'Nominal', 'Size').fam;
  ren = FE.renameColumn(ren, 'Pipe', 'OD', 'Outer').fam;
  ren = FE.renameTable(ren, 'Pipe', 'Tube').fam;
  const l = ren.params.find((p) => p.key === 'Outside').lookup;
  ok(l.table === 'Tube' && l.read === 'Outer' && l.keys[0].param === 'Size', 'renaming a parameter, a column or the table rewrites the lookup', JSON.stringify(l));
  ok(FE.removeTable(f, 'Pipe').error.key === 'fam.err.table.used' && FE.removeParam(f, 'Nominal').error.key === 'fam.err.paramused' && FE.removeColumn(f, 'Pipe', 'OD').error.key === 'fam.err.table.colused', 'a table, column or parameter that is used cannot be removed');
  ok(!FE.setParam(f, 'Outside', { formula: '12' }).fam.params[1].lookup, 'typing a formula takes the lookup away');

  // index: a big table looked up many times is not scanned each time
  const big = FT.cleanTables([{ name: 'big', columns: pipe.columns, rows: Array.from({ length: 2000 }, (_, i) => [i, i * 2, 1]) }])[0];
  const t0 = performance.now();
  let sum = 0;
  for (let i = 0; i < 20000; i++) sum += FT.lookup(big, { read: 'OD', keys: [{ col: 'DN', value: (i % 1999) + 0.5 }], match: 'between' }).value;
  ok(sum > 0 && performance.now() - t0 < 2000, '20,000 lookups in 2,000 rows are quick (' + Math.round(performance.now() - t0) + ' ms)');

  // types
  const types = FT.typesFromTable(f, f.tables[0], FM.sizeParams(f));
  ok(types.length === 3 && types[0].name === '40' && types[2].values.Nominal === 80, 'one type per row, named by the first column; the key column fills the parameter it keys', JSON.stringify(types));
  const merged = FT.mergeTypes([{ guid: 'g1', name: '50', values: { Nominal: 1 } }, { guid: 'g2', name: 'mine', values: { Nominal: 2 } }], types, {});
  ok(merged.updated === 1 && merged.added === 2 && merged.sizes.length === 4 && merged.sizes[0].values.Nominal === 50 && merged.sizes[1].name === 'mine', 'a type that exists is updated, none is removed');

  // nested: a lookup value reaches a family inside as a plain number
  const inner = FM.readFamily({ ...base, key: 'fam-inner001', name: 'Inner', params: [{ key: 'D', kind: 'length', value: 1 }], solids: [{ id: 'a', op: 'box', x0: '0', y0: '0', z0: '0', x1: 'D', y1: 'D', z1: 'D' }] }).family;
  const outer = FM.readFamily({ ...f, parts: [{ id: 'p', family: 'fam-inner001', values: { D: 'Outside' } }] });
  const en = FM.evaluateFamily(outer.family, {}, { resolve: () => inner });
  ok(outer.ok && en.ok && near(en.solids.get('p/a').box[3], 60.3), 'a family inside gets the looked up value as a number', JSON.stringify(outer.errors));

  // through a family file and through IFC, with an instance parameter as a key
  let inst = FE.setParam(f, 'Nominal', { instance: true }).fam;
  const editorFor = async (bytes) => { const eng = await quiet(IfcModel.create)(WebIFC, null); await quiet((b) => eng.load(b))(bytes); const ed = new IfcEditor(WebIFC, eng); return { ed, levels: OPS.snapshotModel(ed).levels, w: () => { const w = new ModelWriter(WebIFC, ed.api, ed.mid); FO.familyWriter(w); return w; } }; };
  const building = () => editorFor(new TextEncoder().encode(N.newBuilding({ name: 'T', levels: N.stackLevels(1, 3000, () => 'L1'), fileName: 't.ifc', now: new Date('2026-12-23T00:00:00Z') })));
  const A = await building();
  A.ed.modelChange(FO.importFamily(inst, { key: inst.key }));
  A.ed.modelChange(FO.placeFamily({ storey: A.levels[0].guid, family: inst.key, values: {}, instance: { Nominal: 80 }, x: 0, y: 0 }));
  const file = FO.familyFile(A.w(), inst.key);
  ok(file.tables?.[0]?.rows.length === 3 && file.params[1].lookup?.table === 'Pipe', 'the family file carries the table and the lookup');
  const B = await editorFor(A.ed.save());
  const bf = FM.familyFor(B.w(), inst.key);
  ok(bf && JSON.stringify(bf.tables) === JSON.stringify(file.tables) && JSON.stringify(bf.params) === JSON.stringify(file.params), 'saved as IFC and opened again: tables and lookups are there');
  const els = FO.readFamilyElements(B.w());
  const ev = els.length === 1 && FM.evaluateFamily(bf, { ...els[0].values, ...els[0].instance });
  ok(ev && ev.ok && near(ev.values.Outside, 88.9), 'the placed element (its own Nominal 80) works out 88.9 again', JSON.stringify(els.map((e) => [e.values, e.instance])));
  const C = await building();
  C.ed.modelChange(FO.importFamily(JSON.parse(JSON.stringify(file))));
  ok(FO.readFamilies(C.w()).some((x) => x.name === 'Pipe thing'), 'the family file opens into another model');
  // ---------------------------------------------------------------- MW.1487: parameters made from the columns
  const EX = await import(path.join(APP, 'expr.js'));
  const sheet = 'DN\tOD\tWall\tClass\n50\t60.3\t3.6\tA\n65\t76.1\t3.6\tB\n80\t88.9\t4\tA\n50\t63\t5\tB\n65\t79\t5\tA\n80\t95\t6\tB';
  const six = FT.tableFromText(sheet, { units: 'mm', name: 'Pipe' }).table;
  const empty = FM.readFamily({ ...base, params: [{ key: 'Size', kind: 'length', value: 100 }], solids: [{ id: 'b', op: 'box', x0: '0', y0: '0', z0: '0', x1: 'Size', y1: 'Size', z1: '100' }] }).family;
  const withT = FE.putTable(empty, six).fam;
  const made = FE.makeParams(withT, 'Pipe', ['Class', 'DN']);
  const P = (fam, k) => fam.params.find((p) => p.key === k);
  ok(made.ok && made.made.map((m) => m.key).join() === 'Class,DN,OD,Wall' && !made.left.length, 'make parameters: 4 made, none left out', JSON.stringify(made.error || made.made));
  const mf = made.fam;
  ok(P(mf, 'Class').kind === 'text' && P(mf, 'Class').value === 'A' && P(mf, 'DN').kind === 'number' && P(mf, 'DN').value === 50 && !P(mf, 'DN').lookup && P(mf, 'OD').kind === 'length' && P(mf, 'OD').lookup.match === 'exact' && P(mf, 'OD').lookup.keys.map((k) => k.param).join() === 'Class,DN', 'kinds, first row values, keys typed, the rest From a table');
  const twice = FE.makeParams(mf, 'Pipe', ['Class', 'DN']);
  ok(twice.ok && !twice.made.length && twice.fam.params.length === mf.params.length, 'run twice it adds nothing', JSON.stringify(twice.error || twice.made));
  const odd = FE.putTable(empty, FT.tableFromText('Nom. size\tSize\tmm\n1\t2\t3', { units: 'mm', name: 'Odd' }).table).fam;
  const om = FE.makeParams(odd, 'Odd');
  ok(om.ok && om.made.map((m) => m.key).join() === 'Nom_size,Size2,mm2' && P(om.fam, 'Nom_size').label === 'Nom. size', 'headers become legal, unique names with the header as label', JSON.stringify(om.error || om.made));
  let full = empty;
  for (let i = 0; i < 57; i++) full = FE.addParam(full, { key: 'q' + i }).fam;
  const fm = FE.makeParams(FE.putTable(full, six).fam, 'Pipe', ['DN']);
  ok(fm.ok && fm.made.length === 2 && fm.left.length === 2 && fm.left[0].why === 'full', 'a full family lists what was left out', JSON.stringify(fm.error || [fm.made, fm.left]));
  const six6 = FT.typesFromTable(mf, mf.tables[0], FM.sizeParams(mf));
  ok(six6.length === 6 && six6[0].name === 'A 50' && six6[1].values.Class === 'B' && six6[1].values.DN === 65, 'Make types: one type per row, named by the key cells where DN repeats', JSON.stringify(six6));

  // ---------------------------------------------------------------- MW.1487: lookup() in a formula
  let q = FE.addParam(mf, { key: 'Inner', kind: 'length', value: 7 }).fam;
  const F = (src, fam = q) => FE.setParam(fam, 'Inner', { formula: src });
  const val = (r, v = {}) => { const e = FM.evaluateFamily(r.fam, v); return e.ok ? [e.values.Inner, e.notes.filter((n) => n.param === 'Inner')] : [e.error.key, []]; };
  const main = F('lookup("Pipe", "OD", Class, DN) - 2 * lookup("Pipe", "Wall", Class, DN)');
  ok(main.ok && near(val(main)[0], 53.1) && near(val(main, { Class: 'B', DN: 80 })[0], 83), 'two keys, one a text parameter: the worked value for two types', JSON.stringify(main.error || val(main)));
  ok(FM.readFamily(main.fam).family.version === 2 && FM.readFamily(mf).family.version === 1, 'a family with lookup() is version 2, else 1');
  const od = (m, dn) => val(F(`lookup("pipe", "od", "A", ${dn}${m ? `, "${m}"` : ''})`))[0];
  ok(near(od('', 65), 79) && near(od('exact', 65), 79) && near(od('lower', 70), 79) && near(od('higher', 70), 88.9) && near(od('between', 72.5), 83.95), 'exact, lower, higher and between, a quoted word key');
  const miss = val(F('lookup("Pipe", "OD", Class, DN)'), { DN: 100 });
  ok(miss[0] === 7 && miss[1][0]?.key === 'fam.err.lookup.norow' && miss[1][0].fill.table === 'Pipe' && miss[1][0].keys.map((k) => k.col + k.value).join() === 'ClassA,DN100', 'no row: the default stays and the note names table and keys', JSON.stringify(miss));
  const why = (src) => { const r = F(src); return r.ok ? '' : r.error.fill.why || r.error.key; };
  ok(/no table called Pip/.test(why('lookup("Pip", "OD", Class, DN)')) && /no column 0D/.test(why('lookup("Pipe", "0D", Class, DN)')), 'an unknown table or column is refused as typed');
  ok(/picked by Class, DN/.test(why('lookup("Pipe", "OD", DN)')) && /Too many keys/.test(why('lookup("Pipe", "OD", "A", 1, 2)')) && /holds words/.test(why('lookup("Pipe", "Class", "A", 50)')), 'missing keys are named; too many keys and a words column are refused');
  ok(/not a way to match/.test(why('lookup("Pipe", "OD", "A", 50, "betwen")')) && /holds words/.test(why('lookup("Pipe", "OD", 1, 50)')) && /holds numbers/.test(why('lookup("Pipe", "OD", "A", "50")')), 'a wrong match word and keys of the wrong kind are refused');
  ok(/not allowed/.test(why('"Pipe"')) && /not allowed/.test(why('1 + "a"')) && /not allowed/.test(why('max("a", 2)')) && /quotes/.test(why('lookup(Pipe, "OD", "A", 50)')), 'quoted words anywhere else are refused');
  ok(!EX.parse('lookup("Pipe", "OD", 1)').ok && /not a function|not allowed/.test(EX.parse('lookup("Pipe", "OD", 1)').error), 'without the option (CadCraft, older BimCraft) the sentence is as before');
  ok(EX.parse('2" + DN + 3"', null).ok && EX.parse('lookup("T", "C", 2")', null, { lookup: true }).ok && EX.renameIn('lookup("T", "DN", DN + 2") + DN * 3"', 'DN', 'Size') === 'lookup("T", "DN", Size + 2") + Size * 3"', 'inch marks still read; renaming a parameter leaves quoted words alone');
  const rp = FE.renameParam(main.fam, 'DN', 'Nom');
  ok(rp.ok && P(rp.fam, 'Inner').formula.includes('Class, Nom)') && near(val(rp)[0], 53.1), 'a renamed key parameter follows');
  ok(!FE.removeParam(main.fam, 'DN').ok, 'a parameter a formula keys cannot be removed');
  const rc = FE.renameColumn(main.fam, 'Pipe', 'OD', 'Outside');
  ok(rc.ok && P(rc.fam, 'Inner').formula.startsWith('lookup("Pipe", "Outside", Class, DN)') && near(val(rc)[0], 53.1), 'renaming a column rewrites the formula', JSON.stringify(rc.error));
  const rt = FE.renameTable(rc.fam, 'Pipe', 'Steel "A"');
  ok(rt.ok && P(rt.fam, 'Inner').formula.includes('lookup("Steel ""A""", "Wall"') && near(val(rt)[0], 53.1), 'renaming the table rewrites it, a quote mark doubled', JSON.stringify(rt.error));
  // only formulas now: the parameter lookups go, the table remembers what picks a row
  let only = main.fam;
  for (const k of ['OD', 'Wall']) only = FE.setLookup(only, k, null).fam;
  ok(only.tables[0].keys.join() === 'Class,DN' && near(val({ fam: only })[0], 53.1) && near(val({ fam: FM.readFamily(only).family })[0], 53.1), 'without parameter lookups the key order is kept on the table');
  const rmT = FE.removeTable(only, 'Pipe'), rmC = FE.removeColumn(only, 'Pipe', 'OD'), rmK = FE.removeColumn(only, 'Pipe', 'Class');
  ok(!rmT.ok && rmT.error.key === 'fam.err.table.used' && /Inner/.test(rmT.error.fill.where) && !rmC.ok && rmC.error.key === 'fam.err.table.colused' && rmC.error.fill.name === 'Inner' && !rmK.ok, 'a table or column a formula names, or picks a row by, is not removed', JSON.stringify([rmT.error, rmC.error, rmK.error]));
  const lost = FE.putTable(only, FT.tableFromText('DN\tWall\tClass\n50\t3\tA', { units: 'mm', name: 'Pipe' }).table, 'Pipe');
  ok(!lost.ok && lost.error.key === 'fam.err.table.colused', 'a paste that drops a named column is refused', JSON.stringify(lost.error));
  const bare = FE.setParam(FE.addParam(FE.putTable(empty, six).fam, { key: 'R', kind: 'length' }).fam, 'R', { formula: 'lookup("Pipe", "Wall", 50)' });
  const pasted = bare.ok && FE.putTable(bare.fam, FT.tableFromText(sheet, { units: 'mm', name: 'Pipe' }).table, 'Pipe');
  ok(bare.ok && bare.fam.tables[0].keys.join() === 'DN' && pasted.ok && pasted.fam.tables[0].keys.join() === 'DN' && !FE.removeColumn(bare.fam, 'Pipe', 'DN').ok, 'a table only a formula reads remembers its key columns, through a paste too', JSON.stringify(bare.error));
  // hotspot and nested part
  const hs = FM.readFamily({ ...only, hotspots: [{ id: 'h1', kind: 'point', axis: 'x', drives: 'Size', at: ['Size', 'lookup("Pipe", "OD", "A", 50)', '0'] }], parts: [{ id: 'p', family: 'fam-inner001', at: ['lookup("Pipe", "Wall", "A", 80)', '0', '0'], values: { D: 'lookup("Pipe", "OD", Class, DN)' } }] });
  const he = hs.ok && FM.evaluateFamily(hs.family, {}, { resolve: () => inner });
  ok(he && he.ok && near(he.hotspots[0].p[1], 60.3) && near(he.solids.get('p/a').box[0], 4) && near(he.solids.get('p/a').box[3], 64.3), 'hotspot and nested part expressions read the table too', JSON.stringify(hs.errors || he.error));
  // units: an inch table and an inch key give millimeters, the same as the parameter kind
  const it = FE.putTable(empty, FT.tableFromText('Nom\tOD\n2 in\t2.375 in\n3 in\t3.5 in', { units: 'in', name: 'In' }).table).fam;
  const im = FE.makeParams(it, 'In', ['Nom']).fam;
  const iq = FE.setParam(FE.addParam(im, { key: 'Twice', kind: 'length', value: 0 }).fam, 'Twice', { formula: '2 * lookup("In", "OD", 2in)' });
  const ie = iq.ok && FM.evaluateFamily(iq.fam);
  ok(ie && ie.ok && near(ie.values.Twice, 2 * 60.325) && near(ie.values.OD, 60.325), 'inches: the formula gets millimeters, equal to the parameter lookup', JSON.stringify(iq.error || (ie && ie.values)));
  // through a family file and IFC
  const D = await building();
  D.ed.modelChange(FO.importFamily(main.fam, { key: main.fam.key }));
  D.ed.modelChange(FO.placeFamily({ storey: D.levels[0].guid, family: main.fam.key, values: { DN: 80, Class: 'B' }, x: 0, y: 0 }));
  const E2 = await editorFor(D.ed.save());
  const df = FM.familyFor(E2.w(), main.fam.key), del = FO.readFamilyElements(E2.w())[0];
  const dv = df && del && FM.evaluateFamily(df, { ...del.values, ...del.instance });
  ok(dv && dv.ok && df.version === 2 && near(dv.values.Inner, 83), 'saved as IFC and opened again: the placed size keeps 83', JSON.stringify(dv && dv.values));

}

