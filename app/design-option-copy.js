/* SPDX-License-Identifier: Apache-2.0 */
/**
 * design-option-copy.js: DUPLICATE OPTION (0.14 MW.286). A new option in the same set holding a copy of everything the source option
 * holds, at the same place, as ONE undo step. No DOM: node bin/test-bimcraft.mjs --designoptions runs it. Its own file because it uses
 * the paste (drawn-clip.js), which imports model-ops.js, which imports design-options.js.
 *
 *   duplicateOption(set, source, name) -> op; result { copied (elements in the new option), left: [{ cls, n }] (not copied) }
 *
 * Nothing here copies an element by itself: drawn walls (with their doors, windows, niches and wall openings), columns, beams, floors and
 * ceilings go through the drawn paste (drawn-clip.js), placed library items and elements of other programs through the element paste
 * (ifc-elements.js), tags / notes / dimensions / detail lines through the writers a duplicated view uses. Every copy has a new GlobalId.
 */
import { op } from './model-ops.js';
import { ids, val } from './ifc-util.js';
import { collectDrawn, pasteDrawnIn } from './drawn-clip.js';
import { readWalls, wallShapeHooks } from './model-walls.js';
import { readOpenings, readNiches } from './model-openings.js';
import { readDerived, storeyLoops } from './model-slabs.js';
import { loopAt } from './model-rooms.js';
import { readColumns } from './model-columns.js';
import { readBeams } from './model-beams.js';
import { IfcElements } from './ifc-elements.js';
import { mergeJournal, NUMBER_PSET } from './element-numbers.js';
import { readPlanAnnos, savePlanAnnoIn } from './plan-annos.js';
import { readWallDimensions, saveWallDimensionIn } from './wall-dimensions.js';
import { readDrafting, xformDraftingIn } from './drafting.js';
import { MEMBER_PSET, SETS_PSET, LIMITS, rawSets, membership, clean, isTypeLine } from './design-option-read.js';

const refuse = (key, fill) => { throw Object.assign(new Error(key), { key, fill }); };
const FRAME = /^IFC(PROJECT|SITE|BUILDING|BUILDINGSTOREY|SPACE)$/i;
const PLACED_PSET = 'CadCraft_Placement';
const IDENTITY = { pt: (q) => q, k: 1 };

/** The source's name with a number: the first of "Name 2", "Name 3" … that the set does not use. */
export function copyName(options, source) {
  for (let i = 2; ; i++) { const n = clean(source.slice(0, LIMITS.name - 4) + ' ' + i); if (!options.includes(n)) return n; }
}

export function duplicateOption(set, source, name) {
  const n = clean(name);
  return op((w) => {
    const s = rawSets(w).get(set);
    if (!s) refuse('model.err.do.noset');
    if (!s.options.includes(source)) refuse('model.err.do.nooption');
    if (!n) refuse('model.err.do.name');
    if (s.options.includes(n)) refuse('model.err.do.dup');
    if (s.options.length >= LIMITS.options) refuse('model.err.do.maxoptions', { n: LIMITS.options });
    const members = new Map();   // GlobalId -> element id of the source option
    for (const [id, m] of membership(w)) if (m.set === set && m.option === source && m.guid) members.set(m.guid, id);
    if (members.size > LIMITS.copy) refuse('model.err.do.toomany', { n: members.size, max: LIMITS.copy });
    const project = ids(w.api, w.mid, 'IFCPROJECT')[0];
    w.upsertPset(project, SETS_PSET, [[set, 'IFCTEXT', JSON.stringify({ options: [...s.options, n], primary: s.primary })]]);
    if (!members.size) return { id: project, ids: [], copied: 0, left: [] };

    const map = new Map();       // source GlobalId -> copy GlobalId
    const done = new Set();      // source GlobalIds that need nothing more: copied, or part of something that was
    const skipped = new Map();   // class or kind -> how many could not be copied
    const made = [];             // GlobalIds handed out by this run
    const handOut = w.guid;
    w.guid = () => { const g = handOut(); made.push(val(g)); return g; };
    const miss = (cls, k = 1) => skipped.set(cls, (skipped.get(cls) || 0) + k);
    const markCopy = (id) => { w.upsertPset(id, MEMBER_PSET, [['Set', 'IFCLABEL', set], ['Option', 'IFCLABEL', n]]); };
    const classOf = (id) => String(w.api.GetLine(w.mid, id, false)?.constructor?.name || '');

    // ---- drawn elements: the drawn paste, in place
    const walls = readWalls(w), openings = readOpenings(w, null, walls), D = readDerived(w), hooks = wallShapeHooks();
    const myWalls = walls.filter((x) => members.has(x.guid)), wallGuids = new Set(myWalls.map((x) => x.guid));
    const wallOpenings = hooks?.openings && myWalls.length ? hooks.openings(w, myWalls).filter((o) => wallGuids.has(o.wallGuid)) : [];
    const lintels = new Set(wallOpenings.map((o) => o.lintel?.guid).filter(Boolean));
    const mine = (list) => list.map((x) => x.guid).filter((g) => members.has(g) && !lintels.has(g));
    const hosted = openings.filter((o) => wallGuids.has(o.wallGuid));
    const data = collectDrawn(w, {
      walls: [...wallGuids], openings: mine(openings), columns: mine(readColumns(w)), beams: mine(readBeams(w)), floors: mine(D.floors), ceilings: mine(D.ceilings),
    });
    if (data) {
      // a floor or ceiling keeps the outline its source has now: rooms follow primary options only, so a copy cannot follow its own walls
      const loops = new Map();
      for (const [rows, list] of [[data.floors, D.floors], [data.ceilings, D.ceilings]]) for (const row of rows) {
        const x = list.find((y) => y.guid === row.guid);
        if (!x || x.mode === 'outline') continue;
        if (!loops.has(x.storey)) loops.set(x.storey, storeyLoops(w, x.storey, { [set]: source }));
        const L = loops.get(x.storey), loop = x.held || loopAt(x.mode === 'building' ? L.outlines : L.rooms, x.seed);
        if (loop) row.loop = { poly: loop.poly, holes: loop.holes || [], area: loop.area, perimeter: loop.perimeter };
      }
      let report;
      const onMade = (guid, id, from) => { if (from) { map.set(from, guid); done.add(from); } markCopy(id); };
      try {
        report = pasteDrawnIn(w, data, { mode: 'place', sameModel: true, inPlace: true, onMade, replaces: new Set(hosted.concat(openings.filter((o) => members.has(o.guid))).map((o) => o.guid)) });
      } catch (e) { if (e.key !== 'drawnclip.err.nothing') throw e; report = e.report; }
      for (const x of report?.skipped || []) miss(x.kind);
      if (report?.library) miss('library', report.library);
      // what went (or was named above) with the drawn paste
      for (const k of ['columns', 'beams', 'floors', 'ceilings', 'loose']) for (const row of data[k]) done.add(row.guid);
      for (const g of wallGuids) done.add(g);
      // a door or window's opening, for tags that point at it, and the parts of copied walls
      const after = new Map(readOpenings(w).map((o) => [o.guid, o]));
      for (const o of openings) if (map.has(o.guid)) { const c = after.get(map.get(o.guid)); if (c) map.set(o.opening, c.opening); }
    }
    for (const o of openings) if (wallGuids.has(o.wallGuid) || map.has(o.guid)) { done.add(o.guid); done.add(o.opening); }
    for (const x of readNiches(w, null, walls)) if (wallGuids.has(x.wallGuid)) done.add(x.guid);
    for (const x of wallOpenings) done.add(x.guid);
    for (const g of lintels) done.add(g);

    // ---- placed items and other programs' elements: the element paste, in place
    const annos = readPlanAnnos(w), dims = readWallDimensions(w), drafts = readDrafting(w);
    const notes = new Set([...annos, ...dims, ...drafts].map((x) => x.guid));
    const ie = new IfcElements(w.W, w.api, w.mid);
    ie.guid = () => w.guid();   // Redo hands the same GlobalIds out again
    const psetName = (d) => String(val(w.api.GetLine(w.mid, d, false)?.Name) || '');
    const plain = [];
    for (const [guid, id] of members) {
      if (done.has(guid) || notes.has(guid)) continue;
      const cls = classOf(id);
      if (FRAME.test(cls) || /^IfcOpeningElement$/i.test(cls)) continue;   // an opening goes with its wall or its element
      const sets = w.defs(id).map((d) => psetName(d.def));
      const other = !sets.some((p) => p.startsWith('CadCraft_') && p !== MEMBER_PSET && p !== NUMBER_PSET && p !== 'CadCraft_ObjectUnits');   // MU.3: units do not make it ours
      if (!/^IfcAnnotation$/i.test(cls) && !ie.whyNot(id) && (other || sets.includes(PLACED_PSET))) plain.push({ guid, id, cls });
      else miss(cls);
    }
    if (plain.length) {
      const snap = ie.snapshot(plain.map((x) => x.id));
      for (const e of snap.elements) e.psets = e.psets.filter((p) => ![MEMBER_PSET, NUMBER_PSET].includes(psetName(p)));   // the copy gets its own
      const r = ie.paste(snap, { storey: snap.storey });
      mergeJournal(w.journal, r.journal);
      w._defs = null; w._guids = null; w._anyGuids = null; w._shapeUsers = null;
      snap.elements.forEach((e, i) => {
        const guid = val(e.line.GlobalId), copy = w.guidOf(r.all[i]);
        if (guid && copy) map.set(guid, copy);
        if (!/^IfcOpeningElement$/i.test(classOf(r.all[i]))) markCopy(r.all[i]);
      });
    }

    // ---- tags, notes, dimensions and detail lines: the option's own, and those that only point at what was copied
    const remap = (v) => (typeof v === 'string' ? map.get(v) ?? v : Array.isArray(v) ? v.map(remap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, remap(x)])) : v);
    const pointsAt = (d) => { const refs = [...(d.refs || []), d.ref, ...(d.walls || [])].flatMap((r) => (typeof r === 'string' ? [r] : r ? [r.wall, r.open, r.col, r.el].filter(Boolean) : [])); return refs.length > 0 && refs.every((g) => map.has(g)); };
    const note = (d, cls, write) => {
      const own = members.has(d.guid);
      if (!own && !pointsAt(d)) return;
      const level = d.storey !== null && d.storey !== undefined ? w.guidOf(d.storey) : null;
      if (!level || d.issue) { if (own) miss(cls); return; }
      try { const id = write(level); if (own) markCopy(id); } catch (e) { if (own) miss(cls); }
    };
    for (const a of annos) note(a, 'IfcAnnotation', (level) => { const { id, guid, storey, geometry, issue, ...spec } = a; return savePlanAnnoIn(w, { ...remap(spec), level }).id; });
    for (const d of dims) note(d, 'IfcAnnotation', (level) => saveWallDimensionIn(w, { version: 1, refs: remap(d.refs), axis: d.axis, offset: d.offset, units: d.units, alt: d.alt, view: d.view, level }).id);
    for (const d of drafts) note(d, 'IfcAnnotation', (level) => xformDraftingIn(w, d, IDENTITY, { guid: '', level }));

    // what else this run made that has a GlobalId of its own (openings, lintels): the new option's too
    const marked = membership(w);
    w._guids = null; w._anyGuids = null;
    for (const g of new Set(made)) {
      const id = w.productByGuid(g);
      if (id === null || id === undefined || marked.has(id) || isTypeLine(w, id)) continue;
      const cls = classOf(id);
      if (!FRAME.test(cls) && !/^IfcAnnotation$/i.test(cls)) w.upsertPset(id, MEMBER_PSET, [['Set', 'IFCLABEL', set], ['Option', 'IFCLABEL', n]]);
    }
    return { id: project, ids: [], copied: [...membership(w).values()].filter((m) => m.set === set && m.option === n).length, left: [...skipped].map(([cls, k]) => ({ cls, n: k })) };
  });
}
