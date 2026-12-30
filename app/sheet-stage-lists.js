/* SPDX-License-Identifier: Apache-2.0 */
/**
 * sheet-stage-lists.js: the sheets each stage of a project should have (MW.1300). No DOM (tools/bimcraft-test/sheet-stage-lists-test.mjs runs it
 * in Node). Kept in property set CadCraft_SheetSets on the IfcProject, row StageLists (IfcText: JSON [{ stage, lines }]).
 *
 *   line  { title, discipline, kind: 'plan' | 'elevation' | 'section' | 'schedule' | 'other', pick?: sheet id }
 *   readyList(stage, { words, discipline }) → a short list of common sheet kinds to start from and edit (Concept, Permit, Construction; else empty).
 *        It is our own starting point, not what any authority asks.
 *   match(lines, stage, sheets, props) → [{ line, sheets: [sheet] }]: the picked sheet, else every sheet of this stage and discipline
 *        whose title holds the line's words. None = missing.
 *   toMake(matches, input) → [{ kind, title, discipline, views: [{ kind, ref }], empty }] : what Make adds (input: rsu-sheets.js setInput)
 *   makeOp({ stage, lines, sheets: [sheet spec without number], … }) → op: the sheets, their tags and the list in one undo step
 */
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { SETS_PSET } from './sheet-sets.js';
import { readSheets, writeSheet, readCallouts, writeCallout, writeNoteSet } from './views-model.js';
import { writeViewProps } from './view-schemes.js';

export const STAGE_ROW = 'StageLists';
// MW.1507: the drawn kinds (site … buildups) beside the four of MW.1300
export const KINDS = Object.freeze(['plan', 'elevation', 'section', 'schedule', 'site', 'roofplan', 'rcp', 'rooms', 'details', 'notes', 'bdata', 'buildups', 'other']);
export const MAX_STAGES = 20, MAX_LINES = 60;
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const fold = (v) => String(v ?? '').trim().toLowerCase();

export function cleanLine(l) {
  const title = text(l?.title, 120);
  if (!title) return null;
  const out = { title, discipline: text(l.discipline, 60), kind: KINDS.includes(l.kind) ? l.kind : 'other' };
  if (l.pick && /^sheet-\d+$/.test(l.pick)) out.pick = l.pick;
  if (out.kind === 'rooms') for (const k of ['on', 'off']) {   // rooms ticked or unticked against the default uses
    const list = (Array.isArray(l[k]) ? l[k] : []).filter((x) => typeof x === 'string' && x).slice(0, 200).map((x) => x.slice(0, 64));
    if (list.length) out[k] = list;
  }
  return out;
}
export function cleanStageLists(raw) {
  const out = [], seen = new Set();
  for (const x of Array.isArray(raw) ? raw : []) {
    const stage = text(x?.stage, 60);
    if (!stage || seen.has(fold(stage))) continue;
    seen.add(fold(stage));
    out.push({ stage, lines: (Array.isArray(x.lines) ? x.lines : []).map(cleanLine).filter(Boolean).slice(0, MAX_LINES) });
    if (out.length >= MAX_STAGES) break;
  }
  return out;
}
/** The stored lines of a stage, or null when the project has none for it (an emptied list is [], not null). */
export const linesOf = (lists, stage) => lists.find((x) => fold(x.stage) === fold(stage))?.lines || null;
export const withList = (lists, stage, lines) => cleanStageLists([{ stage, lines }, ...lists.filter((x) => fold(x.stage) !== fold(stage))]);

const READY = {
  concept: ['site', 'floor', 'elevations', 'sections'],
  permit: ['site', 'floor', 'roof', 'elevations', 'sections', 'notes', 'schedules', 'bdata', 'buildups'],
  construction: ['site', 'floor', 'roof', 'ceiling', 'elevations', 'sections', 'rooms', 'details', 'notes', 'schedules', 'bdata', 'buildups'],
};
export const READY_STAGES = Object.freeze(Object.keys(READY));
export const WORDS = Object.freeze({ site: 'Site plan', floor: 'Floor plans', roof: 'Roof plan', ceiling: 'Ceiling plans', elevations: 'Elevations', sections: 'Sections', rooms: 'Enlarged rooms', details: 'Details', notes: 'Notes', schedules: 'Schedules', bdata: 'Building data', buildups: 'Build-ups' });
const KIND_OF = { floor: 'plan', elevations: 'elevation', sections: 'section', schedules: 'schedule', site: 'site', roof: 'roofplan', ceiling: 'rcp', rooms: 'rooms', details: 'details', notes: 'notes', bdata: 'bdata', buildups: 'buildups' };
const SWAP = ['site', 'roof', 'ceiling', 'rooms', 'details', 'notes'];
/** MW.1507: a list saved before kept these six as 'other' (empty sheets). The known ones (by title) get their drawn kind; the rest stay. */
export function useDrawn(lines, words = WORDS) {
  return lines.map((l) => {
    const k = l.kind === 'other' && SWAP.find((x) => [fold(words[x]), fold(WORDS[x])].includes(fold(l.title)));
    return k ? { ...l, kind: KIND_OF[k] } : l;
  });
}
/** The rooms an enlarged-rooms line draws: those whose use or name says kitchen, bathroom, toilet or stair (`words`: more such words, in
 *  the person's language), with the line's own ticks on top. */
const ENLARGE = ['kitchen', 'bath', 'toilet', 'wc', 'shower', 'restroom', 'washroom', 'lavatory', 'stair'];
export function isEnlargedByDefault(room, words = []) {
  const have = tokens((room.use || '') + ' ' + (room.name || ''));
  return [...ENLARGE, ...words.map(fold).filter(Boolean)].some((w) => have.some((h) => (w === 'wc' ? h === w : h.startsWith(w))));
}
export const enlargedRooms = (line, rooms, words = []) => (rooms || []).filter((r) => !line.off?.includes(r.id) && (line.on?.includes(r.id) || isEnlargedByDefault(r, words)));
/** `discipline`: one discipline for every line (a set ruled to one discipline); else Architecture, and Site for the site plan. */
export function readyList(stage, { words = WORDS, discipline = '' } = {}) {
  return (READY[fold(stage)] || []).map((k) => ({ title: words[k] || WORDS[k], discipline: discipline || (k === 'site' ? 'Site' : 'Architecture'), kind: KIND_OF[k] || 'other' }));
}

// ------------------------------------------------------------------------------------------- there or missing
const tokens = (s) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const stem = (w) => (w.length > 2 ? w.replace(/s$/, '') : w);
/** Every word of `words` begins a word of `title` (an English plural "s" left off; other scripts may sit inside a word). */
export function holds(title, words) {
  const have = tokens(title), want = tokens(words).map(stem);
  return want.length > 0 && want.every((w) => have.some((h) => h.startsWith(w)) || (/[^\u0000-\u024f]/.test(w) && fold(title).includes(w)));
}
export function match(lines, stage, sheets, props = {}) {
  return lines.map((line) => {
    const picked = line.pick && sheets.find((s) => s.id === line.pick);
    if (picked) return { line, sheets: [picked] };
    return { line, sheets: sheets.filter((s) => {
      const p = props['sheet:' + s.id] || {};
      return fold(p.stage) === fold(stage) && (!line.discipline || fold(p.discipline) === fold(line.discipline)) && holds(s.title, line.title);
    }) };
  });
}

// ------------------------------------------------------------------------------------------- what Make adds
const chunk = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n));
/** The missing lines as sheets: a plan line one sheet per level, elevations and sections two views a sheet (as the drawing set), schedules
 *  on one sheet; MW.1507: the site and roof plans one each, a ceiling plan per level that has a ceiling, and rooms, details, building data
 *  and build-ups as `group` entries the caller spreads over as many sheets as they need; notes as a `notes` entry. A line the model has
 *  nothing for makes an empty sheet. */
export function toMake(matches, input = {}) {
  const out = [], done = new Set(), tables = matches.some((m) => m.line.kind === 'buildups');
  for (const { line, sheets } of matches) {
    if (sheets.length) continue;
    const key = line.kind + '|' + fold(line.title) + '|' + fold(line.discipline);
    if (done.has(key)) continue;
    done.add(key);
    const base = { line: line.title, discipline: line.discipline, kind: line.kind };
    const titled = (t) => (t && holds(t, line.title) ? t : t ? line.title + ' - ' + t : line.title);
    const grouped = (views, more = {}) => (views.length ? [{ title: line.title, views, group: true, ...more }] : []);
    const placed = (kind, list) => (list || []).map((x) => ({ kind, ref: x.ref }));
    let made = [];
    if (line.kind === 'plan') made = (input.plans || []).map((p) => ({ title: titled(p.title), views: [{ kind: 'plan', ref: p.ref }] }));
    else if (line.kind === 'elevation' || line.kind === 'section') {
      const list = (input[line.kind + 's'] || []).filter((e) => !e.placeOnly && e.view?.bounds);   // MW.1649: views of chosen elements stay on their own sheet
      const parts = chunk(list, 2);
      made = parts.map((c, i) => ({ title: parts.length > 1 ? line.title + ' ' + (i + 1) : line.title, views: c.map((e) => ({ kind: line.kind, ref: e.ref })) }));
    } else if (line.kind === 'schedule') {
      const list = (input.schedules || []).filter((s) => !s.placeOnly && !(tables && String(s.ref).startsWith('f06-assemblies:')) && (s.document || s.rows?.length));
      if (list.length) made = [{ title: line.title, views: placed('schedule', list) }];
    } else if (line.kind === 'site' || line.kind === 'roofplan') {
      const list = (line.kind === 'site' ? input.sites : input.roofplans) || [];
      made = list.map((x, i) => ({ title: list.length > 1 ? line.title + ' ' + (i + 1) : line.title, views: placed(line.kind, [x]) }));
    } else if (line.kind === 'rcp') {
      made = (input.rcps || []).filter((p) => input.ceilingLevels?.includes(p.ref)).map((p) => ({ title: titled(p.title), views: [{ kind: 'rcp', ref: p.ref }] }));
    } else if (line.kind === 'rooms') {
      const rooms = enlargedRooms(line, input.rooms, input.roomWords);
      made = grouped(rooms.map((r) => ({ kind: 'callout', ref: 'room:' + r.id })), { rooms });
    } else if (line.kind === 'details') {
      made = [...grouped(placed('buildup', input.buildups)), ...grouped(placed('drafting', input.draftings))];
    } else if (line.kind === 'notes') made = [{ title: line.title, views: [], notes: true }];
    else if (line.kind === 'bdata') made = grouped(placed('schedule', (input.schedules || []).filter((s) => String(s.ref).startsWith('bdata-'))));
    else if (line.kind === 'buildups') made = grouped(placed('schedule', (input.schedules || []).filter((s) => /^(f06-assemblies:|buildup-)/.test(String(s.ref)))));
    if (!made.length) made = [{ title: line.title, views: [], empty: true }];
    out.push(...made.map((m) => ({ ...base, empty: false, ...m })));
  }
  return out;
}
const SERIES = { plan: 1, roofplan: 1, rcp: 1, site: 1, elevation: 2, section: 3, schedule: 4, bdata: 4, buildups: 4, other: 5 };
/** The next free number of a kind's series (A-101…, A-201…, A-501…, as the drawing set and a new sheet number). Never one in `taken`. */
export function nextNumber(kind, taken) {
  const have = new Set([...taken].map(fold));
  let n = (SERIES[kind] || 5) * 100 + 1;
  while (have.has('a-' + n)) n++;
  return 'A-' + n;
}

// ------------------------------------------------------------------------------------------- the project
export function readStageLists(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, SETS_PSET);
  try { return cleanStageLists(JSON.parse(String(ps?.[STAGE_ROW] || '[]'))); } catch (e) { return []; }
}
const writeLists = (w, lists) => w.upsertPset(project(w), SETS_PSET, [[STAGE_ROW, 'IFCTEXT', JSON.stringify(cleanStageLists(lists))]]);
export const saveStageListsOp = (lists) => op((w) => { writeLists(w, lists); return { id: project(w), ids: [] }; });
/** MW.1507: an enlarged plan of a room: its box with this much around it (as the assistant's callout_add). */
export const ROOM_MARGIN = 500, ROOM_SCALE = { mm: 20, ftin: 24 };
export const roomCrop = (box) => [box[0] - ROOM_MARGIN, box[1] - ROOM_MARGIN, box[2] + ROOM_MARGIN, box[3] + ROOM_MARGIN];
/** The callout of a room: the one already there (same level, same frame or the room's name), else a new one. → its id */
function calloutOfRoom(w, room, scale) {
  const have = readCallouts(w), crop = roomCrop(room.box), parent = 'plan:' + room.level;
  const same = have.find((c) => c.parent === parent && c.crop.every((v, i) => Math.abs(v - crop[i]) < 2)) || have.find((c) => c.parent === parent && fold(c.name) === fold(room.name));
  if (same) return same.id;
  let name = room.name, n = 2;
  while (have.some((c) => c.name === name)) name = room.name + ' ' + n++;
  return writeCallout(w, { name, parent, crop, scale }).callout;
}
/** Make: each sheet (toMake's, with `views` already placed) gets the next number of its kind and the stage and discipline tags; the list is
 *  kept too. MW.1507: a view 'room:<id>' becomes that room's callout (`rooms` of the sheet), a `newNotes` sheet's note set 'new' is made
 *  first, `ownNotes` are written. One undo step. `numbersUsed`: numbers to leave alone beyond the project's sheets. */
export function makeOp({ stage, lists, sheets, paper = '', numbersUsed = [], roomScale = ROOM_SCALE.mm, legend = false }) {   // MW.1609: legend = each sheet with views gets one (symbols, lines, hatches)
  return op((w) => {
    const taken = [...readSheets(w).map((s) => s.number), ...numbersUsed], made = [];
    let newSet = '';
    for (const s of sheets) {
      const number = nextNumber(s.kind, taken);
      taken.push(number);
      const views = (s.views || []).map((v) => {
        const room = v.kind === 'callout' && s.rooms?.find((r) => 'room:' + r.id === v.ref);
        return room ? { ...v, ref: calloutOfRoom(w, room, roomScale) } : v;
      });
      let ownNotes = s.ownNotes;
      if (ownNotes?.some((p) => p.set === 'new')) {
        newSet ||= writeNoteSet(w, { name: s.newNotes, text: '' });
        ownNotes = ownNotes.map((p) => (p.set === 'new' ? { ...p, set: newSet } : p));
      }
      const id = writeSheet(w, { number, title: s.title, paper, views, ...(ownNotes?.length ? { ownNotes } : {}), ...(legend && views.length ? { symbolLegend: { lines: true, fills: true } } : {}) });
      writeViewProps(w, ['sheet:' + id], { stage, discipline: s.discipline });
      made.push(id);
    }
    writeLists(w, lists);
    return { id: project(w), ids: [], sheets: made };
  });
}
