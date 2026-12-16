/* SPDX-License-Identifier: Apache-2.0 */
// Part of test.mjs (FX.894, 2026-12-15): DWG of the support and hanger sheets, and Excel workbooks of the schedules, the parts list and the calculation report.
const { ok, section, DEV, mine } = globalThis.__plantTest;
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const EX = await mine('lib/support-export.js'), SH = await mine('lib/support-sheet.js'), HS = await mine('lib/hanger-sheet.js'), SU = await mine('lib/supports.js');
const HG = await mine('lib/hanger-geom.js'), CK = await mine('lib/hanger-check.js'), RP = await mine('lib/support-report.js');
const X = await import(pathToFileURL(path.join(DEV, 'assets-bim-xlsx.js')).href);
const PC = await import(pathToFileURL(path.join(DEV, 'plan-cad.js')).href);

section('Plant: DWG and Excel of the supports and hangers (FX.894)');
{
  // supports: six on one run, S2 shared
  const runs = new Map([['R1', { tag: 'L-100', od: 114.3, size: '4' }]]);
  const mk = (type, s, o = {}) => ({ ...SU.cleanSupport({ type, s, ...o }), run: 'R1', guid: 'g' + type + s, reactions: o.reactions || null, orphan: false });
  const list = SU.marksFor([mk('fixed', 0), mk('sliding', 2000), mk('sliding', 4000), mk('guide', 6000, { reactions: { weight: [0, 0, 1500, 0, 0, 0], thermal: [3000, 400, 0, 0, 0, 0], lifted: false } })]);
  const sheets = SH.sheetsOf(list, { runs, project: 'Demo', date: '2026-12-15', steel: new Map() });
  const rows = SH.scheduleRows(list, { runs });
  ok(rows.length === 5 && rows[0][0] === 'mark' && SH.scheduleCsv(list, { runs }).split('\r\n').length === 6, 'the schedule rows are what the CSV holds: a head and a row per support');
  ok(typeof rows[4][6] === 'number' || rows[4][6] === '', 'a reaction stays a number in the rows, not text');

  // DWG of one sheet
  const f = await EX.sheetDwg(sheets[0]);
  const head = new TextDecoder('latin1').decode(f.bytes.slice(0, 6));
  ok(f.ext === 'dwg' && /^AC10/.test(head) && f.bytes.length > 1500 && f.mime === 'image/vnd.dwg', 'a support sheet as DWG: the file starts ' + head + ', ' + f.bytes.length + ' bytes');
  const dxf = await EX.sheetDwg(sheets[0], { format: 'dxf' });
  const txt = new TextDecoder().decode(dxf.bytes);
  ok(dxf.ext === 'dxf' && /ISO-PIPE/.test(txt) && /ISO-TEXT/.test(txt) && /S1/.test(txt) && /LINE|LWPOLYLINE/.test(txt) && /CIRCLE/.test(txt), 'the same sheet as DXF through the app writer: layers ISO-PIPE and ISO-TEXT, the mark, lines and the pipe circle');
  const model = PC.sheetCad(sheets[0].entities, { layerOf: EX.layerOf });
  const ents = model.blocks.flatMap((b) => b.entities);
  ok(ents.filter((e) => e.type === 'TEXT').length === sheets[0].entities.filter((e) => e.type === 'text' && String(e.s).trim()).length && ents.some((e) => e.type === 'CIRCLE') && ents.every((e) => e.layer), 'every text, circle and line of the sheet is in the model, each on a layer');
  const xs = ents.flatMap((e) => (e.start ? [e.start.x, e.end.x] : e.vertices ? e.vertices.map((v) => v.x) : [])), span = Math.max(...xs) - Math.min(...xs);
  ok(span > 20 && span <= 297, 'at paper size: the sheet is drawn in millimetres on a 297 mm sheet (width of lines ' + Math.round(span) + ' mm)');

  // Excel of the schedule
  const bytes = await EX.workbook(EX.supportScheduleSheets(list, { runs }), { title: 'Supports' });
  const back = await X.readXlsx(bytes);
  ok(back.sheets.length === 1 && back.sheets[0].name === 'Schedule' && back.sheets[0].rows.length === 5 && back.sheets[0].rows[0][0] === 'mark' && back.sheets[0].rows[4][0] === 'S3', 'the schedule workbook reads back: one sheet, a head row and a row per support');
  ok(back.sheets[0].rows[4][6] === '1.5' && back.formulas === 0, 'a reaction of 1.5 kN is the number 1.5, and nothing is a formula');
  const evil = await X.readXlsx(await EX.workbook([{ name: 'a/b?*', rows: [[{ v: 'x', s: 'head' }], ['=1+1'], ['@SUM(A1)']] }]));
  ok(evil.sheets[0].name === 'a b' && evil.sheets[0].rows[1][0] === '=1+1' && evil.formulas === 0, 'a text that looks like a formula stays text; a sheet name loses the characters Excel refuses (the writer own rule)');

  // hangers: parts list and schedule
  const mkr = (guid, y, z, o) => ({ guid, storey: 'L0', points: [[0, y, z], [12000, y, z]], insulation: 0, valves: [], ...o });
  const pipe = mkr('P', 0, 3000, { kind: 'pipe', system: 'chw', mat: 'steel', size: '4', od: 114.3, wall: 6.02 });
  const duct = mkr('D', 700, 3100, { kind: 'duct', system: 'supply', shape: 'rect', w: 600, h: 300 });
  const def = HG.cleanDef({ arr: 'trapeze', run: 'P', s: 3000, runs: ['P', 'D'], top: 4000, mark: 'H1' });
  const a = CK.analyse({ runs: [pipe, duct], hangers: [{ guid: 'H1', def }, { guid: 'H2', def: { ...def, s: 9000 } }], settings: { sheetT: 0.8, fy: 235, deflRatio: 200, anchorN: 4, anchorV: 4, connCap: 5 } });
  const pr = HS.partsRows(a);
  ok(pr[0].join() === 'part,size,qty,total_length_m,mass_kg,marks' && HS.partsCsv(a).split('\r\n')[1].startsWith(String(pr[1][0])), 'the parts rows and the parts CSV are one list');
  const hb = await X.readXlsx(await EX.workbook([...EX.partsSheets(a), ...EX.hangerScheduleSheets(a, { names: new Map([['P', 'Pipe 1'], ['D', 'Duct 2']]) })]));
  ok(hb.sheets.map((s) => s.name).join() === 'Parts,Schedule' && hb.sheets[0].rows.length === pr.length && hb.sheets[1].rows.length === 3, 'the hanger workbook has a Parts sheet and a Schedule sheet with a row per hanger');
  const ch = hb.sheets[0].rows.find((r) => r[0] === 'channel');
  ok(ch && ch[2] === '2', 'the channel is on the parts list twice, as a number');
  const hs = HS.sheetsOf(a, {});
  const hd = await EX.sheetDwg(hs[0]);
  ok(/^AC10/.test(new TextDecoder('latin1').decode(hd.bytes.slice(0, 6))) && hd.bytes.length > 1500, 'a hanger sheet as DWG as well');

  // the calculation report as Excel
  const rep = RP.buildReport({ project: 'Demo', date: '2026-12-15', runs: [{ guid: 'P', kind: 'pipe', points: pipe.points, od: 114.3, wall: 6.02, mat: 'steel', size: '4' }], supports: [], hangers: a, names: new Map([['P', 'Pipe 1']]), S: { Sh: 138, fraction: 0.5, defl: 2.5, E: 200000, contents: 1000, insulation: 0 }, H: { fy: 235, gammaG: 1.35 }, spanDetail: () => null, spanLimit: () => null });
  const rs = EX.reportSheets(rep.report);
  ok(rs.map((s) => s.name).join() === 'Inputs,Results,Equations', 'the report becomes three sheets: inputs, results, equations');
  const rb = await X.readXlsx(await EX.workbook(rs, { title: rep.report.title }));
  const res = rb.sheets[1].rows;
  ok(res.length === rep.report.results.length + 1 && res[0].includes('Meets the limit') && res.slice(1).every((r) => r[2] !== '' && !Number.isNaN(Number(r[2]))), 'every result is a row with its number', String(res.length));
  const failed = rep.report.results.filter((x) => x.pass === false).length;
  ok(res.slice(1).filter((r) => r[7] === 'no').length === failed && res.slice(1).filter((r) => r[7] === 'yes').length === rep.report.results.filter((x) => x.pass === true).length, 'pass and fail agree with the report (' + failed + ' failed)');
  ok(rb.sheets[2].rows.length === rep.report.equations.length + 1 && rb.sheets[2].rows.every((r) => r[2] !== undefined), 'each equation is listed with its source');
  ok(!JSON.stringify(rb).match(/\b(rep|exp)\.[a-z]/), 'no untranslated key reaches the workbook');
}
