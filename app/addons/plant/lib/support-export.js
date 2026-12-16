/* SPDX-License-Identifier: Apache-2.0 */
/**
 * support-export.js — DWG and Excel for the supports and hangers (FX.894 part 2). The sheets, parts list, schedule and calculation report were already
 * made as SVG, DXF, CSV and a printable page; this adds the two formats an office asks for next. Nothing is worked out again here: the rows are the ones
 * the CSV files hold (hanger-sheet.js partsRows / scheduleRows, support-sheet.js scheduleRows) and the report is the one support-report.js made.
 *
 *   layerOf(entity) → the DWG layer of a sheet entity (the same names the DXF writer uses)
 *   sheetDwg(sheet, { format }) → Promise<{ bytes, ext, mime }>   one sheet (sheetsOf row: { entities, paper }) as DWG (or 'dxf'); loads the app's CAD writer when called
 *   workbook(sheets) → Promise<Uint8Array>   sheets = [{ name, rows: [[cell…]…], cols? }], the head row is made bold; one shared workbook writer
 *   reportSheets(report) → [{ name, rows }]   the calculation report's inputs, results (with their limits and pass or fail) and equations
 *   partsSheets(analysed) / scheduleSheets(...) → [{ name, rows }]   the lists as spreadsheet tables (numbers stay numbers)
 */
import { t } from './core.js';
import { partsRows, scheduleRows as hangerRows } from './hanger-sheet.js';
import { scheduleRows as supportRows } from './support-sheet.js';

const LAYERS = { pipe: 'ISO-PIPE', dim: 'ISO-DIM', bom: 'ISO-BOM', symbol: 'ISO-SYMBOL', text: 'ISO-TEXT', frame: 'ISO-FRAME', weld: 'ISO-SYMBOL' };
export const layerOf = (e) => LAYERS[e?.role] || '0';

export async function sheetDwg(sheet, { format = 'dwg' } = {}) {
  const C = await import('../../../plan-cad.js');
  const model = C.sheetCad(sheet.entities, { layerOf, units: 'mm' });
  const f = C.cadFile(model, format);
  return { bytes: f.bytes, ext: f.ext, mime: f.mime };
}

const head = (row) => row.map((v) => ({ v: String(v), s: 'head' }));
const widths = (rows) => (rows[0] || []).map((_, i) => Math.min(60, Math.max(8, ...rows.slice(0, 200).map((r) => String(r[i] ?? '').length + 2))));
const table = (name, rows) => ({ name: name.replace(/[\\/?*[\]:]/g, '-').slice(0, 31), rows: rows.length ? [head(rows[0]), ...rows.slice(1)] : [], cols: widths(rows), freeze: 1 });

export async function workbook(sheets, { title = '' } = {}) {
  const { writeXlsx } = await import('../../../assets-bim-xlsx.js');
  return writeXlsx(sheets, { title });
}

export const partsSheets = (analysed) => [table(t('exp.xl.parts'), partsRows(analysed))];
export const hangerScheduleSheets = (analysed, o = {}) => [table(t('exp.xl.schedule'), hangerRows(analysed, o))];
export const supportScheduleSheets = (supports, o = {}) => [table(t('exp.xl.schedule'), supportRows(supports, o))];

/** The calculation report as three tables: what went in, what came out against its limit, and the equations with their sources. */
export function reportSheets(report) {
  const lim = (x) => (x.limit ? x.limit.op + ' ' + x.limit.value : '');
  const meets = (x) => (x.pass === undefined ? '' : x.pass ? t('exp.xl.yes') : t('exp.xl.no'));
  return [
    table(t('exp.xl.inputs'), [[t('exp.xl.h.name'), t('exp.xl.h.symbol'), t('exp.xl.h.value'), t('exp.xl.h.unit')], ...(report.inputs || []).map((x) => [x.name, x.symbol || '', x.value, x.unit])]),
    table(t('exp.xl.results'), [[t('exp.xl.h.name'), t('exp.xl.h.symbol'), t('exp.xl.h.value'), t('exp.xl.h.unit'), t('exp.xl.h.equation'), t('exp.xl.h.clause'), t('exp.xl.h.limit'), t('exp.xl.h.meets')],
      ...(report.results || []).map((x) => [x.name, x.symbol || '', x.value, x.unit, x.equation, x.clause || '', lim(x), meets(x)])]),
    table(t('exp.xl.equations'), [[t('exp.xl.h.id'), t('exp.xl.h.text'), t('exp.xl.h.clause')], ...(report.equations || []).map((x) => [x.id, x.text, x.clause || ''])]),
  ];
}
