/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: tool names, descriptions and results are read by the assistant program and by add-ons, not shown to the person (AGENTS-SPEC §5). */
/**
 * sheet-tools.js — plan views and your own sheets as tools (MW.969): what the Views and Sheets dialogs commit, one undo step
 * each, for assistants (agents.js registers them in the window) and add-ons (api.app, addons/bimcraft-api-app.js). DOM-free.
 *
 *   plan_view_set      edit    the scale of a level's floor plan (and its cut height) → { view: 'plan:<level GlobalId>' }
 *   sheet_list         read    your own sheets: id, number, title, paper, views, fields
 *   sheet_add          edit    a new sheet (number, title, paper, title block) → { sheet: its id }
 *   sheet_view_place   edit    a plan, ceiling plan, elevation, section or schedule placed on a sheet
 *   sheet_field_set    edit    one title block word of a sheet (a sheet with the plain strip gets the side block, which shows it)
 *   sheet_delete       edit    remove one of your own sheets
 *   sheets_export_pdf  export  sheets as one PDF (only when the host can draw them: env.sheetsPdf)
 *
 *   env = { ed(), apply(label, op) → op result, sheetsPdf?(ids) → { bytes, sheets }, deliver?(name, bytes, mime), base?() }
 * Each tool's `outputs` names the fields of its answer an add-on may wire on (the visual script's ports).
 */
import { ToolError } from './host.js';
import { ModelWriter } from './model-write.js';
import { levelRef } from './agents.js';
import { readSheets, saveSheet, deleteSheet, setPlanView, parseViewKey } from './views-model.js';
import { readSectionLines, PAPERS } from './res-sheets.js';

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const SHEET = { type: 'string', minLength: 1, maxLength: 120, description: 'A sheet: its id (sheet-1), number (A-101) or title.' };
const PAPER_IDS = ['letter', 'tabloid', 'a4', 'a3', 'a2', 'a1', 'a0', 'ansic', 'ansid', 'ansie', 'archc', 'archd', 'arche'];
const SIDES = ['north', 'south', 'east', 'west'];
export const FIELD_KEYS = ['project', 'client', 'drawn', 'checked', 'scale', 'date', 'revision'];

export function sheetTools(env) {
  const E = () => { const ed = env.ed(); if (!ed) throw new ToolError('not_found', 'No IFC model is open in BimCraft.', { next: ['Open a model, then try again.'] }); return ed; };
  const W = () => { const ed = E(); return new ModelWriter(ed.W, ed.api, ed.mid); };
  const sheets = () => readSheets(W());
  const sheetRef = (ref) => {
    const list = sheets(), q = String(ref ?? '').trim();
    const hit = list.find((s) => s.id === q) || list.find((s) => s.number === q) || list.find((s) => s.title === q);
    if (!hit) throw new ToolError('not_found', 'No sheet "' + q + '".', { next: ['Call sheet_list, or make one with sheet_add.'] });
    return hit;
  };
  /** A view's key → { kind, ref }, refused when the model has no such view. */
  const viewRef = (key) => {
    const k = String(key || '').trim(), i = k.indexOf(':'), kind = i > 0 ? k.slice(0, i) : '', ref = i > 0 ? k.slice(i + 1) : '';
    const bad = (why) => { throw new ToolError('not_found', why, { next: ['A view is plan:<level>, rcp:<level>, callout:<id>, elevation:north, section:<GlobalId> or schedule:<key>.'] }); };
    if (kind === 'plan' || kind === 'rcp') return { kind, ref: levelRef(E(), ref).guid };
    if (kind === 'elevation') return SIDES.includes(ref) ? { kind, ref } : bad('No elevation "' + ref + '": north, south, east or west.');
    if (kind === 'section') { const s = readSectionLines(W()).find((x) => x.guid === ref || x.name === ref); return s ? { kind, ref: s.guid } : bad('No section "' + ref + '".'); }
    if (kind === 'callout' && parseViewKey(k)) return { kind, ref };
    if (kind === 'schedule' && ref) return { kind, ref };
    return bad('"' + k + '" is not a view.');
  };
  /** The op of one tool call, its refusals said as sentences. */
  const commit = async (label, theOp) => {
    try { return await env.apply(label, theOp); }
    catch (e) { throw new ToolError('failed', 'Not done, and nothing changed: ' + String(e?.key || e?.message || e) + '.'); }
  };
  const size = (paper) => PAPERS[paper] || PAPERS.a3;

  const list = [
    {
      name: 'plan_view_set', group: 'edit', rollbackPreview: true, title: 'Make plan view', outputs: ['view', 'level'],
      description: 'Set up a level\'s floor plan for the drawings: the scale it prints at and goes onto sheets at (1:n, 0 = the largest that fits) and, when given, its cut height in mm above the level. One undo step. Returns the view\'s key, which sheet_view_place takes.',
      inputSchema: obj({ level: { type: 'string', maxLength: 120, description: 'The level: its name or GlobalId (default: the lowest).' }, scale: { type: 'number', minimum: 0, maximum: 10000, description: '1:scale, for example 100 (0 = fit; default 100).' }, cut: { type: 'number', minimum: 1, maximum: 100000, description: 'Cut height above the level, mm (default: as it is).' } }),
      run: async (a) => {
        const lv = levelRef(E(), a.level), scale = a.scale === undefined ? 100 : a.scale;
        await commit('set up the plan of ' + lv.name, setPlanView(lv.guid, { scale, ...(a.cut ? { cut: a.cut } : {}) }));
        return { view: 'plan:' + lv.guid, level: lv.name, scale };
      },
    },
    {
      name: 'sheet_list', group: 'read', untrusted: true, title: 'List your sheets', outputs: ['sheets'],
      description: 'The sheets you arrange yourself: id, number, title, paper, the views on each and the title block words.',
      inputSchema: obj({}),
      run: async () => {
        const all = sheets();
        return { sheets: all.map((s) => s.id), list: all.map((s) => ({ id: s.id, number: s.number, title: s.title, paper: s.paper, views: s.views.map((v) => v.kind + ':' + v.ref), fields: s.fields })) };
      },
    },
    {
      name: 'sheet_add', group: 'edit', rollbackPreview: true, title: 'Make sheet', outputs: ['sheet', 'number'],
      description: 'A new sheet of your own with its number, title and paper, empty until views are placed on it. One undo step. Returns its id.',
      inputSchema: obj({ number: { type: 'string', maxLength: 20, description: 'Sheet number (default: the next free A-10n).' }, title: { type: 'string', maxLength: 120, description: 'Sheet title (default "Plan").' }, paper: { type: 'string', enum: PAPER_IDS, description: 'Paper (default a3).' }, titleBlock: { type: 'string', enum: ['strip', 'side'], description: 'The plain strip (default), or the column on the right with the title block words.' } }),
      run: async (a) => {
        const have = new Set(sheets().map((s) => s.number));
        let n = 101; while (have.has('A-' + n)) n++;
        const number = String(a.number || 'A-' + n).slice(0, 20), title = String(a.title || 'Plan').slice(0, 120);
        const r = await commit('add the sheet ' + number, saveSheet({ number, title, paper: a.paper || 'a3', views: [], ...(a.titleBlock === 'side' ? { titleBlock: 'side' } : {}) }));
        return { sheet: r.sheet, number, title };
      },
    },
    {
      name: 'sheet_view_place', group: 'edit', rollbackPreview: true, title: 'Place view', outputs: ['sheet'],
      description: 'Put a view on a sheet: its middle at x, y in sheet mm from the bottom left (default the middle of the paper), at 1:ratio (0 = the view\'s own scale). The same view already on the sheet is moved, not doubled. One undo step.',
      inputSchema: obj({ sheet: SHEET, view: { type: 'string', minLength: 3, maxLength: 160, description: 'plan:<level name or GlobalId>, rcp:…, elevation:north, section:<GlobalId>, schedule:<key> (plan_view_set returns a plan\'s).' }, x: { type: 'number', minimum: 0, maximum: 2000 }, y: { type: 'number', minimum: 0, maximum: 2000 }, ratio: { type: 'number', minimum: 0, maximum: 10000 } }, ['sheet', 'view']),
      run: async (a) => {
        const s = sheetRef(a.sheet), v = viewRef(a.view), [PW, PH] = size(s.paper);
        const view = { kind: v.kind, ref: v.ref, x: a.x === undefined ? PW / 2 : a.x, y: a.y === undefined ? PH / 2 : a.y, ratio: a.ratio || 0 };
        const rest = s.views.filter((p) => !(p.kind === v.kind && p.ref === v.ref));
        await commit('place a view on ' + (s.number || s.id), saveSheet({ ...s, views: [...rest, view] }));
        return { sheet: s.id, view: v.kind + ':' + v.ref, views: rest.length + 1 };
      },
    },
    {
      name: 'sheet_field_set', group: 'edit', rollbackPreview: true, title: 'Fill title block field', outputs: ['sheet'],
      description: 'Write one title block word on a sheet (project, client, drawn, checked, scale, date, revision; "number" and "title" change the sheet\'s own). A sheet with the plain strip has no place for the other words, so it gets the side title block; the answer says so. One undo step.',
      inputSchema: obj({ sheet: SHEET, field: { type: 'string', enum: [...FIELD_KEYS, 'number', 'title'], description: 'Which word.' }, value: { type: 'string', maxLength: 120, description: 'What it says (empty clears it).' } }, ['sheet', 'field']),
      run: async (a) => {
        const s = sheetRef(a.sheet), value = String(a.value ?? ''), own = a.field === 'number' || a.field === 'title';
        const side = !own && value && (!s.titleBlock || s.titleBlock === 'strip');
        const next = own ? { ...s, [a.field]: value } : { ...s, fields: { ...s.fields, [a.field]: value }, ...(side ? { titleBlock: 'side' } : {}) };
        await commit('fill ' + a.field + ' on ' + (s.number || s.id), saveSheet(next));
        return { sheet: s.id, field: a.field, value, ...(side ? { note: 'This sheet now has the side title block, which shows these words.' } : {}) };
      },
    },
    {
      name: 'sheet_delete', group: 'edit', rollbackPreview: true, title: 'Delete sheet', outputs: ['removed'],
      description: 'Remove one of your own sheets. The views and the model are not touched. One undo step.',
      inputSchema: obj({ sheet: SHEET }, ['sheet']),
      run: async (a) => {
        const s = sheetRef(a.sheet);
        await commit('remove the sheet ' + (s.number || s.id), deleteSheet(s.id));
        return { removed: s.id };
      },
    },
  ];
  if (env.sheetsPdf && env.deliver) list.push({
    name: 'sheets_export_pdf', group: 'export', title: 'Export PDF', outputs: ['file', 'pages'],
    description: 'Your own sheets as one PDF, in the order given (default: every sheet of your own).',
    inputSchema: obj({ sheets: { type: 'array', maxItems: 200, items: { type: 'string', maxLength: 120 }, description: 'Sheets by id, number or title (default: all).' }, name: { type: 'string', maxLength: 120, description: 'File name (default: the model\'s name).' } }),
    run: async (a) => {
      const ids = a.sheets?.length ? [...new Set(a.sheets.map((x) => sheetRef(x).id))] : sheets().map((s) => s.id);
      if (!ids.length) throw new ToolError('not_found', 'There is no sheet of your own to export.', { next: ['Make one with sheet_add and place a view on it.'] });
      const r = await env.sheetsPdf(ids);
      if (!r?.bytes) throw new ToolError('failed', 'The sheets could not be drawn.');
      const stem = String(a.name || env.base?.() || 'sheets').replace(/\.(pdf|ifc)$/i, '').replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'sheets';
      await env.deliver(stem + '.pdf', r.bytes, 'application/pdf');
      return { file: stem + '.pdf', pages: r.sheets, bytes: r.bytes.length };
    },
  });
  return list;
}

/** The sheets still there of a list of ids (an add-on removing what its last run made). */
export function sheetsStill(ed, ids) {
  const have = new Set(readSheets(new ModelWriter(ed.W, ed.api, ed.mid)).map((s) => s.id));
  return ids.filter((id) => have.has(id));
}
