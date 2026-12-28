/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: tool names, descriptions and results are read by the assistant program and by add-ons, not shown to the person (AGENTS-SPEC §5). */
/**
 * sheet-tools.js — plan views and your own sheets as tools (MW.969): what the Views and Sheets dialogs commit, one undo step
 * each, for assistants (agents.js registers them in the window) and add-ons (api.app, addons/bimcraft-api-app.js). DOM-free.
 *
 *   plan_view_set      edit    the scale of a level's floor plan (and its cut height) → { view: 'plan:<level GlobalId>' }
 *   sheet_list         read    your own sheets: id, number, title, paper, views, fields
 *   sheet_add          edit    a new sheet (number, title, paper, title block) → { sheet: its id }
 *   sheet_view_place   edit    a plan, ceiling plan, elevation, section, drafting view or schedule placed on a sheet
 *   sheet_legend       edit    a sheet's legend: symbols, lines, hatches                                 (MW.1609)
 *   sheet_view_remove  edit    a view taken off a sheet (the view and the sheet stay)                       (MW.1292)
 *   sheet_paper_set    edit    a sheet's paper and which way it lies; names the views then outside it      (MW.1292)
 *   section_add        edit    a section line through a wall, door, window, column or room → section:<GlobalId>
 *   callout_add        edit    an enlarged plan of one room → callout:<id>
 *   sheet_for_elements edit    a sheet of the chosen elements alone: plan, elevations, section, angled view, parts list (MW.1649)
 *   sheet_field_set    edit    one title block word of a sheet (a sheet with the plain strip gets the side block, which shows it)
 *   sheet_delete       edit    remove one of your own sheets
 *   sheets_content_check read  the drawings checked against the model: each finding with the fix named (MW.1790)
 *   sheets_content_fix edit    apply one finding's fix, one undo step                                   (MW.1790)
 *   sheets_export_pdf  export  sheets as one PDF (only when the host can draw them: env.sheetsPdf)
 *
 *   env = { ed(), apply(label, op) → op result, sheetFacts?(sheet) → { area, views: [{ i, box }], schedules: [{ key, title }] }, sheetsPdf?(ids) → { bytes, sheets }, deliver?(name, bytes, mime), base?() }
 * Each tool's `outputs` names the fields of its answer an add-on may wire on (the visual script's ports).
 */
import { ToolError } from './host.js';
import { ModelWriter } from './model-write.js';
import { levelRef } from './agents.js';
import { readSheets, saveSheet, deleteSheet, setPlanView, parseViewKey, saveCallout, readCallouts } from './views-model.js';
import { readSectionLines, placeSectionLine, PAPERS, baseKey, portraitKey, isPortrait } from './res-sheets.js';
import { offArea } from './sheet-sets.js';
import { checkAll } from './sheet-content-check.js';   // MW.1790
import { readCheck, fixOp } from './sheet-content-read.js';
import { t } from './i18n.js';
import { readDraftingViews } from './drafting-views.js';
import { snapshotModel, loopsOf } from './model-ops.js';
import { roomInputs } from './finishes-model.js';
import { readColumns } from './model-columns.js';
import { makeElementSheet, PARTS } from './element-sheet.js';   // MW.1649

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const SHEET = { type: 'string', minLength: 1, maxLength: 120, description: 'A sheet: its id (sheet-1), number (A-101) or title.' };
const PAPER_IDS = ['letter', 'tabloid', 'a4', 'a3', 'a2', 'a1', 'a0', 'ansic', 'ansid', 'ansie', 'archc', 'archd', 'arche'];
const SIDES = ['north', 'south', 'east', 'west'];
const PAPER_UPPER = ['A0', 'A1', 'A2', 'A3', 'A4'];
const VIEW_KINDS_TEXT = 'A view is plan:<level>, rcp:<level>, callout:<id>, elevation:north, section:<GlobalId>, drafting:<id or name>, schedule:<key>, site:<the site\'s GlobalId>, roofplan:project or buildup:<wall|floor|roof|ceiling>:<type key>.';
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
    const bad = (why) => { throw new ToolError('not_found', why, { next: [VIEW_KINDS_TEXT] }); };
    if (kind === 'view3d' || kind === '3d') return bad('A 3D view is not placed by this tool: it needs a picture box that a person sizes in the sheet editor.');
    if (kind === 'unrolled') return bad('An unrolled wall view is not placed by this tool: place it in the sheet editor.');
    if (kind === 'drafting') { const all = readDraftingViews(W()), d = all.find((x) => x.id === ref) || all.find((x) => x.name === ref); return d ? { kind, ref: d.id } : bad('No drafting view "' + ref + '".' + (all.length ? ' There are: ' + all.map((x) => 'drafting:' + x.id + ' (' + x.name + ')').join(', ') + '.' : ' The model has none.')); }
    if (kind === 'plan' || kind === 'rcp') return { kind, ref: levelRef(E(), ref).guid };
    if (kind === 'elevation') return SIDES.includes(ref) ? { kind, ref } : bad('No elevation "' + ref + '": north, south, east or west.');
    if (kind === 'section') { const s = readSectionLines(W()).find((x) => x.guid === ref || x.name === ref); return s ? { kind, ref: s.guid } : bad('No section "' + ref + '".'); }
    if (kind === 'callout' && parseViewKey(k)) return { kind, ref };
    if (kind === 'schedule' && ref) return { kind, ref };
    if ((kind === 'site' || kind === 'buildup' || kind === 'roofplan') && ref) return { kind, ref };   // MW.1507 (buildup refs hold a colon: split at the first)
    return bad('"' + k + '" is not a view.');
  };
  /** The op of one tool call, its refusals said as sentences. */
  const commit = async (label, theOp) => {
    try { return await env.apply(label, theOp); }
    catch (e) { throw new ToolError('failed', 'Not done, and nothing changed: ' + String(e?.key || e?.message || e) + '.'); }
  };
  const size = (paper) => PAPERS[paper] || PAPERS.a3;
  const facts = async (sheet) => (env.sheetFacts ? (await env.sheetFacts(sheet)) || null : null);
  const keyOf = (v) => v.kind + ':' + v.ref;
  /** The keys of the views that reach past the sheet's drawing area (inside the border and title block). */
  const outsideOf = (sheet, f) => [...new Set(f.views.filter((v) => offArea(v.box, f.area)).map((v) => keyOf(sheet.views[v.i])))];

  // ---- what the section and callout tools find an element by
  const roomsOf = (snap) => {
    const ed = E(), memo = new Map();
    return roomInputs(snap, (id) => { if (!memo.has(id)) { let L = null; try { L = loopsOf(ed, id); } catch (e) { L = null; } memo.set(id, L); } return memo.get(id); })
      .map((r) => {
        const sp = (snap.derived?.spaces || []).find((x) => x.guid === r.key), pts = r.edges.flatMap((e) => [e.a, e.b]);
        return { guid: r.key, name: r.name, number: r.number, storey: sp?.storey, box: [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))] };
      });
  };
  const roomRef = (snap, ref) => {
    const rooms = roomsOf(snap), q = String(ref ?? '').trim(), lc = q.toLowerCase();
    const byGuid = rooms.find((r) => r.guid === q);
    const hits = byGuid ? [byGuid] : rooms.filter((r) => String(r.number).toLowerCase() === lc || String(r.name).toLowerCase() === lc);
    if (hits.length === 1) return hits[0];
    const say = (l) => l.slice(0, 40).map((r) => [r.number, r.name].filter(Boolean).join(' ') + ' (' + r.guid + ')').join(', ');
    if (hits.length) throw new ToolError('not_found', 'More than one room is "' + q + '": ' + say(hits) + '.', { next: ['Give its GlobalId.'] });
    throw new ToolError('not_found', 'No room "' + q + '".' + (rooms.length ? ' The rooms are: ' + say(rooms) + '.' : ' The model has no rooms with a name yet.'), { next: ['Rooms are made and named in the plan.'] });
  };
  /** An element → { storey, at: [x, y] in the level's plan (mm), across?: unit vector of a wall it stands in }. */
  const elementAt = (snap, ref) => {
    const q = String(ref ?? '').trim();
    const along = (wl) => { const L = Math.hypot(wl.b[0] - wl.a[0], wl.b[1] - wl.a[1]) || 1; return [(wl.b[0] - wl.a[0]) / L, (wl.b[1] - wl.a[1]) / L, L]; };
    const wall = snap.walls.find((x) => x.guid === q);
    if (wall) { const [ux, uy] = along(wall); return { storey: wall.storey, at: [(wall.a[0] + wall.b[0]) / 2, (wall.a[1] + wall.b[1]) / 2], across: [-uy, ux] }; }
    const o = snap.openings.find((x) => x.guid === q), host = o && snap.walls.find((x) => x.id === o.wall);
    if (host) { const [ux, uy] = along(host), d = o.offset + o.width / 2; return { storey: host.storey, at: [host.a[0] + ux * d, host.a[1] + uy * d], across: [-uy, ux] }; }
    const col = readColumns(W()).find((x) => x.guid === q);
    if (col) return { storey: col.storey, at: col.at };
    const room = roomsOf(snap).find((x) => x.guid === q);
    if (room) return { storey: room.storey, at: [(room.box[0] + room.box[2]) / 2, (room.box[1] + room.box[3]) / 2] };
    throw new ToolError('not_found', 'No wall, door, window, column or room with the GlobalId "' + q + '".', { next: ['Give the GlobalId of one of these.'] });
  };

  // ---- MW.1790: the drawings checked against the model
  const findingsOf = (ids) => checkAll(readCheck(E(), ids ? { sheets: ids } : {}));
  const fixWords = (f) => (f.fix ? t('shs.check.fix.' + f.fix.kind) : f.rule === 'room-unnamed' ? 'Name and number the room in the plan' : f.rule === 'hidden-one' ? 'Show the elements in the view' : '');
  const say = (f) => ({ id: f.id, rule: f.rule, sheet: f.number, view: f.view, level: f.level, text: t(f.key, f.params), fix: fixWords(f), canFix: !!f.fix && f.fix.kind !== 'place', elements: f.about });

  const list = [
    {
      name: 'sheets_content_check', group: 'read', untrusted: true, title: 'Check the drawings', outputs: ['findings', 'count'],
      description: 'Check what your own sheets show against the model: views marked but on no sheet, doors and windows with no tag, tags and dimensions left behind, rooms without a name or number, elements hidden one by one (a note), placed scales that differ from the view\'s. Each finding has an id and names its fix. It judges from data: view range, phases, design options and lost ends of plan dimensions are not judged.',
      inputSchema: obj({ sheets: { type: 'array', items: { type: 'string', maxLength: 120 }, maxItems: 500, description: 'Sheets by number, title or id (default: all).' } }),
      run: async (a) => {
        const ids = a.sheets?.length ? a.sheets.map((x) => sheetRef(x).id) : null;
        const found = findingsOf(ids).map(say);
        return { findings: found, count: found.length };
      },
    },
    {
      name: 'sheets_content_fix', group: 'edit', rollbackPreview: true, title: 'Fix a drawing finding', outputs: ['fixed'],
      description: 'Apply the fix of one finding of sheets_content_check (its id). One undo step. A view that is on no sheet is not placed by this tool: use sheet_view_place.',
      inputSchema: obj({ finding: { type: 'string', minLength: 3, maxLength: 400 } }, ['finding']),
      run: async (a) => {
        const f = findingsOf(null).find((x) => x.id === a.finding);
        if (!f) throw new ToolError('not_found', 'No finding with this id: it may be fixed already.', { next: ['Call sheets_content_check again.'] });
        if (!f.fix || f.fix.kind === 'place') throw new ToolError('failed', 'Not done: this finding has no fix a tool applies. ' + (f.fix ? 'Place the view with sheet_view_place (' + f.fix.target + ').' : fixWords(f) + '.'));
        const theOp = fixOp(E(), f.fix);
        if (!theOp) throw new ToolError('failed', 'Not done, and nothing changed: there is nothing left for this fix to do.');
        await commit(fixWords(f), theOp);
        return { fixed: f.id };
      },
    },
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
      inputSchema: obj({ sheet: SHEET, view: { type: 'string', minLength: 3, maxLength: 160, description: 'plan:<level name or GlobalId>, rcp:…, callout:<id>, elevation:north, section:<GlobalId>, drafting:<id or name>, schedule:<key> (plan_view_set returns a plan\'s).' }, x: { type: 'number', minimum: 0, maximum: 2000 }, y: { type: 'number', minimum: 0, maximum: 2000 }, ratio: { type: 'number', minimum: 0, maximum: 10000 } }, ['sheet', 'view']),
      run: async (a) => {
        const s = sheetRef(a.sheet), v = viewRef(a.view), [PW, PH] = size(s.paper);
        if (v.kind === 'schedule') {
          const f = await facts({ ...s, views: [] });
          if (f && !f.schedules.some((x) => x.key === v.ref)) throw new ToolError('not_found', 'No schedule "' + v.ref + '" can be placed. ' + (f.schedules.length ? 'The model has: ' + f.schedules.map((x) => 'schedule:' + x.key).join(', ') + '.' : 'The model has no schedule with rows yet.'), { next: ['Use one of these keys.'] });
        }
        const view = { kind: v.kind, ref: v.ref, x: a.x === undefined ? PW / 2 : a.x, y: a.y === undefined ? PH / 2 : a.y, ratio: a.ratio || 0 };
        const rest = s.views.filter((p) => !(p.kind === v.kind && p.ref === v.ref));
        await commit('place a view on ' + (s.number || s.id), saveSheet({ ...s, views: [...rest, view] }));
        const f = v.kind === 'drafting' ? await facts({ ...s, views: [view] }) : null;
        return { sheet: s.id, view: v.kind + ':' + v.ref, views: rest.length + 1, ...(f && !f.views.length ? { note: 'This view has nothing drawn yet, so the sheet shows nothing of it until something is drawn in it.' } : {}) };
      },
    },
    {
      name: 'sheet_legend', group: 'edit', rollbackPreview: true, title: 'Sheet legend', outputs: ['sheet'],   // MW.1609
      description: 'The legend of a sheet: it lists the symbols of the views on the sheet and, unless switched off, the line styles and the fills and hatch patterns they draw. It stands in the right-hand column, or at x, y (its top left, sheet mm). remove takes it off. One undo step.',
      inputSchema: obj({ sheet: SHEET, lines: { type: 'boolean', description: 'List the line styles (default true).' }, hatches: { type: 'boolean', description: 'List the fills and hatch patterns (default true).' }, columns: { type: 'number', minimum: 1, maximum: 6, description: 'Number of columns (default: as many as the height needs).' }, x: { type: 'number', minimum: 0, maximum: 2000 }, y: { type: 'number', minimum: 0, maximum: 2000 }, remove: { type: 'boolean', description: 'Take the legend off the sheet.' } }, ['sheet']),
      run: async (a) => {
        const s = sheetRef(a.sheet), { symbolLegend: had, ...rest } = s;
        const legend = a.remove ? null : { ...(a.x !== undefined && a.y !== undefined ? { x: a.x, y: a.y } : had?.x !== undefined ? { x: had.x, y: had.y } : {}), ...((a.lines ?? (had ? had.lines : true)) ? { lines: true } : {}), ...((a.hatches ?? (had ? had.fills : true)) ? { fills: true } : {}), ...(a.columns ? { columns: Math.round(a.columns) } : had?.columns ? { columns: had.columns } : {}) };
        await commit((a.remove ? 'take the legend off ' : 'set the legend of ') + (s.number || s.id), saveSheet({ ...rest, ...(legend ? { symbolLegend: legend } : {}) }));
        return { sheet: s.id, legend };
      },
    },
    {
      name: 'sheet_view_remove', group: 'edit', rollbackPreview: true, title: 'Take view off sheet', outputs: ['sheet'],
      description: 'Take one view off a sheet. The sheet, the view itself and the model stay. When the same view is on the sheet more than once, index says which (1 is the first). One undo step.',
      inputSchema: obj({ sheet: SHEET, view: { type: 'string', minLength: 3, maxLength: 160, description: 'The view\'s key as sheet_list gives it (a level or drafting view may be given by name).' }, index: { type: 'number', minimum: 1, maximum: 100, description: 'Which copy, when it is on the sheet more than once.' } }, ['sheet', 'view']),
      run: async (a) => {
        const s = sheetRef(a.sheet);
        let key = String(a.view).trim();
        // a view that has since gone from the model is still on the sheet by its key, and can be taken off
        if (!s.views.some((p) => keyOf(p) === key)) { try { key = keyOf(viewRef(key)); } catch (e) { /* said below */ } }
        const hits = s.views.map((p, i) => (keyOf(p) === key ? i : -1)).filter((i) => i >= 0);
        if (!hits.length) throw new ToolError('not_found', 'The view "' + a.view + '" is not on the sheet ' + (s.number || s.id) + '.', { next: [s.views.length ? 'On it: ' + s.views.map(keyOf).join(', ') + '.' : 'The sheet has no views.'] });
        if (hits.length > 1 && a.index === undefined) throw new ToolError('failed', 'Not done: the view is on this sheet ' + hits.length + ' times; give index 1 to ' + hits.length + '.');
        const at = hits[(a.index === undefined ? 1 : Math.round(a.index)) - 1];
        if (at === undefined) throw new ToolError('not_found', 'The view is on this sheet ' + hits.length + ' time(s), not ' + a.index + '.');
        // a mark names its view by its place in the list: the marks of the view go with it, the others keep theirs
        const marks = (s.marks || []).filter((m) => m.type === 'revtable' || m.view !== at).map((m) => (m.view > at ? { ...m, view: m.view - 1 } : m));
        await commit('take a view off ' + (s.number || s.id), saveSheet({ ...s, views: s.views.filter((_, i) => i !== at), ...(s.marks ? { marks } : {}) }));
        return { sheet: s.id, view: key, views: s.views.length - 1 };
      },
    },
    {
      name: 'sheet_paper_set', group: 'edit', rollbackPreview: true, title: 'Change sheet paper', outputs: ['sheet', 'paper', 'outside'],
      description: 'Change the paper of a sheet and which way it lies. Views are not moved or scaled by hand: the answer lists under "outside" the views that now reach past the drawing area, so they can be moved with sheet_view_place. One undo step.',
      inputSchema: obj({ sheet: SHEET, paper: { type: 'string', enum: [...PAPER_IDS, ...PAPER_UPPER], description: 'Paper.' }, turn: { type: 'string', enum: ['landscape', 'portrait'], description: 'Which way the paper lies (default: as it is).' } }, ['sheet', 'paper']),
      run: async (a) => {
        const s = sheetRef(a.sheet), id = String(a.paper).toLowerCase(), tall = a.turn ? a.turn === 'portrait' : isPortrait(s.paper);
        const next = { ...s, paper: tall ? portraitKey(id) : baseKey(id) };
        await commit('change the paper of ' + (s.number || s.id), saveSheet(next));
        const f = await facts(next);
        return { sheet: s.id, paper: id, turn: tall ? 'portrait' : 'landscape', ...(f ? { outside: outsideOf(next, f) } : { note: 'Whether the views are inside the paper could not be checked here.' }) };
      },
    },
    {
      name: 'section_add', group: 'edit', rollbackPreview: true, untrusted: true, title: 'Section through element', outputs: ['view'],
      description: 'A section through a wall, door, window, column or room: a section line on its level, through its middle and across the whole level. Through a wall, door or window it cuts across the wall; else it runs east to west unless direction says otherwise. Returns the view\'s key, which sheet_view_place takes. One undo step.',
      inputSchema: obj({ element: { type: 'string', minLength: 1, maxLength: 120, description: 'GlobalId of the wall, door, window, column or room.' }, direction: { type: 'string', enum: ['east-west', 'north-south'], description: 'Which way the line runs (default: across the wall; east-west for a column or room).' }, look: { type: 'string', enum: ['left', 'right'], description: 'Which side of the line is seen (default left).' }, name: { type: 'string', maxLength: 40, description: 'Section name (default: the next free letter).' } }, ['element']),
      run: async (a) => {
        const snap = snapshotModel(E()), e = elementAt(snap, a.element), lv = snap.levels.find((l) => l.id === e.storey);
        if (!lv) throw new ToolError('not_found', 'The element stands on no level.');
        const u = a.direction === 'east-west' ? [1, 0] : a.direction === 'north-south' ? [0, 1] : e.across || [1, 0];
        // as far each way as the level's walls go, and 1 m more
        const pts = snap.walls.filter((w) => w.storey === e.storey).flatMap((w) => [w.a, w.b]), t = [0, ...pts.map((p) => (p[0] - e.at[0]) * u[0] + (p[1] - e.at[1]) * u[1])];
        const at = (d) => [e.at[0] + u[0] * d, e.at[1] + u[1] * d];
        const have = new Set(readSectionLines(W()).map((x) => x.guid)), name = String(a.name || '').trim();
        await commit('place a section line', placeSectionLine({ level: lv.guid, a: at(Math.min(...t) - 1000), b: at(Math.max(...t) + 1000), look: a.look || 'left', ...(name ? { name } : {}) }));
        const made = readSectionLines(W()).find((x) => !have.has(x.guid));
        return { view: 'section:' + made.guid, name: made.name, level: lv.name };
      },
    },
    {
      name: 'sheet_for_elements', group: 'edit', rollbackPreview: true, untrusted: true, title: 'Sheet for chosen elements', outputs: ['sheet', 'number', 'views'],
      description: 'Make a new sheet that shows only the chosen elements: a plan, a front and a side elevation, a section, an angled line view, overall dimensions and a parts list. Doors and windows come with their wall. Nothing else of the building is drawn. One undo step.',
      inputSchema: obj({ ids: { type: 'array', minItems: 1, maxItems: 200, items: { type: 'string', minLength: 1, maxLength: 64 }, description: 'GlobalIds of the elements.' }, paper: { type: 'string', enum: [...PAPER_IDS, ...PAPER_UPPER], description: 'Paper (default tabloid).' }, scale: { type: 'number', minimum: 1, maximum: 1000, description: 'Scale 1:n of every view (default: the largest that fits).' }, title: { type: 'string', maxLength: 120, description: 'Sheet title (default: from the elements).' }, parts: { type: 'array', items: { type: 'string', enum: [...PARTS] }, description: 'Which to include (default: all).' } }, ['ids']),
      run: async (a) => {
        E();
        const spec = env.elementSheet?.(a.ids);
        if (!spec) throw new ToolError('not_supported', 'The elements cannot be drawn here: the model is not shown in a window.');
        const title = String(a.title || '').trim() || spec.title;
        const parts = a.parts ? Object.fromEntries(PARTS.map((p) => [p, a.parts.includes(p)])) : undefined;
        let made;
        try {
          made = await commit('make a sheet of chosen elements', makeElementSheet({ ...spec, title, planName: spec.planName(title), paper: a.paper ? String(a.paper).toLowerCase() : 'tabloid', scale: a.scale || 0, ...(parts ? { parts } : {}) }));
        } catch (e) {
          if (e.key === 'model.err.es.none') throw new ToolError('not_found', 'None of those GlobalIds is in the model.');
          if (e.key === 'model.err.es.shape') throw new ToolError('not_found', 'The chosen elements have no shape to draw.');
          throw e;
        }
        const s = sheets().find((x) => x.id === made.sheet);
        return { sheet: made.sheet, number: s?.number || '', views: (s?.views || []).map((v) => v.kind + ':' + v.ref) };
      },
    },
    {
      name: 'callout_add', group: 'edit', rollbackPreview: true, untrusted: true, title: 'Enlarged plan of a room', outputs: ['view'],
      description: 'An enlarged plan of one room: a callout of its level\'s floor plan cut to the room and a margin around it. Returns the view\'s key, which sheet_view_place takes. One undo step.',
      inputSchema: obj({ room: { type: 'string', minLength: 1, maxLength: 120, description: 'The room: its GlobalId, number or name.' }, name: { type: 'string', maxLength: 80, description: 'View name (default: the room\'s).' }, scale: { type: 'number', minimum: 0, maximum: 10000, description: '1:scale (default 50; 0 = fit).' }, margin: { type: 'number', minimum: 0, maximum: 10000, description: 'Around the room, mm (default 500).' } }, ['room']),
      run: async (a) => {
        const snap = snapshotModel(E()), r = roomRef(snap, a.room), lv = snap.levels.find((l) => l.id === r.storey), m = a.margin === undefined ? 500 : a.margin;
        const have = new Set(readCallouts(W()).map((c) => c.name));
        const stem = String(a.name || r.name || r.number || 'Room').trim();
        let name = stem, n = 2; while (have.has(name)) name = stem + ' ' + n++;
        const out = await commit('make an enlarged plan of a room', saveCallout({ name, parent: 'plan:' + lv.guid, crop: [r.box[0] - m, r.box[1] - m, r.box[2] + m, r.box[3] + m], scale: a.scale === undefined ? 50 : a.scale }));
        return { view: 'callout:' + out.callout, name, level: lv.name };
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
