/* SPDX-License-Identifier: Apache-2.0 */
/**
 * drawing-standard-test.mjs (MW.1687): the drawing standard (pen set, line types, dimension ends), the project's country, the offer,
 * and what each drawing writes for them: sheet, plan PDF, DXF, DWG and the standards file.   node bin/test-bimcraft.mjs --drawstd
 */
import path from 'node:path';

export async function drawstdMode({ APP, WebIFC, IfcModel, quiet }) {
  let bad = 0, good = 0;
  const ok = (cond, label, detail = '') => { if (cond) good++; else bad++; console.log((cond ? '  ok   ' : '  FAIL ') + label + (!cond && detail !== '' ? ' (' + String(detail).slice(0, 400) + ')' : '')); };
  const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, JSON.stringify(a) + ' != ' + JSON.stringify(b));
  const load = (m) => import(path.join(APP, m));
  const { ModelWriter } = await load('model-write.js'), { IfcEditor } = await load('ifc-edit.js'), N = await load('new-model.js');
  const D = await load('drawing-standard.js'), E = await load('dim-ends.js'), PS = await load('pen-sets.js'), S = await load('standards-file.js');
  const RS = await load('res-sheets.js'), PDF = await load('model-pdf.js'), CAD = await load('plan-cad.js'), PA = await load('plan-annos-items.js');
  const { readDwg } = await load('dwg/read.js');
  const open = async (name) => {
    const src = N.newBuilding({ name, levels: N.stackLevels(1, 3000, () => 'Level 1'), fileName: name + '.ifc', now: new Date('2026-12-25T12:00:00Z') });
    const eng = await quiet(IfcModel.create)(WebIFC, null);
    await quiet((b) => eng.load(b))(new TextEncoder().encode(src));
    const ed = new IfcEditor(WebIFC, eng);
    return { ed, w: () => new ModelWriter(WebIFC, ed.api, ed.mid) };
  };
  const scene = () => ({
    walls: [{ key: 'w', guid: 'w', poly: [[0, 0], [8000, 0], [8000, 200], [0, 200]] }],
    symbols: [{ guid: 'x', dashed: [[0, 1000, 6000, 1000]] }], above: [{ segs: [0, 2000, 6000, 2000] }], cut: [], below: [], rooms: [], grids: [],
    dims: [{ a: [0, 0], b: [8000, 0], off: -800, text: '8000' }, { a: [8000, 0], b: [8000, 6000], off: -800, text: '6000' }, { a: [0, 0], b: [3000, 0], off: 1500, text: '3000' }],
    annos: [{ prims: [{ t: 'sym', at: [3000, 3000], off: [[-1, -1], [1, 1]], rot: 0, w: 0.13, tan: [0, 1] }] }],
  });
  const sheetItems = () => RS.planSheet('A1', 'Plan', scene(), { paper: 'a3', units: 'mm' }).items;
  const pdfText = () => new TextDecoder('latin1').decode(PDF.planPdf(scene(), { units: 'mm', paper: 'a3', scale: { ratio: 100, label: '1:100' } }).bytes);
  const dxfText = () => new TextDecoder().decode(CAD.cadFile(CAD.planCad(scene(), { units: 'mm', ratio: 100 }), 'dxf').bytes);
  const use = (P) => E.setActiveDrawing(D.readDrawStd(P.w()));

  console.log('== nothing chosen draws as before');
  const P = await open('A');
  use(P);
  const st0 = D.readDrawStd(P.w());
  eq([st0.ends, st0.dashes, st0.own, st0.chosen, st0.country], [{ kind: 'tick', size: 1 }, {}, [], '', ''], 'an empty project: ticks of 1 mm, no dashes, no country');
  const items0 = sheetItems(), pdf0 = pdfText(), dxf0 = dxfText();
  eq(E.endShape('tick', 1, [10, 10], [1, 0], [0, 1]).lines, [[[9, 11], [11, 9]]], 'the tick is the 45° stroke of before');
  ok(!dxf0.includes('_CLOSEDFILLED') && /\n142\r\n1\r\n/.test(dxf0), 'DXF: ticks keep DIMTSZ 1');

  console.log('== Metric, ticks: the same drawing');
  const depth = P.ed.changes.length;
  P.ed.modelChange(D.applyStandard(D.findStandard(st0, 'b:metric-ticks')));
  eq(P.ed.changes.length - depth, 1, 'one undo step');
  use(P);
  ok(JSON.stringify(sheetItems()) === JSON.stringify(items0), 'sheet identical');
  ok(pdfText() === pdf0 && dxfText() === dxf0, 'PDF and DXF identical');

  console.log('== Metric, arrows and dots');
  for (const [id, kind, block, size] of [['b:metric-arrows', 'arrow', '_CLOSEDFILLED', 2.5], ['b:metric-dots', 'dot', '_DOT', 1.2]]) {
    const d0 = P.ed.changes.length;
    P.ed.modelChange(D.applyStandard(D.findStandard(st0, id)));
    eq(P.ed.changes.length - d0, 1, kind + ': one undo step');
    const st = D.readDrawStd(P.w());
    eq([st.ends, st.chosen, PS.readPenSets(P.w()).project?.set], [{ kind, size }, id, 'follow'], kind + ': ends, chosen and pen set are set');
    use(P);
    const items = sheetItems(), fills = items.filter((i) => i.t === 'fill' && i.g === 0);
    ok(fills.length >= 7, kind + ': the sheet draws a filled end at each dimension end and the angle end', fills.length);
    const w = fills.map((f) => { const xs = f.polys[0].map((q) => q[0]), ys = f.polys[0].map((q) => q[1]); return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); });
    ok(w.every((v) => Math.abs(v - size) / size < 0.05), kind + ': each end is ' + size + ' mm on paper', w.join());
    const pdf = pdfText();
    ok(/ h\nf\n|h f|h\r?\nf/.test(pdf) && pdf !== pdf0, kind + ': the PDF fills the ends');
    const dxf = dxfText();
    ok(dxf.includes(block) && /\n342\r\n/.test(dxf) && /\n142\r\n0\.?0?\r\n/.test(dxf) && new RegExp('\\n 41\\r\\n' + String(size).replace('.', '\\.') + '\\r\\n').test(dxf), kind + ': DXF DIMSTYLE holds DIMBLK, DIMASZ, DIMTSZ 0');
    const dwg = readDwg(CAD.cadFile(CAD.planCad(scene(), { units: 'mm', ratio: 100 }), 'dwg').bytes);
    const ds = dwg.tables.dimstyles.find((x) => x.name === 'Standard');
    eq([ds.vars.DIMBLK_NAME, ds.vars.DIMASZ, ds.vars.DIMTSZ], [block, size, 0], kind + ': DWG style holds the end block and size');
    P.ed.undo();
  }
  P.ed.undo();
  use(P);
  ok(D.readDrawStd(P.w()).chosen === '' && dxfText() === dxf0, 'Undo gives the ticks back');
  eq(PA.annoItems(scene().annos[0].prims, (p) => p, 1).map((i) => i.t), ['line'], 'the angle tick is back');

  console.log('== line types');
  eq([D.parseDash('3, 1.5'), D.parseDash(''), D.parseDash('3'), D.parseDash('a b')], [[3, 1.5], null, false, false], 'typed dashes');
  P.ed.modelChange(D.setLineTypes({ hidden: [4, 1.5], above: [2, 1.2] }));
  eq(D.readDrawStd(P.w()).dashes, { hidden: [4, 1.5] }, 'only what differs is kept');
  use(P);
  ok(sheetItems().some((i) => i.lk === 'hidden' && i.dash?.join() === '4,1.5'), 'sheet: the hidden line has the typed dash');
  ok(pdfText().includes('[11.34 4.25') || /\[11\.3\d* 4\.2\d*\] 0 d/.test(pdfText()), 'PDF: 4 and 1.5 mm in points', pdfText().match(/\[[\d. ]+\] 0 d/g));
  const lt = dxfText();
  ok(/CC_DASH_1/.test(lt) && / 49\r\n4\r\n 74\r\n0\r\n 49\r\n-1\.5\r\n/.test(lt), 'DXF: a linetype with the pattern');
  const XS = await load('export-setups.js');
  const setup = XS.cleanSetup({ name: 'Office', layers: { 'A-DOOR': { name: 'X-DOOR', color: 3, lw: 25, lt: 'Continuous' } } });
  const withSetup = new TextDecoder().decode(CAD.cadFile(CAD.planCad(scene(), { units: 'mm', ratio: 100 }), 'dxf', setup).bytes);
  ok(withSetup.includes('X-DOOR') && /CC_DASH_1/.test(withSetup), 'with an export setup on: its layer name, and the project dash stays');
  P.ed.undo();

  console.log('== own standards, the file, the country and the offer');
  P.ed.modelChange(D.applyStandard(D.findStandard(st0, 'b:metric-arrows')));
  P.ed.modelChange(D.setEnds({ kind: 'open', size: 3 }));
  let st = D.readDrawStd(P.w());
  ok(D.isChanged(st, 'follow'), 'a hand change shows the standard as changed');
  P.ed.modelChange(PS.setOwnSets([{ id: 'ownpens', name: 'Office pens', mm: { cutWall: 0.9 } }]));
  P.ed.modelChange(PS.setPenChoice('project', { set: 'ownpens', palette: '' }));
  P.ed.modelChange(D.setLineTypes({ hidden: [5, 2] }));
  const own = D.fromCurrent(D.readDrawStd(P.w()), PS.readPenSets(P.w()), 'Our office', ['CH', 'xx']);
  eq([own.pen, own.penSet.name, own.ends, own.dashes, own.countries], ['ownpens', 'Office pens', { kind: 'open', size: 3 }, { hidden: [5, 2] }, ['CH']], 'own standard from the three choices');
  P.ed.modelChange(D.setOwnStandards([own], own.id));
  ok(!D.isChanged(D.readDrawStd(P.w()), 'ownpens'), 'saved: not changed');
  const file = S.fileText(P.w(), 'A').text;
  ok(JSON.parse(file).sections.drawingStandards?.[0].name === 'Our office', 'the standards file has it');
  const B = await open('B');
  const parsed = S.parseStandards(file);
  const cmp = S.compare(B.w(), parsed);
  const item = cmp.items.find((i) => i.section === 'drawingStandards');
  ok(item?.status === 'new', 'new in another project');
  B.ed.modelChange(S.applyOp(parsed, { [item.id]: { action: 'add' } }, {}));
  eq(D.readDrawStd(B.w()).own.map((s) => [s.name, s.countries]), [['Our office', ['CH']]], 'listed there');
  ok(S.compare(B.w(), parsed).items.find((i) => i.section === 'drawingStandards').status === 'same', 'read again: the same');
  eq(D.offerFor(D.readDrawStd(B.w()), '', true), null, 'no country: no offer');
  B.ed.modelChange(D.setCountry('ch'));
  st = D.readDrawStd(B.w());
  eq([st.country, D.offerFor(st, '', true)?.name], ['CH', 'Our office'], 'the tied standard is offered for its country');
  const d1 = B.ed.changes.length;
  B.ed.modelChange(D.applyStandard(D.offerFor(st, '', true)));
  eq([B.ed.changes.length - d1, PS.readPenSets(B.w()).project?.set, PS.readPenSets(B.w()).own.map((s) => s.name), D.readDrawStd(B.w()).ends.kind], [1, 'ownpens', ['Office pens'], 'open'], 'Use: one step, pen set brought, ends set');
  eq(D.offerFor(D.readDrawStd(B.w()), 'ownpens', true), null, 'in use: not offered again');
  B.ed.modelChange(D.setCountry('US'));
  eq([D.offerFor(D.readDrawStd(B.w()), 'ownpens', false)?.id, D.offerFor(D.readDrawStd(B.w()), 'ownpens', true)?.id, D.offerFor(D.readDrawStd(B.w()), 'ownpens', true, { tiedOnly: true })], ['b:imperial-ticks', 'b:metric-ticks', null], 'no tied standard: the built-in for the units');
  eq(D.cleanStandard({ name: 'x', countries: ['__proto__', 'ch', 'CH'], ends: { kind: 'evil', size: 1e9 }, dashes: { nothing: [1, 1], hidden: [1] } }) && D.cleanStandard({ name: 'x', countries: ['ch', 'CH', 'ZZ'], ends: { kind: 'evil', size: 1e9 } }).countries, ['CH'], 'a hostile record is cleaned');

  E.setActiveDrawing(null);
  console.log(`drawing standard: ${good} ok, ${bad} failed`);
  return bad ? 1 : 0;
}
