/* SPDX-License-Identifier: Apache-2.0 */
/**
 * view-copies.js — duplicate a view, as its own copy or linked (0.9 D8.12-A, session `bim-views-09`). No DOM:
 * node bin/test-bimcraft.mjs --views09 --only a runs it in Node.
 *
 * Plans, ceiling plans, callouts, elevations and sections can be duplicated. A copy is kept beside the callouts, in the project's
 * CadCraft_CalloutViews set (one IfcText per view, "callout-<n>", the same numbering), so its key is an ordinary view key
 * ('callout:callout-<n>') and drafting (CadCraft_Drafting View), wall dimensions and pens name it as they name any view:
 *   { name, copy: { of, base, mode }, range? }
 *     of     the view it was made from: 'plan:<level GlobalId>' | 'rcp:<…>' | 'callout:<id>' | 'elevation:<side>' | 'section:<GlobalId>'
 *     base   the view it draws: plan | rcp | elevation | section key (a copy of a callout or of a copy is found through its chain)
 *     mode   'own'    its view range, crop, scale, hidden elements and categories are its own (range), and the drafting, wall
 *                     dimensions and pen overrides of the view it was made from were copied onto it: editing either never
 *                     changes the other (an older view on an issued sheet stays as issued)
 *            'linked' it shows the view it was made from with everything that view has: one set of annotations and settings
 *   dependent (MW.656 plans and ceiling plans; MW.701 elevations and sections, crop in view mm) shows the view it was made from like a linked copy, but has its own crop
 *            (range { crop }); made normal again (makeOwn) it becomes its own copy. An older BimCraft reads it as an own copy.
 *     range  own copies only. Plans and ceiling plans: { cut, top, bottom, depth, scale, detail, crop, underlay, hiddenClasses,
 *            hiddenGuids, template }; elevations and sections: { detail, scale, crop } (projected-views.js's record)
 * BimCraft before 0.9 reads only entries with a top-level crop as callouts, so it skips copies (they have none) and opens the file.
 *
 *   readCopies(w) → [{ id, name, of, base, mode, range }]
 *   copyRoot(copies, callouts, id, { levels: Set, sections: Set }) → { kind: 'plan'|'rcp'|'elevation'|'section', ref, chain } | null
 *   annotationKey(copies, id) → the view key whose drafting / dimensions / pens the copy shows ('callout:<id>' for an own copy,
 *       the linked source's key, followed down a chain of linked copies)
 *   duplicateView({ of, mode, name }) → op ({ copy: id })   one undo step: the entry, and for an own copy its drafting, dimensions
 *       and pens (each a new element with its own GlobalId)
 *   saveCopy(id, { name?, range? }) → op   range only on an own copy (model.err.copy.linked)
 *   makeOwn(id) → op   a linked copy becomes its own copy (what it shows now, copied)
 *   deleteCopy(id) → op   with its own drafting, dimensions and pens; copies linked to it are then listed as missing
 *   Errors: model.err.copy.of (no such view), model.err.copy.mode, model.err.copy.gone, model.err.copy.linked, model.err.co.name
 */
import { cleanCue } from './depth-cue.js';   // MW.685
import { cleanRegions } from './plan-regions.js';   // MW.685
import { cleanDisplay } from './view-display.js';   // MW.486
import { readShowIn, setShowInIn } from './scope-boxes.js';   // MW.656
import { op } from './model-ops.js';
import { ids } from './ifc-util.js';
import { readLevels } from './model-levels.js';
import { cleanTurn } from './plan-turn.js';   // MW.246: a copy keeps its own turn
import { readPlanViews, readTemplates, readCallouts, effectiveView, parseViewKey, cropOf, CALLOUTS_PSET, RANGE_DEFAULTS, RCP_DEFAULTS, nextViewId } from './views-model.js';
import { readDrafting, addDraftingIn } from './drafting.js';
import { readWallDimensions, saveWallDimensionIn } from './wall-dimensions.js';
import { readPlanAnnos, savePlanAnnoIn } from './plan-annos.js';   // 0.12.2 FX.717
import { readProjectedView, cleanOnly } from './projected-views.js';
import { cleanChoice } from './design-options.js';   // MW.286
import { readSectionLines } from './res-sheets.js';
import { readViewPens, copyViewPensIn, readViewHands, effectiveHand, VIEWPENS_PSET } from './pens.js';
import { PLAN_DETAILS } from './wall-plan-graphics.js';
import { cleanStairSettings } from './stair-plan-graphics.js';   // MW.81
import { placeBesideIn, dropViewsIn } from './view-folders.js';   // MW.75
import { copyFiltersIn } from './view-filters.js';   // MW.876: a copy keeps the filters of its source
import { copyViewLookIn, readViewLooks, setLookIn } from './view-looks.js';   // MW.63: an own copy keeps the look its source shows
import { copyDetailViewIn, dropDetailViewsIn } from './detail-view.js';   // FX.854

export const COPY_MODES = ['own', 'linked', 'dependent'];
const refuse = (key) => { throw Object.assign(new Error(key), { key }); };
const project = (w) => ids(w.api, w.mid, 'IFCPROJECT')[0];
const json = (s) => { try { const v = JSON.parse(s || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } };
const fin = (x, d) => (Number.isFinite(Number(x)) ? Number(x) : d);
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
const KEY_RE = /^(plan|rcp):[0-9A-Za-z_$]{22}$|^callout:callout-\d+$|^elevation:(north|east|south|west)$|^section:[0-9A-Za-z_$]{22}$/;
export const isCopySource = (k) => KEY_RE.test(String(k || ''));
const kindOf = (k) => String(k || '').split(':')[0];
export const projectedKind = (k) => kindOf(k) === 'elevation' || kindOf(k) === 'section';

/** A range as kept (own copies of plans and ceiling plans): numbers clamped, lists cleaned. */
function cleanPlanRange(r, kind) {
  const D = kind === 'rcp' ? RCP_DEFAULTS : RANGE_DEFAULTS;
  const list = (a) => (Array.isArray(a) ? a.map(String).filter(Boolean).slice(0, 5000) : []);
  return {
    cut: fin(r?.cut, D.cut), top: fin(r?.top, 0), bottom: fin(r?.bottom, 0), depth: fin(r?.depth, D.depth), scale: Math.max(0, Math.min(10000, Math.round(fin(r?.scale, 0)))),
    ...cleanTurn(r), detail: PLAN_DETAILS.includes(r?.detail) ? r.detail : 'coarse', stairs: cleanStairSettings(r?.stairs), crop: cropOf(r?.crop), underlay: String(r?.underlay || '').slice(0, 22),
    hiddenClasses: list(r?.hiddenClasses).filter((c) => /^Ifc\w+$/.test(c)), hiddenGuids: list(r?.hiddenGuids), template: cleanName(r?.template || ''), ...(r?.noSheetRef === true ? { noSheetRef: true } : {}),
    display: cleanDisplay(r?.display),   // MW.486: a duplicate keeps the halftone / see-through of the view it was made from
    regions: cleanRegions(r?.regions),   // MW.685: a duplicate keeps the plan regions; an own copy has its own
    designChoice: r?.designChoice && typeof r.designChoice === 'object' ? Object.fromEntries(Object.entries(r.designChoice).filter(([k, x]) => k && typeof x === 'string').slice(0, 50)) : {},   // MW.286

    ...cleanOnly(r?.only, r?.overall), ...(r?.only?.length && Array.isArray(r.axis) && r.axis.length === 2 && r.axis.every(Number.isFinite) ? { axis: [r.axis[0], r.axis[1]] } : {}),   // MW.1649: a plan of chosen elements alone
  };
}
function cleanProjected(r) {
  const c = Array.isArray(r?.crop) && r.crop.length === 4 && r.crop.every((v) => Number.isFinite(Number(v))) && Number(r.crop[2]) > Number(r.crop[0]) && Number(r.crop[3]) > Number(r.crop[1]) ? r.crop.map(Number) : null;
  return { detail: PLAN_DETAILS.includes(r?.detail) ? r.detail : 'coarse', scale: Math.max(0, Math.min(10000, fin(r?.scale, 0))), crop: c, cutPriority: r?.cutPriority !== false, floodLine: r?.floodLine !== false, depthCue: cleanCue(r?.depthCue), display: cleanDisplay(r?.display), ...(cleanChoice(r?.designChoice) ? { designChoice: cleanChoice(r.designChoice) } : {}), ...cleanOnly(r?.only, r?.overall) };   // MW.286, MW.1649
}

export function readCopies(w) {
  const pj = project(w), ps = pj === undefined ? null : w.readPset(pj, CALLOUTS_PSET), out = [];
  for (const [id, v] of Object.entries(ps || {})) {
    const c = json(v);
    if (!c || !/^callout-\d+$/.test(id) || !c.copy || typeof c.copy !== 'object') continue;
    const of = String(c.copy.of || ''), base = String(c.copy.base || '');
    if (!isCopySource(of) || !isCopySource(base) || kindOf(base) === 'callout') continue;
    const mode = c.copy.mode === 'linked' ? 'linked' : c.copy.mode === 'dependent' ? 'dependent' : 'own';   // MW.656, MW.701: elevations and sections too
    const range = mode === 'own' ? (projectedKind(base) ? cleanProjected(c.range) : cleanPlanRange(c.range, kindOf(base))) : mode === 'dependent' ? { crop: cropOf(c.range?.crop) } : null;
    out.push({ id, name: cleanName(c.name) || id, of, base, mode, range });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.id.localeCompare(b.id, undefined, { numeric: true }));
}

/** The view a copy draws and how it got there: { kind, ref, chain (ids, the copy last) } or null when a view on the way is gone. */
export function copyRoot(copies, callouts, id, { levels, sections = null }) {
  const byC = new Map(copies.map((c) => [c.id, c])), byO = new Map(callouts.map((c) => [c.id, c]));
  const chain = [];
  let key = 'callout:' + id;
  while (chain.length < 60) {
    const p = parseViewKey(key) || (/^(elevation|section):/.test(key) ? { kind: kindOf(key), ref: key.slice(key.indexOf(':') + 1) } : null);
    if (!p) return null;
    if (p.kind === 'plan' || p.kind === 'rcp') return levels.has(p.ref) ? { kind: p.kind, ref: p.ref, chain } : null;
    if (p.kind === 'elevation') return ['north', 'east', 'south', 'west'].includes(p.ref) ? { kind: 'elevation', ref: p.ref, chain } : null;
    if (p.kind === 'section') return !sections || sections.has(p.ref) ? { kind: 'section', ref: p.ref, chain } : null;
    if (chain.includes(p.ref)) return null;   // a loop (a file edited by hand)
    chain.unshift(p.ref);
    const c = byC.get(p.ref), o = byO.get(p.ref);
    if (c) key = c.of; else if (o) key = o.parent; else return null;
  }
  return null;
}
/** Whose annotations a copy shows: its own (own copy) or, down a chain of linked copies, the first view that has its own. */
export function annotationKey(copies, id) {
  const by = new Map(copies.map((c) => [c.id, c]));
  let cur = by.get(id), n = 0;
  if (!cur) return 'callout:' + id;
  while (cur && cur.mode !== 'own' && n++ < 60) {
    const p = parseViewKey(cur.of);
    const next = p?.kind === 'callout' ? by.get(p.ref) : null;
    if (!next) return cur.of;
    cur = next;
  }
  return 'callout:' + cur.id;
}

/** What a view shows now, as an own copy's range (plans, ceiling plans and callouts; elevations and sections: their record). */
function snapshotRange(w, key, copies, callouts, levels) {
  const p = parseViewKey(key);
  if (projectedKind(key)) {
    if (p?.kind === 'callout') { const c = copies.find((x) => x.id === p.ref); if (!c) return calloutRange(w, p.ref, callouts); return c.range && projectedKind(c.base) ? { ...c.range } : linkedRange(w, c, copies, callouts); }
    const r = readProjectedView(w, key);
    return cleanProjected(r);
  }
  if (p.kind === 'plan' || p.kind === 'rcp') {
    const L = levels.find((l) => l.guid === p.ref);
    const v = readPlanViews(w, p.kind).get(L.id) || null;
    const e = effectiveView(v, readTemplates(w), L.height || 3000, p.kind);
    return cleanPlanRange({ ...e, top: v ? v.top : 0, hiddenClasses: v && !e.template ? v.hiddenClasses : [...e.hiddenClasses], hiddenGuids: [...e.hiddenGuids], template: v?.template || '' }, p.kind);
  }
  // a callout or a copy
  const cp = copies.find((x) => x.id === p.ref);
  if (cp) {
    if (cp.mode === 'own') return JSON.parse(JSON.stringify(cp.range));
    const src = snapshotRange(w, cp.of, copies, callouts, levels);
    return cp.mode === 'dependent' ? { ...src, crop: cp.range.crop } : src;
  }
  const co = callouts.find((x) => x.id === p.ref);
  if (!co) refuse('model.err.copy.of');
  if (projectedKind(baseOf(key, copies, callouts))) return calloutRange(w, co.id, callouts);
  const parent = snapshotRange(w, co.parent, copies, callouts, levels);
  return { ...parent, crop: co.crop.slice(), scale: co.scale };
}
function linkedRange(w, c, copies, callouts = readCallouts(w)) {
  if (!c) refuse('model.err.copy.of');
  const p = parseViewKey(c.of);
  if (p?.kind === 'callout') { const n = copies.find((x) => x.id === p.ref); if (!n) return calloutRange(w, p.ref, callouts); return n.mode === 'own' ? { ...n.range } : linkedRange(w, n, copies, callouts); }
  return cleanProjected(readProjectedView(w, c.of));
}
/** MW.1486: a callout of a section or elevation as a projected range: its root view's, with the callout's crop and scale. */
function calloutRange(w, id, callouts) {
  let cur = callouts.find((x) => x.id === id), n = 0;
  const own = cur;
  while (cur && n++ < 60) { const q = parseViewKey(cur.parent); if (q.kind !== 'callout') return { ...cleanProjected(readProjectedView(w, cur.parent)), crop: own.crop.slice(), scale: own.scale }; cur = callouts.find((x) => x.id === q.ref); }
  return refuse('model.err.copy.of');
}
const rangeKind = (base) => (projectedKind(base) ? 'projected' : kindOf(base));

function exists(w, key, copies, callouts, levels) {
  const p = parseViewKey(key);
  if (p?.kind === 'plan' || p?.kind === 'rcp') return levels.some((l) => l.guid === p.ref);
  if (p?.kind === 'callout') return copies.some((c) => c.id === p.ref) || callouts.some((c) => c.id === p.ref);
  if (/^elevation:(north|east|south|west)$/.test(key)) return true;
  if (/^section:/.test(key)) return readSectionLines(w).some((s) => 'section:' + s.guid === key);
  return false;
}
function baseOf(key, copies, callouts) {
  const p = parseViewKey(key);
  if (!p || p.kind !== 'callout') return key;
  const c = copies.find((x) => x.id === p.ref);
  if (c) return c.base;
  // a callout: its root plan / ceiling plan
  let cur = callouts.find((x) => x.id === p.ref), n = 0;
  while (cur && n++ < 60) { const q = parseViewKey(cur.parent); if (q.kind !== 'callout') return cur.parent; cur = callouts.find((x) => x.id === q.ref); }
  return null;
}

/** Copy what is drawn in view `from` onto view `to`: drafting, wall dimensions, pen overrides (inside an op). → counts. */
function copyAnnotationsIn(w, from, to) {
  let drafting = 0, dims = 0;
  for (const d of readDrafting(w).filter((x) => x.view === from)) {
    const level = d.storey !== null ? w.guidOf(d.storey) : null;
    if (!level) continue;
    addDraftingIn(w, { kind: d.kind, pts: d.pts, closed: d.closed, holes: d.holes, pattern: d.pattern, scale: d.scale, ...(d.patternOrigin ? { patternOrigin: d.patternOrigin, patternAngle: d.patternAngle } : {}), ...(d.center ? { center: d.center, radius: d.radius, a0: d.a0, a1: d.a1 } : {}), ...(d.kind === 'piece' ? { piece: d.piece, x: d.x, y: d.y, angle: d.angle, mirror: d.mirror } : {}), ...(d.path ? { path: d.path, pathClosed: d.pathClosed, width: d.width, ratio: d.ratio, piece: d.piece, spacing: d.spacing, fit: d.fit, angle: d.angle, mirror: d.mirror } : {}), ...(d.ctl ? { ctl: d.ctl, mode: d.mode } : {}), ...(d.style ? { style: d.style } : {}), view: to, level });   // MW.562: arcs, circles and placed pieces keep what they are
    drafting++;
  }
  for (const d of readWallDimensions(w).filter((x) => x.view === from && !x.issue)) {
    const level = d.storey !== null ? w.guidOf(d.storey) : null;
    if (!level) continue;
    try { saveWallDimensionIn(w, { version: 1, refs: d.refs, axis: d.axis, offset: d.offset, view: to, level, units: d.units, alt: d.alt }); dims++; } catch (e) { /* a dimension whose walls are gone is not copied */ }
  }
  for (const d of readPlanAnnos(w).filter((x) => x.view === from && !x.issue)) {   // 0.12.2 FX.717: dimensions between any points, spot levels, text
    const level = d.storey !== null ? w.guidOf(d.storey) : null;
    if (!level) continue;
    const { id, guid, storey, geometry, issue, ...spec } = d;
    try { savePlanAnnoIn(w, { ...spec, view: to, level }); dims++; } catch (e) { /* an annotation whose element is gone is not copied */ }
  }
  const pens = copyViewPensIn(w, from, to, effectiveHand(from, { hands: readViewHands(w), callouts: readCallouts(w) }));   // MW.69: a callout that follows its parent's line style keeps it as a copy
  const looks = copyViewLookIn(w, from, to);   // MW.63
  try { copyFiltersIn(w, from, to); } catch (e) { /* a view key the filters do not take */ }   // MW.876
  copyDetailViewIn(w, from, to, { callouts: readCallouts(w), copies: readCopies(w) });   // FX.854: a copy of a callout that shows a detail file shows it too
  return { drafting, dims, pens, looks };
}
function writeEntry(w, id, entry) {
  w.upsertPset(project(w), CALLOUTS_PSET, [[id, 'IFCTEXT', JSON.stringify(entry)]]);
}

/** MW.656: what a dependent view may be made from: a level's plan or ceiling plan, an elevation or a section (MW.701), or an
 *  own copy of one. */
export function canDepend(key, copies = []) {
  const p = parseViewKey(key);
  if (p?.kind === 'plan' || p?.kind === 'rcp' || projectedKind(key)) return true;
  const c = p?.kind === 'callout' ? copies.find((x) => x.id === p.ref) : null;
  return !!c && c.mode === 'own';
}
/** MW.656: inside a writer — one dependent view of `of` with its own crop (null = none of its own). → its id. */
export function addDependentIn(w, { of, name, crop = null, id = null }) {
  const copies = readCopies(w), callouts = readCallouts(w), levels = readLevels(w);
  if (!exists(w, of, copies, callouts, levels)) refuse('model.err.copy.of');
  if (!canDepend(of, copies)) refuse('model.err.copy.dep');
  const nm = cleanName(name);
  if (!nm) refuse('model.err.co.name');
  if (crop !== null && !cropOf(crop)) refuse('model.err.vr.crop');
  const fixed = id || nextViewId(w);
  dropDetailViewsIn(w, [fixed]);   // FX.854: what an older BimCraft left under this number
  writeEntry(w, fixed, { name: nm, copy: { of, base: baseOf(of, copies, callouts), mode: 'dependent' }, range: { crop: cropOf(crop) } });
  placeBesideIn(w, of, 'callout:' + fixed);
  return fixed;
}

/** MW.656: a view made from one that crops to a scope box follows the same box. */
function followCropIn(w, from, to) {
  const box = readShowIn(w).get('crop:' + from);
  if (box) setShowInIn(w, [['crop:' + to, box]]);
}
/**
 * MW.656: split a view into dependent views, one undo step: parts [{ name, crop [x0, y0, x1, y1] | null, box? (a scope box's id) }].
 * → result.copies = their ids, in order.
 */
export function splitDependents({ of, parts }) {
  const P = JSON.parse(JSON.stringify(parts || []));
  const ids_ = [];
  return op((w) => {
    if (!P.length) refuse('model.err.copy.dep');
    P.forEach((part, i) => {
      const id = addDependentIn(w, { of, name: part.name, crop: part.crop || null, id: ids_[i] || null });
      ids_[i] = id;
      if (part.box) setShowInIn(w, [['crop:callout:' + id, part.box]]);
    });
    return { id: project(w), ids: [], copies: ids_.slice() };
  });
}

export function duplicateView(spec) {
  const S = { of: String(spec?.of || ''), mode: spec?.mode, name: spec?.name, crop: spec?.crop ? spec.crop.slice() : null };
  let fixed = spec?.id || null;
  return op((w) => {
    if (!COPY_MODES.includes(S.mode)) refuse('model.err.copy.mode');
    if (S.mode === 'dependent') {
      const of = S.of;
      const parent = exists(w, of, readCopies(w), readCallouts(w), readLevels(w)) && canDepend(of, readCopies(w)) ? snapshotRange(w, of, readCopies(w), readCallouts(w), readLevels(w)) : null;
      fixed = addDependentIn(w, { of, name: S.name, crop: S.crop || parent?.crop || null, id: fixed });
      if (!S.crop) followCropIn(w, of, 'callout:' + fixed);   // MW.656: it starts with the crop its parent has, a box too
      return { id: project(w), ids: [], copy: fixed, copied: { drafting: 0, dims: 0, pens: 0 } };
    }
    const copies = readCopies(w), callouts = readCallouts(w), levels = readLevels(w);
    if (!isCopySource(S.of) || !exists(w, S.of, copies, callouts, levels)) refuse('model.err.copy.of');
    const base = baseOf(S.of, copies, callouts);
    if (!base) refuse('model.err.copy.of');
    const name = cleanName(S.name);
    if (!name) refuse('model.err.co.name');
    if (!fixed) fixed = nextViewId(w);
    dropDetailViewsIn(w, [fixed]);   // FX.854: what an older BimCraft left under this number
    const entry = { name, copy: { of: S.of, base, mode: S.mode } };
    let copied = { drafting: 0, dims: 0, pens: 0 };
    if (S.mode === 'own') {
      entry.range = snapshotRange(w, S.of, copies, callouts, levels);
      // what the source shows: its own annotations, or (a linked copy) its source's
      const from = parseViewKey(S.of)?.kind === 'callout' && copies.some((c) => c.id === parseViewKey(S.of).ref) ? annotationKey(copies, parseViewKey(S.of).ref) : S.of;
      copied = copyAnnotationsIn(w, from, 'callout:' + fixed);
    }
    writeEntry(w, fixed, entry);
    if (S.mode === 'own') followCropIn(w, S.of, 'callout:' + fixed);   // MW.656, MW.701
    placeBesideIn(w, S.of, 'callout:' + fixed);   // MW.75: the copy sits in its source's folder
    return { id: project(w), ids: [], copy: fixed, copied };
  });
}

export function saveCopy(id, ch) {
  const C = JSON.parse(JSON.stringify(ch || {}));
  return op((w) => {
    const c = readCopies(w).find((x) => x.id === id);
    if (!c) refuse('model.err.copy.gone');
    const entry = { name: c.name, copy: { of: c.of, base: c.base, mode: c.mode }, ...(c.range ? { range: c.range } : {}) };
    if ('name' in C) { entry.name = cleanName(C.name); if (!entry.name) refuse('model.err.co.name'); }
    if ('range' in C && c.mode === 'dependent') {   // MW.656: only its crop is its own
      const keys = Object.keys(C.range || {});
      if (keys.some((k) => k !== 'crop')) refuse('model.err.copy.linked');
      if (C.range.crop !== null && !cropOf(C.range.crop)) refuse('model.err.vr.crop');
      entry.range = { crop: cropOf(C.range.crop) };
    } else if ('range' in C) {
      if (c.mode !== 'own') refuse('model.err.copy.linked');
      const k = rangeKind(c.base);
      if (k === 'projected') entry.range = cleanProjected({ ...c.range, ...C.range });
      else {
        const nv = { ...c.range, ...C.range };
        if ('crop' in C.range && C.range.crop !== null && !cropOf(C.range.crop)) refuse('model.err.vr.crop');
        const lv = readLevels(w).find((l) => l.guid === parseViewKey(c.base)?.ref);
        const top = nv.top > 0 ? nv.top : (lv?.height || 1e9);
        if (k === 'rcp' ? !(nv.cut > 0 && nv.cut <= top) : !(nv.bottom <= nv.cut && nv.cut <= top && nv.depth >= 0)) refuse('model.err.vr.order');
        if (nv.template && !readTemplates(w).some((t) => t.name === nv.template)) refuse('model.err.vr.template');
        entry.range = cleanPlanRange(nv, k);
      }
    }
    writeEntry(w, id, entry);
    return { id: project(w), ids: [], copy: id };
  });
}

export function makeOwn(id) {
  return op((w) => {
    const copies = readCopies(w), callouts = readCallouts(w), levels = readLevels(w);
    const c = copies.find((x) => x.id === id);
    if (!c) refuse('model.err.copy.gone');
    if (c.mode === 'own') return { id: project(w), ids: [], copy: id };
    const range = snapshotRange(w, 'callout:' + id, copies, callouts, levels);
    const from = annotationKey(copies, id);
    const copied = copyAnnotationsIn(w, from, 'callout:' + id);
    writeEntry(w, id, { name: c.name, copy: { of: c.of, base: c.base, mode: 'own' }, range });
    return { id: project(w), ids: [], copy: id, copied };
  });
}

export function deleteCopy(id) {
  return op((w) => {
    const c = readCopies(w).find((x) => x.id === id);
    if (!c) refuse('model.err.copy.gone');
    const key = 'callout:' + id;
    const drop = [...readDrafting(w).filter((d) => d.view === key).map((d) => d.id), ...readWallDimensions(w).filter((d) => d.view === key).map((d) => d.id), ...readPlanAnnos(w).filter((d) => d.view === key).map((d) => d.id)];
    if (drop.length) w.dropProduct(drop);
    const pj = project(w);
    w.upsertPset(pj, CALLOUTS_PSET, [[id, 'IFCTEXT', '']]);
    dropViewsIn(w, [key]);   // MW.75
    if (readShowIn(w).get('crop:' + key)) setShowInIn(w, [['crop:' + key, '']]);   // MW.656
    if (readViewPens(w).has(key)) w.upsertPset(pj, VIEWPENS_PSET, [[key, 'IFCTEXT', '']]);
    if (readViewLooks(w).has(key)) setLookIn(w, key, null);   // MW.63
    dropDetailViewsIn(w, [id]);   // FX.854
    return { id: null, ids: [], removed: drop.length };
  });
}
