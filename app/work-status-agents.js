/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — tool names, descriptions and results are read by the assistant program, not shown to the person (AGENTS-SPEC §5). */
/**
 * work-status-agents.js (MW.1665): status, cost and dates per element for the person's assistant. The same functions the panel uses
 * (work-status.js).   workStatusTools(env) → [tool definitions]   env = { ed(), apply(label, op) }
 *   work_status_read_file   edit   read the text of a CSV or JSON status file, report, and write what changed (one undo step)
 *   work_status_color       read   open Status and cost and color by status, cost or dates on a day (screen only, nothing saved)
 */
import { ToolError } from './host.js';
import { ModelWriter } from './model-write.js';
import { parseDay, dayText } from './ifc-4d.js';
import { readStatusFile, guessMapping, planStatus, writeStatusOp, readWorkStatus, readSource, FIELDS } from './work-status.js';

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const str = (description, maxLength = 120) => ({ type: 'string', description, maxLength });

export function workStatusTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new ToolError('not_open', 'No IFC model is open in BimCraft.', { next: ['Open a model, then call this tool again.'] }); return ed; };
  return [
    {
      name: 'work_status_read_file', group: 'edit', rollbackPreview: true, untrusted: true, title: 'Bring in a status file',
      description: 'Reads the text of a CSV or JSON status file (an array of objects, or an object keyed by element id) with a status, cost, start and finish per element, matched by GlobalId, else Tag. Writes the changed elements to a property set on each in one undo step and returns the report: matched, unmatched keys, keys met twice, values not read, unknown status words. Column names are guessed from the header; pass columns to say otherwise. Site progress marks are not changed.',
      inputSchema: obj({ name: str('The file name, ending .csv or .json.', 200), content: { type: 'string', description: 'The file as text.', maxLength: 2000000 },
        columns: obj(Object.fromEntries(FIELDS.map((f) => [f, str('The column that holds ' + f + '.')]))), words: { type: 'object', description: 'Status word → notstarted, started or done.' },
        date_order: { type: 'string', enum: ['dmy', 'mdy'], description: 'For dates written with dots or slashes.' }, decimal: { type: 'string', enum: ['.', ','] } }, ['name', 'content']),
      run: async (a) => {
        const ed = E();
        let file;
        try { file = await readStatusFile(a.content, a.name); } catch (e) { throw new ToolError('invalid_argument', 'The file could not be read (' + (e.code || e.message) + ').', { next: ['Send CSV or JSON text.'] }); }
        const map = guessMapping(file);
        Object.assign(map.columns, a.columns || {});
        for (const [k, v] of Object.entries(a.words || {})) map.words[String(k).trim().toLowerCase()] = v;
        if (a.date_order) map.dateOrder = a.date_order;
        if (a.decimal) map.decimal = a.decimal;
        if (!map.columns.key) throw new ToolError('invalid_argument', 'No column holds a GlobalId or Tag. The columns are: ' + file.columns.join(', ') + '.', { next: ['Pass columns.key.'] });
        const p = planStatus(ed, file, map);
        if (p.changes.length) await env.apply('status file', writeStatusOp(p, { file: a.name, mapping: map, readOn: new Date().toISOString().slice(0, 10) }));
        return { rows: p.rows, matched: p.matched, written: p.changes.length, same: p.same, unmatched: p.unmatched.slice(0, 200), duplicates: p.duplicates.slice(0, 200), bad: p.bad.slice(0, 200), unknown_words: p.unknownWords.slice(0, 50), columns: map.columns };
      },
    },
    {
      name: 'work_status_color', group: 'read', untrusted: true, title: 'Color by status, cost or dates',
      description: 'Opens Status and cost and colors the model by work status, cost or dates on a date, from the values brought in from a file or from the model itself (Site progress marks, the 4D schedule, the price table). Returns the legend with counts and, for cost, the total done by that date. Screen only; nothing is saved.',
      inputSchema: obj({ mode: { type: 'string', enum: ['status', 'cost', 'dates'] }, source: { type: 'string', enum: ['file', 'model'] }, date: str('YYYY-MM-DD', 10), off: { type: 'boolean', description: 'true closes the panel and gives the view its earlier colors.' } }),
      run: (a) => {
        const ed = E(), api = typeof window !== 'undefined' ? window.bimcraftWorkStatus : null;
        const w = new ModelWriter(ed.W, ed.api, ed.mid);
        const have = { from_file: readWorkStatus(w).length, file: readSource(w)?.file || null };
        if (!api) throw new ToolError('unsupported', 'This page has no Status and cost panel.', { next: ['Use BimCraft in the browser.'] });
        if (a.off) { api.close(); return { on: false, ...have }; }
        const day = a.date ? parseDay(a.date) : null;
        if (a.date && day === null) throw new ToolError('invalid_argument', 'The date must be YYYY-MM-DD.', { next: ['Use a form like 2026-11-02.'] });
        const s = api.show({ mode: a.mode || 'status', source: a.source, day });
        return { on: s.on, mode: s.mode, source: s.source, date: s.day || dayText(Math.floor(Date.now() / 86400000)), span: s.span, legend: s.legend.map((l) => ({ id: l.id, count: l.count })), ...(s.mode === 'cost' ? { done_by_date: s.total, all: s.costAll } : {}), ...have };
      },
    },
  ];
}
